/**
 * The companion: a small island sprite that follows the player once they have finished a few real tasks.
 * Pure rules (unit tested). Every variant is earned by a best-ever number (lifetime tasks, longest streak, goals
 * built), so nothing is ever taken back: a streak that ends keeps the friends it brought.
 */
export const COMPANION_IDS = ['sprig', 'pebble', 'bloom', 'ember', 'cloud', 'comet'] as const;
export type CompanionId = (typeof COMPANION_IDS)[number];

export type CompanionNeed = { kind: 'tasks' | 'streak' | 'goals'; count: number };

export interface CompanionDef {
  id: CompanionId;
  name: string;
  /** Shown under the name once they have joined. */
  blurb: string;
  need: CompanionNeed;
  /** How to earn them, in the player's words. */
  how: string;
  /** Body, accent and glow colours of the model. */
  colors: { body: string; accent: string; glow: string };
}

export const COMPANIONS: readonly CompanionDef[] = [
  { id: 'sprig', name: 'Sprig', blurb: 'A sprout sprite that grew out of your first finished tasks.', need: { kind: 'tasks', count: 5 }, how: 'Finish 5 tasks', colors: { body: '#bfe6a0', accent: '#5fae5a', glow: '#f4ffd6' } },
  { id: 'pebble', name: 'Pebble', blurb: 'Rolled out from under your first landmark and never left.', need: { kind: 'goals', count: 1 }, how: 'Build your first landmark by finishing a goal', colors: { body: '#c9c2b6', accent: '#8f887c', glow: '#fff2d0' } },
  { id: 'bloom', name: 'Bloom', blurb: 'Opens a little wider every day you show up.', need: { kind: 'streak', count: 3 }, how: 'Reach a 3-day streak', colors: { body: '#ffd0de', accent: '#f08fb0', glow: '#fff0c2' } },
  { id: 'ember', name: 'Ember', blurb: 'Warm from a whole week of days in a row. Stays warm either way.', need: { kind: 'streak', count: 7 }, how: 'Reach a 7-day streak', colors: { body: '#ffc98a', accent: '#f0803c', glow: '#fff1a8' } },
  { id: 'cloud', name: 'Nimbus', blurb: 'Drifted down to see what all the building was about.', need: { kind: 'goals', count: 3 }, how: 'Build 3 landmarks', colors: { body: '#f4f8ff', accent: '#a9c8ee', glow: '#ffffff' } },
  { id: 'comet', name: 'Comet', blurb: 'Three weeks of days lit this one. It will not go out.', need: { kind: 'streak', count: 21 }, how: 'Reach a 21-day streak', colors: { body: '#cfc6ff', accent: '#7d6cf0', glow: '#fff6b8' } }
];

export function companionDef(id: CompanionId): CompanionDef {
  return COMPANIONS.find((c) => c.id === id) ?? COMPANIONS[0];
}

export interface CompanionState {
  /** Longest streak ever reached, in days. Never goes down. */
  streakBest: number;
  /** Most goals ever built into landmarks. Never goes down. */
  goalsBest: number;
  /** Who is following; null = the first one earned. */
  active: CompanionId | null;
  /** The player asked them to stay home for now. */
  resting: boolean;
  /** Variants already introduced with a note. */
  seen: CompanionId[];
}

export function defaultCompanion(): CompanionState {
  return { streakBest: 0, goalsBest: 0, active: null, resting: false, seen: [] };
}

export interface CompanionProgress {
  tasks: number;
  streak: number;
  goals: number;
}

export const progressOf = (tasksBest: number, st: Pick<CompanionState, 'streakBest' | 'goalsBest'>): CompanionProgress => ({ tasks: tasksBest, streak: st.streakBest, goals: st.goalsBest });

export function isEarned(def: CompanionDef, p: CompanionProgress): boolean {
  return p[def.need.kind] >= def.need.count;
}

/** Everyone earned so far, in the order of the list. */
export function earnedCompanions(p: CompanionProgress): CompanionId[] {
  return COMPANIONS.filter((c) => isEarned(c, p)).map((c) => c.id);
}

/** Who follows the player right now (null = nobody yet, or they are resting at home). */
export function followingCompanion(st: CompanionState, p: CompanionProgress): CompanionId | null {
  if (st.resting) return null;
  const earned = earnedCompanions(p);
  if (earned.length === 0) return null;
  return st.active && earned.includes(st.active) ? st.active : earned[0];
}

/** Earned variants that have not been introduced yet. */
export function newCompanions(st: CompanionState, p: CompanionProgress): CompanionId[] {
  return earnedCompanions(p).filter((id) => !st.seen.includes(id));
}

/** "2 of 3 days" style progress toward a variant that is not earned yet. */
export function needText(def: CompanionDef, p: CompanionProgress): string {
  const have = Math.min(def.need.count, p[def.need.kind]);
  return `${def.how} (${have} of ${def.need.count})`;
}

const isId = (v: unknown): v is CompanionId => typeof v === 'string' && (COMPANION_IDS as readonly string[]).includes(v);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

export function sanitizeCompanion(v: unknown): CompanionState {
  if (typeof v !== 'object' || v === null) return defaultCompanion();
  const o = v as Record<string, unknown>;
  return {
    streakBest: count(o.streakBest),
    goalsBest: count(o.goalsBest),
    active: isId(o.active) ? o.active : null,
    resting: o.resting === true,
    seen: Array.isArray(o.seen) ? [...new Set(o.seen.filter(isId))] : []
  };
}

/**
 * Saves from before the companion (same slice version: the field is only added, so an older release can still read
 * a newer save). Landmarks already built count as goals, so
 * long-time players meet Pebble (and Nimbus) on their next visit instead of starting from nothing.
 */
export function migrateCompanionV1(data: unknown): unknown {
  if (typeof data !== 'object' || data === null) return data;
  const d = data as Record<string, unknown>;
  if (d.companion !== undefined) return data;
  const built = Array.isArray(d.landmarks) ? d.landmarks.length : 0;
  return { ...d, companion: { ...defaultCompanion(), goalsBest: built } };
}
