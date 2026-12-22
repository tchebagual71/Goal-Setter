/**
 * Quests store: tasks, goals, completion log, streak. Owns the `quests` save slice.
 *
 * Event order on completion:  task:completed → streak:changed
 * Goals never complete by themselves: once every step is done the goal is "ready" (isGoalReady) and the
 * player's explicit completeGoal() emits goal:completed (so the order task:completed → streak:changed →
 * goal:completed still holds).
 * Event order on undo:        task:uncompleted → streak:changed → goal:reopened (if a completed goal reopened)
 */
import { create } from 'zustand';
import { dropTable } from '../content';
import { bus } from '../core/events';
import { uid } from '../core/ids';
import { defaultRng, type Rng } from '../core/rng';
import { persistStore, registerSlice } from '../core/save';
import { isValidDayKey, now, todayKey } from '../core/time';
import type { CompletionRecord, DayKey, Goal, GoalDraft, RewardBundle, Subtask, Task, TaskDraft } from '../core/types';
import { cleanDueTime } from './dueTime';
import { nextOccurrenceDue, spawnRecurrence } from './recurrence';
import { computeReward, emptyBundle, GOAL_COMPLETE_REWARD, isUnpaidRepeat } from './rewards';
import {
  cleanDue,
  cleanNotes,
  cleanRecurrence,
  cleanSubtasks,
  cleanTitle,
  DEFAULT_CATEGORY,
  DEFAULT_ISLAND,
  DEFAULT_SIZE,
  isCategory,
  isIsland,
  isObj,
  isSize,
  parseQuestsData
} from './sanitize';
import { emptyCategoryCounts, goalHabits, isGoalReady, isHabit, isOverdue } from './selectors';
import { deriveStreak, freshStreak, streaksEqual } from './streak';
import type { GoalPatch, QuestsData, QuestsState, TaskPatch } from './types';

export const MAX_COMPLETIONS = 5000;
export const QUESTS_SLICE_KEY = 'quests';
export const QUESTS_SLICE_VERSION = 1;

let rng: Rng = defaultRng;
/** Inject the RNG used for drop rolls (tests). Pass null to restore the default. */
export function setQuestsRng(r: Rng | null): void {
  rng = r ?? defaultRng;
}

let dropTableSource: () => ReturnType<typeof dropTable> = dropTable;
/** Override the drop table source (tests). Pass null to restore content's table. */
export function setDropTableSource(fn: (() => ReturnType<typeof dropTable>) | null): void {
  dropTableSource = fn ?? dropTable;
}

export function createInitialQuestsData(): QuestsData {
  return { tasks: [], goals: [], completions: [], streak: freshStreak(), dailyCounts: {}, categoryCounts: emptyCategoryCounts() };
}

function activeDays(counts: Record<DayKey, number>): DayKey[] {
  return Object.keys(counts).filter((k) => (counts[k] ?? 0) > 0);
}

function bumpCount<K extends string>(counts: Record<K, number>, key: K, delta: number): Record<K, number> {
  const next = { ...counts };
  const v = Math.max(0, (next[key] ?? 0) + delta);
  if (v === 0 && delta < 0) delete next[key];
  else next[key] = v;
  return next;
}

/**
 * The next occurrence of a recurring task completed on `day`, or null when the series has ended (`recurrence.until`).
 * It keeps everything the player set: goal link, time of day, category, size, notes; subtasks start unchecked.
 */
export function buildSpawn(task: Task, day: DayKey, at: number): Task | null {
  const dueDate = nextOccurrenceDue(task, day);
  if (!task.recurrence || !dueDate) return null;
  const spawn: Task = {
    ...task,
    id: uid('task'),
    dueDate,
    recurrence: spawnRecurrence(task, day),
    subtasks: task.subtasks.map((st) => ({ id: uid('sub'), title: st.title, done: false })),
    status: 'open',
    createdAt: at,
    completedAt: null
  };
  // A "today" pin belongs to the finished occurrence only.
  delete spawn.pinnedDay;
  return spawn;
}

/** True if a spawned occurrence is still exactly as it was created (safe to remove on undo). */
/** Editable-field fingerprint of a task (used to detect player edits to a spawned recurrence). */
export function taskFingerprint(t: Task): string {
  const parts: unknown[] = [t.status, t.title, t.notes, t.dueDate, t.category, t.size, t.goalId, t.pinned, t.recurrence, t.subtasks.map((st) => [st.title, st.done])];
  // Appended only when set, so fingerprints stored before day pins / due times existed still match.
  if (t.pinnedDay) parts.push(t.pinnedDay);
  if (t.dueTime) parts.push(`@${t.dueTime}`);
  return JSON.stringify(parts);
}

