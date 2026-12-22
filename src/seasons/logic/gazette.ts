/**
 * The weekly Island Gazette (pure): when an issue is due and what goes in it. OWNER: seasons.
 * A printed issue is a snapshot: it never changes afterwards. Copy only ever celebrates; an empty week is a
 * restful one, and nothing is compared with any other week.
 */
import { GAZETTE_HEADLINES, GAZETTE_MOMENTS, GAZETTE_SIGNOFFS, type GazetteMomentKind } from '../../content';
import { hashString, mulberry32, pick } from '../../core/rng';
import { addDays, dayKeyOf, daysBetween } from '../../core/time';
import type { CompletionRecord, DayKey, Goal, Rarity, TaskCategory } from '../../core/types';
import { startOfWeek } from './calendar';

/** A shorter stretch waits and joins the next issue (first days of a new island, a changed week start). */
export const MIN_ISSUE_DAYS = 3;
const MAX_ITEMS = 8;

export type DiaryEvent =
  | { day: DayKey; kind: 'item'; itemId: string }
  | { day: DayKey; kind: 'friend'; villagerId: string; tier: number }
  | { day: DayKey; kind: 'neighbor'; villagerId: string }
  | { day: DayKey; kind: 'island'; islandId: string }
  | { day: DayKey; kind: 'level'; level: number }
  | { day: DayKey; kind: 'tokens'; festivalId: string; amount: number };

export type AheadEntry =
  | { kind: 'festival'; day: DayKey; festivalId: string }
  | { kind: 'birthday'; day: DayKey; villagerId: string }
  | { kind: 'tasks'; day: DayKey; count: number; first: string };

export interface GazetteIssue {
  number: number;
  from: DayKey;
  to: DayKey;
  headline: string;
  total: number;
  byCategory: Partial<Record<TaskCategory, number>>;
  activeDays: number;
  streak: number;
  goalsBuilt: string[];
  goalsAdvanced: { title: string; steps: number }[];
  friends: { villagerId: string; tier: number }[];
  neighbors: string[];
  islands: string[];
  itemCount: number;
  items: string[];
  level: number | null;
  visitors: string[];
  festivals: { festivalId: string; tokens: number }[];
  moment: { kind: GazetteMomentKind; text: string };
  ahead: AheadEntry[];
  signoff: string;
}

/** The stretch the next issue covers, or null when none is due today. Several weeks away make one issue. */
export function dueIssue(lastTo: DayKey | null, since: DayKey, today: DayKey, weekStart: number): { from: DayKey; to: DayKey } | null {
  const to = addDays(startOfWeek(today, weekStart), -1);
  const from = lastTo ? addDays(lastTo, 1) : since;
  if (from > to || daysBetween(from, to) + 1 < MIN_ISSUE_DAYS) return null;
  return { from, to };
}

export interface IssueInput {
  number: number;
  from: DayKey;
  to: DayKey;
  /** All completions, goals, diary entries and visits; the issue picks out its own days. */
  completions: readonly CompletionRecord[];
  goals: readonly Pick<Goal, 'id' | 'title' | 'status' | 'completedAt'>[];
  diary: readonly DiaryEvent[];
  visits: readonly { day: DayKey; visitorId: string }[];
  streak: number;
  ahead: AheadEntry[];
  names: {
    villager: (id: string) => string;
    island: (id: string) => string;
    festival: (id: string) => string;
    item: (id: string) => { name: string; rarity: Rarity } | null;
  };
}

const RARITY_RANK: Record<Rarity, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };
const uniq = <T>(a: readonly T[]): T[] => [...new Set(a)];
const fill = (text: string, vars: Record<string, string>): string => text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');

