/**
 * Friendship hearts and milestones (pure). Friendship is 0..100, ten points per heart; it only ever rises,
 * and only through talking (once a day) and claiming bonus quests, so milestones stay tied to real tasks.
 */
import type { FriendshipLines, FriendshipTier } from '../../content';
import type { Rng } from '../../core/rng';

export const FRIENDSHIP_MAX = 100;
export const POINTS_PER_HEART = 10;
/** Extra chance of an item on a bonus quest claimed from a best friend. */
export const BEST_FRIEND_ITEM_BONUS = 0.1;
/** Item chance never goes above this, whatever the bonus. */
export const ITEM_CHANCE_CAP = 0.6;

export function clampFriendship(n: number): number {
  return Math.max(0, Math.min(FRIENDSHIP_MAX, Math.round(n)));
}

/** Whole hearts (0..10). */
export function heartsOf(friendship: number): number {
  return Math.floor(clampFriendship(friendship) / POINTS_PER_HEART);
}

/** How many tiers this much friendship has reached (tiers are sorted, lowest first). */
export function tiersReached(friendship: number, tiers: readonly FriendshipTier[]): number {
  const f = clampFriendship(friendship);
  let n = 0;
  for (const t of tiers) if (f >= t.hearts * POINTS_PER_HEART) n++;
  return n;
}

/** Tier indexes (0-based) that are reached but not granted yet. Granted tiers are never taken back. */
export function owedTiers(friendship: number, granted: number, tiers: readonly FriendshipTier[]): number[] {
  const reached = tiersReached(friendship, tiers);
  const out: number[] = [];
  for (let i = Math.max(0, granted); i < reached; i++) out.push(i);
  return out;
}

export interface BondProgress {
  /** Whole hearts, 0..10. */
  hearts: number;
  /** Hearts including a half (friendship / 10). */
  heartsExact: number;
  /** Number of tiers reached. */
  tier: number;
  /** Name of the reached tier, or null before the first one. */
  tierName: string | null;
  /** The milestone being worked toward; null once every tier is reached. */
  next: { name: string; hearts: number; toGo: number } | null;
  /** 0..1 along the way from the previous milestone (or zero) to the next one; 1 when there is no next. */
  fraction: number;
}

export function bondProgress(friendship: number, tiers: readonly FriendshipTier[]): BondProgress {
  const f = clampFriendship(friendship);
  const tier = tiersReached(f, tiers);
  const nextTier = tiers[tier];
  const prevPoints = tier > 0 ? tiers[tier - 1].hearts * POINTS_PER_HEART : 0;
  const base: Omit<BondProgress, 'next' | 'fraction'> = {
    hearts: heartsOf(f),
    heartsExact: f / POINTS_PER_HEART,
    tier,
    tierName: tier > 0 ? tiers[tier - 1].name : null
  };
  if (!nextTier) return { ...base, next: null, fraction: 1 };
  const nextPoints = nextTier.hearts * POINTS_PER_HEART;
  return {
    ...base,
    next: { name: nextTier.name, hearts: nextTier.hearts, toGo: (nextPoints - f) / POINTS_PER_HEART },
    fraction: Math.max(0, Math.min(1, (f - prevPoints) / Math.max(1, nextPoints - prevPoints)))
  };
}

/** "2 hearts", "1 heart", "½ heart", "1½ hearts". */
export function heartsLabel(hearts: number): string {
  const halves = Math.max(0, Math.round(hearts * 2));
  const whole = Math.floor(halves / 2);
  const half = halves % 2 === 1;
  const n = `${whole > 0 ? whole : ''}${half ? '½' : ''}` || '0';
  return `${n} ${halves <= 2 ? 'heart' : 'hearts'}`;
}

/** One short line for wherever hearts are shown: "1½ hearts to Close friends" or "Best friends". */
export function bondText(p: BondProgress): string {
  if (!p.next) return p.tierName ?? '';
  return `${heartsLabel(p.next.toGo)} to ${p.next.name}`;
}

/** The lines unlocked at a tier count (tier 1 = friend, 2 = + close, 3 = + best). The newest set counts double. */
export function unlockedLines(lines: FriendshipLines, tier: number, tiers: readonly FriendshipTier[]): string[] {
  const out: string[] = [];
  tiers.slice(0, Math.max(0, tier)).forEach((t, i) => {
    const set = lines[t.id] ?? [];
    out.push(...set);
    if (i === tier - 1 && tier > 1) out.push(...set);
  });
  return out;
}

/** Pick an unlocked friendship line, avoiding the one said last time. Null when nothing is unlocked. */
export function pickBondLine(lines: FriendshipLines | undefined, tier: number, tiers: readonly FriendshipTier[], rng: Rng, last?: string): string | null {
  if (!lines || tier <= 0) return null;
  let pool = unlockedLines(lines, tier, tiers);
  if (pool.length === 0) return null;
  const fresh = pool.filter((l) => l !== last);
  if (fresh.length > 0) pool = fresh;
  return pool[Math.floor(rng() * pool.length) % pool.length];
}

/** Bonus-quest item chance, a little better with a best friend. */
export function friendItemChance(base: number, bestFriend: boolean): number {
  if (base <= 0) return 0;
  return bestFriend ? Math.min(Math.max(base, ITEM_CHANCE_CAP), base + BEST_FRIEND_ITEM_BONUS) : base;
}
