/** Optional time of day on a task's due date: "HH:MM", 24h, local. Pure helpers. */
import { daysBetween, relativeDayLabel } from '../core/time';
import type { DayKey, Task } from '../core/types';

const DUE_TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidDueTime(x: unknown): x is string {
  return typeof x === 'string' && DUE_TIME_RE.test(x);
}

/** A valid "HH:MM" or undefined. Accepts "H:MM" and "HH:MM:SS" (some time inputs) and normalizes them. */
export function cleanDueTime(x: unknown): string | undefined {
  if (typeof x !== 'string') return undefined;
  const m = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(x.trim());
  if (!m) return undefined;
  const out = `${m[1].padStart(2, '0')}:${m[2]}`;
  return DUE_TIME_RE.test(out) ? out : undefined;
}

/** "HH:MM" from hours and minutes. */
export function toDueTime(hours: number, minutes: number): string {
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Minutes after midnight, or null for a missing / malformed time. */
export function dueTimeMinutes(time: string | null | undefined): number | null {
  if (!isValidDueTime(time)) return null;
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

/** "15:00" → "3:00 pm" (the same shape as the HUD clock). '' for a missing / malformed time. */
export function formatDueTime(time: string | null | undefined): string {
  const mins = dueTimeMinutes(time);
  if (mins === null) return '';
  const h = Math.floor(mins / 60);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(mins % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** Local epoch ms of a task's due moment (the due time, or the start of the due day); null without a date. */
export function dueAtMs(task: Pick<Task, 'dueDate' | 'dueTime'>): number | null {
  if (!task.dueDate) return null;
  const [y, m, d] = task.dueDate.split('-').map(Number);
  const mins = dueTimeMinutes(task.dueTime) ?? 0;
  return new Date(y, m - 1, d, Math.floor(mins / 60), mins % 60).getTime();
}

/** Short label for a due date with its optional time: "Tomorrow · 3:00 pm", "In 3 days", "Jan 5 · 9:30 am". */
export function dueLabel(dueDate: DayKey, dueTime: string | null | undefined, today: DayKey): string {
  const t = formatDueTime(dueTime);
  const day = relativeDayLabel(dueDate, today);
  return t ? `${day} · ${t}` : day;
}

/**
 * Label for a date the player typed: the day is always spelled out so a parsed phrase is never a surprise.
 * "Today · 3:00 pm", "Tomorrow", "Fri, Dec 25 · 9:00 am", "Tue, Jan 5, 2028".
 */
export function describeDue(dueDate: DayKey, dueTime: string | null | undefined, today: DayKey): string {
  const diff = daysBetween(today, dueDate);
  const [y, m, d] = dueDate.split('-').map(Number);
  let day: string;
  if (diff === 0) day = 'Today';
  else if (diff === 1) day = 'Tomorrow';
  else {
    const sameYear = diff > 0 && diff < 330;
    day = new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
  }
  const t = formatDueTime(dueTime);
  return t ? `${day} · ${t}` : day;
}

/** Order by time of day: timed tasks first (earliest first), untimed after. 0 when equal. */
export function compareDueTime(a: Pick<Task, 'dueTime'>, b: Pick<Task, 'dueTime'>): number {
  const am = dueTimeMinutes(a.dueTime);
  const bm = dueTimeMinutes(b.dueTime);
  if (am === bm) return 0;
  if (am === null) return 1;
  if (bm === null) return -1;
  return am - bm;
}