export function composeIssue(i: IssueInput): GazetteIssue {
  const inWeek = <T extends { day: DayKey }>(e: T): boolean => e.day >= i.from && e.day <= i.to;
  const done = i.completions.filter((c) => c.dayKey >= i.from && c.dayKey <= i.to);
  const diary = i.diary.filter(inWeek);
  const rng = mulberry32(hashString(`gazette|${i.from}|${i.to}`));

  const byCategory: Partial<Record<TaskCategory, number>> = {};
  for (const c of done) byCategory[c.category] = (byCategory[c.category] ?? 0) + 1;

  const built = i.goals.filter((g) => {
    if (g.status !== 'complete' || g.completedAt === null) return false;
    const d = dayKeyOf(g.completedAt);
    return d >= i.from && d <= i.to;
  });
  const builtIds = new Set(built.map((g) => g.id));
  const goalsAdvanced: GazetteIssue['goalsAdvanced'] = [];
  for (const g of i.goals) {
    const steps = done.filter((c) => c.goalId === g.id).length;
    if (steps > 0 && !builtIds.has(g.id)) goalsAdvanced.push({ title: g.title, steps });
  }
  goalsAdvanced.sort((a, b) => b.steps - a.steps);

  const items = diary.filter((e) => e.kind === 'item');
  const known = uniq(items.map((e) => e.itemId)).filter((id) => i.names.item(id) !== null);
  const rank = (id: string): number => RARITY_RANK[i.names.item(id)?.rarity ?? 'common'];
  known.sort((a, b) => rank(b) - rank(a));

  const friendTiers = new Map<string, number>();
  for (const e of diary) if (e.kind === 'friend') friendTiers.set(e.villagerId, Math.max(e.tier, friendTiers.get(e.villagerId) ?? 0));
  const friends = [...friendTiers].map(([villagerId, tier]) => ({ villagerId, tier })).sort((a, b) => b.tier - a.tier);
  const neighbors = uniq(diary.flatMap((e) => (e.kind === 'neighbor' ? [e.villagerId] : [])));
  const islands = uniq(diary.flatMap((e) => (e.kind === 'island' ? [e.islandId] : [])));
  const levels = diary.flatMap((e) => (e.kind === 'level' ? [e.level] : []));
  const tokens = new Map<string, number>();
  for (const e of diary) if (e.kind === 'tokens') tokens.set(e.festivalId, (tokens.get(e.festivalId) ?? 0) + e.amount);

  const say = (kind: GazetteMomentKind, vars: Record<string, string> = {}) => ({ kind, text: fill(pick(rng, GAZETTE_MOMENTS[kind]), vars) });
  const big = done.filter((c) => c.size === 'L');
  const waited = done.filter((c) => c.wasOverdue);
  const treasure = known.find((id) => rank(id) >= RARITY_RANK.rare);
  const moment = built.length
    ? say('goal', { title: built[built.length - 1].title })
    : friends.length
      ? say('friend', { name: i.names.villager(friends[0].villagerId) })
      : islands.length
        ? say('island', { name: i.names.island(islands[0]) })
        : neighbors.length
          ? say('neighbor', { name: i.names.villager(neighbors[0]) })
          : big.length
            ? say('bigTask', { title: pick(rng, big).taskTitle })
            : tokens.size
              ? say('festival', { name: i.names.festival([...tokens.keys()][0]) })
              : waited.length
                ? say('waiting', { title: pick(rng, waited).taskTitle })
                : treasure
                  ? say('item', { title: i.names.item(treasure)?.name ?? '' })
                  : done.length
                    ? say('steady', { title: pick(rng, done).taskTitle })
                    : say('quiet');

  return {
    number: i.number,
    from: i.from,
    to: i.to,
    headline: pick(rng, done.length === 0 ? GAZETTE_HEADLINES.quiet : done.length < 8 ? GAZETTE_HEADLINES.gentle : GAZETTE_HEADLINES.busy),
    total: done.length,
    byCategory,
    activeDays: new Set(done.map((c) => c.dayKey)).size,
    streak: i.streak,
    goalsBuilt: built.map((g) => g.title),
    goalsAdvanced,
    friends,
    neighbors,
    islands,
    itemCount: items.length,
    items: known.slice(0, MAX_ITEMS),
    level: levels.length ? Math.max(...levels) : null,
    visitors: uniq(i.visits.filter(inWeek).map((v) => v.visitorId)),
    festivals: [...tokens].map(([festivalId, amount]) => ({ festivalId, tokens: amount })),
    moment,
    ahead: i.ahead,
    signoff: pick(rng, GAZETTE_SIGNOFFS)
  };
}
