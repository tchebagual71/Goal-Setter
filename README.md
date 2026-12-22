# Tidy Isles

A cozy island life-sim where **your real to-do list is the quest log**.

Add your own tasks and goals, check them off in real life, and the world rewards you: a celebration with
confetti, a rising sound sting, haptics, coins, stars and XP counting up, rare item drops, and villagers who
cheer you on. Stars unlock new islands, villagers, landmarks, tools and shop stock. Big goals build permanent
landmarks on your islands. Between tasks, walk around, chat, decorate, dress up, shop and sail between islands.

It is a task app first and a game second. Adding or completing a task is never more than two taps away.

- 8 procedurally built islands with real-time day/night and seasons
- 20 original villagers with personalities, babble voices, 300+ lines and daily bonus quests that wrap your real tasks
- 150+ items: furniture, decor, outfits, tools and collectibles
- Forgiving streaks (with a grace day), a daily first-task bonus, combo multipliers, surprise gifts and a collection catalog
- Undo for every completion. No guilt and no penalties.
- Everything (models, music, sound effects, icons) is generated in code. There are no asset files.
- Installable offline PWA. No backend, no account: your data stays in your browser (IndexedDB), and you can export or import it

## Requirements

- Node.js 22.22+ (CI uses the latest 22) and npm 10+

## Running locally

```bash
npm install
npm run dev          # http://localhost:5173
```

Controls:

| Action | Touch | Keyboard / mouse |
|--------|-------|------------------|
| Move | joystick (it appears under your thumb in the lower-left corner) or tap the ground | WASD / arrow keys (Shift to run), click the ground |
| Interact (talk, shop, travel, use tool) | action button | E or Space, or click the object |
| Quick-add a task | **+** button | `N` or `+` |
| Quest log | list button | `Q` |
| Close panel | ✕ or tap outside | Esc |
| Zoom | pinch or the zoom button | mouse wheel or `Z` |

Left-handed? **Settings → Controls → Left-handed layout** moves the joystick and zoom to the right and the action,
quests and + buttons to the left. Vibration can be switched off in the same place.

## Building

```bash
npm run build        # type-checks, builds to dist/ and checks the build against the policy in vercel.json
npm run serve        # serves dist/ at http://localhost:4173 with the production headers
npm run preview      # the same without the headers (vite preview)
```

## Testing

```bash
npm test             # unit tests (Vitest)
npm run typecheck    # TypeScript only
npm run lint         # ESLint: TypeScript, React hooks, floating promises, module boundaries (docs/CONTRACTS.md)
npm run build && npm run e2e   # Playwright end-to-end playtests against dist/, served with the production headers
```

The end-to-end suite runs a new player through the full loop on a phone viewport and on desktop. The player
adds a task, completes it, sees the celebration, undoes and redoes it, spends coins in the shop, claims the
Star Tree unlocks and sails to every island. It then reloads to verify persistence and exports and re-imports
the save.

`e2e/platform.spec.ts` covers the security headers, starting offline, and the isolation of test mode. Also:
`e2e/welcome-back.spec.ts` (welcome-back card, HUD claim chip layout at 360 / 390 / desktop) and
`e2e/launch-shortcuts.spec.ts` (app-icon shortcuts, share target, manifest, reminders/install settings, left-handed
layout, floating joystick).

If your environment ships its own Chromium, set `PW_CHROMIUM_PATH` to that binary. While iterating, `npx playwright test -c e2e/local.config.ts` serves a private build (`E2E_DIST`) on its own port (`E2E_PORT`, 4199
by default).

`e2e/save-safety.spec.ts` covers what must never lose an island: the save worker under the production policy, a worker
that cannot start, a page closed right after a change, two tabs.

### Performance and bundle

```bash
npm run build && npm run perf   # quick pass over everything that is counted; fails when a budget is broken
npm run perf:full               # every island and panel at three CPU speeds, medians of three (about ten minutes)
npm run perf:soak               # five minutes of travel and panels, looking for leaks
npm run bundle-report           # what a first visit downloads, by package and module (bundle-report/)
npm run cycles                  # fails on a new import cycle
```

Results land in `perf-results/` as JSON and as a table. How to read them, and when to renew the baseline:
[docs/PERF.md](docs/PERF.md).

### Test mode (`?e2e`)

