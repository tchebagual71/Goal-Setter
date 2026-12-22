/** Validation & tolerant parsing for quest data (drafts, patches and loaded saves). */
import { uid } from '../core/ids';
import { isValidDayKey } from '../core/time';
import {
  ISLAND_IDS,
  TASK_CATEGORIES,
  type CompletionRecord,
  type Goal,
  type IslandId,
  type Rarity,
  type Recurrence,
  type RecurrenceKind,
  type RewardBonus,
  type RewardBonusKind,
  type RewardBreakdown,
  type StreakState,
  type Subtask,
  type Task,
  type TaskCategory,
  type TaskSize
} from '../core/types';
import { cleanDueTime } from './dueTime';
import { RARITY_ORDER } from './rewards';
import { emptyCategoryCounts } from './selectors';
import { freshStreak } from './streak';
import type { QuestsData } from './types';

export const TITLE_MAX = 140;
export const NOTES_MAX = 2000;
export const SUBTASK_TITLE_MAX = 140;
export const MAX_SUBTASKS = 50;
export const MAX_INTERVAL = 365;
/** New tasks (and loaded ones with no readable category) file under "Other" until the player picks one. */
export const DEFAULT_CATEGORY: TaskCategory = 'other';
export const DEFAULT_SIZE: TaskSize = 'S';
export const DEFAULT_ISLAND: IslandId = 'sprout-cove';

const RECURRENCE_KINDS: readonly RecurrenceKind[] = ['daily', 'weekdays', 'weekly', 'monthly'];
const SIZES: readonly TaskSize[] = ['S', 'M', 'L'];
const BONUS_KINDS: readonly RewardBonusKind[] = [
  'firstOfDay',
  'combo',
  'streak',
  'overdueCleared',
  'subtasks',
  'goalStep',
  'goalComplete',
  'villagerQuest',
  'levelUp',
  'gift'
];

type Obj = Record<string, unknown>;

export function isObj(x: unknown): x is Obj {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}
const str = (x: unknown, fallback = ''): string => (typeof x === 'string' ? x : fallback);
const num = (x: unknown, fallback = 0): number => (typeof x === 'number' && Number.isFinite(x) ? x : fallback);
const int0 = (x: unknown): number => Math.max(0, Math.round(num(x)));
const bool = (x: unknown, fallback = false): boolean => (typeof x === 'boolean' ? x : fallback);

/** Trimmed, length-limited title; '' when empty. */
export function cleanTitle(x: unknown, max = TITLE_MAX): string {
  return str(x).replace(/\s+/g, ' ').trim().slice(0, max);
}
export function cleanNotes(x: unknown): string {
  return str(x).slice(0, NOTES_MAX);
}
export function isCategory(x: unknown): x is TaskCategory {
  return typeof x === 'string' && (TASK_CATEGORIES as readonly string[]).includes(x);
}
export function isSize(x: unknown): x is TaskSize {
  return typeof x === 'string' && (SIZES as readonly string[]).includes(x);
}
export function isIsland(x: unknown): x is IslandId {
  return typeof x === 'string' && (ISLAND_IDS as readonly string[]).includes(x);
}
export function cleanDue(x: unknown): string | null {
  return isValidDayKey(x) ? x : null;
}