function isUntouchedSpawn(spawned: Task, template: Task | null): boolean {
  return (
    template !== null &&
    spawned.status === 'open' &&
    spawned.title === template.title &&
    spawned.notes === template.notes &&
    spawned.dueDate === template.dueDate &&
    spawned.category === template.category &&
    spawned.size === template.size &&
    // Occurrences spawned before goal links were kept have no goal.
    (spawned.goalId === template.goalId || spawned.goalId === null) &&
    (spawned.dueTime ?? null) === (template.dueTime ?? null) &&
    spawned.pinned === template.pinned &&
    !spawned.pinnedDay &&
    JSON.stringify(spawned.recurrence) === JSON.stringify(template.recurrence) &&
    spawned.subtasks.length === template.subtasks.length &&
    spawned.subtasks.every((st, i) => !st.done && st.title === template.subtasks[i].title)
  );
}

/** Completions of `day`, newest first (the log is in order, so this stops at the first older day). */
function completionsOn(completions: readonly CompletionRecord[], day: DayKey): CompletionRecord[] {
  const out: CompletionRecord[] = [];
  for (let i = completions.length - 1; i >= 0 && completions[i].dayKey >= day; i--) {
    if (completions[i].dayKey === day) out.push(completions[i]);
  }
  return out;
}

function minOpenOrder(tasks: Task[]): number {
  let min = Infinity;
  for (const t of tasks) if (t.status === 'open' && t.order < min) min = t.order;
  return Number.isFinite(min) ? min : 0;
}

function draftSubtasks(x: TaskDraft['subtasks']): Subtask[] {
  return cleanSubtasks((x ?? []).map((s) => ({ title: s.title, done: s.done ?? false })));
}

