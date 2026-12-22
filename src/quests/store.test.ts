import { bus, type GameEvents } from '../core/events';
import { addDays, dayKeyToMs, setFrozenTime } from '../core/time';
import { __resetQuestsInitForTests, initQuests } from './index';
import { snoozePatch } from './schedule';
import { goalHabits, goalProgress, isGoalReady, selectAnytimeTasks, selectStats, selectTodayTasks } from './selectors';
import { createInitialQuestsData, MAX_COMPLETIONS, resetQuests, setDropTableSource, setQuestsRng, useQuests } from './store';
import { makeItem, scriptedRng } from './test-helpers';

const DAY = '2024-03-04'; // Monday
const setDay = (key: string, hour = 12) => setFrozenTime(dayKeyToMs(key) + hour * 3600_000);
const q = () => useQuests.getState();

type Logged = { type: keyof GameEvents; payload: unknown };
let log: Logged[] = [];
const offs: (() => void)[] = [];
const WATCH: (keyof GameEvents)[] = [
  'task:added',
  'task:updated',
  'task:deleted',
  'task:completed',
  'task:uncompleted',
  'subtask:toggled',
  'goal:added',
  'goal:updated',
  'goal:deleted',
  'goal:completed',
  'goal:reopened',
  'streak:changed'
];

beforeEach(() => {
  resetQuests();
  setDay(DAY);
  setQuestsRng(scriptedRng([0.99]));
  setDropTableSource(() => []);
  log = [];
  for (const t of WATCH) offs.push(bus.on(t, (payload) => log.push({ type: t, payload })));
});
afterEach(() => {
  while (offs.length) offs.pop()?.();
  setFrozenTime(null);
  setQuestsRng(null);
  setDropTableSource(null);
});
const types = () => log.map((l) => l.type);

describe('tasks CRUD', () => {
  it('addTask applies defaults, trims, emits task:added', () => {
    const t = q().addTask({ title: '  Call   grandma  ' });
    expect(t).toMatchObject({ title: 'Call grandma', notes: '', dueDate: null, category: 'other', size: 'S', status: 'open', pinned: false });
    expect(q().tasks).toHaveLength(1);
    expect(log).toEqual([{ type: 'task:added', payload: { task: t } }]);
  });

  it('addTask rejects empty titles and sanitizes bad fields', () => {
    expect(() => q().addTask({ title: '   ' })).toThrow();
    const t = q().addTask({ title: 'x'.repeat(300), dueDate: 'not-a-date', subtasks: [{ title: 'a' }, { title: '  ' }], goalId: 'missing' });
    expect(t.title).toHaveLength(140);
    expect(t.dueDate).toBeNull();
    expect(t.subtasks.map((s) => s.title)).toEqual(['a']);
    expect(t.goalId).toBeNull();
  });

  it('new tasks go to the top of the open list', () => {
    const a = q().addTask({ title: 'A' });
    const b = q().addTask({ title: 'B' });
    expect(selectAnytimeTasks(q(), DAY).map((t) => t.id)).toEqual([b.id, a.id]);
    expect(selectTodayTasks(q(), DAY)).toEqual([]);
  });

  it('updateTask validates: empty title ignored, notes capped, status untouched', () => {
    const t = q().addTask({ title: 'Read' });
    q().updateTask(t.id, { title: '   ', notes: 'n'.repeat(3000), status: 'done', size: 'L' });
    const u = q().tasks[0];
    expect(u.title).toBe('Read');
    expect(u.notes).toHaveLength(2000);
    expect(u.status).toBe('open');
    expect(u.size).toBe('L');
    expect(log.at(-1)).toEqual({ type: 'task:updated', payload: { task: u } });
  });

  it('deleteTask removes and emits, keeps completions', () => {
    const t = q().addTask({ title: 'Bin day' });
    q().completeTask(t.id);
    q().deleteTask(t.id);
    expect(q().tasks).toHaveLength(0);
    expect(q().completions).toHaveLength(1);
    expect(types()).toContain('task:deleted');
  });

  it('reorderTask moves within open tasks', () => {
    const a = q().addTask({ title: 'A' });
    const b = q().addTask({ title: 'B' });
    const c = q().addTask({ title: 'C' }); // order: C, B, A
    q().reorderTask(c.id, 2);
    expect(selectAnytimeTasks(q(), DAY).map((t) => t.title)).toEqual(['B', 'A', 'C']);
    q().reorderTask(a.id, 0);
    expect(selectAnytimeTasks(q(), DAY).map((t) => t.id)).toEqual([a.id, b.id, c.id]);
  });

  it('toggleSubtask flips and emits', () => {
    const t = q().addTask({ title: 'Clean', subtasks: [{ title: 'desk' }, { title: 'floor' }] });
    const sid = t.subtasks[1].id;
    q().toggleSubtask(t.id, sid);
    expect(q().tasks[0].subtasks[1].done).toBe(true);
    expect(log.at(-1)).toMatchObject({ type: 'subtask:toggled', payload: { subtaskId: sid, done: true } });
    q().toggleSubtask(t.id, sid);
    expect(q().tasks[0].subtasks[1].done).toBe(false);
  });
});

