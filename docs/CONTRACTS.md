# Tidy Isles — Contracts

This file is the source of truth for how modules fit together. Shared code lives in `src/core/` and is
edited **only by the lead**. If you need a contract change, implement against the closest existing contract
and report the requested change in your summary.

- Types: `src/core/types.ts`
- Event bus: `src/core/events.ts` (`bus.on/once/emit`, typed by `GameEvents`)
- Save system: `src/core/save.ts`
- Time: `src/core/time.ts` (always use `now()`, `todayKey()`; never `Date.now()` in game logic)
- RNG: `src/core/rng.ts` (`mulberry32`, `hashString`, `pick`, `weightedPick`, `defaultRng`)
- Ids: `src/core/ids.ts` (`uid(prefix)`)
- Input: `src/core/input.ts` (`inputState`, `setJoystick`)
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
| `src/progression/**` | Progression | wallet, levels, unlock tree, shop, catalog, inventory, decorating, landmarks, gifts |
| `src/ui/**` | UI | HUD, quest log, quick-add, task editor, goals, travel, settings, stats, onboarding, touch controls, panel host |
| `src/juice/**` | Juice | audio engine, sfx, music, babble, haptics, particles, celebrations |
| `src/content/**` | Content | typed data: islands, villagers, items, landmarks, dialogue, quest templates |

**Rules**
1. Only edit files in your folder. Tests live next to code as `*.test.ts(x)` in your folder.
2. Import other modules **only through their `index.ts(x)`** public API (listed below). Never deep-import.
   `src/core/**` and `src/content/**` may be imported freely (content via its index).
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

Z-index layers (DOM): HUD 10, joystick 12, panels 50, toasts 55, dialogue 60, celebration 80, onboarding 90.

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
  completeTask(id): CompletionRecord | null;               // computes reward, commits, emits task:completed (+goal:completed, streak:changed)
  uncompleteTask(id): boolean;                             // undo latest completion of that task; emits task:uncompleted (+goal:reopened)
  undoLastCompletion(): boolean;
  toggleSubtask(taskId, subtaskId): void;                  // emits subtask:toggled
  reorderTask(id, toIndex): void;
  addGoal(draft: GoalDraft): Goal;                         // emits goal:added
  updateGoal(id, patch): void;
  deleteGoal(id, deleteTasks: boolean): void;              // tasks detach (goalId=null) unless deleteTasks
}
// selectors (pure, take state):
export function selectOpenTasks(s): Task[];
export function selectTodayTasks(s, today?: DayKey): Task[]; // overdue + due today + pinned + undated open
export function selectUpcomingTasks(s, today?): Task[];
export function selectDoneTasks(s): Task[];
export function selectOverdue(s, today?): Task[];
export function isOverdue(task, today?): boolean;
export function tasksCompletedOn(s, day: DayKey): number;
export function goalProgress(s, goalId): { done: number; total: number };
export function selectStats(s): QuestStats; // { today, week, allTime, byCategory, goalsCompleted, bestStreak, currentStreak }
export function nextDueDate(rec: Recurrence, fromDay: DayKey): DayKey;
export { computeReward, DROP_CHANCE, BASE_REWARD } from './rewards';
export function initQuests(): void;
```
`computeReward(ctx: RewardContext, rng?: Rng): RewardBreakdown` where `RewardContext = { task, tasksTodayBefore,
streakDaysAfter, isFirstOfDay, wasOverdue, completedSubtasks, dropTable: ItemDef[] }`.

`completeTask` on a recurring task: marks this instance done, then creates the next open instance (same fields,
fresh subtasks unchecked, `dueDate = nextDueDate`), records `spawnedTaskId`.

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
  look: AvatarLook;
  equipped: EquippedOutfit;
  setLook(patch: Partial<AvatarLook>): void;
  equip(itemId: ItemId): void;           // slot derived from ItemDef.outfit.slot; emits avatar:outfitChanged
  unequip(slot: OutfitSlot): void;
}
export function Avatar(props: { look: AvatarLook; equipped: EquippedOutfit; anim: AvatarAnim; scale?: number }): JSX.Element; // r3f
export function PlayerAvatar(): JSX.Element;     // r3f; reads stores + playerRuntime for walk/run/idle, cheers on task:completed
export function AvatarPreview(props: { look?: AvatarLook; equipped?: EquippedOutfit; size?: number; anim?: AvatarAnim }): JSX.Element; // DOM: own small <Canvas>, used by wardrobe + onboarding
export function CharacterCreator(props: { onDone(): void }): JSX.Element; // DOM: name, skin, hair, colors (used by onboarding)
export function WardrobePanel(): JSX.Element;    // Panel; owned outfit items by slot, equip/unequip, look tab
export function isEquipped(itemId: ItemId): boolean;
export const STARTER_OUTFIT: Partial<EquippedOutfit>;
export function initAvatar(): void;
```
Outfit items come from `progression` inventory (`useProgress.getState().inventory`) filtered to `ItemDef.outfit`.

