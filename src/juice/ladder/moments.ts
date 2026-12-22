/**
 * Daily and long-term rhythm: the small extra moments a completion can carry. All of them are read from
 * the completion record and the state of today's list, never stored, so undoing the task takes the moment
 * back exactly and nothing here can ever turn into a missed target. There is no moment for a streak that
 * restarted, a day without tasks, or a list that was not cleared: only arrivals are marked, never absences.
 */
import type { CompletionRecord } from '../../core/types';

export type MomentKind = 'firstToday' | 'streak' | 'combo' | 'dayClear';

export interface Moment {
  kind: MomentKind;
  /** Streak length, combo count, or tasks done today. */
  value: number;
  label: string;
}

/** Streak lengths that get a flourish. Past a year: every hundred days and every full year. */
export const STREAK_MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 250, 300, 365] as const;

export function isStreakMilestone(days: number): boolean {
  if (!Number.isInteger(days) || days < 3) return false;
  if ((STREAK_MILESTONES as readonly number[]).includes(days)) return true;
  return days > 365 && (days % 100 === 0 || days % 365 === 0);
}

export interface DayContext {
  /** Today-list tasks still open after this completion. */
  openToday: number;
  /** The completed task was on the Today list (due, overdue or pinned for today). */
  wasOnToday: boolean;
}

function paid(record: Pick<CompletionRecord, 'reward'>): boolean {
  const r = record.reward;
  return r.coins > 0 || r.stars > 0 || r.xp > 0;
}

/** The moments of one completion, in the order they are shown. */
export function taskMoments(record: Pick<CompletionRecord, 'reward'>, day: DayContext | null): Moment[] {
  const out: Moment[] = [];
  if (!paid(record)) return out;
  const { tasksToday, streakDays } = record.reward;
  if (tasksToday === 1) {
    out.push({ kind: 'firstToday', value: 1, label: 'First one today!' });
    // A streak grows on the first task of a day, so that is when its milestone lands.
    if (isStreakMilestone(streakDays)) out.push({ kind: 'streak', value: streakDays, label: `${streakDays} days in a row!` });
  } else if (tasksToday >= 2) {
    out.push({ kind: 'combo', value: tasksToday, label: `Combo ×${tasksToday}` });
  }
  if (day && day.wasOnToday && day.openToday === 0) out.push({ kind: 'dayClear', value: tasksToday, label: 'That was the last one for today!' });
  return out;
}

export function hasMoment(moments: readonly Moment[], kind: MomentKind): boolean {
  return moments.some((m) => m.kind === kind);
}
