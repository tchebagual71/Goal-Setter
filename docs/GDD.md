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
errands, creative, self-care, or **Other**, the default when none is picked), size **S / M / L**, optional recurrence (daily, weekdays, weekly on chosen
weekdays, monthly; every N; optional end date), optional subtasks, optional goal, a sticky "Next up" pin, and an optional
"today" pin for one specific day.

**Recurring tasks:** completing one records the completion and creates the next occurrence with the next
due date (based on the due date, or today if none/overdue), the same time of day and the same goal. Undo removes
the spawned occurrence. **Skip this time** (row menu or editor) moves the task to its next occurrence without
completing it: no reward, and nothing happens to the streak; a toast offers "Put back". A series can have an
**end date**; after its last occurrence nothing more is created, and nothing says so.

**Once a day:** a recurring task pays once per calendar day. Checking off tomorrow's occurrence today is fine and is
recorded, but the reward was already given (see 5.1).

**Due times:** a task can carry a time ("Today · 3:00 pm"). It orders the day and feeds reminders, nothing else:
a time that has gone by is not "overdue" and is never shown differently. Only a task from an earlier *day* gets
the gentle "ready when you are".

**Typed dates:** in quick-add and in the editor's name field a date typed at the end (or start) of the name is
understood: "Call dentist tomorrow 3pm", "Pay rent on the 14th", "Gym Friday", "Dentist Jan 5 at 9am", "in 3 days",
"next week", "at noon". Parts of the day get a gentle default time (morning 9:00, afternoon 14:00, evening 18:00, night
20:00: "Gym Friday evening"), and "Standup 10:30" is read as a time in the morning hours. It is never applied behind the player's back: a chip shows what was understood
("Tomorrow · 3:00 pm ✕"). Keeping it saves "Call dentist" with that date; removing it keeps the words in the name
and sets no date. The reader is deliberately cautious, so names like "Read Friday Night Lights" or "Buy May
flowers" are left alone.

**Goals:** a title, notes, the landmark to build and the island to build it on. Tasks are attached to a goal.
When a goal has at least one one-off step and all of those are done it becomes **ready**: the goal card celebrates
and offers **"That's everything — build it!"** next to **"Add more steps"**. Only that confirmation completes
the goal → `goal:completed` → landmark built with a ceremony. (A goal never completes on its own, so a
one-step goal can't be farmed and a goal is never closed before the player has listed everything.) Undoing a
task of a built goal reopens the goal, but the landmark and the one-time reward stay (never punish);
confirming again doesn't pay twice.

**Ongoing habits:** a step that repeats without an end ("Water the herbs, every day") has no last time, so it never holds
a goal back. The goal card shows it under "Ongoing habits" with how often it was done. When the goal is built the player
chooses whether its habits **keep going** or **end with the goal**; everything already done stays either way. A goal of
nothing but habits says kindly that it needs one one-time step to have a finish line.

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

Gentle limits (never shown as a loss, undo stays exact):
- **Repeats:** a recurring task pays once per calendar day. Doing it again the same day is recorded and thanked
  ("Repeating quests pay out once a day"), earns nothing, and does not use up the combo.
- **Stars rest after 15:** from the 16th completion of a day tasks give coins and XP as usual but no stars. The 16th says
  "That's a big day! Stars rest after 15, coins keep coming"; after that nothing is said. Tomorrow starts fresh.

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
seeded by day and island; up to 3 come from that island's own furnishing set), Furniture (search and filter by
kind), Sets, Outfits, Tools, Seasonal. Prices 40–1200 coins. Items that reached the shop since the last visit are
marked "New". A heart pins up to 12 items; "Saving for" shows how many coins or stars each still needs.

