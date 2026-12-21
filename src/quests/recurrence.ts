/** Recurrence math for repeating tasks. Pure; all dates are local day keys. */
import { addDays, daysBetween, weekdayOf } from '../core/time';
import type { DayKey, Recurrence, Task } from '../core/types';

function cleanInterval(n: number): number {
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

function daysInMonth(year: number, month0: number): number {
  return new Date(year, month0 + 1, 0, 12).getDate();
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Same day-of-month N months later, clamped to the last day of a shorter month. */
export function addMonthsClamped(key: DayKey, months: number): DayKey {
  const [y, m, d] = key.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm0 = total - ny * 12;
  const nd = Math.min(d, daysInMonth(ny, nm0));
  return `${ny}-${pad(nm0 + 1)}-${pad(nd)}`;
}

/** Normalized weekday list for a weekly rule (sorted, unique, 0..6); falls back to the anchor's weekday. */
export function weeklyDays(rec: Recurrence, anchor: DayKey): number[] {
  const days = [...new Set((rec.daysOfWeek ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
  return days.length > 0 ? days : [weekdayOf(anchor)];
}

/**
 * The next occurrence strictly after `fromDay`.
 * - daily: every `interval` days
 * - weekdays: the next Monday–Friday
 * - weekly: the next listed weekday later in the same week (weeks start Sunday); when the week wraps,
 *   the first listed weekday `interval` weeks later
 * - monthly: same day-of-month every `interval` months, clamped to month end
 */
export function nextDueDate(rec: Recurrence, fromDay: DayKey): DayKey {
  const interval = cleanInterval(rec.interval);
  switch (rec.kind) {
    case 'daily':
      return addDays(fromDay, interval);
    case 'weekdays': {
      let d = addDays(fromDay, 1);
      while (weekdayOf(d) === 0 || weekdayOf(d) === 6) d = addDays(d, 1);
      return d;
    }
    case 'weekly': {
      const days = weeklyDays(rec, fromDay);
      const wd = weekdayOf(fromDay);
      const laterThisWeek = days.find((d) => d > wd);
      if (laterThisWeek !== undefined) return addDays(fromDay, laterThisWeek - wd);
      const weekStart = addDays(fromDay, -wd);
      return addDays(weekStart, 7 * interval + days[0]);
    }
    case 'monthly': {
      const next = addMonthsClamped(fromDay, interval);
      const dom = rec.dayOfMonth;
      if (!dom || !Number.isInteger(dom) || dom < 1 || dom > 31) return next;
      const [y, m] = next.split('-').map(Number);
      return `${y}-${pad(m)}-${pad(Math.min(dom, daysInMonth(y, m - 1)))}`;
    }
    default:
      return addDays(fromDay, 1);
  }
}

/**
 * Due date for the occurrence that follows `task` when it is completed on `today`:
 * computed from the task's due date, or from today if it had none or was overdue; always after today.
 */
export function nextOccurrenceDue(task: Pick<Task, 'recurrence' | 'dueDate'>, today: DayKey): DayKey | null {
  if (!task.recurrence) return null;
  const from = occurrenceBase(task, today);
  const rec = anchoredRecurrence(task.recurrence, from);
  let next = nextDueDate(rec, from);
  // Safety net: guarantees strictly-after-today even for odd inputs.
  let guard = 0;
  while (daysBetween(today, next) <= 0 && guard++ < 400) next = nextDueDate(rec, next);
  // An end date closes the series: nothing is due after it.
  if (rec.until && daysBetween(rec.until, next) > 0) return null;
  return next;
}

/** The day the next occurrence is counted from: the due date, or today if it had none or was overdue. */
function occurrenceBase(task: Pick<Task, 'dueDate'>, today: DayKey): DayKey {
  return task.dueDate && daysBetween(today, task.dueDate) >= 0 ? task.dueDate : today;
}

/** The recurrence the next occurrence carries (monthly rules get pinned to their day of month). */
export function spawnRecurrence(task: Pick<Task, 'recurrence' | 'dueDate'>, today: DayKey): Recurrence | null {
  return task.recurrence ? anchoredRecurrence(task.recurrence, occurrenceBase(task, today)) : null;
}

/** A monthly rule pinned to its day of month (taken from `anchor` when not set), so the 31st doesn't drift to the 28th. */
export function anchoredRecurrence(rec: Recurrence, anchor: DayKey): Recurrence {
  if (rec.kind !== 'monthly' || rec.dayOfMonth) return rec;
  return { ...rec, dayOfMonth: Number(anchor.split('-')[2]) };
}

/** True if completing or skipping the task on `today` leads to another occurrence (false once the end date is reached). */
export function hasNextOccurrence(task: Pick<Task, 'recurrence' | 'dueDate'>, today: DayKey): boolean {
  return nextOccurrenceDue(task, today) !== null;
}

/** Short human description, e.g. "Every 2 weeks on Mon, Thu" or "Every day until Jan 5". */
export function describeRecurrence(rec: Recurrence): string {
  const base = describeRule(rec);
  if (!rec.until) return base;
  const [y, m, d] = rec.until.split('-').map(Number);
  return `${base} until ${new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

function describeRule(rec: Recurrence): string {
  const n = cleanInterval(rec.interval);
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  switch (rec.kind) {
    case 'daily':
      return n === 1 ? 'Every day' : `Every ${n} days`;
    case 'weekdays':
      return 'Every weekday';
    case 'weekly': {
      const days = (rec.daysOfWeek ?? []).filter((d) => d >= 0 && d <= 6);
      const on = days.length > 0 ? ` on ${[...new Set(days)].sort((a, b) => a - b).map((d) => names[d]).join(', ')}` : '';
      return (n === 1 ? 'Every week' : `Every ${n} weeks`) + on;
    }
    case 'monthly':
      return n === 1 ? 'Every month' : `Every ${n} months`;
    default:
      return 'Repeats';
  }
}