The suite drives production builds through `window.__tidy`, which is installed only when the address contains `?e2e`.
Opening that address by accident cannot harm a player's island: in test mode the game uses a **separate** database
(`tidy-isles--e2e`), journal and tab channel, so the real save is neither read nor written. The tab title says "test
mode". The flag is read from the URL at each load and never stored; without it there are no hooks.

### Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on `main`: `npm ci`, types, lint, unit tests and the build,
then the Playwright suite (Chromium with software WebGL) in six parallel jobs, three per project, against that same
build. A failed test is retried once; if a job still fails, its HTML report is attached to the run for a week. There
are no secrets and no deploy step (Vercel deploys from the repository by itself). Import cycles are checked and a bundle
report is attached to each run. A performance job runs beside the playtests; it informs and never blocks.

## Deploying

The build output in `dist/` is a fully static site with relative asset paths (`base: './'`), so it can be
hosted on any static host, at the domain root or in a subfolder:

- **GitHub Pages:** push `dist/` to a `gh-pages` branch (for example `npx gh-pages -d dist`), or use a Pages
  workflow that runs `npm ci && npm run build` and uploads `dist/`.
- **Netlify / Cloudflare Pages / Vercel:** build command `npm run build`, output directory `dist`.
- **Any web server:** copy `dist/` and serve it over HTTPS. HTTPS is required for the service worker and
  installability, except on `localhost`.

After the first visit the service worker caches the app, so it works offline and can be installed. Use
"Add to Home Screen" on mobile or the install icon in desktop Chrome or Edge. Updates install automatically
on the next visit.

### Headers

`vercel.json` holds the production headers:

- **Content-Security-Policy:** everything from this origin only: no inline scripts, no `eval`, no other hosts. The one
  inline block, the boot splash `<style>` in `index.html`, is allowed by its hash. After editing it, `npm run build`
  fails and prints the hash to put into `vercel.json`.
- **Caching:** `index.html`, `sw.js`, `sw-notify.js` and the manifest are revalidated on every visit; the hashed files
  in `assets/` are cached for a year.
- `nosniff`, no framing, no referrer, and camera, microphone, location, payment and USB switched off.

Other hosts need the same headers in their own format; the game works without them. On Vercel preview deployments the
policy blocks Vercel's comment toolbar, which is harmless.

## Installing

Tidy Isles is a PWA: once installed it opens full screen from its own icon and works offline.

- **Android / desktop Chrome or Edge:** open **Settings → Install → Install app** in the game (the button appears
  when the browser offers installation), or use the browser's own install icon or menu entry.
- **iPhone / iPad (Safari):** tap **Share**, then **Add to Home Screen**, then **Add**. The same steps are shown in
  Settings → Install.
- The Install section disappears once the game is running as an installed app.

Installed, the app icon gets two shortcuts (long-press or right-click it): **Add a task** and **Quest log**. On
platforms with a share sheet for installed web apps (Android), you can share text or a link to Tidy Isles and it
opens quick-add with the text filled in.

## Reminders and their limits

There is no server and no account, so the game can only remind you from your own device:

- **Welcome-back card:** the first time you open the game on a new day, one card shows what is on Today, how your
  streak stands, today's bonus quests and anything ready to claim. Tap anywhere to put it away.
- **App icon badge:** where the browser has the Badging API (typically the installed app on desktop Chrome/Edge, and
  recent iOS once notifications are allowed; Android launchers generally do not show a number), the icon shows how
  many Today quests are still open and clears at zero.
- **Notifications (opt-in):** switch on **Settings → Reminders → Gentle notifications**; the browser asks for
  permission only then. You get a soft note when a quest's due time arrives, and one good-morning note when you
  bring the game to the front in the morning and things are waiting. Tapping a notification opens the quest log.
  On iPhone and iPad, notifications are only available after the game was added to the Home Screen.
- **The limit:** reminders are sent by the game itself, so they only arrive while it is open, or in the background
  and not yet put to sleep by the phone or browser. **Once the app is fully closed, nothing can be sent.** Phones
  suspend background pages after a while (often within minutes), so treat due-time notifications as a bonus while
  you have the game around, not as an alarm clock.

## Saves

