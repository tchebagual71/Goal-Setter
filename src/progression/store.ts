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
import { getIslandLayout, isWalkable, registerObstacle, unregisterObstacle, useWorld } from '../world';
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
  HOME_DOOR_STYLES,
  HOME_FLOORS,
  HOME_ROOF_STYLES,
  HOME_WALLS,
  homeRoomArea,
  homeRoomLevelFor,
  homeStageFor,
  isHomeDoorCell,
  packIndoorPlacements,
  type HomeRoomLevel
} from './home';
import { LEVEL_ITEM_EVERY, LEVEL_UP_COINS, levelForXp } from './levels';
import { mountIn, pieceInfo } from './mount';
import { cellKey, footprintCells, footprintCenter, occupiedCells, placementProblem, type PlacedPiece, type PlacementProblem, type Rot } from './placement';
import { setProgressList } from './sets';
import { computeShopStock, DAILY_PICKS, inSeason, isShopItem } from './shop-logic';
import { buildUnlockTree, nodesCrossed, TOOL_NAMES } from './unlocks';
import { onWall, wallAnchors, wallProblem, wallSideOf, wallSlots, type WallPiece, type WallRow } from './walls';
import { FURNISH_SETS } from '../content';
import { companionDef, defaultCompanion, earnedCompanions, followingCompanion, migrateCompanionV1, newCompanions, progressOf, sanitizeCompanion, type CompanionId, type CompanionState } from './companion';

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
  placed: PlacedPiece[];
  landmarks: BuiltLandmark[];
  completionsSinceGift: number;
  catalogMilestonesClaimed: number[];
  /** Highest level whose level-up reward was paid (level rewards are paid once, never farmed via undo). */
  levelRewardedUpTo: number;
  ledger: LedgerEntry[];
  home: HomeState;
  /** Star Blossoms: the repeating track past the last Star Tree node (see ./blossoms.ts). */
  blossoms: BlossomState;
  /** Furnishing sets whose completion thank-you was paid (once each, never again after an undo). */
  setsClaimed?: string[];
  /** Items the player is saving for, first = the current goal. */
  wishlist?: ItemId[];
  /** Pieces new to the bag since it was last opened. */
  bagNew?: ItemId[];
  /** Star count at the last shop visit: anything unlocked after it is marked "New". */
  shopSeenStars?: number;
  /** The little friend who follows the player, and the best-ever numbers that earn its variants (see ./companion.ts). */
  companion: CompanionState;
}

