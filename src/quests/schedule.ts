/** Quick scheduling moves for a task (snooze / pin / clear) as plain `updateTask` patches. Pure. */
import { addDays, todayKey } from '../core/time';
import type { DayKey } from '../core/types';
import type { TaskPatch } from './types';

export const SNOOZE_ACTIONS = ['pinToday', 'unpinToday', 'tomorrow', 'nextWeek', 'clearDate'] as const;
export type SnoozeAction = (typeof SNOOZE_ACTIONS)[number];

/**
 * The patch for a quick scheduling move:
 * - `pinToday`: joins Today for `today` only (the due date is kept).
 * - `unpinToday`: drops the today pin and the sticky "Next up" pin.
 * - `tomorrow` / `nextWeek`: due tomorrow / in 7 days, and no longer pinned.
 * - `clearDate`: no due date and no today pin (back to Anytime).
 */
export function snoozePatch(action: SnoozeAction, today: DayKey = todayKey()): TaskPatch {
  switch (action) {
    case 'pinToday':
      return { pinnedDay: today };
    case 'unpinToday':
      return { pinnedDay: null, pinned: false };
    case 'tomorrow':
      return { dueDate: addDays(today, 1), pinnedDay: null, pinned: false };
    case 'nextWeek':
      return { dueDate: addDays(today, 7), pinnedDay: null, pinned: false };
    case 'clearDate':
      return { dueDate: null, pinnedDay: null };
  }
}
