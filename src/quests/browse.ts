/** Finding things in the quest log: search, sort choices, the day-by-day history and the stats heat-map. Pure. */
import { addDays, weekdayOf } from '../core/time';
import type { CompletionRecord, DayKey, Goal, Task } from '../core/types';
import { compareDueTime } from './dueTime';

/* ---------------- search ---------------- */

/** Lowercased, accents removed, whitespace collapsed: "Café  Run" → "cafe run". */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** The words of a query (every one of them has to be found). Empty for a blank query. */
export function searchTerms(query: string): string[] {
  const q = normalizeSearch(query);
  return q ? q.split(' ') : [];
}

function hasAll(haystack: string, terms: string[]): boolean {
  return terms.every((t) => haystack.includes(t));
}

/** Everything about a task that search looks at: title, notes and subtask titles. */
export function taskSearchText(task: Pick<Task, 'title' | 'notes' | 'subtasks'>): string {
  return normalizeSearch([task.title, task.notes, ...task.subtasks.map((s) => s.title)].join(' \n '));
}

/** True if every word of `query` appears in the task's title, notes or subtasks. A blank query matches everything. */
export function taskMatches(task: Pick<Task, 'title' | 'notes' | 'subtasks'>, query: string | string[]): boolean {
  const terms = typeof query === 'string' ? searchTerms(query) : query;
  return terms.length === 0 || hasAll(taskSearchText(task), terms);
}

export function searchTasks<T extends Pick<Task, 'title' | 'notes' | 'subtasks'>>(tasks: T[], query: string): T[] {
  const terms = searchTerms(query);
  return terms.length === 0 ? tasks : tasks.filter((t) => hasAll(taskSearchText(t), terms));
}

/**
 * History search: matches the title the completion was recorded with, plus the notes and subtasks of the task
 * if it still exists (`taskById`).
 */
export function searchCompletions(completions: CompletionRecord[], query: string, taskById?: Map<string, Task>): CompletionRecord[] {
  const terms = searchTerms(query);
  if (terms.length === 0) return completions;
  return completions.filter((c) => {
    const task = taskById?.get(c.taskId);
    const text = task ? `${normalizeSearch(c.taskTitle)} ${taskSearchText(task)}` : normalizeSearch(c.taskTitle);
    return hasAll(text, terms);
  });
}

/** Goals whose own title / notes match, or that have a step that matches. */
export function searchGoals(goals: Goal[], tasks: Task[], query: string): Goal[] {
  const terms = searchTerms(query);
  if (terms.length === 0) return goals;
  const byStep = new Set<string>();
  for (const t of tasks) if (t.goalId && hasAll(taskSearchText(t), terms)) byStep.add(t.goalId);
  return goals.filter((g) => byStep.has(g.id) || hasAll(normalizeSearch(`${g.title} ${g.notes}`), terms));
}

/* ---------------- sort ---------------- */

export const TASK_SORTS = ['smart', 'due', 'size', 'newest'] as const;
/**
 * How open tasks are listed:
 * - `smart`: the tab's own order (Today: ready-when-you-are, pinned, by time; Upcoming: by date; else manual order)
 * - `due`: soonest date first (time of day inside a day), undated last
 * - `size`: small first (quick wins), then medium, then large
 * - `newest`: most recently added first
 */
export type TaskSort = (typeof TASK_SORTS)[number];

const SIZE_RANK = { S: 0, M: 1, L: 2 } as const;
const manual = (a: Task, b: Task) => a.order - b.order || a.createdAt - b.createdAt;

function byDue(a: Task, b: Task): number {
  if (a.dueDate === b.dueDate) return a.dueDate === null ? 0 : compareDueTime(a, b);
  if (a.dueDate === null) return 1;
  if (b.dueDate === null) return -1;
  return a.dueDate < b.dueDate ? -1 : 1;
}

/** A sorted copy. `smart` keeps the order the list came in (the selector's own). Ties fall back to the incoming order. */
export function sortTasks(tasks: Task[], sort: TaskSort): Task[] {
  if (sort === 'smart') return tasks;
  const index = new Map(tasks.map((t, i) => [t.id, i]));
  const keep = (a: Task, b: Task) => (index.get(a.id) ?? 0) - (index.get(b.id) ?? 0);
  const cmp =
    sort === 'due'
      ? (a: Task, b: Task) => byDue(a, b) || manual(a, b)
      : sort === 'size'
        ? (a: Task, b: Task) => SIZE_RANK[a.size] - SIZE_RANK[b.size] || keep(a, b)
        : (a: Task, b: Task) => b.createdAt - a.createdAt || keep(a, b);
  return [...tasks].sort(cmp);
}

