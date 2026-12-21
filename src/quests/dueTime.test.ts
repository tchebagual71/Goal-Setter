import { bus } from '../core/events';
import { addDays, dayKeyToMs, setFrozenTime } from '../core/time';
import type { Task } from '../core/types';
import { cleanDueTime, compareDueTime, describeDue, dueAtMs, dueLabel, dueTimeMinutes, formatDueTime, isValidDueTime } from './dueTime';
import { describeRecurrence, hasNextOccurrence, nextOccurrenceDue } from './recurrence';
import { parseQuestsData, parseTask } from './sanitize';
import { isOverdue, selectTodayTasks, selectUpcomingTasks } from './selectors';
import { hydrateQuests, resetQuests, serializeQuests, setDropTableSource, setQuestsRng, useQuests } from './store';
import { makeTask, scriptedRng } from './test-helpers';

const DAY = '2024-03-04'; // Monday
const setDay = (key: string, hour = 12) => setFrozenTime(dayKeyToMs(key) + hour * 3600_000);
const q = () => useQuests.getState();

beforeEach(() => {
  resetQuests();
  setDay(DAY);
  setQuestsRng(scriptedRng([0.99]));
  setDropTableSource(() => []);
});
afterEach(() => {
  setFrozenTime(null);
  setQuestsRng(null);
  setDropTableSource(null);
});

describe('due time helpers', () => {
  it('validates and normalizes HH:MM', () => {
    expect(isValidDueTime('15:00')).toBe(true);
    expect(isValidDueTime('00:00')).toBe(true);
    expect(isValidDueTime('23:59')).toBe(true);
    for (const bad of ['24:00', '9:00', '12:60', '3pm', '', null, undefined, 900, '15:00:00']) expect(isValidDueTime(bad)).toBe(false);
    expect(cleanDueTime('9:05')).toBe('09:05');
    expect(cleanDueTime('15:00:00')).toBe('15:00');
    expect(cleanDueTime(' 07:30 ')).toBe('07:30');
    expect(cleanDueTime('25:00')).toBeUndefined();
    expect(cleanDueTime('noon')).toBeUndefined();
    expect(cleanDueTime(null)).toBeUndefined();
  });

  it('formats like the HUD clock', () => {
    expect(formatDueTime('15:00')).toBe('3:00 pm');
    expect(formatDueTime('00:05')).toBe('12:05 am');
    expect(formatDueTime('12:00')).toBe('12:00 pm');
    expect(formatDueTime('09:30')).toBe('9:30 am');
    expect(formatDueTime(undefined)).toBe('');
    expect(formatDueTime('bogus')).toBe('');
    expect(dueTimeMinutes('15:30')).toBe(930);
    expect(dueTimeMinutes(null)).toBeNull();
  });

  it('labels a due date with its time', () => {
    expect(dueLabel(DAY, '15:00', DAY)).toBe('Today · 3:00 pm');
    expect(dueLabel(addDays(DAY, 1), undefined, DAY)).toBe('Tomorrow');
    expect(dueLabel(addDays(DAY, 3), '09:00', DAY)).toBe('In 3 days · 9:00 am');
    expect(describeDue(addDays(DAY, 1), '15:00', DAY)).toBe('Tomorrow · 3:00 pm');
    expect(describeDue(DAY, null, DAY)).toBe('Today');
    expect(describeDue('2024-03-08', null, DAY)).toBe('Fri, Mar 8');
    expect(describeDue('2025-06-02', '08:00', DAY)).toBe('Mon, Jun 2, 2025 · 8:00 am');
  });

  it('dueAtMs is the local moment (start of day without a time)', () => {
    expect(dueAtMs({ dueDate: DAY, dueTime: '15:30' })).toBe(new Date(2024, 2, 4, 15, 30).getTime());
    expect(dueAtMs({ dueDate: DAY })).toBe(new Date(2024, 2, 4).getTime());
    expect(dueAtMs({ dueDate: null, dueTime: '15:30' })).toBeNull();
  });

  it('compareDueTime: timed first in clock order, untimed after', () => {
    const list = [{ dueTime: undefined }, { dueTime: '15:00' }, { dueTime: '08:00' }] as Pick<Task, 'dueTime'>[];
    expect([...list].sort(compareDueTime).map((t) => t.dueTime)).toEqual(['08:00', '15:00', undefined]);
  });
});

