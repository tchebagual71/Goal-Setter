/**
 * Progression store: wallet (coins, stars, xp, level), inventory, catalog discovery, unlock claims,
 * decor placements, landmarks, surprise-gift counters and the per-completion grant ledger used for undo.
 */
import { create } from 'zustand';
import { isEquipped } from '../avatar';
import { bus, type GameEvents } from '../core/events';
import { uid } from '../core/ids';
import { defaultRng, hashString, weightedPick, type Rng } from '../core/rng';
import { persistStore, registerSlice } from '../core/save';
import { getSettings } from '../core/settings';
import { now, seasonOf } from '../core/time';
import type {
  BuiltLandmark,
  CompletionRecord,
  DayKey,
  Goal,
  HomeStage,
  IslandId,
  ItemDef,
  ItemId,
  PlaceId,
  PlacedItem,
  Rarity,
  RewardBundle,
  Season,
  SpotKind,
  ToolKind,
  UnlockNode,
  VillagerId
} from '../core/types';
import { ISLAND_IDS } from '../core/types';
import { useUI } from '../core/ui-store';
import { sayLine } from '../villagers';
import { getIslandLayout, isWalkable, registerObstacle, unregisterObstacle } from '../world';
import {
  blossomBase,
  blossomNode,
  blossomNodeId,
  blossomOffer,
  blossomStatus as computeBlossomStatus,
  BLOSSOM_MIN_BASE,
  defaultBlossoms,
  isBlossomNodeId,
  rewardKey,
  sanitizeBlossoms,
  takenItems,
  type BlossomReward,
  type BlossomState,
  type BlossomStatus
} from './blossoms';
import { allItems, isPlaceable, isTool, itemById, landmarkById, progressionContent, toolKindOfItem, villagerById } from './content-source';
import {
  canPlaceIn,
  clampStyleIndex,
  HOME_FINISHED,
  HOME_FLOORS,
  HOME_WALLS,
  homeRoomArea,
  homeRoomLevelFor,
  homeStageFor,
  isHomeDoorCell,
  packIndoorPlacements,
  type HomeRoomLevel
} from './home';
import { LEVEL_ITEM_EVERY, LEVEL_UP_COINS, levelForXp } from './levels';
import { cellKey, footprintCells, occupiedCells, placementProblem, type PlacementProblem, type Rot } from './placement';
import { computeShopStock, inSeason, isShopItem } from './shop-logic';
import { buildUnlockTree, nodesCrossed, TOOL_NAMES } from './unlocks';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type GrantSource =
  | 'task'
  | 'goal'
  | 'villagerQuest'
  | 'levelUp'
  | 'gift'
  | 'onboarding'
  | 'drop'
  | 'shop'
  | 'quest'
  | 'starter'
  | 'level'
  | 'catalog'
  | 'spot'
  | 'blossom';

type AcquireSource = GameEvents['item:acquired']['source'];

/** What progression granted for one task completion beyond the record's own reward (for undo). */
export interface LedgerEntry {
  recordId: string;
  /** Items granted for this completion (drops + gift), in grant order. */
  items: ItemId[];
  /** Subset of `items` that were first-time discoveries. */
  newItems: ItemId[];
  gift: ItemId | null;
  /** Gift counter before this completion (restored on undo). */
  sinceGiftBefore?: number;
  /** Level-up coins paid because of this completion (taken back on undo). */
  levelCoins?: number;
  /** Level-up reward items granted because of this completion (taken back on undo if unused). */
  levelItems?: ItemId[];
  /** `levelRewardedUpTo` before this completion (restored on undo so a redo pays the level again, once). */
  levelRewardedBefore?: number;
}

export interface PersistedProgress {
  coins: number;
  /** Coins spent in the shop, ever. Balance + spent = lifetime coins earned (exact, and undo-safe). */
  coinsSpent: number;
  stars: number;
  xp: number;
  level: number;
  inventory: Record<ItemId, number>;
  discovered: ItemId[];
  claimedUnlocks: string[];
  placed: PlacedItem[];
  landmarks: BuiltLandmark[];
  completionsSinceGift: number;
  catalogMilestonesClaimed: number[];
  /** Highest level whose level-up reward was paid (level rewards are paid once, never farmed via undo). */
  levelRewardedUpTo: number;
  ledger: LedgerEntry[];
  home: HomeState;
  /** Star Blossoms: the repeating track past the last Star Tree node (see ./blossoms.ts). */
  blossoms: BlossomState;
}

/** The player's home (see ./home.ts for the rules). */
export interface HomeState {
  /** Highest lifetime completed-task count ever reached. Never goes down (undo never un-builds). */
  tasksBest: number;
  /** Index into HOME_WALLS / HOME_FLOORS. */
  wall: number;
  floor: number;
}

export interface ProgressState extends PersistedProgress {
  buy: (itemId: ItemId) => boolean;
  claimUnlock: (nodeId: string) => boolean;
  /**
   * Claim Star Blossom `index` (must be the next unclaimed, earned one) with one of its offered rewards
   * (`choice` = a `rewardKey`: `item:<itemId>` or `coins`). False when it isn't claimable or not on offer.
   */
  claimBlossom: (index: number, choice: string) => boolean;
  /** `place` is an island id (its garden area) or 'home' (inside the finished home). */
  placeItem: (itemId: ItemId, place: PlaceId, x: number, z: number, rot: 0 | 1 | 2 | 3) => PlacedItem | null;
  moveItem: (uid: string, x: number, z: number, rot: 0 | 1 | 2 | 3) => boolean;
  storeItem: (uid: string) => void;
  /** Free wallpaper / floor choice for the home. */
  setHomeStyle: (patch: { wall?: number; floor?: number }) => void;
}

