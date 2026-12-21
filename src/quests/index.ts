/** Quests public API. OWNER: quests agent. (Phase-0 stub; replaced in Phase 1.) */
import { create } from 'zustand';
import type { CompletionRecord, DayKey, Goal, GoalDraft, Recurrence, StreakState, Task, TaskCategory, TaskDraft } from '../core/types';

export interface QuestsState {
  tasks: Task[];
  goals: Goal[];
  completions: CompletionRecord[];
  streak: StreakState;
  addTask: (draft: TaskDraft) => Task;
  updateTask: (id: string, patch: Partial<Omit<Task, 'id' | 'createdAt'>>) => void;
  deleteTask: (id: string) => void;
  completeTask: (id: string) => CompletionRecord | null;
  uncompleteTask: (id: string) => boolean;
  undoLastCompletion: () => boolean;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  reorderTask: (id: string, toIndex: number) => void;
  addGoal: (draft: GoalDraft) => Goal;
  updateGoal: (id: string, patch: Partial<Omit<Goal, 'id' | 'createdAt'>>) => void;
  deleteGoal: (id: string, deleteTasks: boolean) => void;
}

export interface QuestStats {
  today: number;
  week: number;
  allTime: number;
  byCategory: Record<TaskCategory, number>;
  goalsCompleted: number;
  bestStreak: number;
  currentStreak: number;
}

export const useQuests = create<QuestsState>(() => ({
  tasks: [],
  goals: [],
  completions: [],
  streak: { current: 0, best: 0, lastActiveDay: null, graceAvailable: 1, usedGraceToday: false },
  addTask: () => {
    throw new Error('quests module not built');
  },
  updateTask: () => undefined,
  deleteTask: () => undefined,
  completeTask: () => null,
  uncompleteTask: () => false,
  undoLastCompletion: () => false,
  toggleSubtask: () => undefined,
  reorderTask: () => undefined,
  addGoal: () => {
    throw new Error('quests module not built');
  },
  updateGoal: () => undefined,
  deleteGoal: () => undefined
}));

export const selectOpenTasks = (s: QuestsState): Task[] => s.tasks.filter((t) => t.status === 'open');
export const selectTodayTasks = (s: QuestsState, _today?: DayKey): Task[] => selectOpenTasks(s);
export const selectUpcomingTasks = (_s: QuestsState, _today?: DayKey): Task[] => [];
export const selectDoneTasks = (s: QuestsState): Task[] => s.tasks.filter((t) => t.status === 'done');
export const selectOverdue = (_s: QuestsState, _today?: DayKey): Task[] => [];
export const isOverdue = (_t: Task, _today?: DayKey): boolean => false;
export const tasksCompletedOn = (s: QuestsState, day: DayKey): number => s.completions.filter((c) => c.dayKey === day).length;
export const goalProgress = (s: QuestsState, goalId: string) => {
  const ts = s.tasks.filter((t) => t.goalId === goalId);
  return { done: ts.filter((t) => t.status === 'done').length, total: ts.length };
};
export const selectStats = (_s: QuestsState): QuestStats => ({
  today: 0, week: 0, allTime: 0,
  byCategory: { home: 0, work: 0, health: 0, learning: 0, social: 0, errands: 0, creative: 0, 'self-care': 0 },
  goalsCompleted: 0, bestStreak: 0, currentStreak: 0
});
export const nextDueDate = (_r: Recurrence, fromDay: DayKey): DayKey => fromDay;
export function initQuests(): void {}