/* ---------------- history ---------------- */

export interface HistoryDay {
  day: DayKey;
  /** Newest first. */
  records: CompletionRecord[];
}

/** Completions grouped by local day, newest day first and newest completion first inside a day. */
export function groupCompletionsByDay(completions: CompletionRecord[]): HistoryDay[] {
  const sorted = [...completions].sort((a, b) => (a.dayKey === b.dayKey ? b.at - a.at : a.dayKey < b.dayKey ? 1 : -1));
  const out: HistoryDay[] = [];
  for (const c of sorted) {
    const last = out[out.length - 1];
    if (last && last.day === c.dayKey) last.records.push(c);
    else out.push({ day: c.dayKey, records: [c] });
  }
  return out;
}

export interface HistoryPage {
  /** The days to render; the last one may be cut short (`shown` < its real size is reflected in `records`). */
  days: (HistoryDay & { total: number })[];
  /** Rows in `days`. */
  shown: number;
  /** All rows in the history. */
  total: number;
}

/**
 * The first `limit` rows of a grouped history, keeping whole day groups where possible: a day is only cut when it
 * alone is longer than what is left of the page. Each day keeps its real `total` for the header.
 */
export function pageHistory(days: HistoryDay[], limit: number): HistoryPage {
  let total = 0;
  for (const d of days) total += d.records.length;
  const out: HistoryPage['days'] = [];
  let shown = 0;
  for (const d of days) {
    const room = limit - shown;
    if (room <= 0) break;
    const records = d.records.length <= room ? d.records : d.records.slice(0, room);
    out.push({ day: d.day, records, total: d.records.length });
    shown += records.length;
  }
  return { days: out, shown, total };
}

/** Ids of completions that can still be undone: the latest completion of a task that is still done. */
export function undoableCompletionIds(completions: CompletionRecord[], tasks: Task[]): Set<string> {
  const done = new Set<string>();
  for (const t of tasks) if (t.status === 'done') done.add(t.id);
  const seen = new Set<string>();
  const out = new Set<string>();
  for (let i = completions.length - 1; i >= 0; i--) {
    const c = completions[i];
    if (seen.has(c.taskId)) continue;
    seen.add(c.taskId);
    if (done.has(c.taskId)) out.add(c.id);
  }
  return out;
}

/* ---------------- heat-map ---------------- */

export interface HeatCell {
  day: DayKey;
  count: number;
  /** 0 = nothing, 1..4 = how busy the day was relative to the busiest day shown. */
  level: 0 | 1 | 2 | 3 | 4;
  /** After today: drawn empty, not counted. */
  future: boolean;
  today: boolean;
}

export interface HeatMap {
  /** Oldest week first; every week is Sunday..Saturday (7 cells). */
  weeks: HeatCell[][];
  /** Completions in the days shown. */
  total: number;
  /** Days shown with at least one completion. */
  activeDays: number;
  /** The busiest day's count (0 when empty). */
  max: number;
}

export const HEATMAP_WEEKS = 12;

/** Intensity bucket for a day: 1..4 spread evenly up to the busiest day; a day with anything is never 0. */
export function heatLevel(count: number, max: number): HeatCell['level'] {
  if (count <= 0 || max <= 0) return 0;
  if (max <= 4) return Math.min(4, count) as HeatCell['level'];
  return Math.max(1, Math.min(4, Math.ceil((count / max) * 4))) as HeatCell['level'];
}

/** A calendar of completions for the last `weeks` weeks, ending with the week that contains `today`. */
export function buildHeatMap(dailyCounts: Record<DayKey, number>, today: DayKey, weeks: number = HEATMAP_WEEKS): HeatMap {
  const start = addDays(today, -weekdayOf(today) - 7 * (weeks - 1));
  const raw: { day: DayKey; count: number; future: boolean }[] = [];
  let max = 0;
  let total = 0;
  let activeDays = 0;
  for (let i = 0; i < weeks * 7; i++) {
    const day = addDays(start, i);
    const future = day > today;
    const count = future ? 0 : Math.max(0, Math.floor(dailyCounts[day] ?? 0));
    if (count > max) max = count;
    if (count > 0) activeDays++;
    total += count;
    raw.push({ day, count, future });
  }
  const out: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    out.push(raw.slice(w * 7, w * 7 + 7).map((c) => ({ ...c, level: heatLevel(c.count, max), today: c.day === today })));
  }
  return { weeks: out, total, activeDays, max };
}
