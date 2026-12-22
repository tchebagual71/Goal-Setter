/** The two gentle limits end to end (quests + the progression wallet): once-a-day repeats, stars resting, exact undo. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { __resetSaveSystemForTests, resetGame } from '../core/save';
import { addDays, dayKeyToMs, setFrozenTime } from '../core/time';
import type { CompletionRecord } from '../core/types';
import { initProgression, useProgress } from '../progression';
import { setProgressionRng } from '../progression/store';
import { hydrateQuests, serializeQuests, setDropTableSource, setQuestsRng, useQuests } from './store';

const DAY = '2026-03-04';
const setDay = (key: string) => setFrozenTime(dayKeyToMs(key) + 12 * 3600_000);
const q = () => useQuests.getState();
const wallet = () => {
  const { coins, stars, xp, level, completionsSinceGift, inventory } = useProgress.getState();
  return { coins, stars, xp, level, completionsSinceGift, inventory: { ...inventory } };
};
const pay = (r: CompletionRecord | null) => r && { coins: r.reward.coins, stars: r.reward.stars, xp: r.reward.xp };
const ZERO = { coins: 0, stars: 0, xp: 0 };
const spawnOf = (r: CompletionRecord | null) => r!.spawnedTaskId!;

beforeAll(() => initProgression());
beforeEach(async () => {
  setDay(DAY);
  await resetGame();
  setQuestsRng(() => 0.99);
  setProgressionRng(() => 0.99);
  setDropTableSource(() => []);
});
afterEach(() => {
  setQuestsRng(null);
  setProgressionRng(null);
  setDropTableSource(null);
});
afterAll(() => {
  __resetSaveSystemForTests();
  setFrozenTime(null);
});

const daily = () => q().addTask({ title: 'Meditate', dueDate: DAY, recurrence: { kind: 'daily', interval: 1 } });

describe('a recurring task pays once per calendar day', () => {
  it('the next occurrence done the same day is recorded but pays nothing, however long the chain', () => {
    const first = q().completeTask(daily().id);
    expect(pay(first)).toEqual({ coins: 30, stars: 2, xp: 20 });
    const before = wallet();
    const second = q().completeTask(spawnOf(first));
    const third = q().completeTask(spawnOf(second));
    expect(pay(second)).toEqual(ZERO);
    expect(pay(third)).toEqual(ZERO);
    expect({ ...wallet(), completionsSinceGift: 0 }).toEqual({ ...before, completionsSinceGift: 0 });
    // Still real history.
    expect(q().dailyCounts[DAY]).toBe(3);
    expect(q().completions).toHaveLength(3);
  });

  it('pays again the next day, and two different recurring tasks never affect each other', () => {
    const first = q().completeTask(daily().id);
    expect(q().completeTask(daily().id)!.reward.stars).toBe(1);
    setDay(addDays(DAY, 1));
    expect(pay(q().completeTask(spawnOf(first)))).toMatchObject({ stars: 2 });
  });

  it('repeats do not use up the combo or its stars', () => {
    const first = q().completeTask(daily().id);
    q().completeTask(spawnOf(q().completeTask(spawnOf(first))));
    // Four completions so far, one of them paid: this is the 2nd of the combo, then the 3rd with its star.
    expect(q().completeTask(q().addTask({ title: 'A' }).id)!.reward).toMatchObject({ tasksToday: 2, comboMultiplier: 1.1 });
    expect(q().completeTask(q().addTask({ title: 'B' }).id)!.reward).toMatchObject({ tasksToday: 3, stars: 2 });
  });

  it('undo is exact in any order, and undoing the paid one lets it pay again', () => {
    const start = wallet();
    const task = daily();
    const first = q().completeTask(task.id);
    const afterFirst = wallet();
    const second = q().completeTask(spawnOf(first));
    expect(q().uncompleteTask(second!.taskId)).toBe(true);
    expect(wallet()).toEqual(afterFirst);
    // Do the repeat again, then undo the paid occurrence first.
    const again = q().completeTask(second!.taskId);
    expect(pay(again)).toEqual(ZERO);
    q().uncompleteTask(task.id);
    expect(wallet()).toMatchObject({ coins: start.coins, stars: start.stars, xp: start.xp });
    expect(pay(q().completeTask(task.id))).toEqual({ coins: 30, stars: 2, xp: 20 });
    q().uncompleteTask(task.id);
    q().uncompleteTask(again!.taskId);
    expect(wallet()).toEqual(start);
    expect(q().dailyCounts[DAY]).toBeUndefined();
  });

  it('survives a save and reload', () => {
    const first = q().completeTask(daily().id);
    hydrateQuests(JSON.parse(JSON.stringify(serializeQuests())));
    expect(pay(q().completeTask(spawnOf(first)))).toEqual(ZERO);
  });
});

describe('stars rest after 15 completions', () => {
  it('coins and XP keep coming, stars stop at 15, and every undo is exact', () => {
    const walk = [wallet()];
    const ids: string[] = [];
    for (let i = 0; i < 18; i++) {
      const t = q().addTask({ title: `T${i}` });
      ids.push(t.id);
      const r = q().completeTask(t.id)!;
      if (i < 15) expect(r.reward.stars).toBeGreaterThan(0);
      else expect(pay(r)).toEqual({ coins: 15, stars: 0, xp: 15 });
      walk.push(wallet());
    }
    for (let i = 17; i >= 0; i--) {
      q().uncompleteTask(ids[i]!);
      expect(wallet()).toEqual(walk[i]);
    }
  });

  it('undoing an early task later takes back what that task gave, not what it would give now', () => {
    const ids = Array.from({ length: 17 }, (_, i) => q().addTask({ title: `T${i}` }).id);
    const recs = ids.map((id) => q().completeTask(id)!);
    const before = wallet();
    q().uncompleteTask(ids[0]!);
    expect(wallet().stars).toBe(before.stars - recs[0]!.reward.stars);
    expect(wallet().coins).toBe(before.coins - recs[0]!.reward.coins);
  });

  it('a new day starts fresh', () => {
    for (let i = 0; i < 16; i++) q().completeTask(q().addTask({ title: `T${i}` }).id);
    setDay(addDays(DAY, 1));
    expect(q().completeTask(q().addTask({ title: 'Morning' }).id)!.reward.stars).toBe(2);
  });
});