describe('due time in the store', () => {
  it('addTask keeps a valid time only together with a date', () => {
    expect(q().addTask({ title: 'A', dueDate: DAY, dueTime: '15:00' }).dueTime).toBe('15:00');
    expect(q().addTask({ title: 'B', dueDate: DAY, dueTime: '9:05' }).dueTime).toBe('09:05');
    expect('dueTime' in q().addTask({ title: 'C', dueTime: '15:00' })).toBe(false);
    expect('dueTime' in q().addTask({ title: 'D', dueDate: DAY, dueTime: 'soon' })).toBe(false);
    expect('dueTime' in q().addTask({ title: 'E', dueDate: DAY })).toBe(false);
  });

  it('updateTask sets, clears and drops the time with the date', () => {
    const t = q().addTask({ title: 'A', dueDate: DAY });
    const get = () => q().tasks.find((x) => x.id === t.id) as Task;
    q().updateTask(t.id, { dueTime: '18:30' });
    expect(get().dueTime).toBe('18:30');
    q().updateTask(t.id, { title: 'Renamed' });
    expect(get().dueTime).toBe('18:30');
    q().updateTask(t.id, { dueTime: null });
    expect('dueTime' in get()).toBe(false);
    q().updateTask(t.id, { dueTime: '18:30' });
    q().updateTask(t.id, { dueDate: addDays(DAY, 2) });
    expect(get().dueTime).toBe('18:30');
    q().updateTask(t.id, { dueDate: null });
    expect('dueTime' in get()).toBe(false);
    q().updateTask(t.id, { dueTime: '18:30' });
    expect('dueTime' in get()).toBe(false);
  });

  it('a time that has passed today is not overdue and earns no overdue bonus', () => {
    setDay(DAY, 18);
    const t = q().addTask({ title: 'Morning call', dueDate: DAY, dueTime: '09:00' });
    expect(isOverdue(q().tasks[0], DAY)).toBe(false);
    const rec = q().completeTask(t.id);
    expect(rec?.wasOverdue).toBe(false);
    expect(rec?.reward.bonuses.map((b) => b.kind)).not.toContain('overdueCleared');
  });

  it('orders by time within a day (Today and Upcoming), timed before untimed', () => {
    const tomorrow = addDays(DAY, 1);
    const mk = (id: string, over: Partial<Task>) => makeTask({ id, order: Number(id.slice(1)), ...over });
    const s = {
      tasks: [
        mk('t1', { dueDate: DAY }),
        mk('t2', { dueDate: DAY, dueTime: '17:00' }),
        mk('t3', { dueDate: DAY, dueTime: '08:30' }),
        mk('t4', { dueDate: tomorrow, dueTime: '20:00' }),
        mk('t5', { dueDate: tomorrow }),
        mk('t6', { dueDate: tomorrow, dueTime: '07:00' }),
        mk('t7', { dueDate: addDays(DAY, -1), dueTime: '23:00' })
      ]
    };
    expect(selectTodayTasks(s, DAY).map((t) => t.id)).toEqual(['t7', 't3', 't2', 't1']);
    expect(selectUpcomingTasks(s, DAY).map((t) => t.id)).toEqual(['t6', 't4', 't5']);
  });

  it('a recurring task carries its time to the next occurrence, and undo still removes the spawn', () => {
    const t = q().addTask({ title: 'Standup', dueDate: DAY, dueTime: '09:30', recurrence: { kind: 'daily', interval: 1 } });
    const rec = q().completeTask(t.id);
    const spawn = q().tasks.find((x) => x.id === rec?.spawnedTaskId);
    expect(spawn).toMatchObject({ dueDate: addDays(DAY, 1), dueTime: '09:30', status: 'open' });
    expect(q().uncompleteTask(t.id)).toBe(true);
    expect(q().tasks.map((x) => x.id)).toEqual([t.id]);
  });

  it('undo keeps a spawned occurrence whose time the player changed', () => {
    const t = q().addTask({ title: 'Standup', dueDate: DAY, dueTime: '09:30', recurrence: { kind: 'daily', interval: 1 } });
    const rec = q().completeTask(t.id);
    q().updateTask(rec!.spawnedTaskId!, { dueTime: '10:00' });
    q().uncompleteTask(t.id);
    expect(q().tasks).toHaveLength(2);
  });

  it('old saves without dueTime hydrate; bad times are dropped; round-trips', () => {
    const old = { id: 'a', title: 'Old', dueDate: DAY, status: 'open', createdAt: 1 };
    expect('dueTime' in (parseTask(old) as Task)).toBe(false);
    expect(parseTask({ ...old, dueTime: '15:00' })?.dueTime).toBe('15:00');
    expect('dueTime' in (parseTask({ ...old, dueTime: '99:99' }) as Task)).toBe(false);
    expect('dueTime' in (parseTask({ ...old, dueDate: null, dueTime: '15:00' }) as Task)).toBe(false);
    expect(parseQuestsData({ tasks: [old] }, 10).tasks).toHaveLength(1);

    q().addTask({ title: 'Timed', dueDate: DAY, dueTime: '15:00', recurrence: { kind: 'weekly', interval: 1, until: addDays(DAY, 30) } });
    const saved = JSON.parse(JSON.stringify(serializeQuests()));
    resetQuests();
    hydrateQuests(saved);
    expect(q().tasks[0]).toMatchObject({ dueTime: '15:00', recurrence: { kind: 'weekly', interval: 1, until: addDays(DAY, 30) } });
  });
});