export const LEDGER_CAP = 200;
export const GIFT_CHANCE = 0.12;
export const GIFT_GUARANTEE_AT = 7;
const RARITY_WEIGHT: Record<Rarity, number> = { common: 50, uncommon: 30, rare: 14, epic: 5, legendary: 1 };

export function defaultProgress(): PersistedProgress {
  return {
    coins: 0,
    coinsSpent: 0,
    stars: 0,
    xp: 0,
    level: 1,
    inventory: {},
    discovered: [],
    claimedUnlocks: [],
    placed: [],
    landmarks: [],
    completionsSinceGift: 0,
    catalogMilestonesClaimed: [],
    levelRewardedUpTo: 1,
    ledger: [],
    home: { tasksBest: 0, wall: 0, floor: 0 },
    blossoms: defaultBlossoms()
  };
}

/* ------------------------------------------------------------------ */
/* RNG (injectable for tests)                                          */
/* ------------------------------------------------------------------ */

let rng: Rng = defaultRng;
export function setProgressionRng(r: Rng | null): void {
  rng = r ?? defaultRng;
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

export const useProgress = create<ProgressState>(() => ({
  ...defaultProgress(),
  buy: (itemId) => buyItem(itemId),
  claimUnlock: (nodeId) => claimUnlockNode(nodeId, false),
  claimBlossom: (index, choice) => claimBlossomReward(index, choice),
  placeItem: (itemId, islandId, x, z, rot) => placeItemAt(itemId, islandId, x, z, rot),
  moveItem: (id, x, z, rot) => movePlaced(id, x, z, rot),
  storeItem: (id) => storePlaced(id),
  setHomeStyle: (patch) => {
    const h = get().home;
    const wall = patch.wall === undefined ? h.wall : clampStyleIndex(patch.wall, HOME_WALLS.length);
    const floor = patch.floor === undefined ? h.floor : clampStyleIndex(patch.floor, HOME_FLOORS.length);
    if (wall !== h.wall || floor !== h.floor) set({ home: { ...h, wall, floor } });
  }
}));

const get = () => useProgress.getState();
const set = (patch: Partial<PersistedProgress>) => useProgress.setState(patch);

function emitWallet(): void {
  const s = get();
  bus.emit('wallet:changed', { coins: s.coins, stars: s.stars, lifetimeStars: s.stars, xp: s.xp, level: s.level });
}

function acquireSource(source: GrantSource): AcquireSource {
  switch (source) {
    case 'task':
    case 'drop':
    case 'spot':
      return 'drop';
    case 'gift':
    case 'blossom':
      return 'gift';
    case 'shop':
      return 'shop';
    case 'starter':
      return 'starter';
    case 'levelUp':
    case 'level':
      return 'level';
    default:
      return 'quest';
  }
}

const nonNeg = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0);

/* ------------------------------------------------------------------ */
/* Unlock tree queries                                                 */
/* ------------------------------------------------------------------ */

let treeCache: { key: unknown[]; nodes: UnlockNode[] } | null = null;

export function getUnlockTree(): UnlockNode[] {
  const c = progressionContent();
  const key = [c.pack.islands, c.pack.villagers, c.pack.landmarks, c.pack.items, c.pack.villagers.length, c.pack.landmarks.length, c.pack.items.length];
  if (treeCache && treeCache.key.every((k, i) => k === key[i])) return treeCache.nodes;
  const toolNames: Partial<Record<ToolKind, string>> = {};
  for (const kind of Object.keys(TOOL_NAMES) as ToolKind[]) {
    const item = itemById(c.toolItemIds[kind]);
    if (item) toolNames[kind] = item.name;
  }
  const nodes = buildUnlockTree(c.pack, toolNames);
  treeCache = { key, nodes };
  return nodes;
}

export function getUnlockNode(id: string): UnlockNode | undefined {
  return getUnlockTree().find((n) => n.id === id);
}

/**
 * Everything waiting to be claimed in the Star Tree: fixed nodes the player can afford, plus one stand-in
 * node per unclaimed Star Blossom (`blossom:<n>`, claimed with `claimBlossom`, not `claimUnlock`).
 * The menu badge counts this list.
 */
export function availableUnlocks(): UnlockNode[] {
  const s = get();
  const claimed = new Set(s.claimedUnlocks);
  const fixed = getUnlockTree().filter((n) => n.starCost <= s.stars && !claimed.has(n.id));
  const b = blossomStatus();
  const blossoms = Array.from({ length: b.claimable }, (_, i) => blossomNode(b.claimed + 1 + i, b.base));
  return [...fixed, ...blossoms];
}

/** Next node the player is working toward (cheapest unclaimed node above current stars). */
export function nextUnlock(): UnlockNode | null {
  const s = get();
  return getUnlockTree().find((n) => n.starCost > s.stars) ?? null;
}

export function isClaimed(nodeId: string): boolean {
  return get().claimedUnlocks.includes(nodeId);
}

export function isIslandUnlocked(id: IslandId): boolean {
  return id === 'sprout-cove' || isClaimed(`island:${id}`);
}
export function isVillagerUnlocked(id: VillagerId): boolean {
  return isClaimed(`villager:${id}`);
}
export function isLandmarkUnlocked(id: string): boolean {
  return isClaimed(`landmark:${id}`);
}
export function isToolUnlocked(kind: ToolKind): boolean {
  return isClaimed(`tool:${kind}`);
}
export function hasTool(kind: ToolKind): boolean {
  const id = progressionContent().toolItemIds[kind];
  return !!id && (get().inventory[id] ?? 0) > 0;
}
export function ownsItem(id: ItemId): boolean {
  const s = get();
  return (s.inventory[id] ?? 0) > 0 || s.placed.some((p) => p.itemId === id) || isEquipped(id);
}

