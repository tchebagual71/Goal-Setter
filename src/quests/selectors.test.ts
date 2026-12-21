import { freshStreak } from './streak';
import {
  emptyCategoryCounts,
  goalProgress,
  isOverdue,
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
  makeTask({ id: 'goalOpen', goalId: 'g', dueDate: '2024-05-01', order: 7 })
];
const s = { tasks };

describe('selectors', () => {
  it('isOverdue only for open tasks with a past due date', () => {
    expect(isOverdue(tasks[2], TODAY)).toBe(true);
    expect(isOverdue(tasks[1], TODAY)).toBe(false);
    expect(isOverdue(tasks[7], TODAY)).toBe(false);
  });

  it('today: overdue first, then pinned, then by order', () => {
    expect(selectTodayTasks(s, TODAY).map((t) => t.id)).toEqual(['overdue', 'pinnedFuture', 'today', 'undated']);
  });

  it('upcoming: future dated open tasks, soonest first', () => {
    expect(selectUpcomingTasks(s, TODAY).map((t) => t.id)).toEqual(['soon', 'future', 'pinnedFuture', 'goalOpen']);
  });

  it('open sorted by order, done newest first, overdue list', () => {
    expect(selectOpenTasks(s)[0].id).toBe('future');
    expect(selectDoneTasks(s).map((t) => t.id)).toEqual(['done2', 'done1']);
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
