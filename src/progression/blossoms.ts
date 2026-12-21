/**
 * Star Blossoms: the repeating track past the end of the Star Tree. Pure rules, no store access.
 *
 * - The track starts at `base` (the last fixed node, never below 200★). Every `BLOSSOM_STEP` lifetime stars
 *   past it earns one blossom: blossom N sits at `base + N·25`.
 * - Earned blossoms follow the HIGHEST lifetime stars ever seen, so undoing a completion never takes a
 *   blossom (or its reward) back, and re-earning the same stars never grants it twice.
 * - Blossoms are claimed in order (1, 2, 3…), each as a choice of one reward out of up to three exclusives.
 *   The offer is a pure function of the save's seed, the blossom index and the rewards already taken, so it
 *   is the same every time the panel is opened.
 * - When fewer than three exclusives remain, a coin bundle fills in, so the track never runs dry.
 */
import { mulberry32 } from '../core/rng';
import type { ItemDef, ItemId, UnlockNode } from '../core/types';

export const BLOSSOM_STEP = 25;
/** The track never starts below this, whatever the content's last node costs. */
export const BLOSSOM_MIN_BASE = 200;
export const BLOSSOM_CHOICES = 3;
/** Coins offered once the exclusives run out (about what 25★ of real tasks pay). */
export const BLOSSOM_COINS = 400;
const NODE_PREFIX = 'blossom:';

export type BlossomReward = { kind: 'item'; itemId: ItemId } | { kind: 'coins'; coins: number };

export interface BlossomPick {
  /** 1-based blossom number. */
  index: number;
  reward: BlossomReward;
}

export interface BlossomState {
  /** Highest lifetime stars ever reached. Never goes down. */
  starsBest: number;
  /** Per-save seed for the offers (0 until the first blossom is earned). */
  seed: number;
  /** Claimed blossoms in order: `picks[i].index === i + 1`. */
  picks: BlossomPick[];
}

export function defaultBlossoms(): BlossomState {
  return { starsBest: 0, seed: 0, picks: [] };
}

/** Stars at which the blossom track begins: the costliest fixed node (at least 200★). */
export function blossomBase(nodes: readonly UnlockNode[]): number {
  let base = BLOSSOM_MIN_BASE;
  for (const n of nodes) if (n.starCost > base) base = n.starCost;
  return base;
}

/** Blossoms earned in total for a lifetime-best star count. */
export function blossomsEarned(starsBest: number, base: number): number {
  if (!Number.isFinite(starsBest)) return 0;
  return Math.max(0, Math.floor((starsBest - base) / BLOSSOM_STEP));
}

/** Lifetime stars at which blossom `index` (1-based) is earned. */
export function blossomCost(index: number, base: number): number {
  return base + index * BLOSSOM_STEP;
}

export function blossomNodeId(index: number): string {
  return `${NODE_PREFIX}${index}`;
}

export function isBlossomNodeId(id: string): boolean {
  return id.startsWith(NODE_PREFIX);
}

/** A stand-in unlock node, so blossoms travel through the same "unlock ready" signals as fixed nodes. */
export function blossomNode(index: number, base: number): UnlockNode {
  return { id: blossomNodeId(index), kind: 'feature', targetId: String(index), label: `Star Blossom ${index}`, starCost: blossomCost(index, base) };
}

export interface BlossomStatus {
  /** Where the track starts. */
  base: number;
  /** Blossoms earned so far (from the lifetime best). */
  earned: number;
  claimed: number;
  /** Earned and not yet claimed. */
  claimable: number;
  /** The blossom to claim next (claimed + 1) when one is claimable. */
  claimIndex: number | null;
  /** The next blossom still to be earned, its cost and how far away it is from the current stars. */
  nextIndex: number;
  nextCost: number;
  toGo: number;
  /** 0..1 progress through the current 25★ stretch. */
  progress: number;
  /** True once the player has reached the start of the track. */
  started: boolean;
}

export function blossomStatus(stars: number, state: Pick<BlossomState, 'starsBest' | 'picks'>, base: number): BlossomStatus {
  const now = Number.isFinite(stars) ? Math.max(0, stars) : 0;
  const best = Math.max(now, state.starsBest);
  const claimed = state.picks.length;
  // Claimed blossoms are never taken back, even if the best somehow reads lower than they needed.
  const earned = Math.max(blossomsEarned(best, base), claimed);
  const claimable = earned - claimed;
  const nextIndex = earned + 1;
  const nextCost = blossomCost(nextIndex, base);
  const toGo = Math.max(1, nextCost - now);
  return {
    base,
    earned,
    claimed,
    claimable,
    claimIndex: claimable > 0 ? claimed + 1 : null,
    nextIndex,
    nextCost,
    toGo,
    progress: Math.max(0, Math.min(1, (BLOSSOM_STEP - toGo) / BLOSSOM_STEP)),
    started: best >= base
  };
}

