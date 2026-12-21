/** Pure selectors over quests state. They allocate new arrays: memoize in components (useMemo / useShallow). */
import { addDays, daysBetween, todayKey } from '../core/time';
import { TASK_CATEGORIES, type DayKey, type Task, type TaskCategory } from '../core/types';
import type { QuestsData, QuestStats } from './types';

type TasksOnly = Pick<QuestsData, 'tasks'>;

const byOrder = (a: Task, b: Task) => a.order - b.order || a.createdAt - b.createdAt;

export function isOverdue(task: Task, today: DayKey = todayKey()): boolean {
  return task.status === 'open' && task.dueDate !== null && daysBetween(today, task.dueDate) < 0;
}

export function isDueToday(task: Task, today: DayKey = todayKey()): boolean {
  return task.dueDate !== null && task.dueDate === today;
}

export function selectOpenTasks(s: TasksOnly): Task[] {
  return s.tasks.filter((t) => t.status === 'open').sort(byOrder);
}

/** Overdue + due today + pinned + undated open tasks. Overdue first, then pinned, then manual order. */
export function selectTodayTasks(s: TasksOnly, today: DayKey = todayKey()): Task[] {
  const rank = (t: Task) => (isOverdue(t, today) ? 0 : t.pinned ? 1 : 2);
  return s.tasks
    .filter((t) => t.status === 'open' && (t.dueDate === null || t.pinned || daysBetween(today, t.dueDate) <= 0))
    .sort((a, b) => rank(a) - rank(b) || byOrder(a, b));
}

/** Open tasks due after today, soonest first. */
export function selectUpcomingTasks(s: TasksOnly, today: DayKey = todayKey()): Task[] {
  return s.tasks
    .filter((t): t is Task & { dueDate: DayKey } => t.status === 'open' && t.dueDate !== null && daysBetween(today, t.dueDate) > 0)
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : byOrder(a, b)));
}

/** Done tasks, most recently completed first. */
export function selectDoneTasks(s: TasksOnly): Task[] {
  return s.tasks.filter((t) => t.status === 'done').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
}

export function selectOverdue(s: TasksOnly, today: DayKey = todayKey()): Task[] {
  return s.tasks.filter((t) => isOverdue(t, today)).sort(byOrder);
}

export function selectGoalTasks(s: TasksOnly, goalId: string): Task[] {
  return s.tasks.filter((t) => t.goalId === goalId).sort(byOrder);
}

export function tasksCompletedOn(s: Pick<QuestsData, 'dailyCounts'>, day: DayKey): number {
  return s.dailyCounts[day] ?? 0;
}

export function goalProgress(s: TasksOnly, goalId: string): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const t of s.tasks) {
    if (t.goalId !== goalId) continue;
    total++;
    if (t.status === 'done') done++;
  }
  return { done, total };
}

export function emptyCategoryCounts(): Record<TaskCategory, number> {
  const out = {} as Record<TaskCategory, number>;
  for (const c of TASK_CATEGORIES) out[c] = 0;
  return out;
}

export function selectStats(s: Pick<QuestsData, 'dailyCounts' | 'categoryCounts' | 'goals' | 'streak'>, today: DayKey = todayKey()): QuestStats {
  let week = 0;
  for (let i = 0; i < 7; i++) week += s.dailyCounts[addDays(today, -i)] ?? 0;
  let allTime = 0;
  for (const n of Object.values(s.dailyCounts)) allTime += n;
  return {
    today: s.dailyCounts[today] ?? 0,
    week,
    allTime,
    byCategory: { ...emptyCategoryCounts(), ...s.categoryCounts },
    goalsCompleted: s.goals.filter((g) => g.status === 'complete' || g.rewardClaimed).length,
    bestStreak: s.streak.best,
    currentStreak: s.streak.current
  };
}

/** The pinned task (or first today task) shown in the HUD "next up" chip. */
export function selectNextUp(s: TasksOnly, today: DayKey = todayKey()): Task | null {
  const pinned = selectOpenTasks(s).find((t) => t.pinned);
  return pinned ?? selectTodayTasks(s, today)[0] ?? null;
}