export function cleanRecurrence(x: unknown): Recurrence | null {
  if (!isObj(x)) return null;
  const kind = x.kind;
  if (typeof kind !== 'string' || !(RECURRENCE_KINDS as readonly string[]).includes(kind)) return null;
  const interval = Math.min(MAX_INTERVAL, Math.max(1, Math.floor(num(x.interval, 1))));
  const rec: Recurrence = { kind: kind as RecurrenceKind, interval };
  if (Array.isArray(x.daysOfWeek)) {
    const days = [...new Set(x.daysOfWeek.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
    if (days.length > 0) rec.daysOfWeek = days;
  }
  if (rec.kind === 'monthly' && typeof x.dayOfMonth === 'number' && Number.isInteger(x.dayOfMonth) && x.dayOfMonth >= 1 && x.dayOfMonth <= 31) {
    rec.dayOfMonth = x.dayOfMonth;
  }
  if (isValidDayKey(x.until)) rec.until = x.until;
  return rec;
}

export function cleanSubtasks(x: unknown): Subtask[] {
  if (!Array.isArray(x)) return [];
  const out: Subtask[] = [];
  const seen = new Set<string>();
  for (const raw of x) {
    if (!isObj(raw)) continue;
    const title = cleanTitle(raw.title, SUBTASK_TITLE_MAX);
    if (!title) continue;
    let id = str(raw.id);
    if (!id || seen.has(id)) id = uid('sub');
    seen.add(id);
    out.push({ id, title, done: bool(raw.done) });
    if (out.length >= MAX_SUBTASKS) break;
  }
  return out;
}

export function parseTask(x: unknown): Task | null {
  if (!isObj(x)) return null;
  const id = str(x.id);
  const title = cleanTitle(x.title);
  if (!id || !title) return null;
  const status = x.status === 'done' ? 'done' : 'open';
  const createdAt = num(x.createdAt, 0);
  const dueDate = cleanDue(x.dueDate);
  const dueTime = dueDate ? cleanDueTime(x.dueTime) : undefined;
  return {
    id,
    title,
    notes: cleanNotes(x.notes),
    dueDate,
    ...(dueTime ? { dueTime } : {}),
    category: isCategory(x.category) ? x.category : DEFAULT_CATEGORY,
    size: isSize(x.size) ? x.size : DEFAULT_SIZE,
    recurrence: cleanRecurrence(x.recurrence),
    subtasks: cleanSubtasks(x.subtasks),
    goalId: typeof x.goalId === 'string' && x.goalId ? x.goalId : null,
    status,
    createdAt,
    completedAt: status === 'done' ? num(x.completedAt, createdAt) : null,
    order: num(x.order, 0),
    pinned: bool(x.pinned),
    ...(isValidDayKey(x.pinnedDay) ? { pinnedDay: x.pinnedDay } : {})
  };
}

export function parseGoal(x: unknown): Goal | null {
  if (!isObj(x)) return null;
  const id = str(x.id);
  const title = cleanTitle(x.title);
  if (!id || !title) return null;
  const status = x.status === 'complete' ? 'complete' : 'active';
  return {
    id,
    title,
    notes: cleanNotes(x.notes),
    landmarkId: str(x.landmarkId),
    islandId: isIsland(x.islandId) ? x.islandId : DEFAULT_ISLAND,
    status,
    createdAt: num(x.createdAt, 0),
    completedAt: status === 'complete' ? num(x.completedAt, 0) : null,
    rewardClaimed: bool(x.rewardClaimed, status === 'complete')
  };
}

function parseBonus(x: unknown): RewardBonus | null {
  if (!isObj(x) || typeof x.kind !== 'string' || !(BONUS_KINDS as readonly string[]).includes(x.kind)) return null;
  return { kind: x.kind as RewardBonusKind, label: str(x.label), coins: int0(x.coins), stars: int0(x.stars), xp: int0(x.xp) };
}

function parseReward(x: unknown): RewardBreakdown {
  const r = isObj(x) ? x : {};
  const base = isObj(r.base) ? r.base : {};
  const dropRaw = isObj(r.drop) ? r.drop : null;
  const drop =
    dropRaw && typeof dropRaw.itemId === 'string' && typeof dropRaw.rarity === 'string' && (RARITY_ORDER as readonly string[]).includes(dropRaw.rarity)
      ? { itemId: dropRaw.itemId, rarity: dropRaw.rarity as Rarity }
      : null;
  return {
    coins: int0(r.coins),
    stars: int0(r.stars),
    xp: int0(r.xp),
    items: Array.isArray(r.items) ? r.items.filter((i): i is string => typeof i === 'string') : [],
    base: { coins: int0(base.coins), stars: int0(base.stars), xp: int0(base.xp) },
    bonuses: Array.isArray(r.bonuses) ? r.bonuses.map(parseBonus).filter((b): b is RewardBonus => b !== null) : [],
    comboMultiplier: Math.max(1, num(r.comboMultiplier, 1)),
    tasksToday: Math.max(1, int0(r.tasksToday)),
    streakDays: int0(r.streakDays),
    drop
  };
}

export function parseCompletion(x: unknown): CompletionRecord | null {
  if (!isObj(x)) return null;
  const id = str(x.id);
  const taskId = str(x.taskId);
  if (!id || !taskId || !isValidDayKey(x.dayKey)) return null;
  return {
    id,
    taskId,
    taskTitle: str(x.taskTitle),
    category: isCategory(x.category) ? x.category : DEFAULT_CATEGORY,
    size: isSize(x.size) ? x.size : DEFAULT_SIZE,
    goalId: typeof x.goalId === 'string' && x.goalId ? x.goalId : null,
    wasOverdue: bool(x.wasOverdue),
    at: num(x.at, 0),
    dayKey: x.dayKey,
    reward: parseReward(x.reward),
    spawnedTaskId: typeof x.spawnedTaskId === 'string' && x.spawnedTaskId ? x.spawnedTaskId : null,
    ...(typeof x.spawnedFingerprint === 'string' ? { spawnedFingerprint: x.spawnedFingerprint } : {}),
  };
}

function parseStreak(x: unknown): StreakState {
  const f = freshStreak();
  if (!isObj(x)) return f;
  return {
    current: int0(x.current),
    best: int0(x.best),
    lastActiveDay: isValidDayKey(x.lastActiveDay) ? x.lastActiveDay : null,
    graceAvailable: Math.min(1, int0(x.graceAvailable ?? f.graceAvailable)),
    usedGraceToday: bool(x.usedGraceToday)
  };
}

function uniqueBy<T extends { id: string }>(items: (T | null)[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const it of items) {
    if (!it || seen.has(it.id)) continue;
    seen.add(it.id);
    out.push(it);
  }
  return out;
}

/**
 * Tolerantly parse persisted quest data: merges onto defaults, drops malformed entries,
 * and rebuilds day/category counts so they always cover every surviving completion.
 * The streak is re-derived by the caller (it depends on today).
 */
export function parseQuestsData(raw: unknown, maxCompletions: number): QuestsData {
  const d = isObj(raw) ? raw : {};
  const tasks = uniqueBy((Array.isArray(d.tasks) ? d.tasks : []).map(parseTask));
  const goals = uniqueBy((Array.isArray(d.goals) ? d.goals : []).map(parseGoal));
  const goalIds = new Set(goals.map((g) => g.id));
  for (const t of tasks) if (t.goalId && !goalIds.has(t.goalId)) t.goalId = null;
  const completions = uniqueBy((Array.isArray(d.completions) ? d.completions : []).map(parseCompletion)).slice(-maxCompletions);

  const dailyCounts: Record<string, number> = {};
  if (isObj(d.dailyCounts)) {
    for (const [k, v] of Object.entries(d.dailyCounts)) {
      const n = int0(v);
      if (isValidDayKey(k) && n > 0) dailyCounts[k] = n;
    }
  }
  const perDay: Record<string, number> = {};
  for (const c of completions) perDay[c.dayKey] = (perDay[c.dayKey] ?? 0) + 1;
  for (const [k, n] of Object.entries(perDay)) dailyCounts[k] = Math.max(dailyCounts[k] ?? 0, n);

  const categoryCounts = emptyCategoryCounts();
  const rawCats = isObj(d.categoryCounts) ? d.categoryCounts : null;
  if (rawCats) for (const c of TASK_CATEGORIES) categoryCounts[c] = int0(rawCats[c]);
  const perCat = emptyCategoryCounts();
  for (const c of completions) perCat[c.category]++;
  for (const c of TASK_CATEGORIES) categoryCounts[c] = Math.max(categoryCounts[c], perCat[c]);

  return { tasks, goals, completions, streak: parseStreak(d.streak), dailyCounts, categoryCounts };
}
