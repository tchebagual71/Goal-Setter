# Tidy Isles — Contracts

This file is the source of truth for how modules fit together. Shared code lives in `src/core/` and is
edited **only by the lead**. If you need a contract change, implement against the closest existing contract
and report the requested change in your summary.

- Types: `src/core/types.ts`
- Event bus: `src/core/events.ts` (`bus.on/once/emit`, typed by `GameEvents`)
- Save system: `src/core/save.ts` (§6), what a save leaves out: `src/core/compact.ts`, encodings of copies: `src/core/save-codec.ts`
- Code splitting: `src/core/lazy.tsx` (`lazyComponent` for panels, `loadWhenIdle` for data the first frame does not need)
- Test mode: `src/core/e2e.ts` (`E2E_MODE`; `?e2e` runs on its own database)
- Time: `src/core/time.ts` (always use `now()`, `todayKey()`; never `Date.now()` in game logic)
- RNG: `src/core/rng.ts` (`mulberry32`, `hashString`, `pick`, `weightedPick`, `defaultRng`)
- Ids: `src/core/ids.ts` (`uid(prefix)`)
- Input: `src/core/input.ts` (`inputState`, `setJoystick`, `shapeStick`)
- Platform: `src/core/platform.ts` (install prompt, app icon badge, local notifications; re-exported by `src/core/pwa.ts`, which adds the service worker registration)
- Settings store: `src/core/settings.ts` (`useSettings`, `getSettings`)
- UI store: `src/core/ui-store.ts` (`useUI`: panels, quick-add, decorating, toasts)
- UI kit: `src/core/ui/kit.tsx` (`Button`, `IconButton`, `Panel`, `Tabs`, `CoinIcon`, `StarIcon`, `Swatch`) + `src/core/ui/theme.css`
- 3D helpers: `src/core/three/toon.ts` (`toonMaterial`, `toonGradient`), `src/core/three/PrimitiveModel.tsx`
- Composition: `src/core/App.tsx`, boot: `src/core/main.tsx`

## 1. Folder ownership

| Folder | Owner | Notes |
|--------|-------|-------|
| `src/core/**`, `docs/**`, root config, `README.md`, `e2e/**` | lead | shared; others read only |
| `src/quests/**` | Quests | task & goal model, recurrence, reward math, streaks, quest persistence |
| `src/world/**` | World | islands, camera, movement, collisions, day/night, seasons, travel, tool spots |
| `src/avatar/**` | Avatar | player model, customization, outfits, wardrobe |
| `src/villagers/**` | Villagers | NPC models & behavior, dialogue system, friendship, villager quests |
| `src/seasons/**`, `src/content/seasons/**`, `src/content/items/festival.ts` | Seasons | festivals, traveling visitors, weekly Island Gazette, calendar |
| `src/progression/**` | Progression | wallet, levels, unlock tree, shop, catalog, inventory, decorating, landmarks, gifts |
| `src/ui/**` | UI | HUD, quest log, quick-add, task editor, goals, travel, settings, stats, onboarding, touch controls, panel host |
| `src/juice/**` | Juice | audio engine, sfx, music, babble, haptics, particles, celebrations |
| `src/content/**` | Content | typed data: islands, villagers, items, landmarks, dialogue, quest templates |

**Rules**
1. Only edit files in your folder. Tests live next to code as `*.test.ts(x)` in your folder.
2. Import other modules **only through their `index.ts(x)`** public API (listed below). Never deep-import.
   `src/core/**` and `src/content/**` may be imported freely (content via its index). `src/core` itself knows feature
   modules only in its composition files (`App.tsx`, `main.tsx`, `integration.ts`, `test-hooks.ts`), and `src/content`
   imports only core. `npm run lint` enforces all of this for shipped code; tests may reach for another module's seams.
3. Side effects across modules go through the event bus. Direct calls are allowed only to the public
   actions listed here.
4. No per-frame React state. Per-frame data lives in mutable objects (`playerRuntime`, refs) and `useFrame`.
5. All 3D materials via `toonMaterial()`. All geometry built in code (no asset files). Cache geometries.
6. CSS: put your styles in your folder (`*.css` imported by your components), class names prefixed with
   your module (`ql-`, `hud-`, `wd-`, `shop-`, `dlg-`, `cel-`...). Use theme variables from `theme.css`.
7. Every interactive DOM element must be a `<button>`/`<input>` (or have role + keyboard support) with an
   accessible name. Minimum 44 px tap targets.
8. No `TODO`, stubs, placeholder text or `console.log` in finished code.
9. Strict TypeScript, no `any` (use `unknown` + narrowing). `npx tsc -b` must pass for your folder.
10. Persisted state: register a slice with `registerSlice` at module load and call `persistStore(store, selector)`
    so changes autosave. Slice keys: `quests`, `progression`, `avatar`, `villagers`, `world`, `ui`, `settings` (core).
11. Respect `getSettings().reducedMotion` for any big motion; respect volumes/haptics settings.

## 2. Boot order

`main.tsx`: `initQuests() → initProgression() → initAvatar() → initVillagers() → initWorld() → initJuice()
→ initUI() → attachKeyboard() → loadGame() → render <App/>`.

`init*()` attaches bus listeners (idempotent: guard against double init). Stores register their save slice
at import time. `loadGame()` hydrates every slice (or calls `reset()` on a fresh game) and then emits
`save:loaded { fresh }`. Core emits `day:changed` when the local day rolls over. **On a fresh game** progression grants starter items, avatar equips starter
outfit, villagers seed day-one state, UI shows onboarding (`settings.onboarded === false`).

## 3. Scene composition (`App.tsx`)

```tsx
<Canvas camera={{ fov: 32 }}>
  <WorldScene player={<PlayerAvatar />}>  {/* world: sky, lights, terrain, water, props, camera, player controller */}
    <Villagers />                          {/* villagers */}
    <PlacedDecor />                        {/* progression */}
    <Landmarks />                          {/* progression */}
    <WorldEffects />                       {/* juice: sparkles, 3D confetti at player */}
  </WorldScene>
</Canvas>
<TravelOverlay />       {/* world: fade/boat transition */}
<UIRoot />              {/* ui: HUD, FAB, panels (PanelHost), toasts, joystick, onboarding, decorate toolbar */}
<DialogueBox />         {/* villagers */}
<CelebrationOverlay />  {/* juice */}
```

World places `player` inside a group that it moves every frame (position = `playerRuntime`, rotation =
`playerRuntime.facing`). The avatar model is centered at its feet, facing +Z.

Z-index layers (DOM): HUD 10, joystick 12, welcome-back card 20, panels 50, toasts 55, dialogue 60, celebration 80, onboarding 90.

## 4. Module public APIs

### 4.1 Quests — `src/quests/index.ts`

```ts
export const useQuests: UseBoundStore<StoreApi<QuestsState>>;
interface QuestsState {
  tasks: Task[];                 // open AND done (done kept for history; recurring spawns new open tasks)
  goals: Goal[];
  completions: CompletionRecord[]; // newest last; source of truth for streak/combo/stats/undo
  streak: StreakState;
  addTask(draft: TaskDraft): Task;                         // emits task:added
  updateTask(id, patch): void;                             // emits task:updated
  deleteTask(id): void;                                    // emits task:deleted (completions kept)
  completeTask(id): CompletionRecord | null;               // computes reward, commits, emits task:completed, streak:changed (never goal:completed)
  uncompleteTask(id): boolean;                             // undo latest completion of that task; emits task:uncompleted (+goal:reopened if the goal was complete)
  undoLastCompletion(): boolean;
  toggleSubtask(taskId, subtaskId): void;                  // emits subtask:toggled
  reorderTask(id, toIndex): void;
  addGoal(draft: GoalDraft): Goal;                         // emits goal:added
  updateGoal(id, patch): void;
  completeGoal(id, opts?: { habits?: 'keep' | 'end' }): boolean; // player's explicit "build it": only for a ready goal; emits goal:completed
  putBackTasks(snapshots: Task[]): void;                   // re-adds deleted tasks as they were (undo for ended habits); emits task:added
  deleteGoal(id, deleteTasks: boolean): void;              // tasks detach (goalId=null) unless deleteTasks
}
// selectors (pure, take state):
export function selectOpenTasks(s): Task[];
export function selectTodayTasks(s, today?: DayKey): Task[]; // overdue + due today + pinned for today (NOT undated tasks)
export function selectAnytimeTasks(s, today?: DayKey): Task[]; // open, no due date, not pinned for today
export function isPinnedToday(task, today?): boolean;        // task.pinnedDay === today, or the sticky `pinned` flag
export function isForToday(task, today?): boolean;
export function isGoalReady(s, goalId): boolean;             // active, ≥ 1 one-off step, every one-off step done (derived, not stored)
export function selectReadyGoals(s): Goal[];
export function snoozePatch(action: SnoozeAction, today?): TaskPatch; // 'pinToday' | 'unpinToday' | 'tomorrow' | 'nextWeek' | 'clearDate'
export function selectUpcomingTasks(s, today?): Task[];
export function selectDoneTasks(s): Task[];
export function selectOverdue(s, today?): Task[];
export function isOverdue(task, today?): boolean;
export function tasksCompletedOn(s, day: DayKey): number;
export function goalProgress(s, goalId): { done: number; total: number }; // one-off steps only
export function isHabit(task): boolean;                      // repeats without an end date
export function goalHabits(s, goalId): { open: Task[]; timesDone: number };
export function selectStats(s): QuestStats; // { today, week, allTime, byCategory, goalsCompleted, bestStreak, currentStreak }
export function nextDueDate(rec: Recurrence, fromDay: DayKey): DayKey;
export { computeReward, DROP_CHANCE, BASE_REWARD } from './rewards';
export function initQuests(): void;
```
`computeReward(ctx: RewardContext, rng?: Rng): RewardBreakdown` where `RewardContext = { task, tasksTodayBefore,
streakDaysAfter, isFirstOfDay, wasOverdue, completedSubtasks, dropTable: ItemDef[], repeatToday?: boolean }`.
`tasksTodayBefore` leaves out same-day repeats. See "Gentle limits" in section 8.

`completeTask` on a recurring task: marks this instance done, then creates the next open instance (same fields
including `goalId` and `dueTime`, fresh subtasks unchecked, `dueDate = nextDueDate`), records `spawnedTaskId`.
When the series has an end date (`recurrence.until`) and the next occurrence would fall after it, nothing is
spawned (`spawnedTaskId: null`).

### 4.2 World — `src/world/index.tsx`

```ts
export const playerRuntime: { x: number; y: number; z: number; facing: number; moving: boolean; running: boolean };
export const useWorld: UseBoundStore<StoreApi<WorldState>>;
interface WorldState {
  currentIsland: IslandId;
  traveling: boolean;                    // true during the travel transition
  travelTo(id: IslandId): boolean;       // false if not unlocked (progression.isIslandUnlocked) or already there
  nearby: NearbyTarget | null;           // what the contextual action button would do
  spots: Record<IslandId, DailySpot[]>;  // today's tool spots (persisted per day)
}
type NearbyTarget =
  | { kind: 'villager'; id: VillagerId }  // set by villagers via setNearby
  | { kind: 'shop' } | { kind: 'dock' }
  | { kind: 'spot'; spotId: string; spotKind: SpotKind }
  | { kind: 'landmark'; goalId: string };
export function setNearby(target: NearbyTarget | null, priorityDistance: number): void; // closest wins
export function triggerInteract(): void;   // performs the nearby action (UI action button / E key)
export function getIslandLayout(id: IslandId): IslandLayout; // deterministic, cached
export function heightAt(id: IslandId, x: number, z: number): number;
export function isWalkable(id: IslandId, x: number, z: number): boolean; // land, not water, not blocked
export function registerObstacle(id: string, islandId: IslandId, x: number, z: number, radius: number): void;
export function unregisterObstacle(id: string): void;
export function walkTo(x: number, z: number, onArrive?: () => void): void;  // tap-to-walk target; onArrive fires when within 0.6 m
export function TravelOverlay(): JSX.Element;       // DOM overlay for the island travel transition (mounted by App)
export function useGameClock(): GameClock;          // re-renders at most every 30 s
export function getClock(): GameClock;
export function WorldScene(props: { children?: ReactNode; player?: ReactNode }): JSX.Element;
export function initWorld(): void;
```
Interaction: `triggerInteract()` → villager: `villagers.startTalk(id)`; shop: `useUI.openPanel('shop')` +
`world:shopTap`; dock: `openPanel('travel')` + `world:dockTap`; spot: if the player owns the matching tool
(`progression.hasTool(kind)`), emit `world:spotUsed` and remove the spot, else toast "You need a …";
landmark: `world:landmarkTap`. Tapping these objects in 3D walks to them then interacts.
Island travel emits `world:islandChanged`. Ground taps emit `world:groundTap` (decorate mode consumes them).

