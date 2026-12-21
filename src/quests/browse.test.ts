import type { CompletionRecord, Goal, Task } from '../core/types';
import {
  buildHeatMap,
  groupCompletionsByDay,
  heatLevel,
  normalizeSearch,
  pageHistory,
  searchCompletions,
  searchGoals,
  searchTasks,
  searchTerms,
  sortTasks,
  taskMatches,
  undoableCompletionIds
} from './browse';
import { makeTask } from './test-helpers';

function rec(id: string, taskId: string, dayKey: string, at: number, title = taskId): CompletionRecord {
  return { id, taskId, taskTitle: title, category: 'home', size: 'S', goalId: null, wasOverdue: false, at, dayKey, reward: { coins: 0, stars: 0, xp: 0, items: [], base: { coins: 0, stars: 0, xp: 0 }, bonuses: [], comboMultiplier: 1, tasksToday: 1, streakDays: 0, drop: null }, spawnedTaskId: null };
}

describe('search', () => {
  const tasks: Task[] = [
    makeTask({ id: 'a', title: 'Call the Dentist', notes: 'Ask about the crown' }),
    makeTask({ id: 'b', title: 'Groceries', subtasks: [{ id: 's1', title: 'Oat milk', done: false }, { id: 's2', title: 'Crème fraîche', done: true }] }),
    makeTask({ id: 'c', title: 'Café with Zoë', notes: '' }),
    makeTask({ id: 'd', title: 'Dental floss', status: 'done' })
  ];

  it('normalizes case, accents and spacing', () => {
    expect(normalizeSearch('  Café   RUN ')).toBe('cafe run');
    expect(searchTerms('  ')).toEqual([]);
    expect(searchTerms('Oat  Milk')).toEqual(['oat', 'milk']);
  });

  it('matches title, notes and subtasks; every word must be found', () => {
    const ids = (q: string) => searchTasks(tasks, q).map((t) => t.id);
    expect(ids('dent')).toEqual(['a', 'd']);
    expect(ids('CROWN')).toEqual(['a']);
    expect(ids('milk')).toEqual(['b']);
    expect(ids('creme')).toEqual(['b']);
    expect(ids('cafe zoe')).toEqual(['c']);
    expect(ids('call crown')).toEqual(['a']);
    expect(ids('call milk')).toEqual([]);
    expect(ids('')).toEqual(['a', 'b', 'c', 'd']);
    expect(searchTasks(tasks, '   ')).toBe(tasks);
    expect(taskMatches(tasks[0], 'dentist')).toBe(true);
    expect(taskMatches(tasks[0], 'zzz')).toBe(false);
  });

  it('searches history by recorded title, and by notes / subtasks of tasks that still exist', () => {
    const completions = [rec('c1', 'b', '2024-03-01', 1, 'Groceries'), rec('c2', 'gone', '2024-03-02', 2, 'Old dentist visit'), rec('c3', 'a', '2024-03-03', 3, 'Call the Dentist')];
    const byId = new Map(tasks.map((t) => [t.id, t]));
    expect(searchCompletions(completions, 'dentist', byId).map((c) => c.id)).toEqual(['c2', 'c3']);
    expect(searchCompletions(completions, 'oat', byId).map((c) => c.id)).toEqual(['c1']);
    expect(searchCompletions(completions, 'oat').map((c) => c.id)).toEqual([]);
    expect(searchCompletions(completions, '')).toBe(completions);
  });

  it('finds goals by their own text or by a step', () => {
    const goals = [
      { id: 'g1', title: 'Garden', notes: 'raised beds' },
      { id: 'g2', title: 'Learn piano', notes: '' }
    ] as Goal[];
    const steps = [makeTask({ id: 's', title: 'Buy sheet music', goalId: 'g2' })];
    expect(searchGoals(goals, steps, 'beds').map((g) => g.id)).toEqual(['g1']);
    expect(searchGoals(goals, steps, 'sheet').map((g) => g.id)).toEqual(['g2']);
    expect(searchGoals(goals, steps, 'nope')).toEqual([]);
    expect(searchGoals(goals, steps, '')).toBe(goals);
  });
});

describe('sortTasks', () => {
  const list: Task[] = [
    makeTask({ id: 'm', size: 'M', createdAt: 3, order: 0 }),
    makeTask({ id: 'lateTimed', size: 'L', createdAt: 1, order: 1, dueDate: '2024-03-06', dueTime: '10:00' }),
    makeTask({ id: 'soon', size: 'S', createdAt: 5, order: 2, dueDate: '2024-03-05' }),
    makeTask({ id: 'lateUntimed', size: 'S', createdAt: 2, order: 3, dueDate: '2024-03-06' }),
    makeTask({ id: 'lateEarly', size: 'M', createdAt: 4, order: 4, dueDate: '2024-03-06', dueTime: '07:00' })
  ];
  const ids = (l: Task[]) => l.map((t) => t.id);

  it('smart keeps the incoming order (same array)', () => {
    expect(sortTasks(list, 'smart')).toBe(list);
  });
  it('due: soonest first, time inside a day, undated last', () => {
    expect(ids(sortTasks(list, 'due'))).toEqual(['soon', 'lateEarly', 'lateTimed', 'lateUntimed', 'm']);
  });
  it('size: small first, stable inside a size', () => {
    expect(ids(sortTasks(list, 'size'))).toEqual(['soon', 'lateUntimed', 'm', 'lateEarly', 'lateTimed']);
  });
  it('newest: latest created first', () => {
    expect(ids(sortTasks(list, 'newest'))).toEqual(['soon', 'lateEarly', 'm', 'lateUntimed', 'lateTimed']);
  });
  it('never mutates the input', () => {
    const before = ids(list);
    sortTasks(list, 'due');
    sortTasks(list, 'size');
    sortTasks(list, 'newest');
    expect(ids(list)).toEqual(before);
  });
});