**Furnishing sets:** 114 pieces in 15 matching sets: one per island (Clover Cottage, Peach Orchard, Driftwood Bay,
Fern Hollow, Lantern Festival, Frostlight Cabin, Sunbaked Adobe, Night Sky) and seven by theme (Sunny Kitchen,
Bubble Bath, Reading Nook, Music Room, Maker's Corner, Afternoon Tea, Garden Party). Every piece is sold in the shop
all year. The 19 wardrobe sets
are tracked the same way under Sets → Clothes. Finding all of a set pays one thank-you of 8% of its price (50–300
coins), so a set never pays for itself. The Outfits tab filters by where a piece is worn.

**Inventory & decorating:** Decorate mode places items on a 1 m grid. Rotate in quarter turns, move, store, undo and
redo, or store everything (with a confirmation). Placements persist and are obstacles, except rugs and paths, which
lie under furniture. Small pieces can stand on tables, dressers and shelves, and travel with them. The ghost is green
where a piece fits and red, with a reason, where it does not. Indoor pieces (furniture, decor, lighting, collectibles) go in the player's home;
garden pieces (outdoor items) go in an island's decor area; plants and wall pieces go in either.
At home, wall pieces hang on the back and side walls in two rows, clear of windows and lamps; in a garden older panels stand.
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
window at 100★); nothing already placed moves. Fourteen wall colours and thirteen floors are free from the
"Home style" control in the decorate toolbar. Saves from before the home existed get their island-placed
furniture packed back into the bag, with a one-time note.

**Catalog:** every item, grouped by category, discovered vs. undiscovered silhouettes, completion %.
Milestones at 10/25/50/100 discovered grant special furniture (items, never currency).

**Tool spots:** each island spawns up to 4 daily spots (bugs, fish, dig spots, thirsty flowers). With the
matching tool the player collects a collectible for the catalog. No coins — collection only.

**Landmarks:** built on the goal's island at the next free landmark slot; tap a landmark to see which goal built it.
A new one rises from the ground up in a wash of sparkles. Each has a small life of its own: smoke, flags, turning sails, lit windows at night.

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

**Little lives.** Left alone, villagers garden, fish, read, sit, stretch, admire the view or chat, by time of day and personality. They look
at the player nearby and greet more warmly as the friendship grows. From 15, 60 and 150 lifetime stars, one, two, then three friends from
other islands may drop by for the day.

**The little friend.** After 5 finished tasks a sprite starts following the player. Six kinds come with best-ever numbers (tasks, longest
streak, goals built), are chosen in the Friends tab and stay for good: a streak that ends takes nobody away. It can be asked to rest at home.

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

### 7.1 Seasons: festivals, travelers, the Gazette

**Festivals.** Eight a year, two per season, a week each, every one built on an island's theme (dates for the north;
the south gets them half a year apart, with its own seasons):

| Festival | Island | Days (north) |
|---|---|---|
| Petal Parade | Blossom Key | Mar 25 to 31 |
| Seedling Fair | Sprout Cove | May 6 to 12 |
| Little Boat Regatta | Pebble Shoals | Jun 19 to 25 |
| Ember Glow Days | Ember Mesa | Aug 1 to 7 |
| Mushroom Moon | Mossy Hollow | Sep 23 to 29 |
| Lantern Drift | Lantern Bay | Nov 6 to 12 |
| Snowglow Week | Frostberry Isle | Dec 27 to Jan 2 |
| Starwish Nights | Starfall Atoll | Feb 14 to 20 |

Every island celebrates: whichever plaza the player is on gets bunting, a stall and the festival's own pieces, and
villagers greet with it. Six steps wrap the player's real tasks (any task, a self-care task, two of a theme, a few
days or kinds, a goal step or big task, eight in all), in any order. They are worth 28 tokens; the stall's six items
cost 29 to 35 together. Nothing is ever lost: tokens keep, finished steps are paid out even if nobody collected them, and every
festival comes back every year with everything it had. The panel says so.

**Travelers.** Two days a week one of six visitors stands at the plaza with a pack: a rare piece for coins, a swap
for one find, or a tiny quest for one or two tasks of that day (thank-you: an item and 40 coins). Everyone comes by
again within a few weeks, so skipping one costs nothing.

**Island Gazette.** Once a week (Monday unless the player picks another day; if they are away, it waits) a small newspaper
about the week: what got done by category, the streak, goals, friends, finds, a moment of the week and what is coming
up. It never compares weeks and never mentions what was not done; an empty week is a restful one. Old issues stay.

**Calendar.** A month view of festivals, birthdays of neighbors, days a traveler came by, and open tasks by due date.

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
- **Day/night:** real local time drives the sun's direction and colour, the ambient light, the grade (§8.1),
  lamps, window glow, light pools and halos at night, fireflies at dusk, and the stars and moon path reflected
  in the sea.