export const useQuests = create<QuestsState>()((set, get) => {
  return {
    ...createInitialQuestsData(),

    addTask: (draft) => {
      const title = cleanTitle(draft.title);
      if (!title) throw new Error('A task needs a title.');
      const goalId = draft.goalId && get().goals.some((g) => g.id === draft.goalId) ? draft.goalId : null;
      const dueDate = cleanDue(draft.dueDate);
      const dueTime = dueDate ? cleanDueTime(draft.dueTime) : undefined;
      const task: Task = {
        id: uid('task'),
        title,
        notes: cleanNotes(draft.notes),
        dueDate,
        ...(dueTime ? { dueTime } : {}),
        category: isCategory(draft.category) ? draft.category : DEFAULT_CATEGORY,
        size: isSize(draft.size) ? draft.size : DEFAULT_SIZE,
        recurrence: cleanRecurrence(draft.recurrence),
        subtasks: draftSubtasks(draft.subtasks),
        goalId,
        status: 'open',
        createdAt: now(),
        completedAt: null,
        order: minOpenOrder(get().tasks) - 1,
        pinned: draft.pinned ?? false,
        ...(isValidDayKey(draft.pinnedDay) ? { pinnedDay: draft.pinnedDay } : {})
      };
      set((s) => ({ tasks: [...s.tasks, task] }));
      bus.emit('task:added', { task });
      return task;
    },

    updateTask: (id, patch: TaskPatch) => {
      const cur = get().tasks.find((t) => t.id === id);
      if (!cur) return;
      const next: Task = { ...cur };
      if (patch.title !== undefined) {
        const title = cleanTitle(patch.title);
        if (title) next.title = title;
      }
      if (patch.notes !== undefined) next.notes = cleanNotes(patch.notes);
      if (patch.dueDate !== undefined) next.dueDate = cleanDue(patch.dueDate);
      if (patch.dueTime !== undefined) {
        const time = cleanDueTime(patch.dueTime);
        if (time) next.dueTime = time;
        else delete next.dueTime;
      }
      // A time of day only means something on a day.
      if (next.dueDate === null) delete next.dueTime;
      if (patch.category !== undefined && isCategory(patch.category)) next.category = patch.category;
      if (patch.size !== undefined && isSize(patch.size)) next.size = patch.size;
      if (patch.recurrence !== undefined) next.recurrence = cleanRecurrence(patch.recurrence);
      if (patch.subtasks !== undefined) next.subtasks = cleanSubtasks(patch.subtasks);
      if (patch.goalId !== undefined) {
        next.goalId = patch.goalId && get().goals.some((g) => g.id === patch.goalId) ? patch.goalId : null;
      }
      if (patch.order !== undefined && Number.isFinite(patch.order)) next.order = patch.order;
      if (patch.pinned !== undefined) next.pinned = !!patch.pinned;
      if (patch.pinnedDay !== undefined) {
        if (isValidDayKey(patch.pinnedDay)) next.pinnedDay = patch.pinnedDay;
        else delete next.pinnedDay;
      }
      set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? next : t)) }));
      bus.emit('task:updated', { task: next });
    },

    deleteTask: (id) => {
      const s = get();
      const task = s.tasks.find((t) => t.id === id);
      if (!task) return;
      // A goal whose only unfinished step was removed becomes ready; the player still confirms it (completeGoal).
      set({ tasks: s.tasks.filter((t) => t.id !== id) });
      bus.emit('task:deleted', { task });
    },

    completeTask: (id) => {
      const s = get();
      const task = s.tasks.find((t) => t.id === id);
      if (!task || task.status !== 'open') return null;
      const at = now();
      const today = todayKey();
      const wasOverdue = isOverdue(task, today);
      // An occurrence created by a completion of today is the same recurring task again: it pays once a day.
      const todays = completionsOn(s.completions, today);
      const repeatToday = todays.some((r) => r.spawnedTaskId === id);
      const paidToday = Math.max(0, (s.dailyCounts[today] ?? 0) - todays.filter((r) => isUnpaidRepeat(r.reward)).length);
      const dailyCounts = bumpCount(s.dailyCounts, today, 1);
      const streak = deriveStreak(activeDays(dailyCounts), today);
      const reward = computeReward(
        {
          task,
          tasksTodayBefore: paidToday,
          repeatToday,
          streakDaysAfter: streak.current,
          isFirstOfDay: paidToday === 0,
          wasOverdue,
          completedSubtasks: task.subtasks.filter((st) => st.done).length,
          dropTable: dropTableSource()
        },
        rng
      );

      const doneTask: Task = { ...task, status: 'done', completedAt: at };
      const spawn = task.recurrence ? buildSpawn(task, today, at) : null;
      let tasks = s.tasks.map((t) => (t.id === id ? doneTask : t));
      if (spawn) tasks = [...tasks, spawn];

      const record: CompletionRecord = {
        id: uid('done'),
        taskId: task.id,
        taskTitle: task.title,
        category: task.category,
        size: task.size,
        goalId: task.goalId,
        wasOverdue,
        at,
        dayKey: today,
        reward,
        spawnedTaskId: spawn ? spawn.id : null,
        ...(spawn ? { spawnedFingerprint: taskFingerprint(spawn) } : {})
      };
      const completions = [...s.completions, record];
      if (completions.length > MAX_COMPLETIONS) completions.splice(0, completions.length - MAX_COMPLETIONS);

      // Finishing the last step only makes the goal ready: it completes when the player confirms (completeGoal).
      set({
        tasks,
        completions,
        dailyCounts,
        categoryCounts: bumpCount(s.categoryCounts, task.category, 1),
        streak
      });

      bus.emit('task:completed', { task: doneTask, record });
      bus.emit('streak:changed', { current: streak.current, best: streak.best, usedGrace: streak.usedGraceToday });
      return record;
    },

    uncompleteTask: (id) => {
      const s = get();
      const task = s.tasks.find((t) => t.id === id);
      if (!task || task.status !== 'done') return false;
      let idx = -1;
      for (let i = s.completions.length - 1; i >= 0; i--) {
        if (s.completions[i].taskId === id) {
          idx = i;
          break;
        }
      }
      if (idx < 0) return false;
      const record = s.completions[idx];
      const reopened: Task = { ...task, status: 'open', completedAt: null };

      let tasks = s.tasks.map((t) => (t.id === id ? reopened : t));
      if (record.spawnedTaskId) {
        const spawned = tasks.find((t) => t.id === record.spawnedTaskId);
        const untouched = spawned
          ? record.spawnedFingerprint !== undefined
            ? taskFingerprint(spawned) === record.spawnedFingerprint
            : isUntouchedSpawn(spawned, buildSpawn(reopened, record.dayKey, record.at))
          : false;
        if (spawned && untouched) {
          tasks = tasks.filter((t) => t.id !== spawned.id);
        }
      }

      const completions = s.completions.filter((_, i) => i !== idx);
      const dailyCounts = bumpCount(s.dailyCounts, record.dayKey, -1);
      const categoryCounts = bumpCount(s.categoryCounts, record.category, -1);
      if (categoryCounts[record.category] === undefined) categoryCounts[record.category] = 0;
      const streak = deriveStreak(activeDays(dailyCounts), todayKey());

      let goals = s.goals;
      let reopenedGoal: Goal | null = null;
      const goal = task.goalId ? s.goals.find((g) => g.id === task.goalId) : undefined;
      // Undoing a habit never takes a built goal down: habits were not part of what finished it.
      if (goal && goal.status === 'complete' && !isHabit(task)) {
        reopenedGoal = { ...goal, status: 'active', completedAt: null };
        const rg = reopenedGoal;
        goals = s.goals.map((g) => (g.id === rg.id ? rg : g));
      }

      set({ tasks, goals, completions, dailyCounts, categoryCounts, streak });
      bus.emit('task:uncompleted', { task: reopened, record });
      bus.emit('streak:changed', { current: streak.current, best: streak.best, usedGrace: streak.usedGraceToday });
      if (reopenedGoal) bus.emit('goal:reopened', { goal: reopenedGoal });
      return true;
    },

    skipOccurrence: (id) => {
      const cur = get().tasks.find((t) => t.id === id);
      if (!cur || cur.status !== 'open' || !cur.recurrence) return null;
      const today = todayKey();
      const dueDate = nextOccurrenceDue(cur, today);
      if (!dueDate) return null;
      const next: Task = {
        ...cur,
        dueDate,
        recurrence: spawnRecurrence(cur, today),
        subtasks: cur.subtasks.map((st) => (st.done ? { ...st, done: false } : st))
      };
      delete next.pinnedDay;
      set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? next : t)) }));
      bus.emit('task:updated', { task: next });
      return cur;
    },

    restoreTask: (snapshot) => {
      const cur = get().tasks.find((t) => t.id === snapshot.id);
      if (!cur || cur.status !== 'open' || snapshot.status !== 'open') return false;
      const goalId = snapshot.goalId && get().goals.some((g) => g.id === snapshot.goalId) ? snapshot.goalId : null;
      const next: Task = { ...snapshot, goalId, order: cur.order };
      set((s) => ({ tasks: s.tasks.map((t) => (t.id === next.id ? next : t)) }));
      bus.emit('task:updated', { task: next });
      return true;
    },

    undoLastCompletion: () => {
      const s = get();
      for (let i = s.completions.length - 1; i >= 0; i--) {
        const rec = s.completions[i];
        const task = s.tasks.find((t) => t.id === rec.taskId);
        if (task && task.status === 'done') return get().uncompleteTask(task.id);
      }
      return false;
    },

    toggleSubtask: (taskId, subtaskId) => {
      const task = get().tasks.find((t) => t.id === taskId);
      const sub = task?.subtasks.find((st) => st.id === subtaskId);
      if (!task || !sub) return;
      const done = !sub.done;
      const next: Task = { ...task, subtasks: task.subtasks.map((st) => (st.id === subtaskId ? { ...st, done } : st)) };
      set((s) => ({ tasks: s.tasks.map((t) => (t.id === taskId ? next : t)) }));
      bus.emit('subtask:toggled', { task: next, subtaskId, done });
    },

    reorderTask: (id, toIndex) => {
      const s = get();
      const open = s.tasks.filter((t) => t.status === 'open').sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
      const from = open.findIndex((t) => t.id === id);
      if (from < 0) return;
      const [moved] = open.splice(from, 1);
      const target = Math.max(0, Math.min(open.length, Math.floor(Number.isFinite(toIndex) ? toIndex : 0)));
      open.splice(target, 0, moved);
      const orders = new Map(open.map((t, i) => [t.id, i]));
      set({
        tasks: s.tasks.map((t) => {
          const o = orders.get(t.id);
          return o === undefined || o === t.order ? t : { ...t, order: o };
        })
      });
    },

    addGoal: (draft: GoalDraft) => {
      const title = cleanTitle(draft.title);
      if (!title) throw new Error('A goal needs a title.');
      const goal: Goal = {
        id: uid('goal'),
        title,
        notes: cleanNotes(draft.notes),
        landmarkId: typeof draft.landmarkId === 'string' ? draft.landmarkId : '',
        islandId: isIsland(draft.islandId) ? draft.islandId : DEFAULT_ISLAND,
        status: 'active',
        createdAt: now(),
        completedAt: null,
        rewardClaimed: false
      };
      set((s) => ({ goals: [...s.goals, goal] }));
      bus.emit('goal:added', { goal });
      return goal;
    },

    updateGoal: (id, patch: GoalPatch) => {
      const cur = get().goals.find((g) => g.id === id);
      if (!cur) return;
      const next: Goal = { ...cur };
      if (patch.title !== undefined) {
        const title = cleanTitle(patch.title);
        if (title) next.title = title;
      }
      if (patch.notes !== undefined) next.notes = cleanNotes(patch.notes);
      if (typeof patch.landmarkId === 'string') next.landmarkId = patch.landmarkId;
      if (patch.islandId !== undefined && isIsland(patch.islandId)) next.islandId = patch.islandId;
      set((s) => ({ goals: s.goals.map((g) => (g.id === id ? next : g)) }));
      bus.emit('goal:updated', { goal: next });
    },

    completeGoal: (id, opts) => {
      const s = get();
      const goal = s.goals.find((g) => g.id === id);
      if (!goal || !isGoalReady(s, id)) return false;
      const pay = !goal.rewardClaimed;
      const updated: Goal = { ...goal, status: 'complete', completedAt: now(), rewardClaimed: true };
      const reward: RewardBundle = pay ? { ...GOAL_COMPLETE_REWARD, items: [...GOAL_COMPLETE_REWARD.items] } : emptyBundle();
      const ended = opts?.habits === 'end' ? goalHabits(s, id).open : [];
      const endedIds = new Set(ended.map((t) => t.id));
      set({
        goals: s.goals.map((g) => (g.id === id ? updated : g)),
        ...(ended.length > 0 ? { tasks: s.tasks.filter((t) => !endedIds.has(t.id)) } : {})
      });
      for (const t of ended) bus.emit('task:deleted', { task: t });
      bus.emit('goal:completed', { goal: updated, reward });
      return true;
    },

    putBackTasks: (snapshots) => {
      const s = get();
      const have = new Set(s.tasks.map((t) => t.id));
      const goalIds = new Set(s.goals.map((g) => g.id));
      const back = snapshots.filter((t) => !have.has(t.id)).map((t) => (t.goalId && !goalIds.has(t.goalId) ? { ...t, goalId: null } : t));
      if (back.length === 0) return;
      set({ tasks: [...s.tasks, ...back] });
      for (const t of back) bus.emit('task:added', { task: t });
    },

    deleteGoal: (id, deleteTasks) => {
      const s = get();
      const goal = s.goals.find((g) => g.id === id);
      if (!goal) return;
      const own = s.tasks.filter((t) => t.goalId === id);
      const ownIds = new Set(own.map((t) => t.id));
      const changed: Task[] = [];
      const tasks = deleteTasks
        ? s.tasks.filter((t) => !ownIds.has(t.id))
        : s.tasks.map((t) => {
            if (!ownIds.has(t.id)) return t;
            const detached = { ...t, goalId: null };
            changed.push(detached);
            return detached;
          });
      set({ tasks, goals: s.goals.filter((g) => g.id !== id) });
      if (deleteTasks) for (const t of own) bus.emit('task:deleted', { task: t });
      else for (const t of changed) bus.emit('task:updated', { task: t });
      bus.emit('goal:deleted', { goal });
    }
  };
});

