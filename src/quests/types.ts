/** Quests module state types (public via index.ts). */
import type { CompletionRecord, DayKey, Goal, GoalDraft, StreakState, Task, TaskCategory, TaskDraft } from '../core/types';

/** Fields of a task that `updateTask` accepts. Status/completion only change through complete/uncomplete. */
export type TaskPatch = Partial<Omit<Task, 'id' | 'createdAt'>>;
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
  undoLastCompletion: () => boolean;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  /** Moves an open task to `toIndex` within the open tasks sorted by order. */
  reorderTask: (id: string, toIndex: number) => void;
  addGoal: (draft: GoalDraft) => Goal;
  updateGoal: (id: string, patch: GoalPatch) => void;
  /**
   * The player's explicit "that's everything, build it": completes a ready goal (active, ≥ 1 step, all done).
   * Emits `goal:completed` (reward once per goal). Returns false if the goal is not ready.
   */
  completeGoal: (id: string) => boolean;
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