describe('completeTask', () => {
  it('marks done, records reward, emits task:completed then streak:changed', () => {
    const t = q().addTask({ title: 'Stretch', size: 'M' });
    log = [];
    const rec = q().completeTask(t.id);
    expect(rec).not.toBeNull();
    expect(q().tasks[0]).toMatchObject({ status: 'done', completedAt: dayKeyToMs(DAY) + 12 * 3600_000 });
    expect(rec?.reward.coins).toBe(25 + 20); // base + first of day
    expect(rec?.dayKey).toBe(DAY);
    expect(types()).toEqual(['task:completed', 'streak:changed']);
    expect(log[0].payload).toEqual({ task: q().tasks[0], record: rec });
    expect(log[1].payload).toEqual({ current: 1, best: 1, usedGrace: false });
    expect(q().dailyCounts[DAY]).toBe(1);
  });

  it('completing a done or missing task is a no-op returning null', () => {
    const t = q().addTask({ title: 'Once' });
    q().completeTask(t.id);
    log = [];
    expect(q().completeTask(t.id)).toBeNull();
    expect(q().completeTask('nope')).toBeNull();
    expect(log).toEqual([]);
    expect(q().completions).toHaveLength(1);
  });

  it('combo grows across tasks in a day', () => {
    const ids = ['a', 'b', 'c'].map((title) => q().addTask({ title }).id);
    const recs = ids.map((id) => q().completeTask(id));
    expect(recs.map((r) => r?.reward.tasksToday)).toEqual([1, 2, 3]);
    expect(recs[2]?.reward.comboMultiplier).toBe(1.2);
    expect(recs[2]?.reward.stars).toBe(2); // base 1 + combo star
  });

  it('detects overdue and counts completed subtasks', () => {
    const t = q().addTask({ title: 'Taxes', dueDate: addDays(DAY, -2), subtasks: [{ title: 'a', done: true }, { title: 'b', done: true }, { title: 'c' }] });
    const rec = q().completeTask(t.id);
    expect(rec?.wasOverdue).toBe(true);
    expect(rec?.reward.bonuses.find((b) => b.kind === 'overdueCleared')).toBeDefined();
    expect(rec?.reward.bonuses.find((b) => b.kind === 'subtasks')?.coins).toBe(4);
  });

  it('drops come from the injected table and rng', () => {
    setDropTableSource(() => [makeItem('lucky_shell', 'common')]);
    setQuestsRng(scriptedRng([0, 0, 0]));
    const rec = q().completeTask(q().addTask({ title: 'Lucky' }).id);
    expect(rec?.reward.drop).toEqual({ itemId: 'lucky_shell', rarity: 'common' });
    expect(rec?.reward.items).toEqual(['lucky_shell']);
  });

  it('recurring task spawns the next occurrence with fresh subtasks', () => {
    const t = q().addTask({ title: 'Plants', dueDate: DAY, recurrence: { kind: 'daily', interval: 2 }, subtasks: [{ title: 'fern', done: true }] });
    const rec = q().completeTask(t.id);
    const spawned = q().tasks.find((x) => x.id === rec?.spawnedTaskId);
    expect(spawned).toMatchObject({ title: 'Plants', status: 'open', dueDate: addDays(DAY, 2), recurrence: { kind: 'daily', interval: 2 } });
    expect(spawned?.subtasks).toHaveLength(1);
    expect(spawned?.subtasks[0].done).toBe(false);
    expect(spawned?.subtasks[0].id).not.toBe(t.subtasks[0].id);
  });

  it('trims completions to the cap but keeps day counts', () => {
    const seeded = createInitialQuestsData();
    const proto = q().completeTask(q().addTask({ title: 'seed' }).id);
    if (!proto) throw new Error('expected record');
    seeded.completions = Array.from({ length: MAX_COMPLETIONS }, (_, i) => ({ ...proto, id: `old${i}`, dayKey: '2020-01-01' }));
    seeded.dailyCounts = { '2020-01-01': MAX_COMPLETIONS };
    useQuests.setState(seeded);
    q().completeTask(q().addTask({ title: 'new' }).id);
    expect(q().completions).toHaveLength(MAX_COMPLETIONS);
    expect(q().completions[0].id).toBe('old1');
    expect(selectStats(q(), DAY).allTime).toBe(MAX_COMPLETIONS + 1);
  });
});