/** Re-derive the streak for `day` (e.g. after midnight); emits `streak:changed` if it changed. */
export function refreshStreak(day: DayKey = todayKey()): void {
  const s = useQuests.getState();
  const streak = deriveStreak(activeDays(s.dailyCounts), day);
  if (streaksEqual(streak, s.streak)) return;
  useQuests.setState({ streak });
  bus.emit('streak:changed', { current: streak.current, best: streak.best, usedGrace: streak.usedGraceToday });
}

/* ---------------- persistence ---------------- */

export function serializeQuests(): QuestsData {
  const { tasks, goals, completions, streak, dailyCounts, categoryCounts } = useQuests.getState();
  return { tasks, goals, completions, streak, dailyCounts, categoryCounts };
}

export function hydrateQuests(data: unknown): void {
  const parsed = parseQuestsData(data, MAX_COMPLETIONS);
  parsed.streak = deriveStreak(activeDays(parsed.dailyCounts), todayKey());
  useQuests.setState(parsed);
}

export function resetQuests(): void {
  useQuests.setState(createInitialQuestsData());
}

registerSlice<QuestsData>({
  key: QUESTS_SLICE_KEY,
  version: QUESTS_SLICE_VERSION,
  serialize: serializeQuests,
  hydrate: (data) => hydrateQuests(data),
  reset: resetQuests,
  validate: (data) => isObj(data)
});

persistStore(useQuests, (s) => s.tasks);
persistStore(useQuests, (s) => s.goals);
persistStore(useQuests, (s) => s.completions);
persistStore(useQuests, (s) => s.streak);