function claimUnlockNode(nodeId: string, silent: boolean): boolean {
  const node = getUnlockNode(nodeId);
  const s = get();
  if (!node || s.claimedUnlocks.includes(nodeId) || s.stars < node.starCost) return false;
  set({ claimedUnlocks: [...s.claimedUnlocks, nodeId] });
  if (!silent) bus.emit('unlock:claimed', { node });
  return true;
}

/** Claim every cost-0 node without ceremony (fresh save, or content that gained free nodes). */
export function autoClaimFreeNodes(): void {
  const claimed = new Set(get().claimedUnlocks);
  const free = getUnlockTree().filter((n) => n.starCost <= 0 && !claimed.has(n.id));
  if (free.length) set({ claimedUnlocks: [...get().claimedUnlocks, ...free.map((n) => n.id)] });
}

/* ------------------------------------------------------------------ */
/* Star Blossoms                                                       */
/* ------------------------------------------------------------------ */

/** Where the blossom track starts (the last fixed node, at least 200★). */
export function blossomTrackBase(): number {
  return blossomBase(getUnlockTree());
}

/** Earned / claimed / claimable blossoms and the distance to the next one. */
export function blossomStatus(): BlossomStatus {
  const s = get();
  return computeBlossomStatus(s.stars, s.blossoms, blossomTrackBase());
}

/** How many Star Blossoms are waiting to be claimed. */
export function claimableBlossoms(): number {
  return blossomStatus().claimable;
}

/** The blossom to claim next and the rewards it offers (the same every time), or null when none is waiting. */
export function currentBlossomOffer(): { index: number; options: BlossomReward[] } | null {
  const index = blossomStatus().claimIndex;
  if (index === null) return null;
  const b = get().blossoms;
  return { index, options: blossomOffer(index, b.seed, allItems(), takenItems(b.picks)) };
}

function newBlossomSeed(): number {
  return (Math.floor(rng() * 0xfffffffe) + 1) >>> 0;
}