describe('undo', () => {
  it('uncompleteTask restores the exact prior state and emits task:uncompleted with the record', () => {
    const t = q().addTask({ title: 'Walk', subtasks: [{ title: 'shoes', done: true }] });
    const before = { tasks: q().tasks, completions: q().completions, streak: q().streak, dailyCounts: q().dailyCounts, categoryCounts: q().categoryCounts };
    const rec = q().completeTask(t.id);
    log = [];
    expect(q().uncompleteTask(t.id)).toBe(true);
    expect(q().tasks).toEqual(before.tasks);
    expect(q().completions).toEqual(before.completions);
    expect(q().streak).toEqual(before.streak);
    expect(q().dailyCounts).toEqual(before.dailyCounts);
    expect(q().categoryCounts).toEqual(before.categoryCounts);
    expect(types()).toEqual(['task:uncompleted', 'streak:changed']);
    expect(log[0].payload).toEqual({ task: before.tasks[0], record: rec });
  });

  it('undo removes an untouched spawned recurrence', () => {
    const t = q().addTask({ title: 'Plants', recurrence: { kind: 'weekdays', interval: 1 } });
    const before = q().tasks;
    q().completeTask(t.id);
    expect(q().tasks).toHaveLength(2);
    q().uncompleteTask(t.id);
    expect(q().tasks).toEqual(before);
  });

  it('undo keeps a spawned recurrence the player already edited', () => {
    const t = q().addTask({ title: 'Plants', recurrence: { kind: 'daily', interval: 1 } });
    const rec = q().completeTask(t.id);
    const sid = rec?.spawnedTaskId ?? '';
    q().updateTask(sid, { notes: 'use rain water' });
    q().uncompleteTask(t.id);
    expect(q().tasks.map((x) => x.id).sort()).toEqual([t.id, sid].sort());
    expect(q().tasks.find((x) => x.id === t.id)?.status).toBe('open');
  });

  it('undoLastCompletion undoes the newest completion; false when nothing to undo', () => {
    expect(q().undoLastCompletion()).toBe(false);
    const a = q().addTask({ title: 'A' });
    const b = q().addTask({ title: 'B' });
    q().completeTask(a.id);
    q().completeTask(b.id);
    expect(q().undoLastCompletion()).toBe(true);
    expect(q().tasks.find((x) => x.id === b.id)?.status).toBe('open');
    expect(q().tasks.find((x) => x.id === a.id)?.status).toBe('done');
    expect(q().dailyCounts[DAY]).toBe(1);
  });

  it('uncompleting an open task returns false', () => {
    const a = q().addTask({ title: 'A' });
    expect(q().uncompleteTask(a.id)).toBe(false);
  });

  it('undo after a day change uses the record day and re-derives the streak', () => {
    const a = q().addTask({ title: 'A' });
    q().completeTask(a.id);
    setDay(addDays(DAY, 1));
    const b = q().addTask({ title: 'B' });
    q().completeTask(b.id);
    expect(q().streak.current).toBe(2);
    q().uncompleteTask(a.id);
    expect(q().dailyCounts[DAY]).toBeUndefined();
    expect(q().streak.current).toBe(1);
  });
});