/** The player's home (see ./home.ts for the rules). */
export interface HomeState {
  /** Highest lifetime completed-task count ever reached. Never goes down (undo never un-builds). */
  tasksBest: number;
  /** Index into HOME_WALLS / HOME_FLOORS. */
  wall: number;
  floor: number;
  /** Index into HOME_ROOF_STYLES / HOME_DOOR_STYLES. Absent = follows the wall color, as it always has. */
  roof?: number;
  door?: number;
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
  placeItem: (itemId: ItemId, place: PlaceId, x: number, z: number, rot: 0 | 1 | 2 | 3, row?: WallRow) => PlacedPiece | null;
  /** Small pieces standing on a moved table come along. `row` only matters for wall pieces. */
  moveItem: (uid: string, x: number, z: number, rot: 0 | 1 | 2 | 3, row?: WallRow) => boolean;
  storeItem: (uid: string) => void;
  /** Put everything placed here back in the bag. Returns how many pieces. */
  storeAll: (place: PlaceId) => number;
  /** Free wallpaper / floor / roof / door choice for the home. */
  setHomeStyle: (patch: { wall?: number; floor?: number; roof?: number; door?: number }) => void;
  /** Pin or unpin something to save for. */
  toggleWish: (itemId: ItemId) => void;
  /** Make a pinned item the current goal. */
  focusWish: (itemId: ItemId) => void;
  markBagSeen: () => void;
  markShopSeen: () => void;
  /** Choose who follows (one that is earned), or `null` to let them rest at home. */
  setCompanion: (id: CompanionId | null) => void;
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
    blossoms: defaultBlossoms(),
    setsClaimed: [],
    wishlist: [],
    bagNew: [],
    shopSeenStars: 0,
    companion: defaultCompanion()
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
  setCompanion: (id) => {
    const c = get().companion;
    if (id === null) set({ companion: { ...c, resting: true } });
    else if (earnedCompanions(progressOf(get().home.tasksBest, c)).includes(id)) set({ companion: { ...c, active: id, resting: false } });
  },
  claimUnlock: (nodeId) => claimUnlockNode(nodeId, false),
  claimBlossom: (index, choice) => claimBlossomReward(index, choice),
  placeItem: (itemId, islandId, x, z, rot, row) => placeItemAt(itemId, islandId, x, z, rot, row),
  moveItem: (id, x, z, rot, row) => movePlaced(id, x, z, rot, row),
  storeItem: (id) => storePlaced(id),
  storeAll: (place) => storeAllPlaced(place),
  toggleWish: (id) => {
    const list = get().wishlist ?? [];
    if (list.includes(id)) set({ wishlist: list.filter((w) => w !== id) });
    else if (canWish(id)) set({ wishlist: [...list, id].slice(-WISHLIST_MAX) });
  },
  focusWish: (id) => {
    const list = get().wishlist ?? [];
    if (list.includes(id) && list[0] !== id) set({ wishlist: [id, ...list.filter((w) => w !== id)] });
  },
  markBagSeen: () => {
    if (get().bagNew?.length) set({ bagNew: [] });
  },
  markShopSeen: () => {
    if (get().shopSeenStars !== get().stars) set({ shopSeenStars: get().stars });
  },
  setHomeStyle: (patch) => {
    const h = get().home;
    const wall = patch.wall === undefined ? h.wall : clampStyleIndex(patch.wall, HOME_WALLS.length);
    const floor = patch.floor === undefined ? h.floor : clampStyleIndex(patch.floor, HOME_FLOORS.length);
    const roof = patch.roof === undefined ? h.roof : clampStyleIndex(patch.roof, HOME_ROOF_STYLES.length);
    const door = patch.door === undefined ? h.door : clampStyleIndex(patch.door, HOME_DOOR_STYLES.length);
    if (wall !== h.wall || floor !== h.floor || roof !== h.roof || door !== h.door) {
      const next: HomeState = { ...h, wall, floor };
      if (roof !== undefined) next.roof = roof;
      if (door !== undefined) next.door = door;
      set({ home: next });
    }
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
    // The celebration card for a coin blossom is shown by juice (it watches this claim).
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

  const fresh = opts.silent ? [] : newItems.filter((id) => isPlaceable(itemById(id)));
  set({ coins, stars, xp, level, inventory, discovered, levelRewardedUpTo, blossoms });
  if (fresh.length) set({ bagNew: [...(s.bagNew ?? []).filter((id) => !fresh.includes(id)), ...fresh].slice(-60) });

  for (const a of acquired) bus.emit('item:acquired', a);
  emitWallet();
  if (!opts.silent) {
    for (const lu of levelUps) bus.emit('level:up', lu);
    const claimed = new Set(get().claimedUnlocks);
    for (const node of nodesCrossed(getUnlockTree(), prevStars, stars, claimed)) bus.emit('unlock:available', { node });
    for (let n = earnedBefore + 1; n <= earnedNow; n++) bus.emit('unlock:available', { node: blossomNode(n, base) });
  }
  checkCatalogMilestones(!!opts.silent);
  if (newItems.length) checkFurnishSets(!!opts.silent);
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
  let message: string;
  if (from) {
    let line = '';
    try {
      line = sayLine(from.id, 'gift', { item: item.name }) || '';
    } catch {
      // A villager without a gift line still gives the gift.
    }
    message = line || `${from.name} left you a little something: ${item.name}!`;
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
      if (!silent) useUI.getState().toast({ text: `Catalog milestone: ${m.count} discoveries! You received ${item.name}.`, tone: 'reward', ttlMs: 5000, notice: true });
    }
  } finally {
    checkingMilestones = false;
  }
}