describe('recurrence end date', () => {
  it('nextOccurrenceDue stops after `until` (inclusive)', () => {
    const rec = { kind: 'daily' as const, interval: 1, until: addDays(DAY, 1) };
    expect(nextOccurrenceDue({ recurrence: rec, dueDate: DAY }, DAY)).toBe(addDays(DAY, 1));
    expect(nextOccurrenceDue({ recurrence: rec, dueDate: addDays(DAY, 1) }, addDays(DAY, 1))).toBeNull();
    expect(hasNextOccurrence({ recurrence: rec, dueDate: DAY }, DAY)).toBe(true);
    expect(hasNextOccurrence({ recurrence: rec, dueDate: addDays(DAY, 1) }, addDays(DAY, 1))).toBe(false);
    expect(hasNextOccurrence({ recurrence: null, dueDate: DAY }, DAY)).toBe(false);
  });

  it('completing the last occurrence spawns nothing; undo is exact', () => {
    const t = q().addTask({ title: 'Course', dueDate: DAY, recurrence: { kind: 'weekly', interval: 1, until: addDays(DAY, 3) } });
    const rec = q().completeTask(t.id);
    expect(rec?.spawnedTaskId).toBeNull();
    expect(q().tasks).toHaveLength(1);
    expect(q().uncompleteTask(t.id)).toBe(true);
    expect(q().tasks[0]).toMatchObject({ status: 'open', recurrence: { until: addDays(DAY, 3) } });
  });

  it('the end date is carried by every occurrence and described', () => {
    const t = q().addTask({ title: 'Course', dueDate: DAY, recurrence: { kind: 'daily', interval: 1, until: '2024-03-08' } });
    const rec = q().completeTask(t.id);
    expect(q().tasks.find((x) => x.id === rec?.spawnedTaskId)?.recurrence?.until).toBe('2024-03-08');
    expect(describeRecurrence({ kind: 'daily', interval: 1, until: '2024-03-08' })).toBe('Every day until Mar 8');
    expect(describeRecurrence({ kind: 'daily', interval: 1 })).toBe('Every day');
  });

  it('an invalid end date is dropped', () => {
    const t = q().addTask({ title: 'X', recurrence: { kind: 'daily', interval: 1, until: 'someday' } });
    expect(t.recurrence).toEqual({ kind: 'daily', interval: 1 });
  });
});

