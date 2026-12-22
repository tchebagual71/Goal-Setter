/** Quests module state types (public via index.ts). */
import type { CompletionRecord, DayKey, Goal, GoalDraft, StreakState, Task, TaskCategory, TaskDraft } from '../core/types';

/** Fields of a task that `updateTask` accepts. Status/completion only change through complete/uncomplete. */
export type TaskPatch = Partial<Omit<Task, 'id' | 'createdAt' | 'dueTime'>> & {
  /** "HH:MM" sets the time of day; null (or anything invalid) clears it. Dropped when the task has no due date. */
  dueTime?: string | null;
};
export type GoalPatch = Partial<Omit<Goal, 'id' | 'createdAt'>>;

/** The persisted data part of the quests store. */
export interface QuestsData {
  /** Open AND done tasks (done kept for history; recurring tasks spawn new open instances). */
  tasks: Task[];
  goals: Goal[];
  /** Newest last. Capped at MAX_COMPLETIONS (oldest trimmed); counts survive in dailyCounts/categoryCounts. */
  completions: CompletionRecord[];
  streak: StreakState;
  /** Completions per local day, never trimmed. Drives streaks, combos and stats. */
  dailyCounts: Record<DayKey, number>;
  /** Lifetime completions per category, never trimmed. */
  categoryCounts: Record<TaskCategory, number>;
}

export interface QuestsActions {
  /** Creates a task (throws if the trimmed title is empty). Emits `task:added`. */
  addTask: (draft: TaskDraft) => Task;
  /** Validated patch: title trimmed (empty ignored, max 140), notes max 2000; status/completedAt ignored. */
  updateTask: (id: string, patch: TaskPatch) => void;
  deleteTask: (id: string) => void;
  completeTask: (id: string) => CompletionRecord | null;
  uncompleteTask: (id: string) => boolean;
  /**
   * "Skip this time" for a recurring task: the same task moves to its next occurrence (subtasks unchecked, today pin
   * dropped). No completion is recorded, so there is no reward and the streak is untouched. Emits `task:updated`.
   * Returns the task as it was (pass it to `restoreTask` to put it back), or null when the task is not an open
   * recurring task or the series has no later occurrence (its end date has been reached).
   */
  skipOccurrence: (id: string) => Task | null;
  /** Puts an open task back exactly as `snapshot` had it (undo for `skipOccurrence`). Emits `task:updated`. */
  restoreTask: (snapshot: Task) => boolean;
  undoLastCompletion: () => boolean;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  /** Moves an open task to `toIndex` within the open tasks sorted by order. */
  reorderTask: (id: string, toIndex: number) => void;
  addGoal: (draft: GoalDraft) => Goal;
  updateGoal: (id: string, patch: GoalPatch) => void;
  /**
   * The player's explicit "that's everything, build it": completes a ready goal (active, ≥ 1 one-off step, all done).
   * `habits` says what happens to the goal's ongoing habits: 'keep' (default) leaves them repeating, 'end' removes
   * their open occurrences (`task:deleted` each, before `goal:completed`); everything already done stays.
   * Emits `goal:completed` (reward once per goal). Returns false if the goal is not ready.
   */
  completeGoal: (id: string, opts?: { habits?: 'keep' | 'end' }) => boolean;
  /** Puts deleted tasks back exactly as they were (undo for ended habits). Skips ids that exist. Emits `task:added`. */
  putBackTasks: (snapshots: readonly Task[]) => void;
  deleteGoal: (id: string, deleteTasks: boolean) => void;
}

export type QuestsState = QuestsData & QuestsActions;

export interface QuestStats {
  today: number;
  week: number;
  allTime: number;
  byCategory: Record<TaskCategory, number>;
  goalsCompleted: number;
  bestStreak: number;
  currentStreak: number;
}