function claimBlossomReward(index: number, choice: string): boolean {
  const offer = currentBlossomOffer();
  // In order, once: only the next unclaimed blossom can be claimed, so an index never pays twice.
  if (!offer || offer.index !== index) return false;
  const reward = offer.options.find((o) => rewardKey(o) === choice);
  if (!reward) return false;
  const s = get();
  const id = blossomNodeId(index);
  set({
    blossoms: { ...s.blossoms, starsBest: Math.max(s.blossoms.starsBest, s.stars), picks: [...s.blossoms.picks, { index, reward }] },
    claimedUnlocks: s.claimedUnlocks.includes(id) ? s.claimedUnlocks : [...s.claimedUnlocks, id]
  });
  if (reward.kind === 'item') {
    const item = itemById(reward.itemId);
    grant({ coins: 0, stars: 0, xp: 0, items: [reward.itemId] }, 'blossom');
    // Celebrated with the gift card (a reveal of the item); no villager sent it.
    bus.emit('gift:received', {
      itemId: reward.itemId,
      fromVillagerId: null,
      message: `Star Blossom ${index} opened just for you. It is waiting in your ${item?.outfit ? 'wardrobe' : 'bag'}.`
    });
  } else {
    set({ coins: get().coins + nonNeg(reward.coins) });
    emitWallet();
    bus.emit('ui:sfx', { name: 'coin' });
    useUI.getState().toast({ text: `Star Blossom ${index} burst into ${nonNeg(reward.coins)} coins!`, tone: 'reward', ttlMs: 5000 });
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Granting                                                            */
/* ------------------------------------------------------------------ */

export interface GrantOptions {
  /** No level-up, unlock-available or milestone toasts (used for starter items). */
  silent?: boolean;
  /** Filled with the level-up rewards this grant paid (used by the undo ledger). */
  levelLog?: { coins: number; items: ItemId[]; rewardedBefore: number };
}

/** Pick the item for a level reward (every 5th level), preferring ones not yet discovered. */
export function levelRewardItem(level: number, discovered: readonly ItemId[]): ItemId | null {
  const pool = allItems()
    .filter((i) => i.sources.includes('level'))
    .sort((a, b) => a.unlockStars - b.unlockStars || (a.id < b.id ? -1 : 1));
  if (pool.length === 0) return null;
  const start = Math.max(0, Math.floor(level / LEVEL_ITEM_EVERY) - 1);
  for (let k = 0; k < pool.length; k++) {
    const it = pool[(start + k) % pool.length];
    if (!discovered.includes(it.id)) return it.id;
  }
  return pool[start % pool.length].id;
}

/**
 * Apply a reward bundle: coins/stars/xp and items (+1 inventory each, discovered), level ups with their
 * rewards (paid once per level), unlock-available notices and catalog milestones.
 * Returns the item ids granted that were brand new discoveries.
 */
export function grant(reward: RewardBundle, source: GrantSource | string, opts: GrantOptions = {}): ItemId[] {
  const src = (source as GrantSource) ?? 'quest';
  const s = get();
  const prevStars = s.stars;
  const prevLevel = s.level;
  const inventory = { ...s.inventory };
  const discovered = [...s.discovered];
  const acquired: { itemId: ItemId; source: AcquireSource; isNew: boolean }[] = [];
  const newItems: ItemId[] = [];

  const addItem = (id: ItemId, as: AcquireSource) => {
    if (!itemById(id)) return;
    inventory[id] = (inventory[id] ?? 0) + 1;
    const isNew = !discovered.includes(id);
    if (isNew) {
      discovered.push(id);
      newItems.push(id);
    }
    acquired.push({ itemId: id, source: as, isNew });
  };

  for (const id of reward.items ?? []) addItem(id, acquireSource(src));

  let coins = s.coins + nonNeg(reward.coins);
  const stars = s.stars + nonNeg(reward.stars);
  const xp = s.xp + nonNeg(reward.xp);
  const level = levelForXp(xp).level;

  let levelRewardedUpTo = s.levelRewardedUpTo;
  if (opts.levelLog) opts.levelLog.rewardedBefore = s.levelRewardedUpTo;
  const levelUps: { level: number; reward: RewardBundle }[] = [];
  for (let L = prevLevel + 1; L <= level; L++) {
    if (L <= levelRewardedUpTo) continue;
    const items: ItemId[] = [];
    if (L % LEVEL_ITEM_EVERY === 0) {
      const it = levelRewardItem(L, discovered);
      if (it) {
        items.push(it);
        addItem(it, 'level');
      }
    }
    coins += LEVEL_UP_COINS;
    levelRewardedUpTo = L;
    if (opts.levelLog) {
      opts.levelLog.coins += LEVEL_UP_COINS;
      opts.levelLog.items.push(...items);
    }
    levelUps.push({ level: L, reward: { coins: LEVEL_UP_COINS, stars: 0, xp: 0, items } });
  }

  // Star Blossoms follow the best star count ever seen (so undo can't take one back or earn one twice).
  const base = blossomTrackBase();
  const earnedBefore = computeBlossomStatus(prevStars, s.blossoms, base).earned;
  let blossoms = s.blossoms;
  if (stars > blossoms.starsBest) blossoms = { ...blossoms, starsBest: stars };
  const earnedNow = computeBlossomStatus(stars, blossoms, base).earned;
  if (earnedNow > 0 && blossoms.seed === 0) blossoms = { ...blossoms, seed: newBlossomSeed() };

  set({ coins, stars, xp, level, inventory, discovered, levelRewardedUpTo, blossoms });

  for (const a of acquired) bus.emit('item:acquired', a);
  emitWallet();
  if (!opts.silent) {
    for (const lu of levelUps) bus.emit('level:up', lu);
    const claimed = new Set(get().claimedUnlocks);
    for (const node of nodesCrossed(getUnlockTree(), prevStars, stars, claimed)) bus.emit('unlock:available', { node });
    for (let n = earnedBefore + 1; n <= earnedNow; n++) bus.emit('unlock:available', { node: blossomNode(n, base) });
  }
  checkCatalogMilestones(!!opts.silent);
  return newItems;
}

/** Remove one copy of an item if it is unused (in inventory, not equipped as the last copy). */
function takeBackUnused(id: ItemId, inventory: Record<ItemId, number>): boolean {
  const have = inventory[id] ?? 0;
  if (have <= 0) return false;
  if (isEquipped(id) && have <= 1) return false;
  if (have === 1) delete inventory[id];
  else inventory[id] = have - 1;
  return true;
}

/** Undo exactly what a completion granted. Never celebrates, never unclaims unlocks. */
export function revertCompletion(record: CompletionRecord): void {
  const s = get();
  const entry = s.ledger.find((e) => e.recordId === record.id);
  const xp = Math.max(0, s.xp - nonNeg(record.reward.xp));
  const level = levelForXp(xp).level;
  // Level rewards caused by this completion go back too (so a redo pays them again, exactly once), but only
  // when nothing else has levelled the player since and the undo really drops below those levels.
  const levelsPaid = Math.round(nonNeg(entry?.levelCoins ?? 0) / LEVEL_UP_COINS);
  const revertLevels =
    !!entry &&
    entry.levelRewardedBefore !== undefined &&
    levelsPaid > 0 &&
    level <= entry.levelRewardedBefore &&
    s.levelRewardedUpTo === entry.levelRewardedBefore + levelsPaid;
  const items = entry ? [...entry.items, ...(revertLevels ? (entry.levelItems ?? []) : [])] : (record.reward.items ?? []);
  const newItems = entry ? entry.newItems : [];
  const inventory = { ...s.inventory };
  let discovered = s.discovered;
  for (const id of items) {
    if (!takeBackUnused(id, inventory)) continue;
    const stillOwned = (inventory[id] ?? 0) > 0 || s.placed.some((p) => p.itemId === id) || isEquipped(id);
    if (newItems.includes(id) && !stillOwned) discovered = discovered.filter((d) => d !== id);
  }
  set({
    coins: Math.max(0, s.coins - nonNeg(record.reward.coins) - (revertLevels ? nonNeg(entry?.levelCoins ?? 0) : 0)),
    stars: Math.max(0, s.stars - nonNeg(record.reward.stars)),
    xp,
    level,
    levelRewardedUpTo: revertLevels && entry?.levelRewardedBefore !== undefined ? entry.levelRewardedBefore : s.levelRewardedUpTo,
    inventory,
    discovered,
    // A gift reset the counter: give back the count it had (plus completions since). Otherwise just un-count this one.
    completionsSinceGift: entry?.gift
      ? Math.min(GIFT_GUARANTEE_AT - 1, s.completionsSinceGift + nonNeg(entry.sinceGiftBefore ?? 0))
      : Math.max(0, s.completionsSinceGift - 1),
    ledger: entry ? s.ledger.filter((e) => e !== entry) : s.ledger
  });
  emitWallet();
}

function pickWeighted(items: ItemDef[]): ItemDef | null {
  if (items.length === 0) return null;
  return weightedPick(
    rng,
    items.map((i) => [i, RARITY_WEIGHT[i.rarity] ?? 10] as const)
  );
}

/** Roll a surprise gift after a completion. Returns the gifted item id or null. */
export function rollGift(): { itemId: ItemId; fromVillagerId: VillagerId | null; message: string } | null {
  const s = get();
  const count = s.completionsSinceGift + 1;
  const guaranteed = count >= GIFT_GUARANTEE_AT;
  const pool = allItems().filter((i) => i.sources.includes('gift'));
  if (pool.length === 0 || (!guaranteed && rng() >= GIFT_CHANCE)) {
    set({ completionsSinceGift: count });
    return null;
  }
  const undiscovered = pool.filter((i) => !s.discovered.includes(i.id));
  const item = pickWeighted(undiscovered.length && rng() < 0.7 ? undiscovered : pool);
  if (!item) {
    set({ completionsSinceGift: count });
    return null;
  }
  const villagers = progressionContent().pack.villagers.filter((v) => isVillagerUnlocked(v.id));
  const from = villagers.length ? villagers[Math.floor(rng() * villagers.length) % villagers.length] : null;
  let message = '';
  if (from) {
    try {
      message = sayLine(from.id, 'gift', { item: item.name }) || '';
    } catch {
      message = '';
    }
    if (!message) message = `${from.name} left you a little something: ${item.name}!`;
  } else {
    message = `A surprise gift washed ashore: ${item.name}!`;
  }
  set({ completionsSinceGift: 0 });
  return { itemId: item.id, fromVillagerId: from?.id ?? null, message };
}

/** Full task-completion handler: reward + gift roll + ledger entry. */
export function handleTaskCompleted(record: CompletionRecord): void {
  if (get().ledger.some((e) => e.recordId === record.id)) return;
  const sinceGiftBefore = get().completionsSinceGift;
  const levelLog = { coins: 0, items: [] as ItemId[], rewardedBefore: get().levelRewardedUpTo };
  const newItems = grant(record.reward, 'task', { levelLog });
  const items = (record.reward.items ?? []).filter((id) => !!itemById(id));
  const gift = rollGift();
  let giftId: ItemId | null = null;
  if (gift) {
    const giftNew = grant({ coins: 0, stars: 0, xp: 0, items: [gift.itemId] }, 'gift');
    giftId = gift.itemId;
    items.push(gift.itemId);
    newItems.push(...giftNew);
    bus.emit('gift:received', gift);
  }
  const entry: LedgerEntry = { recordId: record.id, items, newItems, gift: giftId, sinceGiftBefore };
  if (levelLog.coins > 0 || levelLog.items.length > 0) {
    entry.levelCoins = levelLog.coins;
    entry.levelItems = levelLog.items;
    entry.levelRewardedBefore = levelLog.rewardedBefore;
  }
  const ledger = [...get().ledger, entry];
  set({ ledger: ledger.length > LEDGER_CAP ? ledger.slice(ledger.length - LEDGER_CAP) : ledger });
}

/* ------------------------------------------------------------------ */
/* Catalog milestones                                                  */
/* ------------------------------------------------------------------ */

let checkingMilestones = false;
export function checkCatalogMilestones(silent = false): void {
  if (checkingMilestones) return;
  checkingMilestones = true;
  try {
    const milestones = [...progressionContent().catalogMilestones].sort((a, b) => a.count - b.count);
    for (const m of milestones) {
      const s = get();
      if (s.catalogMilestonesClaimed.includes(m.count) || discoveredCount() < m.count) continue;
      set({ catalogMilestonesClaimed: [...s.catalogMilestonesClaimed, m.count] });
      const item = itemById(m.itemId);
      if (!item) continue;
      grant({ coins: 0, stars: 0, xp: 0, items: [m.itemId] }, 'catalog', { silent });
      if (!silent) useUI.getState().toast({ text: `Catalog milestone: ${m.count} discoveries! You received ${item.name}.`, tone: 'reward', ttlMs: 5000 });
    }
  } finally {
    checkingMilestones = false;
  }
}

/** Number of discovered items that exist in content. */
export function discoveredCount(): number {
  return get().discovered.filter((id) => !!itemById(id)).length;
}

/* ------------------------------------------------------------------ */
/* Shop                                                                */
/* ------------------------------------------------------------------ */

export function currentSeason(): Season {
  return seasonOf(now(), getSettings().hemisphere);
}

export function shopStock(day: DayKey): ItemDef[] {
  return computeShopStock(allItems(), day, get().stars, currentSeason());
}

/** Why an item can't be bought right now, or null if it can. */
export function buyBlocker(itemId: ItemId): string | null {
  const item = itemById(itemId);
  const s = get();
  if (!item || !isShopItem(item)) return 'Not for sale';
  if (item.unlockStars > s.stars) return `Unlocks at ${item.unlockStars} ★`;
  if (!inSeason(item, currentSeason())) return 'Out of season';
  const tool = isTool(item);
  if (tool) {
    const kind = toolKindOfItem(itemId);
    if (kind && !isToolUnlocked(kind)) return 'Claim it in the Star Tree';
  }
  if ((tool || item.outfit) && ownsItem(itemId)) return 'Owned';
  if (s.coins < item.price) return `Need ${item.price - s.coins} more`;
  return null;
}

function buyItem(itemId: ItemId): boolean {
  if (buyBlocker(itemId) !== null) {
    bus.emit('ui:sfx', { name: 'error' });
    return false;
  }
  const item = itemById(itemId) as ItemDef;
  set({ coins: get().coins - item.price, coinsSpent: get().coinsSpent + item.price });
  bus.emit('shop:purchased', { itemId, price: item.price });
  grant({ coins: 0, stars: 0, xp: 0, items: [itemId] }, 'shop');
  return true;
}

/* ------------------------------------------------------------------ */
/* Tool spots                                                          */
/* ------------------------------------------------------------------ */

const SPOT_VERB: Record<SpotKind, string> = {
  bug: 'You caught',
  fish: 'You reeled in',
  dig: 'You dug up',
  flower: 'The flowers thanked you with'
};

export function handleSpotUsed(kind: SpotKind): ItemId | null {
  const pool = allItems().filter((i) => i.category === 'collectible' && i.spot === kind);
  if (pool.length === 0) return null;
  const disc = get().discovered;
  const fresh = pool.filter((i) => !disc.includes(i.id));
  const item = pickWeighted(fresh.length ? fresh : pool);
  if (!item) return null;
  const isNew = !disc.includes(item.id);
  grant({ coins: 0, stars: 0, xp: 0, items: [item.id] }, 'spot');
  useUI.getState().toast({ text: `${SPOT_VERB[kind]} ${article(item.name)}${isNew ? ' — new for your catalog!' : '!'}`, tone: 'reward' });
  return item.id;
}

function article(name: string): string {
  return /^(the|a|an)\s/i.test(name) ? name : `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
}

/* ------------------------------------------------------------------ */
/* Placement                                                           */
/* ------------------------------------------------------------------ */

export function footprintOf(itemId: ItemId): readonly number[] | null {
  return itemById(itemId)?.model?.footprint ?? null;
}

/* ------------------------------------------------------------------ */
/* Home                                                                */
/* ------------------------------------------------------------------ */

export function homeStage(): HomeStage {
  return homeStageFor(get().home.tasksBest);
}
export function isHomeBuilt(): boolean {
  return homeStage() === HOME_FINISHED;
}
export function homeRoomLevel(): HomeRoomLevel {
  return homeRoomLevelFor(get().claimedUnlocks);
}

/**
 * Tell progression the player's lifetime completed-task count (core glue calls this after every
 * completion, undo and load). The home keeps the highest count ever seen, so undo never un-builds it.
 * Emits `home:stageChanged` when a new stage is reached, unless `silent` (loading a save).
 */
export function noteLifetimeTasks(count: number, opts: { silent?: boolean } = {}): HomeStage {
  const h = get().home;
  const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const previous = homeStageFor(h.tasksBest);
  if (n <= h.tasksBest) return previous;
  set({ home: { ...h, tasksBest: n } });
  const stage = homeStageFor(n);
  if (stage > previous && !opts.silent) bus.emit('home:stageChanged', { stage, previous });
  return stage;
}

/** Saves from before the home existed: indoor pieces placed on islands go back to the bag. Returns how many. */
export function packIndoorDecor(): number {
  const s = get();
  const r = packIndoorPlacements(s.placed, s.inventory, itemById);
  if (r.packed.length === 0) return 0;
  for (const p of r.packed) unregisterPlaced(p);
  set({ placed: r.placed, inventory: r.inventory });
  return r.packed.length;
}

/** Decor area of a place: an island's garden rectangle, or the home's room. */
export function decorAreaOf(place: PlaceId): ReturnType<typeof homeRoomArea> {
  return place === 'home' ? homeRoomArea(homeRoomLevel()) : getIslandLayout(place).decorArea;
}

export function placementProblemFor(itemId: ItemId, place: PlaceId, x: number, z: number, rot: Rot, ignoreUid?: string): PlacementProblem {
  const fp = footprintOf(itemId) ?? [1, 1];
  const s = get();
  if (!canPlaceIn(itemById(itemId), place)) return 'wrongPlace';
  if (place === 'home' && !isHomeBuilt()) return 'wrongPlace';
  const self = ignoreUid ? s.placed.find((p) => p.uid === ignoreUid) : undefined;
  const selfCells = self ? new Set(footprintCells(footprintOf(self.itemId) ?? [1, 1], self.x, self.z, self.rot).map((c) => cellKey(c.x, c.z))) : undefined;
  const base = placementProblem({
    footprint: fp,
    x,
    z,
    rot,
    decorArea: decorAreaOf(place),
    occupied: occupiedCells(s.placed, place, footprintOf, ignoreUid),
    walkable: place === 'home' ? () => true : (cx, cz) => isWalkable(place, cx, cz),
    selfCells
  });
  if (base !== null || place !== 'home') return base;
  return footprintCells(fp, x, z, rot).some((c) => isHomeDoorCell(c.x, c.z)) ? 'doorway' : null;
}

/* obstacles registered with the world, so we can clear them on reload */
const registered = new Set<string>();

function obstacleIdsFor(p: PlacedItem): string[] {
  const n = footprintCells(footprintOf(p.itemId) ?? [1, 1], p.x, p.z, p.rot).length;
  return Array.from({ length: n }, (_, i) => `${p.uid}#${i}`);
}

function registerPlaced(p: PlacedItem): void {
  footprintCells(footprintOf(p.itemId) ?? [1, 1], p.x, p.z, p.rot).forEach((c, i) => {
    const id = `${p.uid}#${i}`;
    registerObstacle(id, p.islandId, c.x, c.z, 0.45);
    registered.add(id);
  });
}

function unregisterPlaced(p: PlacedItem): void {
  for (const id of obstacleIdsFor(p)) {
    unregisterObstacle(id);
    registered.delete(id);
  }
}

export const LANDMARK_SCALE = 1.6;

/** World position of a built landmark (layout slot, or a ring around the plaza if slots run out). */
export function landmarkPosition(lm: Pick<BuiltLandmark, 'islandId' | 'slot'>): { x: number; z: number } {
  const layout = getIslandLayout(lm.islandId);
  const slot = layout.landmarkSlots[lm.slot];
  if (slot) return { x: slot.x, z: slot.z };
  const extra = lm.slot - layout.landmarkSlots.length;
  const angle = extra * ((Math.PI * 2) / 7) + 0.4;
  const r = Math.min(layout.radius * 0.6, 7 + Math.floor(extra / 7) * 3);
  return { x: layout.plaza.x + Math.cos(angle) * r, z: layout.plaza.z + Math.sin(angle) * r };
}

function landmarkRadius(lm: BuiltLandmark): number {
  const fp = landmarkById(lm.landmarkId)?.model.footprint ?? [2, 2];
  return Math.max(0.9, (Math.max(fp[0], fp[1]) * LANDMARK_SCALE) / 2) * 0.8;
}

function registerLandmark(lm: BuiltLandmark): void {
  const pos = landmarkPosition(lm);
  const id = `lm:${lm.goalId}`;
  registerObstacle(id, lm.islandId, pos.x, pos.z, landmarkRadius(lm));
  registered.add(id);
}

/** (Re)register every placed item and landmark as a world obstacle. */
export function registerAllObstacles(): void {
  for (const id of registered) unregisterObstacle(id);
  registered.clear();
  const s = get();
  for (const p of s.placed) registerPlaced(p);
  for (const lm of s.landmarks) registerLandmark(lm);
}

function placeItemAt(itemId: ItemId, islandId: PlaceId, x: number, z: number, rot: Rot): PlacedItem | null {
  const s = get();
  const item = itemById(itemId);
  if (!isPlaceable(item) || (s.inventory[itemId] ?? 0) <= 0 || !isPlace(islandId)) return null;
  if (placementProblemFor(itemId, islandId, x, z, rot) !== null) return null;
  const p: PlacedItem = { uid: uid('pl'), itemId, islandId, x: Math.round(x), z: Math.round(z), rot };
  const inventory = { ...s.inventory };
  if (inventory[itemId] <= 1) delete inventory[itemId];
  else inventory[itemId] -= 1;
  set({ placed: [...s.placed, p], inventory });
  registerPlaced(p);
  bus.emit('item:placed', { uid: p.uid, itemId, islandId });
  return p;
}

function movePlaced(id: string, x: number, z: number, rot: Rot): boolean {
  const s = get();
  const p = s.placed.find((q) => q.uid === id);
  if (!p) return false;
  if (placementProblemFor(p.itemId, p.islandId, x, z, rot, id) !== null) return false;
  const next: PlacedItem = { ...p, x: Math.round(x), z: Math.round(z), rot };
  unregisterPlaced(p);
  set({ placed: s.placed.map((q) => (q.uid === id ? next : q)) });
  registerPlaced(next);
  bus.emit('ui:sfx', { name: 'place' });
  return true;
}

function storePlaced(id: string): void {
  const s = get();
  const p = s.placed.find((q) => q.uid === id);
  if (!p) return;
  unregisterPlaced(p);
  set({ placed: s.placed.filter((q) => q.uid !== id), inventory: { ...s.inventory, [p.itemId]: (s.inventory[p.itemId] ?? 0) + 1 } });
  bus.emit('ui:sfx', { name: 'pickup' });
}

/* ------------------------------------------------------------------ */
/* Landmarks                                                           */
/* ------------------------------------------------------------------ */

/** Goal ids whose landmark was built during this session (animated rise). */
export const freshLandmarks = new Set<string>();

export function buildLandmark(goal: Goal): BuiltLandmark | null {
  const s = get();
  if (s.landmarks.some((l) => l.goalId === goal.id)) return null;
  const used = new Set(s.landmarks.filter((l) => l.islandId === goal.islandId).map((l) => l.slot));
  let slot = 0;
  while (used.has(slot)) slot++;
  const lm: BuiltLandmark = {
    goalId: goal.id,
    landmarkId: goal.landmarkId,
    islandId: goal.islandId,
    slot,
    goalTitle: goal.title,
    builtAt: now()
  };
  set({ landmarks: [...s.landmarks, lm] });
  registerLandmark(lm);
  freshLandmarks.add(goal.id);
  bus.emit('landmark:built', { landmark: lm });
  return lm;
}

/* ------------------------------------------------------------------ */
/* Fresh save                                                          */
/* ------------------------------------------------------------------ */

/** Starter items (silent) + auto-claim free nodes. */
export function setupFreshSave(): void {
  const ids = progressionContent().starterItemIds.filter((id) => !!itemById(id) && !get().discovered.includes(id));
  if (ids.length) grant({ coins: 0, stars: 0, xp: 0, items: ids }, 'starter', { silent: true });
  autoClaimFreeNodes();
}

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const numArr = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)) : []);
const isIsland = (v: unknown): v is IslandId => typeof v === 'string' && (ISLAND_IDS as readonly string[]).includes(v);
const isPlace = (v: unknown): v is PlaceId => v === 'home' || isIsland(v);