/** Pay the one-time thank-you for every furnishing set that just became complete. */
export function checkFurnishSets(silent = false): void {
  for (const p of setProgressList(get().discovered)) {
    const claimed = get().setsClaimed ?? [];
    if (!p.complete || claimed.includes(p.set.id)) continue;
    set({ setsClaimed: [...claimed, p.set.id] });
    grant({ coins: p.reward, stars: 0, xp: 0, items: [] }, 'catalog', { silent });
    if (!silent) useUI.getState().toast({ text: `${p.set.name} set complete! Here are ${p.reward} coins for your next cozy idea.`, tone: 'reward', ttlMs: 6000, notice: true });
  }
}

/* ------------------------------------------------------------------ */
/* Wishlist                                                            */
/* ------------------------------------------------------------------ */

export const WISHLIST_MAX = 12;

/** Anything the shop sells (now or later) that isn't a one-time piece already owned. */
export function canWish(id: ItemId): boolean {
  const item = itemById(id);
  return !!item && isShopItem(item) && !((item.outfit || isTool(item)) && ownsItem(id));
}

export interface WishGoal {
  item: ItemDef;
  /** Coins still needed (0 = affordable now). */
  coinsToGo: number;
  starsToGo: number;
}

let goalCache: { key: string; goal: WishGoal | null } | null = null;
/** The pinned item the player is saving for. Stable while nothing changes, so it works as a store selector. */
export function wishGoal(s: Pick<PersistedProgress, 'wishlist' | 'coins' | 'stars'> = get()): WishGoal | null {
  const item = itemById(s.wishlist?.[0] ?? '');
  const key = item ? `${item.id}|${s.coins}|${s.stars}` : '';
  if (goalCache?.key === key && goalCache.goal?.item === item) return goalCache.goal;
  const goal = item ? { item, coinsToGo: Math.max(0, item.price - s.coins), starsToGo: Math.max(0, item.unlockStars - s.stars) } : null;
  goalCache = { key, goal };
  return goal;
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

/** Today's picks at the stall of the island the player is on (or was on before stepping inside). */
export function shopStock(day: DayKey, island: IslandId = useWorld.getState().currentIsland): ItemDef[] {
  const local = FURNISH_SETS.find((f) => f.islandId === island)?.id;
  return computeShopStock(allItems(), day, get().stars, currentSeason(), DAILY_PICKS, island, (i) => !!local && pieceInfo(i).setId === local);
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
  const wishes = get().wishlist;
  if (wishes?.includes(itemId)) set({ wishlist: wishes.filter((w) => w !== itemId) });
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

/** The cottage's outside colors: the player's pick, or the ones that have always gone with their wall color. */
export function homeExterior(home: HomeState = get().home): { roof: string; door: string } {
  const pick = (styles: typeof HOME_ROOF_STYLES, chosen: number | undefined) => (styles[chosen ?? home.wall % 4] ?? styles[0]).color;
  return { roof: pick(HOME_ROOF_STYLES, home.roof), door: pick(HOME_DOOR_STYLES, home.door) };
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

/* ---------------- the companion ---------------- */

/** Who is following the player right now (null = nobody yet, or resting). */
export function activeCompanion(): CompanionId | null {
  const s = get();
  return followingCompanion(s.companion, progressOf(s.home.tasksBest, s.companion));
}

/** Record a best-ever streak or one more goal built. Numbers only ever rise. */
export function noteCompanionProgress(p: { streakBest?: number; goalBuilt?: boolean }): void {
  const c = get().companion;
  const streakBest = Math.max(c.streakBest, Number.isFinite(p.streakBest) ? Math.floor(p.streakBest ?? 0) : 0);
  const goalsBest = c.goalsBest + (p.goalBuilt ? 1 : 0);
  if (streakBest !== c.streakBest || goalsBest !== c.goalsBest) set({ companion: { ...c, streakBest, goalsBest } });
}

/**
 * Introduce companions that were just earned (once each): marks them seen and returns them, newest last.
 * The first one simply starts following; later ones wait to be picked.
 */
export function introduceCompanions(): CompanionId[] {
  const s = get();
  const fresh = newCompanions(s.companion, progressOf(s.home.tasksBest, s.companion));
  if (fresh.length === 0) return [];
  set({ companion: { ...s.companion, seen: [...s.companion.seen, ...fresh] } });
  return fresh;
}

export { companionDef };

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
export function decorAreaOf(place: PlaceId, roomLevel: HomeRoomLevel = homeRoomLevel()): ReturnType<typeof homeRoomArea> {
  return place === 'home' ? homeRoomArea(roomLevel) : getIslandLayout(place).decorArea;
}

const cellsOf = (p: PlacedPiece) => footprintCells(footprintOf(p.itemId) ?? [1, 1], p.x, p.z, p.rot);
const mountOf = (p: Pick<PlacedPiece, 'itemId' | 'islandId'>) => mountIn(itemById(p.itemId), p.islandId);

/** A placed wall piece as slot geometry. */
export function wallPieceOf(p: Pick<PlacedPiece, 'itemId' | 'x' | 'z' | 'rot'> & { row?: WallRow }): WallPiece {
  const item = itemById(p.itemId);
  return { footprint: item?.model?.footprint ?? [1, 1], x: p.x, z: p.z, rot: p.rot, row: p.row ?? 1, tall: !!item && pieceInfo(item).tall };
}

/** The table, dresser or shelf at a cell whose top small pieces can stand on. */
export function surfaceAt(place: PlaceId, x: number, z: number, ignore?: ReadonlySet<string>): { uid: string; top: number } | null {
  for (const p of get().placed) {
    if (p.islandId !== place || ignore?.has(p.uid)) continue;
    const item = itemById(p.itemId);
    const top = item ? pieceInfo(item).top : null;
    if (top !== null && cellsOf(p).some((c) => c.x === x && c.z === z)) return { uid: p.uid, top };
  }
  return null;
}

/** Small pieces standing on this one. */
export function ridersOf(host: PlacedPiece): PlacedPiece[] {
  const item = itemById(host.itemId);
  if (!item || pieceInfo(item).top === null) return [];
  const cells = new Set(cellsOf(host).map((c) => cellKey(c.x, c.z)));
  return get().placed.filter((p) => p.islandId === host.islandId && p.uid !== host.uid && mountOf(p) === 'small' && cells.has(cellKey(p.x, p.z)));
}

/**
 * Why a piece can't go somewhere, or null. Pieces share the room in layers: rugs and paths only mind each other,
 * furniture stands on top of them, small things may stand on a clear tabletop, and wall pieces only mind the wall.
 */
export function placementProblemFor(itemId: ItemId, place: PlaceId, x: number, z: number, rot: Rot, ignoreUid?: string, row: WallRow = 1): PlacementProblem {
  const fp = footprintOf(itemId) ?? [1, 1];
  const s = get();
  const item = itemById(itemId);
  if (!canPlaceIn(item, place)) return 'wrongPlace';
  if (place === 'home' && !isHomeBuilt()) return 'wrongPlace';
  const mount = mountIn(item, place);
  const self = ignoreUid ? s.placed.find((p) => p.uid === ignoreUid) : undefined;
  if (mount === 'wall') {
    const piece = wallPieceOf({ itemId, x, z, rot, row });
    const problem = wallProblem(piece, homeRoomLevel());
    if (problem) return problem;
    const taken = new Set(s.placed.filter((p) => p.islandId === place && p.uid !== ignoreUid && mountOf(p) === 'wall').flatMap((p) => wallSlots(wallPieceOf(p))));
    return wallSlots(piece).some((k) => taken.has(k)) ? 'overlap' : null;
  }
  const ignore = new Set<string>(self ? [self.uid, ...ridersOf(self).map((p) => p.uid)] : []);
  const others = s.placed.filter((p) => p.islandId === place && !ignore.has(p.uid));
  const layer = (m: string) => others.filter((p) => mountOf(p) === m);
  const onTop = mount === 'small' && surfaceAt(place, x, z, ignore) !== null;
  const minds = mount === 'rug' ? layer('rug') : onTop ? layer('small') : [...layer('floor'), ...layer('small')];
  // Our own pieces register obstacles with the world; those cells are judged by the layers above, not by terrain.
  const ownCells = new Set(s.placed.filter((p) => p.islandId === place && mountOf(p) !== 'wall').flatMap((p) => cellsOf(p).map((c) => cellKey(c.x, c.z))));
  const base = placementProblem({
    footprint: fp,
    x,
    z,
    rot,
    decorArea: decorAreaOf(place),
    occupied: occupiedCells(minds, place, footprintOf),
    walkable: place === 'home' ? () => true : (cx, cz) => isWalkable(place, cx, cz),
    selfCells: ownCells
  });
  if (base !== null || place !== 'home' || mount === 'rug') return base;
  return footprintCells(fp, x, z, rot).some((c) => isHomeDoorCell(c.x, c.z)) ? 'doorway' : null;
}

/* obstacles registered with the world, so we can clear them on reload */
const registered = new Set<string>();

function obstacleIdsFor(p: PlacedPiece): string[] {
  return Array.from({ length: cellsOf(p).length }, (_, i) => `${p.uid}#${i}`);
}

/** Rugs, paths and wall pieces never get in the way of walking. */
function registerPlaced(p: PlacedPiece): void {
  const mount = mountOf(p);
  if (mount === 'rug' || mount === 'wall') return;
  cellsOf(p).forEach((c, i) => {
    const id = `${p.uid}#${i}`;
    registerObstacle(id, p.islandId, c.x, c.z, 0.45);
    registered.add(id);
  });
}

function unregisterPlaced(p: PlacedPiece): void {
  for (const id of obstacleIdsFor(p)) {
    if (!registered.has(id)) continue;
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

/** Only wall pieces on the lower row carry `row`, so every other save entry looks exactly as it always has. */
function withRow(p: PlacedItem, row: WallRow | undefined): PlacedPiece {
  const item = itemById(p.itemId);
  return row === 0 && mountOf(p) === 'wall' && item && !pieceInfo(item).tall ? { ...p, row: 0 } : p;
}

function placeItemAt(itemId: ItemId, islandId: PlaceId, x: number, z: number, rot: Rot, row?: WallRow): PlacedPiece | null {
  const s = get();
  const item = itemById(itemId);
  if (!isPlaceable(item) || (s.inventory[itemId] ?? 0) <= 0 || !isPlace(islandId)) return null;
  if (placementProblemFor(itemId, islandId, x, z, rot, undefined, row) !== null) return null;
  const p = withRow({ uid: uid('pl'), itemId, islandId, x: Math.round(x), z: Math.round(z), rot }, row);
  const inventory = { ...s.inventory };
  if (inventory[itemId] <= 1) delete inventory[itemId];
  else inventory[itemId] -= 1;
  set({ placed: [...s.placed, p], inventory });
  registerPlaced(p);
  bus.emit('item:placed', { uid: p.uid, itemId, islandId });
  return p;
}

/** Where a small piece ends up when the table it stands on moves and turns. */
function rideAlong(rider: PlacedPiece, from: PlacedPiece, to: PlacedPiece): PlacedPiece {
  const fp = footprintOf(from.itemId) ?? [1, 1];
  const a = footprintCenter(fp, from.x, from.z, from.rot);
  const b = footprintCenter(fp, to.x, to.z, to.rot);
  const turns = (to.rot - from.rot + 4) % 4;
  let dx = rider.x - a.x;
  let dz = rider.z - a.z;
  // One quarter turn about +Y takes (x, z) to (z, -x).
  for (let i = 0; i < turns; i++) [dx, dz] = [dz, -dx];
  return { ...rider, x: Math.round(b.x + dx), z: Math.round(b.z + dz), rot: ((rider.rot + turns) % 4) as Rot };
}

function movePlaced(id: string, x: number, z: number, rot: Rot, row?: WallRow): boolean {
  const s = get();
  const p = s.placed.find((q) => q.uid === id);
  if (!p) return false;
  if (placementProblemFor(p.itemId, p.islandId, x, z, rot, id, row) !== null) return false;
  const next = withRow({ uid: p.uid, itemId: p.itemId, islandId: p.islandId, x: Math.round(x), z: Math.round(z), rot }, row);
  const moved = new Map<string, PlacedPiece>([[id, next]]);
  for (const r of ridersOf(p)) moved.set(r.uid, rideAlong(r, p, next));
  for (const q of s.placed) if (moved.has(q.uid)) unregisterPlaced(q);
  set({ placed: s.placed.map((q) => moved.get(q.uid) ?? q) });
  for (const q of moved.values()) registerPlaced(q);
  bus.emit('ui:sfx', { name: 'place' });
  return true;
}

/** Back to the bag. Small things that stood on it simply settle onto the floor of the same cell. */
function storePlaced(id: string): void {
  const s = get();
  const p = s.placed.find((q) => q.uid === id);
  if (!p) return;
  unregisterPlaced(p);
  set({ placed: s.placed.filter((q) => q.uid !== id), inventory: { ...s.inventory, [p.itemId]: (s.inventory[p.itemId] ?? 0) + 1 } });
  bus.emit('ui:sfx', { name: 'pickup' });
}

function storeAllPlaced(place: PlaceId): number {
  const s = get();
  const here = s.placed.filter((p) => p.islandId === place);
  if (here.length === 0) return 0;
  restorePlacements(s.placed.filter((p) => p.islandId !== place));
  bus.emit('ui:sfx', { name: 'pickup' });
  return here.length;
}

/**
 * Put the placements back to an earlier (or later) list, moving the difference in or out of the bag. Pieces are
 * only ever swapped between room and bag, never created: refuses when the bag no longer holds what is needed.
 */
export function restorePlacements(target: readonly PlacedPiece[]): boolean {
  const s = get();
  const inventory = { ...s.inventory };
  for (const p of s.placed) inventory[p.itemId] = (inventory[p.itemId] ?? 0) + 1;
  for (const p of target) inventory[p.itemId] = (inventory[p.itemId] ?? 0) - 1;
  if (Object.values(inventory).some((n) => n < 0)) return false;
  for (const id of Object.keys(inventory)) if (inventory[id] === 0) delete inventory[id];
  for (const p of s.placed) unregisterPlaced(p);
  set({ placed: [...target], inventory });
  for (const p of target) registerPlaced(p);
  return true;
}

/**
 * Make sure every wall piece at home really hangs on a wall. Needed for saves from when wall pieces stood on the
 * floor, and after a room upgrade moves the walls outward. A piece keeps its wall and position when it can,
 * otherwise takes the nearest free slot, and only goes back to the bag when no wall has room.
 */
export function settleWallPieces(): { moved: number; packed: number } {
  const before = get().placed;
  const isWall = (p: PlacedPiece) => p.islandId === 'home' && !!itemById(p.itemId) && mountOf(p) === 'wall';
  if (!isHomeBuilt() || !before.some(isWall)) return { moved: 0, packed: 0 };
  const level = homeRoomLevel();
  const kept: PlacedPiece[] = before.filter((p) => !isWall(p));
  const taken = new Set<string>();
  const fits = (p: PlacedPiece) => {
    const w = wallPieceOf(p);
    return wallProblem(w, level) === null && !wallSlots(w).some((k) => taken.has(k));
  };
  const hang = (p: PlacedPiece) => {
    wallSlots(wallPieceOf(p)).forEach((k) => taken.add(k));
    kept.push(p);
  };
  const loose = before.filter(isWall).filter((p) => {
    if (!fits(p)) return true;
    hang(p);
    return false;
  });
  if (loose.length === 0) return { moved: 0, packed: 0 };
  let packed = 0;
  for (const p of loose) {
    const fp = footprintOf(p.itemId) ?? [1, 1];
    const side = wallSideOf(p.rot) ?? 'back';
    const { row: _row, ...bare } = p;
    const home = onWall(side, side === 'back' ? p.x : p.z, fp, level);
    const spots = [home, ...wallAnchors(fp, level).sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z))];
    const rows: WallRow[] = p.row === 0 ? [0, 1] : [1, 0];
    const options = spots.flatMap((at) => rows.map((row) => withRow({ ...bare, ...at }, row)));
    const spot = options.find(fits);
    if (spot) hang(spot);
    else packed++;
  }
  restorePlacements(before.flatMap((p) => kept.find((k) => k.uid === p.uid) ?? []));
  return { moved: loose.length - packed, packed };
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

function sanitizePlaced(v: unknown): PlacedPiece[] {
  if (!Array.isArray(v)) return [];
  const out: PlacedPiece[] = [];
  for (const p of v) {
    if (!isObj(p) || typeof p.uid !== 'string' || typeof p.itemId !== 'string' || !isPlace(p.islandId)) continue;
    const rot = num(p.rot, 0);
    const piece: PlacedPiece = { uid: p.uid, itemId: p.itemId, islandId: p.islandId, x: Math.round(num(p.x, 0)), z: Math.round(num(p.z, 0)), rot: ([0, 1, 2, 3].includes(rot) ? rot : 0) as Rot };
    if (p.row === 0) piece.row = 0;
    out.push(piece);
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
    blossoms,
    setsClaimed: [...new Set(strArr(data.setsClaimed))],
    wishlist: [...new Set(strArr(data.wishlist))].slice(0, WISHLIST_MAX),
    bagNew: [...new Set(strArr(data.bagNew))].slice(-60),
    shopSeenStars: Math.max(0, Math.round(num(data.shopSeenStars, stars))),
    companion: sanitizeCompanion(data.companion)
  };
}

function sanitizeHome(v: unknown): HomeState {
  if (!isObj(v)) return { tasksBest: 0, wall: 0, floor: 0 };
  const home: HomeState = {
    tasksBest: Math.max(0, Math.floor(num(v.tasksBest, 0))),
    wall: clampStyleIndex(v.wall, HOME_WALLS.length),
    floor: clampStyleIndex(v.floor, HOME_FLOORS.length)
  };
  if (typeof v.roof === 'number') home.roof = clampStyleIndex(v.roof, HOME_ROOF_STYLES.length);
  if (typeof v.door === 'number') home.door = clampStyleIndex(v.door, HOME_DOOR_STYLES.length);
  return home;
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
    blossoms: s.blossoms,
    setsClaimed: s.setsClaimed,
    wishlist: s.wishlist,
    bagNew: s.bagNew,
    shopSeenStars: s.shopSeenStars,
    companion: s.companion
  };
}

export function resetProgress(): void {
  set(defaultProgress());
  freshLandmarks.clear();
}

registerSlice<PersistedProgress>({
  key: 'progression',
  // Still 1: the companion only adds a field, and a higher number would make the previous release refuse the save.
  version: 1,
  serialize: serializeProgress,
  hydrate: (data) => set(hydrateProgress(migrateCompanionV1(data) as typeof data)),
  reset: resetProgress,
  validate: (d) => isObj(d)
});
persistStore(useProgress, (s) => s);

/** Name helper for villager ids (used by panels and toasts). */
export function villagerName(id: VillagerId | null): string | null {
  return id ? (villagerById(id)?.name ?? null) : null;
}