### 4.3 Avatar — `src/avatar/index.tsx`

```ts
export const useAvatar: UseBoundStore<StoreApi<AvatarState>>;
interface AvatarState {
  look: AvatarLook;                      // name, colors and every LOOK_OPTIONS field (core/types.ts)
  equipped: EquippedOutfit;              // by WearSlot
  dyes: Record<ItemId, ItemDye>;         // { main?, accent? }; only colors that differ from the item's own
  outfits: SavedOutfit[];                // { id, name, equipped, dyes }, at most 8
  history: AvatarSnapshot[];             // undo steps, not saved
  setLook(patch: Partial<AvatarLook>): void;
  equip(itemId: ItemId): void;           // slot = wearSlotOf(item); must be owned; emits avatar:outfitChanged
  unequip(slot: WearSlot): void;
  dye(itemId: ItemId, dye: ItemDye | null): void;   // free; ignores parts the item does not declare
  randomize(wardrobe?: readonly ItemId[]): void;    // look, plus clothes when owned ids are given
  undo(): void;                          // look, clothes and dyes; not the name
  saveOutfit(name?: string): boolean;    // false when full
  overwriteOutfit(id: string): void; renameOutfit(id: string, name: string): void;
  wearOutfit(id: string): void;          // skips pieces no longer owned
  deleteOutfit(id: string): void;
}
export function Avatar(props: { look: AvatarLook; equipped: EquippedOutfit; dyes?: Dyes; anim: AvatarAnim; scale?: number; stage?: 'world' | 'studio' }): JSX.Element; // r3f
export function PlayerAvatar(): JSX.Element;     // r3f; reads stores + playerRuntime for walk/run/idle, cheers on task:completed
export function AvatarPreview(props: { look?; equipped?; dyes?; size?: number; anim?: AvatarAnim; face?: boolean; onFaceChange?; turn?: number }): JSX.Element; // DOM: own <Canvas flat>; drag turns, pinch or wheel zooms
export function CharacterCreator(props: { onDone(): void }): JSX.Element; // DOM: name and every look option (used by onboarding)
export function WardrobePanel(): JSX.Element;    // Panel; wear, try on, dye, look, saved outfits
export function ItemThumb(props: { itemId: ItemId; size?: number; dyes?: Dyes; fallback?: ReactNode }): JSX.Element; // DOM, lazy: picture from the real model; fallback until drawn and without WebGL
export function ModelThumb(props: { model: ModelSpec; size?: number; fallback?: ReactNode }): JSX.Element; // DOM, lazy: the same for furniture and landmarks
export function playEmote(kind: PlayerEmote): void;                     // wave | cheer | dance | clap | bow | sit; nothing is saved or earned
export function onPlayerEmote(fn: (kind: PlayerEmote) => void): () => void;
export const useEmoteWheel: UseBoundStore<StoreApi<{ open: boolean; setOpen(open: boolean): void }>>; // the wheel itself is drawn by PlayerAvatar
export function wearSlotOf(item: ItemDef | undefined): WearSlot | null;
export function isEquipped(itemId: ItemId): boolean;
export const STARTER_OUTFIT: Partial<EquippedOutfit>;
export function initAvatar(): void;
```
Outfit items come from `progression` inventory (`useProgress.getState().inventory`) filtered to `ItemDef.outfit`.

**Wear slots** (`WEAR_SLOTS`): `hat, top, dress, bottom, shoes, glasses, neck, back, held, accessory`. Shops and albums still group by
the coarse `outfit.slot`; where a piece is worn comes from `outfit.wear`, or from slot + style when it is not set (`dress` and
`overalls` styles are one-pieces; see `wear.ts`). A `dress` and a `top` replace each other. `outfit.legs: 'hide'` hides the bottom under a one-piece.
`outfit.dye: { main?, accent? }` names the dyeable parts for the picker; `{}` means not dyeable; absent means both.

**Rig** (`rig.ts`): one skeleton; all solid parts merge into one skinned mesh with vertex colors, plus one mesh per patterned
garment, one for glass and one for the drawn face, so a character costs 2–5 draw calls. Parts (`parts.ts`, and wearable models from
content) are authored in the *original* body dimensions; `bodySpace.ts` warps them to the current build and height. Anchors:
`root, torso, head, armL, armR, legL, legR, handL, handR` (`hand*`: palm center, +Y up the arm, +Z forward). Each frame only moves
bones and one face uniform: no React commits, no allocations. Wardrobe pictures come from one hidden shared renderer (`thumbs.tsx`).
A renderer leaves a listener on every material and texture it draws, so anything drawn by a renderer that comes and goes (previews,
thumbnails) must own its materials: `stage: 'studio'` rigs do, and dispose them with themselves. Never hand them a shared one.

**Emotes.** Tapping the player's own avatar, or F, opens six buttons around them (`data-testid="emote-wheel"`, in `.ui-root`; closed by
walking, Escape, a tap elsewhere, any panel, a chat or a celebration). Villagers within 6 m answer; the companion joins a cheer or dance.

### 4.4 Villagers — `src/villagers/index.tsx`

```ts
export const useVillagers: UseBoundStore<StoreApi<VillagersState>>;
interface VillagersState {
  quests: VillagerQuest[];
  friendship: Record<VillagerId, number>;    // 0..100 (10 per heart)
  lastTalkDay: Record<VillagerId, DayKey>;
  milestones: Record<VillagerId, number>;    // friendship tiers already granted (0..3); never lowered
  birthdayQuestDay: Record<VillagerId, DayKey>; // the day a villager's latest birthday quest started
  party: { villagerId: VillagerId; key: number } | null; // not persisted: a birthday party just started
  talkingTo: VillagerId | null;
  dialogue: { villagerId: VillagerId; lines: string[]; index: number; choices?: DialogueChoice[] } | null;
  claimQuest(id: string): void;              // only for status 'complete'; emits villagerQuest:claimed + reward:grant
  refreshDaily(): void;                      // expire, start today's quests (once a day), credit today's completions
  syncQuests(): void;                        // re-credit today's completions to today's quests (idempotent)
  startTalk(id: VillagerId): void;
  advanceDialogue(): void;
  endTalk(): void;
}
export function Villagers(): JSX.Element;               // r3f: unlocked villagers on current island (+ reaction bubbles)
export function VillagerModel(props: VillagerModelProps): JSX.Element; // r3f: def, anim? or a per-frame controller; 2 draw calls (body, face) + shadow
export function react(who: VillagerId | 'nearest' | 'all', kind: ReactionKind, at?: { x; z; radius? }): VillagerId[]; // cheer | wave | surprise | laugh | gift | nod | admire
export function DialogueBox(): JSX.Element;             // DOM: typewriter + babble, choices (claim reward / later)
export function VillagerQuestsPanel(): JSX.Element;     // Panel: ready-to-claim quests + today's quests with progress
export function BonusQuestSummary(): JSX.Element | null; // DOM: compact list of the same quests for other surfaces; null when none
export function selectTrackedQuests(s, today?: DayKey): VillagerQuest[]; // ready to claim first, then today's in progress
export function labelInk(background: string): { color: string; dark: boolean; contrast: number }; // readable text on an accent
export function VillagerPortrait(props: { villagerId: VillagerId; size?: number }): JSX.Element; // DOM SVG face
export function startTalk(id: VillagerId): void;
export function claimableQuestCount(): number;
export function sayLine(villagerId: VillagerId, context: DialogueContext, tokens?: Record<string, string>): string;
export function initVillagers(): void;
// Friendship milestones and birthdays (read-only helpers for other surfaces):
export function isBestFriend(id: VillagerId): boolean;
export function heartsOf(friendship: number): number;   // whole hearts 0..10
export function bondProgress(friendship: number, tiers): BondProgress; // tier, tierName, next {name, hearts, toGo}, fraction
export function bondText(p: BondProgress): string;      // "2 hearts to Close friends" | "Best friends"
export function isBirthdayOn(birthday: { month: number; day: number }, day: DayKey): boolean;
export function nextBirthday(birthday, today: DayKey): { day: DayKey; inDays: number };
export function upcomingBirthdays(defs, today: DayKey, limit?: number): UpcomingBirthday[]; // soonest first
export function birthdayLabel(birthday): string;        // "Jan 11"
export function isBirthdayQuest(q: VillagerQuest): boolean; // templateId 'q_birthday'
```
Villagers call `setNearby({kind:'villager', id}, dist)` each frame-ish (throttled) for the closest villager within 2.2 m.
Unlocked villagers = `progression.isVillagerUnlocked(id)`.
Dialogue sound: `juice.playBabble(char, voice)` per typed character (throttled).

**Bonus quests are tracked automatically; there is no accept step.** A quest is created with status `'active'`
(daily for up to 3 villagers on `save:loaded` / `day:changed`; for a villager who has none when talked to or when
they move in, while fewer than `MAX_ACTIVE_QUESTS` = 3 are open) and from that moment counts every matching
completion of its day, **including the ones recorded before it existed or before the player met the villager**
(`syncDay` reads `useQuests().completions` of today through the quests index). `progress = min(target,
countedCompletionIds.length)`; completions beyond the target are remembered, so undo is exact. `'active'` →
`'complete'` when the target is reached (`villagerQuest:completed`, toast with a Claim action) and back to `'active'`
if an undo drops it below. The reward is granted only by `claimQuest` (dialogue choice "Claim reward" or the panel's
Claim button) → `'claimed'`; a claimed quest is never changed again, whatever is undone later. Unfinished quests end
with their day (`'expired'`, silently); a complete one stays claimable for 3 more days.
Status `'offered'` and the event `villagerQuest:accepted` are no longer produced (both still exist in core types).
`villagerQuest:offered` now means "a tracked quest started" and may be followed at once by `villagerQuest:completed`.
Name tags (`.dlg-tag`, `.vl-bubble__name`) take their text colour from `labelInk(accent)` (>= 4.5:1 on every accent).
Reaction bubbles size to their text (`max-content`, max 264 px / 72vw), stay inside the viewport while their villager
is on screen and slide below the UI's toast stack (`.ui-toasts`, read from the DOM) instead of sitting under it.
Wandering villagers do not stop within 1.4 m of today's tool spots (`useWorld().spots`).

**Models** (`model/`): `species` + `designs` + `hats` + `extras` → `blueprint` (pure data) → `rig` (one skinned mesh with vertex
colours, one drawn face). Up to 9k triangles each. `anim.ts` is pure pose math; far villagers animate at a reduced rate.
**Island life** (`logic/scenes.ts`, pure): `pickScene` by hour, personality and props; `greetingFor(warmthOf(friendship))`;
`visitingFriends` lets 1 / 2 / 3 friends from other islands drop by from 15 / 60 / 150 lifetime stars (`VISIT_STARS`), fixed for
the day. Nothing here is saved.
**Companion** (`Companion.tsx`, mounted by `<Villagers/>`; picker in the Friends tab): the rules and the saved state live in
progression (`COMPANIONS`, `followingCompanion`, `setCompanion`; slice field `companion`).