function sanitizePlaced(v: unknown): PlacedItem[] {
  if (!Array.isArray(v)) return [];
  const out: PlacedItem[] = [];
  for (const p of v) {
    if (!isObj(p) || typeof p.uid !== 'string' || typeof p.itemId !== 'string' || !isPlace(p.islandId)) continue;
    const rot = num(p.rot, 0);
    out.push({ uid: p.uid, itemId: p.itemId, islandId: p.islandId, x: Math.round(num(p.x, 0)), z: Math.round(num(p.z, 0)), rot: ([0, 1, 2, 3].includes(rot) ? rot : 0) as Rot });
  }
  return out;
}

function sanitizeLandmarks(v: unknown): BuiltLandmark[] {
  if (!Array.isArray(v)) return [];
  const out: BuiltLandmark[] = [];
  for (const l of v) {
    if (!isObj(l) || typeof l.goalId !== 'string' || typeof l.landmarkId !== 'string' || !isIsland(l.islandId)) continue;
    if (out.some((o) => o.goalId === l.goalId)) continue;
    out.push({
      goalId: l.goalId,
      landmarkId: l.landmarkId,
      islandId: l.islandId,
      slot: Math.max(0, Math.round(num(l.slot, 0))),
      goalTitle: typeof l.goalTitle === 'string' ? l.goalTitle : 'A big goal',
      builtAt: num(l.builtAt, 0)
    });
  }
  return out;
}

