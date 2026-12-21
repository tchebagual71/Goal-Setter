import { freshStreak } from './streak';
import {
  emptyCategoryCounts,
  goalProgress,
  isForToday,
  isGoalReady,
  isOverdue,
  isPinnedToday,
  selectAnytimeTasks,
  selectReadyGoals,
  selectDoneTasks,
  selectNextUp,
  selectOpenTasks,
  selectOverdue,
  selectStats,
  selectTodayTasks,
  selectUpcomingTasks,
  tasksCompletedOn
} from './selectors';
import { makeTask } from './test-helpers';

const TODAY = '2024-03-10';
const tasks = [
  makeTask({ id: 'undated', order: 3 }),
  makeTask({ id: 'today', dueDate: TODAY, order: 1 }),
  makeTask({ id: 'overdue', dueDate: '2024-03-01', order: 5 }),
  makeTask({ id: 'future', dueDate: '2024-03-15', order: 0 }),
  makeTask({ id: 'soon', dueDate: '2024-03-12', order: 9 }),
  makeTask({ id: 'pinnedFuture', dueDate: '2024-04-01', pinned: true, order: 4 }),
  makeTask({ id: 'done1', status: 'done', completedAt: 100, goalId: 'g' }),
  makeTask({ id: 'done2', status: 'done', completedAt: 200, dueDate: '2024-01-01', goalId: 'g' }),
  makeTask({ id: 'goalOpen', goalId: 'g', dueDate: '2024-05-01', order: 7 }),
  makeTask({ id: 'dayPin', pinnedDay: TODAY, order: 8 }),
  makeTask({ id: 'lapsedPin', pinnedDay: '2024-03-09', order: 2 }),
  makeTask({ id: 'donePinned', status: 'done', completedAt: 50, pinnedDay: TODAY })
];
const s = { tasks };

