/** Quests public API (CONTRACTS §4.1). OWNER: quests. Import quests only through this file. */
import { bus } from '../core/events';
import { refreshStreak } from './store';

export type { QuestsState, QuestsData, QuestsActions, QuestStats, TaskPatch, GoalPatch } from './types';
export {
  useQuests,
  refreshStreak,
  setQuestsRng,
  setDropTableSource,
  serializeQuests,
  hydrateQuests,
  resetQuests,
  createInitialQuestsData,
  MAX_COMPLETIONS
} from './store';
export {
  selectOpenTasks,
  selectTodayTasks,
  selectAnytimeTasks,
  selectReadyGoals,
  isGoalReady,
  isPinnedToday,
  isForToday,
  selectUpcomingTasks,
  selectDoneTasks,
  selectOverdue,
  selectGoalTasks,
  selectNextUp,
  isOverdue,
  isDueToday,
  tasksCompletedOn,
  goalProgress,
  selectStats
} from './selectors';
export { nextDueDate, nextOccurrenceDue, describeRecurrence } from './recurrence';
export { deriveStreak } from './streak';
export { snoozePatch, SNOOZE_ACTIONS, type SnoozeAction } from './schedule';
export {
  computeReward,
  comboMultiplier,
  dropChanceFor,
  DROP_CHANCE,
  BASE_REWARD,
  RARITY_WEIGHTS,
  GOAL_COMPLETE_REWARD,
  type RewardContext
} from './rewards';
export { TITLE_MAX, NOTES_MAX, DEFAULT_CATEGORY, DEFAULT_SIZE } from './sanitize';

let initialized = false;
let offDayChanged: (() => void) | null = null;

/** Attach quest bus listeners. Idempotent. */
export function initQuests(): void {
  if (initialized) return;
  initialized = true;
  offDayChanged = bus.on('day:changed', ({ dayKey }) => refreshStreak(dayKey));
}

/** Test helper: detach listeners so initQuests can run again. */
export function __resetQuestsInitForTests(): void {
  offDayChanged?.();
  offDayChanged = null;
  initialized = false;
}