function sanitizeLedger(v: unknown): LedgerEntry[] {
  if (!Array.isArray(v)) return [];
  const out: LedgerEntry[] = [];
  for (const e of v) {
    if (!isObj(e) || typeof e.recordId !== 'string') continue;
    const entry: LedgerEntry = { recordId: e.recordId, items: strArr(e.items), newItems: strArr(e.newItems), gift: typeof e.gift === 'string' ? e.gift : null };
    if (typeof e.sinceGiftBefore === 'number' && Number.isFinite(e.sinceGiftBefore)) entry.sinceGiftBefore = Math.max(0, Math.round(e.sinceGiftBefore));
    if (typeof e.levelCoins === 'number' && Number.isFinite(e.levelCoins)) entry.levelCoins = Math.max(0, Math.round(e.levelCoins));
    if (Array.isArray(e.levelItems)) entry.levelItems = strArr(e.levelItems);
    if (typeof e.levelRewardedBefore === 'number' && Number.isFinite(e.levelRewardedBefore)) entry.levelRewardedBefore = Math.max(1, Math.round(e.levelRewardedBefore));
    out.push(entry);
  }
  return out.slice(-LEDGER_CAP);
}

export function hydrateProgress(data: unknown): PersistedProgress {
  const d = defaultProgress();
  if (!isObj(data)) return d;
  const inventory: Record<ItemId, number> = {};
  if (isObj(data.inventory)) {
    for (const [k, v] of Object.entries(data.inventory)) {
      const n = Math.floor(num(v, 0));
      if (n > 0) inventory[k] = n;
    }
  }
  const xp = Math.max(0, num(data.xp, 0));
  const level = levelForXp(xp).level;
  const stars = Math.max(0, Math.round(num(data.stars, 0)));
  const blossoms = sanitizeBlossoms(data.blossoms, stars);
  // A save from before blossoms existed has no seed yet. Derive one from the save itself, so the offers are
  // the same on every reload until the next autosave stores it.
  if (blossoms.seed === 0 && blossoms.starsBest >= BLOSSOM_MIN_BASE) blossoms.seed = hashString(`${stars}|${xp}|${strArr(data.discovered).join(',')}`) || 1;
  // Claimed blossoms also live in claimedUnlocks (as `blossom:<n>`) so the usual "unlock ready" signals see them.
  const claimedUnlocks = [...new Set(strArr(data.claimedUnlocks).filter((id) => !isBlossomNodeId(id))), ...blossoms.picks.map((p) => blossomNodeId(p.index))];
  return {
    coins: Math.max(0, Math.round(num(data.coins, 0))),
    coinsSpent: Math.max(0, Math.round(num(data.coinsSpent, 0))),
    stars,
    xp,
    level,
    inventory,
    discovered: [...new Set(strArr(data.discovered))],
    claimedUnlocks,
    placed: sanitizePlaced(data.placed),
    landmarks: sanitizeLandmarks(data.landmarks),
    completionsSinceGift: Math.max(0, Math.round(num(data.completionsSinceGift, 0))),
    catalogMilestonesClaimed: [...new Set(numArr(data.catalogMilestonesClaimed))],
    levelRewardedUpTo: Math.max(level, Math.round(num(data.levelRewardedUpTo, level))),
    ledger: sanitizeLedger(data.ledger),
    home: sanitizeHome(data.home),
    blossoms
  };
}

