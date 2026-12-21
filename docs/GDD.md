# Tidy Isles — Game Design Document

> A cozy island life-sim where your **real to-do list is the quest log**.
> It is a task-completion app first and a game second: the world is the reward layer.

All art, names, characters, music and UI are original and generated in code. We capture the *feel* of
cozy island games (chibi characters, soft rounded low-poly world, pastel palette, tilted fixed camera,
speech bubbles with typewriter text and babble voices, real-time day/night and seasons) without copying
any existing game's assets, characters, logos or layouts.

---

## 1. Pillars

1. **Real tasks are the only engine.** Coins, stars, XP and every major unlock come from completing the
   player's own tasks. Nothing in the world substitutes for that (no grinding loops that pay currency).
2. **Two taps, anywhere.** Adding a task or checking one off is at most 2 taps from any screen.
3. **Every completion is a party.** Confetti, screen pop, rising sound sting, haptics, counting numbers,
   a chance at a rare drop, and a villager reacting.
4. **Never punish, never guilt.** No decay, no losing items, no red "you failed" messages. Streaks have a
   grace day. Overdue tasks are framed as "ready when you are", and clearing one earns a bonus.
   Completion always has an undo.
5. **Cozy between tasks.** Walk, chat, decorate, dress up, shop, visit islands. Low pressure, no timers.

## 2. Core loop

```
 add real tasks ──► do them in real life ──► check off in game
        ▲                                         │
        │                                         ▼
 villagers suggest bonus quests        celebration + coins/stars/XP (+drop?)
        ▲                                         │
        │                                         ▼
 explore, decorate, dress up  ◄── spend coins (shop) / claim star unlocks (islands, villagers, landmarks, tools)
```

Big goals (a set of tasks) build a **permanent landmark** on an island once all their tasks are done and the
player says "that's everything — build it!".

## 3. Setting & tone

The **Tidy Isles** archipelago: eight small islands, each with its own biome, palette and music mood.
The player arrives at **Sprout Cove** with a tiny dock, a shop stall and two friendly villagers. Each
completed task "tidies" the world a little: more villagers move in, new islands are charted, landmarks rise.

Voice: warm, playful, encouraging, short sentences. Villagers celebrate effort, not perfection.

| # | Island | Biome | Stars to unlock | Mood |
|---|--------|-------|-----------------|------|
| 1 | Sprout Cove | meadow | 0 | breezy |
| 2 | Blossom Key | orchard | 10 | sunny |
| 3 | Pebble Shoals | beach | 25 | mellow |
| 4 | Mossy Hollow | forest | 45 | mysterious |
| 5 | Lantern Bay | harbor | 70 | festive |
| 6 | Frostberry Isle | snow | 100 | snowy |
| 7 | Ember Mesa | mesa | 140 | warm |
| 8 | Starfall Atoll | crystal | 190 | dreamy |

## 4. Tasks, goals and the quest log

**Task fields:** title, notes, due date (optional) with an optional time of day, category (home, work, health, learning, social,
errands, creative, self-care), size **S / M / L**, optional recurrence (daily, weekdays, weekly on chosen
weekdays, monthly; every N; optional end date), optional subtasks, optional goal, a sticky "Next up" pin, and an optional
"today" pin for one specific day.

**Recurring tasks:** completing one records the completion and creates the next occurrence with the next
due date (based on the due date, or today if none/overdue), the same time of day and the same goal. Undo removes
the spawned occurrence. **Skip this time** (row menu or editor) moves the task to its next occurrence without
completing it: no reward, and nothing happens to the streak; a toast offers "Put back". A series can have an
**end date**; after its last occurrence nothing more is created, and nothing says so.

**Due times:** a task can carry a time ("Today · 3:00 pm"). It orders the day and feeds reminders, nothing else:
a time that has gone by is not "overdue" and is never shown differently. Only a task from an earlier *day* gets
the gentle "ready when you are".

**Typed dates:** in quick-add and in the editor's name field a date typed at the end (or start) of the name is
understood: "Call dentist tomorrow 3pm", "Pay rent on the 14th", "Gym Friday", "Dentist Jan 5 at 9am", "in 3 days",
"next week", "at noon". It is never applied behind the player's back: a chip shows what was understood
("Tomorrow · 3:00 pm ✕"). Keeping it saves "Call dentist" with that date; removing it keeps the words in the name
and sets no date. The reader is deliberately cautious, so names like "Read Friday Night Lights" or "Buy May
flowers" are left alone.