Progress autosaves to IndexedDB within a fraction of a second of every change, and anything still pending
when the page closes is journaled to localStorage and recovered on the next launch. To back up or move your
progress, go to **Settings → Export save**, which downloads a `.json` file. To restore it, use
**Settings → Import save**; a damaged file is rejected whole and changes nothing. Settings shows when you last
exported, and after every 14 days of play the welcome card offers, once and without pressure, to export a backup.

The game also keeps its own backups: one per day you play (the last three), and one before every import, reset
or restore (the last five). **Settings → Restore backup** shows the date of the newest one and asks before
switching; the island you were on is kept as a backup too, so a restore can be undone.

If the save cannot be read at launch, the game shows a retry screen and writes nothing, so a temporary storage
error never replaces your island with a fresh one. With the game open in two tabs, the tab that is behind
catches up to the other instead of overwriting it.

If the device runs out of storage, the game drops old backups to make room, keeps the latest changes in the journal,
goes on retrying, and tells you once, with a button to export a copy.

### Save internals (`src/core/save.ts`)

While you play, a change is sent as a small patch to a Web Worker (`save-worker.ts`, `save-writer.ts`,
`save-delta.ts`), which keeps its own copy of the save and does the serializing and the IndexedDB write off the main
thread. The page writes by itself, whole, whenever that cannot be relied on: when the app leaves the screen, on
import, restore and reset, and when the worker is missing, blocked, silent or behind. Every write checks the
revision on disk inside its own transaction, so neither path can overwrite a newer save from another tab.

| Where | What |
|-------|------|
| IndexedDB `tidy-isles`, store `saves`, key `main` | the live save: plain JSON-safe data, with a revision (`rev`) and the tab that wrote it (`writer`) |
| `auto:<day>`, `backup:<stamp>` | backups, gzipped: the last 3 days and the last 5 manual ones, 12 MB together at most (the newest of each kind always stays) |
| `corrupt:<time>` | the last 3 records that could not be read, exactly as they were found |
| localStorage `tidy-isles-journal` | written synchronously when the page closes with unsaved changes; packed when it is large |

- **Loading.** A journal replaces the live save only if it continues it (it was built on that revision, or the same tab
  wrote it later). A leftover from before another tab's save is kept as a backup instead of being applied. If the live
  save is damaged, it is set aside and the newest other copy is used.
- **Size.** Every completion record and everything the quest log can show, search or undo is kept. `src/core/compact.ts`
  leaves out done tasks that no screen can reach any more (their completion record is beyond the 5,000 kept, and they
  are not a step of a goal). For a simulated heavy player (about 16 completions a day for two years) the save went from 8.2 MB,
  growing without limit, to 4.8 MB and levelling off, a journal from 8.2 MB (too large for localStorage) to 2.1 MB, and a
  backup from 8.2 MB to 0.4 MB.
- **Versions.** Each slice has a version and may declare migrations (docs/CONTRACTS.md §6). Data from a newer version is
  refused, on load, on import and from another tab, and nothing is written over it.

## Project layout

```
docs/GDD.md          game design document
docs/CONTRACTS.md    module contracts: shared types, store shapes, events, folder ownership
docs/PERF.md         performance harness, budgets, baseline
docs/IOS.md          plan for the iPhone app (Capacitor)
src/core/            shared types, event bus, save system, time, input, settings, UI kit, App/boot
src/quests/          tasks, goals, recurrence, reward math, streaks
src/world/           island generation, camera, movement, collisions, day/night, seasons, travel, tool spots
src/avatar/          player character, customization, outfits, wardrobe
src/villagers/       villager models & behavior, dialogue, friendship, bonus quests
src/progression/     wallet, levels, Star Tree unlocks, shop, catalog, inventory, decorating, landmarks, gifts
src/ui/              HUD, quick-add, quest log, task editor, goals, travel map, settings, stats, onboarding, touch controls
src/juice/           synthesized SFX, generative music, babble voices, haptics, confetti, celebrations
src/content/         typed data: islands, villagers, items, landmarks, dialogue, quest templates
e2e/                 Playwright playtests; e2e/perf/ is the performance harness
scripts/             icon generator, static server with the production headers, build and import checks, bundle report
```

## Tech

TypeScript · Vite · React 19 · react-three-fiber (toon shading) · drei · Zustand · IndexedDB · Web Audio API ·
vite-plugin-pwa · Vitest · Playwright
