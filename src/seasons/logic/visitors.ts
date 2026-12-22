/**
 * The travelers' timetable (pure): who comes by on which day. OWNER: seasons.
 * A function of the day and the save's seed only: two days in every seven, never two days running, never
 * the same traveler twice in a row, and everyone comes by once within any three weeks.
 */
import type { VisitorDef, VisitorOfferKind, VisitorQuestDef } from '../../content';
import { hashString, mulberry32, pick, randInt, weightedPick } from '../../core/rng';
import { daysBetween } from '../../core/time';
import type { CompletionRecord, DayKey } from '../../core/types';

/** A Monday; only fixes where the seven-day blocks begin. */
const EPOCH: DayKey = '2020-01-06';
/** A new island gets a few days to itself before the first traveler. */
export const FIRST_VISIT_AFTER_DAYS = 3;

const mod = (a: number, n: number): number => ((a % n) + n) % n;
const rngFor = (seed: number, key: string) => mulberry32(hashString(`visitor|${seed}|${key}`));

/** Running number of the visit on `day`, or null when nobody comes. */
export function visitNumber(day: DayKey, seed: number): number | null {
  const idx = daysBetween(EPOCH, day);
  const block = Math.floor(idx / 7);
  const rng = rngFor(seed, `block${block}`);
  const first = randInt(rng, 1, 2);
  const second = randInt(rng, 4, 6);
  const dow = mod(idx, 7);
  if (dow === first) return block * 2;
  if (dow === second) return block * 2 + 1;
  return null;
}

/** Order of travelers in one round; never starts with the one who closed the round before. */
function round(cycle: number, count: number, seed: number): number[] {
  const shuffled = (c: number): number[] => {
    const rng = rngFor(seed, `round${c}`);
    const a = Array.from({ length: count }, (_, i) => i);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const order = shuffled(cycle);
  // The swap only touches the first two places, so the previous round's last place needs no swap of its own.
  if (count > 2 && order[0] === shuffled(cycle - 1)[count - 1]) [order[0], order[1]] = [order[1], order[0]];
  return order;
}

/** The traveler of a day, or null. `since` = first day of this save. */
export function visitorOn<V extends Pick<VisitorDef, 'id'>>(visitors: readonly V[], day: DayKey, seed: number, since: DayKey): V | null {
  if (visitors.length === 0 || daysBetween(since, day) < FIRST_VISIT_AFTER_DAYS) return null;
  const n = visitNumber(day, seed);
  if (n === null) return null;
  return visitors[round(Math.floor(n / visitors.length), visitors.length, seed)[mod(n, visitors.length)]];
}

export interface VisitOffer {
  kind: VisitorOfferKind;
  /** What the player gets. */
  itemId: string;
  /** Sale: price in coins. */
  price?: number;
  /** Quest: which tiny quest. */
  questId?: string;
}

/** What the traveler brings that day. Fixed once the day has been seen, so it cannot be rerolled. */
export function offerFor(
  visitor: Pick<VisitorDef, 'ware' | 'souvenir'>,
  allSouvenirs: readonly string[],
  quests: readonly VisitorQuestDef[],
  day: DayKey,
  seed: number,
  ctx: { owns: (itemId: string) => boolean; canTrade: boolean }
): VisitOffer {
  const rng = rngFor(seed, `offer${day}`);
  const kind = weightedPick<VisitorOfferKind>(rng, [
    ['sale', ctx.owns(visitor.ware.itemId) ? 0.5 : 3.5],
    ['trade', ctx.canTrade ? 3 : 0],
    ['quest', 3.5]
  ]);
  if (kind === 'sale') return { kind, itemId: visitor.ware.itemId, price: visitor.ware.price };
  const itemId = !ctx.owns(visitor.souvenir) ? visitor.souvenir : (allSouvenirs.find((id) => !ctx.owns(id)) ?? visitor.souvenir);
  if (kind === 'trade') return { kind, itemId };
  return { kind, itemId, questId: pick(rng, quests).id };
}

export function visitorQuestProgress(q: VisitorQuestDef, completionsOfDay: readonly Pick<CompletionRecord, 'category'>[]): number {
  const n = q.categories.length === 0 ? completionsOfDay.length : completionsOfDay.filter((c) => q.categories.includes(c.category)).length;
  return Math.min(q.target, n);
}
