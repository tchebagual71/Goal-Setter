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
  isHabit,
  goalHabits,
  selectStats
} from './selectors';
export { nextDueDate, nextOccurrenceDue, hasNextOccurrence, describeRecurrence } from './recurrence';
export { isValidDueTime, cleanDueTime, dueTimeMinutes, formatDueTime, dueAtMs, dueLabel, describeDue, compareDueTime } from './dueTime';
export { parseDuePhrase, type ParsedDue } from './parseDue';
export {
  normalizeSearch,
  searchTerms,
  taskMatches,
  searchTasks,
  searchCompletions,
  searchGoals,
  sortTasks,
  TASK_SORTS,
  groupCompletionsByDay,
  pageHistory,
  undoableCompletionIds,
  buildHeatMap,
  heatLevel,
  HEATMAP_WEEKS,
  type TaskSort,
  type HistoryDay,
  type HistoryPage,
  type HeatCell,
  type HeatMap
} from './browse';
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
  STAR_TASKS_PER_DAY,
  isUnpaidRepeat,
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
