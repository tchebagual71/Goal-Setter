/**
 * Forgiving streaks (GDD §5.2), derived purely from the set of active days so that undo is exact.
 *
 * Rules:
 * - A day is active when it has at least one completion. The streak counts active days.
 * - Consecutive active days extend the streak.
 * - Exactly one missed day between two active days is bridged by a grace day if one is banked
 *   (the grace is consumed). Otherwise the streak restarts at 1 ("Fresh start!") with a full grace bank.
 * - Grace refills to 1 after every 7 consecutive active days (at most 1 banked). Everyone starts with 1.
 * - The streak stays alive while today has no completion yet, as long as yesterday was active, or the
 *   day before yesterday was active and a grace is banked (it would bridge today's completion).
 */
import { daysBetween } from '../core/time';
import type { DayKey, StreakState } from '../core/types';

export const MAX_GRACE = 1;
export const GRACE_REFILL_DAYS = 7;

export function freshStreak(): StreakState {
  return { current: 0, best: 0, lastActiveDay: null, graceAvailable: MAX_GRACE, usedGraceToday: false };
}

export function deriveStreak(activeDays: Iterable<DayKey>, today: DayKey): StreakState {
  const days = [...new Set(activeDays)].filter((d) => daysBetween(d, today) >= 0).sort();
  if (days.length === 0) return freshStreak();

  let current = 0;
  let best = 0;
  let grace = MAX_GRACE;
  let consecutive = 0;
  let lastUsedGrace = false;
  let prev: DayKey | null = null;

  for (const day of days) {
    lastUsedGrace = false;
    if (prev === null) {
      current = 1;
      consecutive = 1;
    } else {
      const gap = daysBetween(prev, day);
      if (gap === 1) {
        current += 1;
        consecutive += 1;
      } else if (gap === 2 && grace > 0) {
        grace -= 1;
        current += 1;
        consecutive = 1;
        lastUsedGrace = true;
      } else {
        current = 1;
        consecutive = 1;
        grace = MAX_GRACE;
      }
    }
    if (consecutive % GRACE_REFILL_DAYS === 0) grace = MAX_GRACE;
    if (current > best) best = current;
    prev = day;
  }

  const last = days[days.length - 1];
  const sinceLast = daysBetween(last, today);
  const alive = sinceLast <= 1 || (sinceLast === 2 && grace > 0);
  return {
    current: alive ? current : 0,
    best,
    lastActiveDay: last,
    graceAvailable: grace,
    usedGraceToday: sinceLast === 0 && lastUsedGrace
  };
}

export function streaksEqual(a: StreakState, b: StreakState): boolean {
  return (
    a.current === b.current &&
    a.best === b.best &&
    a.lastActiveDay === b.lastActiveDay &&
    a.graceAvailable === b.graceAvailable &&
    a.usedGraceToday === b.usedGraceToday
  );
}