**Goals:** a title, notes, the landmark to build and the island to build it on. Tasks are attached to a goal.
When a goal has at least one task and all its tasks are done it becomes **ready**: the goal card celebrates
and offers **"That's everything — build it!"** next to **"Add more steps"**. Only that confirmation completes
the goal → `goal:completed` → landmark built with a ceremony. (A goal never completes on its own, so a
one-step goal can't be farmed and a goal is never closed before the player has listed everything.) Undoing a
task of a built goal reopens the goal, but the landmark and the one-time reward stay (never punish);
confirming again doesn't pay twice.

**Quest log tabs:** Today, Anytime, Upcoming, All, Goals, Done. Category filter chips. Overdue tasks are shown in
soft orange with "ready when you are".

- **Search:** one field above the tabs looks through names, notes and steps (and the history). It keeps filtering
  as you switch tabs, every tab shows how many matches it holds, and a tab with none points to the ones that do.
- **Sort:** open tasks can be listed Smart (each tab's own order, the default), by due date, by size (small first)
  or newest first. The choice is remembered.
- **Done is a real history:** everything finished, grouped by day ("Today · 3 done", "Yesterday", "Sat, Dec 19"),
  newest first, a page at a time with "Show more"; the latest completion of a task keeps its undo.

- **Today** is only what is due today, overdue, or pinned for today. Under it sits a short preview of Anytime
  (5 rows, "See all") so every task stays two taps from done.
- **Anytime** holds every open task with no date: no date, no rush. It is not a backlog to feel bad about.
- **Pin for today:** any task can be pinned for today. The pin belongs to that day; tomorrow it has simply
  lapsed and the task is back where it was, with no "missed" wording anywhere.
- **Pick up to 3 for today:** on a day where Today is empty and Anytime is not, opening the quest log offers
  a small card to choose up to three Anytime tasks to pin. "Not today" dismisses it; either way it does not
  come back that day.
- **Snooze / reschedule without the editor:** each task row has a "more" button (long-press on touch) with
  Today (pin) / Not today, Tomorrow, Next week, Clear date and Edit. Every move shows a toast with
  "Put back". Everything is keyboard operable.

**Two-tap rule:**
- Add: tap the floating **+** → quick-add sheet with the title field focused → type → tap **Add** (or Enter).
  Quick-add offers optional size chips and "Due today" / "Tomorrow" chips inline; full editor reachable via
  "More details".
- Complete: tap the **quest log** button → tap a task's checkbox. Also: the HUD "next up" chip has a
  checkbox (1 tap); it shows the pinned task, else the first Today task, else the first Anytime task.
- Undo: the completion toast has **Undo** (6 s); any done task can be unchecked from the Done tab.

## 5. Rewards & economy

Coins (spendable), Stars (lifetime total, thresholds unlock things — never spent, so they can't be lost),
XP (levels). All three come only from tasks (and from bonuses that wrap tasks).

### 5.1 Reward math (implemented in `src/quests/rewards.ts`, pure & unit tested)

| Size | Coins | Stars | XP |
|------|-------|-------|----|
| S | 10 | 1 | 10 |
| M | 25 | 2 | 25 |
| L | 50 | 3 | 50 |

Bonuses (each listed as a line in the celebration):
- **First task today:** +20 coins, +1 star, +10 XP.
- **Combo:** the Nth task completed today multiplies base coins and XP by `min(1 + 0.1·(N−1), 1.5)`. The 3rd
  and 5th tasks of a day also give **+1 star** each ("Combo star!").
- **Streak:** on the first task of a day, if the streak is ≥ 2 days: +`min(2·streak, 30)` coins.
- **Overdue cleared:** +10 coins, +5 XP ("Better late than great!" positive framing).
- **Subtasks:** +2 coins per completed subtask (max +10).
- **Goal step:** +5 coins, +5 XP when the task belongs to a goal.
- **Goal complete:** +100 coins, +5 stars, +100 XP (once per goal) — emitted on `goal:completed`, i.e. when
  the player confirms "build it".
- **Rare drop:** chance S 6 %, M 12 %, L 20 % (+5 % on the first task of the day). Rarity weights:
  common 50, uncommon 30, rare 14, epic 5, legendary 1. Picks an item whose `sources` include `drop`.

All coin/XP results are rounded to integers. RNG is injectable for tests.

### 5.2 Streaks (forgiving)
A day counts when it has ≥ 1 completion. Consecutive days extend the streak. If exactly one day is missed
and a **grace day** is available, the streak continues and the grace is consumed. Grace refills to 1 after
every 7 consecutive active days (max 1 banked). Otherwise the streak restarts at 1 with "Fresh start!"
copy — never "streak lost". Streak is *derived* from the completion log so undo is exact.

### 5.3 Levels
XP to go from level L to L+1: `50 + 25·L`. Level up: +50 coins and a celebration; every 5th level also grants
an item with source `level`.

### 5.4 Surprise gifts
After a completion: 12 % chance (and guaranteed on every 7th lifetime completion) that a random unlocked
villager sends a gift item (source `gift`). Gifts are revoked on undo only if the item hasn't been placed
or equipped (otherwise kept — never punish).

### 5.5 Undo
Undo reverts exactly the reward of that completion: coins/stars/XP subtracted (coins clamp at 0), dropped
item removed if still in inventory and unplaced/unequipped, villager quest progress decremented (unless the
quest was already claimed). Unlocks already claimed stay claimed.

## 6. Progression & unlocks

**Star Tree** (panel): every unlockable with a star threshold. A node becomes *available* when lifetime
stars ≥ cost, then the player taps **Claim** for a small ceremony. Node kinds:
- **Islands** (thresholds above). Travel requires the island claimed.
- **Villagers** (20 total, 2–3 per island, `unlockStars` ≥ their island's cost). Claiming = they move in.
- **Landmarks** (8+ types) available when creating goals.
- **Shop tiers** (items have `unlockStars`; the shop shows only unlocked items).
- **Tools**: net 3★, watering can 6★, fishing rod 15★, shovel 30★, camera 50★, umbrella 80★ — become
  purchasable in the shop.

**Shop:** a stall on every island (tap it or use the menu). Tabs: Today's picks (8 rotating unlocked items,
seeded by day), Furniture, Outfits, Tools, Seasonal. Prices 40–1200 coins.

**Inventory & decorating:** Decorate mode places items on a 1 m grid. Rotate, move, store. Placements
persist and are obstacles. Indoor pieces (furniture, decor, lighting, collectibles) go in the player's home;
garden pieces (outdoor items) go in an island's decor area; plants and standing wall pieces go in either.
Picking a piece in the wrong place answers with a friendly nudge, never an error.

**Star Blossoms** (past the last node): the tree never runs out. After the last fixed node (200★), every
25 lifetime stars opens one **Star Blossom**, claimed in the Star Tree as a choice of **one reward out of three**.
The rewards are the 24-piece *Starbloom* set (furniture, decor and lighting, garden pieces and plants, outfit
pieces) that cannot be bought, dropped or gifted; a blossom never offers something already chosen, and the same
three are offered however often the panel is reopened. When fewer than three keepsakes are left a 400-coin bundle
joins the choice, and once the set is complete every blossom pays the bundle, so there is always a next one.
Past 200★ the Star Tree keeps a line pinned at the top ("12★ to your next Star Blossom") and shows the next
blossom with a progress bar; it never says "everything unlocked". Blossoms waiting to be claimed light the same
menu badge and toast as any unlock, and claiming one gets a celebration card revealing the keepsake.
Blossoms count the highest star total ever reached: undoing a completion never takes a blossom or its reward
back, and earning those stars again never grants the same blossom twice.

### 6.1 Home

The player has their own plot on Sprout Cove, just off the plaza, marked with a "Your home" sign. It is
built only by finishing real tasks (lifetime count, which never goes down — undo keeps what was built):

| Lifetime tasks | Stage |
|---|---|
| 0 | Staked plot and signpost |
| 2 | Stone foundation |
| 5 | Timber frame |
| 10 | Finished cottage: door, windows that glow at night, chimney, pastel roof |

Each new stage gets a build ceremony at the plot (dust and sparkles; a plain swap with reduced motion), a
celebration card, a toast and a villager remark. Until it is finished the HUD shows a small house chip
(`3/10`), and the plot itself reports "Home: 3 of 5 tasks to the next stage".

Once finished, the door opens (action button "Go home", E, or tap the door) with a short fade into the
interior: a cutaway room with a doormat, a window that follows the real time of day and warm wall lamps.
The same controls work inside; "Go outside" at the door leaves. The game remembers being indoors across
reloads. The room starts 6×6 and grows through two Star Tree nodes (8×8 at 40★, 10×10 with a second
window at 100★); nothing already placed moves. Four wall colours and four floors are free from the
"Home style" control in the decorate toolbar. Saves from before the home existed get their island-placed
furniture packed back into the bag, with a one-time note.

**Catalog:** every item, grouped by category, discovered vs. undiscovered silhouettes, completion %.
Milestones at 10/25/50/100 discovered grant special furniture (items, never currency).

**Tool spots:** each island spawns up to 4 daily spots (bugs, fish, dig spots, thirsty flowers). With the
matching tool the player collects a collectible for the catalog. No coins — collection only.

**Landmarks:** built on the goal's island at the next free landmark slot; tap a landmark to see which goal built it.

## 7. Villagers

20 original animal villagers across 8 personalities (cheerful, sleepy, sporty, bookish, grumpy, dreamy,
fancy, shy) and 16 species. Each has a name, colors, signature hat/top, a babble voice (pitch + speed),
a catchphrase, a favorite task category, a bio and a birthday.

**Behavior:** wander between spots on their island, idle animations, face the player when near, turn
toward celebrations. Day/night: some go home (fade out) late at night, sleepy ones nap.

**Dialogue:** tap a villager or press Talk/E when near. Bottom dialogue box with name tag, typewriter text,
babble voice per character, tap to advance/skip. Lines chosen by context (time of day, season, recent
completions, streak, birthday, outfit compliment) with token substitution. 300+ lines total.

**Friendship:** hearts (0–10) grow only from real play: half a heart for the first chat of a day, a whole one
for claiming that villager's bonus quest. They never shrink, and there is nothing to grind. Three milestones
per villager:

| Hearts | Milestone | What it gives |
|---|---|---|
| 3 | Friends | a keepsake + 3 new lines from that villager |
| 6 | Close friends | a second keepsake + 3 more lines |
| 10 | Best friends | a wearable keepsake + a best-friend line in every chat + slightly better gift odds on their bonus quests (+10 points, max 60 %) |

Keepsakes are original items themed to the villager's personality (cheerful: Jar of Saved Confetti, High-Five
Trophy, Sunshine Necklace; sleepy: Pocket Nap Pillow, Dream Jar Nightlight, Dozy Cloud Scarf; and so on for
all eight). They cannot be bought, found or received any other way. Villagers of one personality share the
items, but each hands theirs over in their own words. The moment: the villager says it in the chat, then a
gift card shows the keepsake with their line. A milestone is given once and never taken back, whatever is
undone later. A save from before milestones existed gets everything its hearts already earned at once, with
a single quiet note ("2 friends saved 5 keepsakes for you") instead of a row of cards.
Wherever hearts are shown (dialogue box, Friends tab) the way to the next milestone is spelled out
("2 hearts to Close friends") with a small bar; hearts can be half full.

**Birthdays:** on their birthday a villager wears a party hat, greets the player with their own birthday
line and has a birthday wish instead of the usual bonus quest: finish any 2 tasks today. It counts by itself
like every bonus quest (earlier tasks of the day included, undo exact). Claiming it starts a little party:
confetti, everyone nearby hops, the villager cheers, and the player gets 60 coins, 1 star and a party
keepsake (cake slice, balloons or party hats, changing each year). Missing it costs nothing; it just ends
with the day. The Friends tab of the Bonus Quests panel lists the next birthdays. A 29 February birthday is
kept on 28 February in other years.

**Goal built:** when the player builds a finished goal, every villager in view hops with a little star
emote right away; after the celebration the nearest one cheers by name of the goal and a second one admires
the new landmark.

**Reactions:** on every completion the nearest villager on the island hops, plays a happy emote, and shows a
speech bubble line (`taskCompleted`, `bigTaskCompleted` for L, `streak`, `comboHigh`, `overdueCleared`...).

**Bonus quests:** each unlocked villager may have one quest per day (max 3 open at once; up to 3 start by
themselves each morning, others when you chat with a villager who has none). Quests *wrap real tasks*:
"Finish 3 tasks today", "Clear something overdue", "Do 2 health tasks", "Complete 1 big task", "1 task
before noon", "Finish a task with subtasks", "Make progress on a goal", "Reach a 4-task combo".
**There is nothing to accept.** A quest counts by itself from the start of the day: every matching task
finished today counts, also the ones done before the player ever talked to the villager, so doing your
tasks first and visiting later is never a mistake. Undoing a task takes exactly that task's credit back
(a finished quest reopens if it falls below its target). Talking to the villager shows the progress
("already at 1/2 today") and, once the quest is done, offers **Claim reward**: the reward (coins/stars,
+chance of an item) is handed over at that moment, by the villager or from the Bonus Quests panel, never
silently. A claimed reward stays claimed whatever is undone afterwards. Unfinished quests simply end with
the day (no message, nothing lost); a finished one stays claimable for 3 more days.
The Bonus Quests panel (Island Menu) lists today's quests with their progress without walking anywhere.

**Readability:** villager name tags pick dark or white text by contrast with the villager's accent colour
(at least 4.5:1). Reaction bubbles are as wide as their text (up to 264 px), stay on screen and move out
from under toasts.

## 8. World

- Procedural islands from `IslandDef` (seeded): rounded low-poly terrain with sand rim, cliffs, a pond or
  stream, trees/bushes/rocks/flowers instanced per biome, dock, shop stall, plaza, villager spots,
  landmark slots, decor area. Gentle animated water around.
- **Camera:** tilted fixed perspective (~50° pitch, narrow FOV 32°) following the player smoothly. Optional
  pinch/scroll zoom in a small range.
- **Movement:** floating virtual joystick (touch: it appears under the thumb anywhere in the lower corner on
  the stick's side, with a resting ring as a hint; ~11 % dead zone and an eased response), tap-to-walk on
  ground, WASD/arrows (+Shift run).
  Collisions with props, buildings, placed decor, landmarks, water edge.
- **Day/night:** real local time drives sky color, sun direction/intensity, ambient light, lamps & window
  glow at night, fireflies at dusk, stars at night.
- **Seasons:** real date (hemisphere setting) drives foliage tint, petals (spring), lush (summer), falling
  leaves (autumn), snow cover + flakes (winter).
- **Travel:** tap the dock → travel panel (map of unlocked islands) → short boat/fade transition.

## 9. Avatar

Chibi player character built from primitives: big head, small body, stubby limbs, dot eyes, blush.
Customization: name, skin tone, hair style (10) and color, eye color, blush. Outfit slots: hat, top, bottom,
shoes, accessory; each outfit item has a style, color, accent and pattern. Animations: idle bob, walk, run,
cheer (on completion), wave (on talk), sit. **Wardrobe** panel: owned outfit items by slot with live preview.

## 10. UI & HUD

- **HUD** (top): coins, stars, level ring; right: clock + season icon, streak flame (with grace pip), combo
  counter when ≥ 2 today. **Next-up chip** under it with a checkbox.
- **Bottom right:** big **+** (quick-add) and **Quest Log** button with today's count badge (Today only:
  due, overdue or pinned; never the Anytime pile).
- **Ready-to-claim chip** in the HUD chip row whenever something waits in the Star Tree ("New island ready!",
  "Star Blossom ready!", or a generic label; one word on phones). One tap opens the Star Tree.
- **Bottom left:** virtual joystick on touch devices. A **left-handed** setting mirrors the joystick/zoom and
  the action/quests/+ dock.
- **Welcome-back card:** the world never changes while the player is away. On the first open of a new day (not
  on a brand-new save, not during onboarding) one small card says what is on Today (count and the first
  three titles), how the streak stands, today's bonus quests and anything ready to claim, with buttons
  straight to the quest log, the Star Tree and Bonus Quests. Streak wording is always kind: a banked grace day
  is "looking after" the streak, a streak that is not running is "a fresh start", and nothing is ever a
  warning. The card is not a modal: tapping anywhere else puts it away and still does what the tap was for,
  so adding a task stays two taps. Once per day.
- **Contextual action button** (Talk / Shop / Travel / Use tool) when near something.
- **Menu** (top-left button): Wardrobe, Shop, Catalog, Decorate, Star Tree, Travel, Bonus Quests, Stats,
  Settings. Badges for available unlocks / claimable quests.
- **Toasts** for rewards and undo.
- **Onboarding** (skippable, 5 steps): welcome → name + look → meet the guide villager → add your first
  task (suggestion chips) → complete it → celebration → claim your first star unlock hint.
- **Settings:** volumes (master/music/sfx/voice), controls (vibration, left-handed layout), reminders
  (opt-in notifications), motion (auto/full/reduced), hemisphere, graphics quality, text speed, export save,
  import save, restore backup, install help, reset game (confirm).
- **Reminders (no backend, so with honest limits):** the app icon shows a badge with the number of Today
  quests still open (where the platform supports it). Notifications are opt-in from Settings, and permission
  is only requested by that switch: a soft note when a quest's due time arrives, and one good-morning note
  when the game comes to the front in the morning with things waiting. Wording is an invitation ("ready
  whenever you are"), never a demand. Tapping a notification opens the quest log. Reminders only work while
  the game is open or still alive in the background; once it is fully closed nothing can be sent, and
  Settings says exactly that.
- **Backup nudge:** at most every 14 days of play, and only once the save has real content, the welcome card
  carries one line offering to export a backup ("entirely up to you"), with "Not now".
- **Installed app:** long-pressing the app icon offers "Add a task" and "Quest log"; sharing text to Tidy
  Isles from another app opens quick-add with the text filled in. Settings → Install offers an install button
  where the browser provides one and "Share → Add to Home Screen" steps on iPhone and iPad; it is hidden once
  the game is installed.
- **Stats:** tasks done (today/week/all), last 7 days, a 12-week calendar of completions (a number in every day,
  so colour is never the only signal), best streak, by category, goals completed, level, lifetime stars,
  and coins earned from every source (tasks, goals, level-ups; never shown below the wallet balance).

Accessibility: every control is a real button with a label; focus rings; panels trap focus and close on
Escape; color is never the only signal (icons + text); reduced motion disables screen shake/confetti bursts
(replaced by a gentle fade + sparkle); text ≥ 14 px; tap targets ≥ 44 px; respects safe areas.

## 11. Juice

- **Task celebration sequence** (~2.2 s, skippable by tap): screen pop (scale 1.04 + spring), confetti burst
  from the checkbox, rising arpeggio sting (pitch rises with combo), haptic pattern, a card with base reward
  then each bonus line ticking in, coins/stars/XP counting up into the HUD, drop reveal with rarity glow,
  villager reaction bubble in the world. Bigger variants for L tasks, goals (landmark build + fanfare),
  level up, unlocks.
- **SFX** (all Web Audio synthesized): tap, open/close, toggle, add, complete, undo, coin, star, drop,
  rareDrop, levelUp, unlock, purchase, error, footstep, splash, gift, quest offer/complete, equip, place,
  pickup, travel, chime, pop, whoosh.
- **Babble voices:** per-character pitch/speed, syllable blips per typed letter.
- **Music:** generative, gentle, per island mood; soft chords + melody + light percussion; changes subtly
  with time of day; ducks during dialogue and celebrations. Starts after first user gesture.
- **Haptics:** `navigator.vibrate` patterns (light tick, success, big success), respecting settings. Light
  ticks on adding a task, ticking a checkbox, the action button and each zoom step.

## 12. Tech

TypeScript, Vite, React 19, react-three-fiber 9 (MeshToonMaterial, shared gradient), drei (sparingly),
Zustand 5, IndexedDB saves (+ localStorage fallback) with JSON export/import and backup, Web Audio API,
installable offline PWA (vite-plugin-pwa), mobile-first touch + keyboard/mouse. No backend.

**Performance budget (mid-range phone, 60 fps):** < 150 draw calls (instancing for vegetation), no real-time
shadows (blob shadows), DPR capped at 1.75 (auto quality drops to 1 if frame time > 20 ms), toon materials
cached, no per-frame React state updates (mutable refs + `useFrame`), geometry cached and shared.

## 13. Content targets

8 islands · 20 villagers · 150+ items (≥ 50 outfit pieces, ≥ 70 furniture/decor/plants/lighting,
6 tools, ≥ 20 collectibles, 24 Star Blossom exclusives, 27 keepsakes from friends and birthdays) · 8+ landmarks ·
300+ dialogue lines plus 12 friendship lines and 4 birthday lines per villager · 16+ villager quest templates.