describe('skip this time', () => {
  it('moves the same task to its next occurrence: no completion, no reward, no streak change', () => {
    const t = q().addTask({
      title: 'Water plants',
      dueDate: DAY,
      dueTime: '08:00',
      recurrence: { kind: 'daily', interval: 2 },
      subtasks: [{ title: 'Fill can', done: true }],
      pinnedDay: DAY
    });
    const events: string[] = [];
    const offs = (['task:updated', 'task:completed', 'streak:changed', 'reward:grant'] as const).map((e) => bus.on(e, () => events.push(e)));
    const streakBefore = q().streak;
    const before = q().skipOccurrence(t.id);
    offs.forEach((off) => off());

    expect(before).toMatchObject({ id: t.id, dueDate: DAY });
    expect(events).toEqual(['task:updated']);
    const cur = q().tasks[0];
    expect(q().tasks).toHaveLength(1);
    expect(cur).toMatchObject({ id: t.id, status: 'open', dueDate: addDays(DAY, 2), dueTime: '08:00' });
    expect(cur.subtasks.map((s) => s.done)).toEqual([false]);
    expect(cur.pinnedDay).toBeUndefined();
    expect(q().completions).toEqual([]);
    expect(q().dailyCounts).toEqual({});
    expect(q().streak).toEqual(streakBefore);
  });

  it('an overdue recurring task skips to the next day after today, and stops being overdue', () => {
    const t = q().addTask({ title: 'Daily', dueDate: addDays(DAY, -3), recurrence: { kind: 'daily', interval: 1 } });
    q().skipOccurrence(t.id);
    expect(q().tasks[0].dueDate).toBe(addDays(DAY, 1));
    expect(isOverdue(q().tasks[0], DAY)).toBe(false);
  });

  it('does not touch an existing streak', () => {
    const a = q().addTask({ title: 'A' });
    q().completeTask(a.id);
    setDay(addDays(DAY, 1));
    const b = q().addTask({ title: 'B' });
    q().completeTask(b.id);
    const streak = q().streak;
    const r = q().addTask({ title: 'R', dueDate: addDays(DAY, 1), recurrence: { kind: 'daily', interval: 1 } });
    q().skipOccurrence(r.id);
    expect(q().streak).toEqual(streak);
    expect(q().streak.current).toBe(2);
  });

  it('restoreTask puts it back exactly', () => {
    const t = q().addTask({ title: 'W', dueDate: DAY, recurrence: { kind: 'weekly', interval: 1 }, subtasks: [{ title: 's', done: true }], pinnedDay: DAY });
    const original = q().tasks[0];
    const before = q().skipOccurrence(t.id);
    expect(q().restoreTask(before as Task)).toBe(true);
    expect(q().tasks[0]).toEqual(original);
  });

  it('returns null for non-recurring, done or missing tasks and at the end of a series', () => {
    const plain = q().addTask({ title: 'Plain', dueDate: DAY });
    expect(q().skipOccurrence(plain.id)).toBeNull();
    expect(q().skipOccurrence('missing')).toBeNull();
    const last = q().addTask({ title: 'Last', dueDate: DAY, recurrence: { kind: 'daily', interval: 1, until: DAY } });
    expect(q().skipOccurrence(last.id)).toBeNull();
    expect(q().tasks.find((x) => x.id === last.id)?.dueDate).toBe(DAY);
    const done = q().addTask({ title: 'Done', recurrence: { kind: 'daily', interval: 1 } });
    q().completeTask(done.id);
    expect(q().skipOccurrence(done.id)).toBeNull();
  });

  it('keeps the goal link', () => {
    const g = q().addGoal({ title: 'G', landmarkId: 'lm', islandId: 'sprout-cove' });
    const t = q().addTask({ title: 'Step', goalId: g.id, dueDate: DAY, recurrence: { kind: 'daily', interval: 1 } });
    q().skipOccurrence(t.id);
    expect(q().tasks[0].goalId).toBe(g.id);
  });
});