**Friendship milestones.** Friendship only grows from real play: +5 for the first chat of a day, +10 for a claimed
bonus quest; it never drops. `FRIENDSHIP_TIERS` (content): Friends at 3 hearts, Close friends at 6, Best friends at 10.
When a tier is reached (`milestones[id]` below `tiersReached`) the villager gives that tier's keepsake once:
`reward:grant { source: 'gift', reward: { items: [keepsake] } }` (progression adds the item silently) and then one
`gift:received { itemId, fromVillagerId, message }` carrying the villager's own gift line, which juice shows as the
gift card. In a conversation the villager says the gift line plus a note ("You and Pemmi are now Friends! … is in your
bag.") and the card follows when the chat closes (`endTalk`); from the Bonus Quests panel it follows the quest claim
card. `milestones` is persisted and only ever raised, so undo, reload and re-sync never grant twice or take back.
Saves without `milestones`: on `save:loaded` / `save:imported` / `save:reset`, `catchUpMilestones()` grants every tier
the stored hearts already earned in **one** `reward:grant` (no `gift:received`, no cards) and villagers show one toast
("2 friends saved 5 keepsakes for you…", action *See friends* → `openPanel('villagerQuests', { tab: 'friends' })`).
Each tier unlocks that villager's lines for it (`friendshipLines(id)`: >= 3 per tier): a friend says one after the
greeting in about 60 % of chats, a best friend in every chat, never the same one twice in a row. Best friends raise
the item chance of their bonus quests by `BEST_FRIEND_ITEM_BONUS` (0.1, capped at 0.6; never creates a chance where
the template has none). Progress to the next milestone is shown wherever hearts are: the dialogue box
(`dialogue-bond`), the Friends tab of the Bonus Quests panel, and in the hearts' accessible name.

**Birthdays.** `isBirthdayOn` compares month/day with the local day key; a 29 February birthday is kept on 28 February
in years without one. On a villager's birthday (unlocked villagers, checked in `refreshDaily` and when a villager moves
in) their quest of the day is the birthday quest: id `vq_<villager>_<day>_birthday`, `templateId: 'q_birthday'`,
`kind: 'completeCount'`, target 2 (any tasks), reward 60 coins + 1 star + one keepsake in `reward.items`
(`BIRTHDAY_KEEPSAKES`, rotating by villager and year). It is tracked like every bonus quest (same events, undo, claim,
counts earlier completions of the day), replaces the villager's regular quest that day, is created once per birthday
(`birthdayQuestDay`) and may exceed `MAX_ACTIVE_QUESTS`. The dialogue opens with the villager's own birthday greeting
and wish (`birthdayLines(id)`); the villager wears a party hat all day. Claiming it sets `party`: villagers call
`juice.confettiRain()` / `sparkleAt()`, everyone in view hops for 7 s with emotes, and the villager says their party
line (in the chat when claimed there, else as a bubble) and names the keepsake. Unfinished, it ends with the day like
any quest. The Friends tab lists the next three birthdays of unlocked villagers (wraps over the year end).

**Goal built.** `goal:completed` (the player's "build it"; never part of a task completion) → every unlocked villager
within 14 m of the player hops at once with a star emote (`villager-emote`); when the goal's celebration closes
(`celebration:end { kind: 'goal' }`, or after 9 s if none) the nearest says a `goalCompleted` line (`{task}` = goal
title) and, if the landmark stands on this island, the second nearest a `landmark` line. The separate
`landmark:built` remark is skipped for such goals. Nobody speaks over an open conversation. Task completions no longer
look at goals at all: `reactionContext(record)` takes the record only and never returns `'goalCompleted'`.

### 4.5 Progression — `src/progression/index.tsx`

```ts
export const useProgress: UseBoundStore<StoreApi<ProgressState>>;
interface ProgressState {
  coins: number;
  stars: number;                    // lifetime total; thresholds unlock (never spent)
  xp: number;                       // total xp
  level: number;                    // derived from xp, stored for convenience
  inventory: Record<ItemId, number>; // count owned and NOT placed
  discovered: ItemId[];             // ever owned (catalog)
  claimedUnlocks: string[];         // UnlockNode ids
  placed: PlacedItem[];
  landmarks: BuiltLandmark[];
  completionsSinceGift: number;
  catalogMilestonesClaimed: number[];
  buy(itemId): boolean;                         // emits shop:purchased, item:acquired
  claimUnlock(nodeId): boolean;                 // emits unlock:claimed
  placeItem(itemId, place, x, z, rot, row?): PlacedPiece | null;  // consumes inventory, emits item:placed
  moveItem(uid, x, z, rot, row?): boolean;       // small pieces standing on it ride along
  storeItem(uid): void;                          // back to inventory
  storeAll(place): number;                       // everything placed there, back to inventory
  toggleWish(itemId): void; focusWish(itemId): void; markBagSeen(): void; markShopSeen(): void;
}
export function grant(reward: RewardBundle, source): void;      // used internally for bus events
export function levelForXp(xp: number): { level: number; into: number; needed: number };
export function getUnlockTree(): UnlockNode[];                  // all nodes sorted by cost
export function availableUnlocks(): UnlockNode[];               // stars >= cost && not claimed, plus one `blossom:<n>` stand-in per unclaimed Star Blossom (menu badge counts this)
export function isIslandUnlocked(id: IslandId): boolean;        // sprout-cove always true; else claimed node
export function isVillagerUnlocked(id: VillagerId): boolean;
export function isLandmarkUnlocked(id: string): boolean;
export function hasTool(kind: ToolKind): boolean;
export function ownsItem(id: ItemId): boolean;                  // inventory > 0 or placed or equipped
export function shopStock(day: DayKey, island?: IslandId): ItemDef[]; // daily picks, deterministic per day and island (default: current)
export function PlacedDecor(): JSX.Element;                     // r3f: placed items of current island + ghost preview in decorate mode
export function Landmarks(): JSX.Element;                       // r3f: built landmarks of current island (+ construction sparkle)
export function ShopPanel(): JSX.Element;
export function CatalogPanel(): JSX.Element;
export function InventoryPanel(): JSX.Element;                  // pick item → enters decorate mode
export function StarTreePanel(): JSX.Element;
export function DecorateToolbar(): JSX.Element;                 // DOM: nudge / rotate / place / store, undo / redo / store all, home style, task shortcuts, done
export function ItemIcon(props: { itemId: ItemId; size?: number }): JSX.Element; // DOM: picture of the real model (flat SVG until drawn and without WebGL)
export function initProgression(): void;
```
Villagers and nodes with cost 0 are unlocked automatically on a fresh save (auto-claimed, no ceremony).
Collectibles from tool spots: items with `category: 'collectible'` and `spot === kind`.

Listens: `task:completed` (grant `record.reward`, roll gift, level ups), `task:uncompleted` (revert),
`goal:completed` (grant reward + build landmark), `reward:grant`, `world:spotUsed`.
Emits: `wallet:changed`, `level:up`, `unlock:available` (when stars cross a threshold), `item:acquired`,
`gift:received`, `landmark:built`, `shop:purchased`, `unlock:claimed`.

### 4.6 UI — `src/ui/index.tsx`

```ts
export function UIRoot(): JSX.Element;   // HUD, FAB, quest-log button, menu, PanelHost, toasts, joystick, action button, onboarding, decorate toolbar host
export function initUI(): void;          // undo toast on task:completed, reward toasts, unlock badges
```
**PanelHost** maps `useUI().panel` → component: `questLog`, `taskEditor`, `goals`, `travel`, `settings`, `stats`
(UI-owned), `wardrobe` → `avatar.WardrobePanel`, `shop`/`catalog`/`inventory`/`starTree` → progression,
`villagerQuests` → `villagers.VillagerQuestsPanel`.
`UIRoot` also mounts the welcome-back card and runs the launch-intent handler once after its first render
(see "Welcome back, reminders, install and touch controls" in §8).

### 4.7 Juice — `src/juice/index.tsx`

```ts
export function sfx(name: SfxName, opts?: { pitch?: number; volume?: number }): void;
export function playBabble(char: string, voice: { pitch: number; speed: number }): void;
export function haptic(pattern: 'tick' | 'success' | 'big' | 'error'): void;
export function unlockAudio(): void;        // call on first user gesture (juice attaches its own listener too)
export function setMusicMood(mood: IslandDef['musicMood']): void;
export function duckMusic(on: boolean): void;
export function screenPop(strength?: number): void; // CSS spring on #root
export function confettiAt(x: number, y: number, amount?: number): void; // DOM-space burst
export function CelebrationOverlay(): JSX.Element;  // queue of celebration cards (task, bigTask, goal, levelUp, unlock, questClaim, gift, purchase)
export function WorldEffects(): JSX.Element;        // r3f: sparkles/confetti around the player on celebrations, footstep dust
export function initJuice(): void;
```
Juice listens to `ui:sfx` and to game events (task:completed, level:up, unlock:claimed, villagerQuest:claimed,
gift:received, shop:purchased, landmark:built, item:acquired, world:islandChanged…) and decides the feedback.
It batches events emitted in the same tick so a task celebration plays before the level-up it caused.
Celebrations emit `celebration:start/end`. The overlay must be dismissible by tap and keyboard.

### 4.8 Content — `src/content/index.ts`

```ts
export const CONTENT: ContentPack;
export function getIsland(id: IslandId): IslandDef;
export function getVillager(id: VillagerId): VillagerDef | undefined;
export function getItem(id: ItemId): ItemDef | undefined;
export function getLandmark(id: string): LandmarkDef | undefined;
export function villagersOnIsland(id: IslandId): VillagerDef[];
export function linesFor(context: DialogueContext, personality?: Personality, villagerId?: VillagerId): DialogueLine[];
export function itemsByCategory(cat: ItemCategory): ItemDef[];
export function dropTable(): ItemDef[];                 // items with source 'drop'
export function giftTable(): ItemDef[];
export function fillTokens(text: string, tokens: Record<string, string>): string;
export const STARTER_ITEM_IDS: ItemId[];               // granted on fresh save (outfit basics + a few furniture)
export const STARTER_OUTFIT_IDS: Partial<Record<OutfitSlot, ItemId>>;
export const GUIDE_VILLAGER_ID: VillagerId;            // greets the player in onboarding (on sprout-cove, unlockStars 0)
export const TOOL_ITEM_IDS: Record<ToolKind, ItemId>;
export const CATALOG_MILESTONES: { count: number; itemId: ItemId }[];
export function validateContent(pack?: ContentPack, social?: SocialContent): string[]; // list of problems; tests assert []
// Friendship & birthday content (not part of ContentPack; validated by validateContent through `social`):
export const FRIENDSHIP_TIERS: FriendshipTier[];       // { id: 'friend'|'close'|'best', hearts: 3|6|10, name }
export const SOCIAL: SocialContent;                    // { tiers, friendship, birthdays, keepsakes, birthdayKeepsakes }
export function friendshipLines(id: VillagerId): FriendshipLines | undefined; // { friend[], close[], best[], gifts[3] }
export function birthdayLines(id: VillagerId): BirthdayLines | undefined;     // { greeting, wish, party, keepsake }
export function friendshipKeepsake(def: VillagerDef, tier: number): ItemId | undefined; // by personality and tier
export function keepsakeItemIds(): Set<ItemId>;
export const FRIENDSHIP_KEEPSAKES: Record<Personality, [ItemId, ItemId, ItemId]>;
export const BIRTHDAY_KEEPSAKES: ItemId[];
```
Keepsakes (`src/content/items/keepsakes.ts`, 27 items: 2 placeables + 1 wearable per personality, 3 birthday
decorations) have `sources: ['quest']` and price 0: they are in no shop, drop or surprise-gift table and can only come
from a friend. The validator accepts the `'quest'` source for catalog milestones and keepsakes only, and checks per
villager: >= 3 lines per tier, three gift lines and the birthday keepsake line naming `{item}`, known tokens only,
1–140 characters, no duplicate texts, no entries for unknown villagers.
Wardrobe collection (`src/content/items/wardrobe*.ts`; tests in `wardrobe.test.ts`):
```ts
export function getWearableModel(id: ItemId): WearableModel | undefined; // own geometry; undefined = drawn from outfit.style
export const WARDROBE_SETS: WardrobeSet[];                               // { id, name, blurb, islandId?, season?, itemIds }
export function wardrobeSetOf(id: ItemId): WardrobeSet | undefined;
export function wearableKind(id: ItemId): WearableKind | undefined;      // 'outerwear' | 'bag' | 'held' | ... finer than the wear slot
```
**Placeable models** are plain data too: item files compose shared pieces (`builders.ts`: chairs, beds, lamps, pots; `craft.ts`: roofs,
doors, lattices, flowers) or name a one-off (`itemModels.ts`, `landmarkModels.ts`). Parts merge at runtime, so the budget is triangles
and draw calls, not parts: `validateContent` allows 10,500 triangles per item, 11,000 per landmark and 5 emissive/opacity groups.
Lit panes and lanterns share one glow colour (`GLOW`). `LANDMARK_LIFE` holds each landmark's smoke, flags, spinning parts and lights.

A `WearableModel` is plain data (content never imports three.js): `parts` of `{ shape, size, mat, anchor?, pos?, rot?, scl?, sym? }`
in the avatar's authoring space, where `shape`/`size` are the avatar's `G.<shape>(...size)` helpers and `mat` is `main`,
`accent`, a shared material name or a fixed hex color. `hair` says how headwear treats hair, `dye` labels the dyeable parts.
`outfit.style` stays a valid built-in style as the fallback for icons. Ceilings per item: 2,600 triangles, 17 meshes.
ID conventions: villagers `v_<name>`, items `<category>_<name>` (e.g. `furniture_mossy_armchair`, `outfit_hat_straw_sun`,
`tool_net`, `collectible_glow_beetle`), landmarks `lm_<name>`, dialogue `d_<context>_<n>`, templates `q_<name>`.

## 5. Key flows

### Task completion
1. UI: checkbox → `useQuests.getState().completeTask(id)`.
2. Quests computes `RewardBreakdown` (base, bonuses, combo, streak, drop) → commits task + `CompletionRecord`
   → emits `task:completed { task, record }`, then `streak:changed`. A goal whose one-off steps are now all done becomes
   *ready* (`isGoalReady`); it completes only when the player confirms (see "Goal completion").
3. Progression grants coins/stars/xp/items → may emit `level:up`, `unlock:available`, `gift:received`.
4. Villagers: nearest villager reacts (bubble + hop); every tracked quest of today counts the completion (no accept
   needed) → `villagerQuest:progress`, maybe `villagerQuest:completed`.
5. Avatar: player cheers. Juice: celebration card + confetti + sting + haptic. UI: toast with **Undo**.

### Goal completion
All one-off steps done (ongoing habits do not count) → the goal is *ready* (derived; `Goal.status` stays `'active'`). The Goals UI shows "That's everything —
build it!" and "Add more steps"; UI also toasts a pointer to it when the last step was finished elsewhere. Only
`completeGoal(id)` emits `goal:completed { goal, reward }` (reward once per goal, zero afterwards) → progression
grants + builds the landmark, juice plays the goal celebration. Adding or reopening a step simply un-readies it.
With `{ habits: 'end' }` the open occurrences of the goal's habits are removed first (`task:deleted` each, then
`goal:completed`); the default `'keep'` leaves them repeating. Undoing a habit never reopens a built goal.