- **Seasons:** real date (hemisphere setting) drives foliage tint, petals (spring), lush (summer), falling
  leaves (autumn), snow cover + flakes (winter).
- **Travel:** tap the dock → travel panel (map of unlocked islands) → short boat/fade transition.
- **Growth:** every island blooms with the stars earned since it was charted (§8.2).
- **The archipelago:** the player's other islands stand as small silhouettes across the water, in the
  directions the travel map shows them; the next island still to chart is a pale blank shape in the haze.

### 8.1 Art direction: the Living Chart

**The one idea.** The world is a hand-painted sea chart that has been folded up into a paper diorama. The
fiction already says new islands are *charted*; the picture says the same thing. Every finished task adds to
the chart, so the look and the point of the game are one: the more of your real life you tidy, the more of
the map is inked in, coloured and alive. Everything below follows from "painted chart + cut paper".

**Shape language.**
- *Cut paper layers.* Ground materials (sea bed, sand, grass, path, plaza, rock) meet at a crisp edge: a thin
  ink line, a soft shadow on the lower layer, a lit lip on the upper one. Never a blended gradient.
- *The land is stacked paper.* Every island is four sheets of cut paper, stepping up in tone from the shore to
  its crown, with contour lines where the sheets end. This is the signature: one screenshot, at any zoom, shows
  contour layers, and their four colours say which island it is (`layers` in `world/atmosphere.ts`).
- *The compass rose.* Every plaza carries one, with a graded chart border. It starts as an outline; each growth
  level (§8.2) inks in another pair of points and the last one gilds it. North is always up the screen.
- *Chart symbols as texture.* Flat colour carries the image; detail is drawn the way a cartographer would: a
  dotted course down every path, tick marks for grass, stipple for sand, strata lines on rock, depth bands,
  rhumb lines and small wave glyphs at sea.
- *Engraved shade.* Shaded sides and cloud shadows are filled with fine parallel pen strokes, locked to the
  world so they never swim, and gone before they would get too fine to draw. Never on characters.
- *Stacked, rounded, top-heavy silhouettes.* Trees are stacks of flattened puffs or tiered skirts; palms bow
  and droop; nothing is a single primitive. Each island owns a silhouette nobody else has (see the table).
- *Hard light, few steps.* Light falls in bands (shade, half-light, light, plus a low step for bounce), with
  the sun three-quarters from the side so every form shows a lit and a shaded face.