describe('selectors', () => {
  it('isOverdue only for open tasks with a past due date', () => {
    expect(isOverdue(tasks[2], TODAY)).toBe(true);
    expect(isOverdue(tasks[1], TODAY)).toBe(false);
    expect(isOverdue(tasks[7], TODAY)).toBe(false);
  });

  it('today: overdue first, then pinned for today, then due today; undated tasks are not in it', () => {
    expect(selectTodayTasks(s, TODAY).map((t) => t.id)).toEqual(['overdue', 'pinnedFuture', 'dayPin', 'today']);
  });

  it('anytime: undated open tasks that are not pinned for today, by order', () => {
    expect(selectAnytimeTasks(s, TODAY).map((t) => t.id)).toEqual(['lapsedPin', 'undated']);
    // The next day yesterday's pin has lapsed: the task is simply back in Anytime.
    expect(selectAnytimeTasks(s, '2024-03-11').map((t) => t.id)).toEqual(['lapsedPin', 'undated', 'dayPin']);
    expect(selectTodayTasks(s, '2024-03-11').map((t) => t.id)).toEqual(['today', 'overdue', 'pinnedFuture']);
  });

  it('every open task is in exactly one of today / anytime / upcoming, except pinned future ones (today + upcoming)', () => {
    const today = new Set(selectTodayTasks(s, TODAY).map((t) => t.id));
    const anytime = new Set(selectAnytimeTasks(s, TODAY).map((t) => t.id));
    const upcoming = new Set(selectUpcomingTasks(s, TODAY).map((t) => t.id));
    for (const t of selectOpenTasks(s)) {
      const n = Number(today.has(t.id)) + Number(anytime.has(t.id)) + Number(upcoming.has(t.id));
      expect([t.id, n]).toEqual([t.id, t.id === 'pinnedFuture' ? 2 : 1]);
    }
  });

  it('isPinnedToday / isForToday', () => {
    const byId = (id: string) => tasks.find((t) => t.id === id)!;
    expect(isPinnedToday(byId('dayPin'), TODAY)).toBe(true);
    expect(isPinnedToday(byId('lapsedPin'), TODAY)).toBe(false);
    expect(isPinnedToday(byId('pinnedFuture'), TODAY)).toBe(true);
    expect(isForToday(byId('donePinned'), TODAY)).toBe(false);
    expect(isForToday(byId('undated'), TODAY)).toBe(false);
    expect(isForToday(byId('today'), TODAY)).toBe(true);
  });

  it('upcoming: future dated open tasks, soonest first', () => {
    expect(selectUpcomingTasks(s, TODAY).map((t) => t.id)).toEqual(['soon', 'future', 'pinnedFuture', 'goalOpen']);
  });

  it('open sorted by order, done newest first, overdue list', () => {
    expect(selectOpenTasks(s)[0].id).toBe('future');
    expect(selectDoneTasks(s).map((t) => t.id)).toEqual(['done2', 'done1', 'donePinned']);
    expect(selectOverdue(s, TODAY).map((t) => t.id)).toEqual(['overdue']);
  });

  it('goalProgress counts done/total', () => {
    expect(goalProgress(s, 'g')).toEqual({ done: 2, total: 3 });
    expect(goalProgress(s, 'none')).toEqual({ done: 0, total: 0 });
  });

  it('next up prefers a pinned task', () => {
    expect(selectNextUp(s, TODAY)?.id).toBe('pinnedFuture');
    expect(selectNextUp({ tasks: [tasks[0], tasks[2]] }, TODAY)?.id).toBe('overdue');
    expect(selectNextUp({ tasks: [] }, TODAY)).toBeNull();
    // Nothing for today: fall back to the first Anytime task so one-tap completion stays on offer.
    expect(selectNextUp({ tasks: [tasks[0], tasks[3]] }, TODAY)?.id).toBe('undated');
  });

  it('goal readiness: active, at least one step, all steps done', () => {
    const goal = (id: string, status: 'active' | 'complete' = 'active') => ({ id, title: id, notes: '', landmarkId: 'l', islandId: 'sprout-cove' as const, status, createdAt: 0, completedAt: null, rewardClaimed: false });
    const st = {
      goals: [goal('empty'), goal('partial'), goal('ready'), goal('built', 'complete')],
      tasks: [
        makeTask({ id: 'p1', goalId: 'partial', status: 'done' }),
        makeTask({ id: 'p2', goalId: 'partial' }),
        makeTask({ id: 'r1', goalId: 'ready', status: 'done' }),
        makeTask({ id: 'b1', goalId: 'built', status: 'done' })
      ]
    };
    expect(isGoalReady(st, 'empty')).toBe(false);
    expect(isGoalReady(st, 'partial')).toBe(false);
    expect(isGoalReady(st, 'ready')).toBe(true);
    expect(isGoalReady(st, 'built')).toBe(false);
    expect(isGoalReady(st, 'nope')).toBe(false);
    expect(selectReadyGoals(st).map((g) => g.id)).toEqual(['ready']);
  });

  it('stats from day/category counts', () => {
    const stats = selectStats(
      {
        dailyCounts: { [TODAY]: 3, '2024-03-08': 2, '2024-03-04': 1, '2024-01-01': 4 },
        categoryCounts: { ...emptyCategoryCounts(), work: 5 },
        goals: [
          { id: 'g', title: 'G', notes: '', landmarkId: 'l', islandId: 'sprout-cove', status: 'complete', createdAt: 0, completedAt: 1, rewardClaimed: true },
          { id: 'h', title: 'H', notes: '', landmarkId: 'l', islandId: 'sprout-cove', status: 'active', createdAt: 0, completedAt: null, rewardClaimed: false }
        ],
        streak: { ...freshStreak(), current: 2, best: 7 }
      },
      TODAY
    );
    expect(stats).toMatchObject({ today: 3, week: 6, allTime: 10, goalsCompleted: 1, bestStreak: 7, currentStreak: 2 });
    expect(stats.byCategory.work).toBe(5);
    expect(stats.byCategory.home).toBe(0);
    expect(tasksCompletedOn({ dailyCounts: { [TODAY]: 3 } }, TODAY)).toBe(3);
  });
});