### Undo
`uncompleteTask(id)` → task back to open, record removed, spawned recurrence removed → `task:uncompleted
{ task, record }` → progression subtracts reward (coins clamp 0) & removes still-unused drop/gift items;
villagers remove `record.id` from `countedCompletionIds` of in-progress and ready-to-claim quests (progress is
recounted; a ready quest reopens if it drops below its target; **claimed quests are never touched**);
juice plays the soft `undo` sound; a goal that was already *complete* reopens (`goal:reopened`; landmark and
reward stay); a goal that was only ready just stops being ready (no event).

### Unlock claim
Stars cross a threshold → progression emits `unlock:available` → UI badges the menu/Star Tree + toast →
player taps Claim → `claimUnlock(nodeId)` → `unlock:claimed` → juice unlock celebration → world/villagers react
(new villager appears; island becomes travelable).

### Travel
Dock → `travel` panel (UI) lists islands with lock state from progression → `useWorld.travelTo(id)` →
`traveling=true`, fade/boat transition, `world:islandChanged`, juice changes music mood.

### Decorate
Inventory panel → pick item → `useUI.setDecorating(true)` + progression's internal `placingItemId` → world ground
taps (`world:groundTap`) move the ghost; toolbar Rotate / Place / Store / Done. The ghost is tinted green or red, and
`PlacedDecor` slides the camera just enough to keep it above the toolbar. Undo / redo (last 30 changes, this session only)
swap whole placement lists through `restorePlacements`, which moves pieces between room and bag and refuses when the
bag no longer holds what is needed. The toolbar always carries "Add a task" and "Quests" so both stay within two taps.

## 6. Save slices

| key | owner | contents |
|-----|-------|----------|
| `settings` | core | `Settings` |
| `quests` | quests | tasks (optional `pinnedDay`), goals, completions (cap 5000, oldest trimmed but day counts kept in `dailyCounts`), streak |
| `progression` | progression | v1: wallet, inventory, discovered, claimedUnlocks, placed, landmarks, gift counters, home, blossoms, companion (best-ever streak and goals, who follows; optional, saves without it count the landmarks they already have), and optional `setsClaimed`, `wishlist`, `bagNew`, `shopSeenStars` |
| `avatar` | avatar | v2: look, equipped (by wear slot), dyes, outfits. v1 saves keep their look and clothes: new look fields get defaults, and each piece moves to its own wear slot (a dress from `top` to `dress`, a scarf from `accessory` to `neck`) |
| `villagers` | villagers | quests, friendship, lastTalkDay, lastQuestDay, dailyOfferDay, milestones, birthdayQuestDay. Saves without `milestones` get the tiers their hearts already earned in one quiet batch on load. Old saves: `'offered'` quests load as `'active'`; today's quests are recounted from today's completions on load; a stored `declined` list is ignored |
| `seasons` | seasons | v1: tokens, tokensEarned, since, seed, lines (by occurrence id), visits, diary, weekStart, issues, readIssue. A save without the slice gets `since` = a week ago when it has older completions, so its first gazette is about the week just gone. |
| `world` | world | currentIsland, spots (day key + remaining spots) |
| `ui` | ui | quest-log tab/filter/sort (`questLogSort`), onboarding step and `onboardingTaskIds` (max 3; the old `onboardingTaskId` is read), quick-add due chip (`quickAddDue`), `pickTodayHandledDay`, dismissed hints |
| `comfort` | ui | left-handed layout, reminders opt-in, welcome-back / morning-note / due-reminder "already shown" markers, backup-nudge counter, last export time |

`hydrate(data, version)` must tolerate missing fields (merge onto defaults).

**Versions and migrations.** Adding an optional field needs neither: `hydrate` fills in the default. When the shape of
existing data changes, bump `version` and declare how to get there:

```ts
registerSlice<GardenV3>({
  key: 'garden',
  version: 3,
  migrations: [
    { from: 1, up: (d) => ({ ...(d as GardenV1), beds: [] }) },
    { from: 2, up: (d) => toV3(d as GardenV2) }
  ],
  serialize, hydrate, reset, validate
});
```

- Steps run in order, on load, import and restore, each from version `from` to `from + 1`. They must be ordered, without
  gaps, and end at `version - 1`; anything else throws when the slice registers. Start the list at 1 for as long as
  version 1 saves may exist (exports live forever).
- A step gets its own copy of the data and may change it. It must be pure otherwise (no stores, no clock). Throw when the
  data makes no sense.
- With `migrations`, `validate` and `hydrate` see only the current shape. Without the field nothing changes: `hydrate`
  gets the stored data and its version. A slice adopts the registry by adding `migrations: []` at its present version, or
  the first step together with the first bump.
- If a step fails while loading, the whole original save is copied to the quarantine. For `quests` and `progression` the
  boot then stops with `SaveLoadError('migration-failed')` and the live save is left as it was; another slice starts fresh.
  A failed import or restore changes nothing.
- Data stored by a **higher** version than the registered one is refused everywhere and nothing is written, so never lower
  a version. Slices this build does not know are carried along unchanged.

**Compaction.** `COMPACTORS` in `src/core/compact.ts` may leave data out of a slice when it is written. Rule: nothing a
player can see, search, count or undo. It relies on this contract of the quests module: a done task without a completion
record that is not a step of an existing goal is shown nowhere and cannot be undone. Change that, and change
`compactQuests` (and `save.size.test.ts`) with it.

**Notices.** `setSaveNoticeListener` (wired to toasts in `main.tsx`) reports storage trouble once per episode.
`getStorageStatus()` and `<StorageNotice/>` (`src/core/ui/StorageNotice.tsx`) are for Settings.
`resetGame()` changes nothing if the promised backup cannot be stored (the player is told); `importSaveJson` throws.

## 7. E2E selectors (data-testid)

