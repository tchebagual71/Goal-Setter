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

- Node.js 20+ (tested with Node 22) and npm 10+

## Running locally

```bash
npm install
npm run dev          # http://localhost:5173
```

Controls:

| Action | Touch | Keyboard / mouse |
|--------|-------|------------------|
| Move | joystick (bottom-left) or tap the ground | WASD / arrow keys (Shift to run), click the ground |
| Interact (talk, shop, travel, use tool) | action button | E or Space, or click the object |
| Quick-add a task | **+** button | `N` or `+` |
| Quest log | list button | `Q` |
| Close panel | ✕ or tap outside | Esc |
| Zoom | pinch | mouse wheel |

## Building

```bash
npm run build        # type-checks (tsc -b) and builds to dist/
npm run preview      # serves dist/ at http://localhost:4173
```

## Testing

```bash
npm test             # unit tests (Vitest)
npm run typecheck    # TypeScript only
npm run build && npm run e2e   # Playwright end-to-end playtests against a fresh `vite preview` of dist/
```

The end-to-end suite runs a new player through the full loop on a phone viewport and on desktop. The player
adds a task, completes it, sees the celebration, undoes and redoes it, spends coins in the shop, claims the
Star Tree unlocks and sails to every island. It then reloads to verify persistence and exports and re-imports
the save.

If your environment ships its own Chromium, set `PW_CHROMIUM_PATH` to that binary. While iterating, `npx playwright test -c e2e/local.config.ts` serves a private build on port 4199.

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

## Saves

Progress autosaves to IndexedDB within a fraction of a second of every change, and anything still pending
when the page closes is journaled to localStorage and recovered on the next launch. To back up or move your
progress, go to **Settings → Export save**, which downloads a `.json` file. To restore it, use
**Settings → Import save**; a damaged file is rejected whole and changes nothing.

The game also keeps its own backups: one per day you play (the last three), and one before every import, reset
or restore (the last five). **Settings → Restore backup** shows the date of the newest one and asks before
switching; the island you were on is kept as a backup too, so a restore can be undone.

If the save cannot be read at launch, the game shows a retry screen and writes nothing, so a temporary storage
error never replaces your island with a fresh one. With the game open in two tabs, the tab that is behind
catches up to the other instead of overwriting it.

## Project layout

```
docs/GDD.md          game design document
docs/CONTRACTS.md    module contracts: shared types, store shapes, events, folder ownership
src/core/            shared types, event bus, save system, time, input, settings, UI kit, App/boot
src/quests/          tasks, goals, recurrence, reward math, streaks
src/world/           island generation, camera, movement, collisions, day/night, seasons, travel, tool spots
src/avatar/          player character, customization, outfits, wardrobe
src/villagers/       villager models & behavior, dialogue, friendship, bonus quests
src/progression/     wallet, levels, Star Tree unlocks, shop, catalog, inventory, decorating, landmarks, gifts
src/ui/              HUD, quick-add, quest log, task editor, goals, travel map, settings, stats, onboarding, touch controls
src/juice/           synthesized SFX, generative music, babble voices, haptics, confetti, celebrations
src/content/         typed data: islands, villagers, items, landmarks, dialogue, quest templates
e2e/                 Playwright playtests
scripts/gen-icons.mjs  procedural PWA icon generator (`npm run icons`)
```

## Tech

TypeScript · Vite · React 19 · react-three-fiber (toon shading) · drei · Zustand · IndexedDB · Web Audio API ·
vite-plugin-pwa · Vitest · Playwright