function sanitizeHome(v: unknown): HomeState {
  if (!isObj(v)) return { tasksBest: 0, wall: 0, floor: 0 };
  return {
    tasksBest: Math.max(0, Math.floor(num(v.tasksBest, 0))),
    wall: clampStyleIndex(v.wall, HOME_WALLS.length),
    floor: clampStyleIndex(v.floor, HOME_FLOORS.length)
  };
}

export function serializeProgress(): PersistedProgress {
  const s = get();
  return {
    coins: s.coins,
    coinsSpent: s.coinsSpent,
    stars: s.stars,
    xp: s.xp,
    level: s.level,
    inventory: s.inventory,
    discovered: s.discovered,
    claimedUnlocks: s.claimedUnlocks,
    placed: s.placed,
    landmarks: s.landmarks,
    completionsSinceGift: s.completionsSinceGift,
    catalogMilestonesClaimed: s.catalogMilestonesClaimed,
    levelRewardedUpTo: s.levelRewardedUpTo,
    ledger: s.ledger,
    home: s.home,
    blossoms: s.blossoms
  };
}

export function resetProgress(): void {
  set(defaultProgress());
  freshLandmarks.clear();
}

registerSlice<PersistedProgress>({
  key: 'progression',
  version: 1,
  serialize: serializeProgress,
  hydrate: (data) => set(hydrateProgress(data)),
  reset: resetProgress,
  validate: (d) => isObj(d)
});
persistStore(useProgress, (s) => s);

/** Name helper for villager ids (used by panels and toasts). */
export function villagerName(id: VillagerId | null): string | null {
  return id ? (villagerById(id)?.name ?? null) : null;
}