describe('goals', () => {
  it('finishing every step only makes the goal ready; the explicit completeGoal pays once', () => {
    const g = q().addGoal({ title: 'Run a 5k', landmarkId: 'lm_lighthouse', islandId: 'sprout-cove' });
    expect(g).toMatchObject({ status: 'active', rewardClaimed: false });
    const a = q().addTask({ title: 'Run 1k', goalId: g.id });
    const b = q().addTask({ title: 'Run 3k', goalId: g.id });
    q().completeTask(a.id);
    expect(isGoalReady(q(), g.id)).toBe(false);
    expect(q().completeGoal(g.id)).toBe(false);
    log = [];
    const rec = q().completeTask(b.id);
    expect(rec?.reward.bonuses.some((x) => x.kind === 'goalStep')).toBe(true);
    expect(types()).toEqual(['task:completed', 'streak:changed']);
    expect(q().goals[0]).toMatchObject({ status: 'active', completedAt: null, rewardClaimed: false });
    expect(isGoalReady(q(), g.id)).toBe(true);

    expect(q().completeGoal(g.id)).toBe(true);
    expect(types()).toEqual(['task:completed', 'streak:changed', 'goal:completed']);
    const done = q().goals[0];
    expect(done).toMatchObject({ status: 'complete', rewardClaimed: true });
    expect(log[2].payload).toEqual({ goal: done, reward: { coins: 100, stars: 5, xp: 100, items: [] } });
    // Already complete: a second confirmation does nothing.
    expect(q().completeGoal(g.id)).toBe(false);
    expect(isGoalReady(q(), g.id)).toBe(false);
    expect(types().filter((x) => x === 'goal:completed')).toHaveLength(1);

    log = [];
    q().uncompleteTask(b.id);
    expect(types()).toEqual(['task:uncompleted', 'streak:changed', 'goal:reopened']);
    expect(q().goals[0]).toMatchObject({ status: 'active', completedAt: null, rewardClaimed: true });

    log = [];
    q().completeTask(b.id);
    expect(types()).toEqual(['task:completed', 'streak:changed']);
    expect(q().completeGoal(g.id)).toBe(true);
    expect(log.at(-1)).toMatchObject({ type: 'goal:completed', payload: { reward: { coins: 0, stars: 0, xp: 0, items: [] } } });
  });

  it('a one-step goal cannot be farmed: nothing is paid or built until the player confirms', () => {
    const g = q().addGoal({ title: 'Tiny', landmarkId: 'lm', islandId: 'sprout-cove' });
    const a = q().addTask({ title: 'Only step', goalId: g.id });
    q().completeTask(a.id);
    expect(types()).not.toContain('goal:completed');
    expect(isGoalReady(q(), g.id)).toBe(true);
    // Adding another step un-readies it; undoing a step of a ready goal emits no goal event.
    const b = q().addTask({ title: 'One more', goalId: g.id });
    expect(isGoalReady(q(), g.id)).toBe(false);
    expect(q().completeGoal(g.id)).toBe(false);
    q().completeTask(b.id);
    log = [];
    q().uncompleteTask(b.id);
    expect(types()).toEqual(['task:uncompleted', 'streak:changed']);
    expect(q().goals[0]).toMatchObject({ status: 'active', rewardClaimed: false });
  });

  it('a goal with no tasks is never ready; a recurring goal step keeps its goal when it re-spawns', () => {
    const g = q().addGoal({ title: 'Habit', landmarkId: 'lm', islandId: 'blossom-key' });
    expect(isGoalReady(q(), g.id)).toBe(false);
    expect(q().completeGoal(g.id)).toBe(false);
    expect(q().completeGoal('missing')).toBe(false);
    const t = q().addTask({ title: 'Meditate', goalId: g.id, recurrence: { kind: 'daily', interval: 1 } });
    const rec = q().completeTask(t.id);
    const spawned = q().tasks.find((x) => x.id === rec?.spawnedTaskId);
    expect(spawned?.goalId).toBe(g.id);
    expect(q().goals[0].status).toBe('active');
    // Nothing but a habit: there is no last step, so nothing to finish yet.
    expect(isGoalReady(q(), g.id)).toBe(false);
    expect(q().uncompleteTask(t.id)).toBe(true);
    expect(q().tasks.filter((x) => x.goalId === g.id).map((x) => x.id)).toEqual([t.id]);
  });

  it('a recurring goal step with an end date lets the goal become ready after its last occurrence', () => {
    const g = q().addGoal({ title: 'Course', landmarkId: 'lm', islandId: 'blossom-key' });
    const t = q().addTask({ title: 'Lesson', goalId: g.id, dueDate: DAY, recurrence: { kind: "daily", interval: 1, until: addDays(DAY, 1) } });
    const first = q().completeTask(t.id);
    const second = q().tasks.find((x) => x.id === first?.spawnedTaskId);
    expect(second).toMatchObject({ goalId: g.id, dueDate: addDays(DAY, 1) });
    expect(isGoalReady(q(), g.id)).toBe(false);
    const last = q().completeTask(second!.id);
    expect(last?.spawnedTaskId).toBeNull();
    expect(q().tasks.filter((x) => x.status === 'open')).toHaveLength(0);
    expect(isGoalReady(q(), g.id)).toBe(true);
  });

  it('ongoing habits never hold a goal back; the player decides whether they end with it', () => {
    const g = q().addGoal({ title: 'Garden', landmarkId: 'lm', islandId: 'sprout-cove' });
    const step = q().addTask({ title: 'Buy seeds', goalId: g.id });
    const habit = q().addTask({ title: 'Water', goalId: g.id, recurrence: { kind: 'daily', interval: 1 } });
    q().completeTask(habit.id);
    expect(goalProgress(q(), g.id)).toEqual({ done: 0, total: 1 });
    expect(goalHabits(q(), g.id)).toMatchObject({ open: [{ title: 'Water' }], timesDone: 1 });
    expect(isGoalReady(q(), g.id)).toBe(false);
    q().completeTask(step.id);
    expect(isGoalReady(q(), g.id)).toBe(true);
    log = [];
    expect(q().completeGoal(g.id)).toBe(true);
    expect(types()).toEqual(['goal:completed']);
    // Kept: the habit goes on, and undoing one of its days leaves the landmark standing.
    const next = goalHabits(q(), g.id).open[0]!;
    q().completeTask(next.id);
    log = [];
    q().uncompleteTask(next.id);
    expect(types()).toEqual(['task:uncompleted', 'streak:changed']);
    expect(q().goals[0].status).toBe('complete');
    // Undoing a real step still reopens the goal.
    log = [];
    q().uncompleteTask(step.id);
    expect(types()).toEqual(['task:uncompleted', 'streak:changed', 'goal:reopened']);
  });

  it('ending the habits removes only their open occurrences, and they can be put back exactly', () => {
    const g = q().addGoal({ title: 'Garden', landmarkId: 'lm', islandId: 'sprout-cove' });
    const step = q().addTask({ title: 'Buy seeds', goalId: g.id });
    const habit = q().addTask({ title: 'Water', goalId: g.id, recurrence: { kind: 'daily', interval: 1 } });
    q().completeTask(habit.id);
    q().completeTask(step.id);
    const before = q().tasks;
    const ended = goalHabits(q(), g.id).open;
    log = [];
    expect(q().completeGoal(g.id, { habits: 'end' })).toBe(true);
    expect(types()).toEqual(['task:deleted', 'goal:completed']);
    expect(goalHabits(q(), g.id)).toEqual({ open: [], timesDone: 1 });
    expect(q().completions).toHaveLength(2);
    q().putBackTasks(ended);
    q().putBackTasks(ended);
    expect([...q().tasks].sort((a, b) => a.id.localeCompare(b.id))).toEqual([...before].sort((a, b) => a.id.localeCompare(b.id)));
    expect(q().goals[0].status).toBe('complete');
  });

  it('deleting the last unfinished step makes the goal ready, not complete', () => {
    const g = q().addGoal({ title: 'G', landmarkId: 'lm', islandId: 'sprout-cove' });
    const a = q().addTask({ title: 'A', goalId: g.id });
    const b = q().addTask({ title: 'B', goalId: g.id });
    q().completeTask(a.id);
    q().deleteTask(b.id);
    expect(q().goals[0].status).toBe('active');
    expect(types()).not.toContain('goal:completed');
    expect(isGoalReady(q(), g.id)).toBe(true);
  });

  it('deleteGoal detaches or deletes its tasks', () => {
    const g1 = q().addGoal({ title: 'G1', landmarkId: 'lm', islandId: 'sprout-cove' });
    const g2 = q().addGoal({ title: 'G2', landmarkId: 'lm', islandId: 'sprout-cove' });
    const a = q().addTask({ title: 'A', goalId: g1.id });
    q().addTask({ title: 'B', goalId: g2.id });
    q().deleteGoal(g1.id, false);
    expect(q().tasks.find((t) => t.id === a.id)?.goalId).toBeNull();
    q().deleteGoal(g2.id, true);
    expect(q().tasks.map((t) => t.title)).toEqual(['A']);
    expect(q().goals).toHaveLength(0);
    expect(types().filter((x) => x === 'goal:deleted')).toHaveLength(2);
  });

  it('updateGoal validates fields and ignores status changes', () => {
    const g = q().addGoal({ title: 'G', landmarkId: 'lm', islandId: 'sprout-cove' });
    q().updateGoal(g.id, { title: 'Better G', islandId: 'pebble-shoals', status: 'complete' });
    expect(q().goals[0]).toMatchObject({ title: 'Better G', islandId: 'pebble-shoals', status: 'active' });
    expect(log.at(-1)?.type).toBe('goal:updated');
  });
});