UI: `fab-add`, `quickadd-input`, `quickadd-submit`, `quickadd-size-S|M|L`, `quickadd-more`, `btn-questlog`,
`questlog-panel`, `questlog-tab-today|anytime|upcoming|all|goals|done`, `task-row` (+ `data-task-id`), `task-check`
(inside a row), `task-more` / `task-menu` / `task-menu-today|tomorrow|nextweek|clear|edit` (row quick menu),
`today-anytime`, `today-anytime-all`, `today-clear`, `pick-today-card`, `pick-today-start|skip|confirm`,
`pick-today-option` (+ `data-task-id`), `quickadd-due-today|tomorrow`, `goal-card` (+ `data-goal-id`,
`data-state="active|ready|complete"`), `goal-ready`, `goal-build`, `goal-add-more`, `goal-count`, `goal-habits`,
`goal-habits-only`, `goal-habits-keep`, `goal-habits-end`, `questlog-goals-ready`,
`quickadd-cat-<category>`, `quickadd-typed-due` / `task-editor-typed-due` (the typed-date chip; `data-due-date`,
`data-due-time`; clicking removes it), `task-due` (a row's due chip), `task-menu-skip`, `task-editor-date`,
`task-editor-time`, `task-editor-time-clear`, `task-editor-until`, `task-editor-skip`, `questlog-search`,
`questlog-search-clear`, `questlog-search-status`, `questlog-sort` (a `<select>`: `smart|due|size|newest`),
`questlog-match-<tab>` (match count on a tab while searching), `questlog-nomatch`, `questlog-nomatch-<tab>`,
`questlog-history` (+ `data-total`, `data-shown`), `history-day` (+ `data-day`), `history-more`, `stats-heatmap`,
`stats-heatmap-summary`, `heat-cell` (+ `data-day`, `data-count`, `data-level`),
`stat-<label>` (e.g. `stat-coins-earned`), `toast-action` (any toast action other than Undo),
`task-undo` (done rows), `next-up-check`, `toast-undo`, `hud-coins`, `hud-stars`, `hud-level`,
`hud-streak`, `menu-btn`, `menu-<panelId>` (e.g. `menu-shop`, `menu-starTree`, `menu-travel`, `menu-wardrobe`, `menu-seasons`,
`menu-decorate`), `travel-island-<islandId>`, `onboarding` (+ `data-step` 0–5), `onboarding-next`, `onboarding-skip`,
`onboarding-added` (a jotted-down task), `onboarding-check` (one per task), `onboarding-done`, `onboarding-undo`,
`onboarding-island` (+ `data-stars-left`), `onboarding-home`, `onboarding-startree`, `action-btn`,
`task-editor`, `task-editor-save`, `task-editor-title`, `task-editor-pin-today`, `task-editor-habit-hint`, `settings-replay`, `settings-export`, `settings-import-input`, `settings-reset`,
`hud-claim` (+ `data-kind`, `data-count`), `joystick`, `welcome-back`, `welcome-close`, `welcome-today` (+ `data-count`),
`welcome-streak` (+ `data-mood`), `welcome-bonus`, `welcome-claims`, `welcome-backup`, `welcome-backup-export`,
`welcome-backup-later`, `welcome-open-quests`, `welcome-add`, `welcome-open-startree`, `welcome-open-bonus`,
`settings-haptics`, `settings-left-handed`, `settings-notifications`, `settings-notifications-note`,
`settings-notifications-status`, `settings-install`, `settings-install-ios`, `settings-install-manual`,
`settings-last-export`.
Progression: `shop-panel`, `shop-buy-<itemId>`, `startree-panel`, `startree-claim-<nodeId>` (node ids contain `:`),
`inventory-panel`, `inventory-item-<itemId>`, `catalog-panel`, `decorate-place`, `decorate-rotate`, `decorate-done`,
`decorate-row`, `decorate-undo`, `decorate-redo`, `decorate-store-all`, `store-all-confirm`, `store-all-yes`,
`decorate-quests`, `decorate-add-task`, `set-<setId>`, `wish-<itemId>`, `wish-strip`.
Avatar: `wardrobe-panel`, `wardrobe-item-<itemId>` (owned), `wardrobe-locked-<itemId>`, `wardrobe-trying`, `wardrobe-dye`,
`wardrobe-dye-part-main|accent`, `wardrobe-dye-<#hex>|auto|any`, `outfit-save`, `outfit-card`, `outfit-wear`, `outfit-name`, `outfit-delete`,
`avatar-zoom`, `avatar-random`, `avatar-undo`, `creator-name`, `creator-done`, `creator-blush`, `creator-freckles`,
`creator-<skin|haircolor|eyes|browcolor|blushcolor|cover>-<#hex>`, `creator-hair-<style>`, `creator-<look option>-<value>`.
Villagers: `emote-wheel` (avatar), `companions`, `companion-row`, `dialogue-box`, `dialogue-advance`, `dialogue-choice-<n>`, `vquests-panel`, `vquest-card` (+ `data-quest-id`,
`data-status`), `vquest-progress` (inside a card, text `n/target`), `vquest-claim-<questId>`, `vquest-summary`,
`vquest-summary-item` (+ `data-quest-id`, `data-status`), `villager-bubble`, `villager-emote` (+ `data-kind`
`star|heart|note`), `dialogue-bond` (+ `data-tier`, `data-hearts`), `dialogue-birthday`, `vquests-tabs` (+ `data-tab`;
tabs are `role="tab"` "Quests" / "Friends"), `vquest-gift-chance`, `vfriends`, `vbirthdays`, `vbirthday-row`
(+ `data-villager-id`, `data-in-days`), `vfriend-row` (+ `data-villager-id`, `data-tier`, `data-hearts`),
`vfriend-next`, `vfriend-keepsakes`.
Juice: `celebration` (overlay root, `data-kind`), `celebration-dismiss`.

`?e2e` in the URL installs `window.__tidy` (core/test-hooks.ts) with time controls; modules may add entries
to `window.__tidy` only inside `installTestHooks`-style guards (request the lead to wire them).

## 8. Contract amendments (post Phase 1)

Recorded from module hand-backs; these are part of the contract.

**Quests**
- `QuestsState` adds `dailyCounts: Record<DayKey, number>` and `categoryCounts: Record<TaskCategory, number>` (never trimmed, so stats/streaks survive the 5000-record completion cap). `tasksCompletedOn` reads `dailyCounts`; `selectStats(s, today?)`.
- Extra exports: `selectNextUp`, `selectGoalTasks`, `isDueToday`, `describeRecurrence`, `nextOccurrenceDue`, `comboMultiplier`, `dropChanceFor`, `pickDrop`, `RARITY_WEIGHTS`, `GOAL_COMPLETE_REWARD`.
- Event order: complete → `task:completed`, `streak:changed`; later, on the player's confirmation (`completeGoal`), `goal:completed` (zero reward if already claimed). Undo → `task:uncompleted`, `streak:changed`, `goal:reopened` (only if the goal was complete).
- `addTask`/`addGoal` throw on an empty trimmed title (UI blocks empty submits). Spawned recurrences do not emit `task:added`; they keep the goal link (so a goal with a repeating step is only ready once that series has ended or the step stops repeating). Deleting a goal's last open task makes the goal ready if ≥ 1 task is done (it no longer completes it).
- **Goals never auto-complete.** "Ready" is derived (`isGoalReady`: active, ≥ 1 one-off step, all of those done); `Goal.status` is still only `'active' | 'complete'`, so saves with completed goals load unchanged, and an old active goal whose steps are all done loads as ready.
- **Today vs Anytime.** `Task.pinnedDay?: DayKey | null` (also on `TaskDraft`) pins a task for one local day; `updateTask(id, { pinnedDay: null })` clears it (the key is removed). A pin for any other day is ignored by every selector: it lapses silently. Today = overdue + due today + `pinnedDay === today` + sticky `pinned`; undated tasks that are not pinned for today are Anytime. `selectNextUp` falls back to the first Anytime task when Today is empty, so the HUD chip always offers a one-tap completion. A recurring task's next occurrence never inherits `pinnedDay`.
- Goal rewards travel only in `goal:completed.reward` (never also via `reward:grant`).

**World**
- `DailySpot` has a `stand` point. External `setNearby` offers expire after 450 ms (re-send while in range); `setNearby(null, …)` clears external offers.
- While `useVillagers.talkingTo` is set the world does not consume `inputState.interact`; the dialogue resets it.
- Huts sit behind `villagerSpots[0..2]`. Extra exports: `BlobShadow`, `travelTo`. The player's blob shadow is drawn by the avatar.

**Avatar** — see `src/avatar/index.tsx`.

**Villagers (friendship, birthdays, goal built)** — `VillagersState` adds `milestones`, `birthdayQuestDay`, `party`; index adds `isBestFriend`, `heartsOf`, `bondProgress`, `bondText`, `isBirthdayOn`, `isBirthdayQuest`, `nextBirthday`, `upcomingBirthdays`, `birthdayLabel` and types `MilestoneGift`, `BondProgress`, `UpcomingBirthday`. `VillagerModel` takes `party?: boolean` (party hat). `VillagerQuestsPanel` reads `useUI().params.tab === 'friends'` to open on the Friends tab. `reactionContext(record)` lost its second argument; the `completedGoals` path in `init.ts` is gone. No new bus events: milestones use `reward:grant` + `gift:received`, the birthday quest uses the `villagerQuest:*` events. Content index adds the friendship exports listed in 4.8 and `validateContent(pack, social)`.

**Villagers** — `VillagersState` adds `choose(choice)`, `refreshDaily()`, `syncQuests()`, `dailyOfferDay`. Removed with the accept step: `acceptQuest`, `declineQuest`, `declined`, dialogue choice actions `acceptQuest` / `declineQuest` (`DialogueChoice.action` is `'claimQuest' | 'close' | 'more'`) and test id `vquest-accept-<questId>`. Quest template copy: counted nouns are written in the plural and `{hour}` without a clock suffix; `fillQuestText` makes them agree with the count and formats the time.

**Progression** — extra exports: `useDecor`, `buyBlocker`, `nextUnlock`, `getUnlockNode`, `isToolUnlocked`, `discoveredCount`, `landmarkPosition`, `xpToNext`, `totalXpForLevel`, `GrantSource`. Level rewards are paid once per level (`levelRewardedUpTo`). Unlock nodes may cost more than 190★ (v_orbin at 200★).
Furnishing exports: `wishGoal` (a stable store selector: `useProgress(wishGoal)` → `{ item, coinsToGo, starsToGo } | null`), `canWish`, `homeExterior`, `HOME_ROOF_STYLES`, `HOME_DOOR_STYLES`, `setProgressList`, `setReward`.

**Juice** — extra exports: `confettiRain`, `sparkleAt`, `triggerWorldBurst`, `useCelebration`, `dismissCelebration`, `HapticPattern`. Juice plays `add`, `open`, `equip`, `place` and purchase feedback from events; modules must not also emit `ui:sfx` for those. Cost-0 unlocks get no celebration.

**Content** — extra exports: `CONTEXT_TOKENS`, `UNIVERSAL_TOKENS`, `DIALOGUE_CONTEXTS`, `CONTENT_TARGETS`. Guide villager: `v_pemmi`.

**Quests: due times, typed dates, search, history, recurring basics**
- **Types** (`src/core/types.ts`): `Task.dueTime?: string` and `TaskDraft.dueTime?: string | null`: local time of day
  on `dueDate`, 24h `"HH:MM"`. Only ever stored together with a due date (clearing the date drops it); absent in old
  saves, which load unchanged. `Recurrence.until?: DayKey`: optional last day of a series, inclusive.
  `TaskPatch.dueTime?: string | null` (`null` / invalid clears).
- **Due time semantics**: a time is for ordering and reminders only. `isOverdue` is still purely by day, so a task
  whose time has passed today is a normal Today task (no flag, no overdue bonus). Order within a day: timed tasks in
  clock order, then untimed in manual order (`selectTodayTasks`, `selectUpcomingTasks`). A recurring task's next
  occurrence carries the time. Helpers (quests index): `isValidDueTime`, `cleanDueTime`, `dueTimeMinutes`,
  `formatDueTime("15:00") → "3:00 pm"` (the HUD clock's shape), `dueAtMs(task)` (local epoch ms of the due moment, start
  of day when untimed; for reminders), `dueLabel`, `describeDue`, `compareDueTime`.
- **Typed dates**: `parseDuePhrase(input, nowMs): ParsedDue | null` (`{ title, phrase, dueDate, dueTime }`), pure, in
  `src/quests/parseDue.ts`. It reads one date / time phrase at the end of a title, else at the start: today, tonight,
  tomorrow, weekday names (next occurrence after today; abbreviations need a lead-in or a time), "next week",
  "in N days/weeks", "on the 14th", "Jan 5" / "5 Jan" (+ year), ISO dates, and times (3pm, 3:30pm, 15:00, "at 9:30",
  "at noon"); a date can be followed by a part of the day (morning 9:00, afternoon 14:00, evening 18:00, night 20:00; a
  typed time wins, "Friday evening at 7:30" is 19:30); date and time combine in either order; a time alone is today, or tomorrow once it has passed. It is
  conservative by design (names such as "Friday Night Lights", "Black Friday", "May flowers", "John 3:16", bare
  numbers and a leading bare weekday are left alone). A bare `H:MM` with nothing beside it ("Standup 10:30") counts only
  as the last word, right after a plain word, from 8:00 to 12:45 on a quarter hour, and never after a word from
  `BARE_TIME_STOP_BEFORE` (scripture books, ratio / version / score words, evening words with no am / pm to go by), in a
  "Read …" title, or when the title names a day elsewhere. The UI (`TypedDue.tsx`, quick-add and the editor's name field)
  never applies a parse silently: it shows a removable chip ("Tomorrow · 3:00 pm ✕"); kept → the phrase is stripped
  from the title and the date/time are set; removed → the words stay and nothing is set. In the editor the chip is
  only offered for a new quest or after the name was edited, and picking a date/time by hand takes over from it.
- **Search / sort / history / heat-map** (pure, `src/quests/browse.ts`): `searchTasks`, `taskMatches`,
  `searchCompletions`, `searchGoals` (every word must match; case and accents ignored; title + notes + subtasks),
  `sortTasks(tasks, 'smart' | 'due' | 'size' | 'newest')` (`smart` = the selector's own order; `size` = small first),
  `groupCompletionsByDay`, `pageHistory(days, limit)`, `undoableCompletionIds`, `buildHeatMap(dailyCounts, today,
  weeks = 12)`. The quest log's search field is debounced (`SEARCH_DEBOUNCE_MS`), kept across tabs, shows a match
  count on every tab and points to tabs with matches from an empty one; Escape clears it before closing the panel.
  Manual reordering (All tab) is offered only with sort `smart`, no search and no category filter. The Done tab has
  no item cap: it groups every stored completion by day and renders `HISTORY_PAGE` (60) rows per "Show more".
  (The store still keeps at most `MAX_COMPLETIONS` = 5000 records; older ones survive as day counts.)
  Stats shows the last 12 weeks as a table (rows = weeks, columns = weekdays); each cell prints its count and has a
  full label ("Monday, December 21: 3 tasks done").
- **Recurring basics**: `skipOccurrence(id): Task | null` moves an open recurring task to its next occurrence in place
  (subtasks unchecked, `pinnedDay` dropped): no `CompletionRecord`, no reward, no streak change, only `task:updated`;
  it returns the previous task, and `restoreTask(snapshot)` puts it back (the toast's "Put back"). It returns null
  when there is no later occurrence. `hasNextOccurrence(task, today)`; `nextOccurrenceDue` returns null past
  `recurrence.until`. `buildSpawn` returns `Task | null` and keeps `goalId` and `dueTime`.
- **"Other" category**: `TaskCategory` includes `'other'` (last in `TASK_CATEGORIES`, colour `--cat-other`). It is
  `DEFAULT_CATEGORY`: new tasks, and loaded ones without a readable category, file there; tasks that have a category keep
  it. Quick-add shows it first and selected. Villagers never ask for it: `templateWeight` is 0 for any template that
  would. Anything keyed by `Record<TaskCategory, …>` needs an entry for it.
- **Ongoing habits**: a goal step that repeats without an end date (`isHabit`) is not a step to finish. `goalProgress`,
  `isGoalReady` and the done list skip it; the goal card lists habits under their own heading with how often they were
  done. A series with an end date stays an ordinary step. A goal made only of habits is never ready, and its card says so
  and offers a one-time step (`goal-habits-only`). When building, the player picks "Keep going" or "End with the goal"; the
  toast after ending offers "Keep going", which calls `putBackTasks`.
- **Gentle limits** (`rewards.ts`; no new types or events): (1) an occurrence that was spawned by a completion of the same
  day is a repeat: its record is kept and counted in `dailyCounts`, but the reward is all zeros (`isUnpaidRepeat`), nothing
  is rolled, and it does not move the combo or the star count. It is recognised from today's records (`spawnedTaskId`),
  so it survives a reload. (2) From the 16th paid completion of a day (`STAR_TASKS_PER_DAY` = 15) stars are 0; coins, XP
  and drops are unchanged. Goal completion stars are not affected. Both are decided before the record is written, so undo
  takes back exactly what was given. The celebration shows a zero-value bonus line and UI toasts a note. Progression's
  gift roll still counts every completion, repeats included.

**UI (quest log)** — the Today tab lists Today, then previews up to 5 Anytime rows (`ANYTIME_PREVIEW`; "See all" opens the Anytime tab) so any task is still completable in two taps. When Today is empty and Anytime is not, a "Pick up to 3 for today?" card is offered; picking or "Not today" stores `pickTodayHandledDay` and it is not shown again that day. The quest-log badge and the Today tab count are Today only. Task rows have a "more" button (also long-press / context menu) opening an inline `role="menu"`: Today / Not today, Tomorrow, Next week, Clear date, Edit; each move toasts with "Put back". Quick-add has exclusive "Due today" / "Tomorrow" chips (`quickAddDue`, replacing the boolean `quickAddToday`). Stats "Coins earned" = task rewards + goal rewards + level-up coins, floored at the wallet balance (progression exposes no lifetime-coins figure yet).

**UI (notices)** — a toast with news nobody asked for sets `notice: true`: while a milestone or spectacle card is up or
queued (`isBigCelebrationShowing()` from juice) it waits in `useUI.heldToasts`, or steps aside if already shown, and
appears after the card, at most two at a time and never held longer than 30 s (`src/ui/notices.ts`). Never set it on undo, errors,
save notices or answers to a tap. `updateToast(id, patch)` changes a toast in place; ready unlocks share one toast that way.

**UI** — toasts at z 55 (above panels). Onboarding hides while a celebration is showing. Kit `Panel` takes `shortcuts: 'all' | 'add' | 'none'` (header Add-task / Quest-log buttons, test ids `panel-add-task`, `panel-questlog`) so the two-tap rule holds inside every panel; only the topmost panel handles Escape/Tab.

**Core** — `src/core/integration.ts`: opening a panel or quick-add ends a conversation; starting a conversation closes panels.

### Home (player home)

- **Types** (`core/types.ts`): `PlaceId = IslandId | 'home'`, `WorldLocation = 'island' | 'home'`, `HomeStage = 0|1|2|3`.
  `PlacedItem.islandId` is a `PlaceId` (field name kept for save compatibility). `IslandLayout.home?: Vec2` (Sprout Cove
  only; it takes the spare 7th landmark slot, so no other layout moved). `DialogueContext` adds `'home'` (token `{stage}`).
- **Events**: `home:stageChanged { stage, previous }`, `world:locationChanged { location }`; `item:placed.islandId` is a
  `PlaceId`; `CelebrationKind` adds `'home'`.
- **Progression** owns the home state: slice field `home: { tasksBest, wall, floor }` (absent in old saves → empty plot).
  Stage = `homeStageFor(tasksBest)` with thresholds 0/2/5/10 lifetime tasks; `tasksBest` only ever rises, so undo never
  un-builds. `noteLifetimeTasks(count, { silent })` is called by `core/integration.ts` (on `task:completed`, and silently
  on load/import). Exports: `homeStage`, `isHomeBuilt`, `homeRoomLevel`, `homeRoomArea`, `homeProgress(Text)`,
  `homeHintText`, `placeKindOf`/`canPlaceIn`, `HOME_WALLS`, `HOME_FLOORS`, `HOME_ROOM_NODES`. Star Tree `feature` nodes
  `home:room-2` (40★, 8×8) and `home:room-3` (100★, 10×10, second window); the room starts 6×6.
- **Placement**: `placeItem(itemId, place: PlaceId, …)`. furniture / decor / lighting / collectible are indoor-only
  (and need the finished home); outdoor is garden-only; plant and wall go in both. `PlacementProblem` adds `'wrongPlace'`
  and `'doorway'` (the two cells inside the door stay free). Room cells: x `−size/2 … size/2−1`, z `−(size−1) … 0`, door
  wall at z = +0.5. On load, indoor pieces found on islands are returned to the inventory once (toast).
- **Layers** (`progression/mount.ts`, `mountIn(item, place)`): `rug` pieces (rugs, paths) only mind each other and never
  block walking; `floor` pieces stand on them; `small` pieces take a free floor cell or a cell of a piece with a clear
  top (`surfaceAt`); `wall` pieces hang at home and stand on their feet in a garden. The height a small piece stands at is
  derived, never saved. Placement metadata lives in `content/items/furnish*.ts` (`furnishMeta`); items without it get a
  mount from their model's bounds.
- **Walls** (`progression/walls.ts`): a hung piece is a normal `PlacedItem`: `rot` 0 / 1 / 3 = back / left / right wall,
  `(x, z)` = the room cell in front of it, plus `row: 0` when it is on the lower of the two rows. `PlacementProblem` adds
  `'needsWall'`, `'window'` (a window or built-in lamp is there) and `'lowWall'` (side walls step down toward the front).
  The geometry **mirrors `world/scene/HomeInterior.tsx`**: change wall steps, windows or lamps there and here together.
  `settleWallPieces()` runs on load, import and room upgrades: it keeps what fits, re-hangs the rest at the nearest free
  slot and bags what no wall has room for.
- **Outside colors**: `home.roof` / `home.door` (optional) index `HOME_ROOF_STYLES` / `HOME_DOOR_STYLES`;
  `homeExterior()` returns `{ roof, door }` colors and falls back to today's wallpaper-derived ones;
  `world/scene/HomePlot.tsx` paints the cottage with them.
- **Sets** (`progression/sets.ts`): the 15 `FURNISH_SETS` and the 19 `WARDROBE_SETS`. Finding every piece pays 8% of the
  set's price once (50–300 coins, `setsClaimed`); undo never pays it twice.
- **Icons**: `ItemIcon` draws wearables with the avatar's `ItemThumb` and everything placeable with `ModelThumb` (flat outline until ready or without WebGL).
  The Outfits tab filters by `wearSlotOf`. Festival items (`source: 'quest'`, price 0) are never sold or pinned; the
  catalog shows `eventItemHint(id)` for them.
- **World**: `useWorld().location` (saved in the world slice), `enterHome()`, `exitHome()`, `homeDoorFront(home)`,
  `HOME_ISLAND`. `NearbyTarget` adds `{ kind: 'home', action: 'enter' | 'exit' | 'progress' }`. Indoors the world renders
  `HomeInterior` instead of the island, daily spots, water sparkles and season particles; villagers and landmarks render
  nothing; collision runs against the room walls and `'home'` obstacles. Opening the Travel panel indoors steps outside.
- **Test ids**: `home-hint` (HUD, `data-remaining`), `home-style-btn`, `home-style-panel`, `home-wall-<id>`,
  `home-floor-<id>`, `inventory-home-note`; inventory tiles carry `data-place="indoor|garden|both"`; the action button
  reads "Home plot" / "Go home" / "Go outside". `window.__tidy` adds `enterHome`, `exitHome`, `homeDoorFront`.

### Star Blossoms (the repeating track past the last Star Tree node)

- **Rules** (`progression/blossoms.ts`, pure): the track starts at `base` = the costliest fixed node, never below
  200★ (200★ today). Blossom N is earned at `base + 25·N` lifetime stars. Earned = `floor((starsBest − base) / 25)`
  where `starsBest` is the highest lifetime star count ever seen, so undoing a completion never takes a blossom or
  its reward back and re-earning the same stars never grants it again. Claimable = earned − claimed.
- **Claiming**: blossoms are claimed in order; each offers up to three rewards, the player keeps one. The offer is
  a pure function of the save's seed, the blossom index and the exclusives already taken (same three on every
  open and after a reload). Rewards come from items with `sources: ['blossom']` (24 "Starbloom" exclusives in
  `content/items/blossoms.ts`: 6 furniture, 6 decor/lighting, 6 garden/plant, 6 outfit pieces; never sold, dropped
  or gifted). An exclusive is never offered twice; when fewer than three remain a 400-coin bundle fills in, and once
  all are owned every blossom pays the bundle, so the track never ends.
- **Types** (`core/types.ts`): `ItemDef.sources` adds `'blossom'`. No new `UnlockKind`, event or `CelebrationKind`.
- **State**: slice field `blossoms: { starsBest, seed, picks: { index, reward }[] }` (`reward` =
  `{ kind: 'item', itemId } | { kind: 'coins', coins }`). Claimed blossoms are also listed in `claimedUnlocks` as
  `blossom:<n>`. Hydrate tolerates saves without the field (their current stars become `starsBest`, so a veteran
  finds the blossoms already earned), drops malformed picks, keeps each blossom index and each exclusive at most
  once, renumbers picks 1..n and rebuilds the `blossom:<n>` ids from them.
- **API**: `useProgress().claimBlossom(index, choice)` (`choice` = `blossomRewardKey(reward)`: `item:<itemId>` or
  `coins`; false unless `index` is the next unclaimed earned blossom and the choice is on offer). Exports:
  `blossomStatus()` (`{ base, earned, claimed, claimable, claimIndex, nextIndex, nextCost, toGo, progress, started }`),
  `claimableBlossoms()`, `currentBlossomOffer()`, `blossomTrackBase()`, `blossomProgressText(status)`,
  `isBlossomNodeId`, `blossomRewardKey`, `BLOSSOM_STEP`, `BLOSSOM_COINS`, types `BlossomState`, `BlossomPick`,
  `BlossomReward`, `BlossomStatus`. `getUnlockTree()` / `nextUnlock()` stay fixed-nodes-only; `claimUnlock` ignores
  `blossom:` ids.
- **Signals**: crossing a blossom threshold for the first time emits `unlock:available` with a stand-in node
  `{ id: 'blossom:<n>', kind: 'feature', targetId: '<n>', label: 'Star Blossom <n>', starCost }` (same toast, sound
  and badge as any unlock). Claiming an item emits `item:acquired` (source `gift`) and `gift:received` with
  `fromVillagerId: null` (the gift celebration card reveals the item); claiming coins emits `wallet:changed`, plays
  `coin` and shows a reward toast. `unlock:claimed` is not emitted for blossoms.
- **Test ids**: `startree-blossom-progress` (pinned line, "12★ to your next Star Blossom", only past the base),
  `startree-blossom-next` (the next blossom's row, `data-to-go`), `startree-blossom-<n>` (the reward choice),
  `blossom-option-<rewardKey>` (`aria-pressed`), `blossom-claim-<n>`, `startree-blossom-claimed-<n>`.

### Welcome back, reminders, install and touch controls

Owner: UI (`src/ui/WelcomeBack.tsx`, `welcome.ts`, `reminders.ts`, `launch.ts`, `comfort.ts`, `Controls.tsx`, `Hud.tsx`,
`Settings.tsx`) plus `src/core/platform.ts`, `src/core/pwa.ts`, `src/core/input.ts`, `vite.config.ts`, `index.html`,
`public/sw-notify.js`.

- **Save slice `comfort`** (new, version 1, `src/ui/comfort.ts`, hook `useComfort`): `{ leftHanded, notifications,
  lastOpenDay, welcomeFor, welcomeSeen, morningNotifiedDay, notifiedDue: string[], playDaysSinceBackup, lastExportAt }`.
  Tolerant of garbage (`sanitizeComfort`); a save without it loads with defaults. These are "already shown" markers
  and preferences only. `Settings` in `core/types.ts` is unchanged.
- **Welcome-back card** (`[data-testid="welcome-back"]`, z-index 20, CSS prefix `wb-`). Owed on the first open of a
  new local day: `save:loaded { fresh: false }` with `lastOpenDay !== today` and onboarding finished, or `day:changed`
  while the page was hidden (a rollover while the player is actively playing only updates `lastOpenDay`). Never on a
  fresh save, during onboarding, after `save:imported` / `save:reset`. Not modal: no backdrop, no input block
  (`inputState.blocked` untouched); a pointerdown anywhere outside puts it away **without swallowing the tap**, so
  the + button is still one tap. Also put away by Escape, its close button, any of its buttons, or by opening a
  panel / quick-add after it was seen. It waits (still owed) behind a sheet that was already open when it became due
  (launch shortcut). Put away = `welcomeSeen = today`, remembered across reloads. Reads only public APIs:
  `selectTodayTasks` / `selectAnytimeTasks` / `streak` (quests), `selectTrackedQuests` (villagers),
  `availableUnlocks` (progression, includes Star Blossom stand-ins). Streak wording comes from `streakLine()` (moods
  `new | fresh | going | counted | grace`; `grace` = the banked grace day is what keeps the streak alive today).
  Positions itself under the HUD's measured bottom edge (`--wb-top`, kept up to date with a `ResizeObserver`) and ends above
  the touch zoom button (214 px from the bottom); at ≤ 600 px height it stands beside that button instead, down to the
  joystick's top edge, and leaves out the third button. The slide-in is off with reduced motion.
- **Backup nudge**: a row inside the welcome card (`welcome-backup`, buttons `welcome-backup-export` /
  `welcome-backup-later`) when `playDaysSinceBackup >= 14` and the save has real content (`hasRealContent`: ≥ 5 tasks,
  ≥ 3 completions or a goal). A play day is counted once per new local day opened with real content. Showing the
  nudge, "Not now", or exporting (there or with Settings → Export save) resets the counter, so it appears at most
  every 14 days of play. Settings shows `settings-last-export`.
- **HUD claim chip** (`hud-claim`, `data-kind="island|blossom|generic"`, `data-count`): rendered first in `.hud-chips`
  while `availableUnlocks()` is not empty; opens `starTree`. Labels from `claimSummary()`: "New island ready!" /
  "Star Blossom ready!" / "Unlock ready!" / "N unlocks ready!"; at ≤ 430 px the one-word form ("Island!", "Blossom!",
  "Claim!") and no count, so claim + combo + home + streak share one row at 360 px. The menu dot stays.
- **App icon badge**: `setAppBadge(count)` (Badging API, feature-detected) with the open Today count
  (`selectTodayTasks`), on every task change, `day:changed`, load / import / reset, and when the page becomes
  visible; cleared at zero.
- **Notifications** (opt-in, `comfort.notifications` + browser permission, requested only by the Settings switch
  `settings-notifications`): every 20 s (only while they are on) and when the app pauses or resumes `checkDueTimes()` looks for open tasks with
  `dueDate === today` and a `dueTime` ("HH:MM") that arrived within the last 60 minutes and was not announced
  (`notifiedDue`, key `<taskId>@<day>T<HH:MM>`). Page visible → a toast with "Open"; hidden → a system notification
  (tag `tidy-due`). A task added or edited with a time already past is marked announced, silently. `checkMorning()`:
  once per day, when the page becomes visible (or loads) between 05:00 and 12:00 with Today tasks or claimables
  waiting → one notification (tag `tidy-morning`). Notifications go through the service worker registration when one
  is active, else `new Notification`. Tapping one: `public/sw-notify.js` (imported into the generated service worker)
  focuses the window and posts `{ type: 'tidy:notification-open' }`; the page opens the quest log. With no window
  left it opens `./?quests=1`. **Nothing can fire while the app is fully closed** (no server, no push); Settings says so.
- **Manifest** (`vite.config.ts`): `id: './'`, `categories`, `shortcuts` ("Add a task" → `./?add=1`, "Quest log" →
  `./?quests=1`), `share_target` (`GET ./` with `title`, `text`, `url`). URLs are relative because the build is
  hosted with `base: './'`. `index.html`: `apple-mobile-web-app-capable`, `-status-bar-style` (default), `-title`.
- **Launch intents** (`src/ui/launch.ts`, run by `UIRoot` after its first render; `main.tsx` is unchanged):
  `?add` → quick-add; `?quests` → quest log; any of `title` / `text` / `url` → quick-add with the field prefilled
  (text, else title, else link; whitespace collapsed; 120 chars). The keys are then removed with
  `history.replaceState` (other parameters such as `?e2e` stay). During onboarding the shortcuts are ignored and
  shared text is kept until onboarding finishes. The text goes through
  `useUILocal.quickAddDraft` (`{ title, size?, category? }`, set with `setQuickAddDraft`), which the quick-add sheet takes
  as soon as it is open; forms embedded elsewhere ignore it.
- **Install help** (Settings → Install): `captureInstallPrompt()` holds `beforeinstallprompt` from module load;
  `installState()` is `installed` (display-mode standalone / `navigator.standalone` / `appinstalled`: section hidden),
  `prompt` (button `settings-install`), `ios` (`settings-install-ios`: Share → Add to Home Screen) or `manual`
  (`settings-install-manual`).
- **Joystick** (`[data-testid="joystick"]`, still `.ctl-stick`): the resting ring is the hint and can be grabbed
  directly. A touch that lands on the world (`#game-canvas`) in the stick zone (`inStickZone`: lower 55 % of the
  screen, the half on the stick's side) and slides ≥ `STICK_SLOP` (10 px) engages the stick centred where it landed
  (`.is-floating`); a touch that does not slide remains a tap-to-walk. Cooperation with the world's `PinchTracker`
  (unchanged): a second finger on the world before engagement cancels the pending stick (it is a pinch); on
  engagement the UI dispatches a synthetic `pointercancel` for that pointer on `window`, which makes the tracker
  forget the finger, so other fingers can tap-to-walk or pinch while the stick is held. `shapeStick` applies an
  11 % radial dead zone and a `^1.5` curve; run starts at 90 % raw tilt (`setJoystick(x, y, run?)`).
- **Left-handed** (`comfort.leftHanded`, switch `settings-left-handed`): `initUI` sets `html[data-hand="left"]`;
  CSS mirrors `.ctl-stick`, `.ctl-zoom` (right) and `.ctl-dock` (left, + outermost). The stick zone mirrors too.
- **Haptics**: UI calls `juice.haptic` through `src/ui/touchFeel.ts` (`tick(kind)`), which stays silent until the
  first user gesture so a zoom level restored at boot never triggers a blocked-vibration console error:
  `'select'` on `task:added` and the action button; `'tick'` on `task:completed`, `subtask:toggled` and every zoom
  level change (button, key, wheel, pinch). The existing Vibration switch (`settings-haptics`, now under
  Settings → Controls) governs all of it.

### Seasons (festivals, visitors, gazette, calendar)

Module `src/seasons` (public: `src/seasons/index.ts`), content in `src/content/seasons/**` and
`src/content/items/festival.ts` (60 items: 6 per festival, 2 per traveler). All dates are local day keys; seasons come
from `core/time.seasonOf` with `settings.hemisphere`, so everything shifts by itself in the south.

```ts
export function initSeasons(): void;                     // after initWorld(), before the save loads
export const useSeasons: UseBoundStore<SeasonsState>;    // refresh, claimStep, exchange, buyFromVisitor, tradeWithVisitor, claimVisitorQuest, setWeekStart, markGazetteRead
export function SeasonsScene(): JSX.Element;             // r3f, inside WorldScene: plaza dressing (2 draw calls) + today's visitor
export const SeasonsPanel;                               // panel 'seasons', params.tab: festival | calendar | gazette | visitor
export function SeasonsHudChip(): JSX.Element | null;    // for .hud-chips; nothing on ordinary days
export function SeasonsWelcomeRow(p: { onOpen?: () => void }): JSX.Element | null; // for .wb-body of the welcome-back card
export function seasonsBadgeCount(s): number;            // steps to collect + unread gazette + visitor thank-you
export function openSeasons(tab?): void;
export function currentFestival(day?), nextFestivals(day?, limit?), visitToday(s, day?), unreadIssue(s);
```

- **Festivals**: `FestivalDef.season` + `startOffset` (days after the season's first day) + `days` (7). An occurrence
  is `festivalId:startDay`; it may cross a year end. At most one is on at a time (tested for 2024 to 2032, both
  hemispheres).
- **Steps are derived, never counted up**: progress = the completion log limited to the festival's days, without unpaid
  same-day repeats (`isUnpaidRepeat`). Undo therefore reopens an uncollected step exactly; a collected step stays
  collected and its tokens are never taken back (same contract as villager quests). Finished steps that were not
  collected are paid out once on the first refresh after the festival (`settled`).
- **Tokens** are one currency for all festivals and never expire. `exchange(itemId)` works only for the festival that
  is on; outfits once, other pieces as often as wanted. Festival items have source `quest` and price 0, so no shop,
  drop, gift or level reward can hand them out; `validateContent` accepts them through `eventItemIds()`.
  `eventItemHint(id)` gives a "where from" line for the catalog.
- **Visitors**: `visitorOn(day, seed, since)` is pure: two days in seven, never two running, not in a save's first
  3 days. The offer is fixed and saved the first time a day is seen (`visits`). A finished visitor quest that was not
  collected is delivered on the next refresh. Visitors have ids `guest_*`, are **not** in `CONTENT.villagers` and have
  no friendship; they talk through `useVillagers.startGuestTalk` and `setGuestTalkHandler` (villagers `startTalk(id)` asks
  the handler for ids that are not residents). Buying mirrors the shop's bookkeeping in `src/seasons/env.ts`
  (`spendCoins`), because progression has no public spend action.
- **Villagers hooks** (additive): `setFestivalGreeter(fn)`, `setGuestTalkHandler(fn)`, `onFriendshipMilestone(fn)`,
  `useVillagers.startGuestTalk({ def, subtitle, lines, choices })`, `DialogueState.guest`, choice action `'guest'`.
  A festival greeting opens the first chat of the day (later ones 35 % of the time); a birthday comes first.
- **Gazette**: `dueIssue(lastTo, since, today, weekStart)`: due on the week start or the next open after it, at least
  3 days long, one issue for a longer absence. An issue is a snapshot and never changes. The in-between record is
  `diary` (from `item:acquired`, `unlock:claimed`, `level:up`, friendship milestones, tokens); undoing a task removes
  its item drops from it.
- **Notices**: one toast per load or day change at most, none during onboarding or on a save's first day.
- **Test ids**: `panel-seasons`, `seasons-festival|calendar|gazette|visitor`, `festival-banner[data-festival]`,
  `festival-step[data-step][data-state=open|done|claimed]`, `festival-collect`, `festival-tokens[data-tokens]`,
  `festival-item[data-item]`, `festival-exchange`, `festival-returns`, `festival-year`, `calendar-prev|next`,
  `calendar-day[data-day]`, `calendar-details`, `calendar-task`, `gazette-issue[data-issue]`, `gazette-moment[data-kind]`,
  `gazette-categories|items|ahead|empty`, `gazette-older|newer|archive|weekday`, `visitor-buy|claim|pick|done`,
  `visitor-trade[data-item]`, `visitor-badge`, `hud-seasons[data-kind=collect|gazette|visitor|festival]`,
  `welcome-seasons`, `dialogue-guest`, `menu-seasons`.

### World art: the Living Chart (GDD §8.1, §8.2)

- **Grade contract (`src/core/three/toon.ts`).** Every `toonMaterial()` carries `GRADE_PATCH`: island ink in the
  shade, a soft world rim, drifting cloud shadow, aerial haze and vignette, all driven by the shared `gradeUniforms`
  and multiplied by the master switch `uTdOn`. The world scene raises `uTdOn` in `scene.onBeforeRender` and lowers it
  in `onAfterRender`, so other renderers (avatar preview, item thumbnails) draw ungraded with the same materials.
  Only the world's `Lights` component writes these uniforms.
  - `CHARACTER_PATCH.apply` applies the grade first and defines `TD_CHARACTER` (no world rim on characters), so
    anything that already goes through it (avatar rig, villagers via `CharacterShading`) is graded for free.
  - A hand-built `MeshToonMaterial` that bypasses `toonMaterial()` must call `GRADE_PATCH.apply(shader)` in its
    `onBeforeCompile` (it is idempotent) or it will ignore ink, haze and night grade.
  - `toonMaterial(color, { shader })`: custom patches are applied after the grade; the program cache key is
    `grade+<patch key>`. Occlusion-fade clones keep their source's patch.
  - `toonGradient()` is now an 8-texel ramp (`TOON_BANDS`): shade 0.47, half-light, light, full.
- **Decals (`src/core/three/decals.ts`).** `haloMaterial()`: additive glow shell for lights (any convex vertex-coloured
  mesh with normals; brightest facing the camera, zero at the silhouette). One writer of its `opacity`: the world's
  ground decals, with the night level.
- **World API additions (`src/world/index.tsx`).**
  ```ts
  type GrowthLevel = 0 | 1 | 2 | 3 | 4 | 5;
  interface GrowthProgress { level: GrowthLevel; name: string; into: number; needed: number } // needed 0 at the last level
  export const GROWTH_NAMES: readonly string[];            // Quiet, Sprouting, Budding, Blooming, Flourishing, Radiant
  export const GROWTH_MAX: GrowthLevel;
  export function growthLevel(starsBest: number, starCost: number): GrowthLevel;      // pure
  export function growthProgress(starsBest: number, starCost: number): GrowthProgress; // pure
  export function islandGrowth(id: IslandId): GrowthProgress;  // now, from progression (not reactive)
  export function useGrowthLevel(id: IslandId): GrowthLevel;   // reactive; re-renders only when the level changes
  export const ARCHIPELAGO_CHART: Record<IslandId, { x: number; y: number }>; // travel-map positions (percent, y down)
  ```
  Growth reads `max(progress.stars, progress.blossoms.starsBest)` and `blossoms.picks.length`; it adds no save data.
  Grown lanterns register obstacles `growth-lantern:<n>` on the current island.
- **Scene.** Sea, ground and weather are one draw call each (`WATER_PATCH`, `GROUND_PATCH`, `MoodParticles`); the foam,
  star and glint meshes are gone (now in the sea shader). New meshes: `neighbours` (other islands, one merged mesh),
  `halos` (night only, one merged mesh), a `starbloom` prop batch once an island has grown. `ShaderWarmup` calls
  `gl.compile(scene, camera)` whenever the place (island or home interior) changes.
- **Land.** `landLayers(biome, snowy)` and `LAYER_EDGES` (`world/atmosphere.ts`, pure) are the four paper layers of an
  island and where they begin; the ground shader paints them, so the `grass` tones of an island's palette only show in
  the miniatures and maps. Terrain vertices carry `aMat` and `aField` = (metres inland, metres to the path edge, metres
  across the path, metres along it). `groundUniforms.uGroundRose` = growth level (how much of the compass rose is inked).
- **Hatching.** `gradeUniforms.uTdVig.y` is the strength of the pen strokes in shaded areas (never on characters,
  0 indoors and on the low tier).
- **Adaptive quality** (`world/quality.ts`, pure; applied by `AdaptiveQuality`). 'auto' judges 2 s windows of frame times:
  slower than 20 ms lowers DPR and particles a step, and at the floor switches the shader extras off
  (`worldRuntime.extras`, also false on the low tier; read by the grade). It rises again at most twice, below 17.5 ms and
  after a wait that doubles with each drop. Frames drawn while the frame governor is throttled, single hitches and time
  spent in the background never count.
- **Quality.** `settings.quality === 'low'`: no hatching, cloud shadows, vignette, mist, sea glyphs/glitter/stars, ground ticks,
  halos or neighbour islands; weather particles follow `worldRuntime.particleScale`.
- **Props.** New `PropType`s: `cypress` (harbour), `willow` (atoll), `fern` (forest), `parasol` (beach), `dandelion`
  (meadow), `starbloom` (growth). `cypress` and `willow` take the cloud tree's place and footprint on their islands;
  the others are appended rules with no collision, so every earlier placement, spot and obstacle is unchanged.

### Interface hooks and kit additions (GDD §10.1)

- **Effect hooks (DOM, stable).** `[data-fx="coins|stars|level|streak"]` = the HUD counters (same elements as
  `hud-coins|stars|level|streak`), each with `data-value` (true value), one `[data-fx-icon]` (where a flying piece
  lands) and one `[data-fx-number]` (the number's element; for coins and stars its text is written by
  `juice.useHudCounter`). `[data-fx="task-check"][data-task-id="<id>"]` = every check-off control (`task-check`,
  `next-up-check`, `onboarding-check`). `[data-fx="next-up"]` = the Next-up card. `src/ui` also exports
  `hudCounterEl(kind)` and `taskCheckEl(taskId)`; bumping and aiming at counters belong to `juice`.
- **`<html data-phase>`** = `dawn | day | dusk | night`, set by the UI from `useGameClock().phase`; theme.css re-tints
  paper/thread/shadow tokens per phase (ink is never changed). `meta[name=theme-color]` follows.
- **Kit.** `Button` takes `busy` (sets `aria-busy`, ignores presses). Sheets can be pulled down by the header on
  phones (`shouldDismissSheet`, `SHEET_*` constants). `keyboardInset()` is the pure part of the keyboard handling;
  `--kb-inset` and `html[data-kb]` are set while an on-screen keyboard is up. New tokens only add to the old ones:
  `--radius`, `--radius-sm`, `--shadow`, `--shadow-sm` and every `--c-*` name that existed still work.
- **New test ids:** `questlog-filter-toggle` (shows / hides the category chips; `aria-expanded`), `swipe-hint`,
  `task-grip` (drag handle, All tab), `task-menu-up` / `task-menu-down`.
  Quick-add category chips carry `data-suggested` when offered from the typed words.
- **Selectors that moved:** quest rows are `li.ql-row > .ql-row__card > .ql-row__main`; `.ql-row__body`,
  `.ql-row__title`, `.ql-row__pin` are unchanged. `TaskRow`'s `reorder` prop became `reorderIndex` / `reorderCount`.

### Reward ladder (GDD §11.1)

- **Task cards are not modal.** `[data-testid="celebration"]` carries `data-modal="true|false"`. A task /
  bigTask card has `pointer-events: none`, no backdrop, takes no focus and answers only Escape and its own
  `celebration-dismiss` (a 44 px chip on the card's corner). Other cards are unchanged, except that a tap on
  them is passed on only to a toast button, or to `fab-add`, `btn-questlog`, `task-check`, `next-up-check`,
  `panel-add-task`, `panel-questlog`, `decorate-add-task`, `decorate-quests`, `quickadd-input`, `quickadd-submit` or
  any "Add a task" button directly under the finger. No card takes focus from a text field.
  Z-layers: backdrop 80 < effects canvas 85 < card 86 < card window 87 < onboarding 90. The canvases live inside
  `#root`, so the order also holds while the screen pop animates it. Confetti never crosses a card; the card window
  (`.cel-over`, a canvas the size of the card) shows only payout pieces that land on the card's totals.
  Docking: under the toast stack, and without toasts just under the HUD wallet (never over it).
  Task cards on wide screens also start below the toasts, so Undo is never behind a task card.
- **Impact is synchronous.** On `task:completed` juice plays sound, haptic, burst and payout in the handler;
  only the card goes through the batched queue. On `task:uncompleted` it reverses them
  (`reversePayout`, `removeCelebrationRecord`, `settleWorldBursts`). `ui:sfx 'complete'` is the anticipation
  beat: juice plays the short press tick for it (not at all when the press already sounded on pointer down).
- **HUD counters.** `useHudCounter(kind: 'coins' | 'stars', value, format?)` returns a ref for a child-less
  element; juice writes its text (holds while pieces fly, climbs as they land, falls straight back on undo or
  a purchase). Juice finds targets by `[data-testid="hud-coins|hud-stars|hud-level"]` and lands pieces on the
  `[data-fx-icon]` inside when there is one. Mounted in `src/ui/Hud.tsx` (`Coins`, `Stars`). When `.ui-toasts` or a
  card lies over the counter (a phone with a panel open) the pieces land on the card's totals instead.
- **Press feel.** Juice listens (capture, passive) for `pointerdown` on `task-check`, `next-up-check` and
  `onboarding-check`; `pressFeel(el)` / `releaseFeel()` are exported for controls that want to call it
  themselves. Web Animations on the control, transform only.
- **Celebration intensity.** `CelebrationIntensity = 'calm' | 'standard' | 'party'`, exported with
  `useCelebrationIntensity()`, `setCelebrationIntensity(v)`, `CELEBRATION_INTENSITY_OPTIONS` and the ready
  `<CelebrationIntensityControl />` (test ids `settings-celebrations`, `settings-celebrations-<value>`; mounted in
  `src/ui/Settings.tsx`).
  Stored in a new save slice **`juice`** (v1: `{ celebrationIntensity }`), not in `Settings`.
- **`duckMusic(on, reason?, level?)`** takes a level (deepest wins); `duckMusicFor(level, seconds, reason?)`
  lifts by itself. New sounds are "stings" inside juice (`playSting`), not `SfxName`s.
- **Test mode.** `window.__tidyJuice` (`?e2e` only): `setIntensity`, `intensity`, `particles`,
  `stageRunning`, `activePayouts`, `counterShown(kind)`, `takeCost()` (frames and script time of the effects since
  the last call). `performance.measure('juice:tap-to-sound')` is
  recorded for each press in test mode.


## 9. Performance budgets

Measured by `npm run perf` / `perf:full` / `perf:soak`; how, and how to renew the baseline: `docs/PERF.md`. All limits, with the
reasons, are in `e2e/perf/budgets.ts`. These are the ones to design against:

| What | Limit |
|---|---|
| First visit, everything / JavaScript (gzip) | 800 kB / 760 kB |
| Heaviest island, decorated: draw calls / triangles | 260 / 400,000 |
| Texture memory / largest texture side | 48 MB / 2048 px |
| Script per frame, CPU 1× / 4× / 6× | 4 / 16.7 / 33.3 ms |
| Standing still or behind a panel | about 30 frames a second |
| Main-thread work to open quick-add or a menu / a panel / the slowest panel, CPU 4× | 100 / 150 / 300 ms |
| Longest freeze while sailing, CPU 4× | 600 ms |
| Autosave of a two-year save on the main thread, CPU 1× / 4× | 8 / 25 ms |
| One finished task: data sent to the save worker / whole copies | 60 kB / 0 |
| Standing still, or hidden: saves | 0 |
| Hidden: timers that keep firing | 0 |
| Kept per lap of all islands and panels: DOM nodes / listeners / geometries / heap | 25 / 15 / 1 / 400 kB |

Counts fail a run; timings are judged only on a quiet machine (`PERF_TIMINGS=1`).

## 10. Platform seam and save writes

- **`src/core/platform.ts`** is the only place that may differ between browser, installed web app and a native shell
  (docs/IOS.md). Use `playHaptic(kind, pattern)`, `exportTextFile`, `setAppBadge`, the notification functions,
  `onAppPause(fn)` / `onAppResume(fn)`, never the browser API directly. Timers and loops stop in `onAppPause`.
- **Stores replace state, they never change it in place.** The save system compares by identity and sends only what
  changed to its worker (`save-delta.ts`, `save-writer.ts`). Dates, Maps and other class instances do not belong in a slice.
- **A slice version goes up only when old code could not read the new data** (§6). Raising it for an optional field makes
  every earlier release refuse the save, so a rollback strands the player.