describe('history', () => {
  const completions = [
    rec('c1', 'a', '2024-03-01', 100),
    rec('c2', 'b', '2024-03-01', 200),
    rec('c3', 'c', '2024-03-03', 300),
    rec('c4', 'a', '2024-03-03', 400),
    rec('c5', 'd', '2024-03-02', 250)
  ];

  it('groups by day, newest day and newest completion first', () => {
    const days = groupCompletionsByDay(completions);
    expect(days.map((d) => [d.day, d.records.map((r) => r.id)])).toEqual([
      ['2024-03-03', ['c4', 'c3']],
      ['2024-03-02', ['c5']],
      ['2024-03-01', ['c2', 'c1']]
    ]);
    expect(groupCompletionsByDay([])).toEqual([]);
  });

  it('pages rows, cutting a day only when it has to, and keeps real day totals', () => {
    const days = groupCompletionsByDay(completions);
    const p3 = pageHistory(days, 3);
    expect(p3).toMatchObject({ shown: 3, total: 5 });
    expect(p3.days.map((d) => [d.day, d.records.length, d.total])).toEqual([
      ['2024-03-03', 2, 2],
      ['2024-03-02', 1, 1]
    ]);
    const p4 = pageHistory(days, 4);
    expect(p4.days.map((d) => [d.day, d.records.length, d.total])).toEqual([
      ['2024-03-03', 2, 2],
      ['2024-03-02', 1, 1],
      ['2024-03-01', 1, 2]
    ]);
    expect(pageHistory(days, 100)).toMatchObject({ shown: 5, total: 5 });
    expect(pageHistory([], 10)).toEqual({ days: [], shown: 0, total: 0 });
  });

  it('handles thousands of completions quickly and without a cap', () => {
    const many: CompletionRecord[] = [];
    for (let i = 0; i < 5000; i++) {
      const d = new Date(2020, 0, 1 + Math.floor(i / 4), 12);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      many.push(rec(`c${i}`, `t${i}`, key, d.getTime() + i));
    }
    const t0 = performance.now();
    const days = groupCompletionsByDay(many);
    const page = pageHistory(days, 60);
    const ms = performance.now() - t0;
    expect(days).toHaveLength(1250);
    expect(page).toMatchObject({ shown: 60, total: 5000 });
    expect(page.days).toHaveLength(15);
    expect(pageHistory(days, 5000).shown).toBe(5000);
    expect(ms).toBeLessThan(500);
  });

  it('only the latest completion of a still-done task can be undone', () => {
    const tasks = [makeTask({ id: 'a', status: 'done' }), makeTask({ id: 'b', status: 'open' }), makeTask({ id: 'c', status: 'done' })];
    expect([...undoableCompletionIds(completions, tasks)].sort()).toEqual(['c3', 'c4']);
  });
});

describe('heat-map', () => {
  const TODAY = '2024-03-06'; // Wednesday

  it('covers 12 Sunday-to-Saturday weeks ending with this week', () => {
    const map = buildHeatMap({}, TODAY);
    expect(map.weeks).toHaveLength(12);
    expect(map.weeks.every((w) => w.length === 7)).toBe(true);
    expect(map.weeks[0][0].day).toBe('2023-12-17');
    expect(map.weeks[11][0].day).toBe('2024-03-03');
    expect(map.weeks[11][6].day).toBe('2024-03-09');
    expect(map.weeks[11].map((c) => c.future)).toEqual([false, false, false, false, true, true, true]);
    expect(map.weeks[11].map((c) => c.today)).toEqual([false, false, false, true, false, false, false]);
    expect(map).toMatchObject({ total: 0, activeDays: 0, max: 0 });
  });

  it('counts only the shown, non-future days and buckets levels against the busiest day', () => {
    const map = buildHeatMap({ '2024-03-06': 8, '2024-03-05': 1, '2024-03-04': 4, '2024-03-08': 9, '2023-01-01': 50, '2024-02-29': 2.9, '2024-02-28': -3 }, TODAY);
    const cell = (day: string) => map.weeks.flat().find((c) => c.day === day);
    expect(map).toMatchObject({ total: 15, activeDays: 4, max: 8 });
    expect(cell('2024-03-06')).toMatchObject({ count: 8, level: 4, today: true });
    expect(cell('2024-03-05')).toMatchObject({ count: 1, level: 1 });
    expect(cell('2024-03-04')).toMatchObject({ count: 4, level: 2 });
    expect(cell('2024-03-08')).toMatchObject({ count: 0, level: 0, future: true });
    expect(cell('2024-02-29')).toMatchObject({ count: 2, level: 1 });
    expect(cell('2024-02-28')).toMatchObject({ count: 0, level: 0 });
  });

  it('heatLevel: any activity is at least 1; small maxima map one to one', () => {
    expect(heatLevel(0, 10)).toBe(0);
    expect(heatLevel(1, 100)).toBe(1);
    expect(heatLevel(100, 100)).toBe(4);
    expect(heatLevel(51, 100)).toBe(3);
    expect(heatLevel(2, 3)).toBe(2);
    expect(heatLevel(3, 3)).toBe(3);
    expect(heatLevel(1, 1)).toBe(1);
    expect(heatLevel(5, 0)).toBe(0);
  });
});