describe('streak in the store', () => {
  it('builds across days, uses grace, and refreshes on day:changed', () => {
    __resetQuestsInitForTests();
    initQuests();
    initQuests(); // idempotent
    const complete = (key: string) => {
      setDay(key);
      q().completeTask(q().addTask({ title: key }).id);
    };
    complete(DAY);
    complete(addDays(DAY, 1));
    complete(addDays(DAY, 3)); // skipped one day -> grace
    expect(q().streak).toMatchObject({ current: 3, graceAvailable: 0, usedGraceToday: true });
    const first = q().completions.at(-1);
    expect(first?.reward.bonuses.find((b) => b.kind === 'streak')?.coins).toBe(6);

    log = [];
    setDay(addDays(DAY, 6));
    bus.emit('day:changed', { dayKey: addDays(DAY, 6) });
    expect(q().streak.current).toBe(0);
    expect(q().streak.best).toBe(3);
    expect(types().filter((t) => t === 'streak:changed')).toHaveLength(1);
    __resetQuestsInitForTests();
  });
});

describe('recurring undo after editing the completed instance', () => {
  it('removes the untouched spawned occurrence even if the done task was renamed', async () => {
    const { useQuests } = await import('./store');
    const st = useQuests.getState();
    const t = st.addTask({ title: 'Water ferns', recurrence: { kind: 'daily', interval: 1 } });
    st.completeTask(t.id);
    const before = useQuests.getState().tasks.length;
    useQuests.getState().updateTask(t.id, { title: 'Water the ferns' });
    expect(useQuests.getState().uncompleteTask(t.id)).toBe(true);
    expect(useQuests.getState().tasks.length).toBe(before - 1);
    expect(useQuests.getState().tasks.filter((x) => x.status === 'open' && x.title.includes('ferns')).length).toBe(1);
  });
});