/** "12★ to your next Star Blossom" */
export function blossomProgressText(status: Pick<BlossomStatus, 'toGo'>): string {
  return `${status.toGo}★ to your next Star Blossom`;
}

/** Stable key for a reward option (used in test ids and to claim). */
export function rewardKey(r: BlossomReward): string {
  return r.kind === 'item' ? `item:${r.itemId}` : 'coins';
}

/** The exclusives pool, in a content-order-independent order. */
export function blossomPool(items: readonly ItemDef[]): ItemDef[] {
  return items.filter((i) => i.sources.includes('blossom')).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Items already handed out by blossoms. */
export function takenItems(picks: readonly BlossomPick[]): Set<ItemId> {
  const out = new Set<ItemId>();
  for (const p of picks) if (p.reward.kind === 'item') out.add(p.reward.itemId);
  return out;
}

/** Offers try to span these groups, so a choice is rarely three of the same thing. */
function groupOf(item: ItemDef): string {
  switch (item.category) {
    case 'outdoor':
    case 'plant':
      return 'garden';
    case 'decor':
    case 'lighting':
    case 'wall':
      return 'decor';
    default:
      return item.category;
  }
}

/**
 * The rewards offered for blossom `index`: up to three exclusives not taken yet (different kinds where
 * possible), topped up with one coin bundle when fewer than three remain. Deterministic.
 */
export function blossomOffer(index: number, seed: number, pool: readonly ItemDef[], taken: ReadonlySet<ItemId>): BlossomReward[] {
  const rng = mulberry32(((seed >>> 0) ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0);
  const rest = blossomPool(pool).filter((i) => !taken.has(i.id));
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  const chosen: ItemDef[] = [];
  const groups = new Set<string>();
  for (const it of rest) {
    if (chosen.length >= BLOSSOM_CHOICES) break;
    if (groups.has(groupOf(it))) continue;
    groups.add(groupOf(it));
    chosen.push(it);
  }
  for (const it of rest) {
    if (chosen.length >= BLOSSOM_CHOICES) break;
    if (!chosen.includes(it)) chosen.push(it);
  }
  const offer: BlossomReward[] = chosen.map((it) => ({ kind: 'item', itemId: it.id }));
  if (offer.length < BLOSSOM_CHOICES) offer.push({ kind: 'coins', coins: BLOSSOM_COINS });
  return offer;
}

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

function sanitizeReward(v: unknown): BlossomReward | null {
  if (!isObj(v)) return null;
  if (v.kind === 'item' && typeof v.itemId === 'string' && v.itemId) return { kind: 'item', itemId: v.itemId };
  if (v.kind === 'coins') return { kind: 'coins', coins: int(v.coins) };
  return null;
}

/**
 * Read the blossom part of a save. Tolerates anything: saves from before blossoms existed get an empty
 * track whose best is their current stars (so a 260★ veteran finds two blossoms waiting). Each blossom
 * index and each exclusive is kept at most once, and the claimed list is renumbered 1..n.
 */
export function sanitizeBlossoms(v: unknown, stars: number): BlossomState {
  const now = int(stars);
  if (!isObj(v)) return { starsBest: now, seed: 0, picks: [] };
  const raw: BlossomPick[] = [];
  if (Array.isArray(v.picks)) {
    for (const p of v.picks) {
      if (!isObj(p)) continue;
      const index = int(p.index);
      const reward = sanitizeReward(p.reward);
      if (index < 1 || !reward) continue;
      raw.push({ index, reward });
    }
  }
  raw.sort((a, b) => a.index - b.index);
  const picks: BlossomPick[] = [];
  const seenIndex = new Set<number>();
  const seenItem = new Set<ItemId>();
  for (const p of raw) {
    if (seenIndex.has(p.index)) continue;
    if (p.reward.kind === 'item') {
      if (seenItem.has(p.reward.itemId)) continue;
      seenItem.add(p.reward.itemId);
    }
    seenIndex.add(p.index);
    picks.push({ index: picks.length + 1, reward: p.reward });
  }
  return { starsBest: Math.max(now, int(v.starsBest)), seed: int(v.seed) >>> 0, picks };
}
