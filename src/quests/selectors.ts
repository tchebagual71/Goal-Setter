/** Pure selectors over quests state. They allocate new arrays: memoize in components (useMemo / useShallow). */
import { addDays, daysBetween, todayKey } from '../core/time';
import { TASK_CATEGORIES, type DayKey, type Goal, type Task, type TaskCategory } from '../core/types';
import { compareDueTime } from './dueTime';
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

/** True while the task is pinned for `today`: a day pin for exactly that day, or the sticky "Next up" pin. */
export function isPinnedToday(task: Task, today: DayKey = todayKey()): boolean {
  return task.pinned || task.pinnedDay === today;
}

/** True if an open task belongs in Today: overdue, due today, or pinned for today. Day pins from other days are ignored. */
export function isForToday(task: Task, today: DayKey = todayKey()): boolean {
  if (task.status !== 'open') return false;
  return isPinnedToday(task, today) || (task.dueDate !== null && daysBetween(today, task.dueDate) <= 0);
}

/**
 * Overdue + due today + pinned for today. Overdue first, then pinned, then the rest; inside a group, tasks that
 * share a due day and have a time of day come first in clock order, then manual order.
 * A time that has already passed today changes nothing: the task is simply still "today".
 */
export function selectTodayTasks(s: TasksOnly, today: DayKey = todayKey()): Task[] {
  const rank = (t: Task) => (isOverdue(t, today) ? 0 : isPinnedToday(t, today) ? 1 : 2);
  const time = (a: Task, b: Task) => (a.dueDate === b.dueDate && a.dueDate !== null ? compareDueTime(a, b) : 0);
  return s.tasks.filter((t) => isForToday(t, today)).sort((a, b) => rank(a) - rank(b) || time(a, b) || byOrder(a, b));
}

/** Open tasks with no due date that are not pinned for today, in manual order. */
export function selectAnytimeTasks(s: TasksOnly, today: DayKey = todayKey()): Task[] {
  return s.tasks.filter((t) => t.status === 'open' && t.dueDate === null && !isPinnedToday(t, today)).sort(byOrder);
}

/** Open tasks due after today, soonest first; within a day, timed tasks in clock order, then manual order. */
export function selectUpcomingTasks(s: TasksOnly, today: DayKey = todayKey()): Task[] {
  return s.tasks
    .filter((t): t is Task & { dueDate: DayKey } => t.status === 'open' && t.dueDate !== null && daysBetween(today, t.dueDate) > 0)
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : compareDueTime(a, b) || byOrder(a, b)));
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

/** An endlessly repeating task. In a goal it is an "ongoing habit", not a step to finish. A series with an end date is not. */
export function isHabit(task: Pick<Task, 'recurrence'>): boolean {
  return task.recurrence !== null && !task.recurrence.until;
}

/** The ongoing habits of a goal: open occurrences in manual order, and how often habits of this goal were done so far. */
export function goalHabits(s: TasksOnly, goalId: string): { open: Task[]; timesDone: number } {
  const habits = s.tasks.filter((t) => t.goalId === goalId && isHabit(t));
  const open = habits.filter((t) => t.status === 'open').sort(byOrder);
  return { open, timesDone: habits.length - open.length };
}

/** One-off steps done / in total. Ongoing habits are counted separately (`goalHabits`). */
export function goalProgress(s: TasksOnly, goalId: string): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const t of s.tasks) {
    if (t.goalId !== goalId || isHabit(t)) continue;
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

/**
 * The task shown in the HUD "next up" chip: the sticky-pinned task, else the first Today task,
 * else the first Anytime task (so a one-tap completion is always on offer while anything is open).
 */
export function selectNextUp(s: TasksOnly, today: DayKey = todayKey()): Task | null {
  const pinned = selectOpenTasks(s).find((t) => t.pinned);
  return pinned ?? selectTodayTasks(s, today)[0] ?? selectAnytimeTasks(s, today)[0] ?? null;
}

/**
 * A goal is "ready" when it is still active, has at least one one-off step and every one-off step is done.
 * Ongoing habits never hold it back (and never make it ready by themselves: there is nothing to finish).
 * It stays ready until the player confirms with `completeGoal` (or adds / reopens a step).
 */
export function isGoalReady(s: Pick<QuestsData, 'tasks' | 'goals'>, goalId: string): boolean {
  const goal = s.goals.find((g) => g.id === goalId);
  if (!goal || goal.status !== 'active') return false;
  const { done, total } = goalProgress(s, goalId);
  return total > 0 && done === total;
}

export function selectReadyGoals(s: Pick<QuestsData, 'tasks' | 'goals'>): Goal[] {
  return s.goals.filter((g) => isGoalReady(s, g.id));
}
