/** Weeks and month grids (pure). OWNER: seasons. */
import { addDays, dayKeyToMs, weekdayOf } from '../../core/time';
import type { DayKey } from '../../core/types';

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** First day of the week `day` is in. `weekStart` 0 = Sunday. */
export function startOfWeek(day: DayKey, weekStart: number): DayKey {
  return addDays(day, -((weekdayOf(day) - weekStart + 7) % 7));
}

/** Whole weeks covering a month (`month` 1 to 12). */
export function monthGrid(year: number, month: number, weekStart: number): DayKey[][] {
  const first = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
  const next = month === 12 ? `${year + 1}-01-01` : `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-01`;
  const weeks: DayKey[][] = [];
  for (let d = startOfWeek(first, weekStart); d < next; d = addDays(d, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
  return weeks;
}

export function shiftMonth(year: number, month: number, by: number): { year: number; month: number } {
  const i = year * 12 + (month - 1) + by;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
}

export const monthOf = (day: DayKey): { year: number; month: number } => ({ year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) });

export function formatDay(day: DayKey, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }): string {
  return new Date(dayKeyToMs(day)).toLocaleDateString(undefined, opts);
}

/** "Dec 27 – Jan 2" */
export function formatRange(from: DayKey, to: DayKey): string {
  return from === to ? formatDay(from) : `${formatDay(from)} – ${formatDay(to)}`;
}