**Line and edge.** No outline pass and no inverted hulls. Edges come from three cheap things: the layer edges
drawn in the ground shader, a soft ink rim in the toon materials (surfaces that turn away from the camera
lean toward the island's ink), and blob contact shadows that pin every object to the ground. Characters do
not get the world rim: they keep the character lift and rim of the shading contract, so they always read.

**Colour: every island has an ink.** Shadows are never grey or black. Each island has one *ink* hue; shade,
rims, contact shadows and the deep sea all lean toward it, at a fixed brightness so nothing is crushed. The
ink is the complement or neighbour of the island's main colour, so the palette stays two-tone and readable:

| Island | Main | Ink (shade) | Haze | In the air | Signature shapes |
|---|---|---|---|---|---|
| Sprout Cove (meadow) | fresh green, lime crown | harbour blue | mint white | dandelion seeds | cloud trees, fruit trees, dandelion clocks |
| Blossom Key (orchard) | green shore, blossom-pink crown | plum | blush | petals | wind-shaped blossom trees, fallen petals |
| Pebble Shoals (beach) | sand dunes to pale green | teal | sea-glass | sea spray | bowing palms, striped parasols |
| Mossy Hollow (forest) | deep pine to moss | blue-green | moss mist (thickest) | glowing spores | tiered firs, giant mushrooms, ferns |
| Lantern Bay (harbour) | sea-teal to straw | navy | pale blue | paper-lantern motes | cypress flames, lantern strings |
| Frostberry Isle (snow) | ice blue to white | cobalt | frost | snow | snow-capped firs, snowmen |
| Ember Mesa (mesa) | red clay to amber | wine | apricot | embers | hoodoos, cacti, strata |
| Starfall Atoll (crystal) | violet to pale lilac | indigo | lavender | rising stardust | star willows, crystals |

**Time of day.** One grade, four moods, all from real local time:
- *Dawn:* long peach light, the thickest haze of the day, ink at its softest.
- *Noon:* clear and saturated; cloud shadows drift over land and sea; the least haze.
- *Dusk:* amber key light against the island's ink; haze warms; windows begin to glow.
- *Night:* the ink takes over the shade and the haze turns deep blue, but the ground stays readable; lanterns,
  windows, fires and crystals carry the picture with warm pools on the ground and soft halos in the air, and
  the sea shows the stars and a broken moon path.

**The sky is in the sea.** The camera looks down, so the sky is never on screen. We paint it where the player
looks: sun glitter and the moon path on the water, stars reflected in the night sea, cloud shadows crossing
the ground, haze gathering toward the top of the frame, a soft vignette that keeps the eye on the player.

**Weather moods** are part of an island's identity, not random weather: one drifting particle field per
island (table above), which the season can override (snow in winter, falling leaves in autumn on the leafy
islands, petals in spring).

**What we never do.** Pure black or grey shadows. Smooth photo-real gradients or noise that swims. Bloom, lens
flare, depth of field or any other full-screen pass. Outline hulls. Textures or asset files. A night so dark
the player cannot see where they are going. Effects that move when "reduce motion" is on (clouds and wind hold
still). Anything that imitates another game's look.

**How it is built** (so it stays cheap): the grade is a small patch applied to every toon material
(`src/core/three/toon.ts`), driven by a handful of shared uniforms that `world/scene/Environment.tsx` eases
once per frame from pure data (`world/atmosphere.ts`). The sea, the ground and the weather are one draw call
each. The low quality tier keeps the ink and the banded light and drops the extras (hatching, cloud shadows, vignette,
mist, sea glyphs and glitter, ground ticks, halos, neighbour islands, most particles).

### 8.2 Growth: the island keeps score

Each island has a growth level, **Quiet → Sprouting → Budding → Blooming → Flourishing → Radiant**, from the
stars earned since it was charted (6, 16, 32, 56 and 90 stars past its star cost). Growth is what the world
gives back for real work, so it is always visible and never taken away:

- **The compass rose** on the plaza is inked in, two points per level, and gilded when the island is Radiant.
- **Star blooms** open in drifts along the paths the player walks: 16, 34, 54, 76, then 100. They sway by
  day and glow softly at night.
- **Path lanterns** are lit along the way from the third level (2, 4, 6, 8), each with its pool and halo.
- **Life:** the share of butterflies and fireflies that are out rises with every level.
- **Golden blooms** ring the plaza: two for every Star Blossom claimed (up to 24).

The level is derived, not stored: it reads the lifetime star high-water mark that Star Blossoms keep, so
undoing a task never removes a flower, and the places come from the island's seed, so an island always grows
the same way (`src/world/growth.ts`, pure and unit-tested).

## 9. Avatar

Chibi player character sculpted in code: big head, small rounded body, shaped hands and feet, and a drawn face with
highlighted eyes, brows and mouth that blinks, smiles and talks.

**Look.** Name; 18 skin tones; 4 builds and 3 heights; face shape, nose, mouth, 8 eye shapes, lashes, brows; 30 hair
styles (short, medium, long, curls and coils, braids and locs, tied up, shaved, covered); facial hair; cheeks, freckles and
other face details. Hair, eyes, brows, cheeks and head coverings also take any color. Everything is free, can be changed at any time,
and no option is tied to another. **Surprise me** rolls a whole look; **Undo** steps back.

**Clothes.** Ten places to wear things: hat, top, one-piece, bottom, shoes, glasses, neck, back, in hand, trinket.
Hats decide what the hair does (free, flattened, tucked away). Owned pieces can be dyed for free, main color and trim. Up to 8 outfits
are saved with their dyes and worn with one tap.

**Wardrobe panel.** A live preview (drag to turn, pinch or button to see the face) stays above the tabs. Owned pieces come first;
below them is everything not found yet with how to get it, and a tap tries it on in the preview.

**Animation.** Idle breathing with weight shifts, blinks and glances; the head leads into turns; walk and run with arm swing and bounce;
cheer (on completion), wave (on talk), sit. Reduced motion keeps only the small movements.

**Emotes.** Tap yourself (or press F) for a ring of six: sit, bow, wave, cheer, dance, clap. Neighbours close by answer. Just for fun: no rewards.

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
  so adding a task stays two taps. It never covers the joystick, the zoom button or the dock, down to 320 × 568.
  Once per day.
- **Contextual action button** (Talk / Shop / Travel / Use tool) when near something.
- **Menu** (top-left button), a tidy sheet of two shelves: *Your quests* (Quest Log, Goals, Bonus Quests, Stats)
  and *Your island* (Star Tree, Shop, Wardrobe, Decorate, Catalog, Travel, Seasons, Settings). Badges for
  available unlocks / claimable quests.
- **Toasts** for rewards and undo.
- **Onboarding** (6 short steps, skippable at every one, replayable from Settings): welcome → name + look → meet the
  guide villager → **brain-dump**: jot down up to three real things, typed dates included, or nothing right now → check
  one off if it is already done, see the real celebration, what it earned, and an **Undo** right there (or "I'll do them
  later") → the **Star Tree** with "N★ to your first island" and a pointer to the home plot.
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

### 10.1 UI design system: cut paper, stitched seams, ink stamps

The interface is a desk of **cut-paper stickers** laid over the island. Three ideas, used everywhere and nowhere
else, are the signature:

1. **Die-cut pieces.** Anything that floats (HUD pieces, sheets, toasts, the dock) is paper with a white cut edge
   (`--edge`) and a **hard shadow cut straight down** (`--e-1..3`: 2 / 3 / 5 px, no blur for small pieces).
   **Pressing a piece pushes it down onto its shadow** (`translateY(cut)`, shadow to 0): the one press feel of
   the whole game.
2. **Stitched seams.** Every divider and section heading is a dashed thread (`--seam`), never a solid rule.
   A busy button "sews" (walking stitches) instead of spinning; the boot splash sews too.
3. **Ink stamps.** Whatever marks progress is stamped, slightly crooked: the check-off lands at −7°, its tick is
   drawn by the stroke, an ink ring spreads out. The app icon is the same stamp rising like a sun behind an island.

**Voice.** No font is downloaded: the stack starts at `ui-rounded` (SF Pro Rounded on iPhone, free and already
there), then common rounded faces, then the system face. A webfont would cost 30–60 kB per weight plus an offline
precache entry, for a face iOS already ships. Character comes from weight and setting instead: 900-weight
display type with tight tracking, uppercase kickers with open tracking (`--track-kicker`), tabular numerals on
every counter.

**Tokens** (`src/core/ui/theme.css`; every panel uses these, never raw values):

| Group | Tokens |
|---|---|
| Colour roles | `--c-bg`, `--c-panel` (paper), `--c-panel-2` (paper in shade), `--c-card` (top sheet), `--c-edge`, `--c-ink`, `--c-ink-soft`, `--c-line` (thread), `--c-cut` / `--c-cut-soft` (shadows), `--c-scrim`, `--c-hud` |
| Accents | `--c-mint` (primary) with `--c-on-mint`, `--c-mint-deep`, `--c-mint-ink`, `--c-mint-wash`; `--c-peach` / `--c-on-peach`; `--c-lemon` / `--c-on-lemon` / `--c-lemon-wash`; `--c-overdue` / `-wash` / `-ink`; `--cat-*`, `--rarity-*` |
| Space | `--sp-1..8` = 4 · 8 · 12 · 16 · 20 · 24 · 32 px |
| Radius | `--r-xs` 8, `--r-sm` 14, `--r-md` 18, `--r-lg` 22, `--r-pill` |
| Elevation | `--cut-1..3`, `--e-1` (chips), `--e-2` (buttons, tiles, rows), `--e-3` (floating cards, toasts), `--e-sheet` |
| Type | `--t-display` 26, `--t-title` 22, `--t-head` 18, `--t-body` 16, `--t-label` 14, `--t-micro` 12; inputs are never below 16 px (iOS would zoom) |
| Motion | `--d-1..5` = 90 (press) · 160 (small moves) · 240 (sheets, list moves) · 380 (stamps) · 560 ms (counters); `--ease-out`, `--ease-in`, `--ease-in-out`; `--spring`, `--spring-soft` (CSS `linear()` springs where supported, cubic-bezier otherwise) |
| Layout | `--tap` 44 px, `--safe-top/right/bottom/left`, `--kb-inset` (on-screen keyboard) |

**Light.** The paper follows the island's clock, subtly: `<html data-phase="dawn|day|dusk|night">` (set by the UI
from `useGameClock`) re-tints paper, thread, shadow and scrim only: warmer at dawn and dusk, cooler and deeper
at night. **Ink never changes**, so contrast holds in every phase; the browser `theme-color` follows the phase.

**States.** Every control has all of: rest; hover (only where a pointer can hover); press (sinks onto its
shadow); keyboard focus (3 px ink ring, 2 px offset); disabled (50 %, no shadow); busy (`<Button busy>`:
`aria-busy`, walking stitches, ignores presses). Selected chips are a wash + rim of their colour with ink text,
never white text on a pastel.

**Motion rules.** Only `transform` and `opacity` animate (two small painted strokes excepted: the stamp's tick and
the strike through a finished title). List changes use FLIP (rows glide to their new place);
a checked row stamps, strikes through, then leaves while the list closes up; undo brings it back into place.
Reduced motion (setting or system) keeps every state change and removes travel: fades instead of slides, no
springs, no stamp rotation.

**Icons.** One family, drawn for the game (`src/ui/icons.tsx`): 24 px grid, round caps and joins, 2.2 px stroke
for pictures and 2.8 px for the marks that are pressed most (plus, check, close, menu, chevrons), corners never
sharper than the stroke. Nothing is borrowed from another product.

**Sheets.** Every panel is the same sheet: bottom-anchored on phones (grab handle, `100dvh`-bounded, safe-area
padded on all four sides including a landscape notch), a centred dialog from 760 px. The body alone scrolls
(`overscroll-behavior: contain`, so nothing behind rubber-bands). On phones the header can be **pulled down to
close**: it follows the finger after 6 px, closes past 30 % of the sheet's height (at most 180 px) or on a flick
(≥ 0.6 px/ms after 28 px), and springs back otherwise. Close button, Escape and the scrim always do the same.
With the keyboard up the sheet sits on the keyboard (`--kb-inset` from `visualViewport`; on iPhone the last
measured keyboard height is applied at focus so the sheet does not jump when the keyboard animates in). With no
text field focused nothing is measured, so opening a sheet never forces a layout.

**Quest log.** Tasks start as high as possible: one row of search · sort · filter, the tabs, then the list.
Category chips are folded behind the filter button (folding them away also clears the filter). On Today the
player's own tasks come first; bonus quests follow. Sections ("TODAY 4 · Tue, Dec 22", "ANYTIME 6 · no date,
no rush", done days) are kickers on a seam. Rows are white cards; the checkbox is the stamp. On touch a row
**swipes right to finish, left to tomorrow** (commits past a third of the row, direction is decided once after
12 px so vertical scrolling is never hijacked); a one-line hint introduces it once, and the checkbox and the
"more" menu do the same things for everyone else. In the manual order (All tab, Smart sort) each row
has a **grip**: drag it and the rows it passes step aside, the list scrolls at its edges, and FLIP settles the drop;
the arrow keys on the grip and *Move up / Move down* in the row's menu (which stays open) do the same. Long lists render 30 rows, then 60 more each time the end comes near, and
rows off screen are skipped by the browser (`content-visibility`), so 1,000 tasks open as fast as 10.

**Quick add.** The field, then one-tap rails that scroll sideways: when (a date read from the words wins, then
Today / Tomorrow), size, category. A category the words point at ("buy…", "email…") steps to the front with a
sparkle and a dashed rim; it is offered, never applied. Pressing a chip or Add never takes focus from the field,
so the keyboard stays up for the next task.

**HUD hierarchy** (loudest first): the wallet (one sticker, coins | stars, split by a seam) and the Next-up card;
the menu button and the level ring; then status tags (clock, streak, combo, home…) as small quiet paper.
Only a tag that asks for a tap ("Claim!") is filled.

**Notices keep out of the way.** News nobody asked for (a ready unlock, a new companion, a claimable quest) waits while
a big celebration card has the screen and arrives after it. Undo, warnings and answers to a tap never wait. Several
ready unlocks are one line: "3 new unlocks ready in the Star Tree".

**Hooks for reward effects** (stable DOM contract; also in CONTRACTS §7): `[data-fx="coins|stars|level|streak"]`
on the HUD counters (each with `data-value`, a `[data-fx-icon]` to land on and a `[data-fx-number]`),
`[data-fx="task-check"][data-task-id]` on every check-off control (rows, Next up, onboarding), and
`[data-fx="next-up"]` on the Next-up card. `src/ui` exports `hudCounterEl` and
`taskCheckEl` for code that prefers functions; bumping and aiming at counters belong to juice.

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

### 11.1 The reward ladder

Ticking off a real task is the best-feeling thing in the game, and it scales with what was done. Six rungs:
`tick < pop < burst < big < milestone < spectacle` (`src/juice/ladder/ladder.ts` is the whole table; the
numbers below are standard intensity, full motion).

| Rung | When | Impact | Payout | Afterglow | Sound and touch |
| --- | --- | --- | --- | --- | --- |
| **tick** | a completion that pays nothing | small ring, 4 sparkles | none | faint world sparkle | melody note alone, `tick` |
| **pop** | small task | 40 ms held beat, screen pop 0.45, ring, local glow, 26 confetti | up to 6 pieces per counter | world burst 0.7, 0.8 s island sparkle | grace note + melody note + soft thump, `success`, music to 75 % for 1.1 s |
| **burst** | medium task | 60 ms beat, pop 0.8, 48 confetti | up to 9 pieces | burst 1.0, 1.2 s | adds a harmony note, an echo and an airy tail, music to 60 % |
| **big** | large task | 90 ms beat, pop 1.25, 84 confetti + two corner cannons + rain, warm screen bloom | up to 14 pieces | burst 1.4, 2.2 s | full figure with bass and shimmer, `big`, music to 40 % |
| **milestone** | level up, bonus quest, gift, Star Tree unlock, home stage | 60 confetti, bloom, card with hero art | reward pieces fly from the card | 1.6 s | fanfare moved into the island's key, music held down while the card shows |
| **spectacle** | goal built, island charted, home finished | 100 confetti + cannons + 130 rain, bloom | up to 16 pieces | burst 1.5, 3.5 s | fanfare, `big`, music to 30 % |

**The four layers of a completion, in order**

1. **Anticipation** (finger down, before anything is committed): the checkbox sinks to 88 %, a soft "tok"
   plays, the lightest haptic fires and a few motes are drawn in under the finger; it springs back on release.
   The sound is scheduled inside the pointer-down handler (target: under 30 ms from touch).
2. **Impact** (the instant the task is done): a tiny squeeze of the whole screen (the held beat), then the
   burst from the spot that was pressed: ring, glow, confetti. The sound comes first and is never delayed.
3. **Payout**: coins, stars and XP fly from that spot to their HUD counters. The counter holds the old
   number while pieces are in the air, climbs as each lands (a soft climbing tick, the glyph hops), and ends
   on the exact total. The card counts silently: the pieces landing are the sound of being paid. Where the toast
   and the card hide the HUD (a phone with the quest log open) the pieces land on the card's own totals instead,
   so the payoff is always seen.
4. **Afterglow**: the avatar cheers, the nearest villager reacts, confetti and coins rise around the
   avatar in the world, and slow motes drift up across the island for a second or three.

**The day's tune.** Each completion plays the next note of a rising 16-note melody in the pentatonic of the
key the island's music is in, so combos build a phrase instead of repeating a jingle. Past sixteen it
riffs on its last bar. The card draws the tune so far as a row of dots at note height, newest popping in.
Level-up, unlock, gift and drop fanfares are transposed into the same key.

**Variable rewards open with suspense.** A drop, a villager's gift or a Star Blossom keepsake arrives as a
wrapped box in neutral colours that wobbles faster and faster under a rising trill for about a second,
then opens in its rarity colour with its own sting. The rarity is never shown before the box opens.

**Rhythm moments** (all read from the completion itself, so undo takes them back; none can be missed):
*first one today* (a sunrise flourish), *streak milestones* at 3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 250,
300, 365 days, then every 100 and every year (on the task that grew the streak), and *that was the last
one for today* when the last due / overdue / pinned task is done: a resolving cadence, a long soft island
sparkle and a line on the card. Nothing marks a day without tasks, a streak that restarted or a list left open.

**Rules the ladder keeps**

- **Never in the way.** A task card is not modal: it takes no taps (except its small Continue chip) and no
  focus, leaves after about two seconds, and merges with the next completion. Big cards dim the world and
  continue on any tap; a tap that lands on the + button, the quest-log button, a checkbox or a toast button
  under them also does what it was for. Adding and completing stay two taps at every moment.
- **Undo is exact and quiet.** Pieces in the air stop and fade, the counter drops back to the true number,
  the completion leaves its card (the card closes if it was the only one), world sparkles settle, and a soft
  falling note plays. Nothing lands late.
- **Stacking.** Completions in the same instant share one burst; each still plays its note and pays out.
  Sounds are voice limited and sit behind a limiter.
- **Celebration intensity** (Settings): *Calm* (no held beat, bloom, cannons or rain; under half the
  confetti; still sparkles), *Standard*, *Party* (half as much again, and medium tasks rain a little).
- **Reduced motion** is a still celebration that is still a reward: no pop, burst, flight or bloom; a soft
  glow where the task was, a few sparkles that fade in place, the full sound and haptics, and the counters
  count up on their own.
- **Photosensitivity.** No effect flashes more than three times a second however fast tasks are ticked
  (`src/juice/fx/flashGuard.ts`): screen-wide blooms are at least 0.8 s apart, never brighter than 14 %
  warm white, and fade in and out rather than switching; local glows are at least 0.34 s apart and small.
- **Budget.** One canvas and one fixed pool of 360 particles for everything on screen (one sprite atlas,
  no allocation while running, no React commits per frame, the loop stops when the pool is empty); in the
  world, three instanced meshes that draw nothing when idle. A celebration asks for at most 300 pieces.
  Effects run on real time, not frames: on a phone that only manages 4 fps they skip frames rather than slow
  down, and a counter is never held longer than 4 s whatever happens to its pieces.

## 12. Tech

TypeScript, Vite, React 19, react-three-fiber 9 (MeshToonMaterial, shared gradient), drei (sparingly),
Zustand 5, IndexedDB saves (+ localStorage fallback) with JSON export/import and backup, Web Audio API,
installable offline PWA (vite-plugin-pwa), mobile-first touch + keyboard/mouse. No backend.

**Performance budget (mid-range phone, 60 fps):** < 150 draw calls (instancing for vegetation), no real-time
shadows (blob shadows), no full-screen post passes (the grade lives in the materials, §8.1), shaders compiled
when a place is mounted (behind the travel transition) rather than on first sight, DPR capped at 1.75 (auto quality drops to 1 if frame time > 20 ms), toon materials
cached, no per-frame React state updates (mutable refs + `useFrame`), geometry cached and shared.

## 13. Content targets

8 islands · 20 villagers · 150+ items (≥ 50 outfit pieces plus the 123-piece wardrobe below, ≥ 70 furniture/decor/plants/lighting plus the 114 furnishings of §6,
6 tools, ≥ 20 collectibles, 24 Star Blossom exclusives, 27 keepsakes from friends and birthdays) · 8+ landmarks ·
300+ dialogue lines plus 12 friendship lines and 4 birthday lines per villager · 16+ villager quest templates.

### 13.1 Wardrobe collection

123 wearables in 19 named sets, each its own procedural design (color changes are what dyeing is for): 13 tops,
9 outerwear, 9 one-pieces, 16 bottoms, 16 pairs of shoes, 22 headwear, 4 glasses, 4 neckwear, 5 bags, 4 back pieces,
14 held items and 7 trinkets.

- **Island sets (8, 55 pieces):** Sprout Morning, Orchard Petal, Tidewalker, Mossy Ramble, Harbor Evening, Frostberry
  Cabin, Sunstone Trail, Stardrift. Each piece reaches the shop at its island's star cost or up to 15★ later.
- **Season sets (4, 21 pieces):** First Bloom, Long Sunny Days, Leaf Pile, First Snow. Sold only in their season and
  never dropped or gifted, so they cannot turn up out of season.
- **Mood sets (7, 47 pieces):** Everyday Easy, Gentle Drape (head wraps and long, loose layers), Slow Morning, Green
  Thumb, Puddle Day, Party Night, Dress-Up Box.

Every piece is sold in the shop; 20 can also arrive as gifts, 15 as rare drops and 1 as a level reward. Prices run from
45 to 1,050 coins. Basics stay at 120 or less, and the whole collection costs about 24,000 coins, roughly 90 days of
a medium player's earnings. Names and descriptions never assume who a piece is for.