describe('pin for a day and quick scheduling', () => {
  it('a day pin joins Today for that day only and lapses silently afterwards', () => {
    const a = q().addTask({ title: 'A' });
    const b = q().addTask({ title: 'B', pinnedDay: DAY });
    expect(b.pinnedDay).toBe(DAY);
    expect(a.pinnedDay).toBeUndefined();
    expect(selectTodayTasks(q(), DAY).map((t) => t.id)).toEqual([b.id]);
    q().updateTask(a.id, snoozePatch('pinToday', DAY));
    expect(selectTodayTasks(q(), DAY).map((t) => t.id)).toEqual([b.id, a.id]);
    expect(selectAnytimeTasks(q(), DAY)).toEqual([]);

    const next = addDays(DAY, 1);
    expect(selectTodayTasks(q(), next)).toEqual([]);
    expect(selectAnytimeTasks(q(), next).map((t) => t.id)).toEqual([b.id, a.id]);

    q().updateTask(a.id, snoozePatch('unpinToday', DAY));
    expect('pinnedDay' in q().tasks.find((t) => t.id === a.id)!).toBe(false);
    q().updateTask(b.id, { pinnedDay: 'nonsense' });
    expect(q().tasks.find((t) => t.id === b.id)?.pinnedDay).toBeUndefined();
    expect(q().addTask({ title: 'C', pinnedDay: '2024-02-31' }).pinnedDay).toBeUndefined();
  });

  it('snooze patches: tomorrow, next week and clear date', () => {
    const t = q().addTask({ title: 'Call', dueDate: addDays(DAY, -3), pinned: true, pinnedDay: DAY });
    q().updateTask(t.id, snoozePatch('tomorrow', DAY));
    expect(q().tasks[0]).toMatchObject({ dueDate: addDays(DAY, 1), pinned: false });
    expect(q().tasks[0].pinnedDay).toBeUndefined();
    expect(selectTodayTasks(q(), DAY)).toEqual([]);
    q().updateTask(t.id, snoozePatch('nextWeek', DAY));
    expect(q().tasks[0].dueDate).toBe(addDays(DAY, 7));
    q().updateTask(t.id, { pinnedDay: DAY });
    q().updateTask(t.id, snoozePatch('clearDate', DAY));
    expect(q().tasks[0].dueDate).toBeNull();
    expect(selectAnytimeTasks(q(), DAY).map((x) => x.id)).toEqual([t.id]);
  });

  it('a today pin stays with the finished occurrence of a recurring task and survives undo', () => {
    const t = q().addTask({ title: 'Stretch', recurrence: { kind: 'daily', interval: 1 }, pinnedDay: DAY });
    const rec = q().completeTask(t.id);
    const spawned = q().tasks.find((x) => x.id === rec?.spawnedTaskId);
    expect(spawned && 'pinnedDay' in spawned).toBe(false);
    expect(q().uncompleteTask(t.id)).toBe(true);
    expect(q().tasks).toHaveLength(1);
    expect(q().tasks[0]).toMatchObject({ id: t.id, status: 'open', pinnedDay: DAY });

    // A spawned occurrence the player pinned is theirs now: undo keeps it.
    const rec2 = q().completeTask(t.id);
    q().updateTask(rec2!.spawnedTaskId!, { pinnedDay: DAY });
    q().uncompleteTask(t.id);
    expect(q().tasks).toHaveLength(2);
  });
});