### 4.4 Villagers — `src/villagers/index.tsx`

```ts
export const useVillagers: UseBoundStore<StoreApi<VillagersState>>;
interface VillagersState {
  quests: VillagerQuest[];
  friendship: Record<VillagerId, number>;    // 0..100 (10 per heart)
  lastTalkDay: Record<VillagerId, DayKey>;
  talkingTo: VillagerId | null;
  dialogue: { villagerId: VillagerId; lines: string[]; index: number; choices?: DialogueChoice[] } | null;
  acceptQuest(id: string): void;
  claimQuest(id: string): void;              // emits villagerQuest:claimed + reward:grant
  startTalk(id: VillagerId): void;
  advanceDialogue(): void;
  endTalk(): void;
}
export function Villagers(): JSX.Element;               // r3f: unlocked villagers on current island (+ reaction bubbles)
export function VillagerModel(props: { def: VillagerDef; anim?: 'idle' | 'walk' | 'hop' | 'talk' | 'sleep' }): JSX.Element;
export function DialogueBox(): JSX.Element;             // DOM: typewriter + babble, choices (accept quest, etc.)
export function VillagerQuestsPanel(): JSX.Element;     // Panel: active/offered/claimable quests
export function VillagerPortrait(props: { villagerId: VillagerId; size?: number }): JSX.Element; // DOM SVG face
export function startTalk(id: VillagerId): void;
export function claimableQuestCount(): number;
export function sayLine(villagerId: VillagerId, context: DialogueContext, tokens?: Record<string, string>): string;
export function initVillagers(): void;
```
Villagers call `setNearby({kind:'villager', id}, dist)` each frame-ish (throttled) for the closest villager within 2.2 m.
Unlocked villagers = `progression.isVillagerUnlocked(id)`.
Dialogue sound: `juice.playBabble(char, voice)` per typed character (throttled).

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
  placeItem(itemId, islandId, x, z, rot): PlacedItem | null;  // consumes inventory, emits item:placed
  moveItem(uid, x, z, rot): boolean;
  storeItem(uid): void;                          // back to inventory
}
export function grant(reward: RewardBundle, source): void;      // used internally for bus events
export function levelForXp(xp: number): { level: number; into: number; needed: number };
export function getUnlockTree(): UnlockNode[];                  // all nodes sorted by cost
export function availableUnlocks(): UnlockNode[];               // stars >= cost && not claimed
export function isIslandUnlocked(id: IslandId): boolean;        // sprout-cove always true; else claimed node
export function isVillagerUnlocked(id: VillagerId): boolean;
export function isLandmarkUnlocked(id: string): boolean;
export function hasTool(kind: ToolKind): boolean;
export function ownsItem(id: ItemId): boolean;                  // inventory > 0 or placed or equipped
export function shopStock(day: DayKey): ItemDef[];              // deterministic daily picks
export function PlacedDecor(): JSX.Element;                     // r3f: placed items of current island + ghost preview in decorate mode
export function Landmarks(): JSX.Element;                       // r3f: built landmarks of current island (+ construction sparkle)
export function ShopPanel(): JSX.Element;
export function CatalogPanel(): JSX.Element;
export function InventoryPanel(): JSX.Element;                  // pick item → enters decorate mode
export function StarTreePanel(): JSX.Element;
export function DecorateToolbar(): JSX.Element;                 // DOM: rotate / store / done while decorating
export function ItemIcon(props: { itemId: ItemId; size?: number }): JSX.Element; // DOM icon (SVG from model colors or outfit swatch)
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
export function validateContent(pack?: ContentPack): string[]; // list of problems; tests assert []
```
ID conventions: villagers `v_<name>`, items `<category>_<name>` (e.g. `furniture_mossy_armchair`, `outfit_hat_straw_sun`,
`tool_net`, `collectible_glow_beetle`), landmarks `lm_<name>`, dialogue `d_<context>_<n>`, templates `q_<name>`.

## 5. Key flows

### Task completion
1. UI: checkbox → `useQuests.getState().completeTask(id)`.
2. Quests computes `RewardBreakdown` (base, bonuses, combo, streak, drop) → commits task + `CompletionRecord`
   → emits `task:completed { task, record }` (and `goal:completed` if it finished a goal, `streak:changed`).
3. Progression grants coins/stars/xp/items → may emit `level:up`, `unlock:available`, `gift:received`.
4. Villagers: nearest villager reacts (bubble + hop); villager quest progress → maybe `villagerQuest:completed`.
5. Avatar: player cheers. Juice: celebration card + confetti + sting + haptic. UI: toast with **Undo**.

### Undo
`uncompleteTask(id)` → task back to open, record removed, spawned recurrence removed → `task:uncompleted
{ task, record }` → progression subtracts reward (coins clamp 0) & removes still-unused drop/gift items;
villagers decrement quest progress where `countedCompletionIds` includes `record.id` (unless claimed);
juice plays the soft `undo` sound; goal reopens if needed (`goal:reopened`).

### Unlock claim
Stars cross a threshold → progression emits `unlock:available` → UI badges the menu/Star Tree + toast →
player taps Claim → `claimUnlock(nodeId)` → `unlock:claimed` → juice unlock celebration → world/villagers react
(new villager appears; island becomes travelable).

### Travel
Dock → `travel` panel (UI) lists islands with lock state from progression → `useWorld.travelTo(id)` →
`traveling=true`, fade/boat transition, `world:islandChanged`, juice changes music mood.

### Decorate
Inventory panel → pick item → `useUI.setDecorating(true)` + progression's internal `placingItemId` → world ground
taps (`world:groundTap`) move the ghost; toolbar Rotate / Place / Store / Done.

## 6. Save slices

| key | owner | contents |
|-----|-------|----------|
| `settings` | core | `Settings` |
| `quests` | quests | tasks, goals, completions (cap 5000, oldest trimmed but day counts kept in `dailyCounts`), streak |
| `progression` | progression | wallet, inventory, discovered, claimedUnlocks, placed, landmarks, gift counters |
| `avatar` | avatar | look, equipped |
| `villagers` | villagers | quests, friendship, lastTalkDay, lastQuestDay |
| `world` | world | currentIsland, spots (day key + remaining spots) |
| `ui` | ui | quest-log filters, onboarding step, dismissed hints |

`hydrate(data, version)` must tolerate missing fields (merge onto defaults).

## 7. E2E selectors (data-testid)

UI: `fab-add`, `quickadd-input`, `quickadd-submit`, `quickadd-size-S|M|L`, `quickadd-more`, `btn-questlog`,
`questlog-panel`, `questlog-tab-today|upcoming|all|goals|done`, `task-row` (+ `data-task-id`), `task-check`
(inside a row), `task-undo` (done rows), `next-up-check`, `toast-undo`, `hud-coins`, `hud-stars`, `hud-level`,
`hud-streak`, `menu-btn`, `menu-<panelId>` (e.g. `menu-shop`, `menu-starTree`, `menu-travel`, `menu-wardrobe`,
`menu-decorate`), `travel-island-<islandId>`, `onboarding`, `onboarding-next`, `onboarding-skip`, `action-btn`,
`task-editor`, `task-editor-save`, `task-editor-title`, `settings-export`, `settings-import-input`, `settings-reset`.
Progression: `shop-panel`, `shop-buy-<itemId>`, `startree-panel`, `startree-claim-<nodeId>` (node ids contain `:`),
`inventory-panel`, `inventory-item-<itemId>`, `catalog-panel`, `decorate-place`, `decorate-rotate`, `decorate-done`.
Avatar: `wardrobe-panel`, `wardrobe-item-<itemId>`, `creator-name`, `creator-done`.
Villagers: `dialogue-box`, `dialogue-advance`, `dialogue-choice-<n>`, `vquests-panel`, `vquest-claim-<questId>`.
Juice: `celebration` (overlay root, `data-kind`), `celebration-dismiss`.

`?e2e` in the URL installs `window.__tidy` (core/test-hooks.ts) with time controls; modules may add entries
to `window.__tidy` only inside `installTestHooks`-style guards (request the lead to wire them).

## 8. Contract amendments (post Phase 1)

Recorded from module hand-backs; these are part of the contract.

**Quests**
- `QuestsState` adds `dailyCounts: Record<DayKey, number>` and `categoryCounts: Record<TaskCategory, number>` (never trimmed, so stats/streaks survive the 5000-record completion cap). `tasksCompletedOn` reads `dailyCounts`; `selectStats(s, today?)`.
- Extra exports: `selectNextUp`, `selectGoalTasks`, `isDueToday`, `describeRecurrence`, `nextOccurrenceDue`, `comboMultiplier`, `dropChanceFor`, `pickDrop`, `RARITY_WEIGHTS`, `GOAL_COMPLETE_REWARD`.
- Event order: complete → `task:completed`, `streak:changed`, `goal:completed` (zero reward if already claimed). Undo → `task:uncompleted`, `streak:changed`, `goal:reopened`.
- `addTask`/`addGoal` throw on an empty trimmed title (UI blocks empty submits). Spawned recurrences do not emit `task:added` and are not attached to the goal. Deleting a goal's last open task completes the goal if ≥ 1 task is done.
- Goal rewards travel only in `goal:completed.reward` (never also via `reward:grant`).

**World**
- `DailySpot` has a `stand` point. External `setNearby` offers expire after 450 ms (re-send while in range); `setNearby(null, …)` clears external offers.
- While `useVillagers.talkingTo` is set the world does not consume `inputState.interact`; the dialogue resets it.
- Huts sit behind `villagerSpots[0..2]`. Extra exports: `BlobShadow`, `travelTo`. The player's blob shadow is drawn by the avatar.

**Avatar** — extra exports: `OutfitIcon`, `OutfitItemIcon`, `HairIcon`, `LookPickers`, `NameField`, `patternMaterial`, `slotForItemId`, `starterOutfit`, `outfitVisual`, `AvatarController`.

**Villagers** — `VillagersState` adds `choose(choice)`, `declineQuest(id)`, `refreshDaily()`, `declined`, `dailyOfferDay`. Test id `vquest-accept-<questId>`.

**Progression** — extra exports: `useDecor`, `buyBlocker`, `nextUnlock`, `getUnlockNode`, `isToolUnlocked`, `discoveredCount`, `landmarkPosition`, `xpToNext`, `totalXpForLevel`, `GrantSource`. Level rewards are paid once per level (`levelRewardedUpTo`). Unlock nodes may cost more than 190★ (v_orbin at 200★).

**Juice** — extra exports: `confettiRain`, `sparkleAt`, `triggerWorldBurst`, `useCelebration`, `dismissCelebration`, `HapticPattern`. Juice plays `add`, `open`, `equip`, `place` and purchase feedback from events; modules must not also emit `ui:sfx` for those. Cost-0 unlocks get no celebration.

**Content** — extra exports: `CONTEXT_TOKENS`, `UNIVERSAL_TOKENS`, `DIALOGUE_CONTEXTS`, `CONTENT_TARGETS`. Guide villager: `v_pemmi`.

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
- **World**: `useWorld().location` (saved in the world slice), `enterHome()`, `exitHome()`, `homeDoorFront(home)`,
  `HOME_ISLAND`. `NearbyTarget` adds `{ kind: 'home', action: 'enter' | 'exit' | 'progress' }`. Indoors the world renders
  `HomeInterior` instead of the island, daily spots, water sparkles and season particles; villagers and landmarks render
  nothing; collision runs against the room walls and `'home'` obstacles. Opening the Travel panel indoors steps outside.
- **Test ids**: `home-hint` (HUD, `data-remaining`), `home-style-btn`, `home-style-panel`, `home-wall-<id>`,
  `home-floor-<id>`, `inventory-home-note`; inventory tiles carry `data-place="indoor|garden|both"`; the action button
  reads "Home plot" / "Go home" / "Go outside". `window.__tidy` adds `enterHome`, `exitHome`, `homeDoorFront`.
