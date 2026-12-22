import { describe, expect, it, vi } from 'vitest';
import { mulberry32 } from '../core/rng';
import { comboMultiplier, computeReward, dropChanceFor, GOAL_COMPLETE_REWARD, isUnpaidRepeat, pickDrop, type RewardContext } from './rewards';
import { makeItem, makeTask, scriptedRng } from './test-helpers';

const NO_DROP = scriptedRng([0.99]);

function ctx(over: Partial<RewardContext> = {}): RewardContext {
  return {
    task: makeTask(),
    tasksTodayBefore: 1,
    streakDaysAfter: 1,
    isFirstOfDay: false,
    wasOverdue: false,
    completedSubtasks: 0,
    dropTable: [],
    ...over
  };
}

describe('computeReward — base', () => {
  it.each([
    ['S', 10, 1, 10],
    ['M', 25, 2, 25],
    ['L', 50, 3, 50]
  ] as const)('size %s gives base %i coins, %i stars, %i xp with no bonuses', (size, coins, stars, xp) => {
    const r = computeReward(ctx({ task: makeTask({ size }), tasksTodayBefore: 0, isFirstOfDay: false }), NO_DROP);
    expect(r.base).toEqual({ coins, stars, xp });
    expect(r.coins).toBe(coins);
    expect(r.stars).toBe(stars);
    expect(r.xp).toBe(xp);
    expect(r.bonuses).toEqual([]);
    expect(r.comboMultiplier).toBe(1);
  });
});

describe('computeReward — stars rest after 15', () => {
  const nth = (n: number, over: Partial<RewardContext> = {}) => computeReward(ctx({ task: makeTask({ size: 'M' }), tasksTodayBefore: n - 1, ...over }), NO_DROP);

  it('the 15th task still earns stars; from the 16th on only the stars change', () => {
    expect(nth(15)).toMatchObject({ coins: 38, stars: 2, xp: 38 });
    expect(nth(16)).toMatchObject({ coins: 38, stars: 0, xp: 38, comboMultiplier: 1.5, tasksToday: 16 });
    expect(nth(40)).toMatchObject({ coins: 38, stars: 0, xp: 38 });
  });

  it('says so once, on the 16th, with a line that costs nothing', () => {
    const line = (n: number) => nth(n).bonuses.filter((b) => b.label === 'Big day! Stars are resting');
    expect(line(15)).toEqual([]);
    expect(line(16)).toEqual([{ kind: 'combo', label: 'Big day! Stars are resting', coins: 0, stars: 0, xp: 0 }]);
    expect(line(17)).toEqual([]);
  });

  it('other bonuses and drops carry on', () => {
    const r = computeReward(
      ctx({ task: makeTask({ goalId: 'g' }), tasksTodayBefore: 20, wasOverdue: true, completedSubtasks: 2, dropTable: [makeItem('decor_a', 'common')] }),
      scriptedRng([0])
    );
    expect(r).toMatchObject({ coins: 15 + 10 + 4 + 5, stars: 0, xp: 15 + 5 + 5, items: ['decor_a'] });
  });

  it('a same-day repeat pays nothing, rolls nothing and does not move the combo', () => {
    const rng = vi.fn(() => 0);
    const r = computeReward(ctx({ repeatToday: true, tasksTodayBefore: 2, wasOverdue: true, dropTable: [makeItem('decor_a', 'common')] }), rng);
    expect(r).toMatchObject({ coins: 0, stars: 0, xp: 0, items: [], drop: null, comboMultiplier: 1, tasksToday: 2 });
    expect(rng).not.toHaveBeenCalled();
    expect(isUnpaidRepeat(r)).toBe(true);
    expect(isUnpaidRepeat(nth(30))).toBe(false);
  });
});

describe('computeReward — bonuses', () => {
  it('first task of the day: +20 coins, +1 star, +10 xp', () => {
    const r = computeReward(ctx({ tasksTodayBefore: 0, isFirstOfDay: true }), NO_DROP);
    const b = r.bonuses.find((x) => x.kind === 'firstOfDay');
    expect(b).toEqual({ kind: 'firstOfDay', label: 'First task today!', coins: 20, stars: 1, xp: 10 });
    expect(r.coins).toBe(30);
    expect(r.stars).toBe(2);
    expect(r.xp).toBe(20);
  });

  it('combo multiplies base coins and xp and rounds to integers', () => {
    // 2nd task, M size: 25 * 1.1 = 27.5 -> 28
    const r = computeReward(ctx({ task: makeTask({ size: 'M' }), tasksTodayBefore: 1 }), NO_DROP);
    expect(r.comboMultiplier).toBe(1.1);
    const combo = r.bonuses.find((b) => b.kind === 'combo');
    expect(combo?.label).toBe('Combo x1.1');
    expect(r.coins).toBe(28);
    expect(r.xp).toBe(28);
    expect(Number.isInteger(r.coins) && Number.isInteger(r.xp)).toBe(true);
  });

  it('combo is capped at x1.5', () => {
    expect(comboMultiplier(1)).toBe(1);
    expect(comboMultiplier(3)).toBe(1.2);
    expect(comboMultiplier(6)).toBe(1.5);
    expect(comboMultiplier(20)).toBe(1.5);
    const r = computeReward(ctx({ task: makeTask({ size: 'L' }), tasksTodayBefore: 9 }), NO_DROP);
    expect(r.coins).toBe(75);
    expect(r.xp).toBe(75);
    expect(r.tasksToday).toBe(10);
  });

  it('3rd and 5th tasks of a day give a combo star, 4th does not', () => {
    const star = (before: number) => computeReward(ctx({ tasksTodayBefore: before }), NO_DROP).bonuses.some((b) => b.label === 'Combo star!');
    expect(star(2)).toBe(true);
    expect(star(3)).toBe(false);
    expect(star(4)).toBe(true);
    expect(star(5)).toBe(false);
    expect(computeReward(ctx({ tasksTodayBefore: 2 }), NO_DROP).stars).toBe(2);
  });

  it('streak coins only on the first task of the day with streak >= 2, capped at 30', () => {
    const first = (streak: number) => computeReward(ctx({ tasksTodayBefore: 0, isFirstOfDay: true, streakDaysAfter: streak }), NO_DROP);
    expect(first(1).bonuses.some((b) => b.kind === 'streak')).toBe(false);
    const s3 = first(3).bonuses.find((b) => b.kind === 'streak');
    expect(s3).toMatchObject({ coins: 6, label: '3-day streak!' });
    expect(first(40).bonuses.find((b) => b.kind === 'streak')?.coins).toBe(30);
    const notFirst = computeReward(ctx({ tasksTodayBefore: 1, streakDaysAfter: 5 }), NO_DROP);
    expect(notFirst.bonuses.some((b) => b.kind === 'streak')).toBe(false);
  });

  it('overdue cleared: +10 coins +5 xp with friendly label', () => {
    const r = computeReward(ctx({ tasksTodayBefore: 0, wasOverdue: true }), NO_DROP);
    expect(r.bonuses).toContainEqual({ kind: 'overdueCleared', label: 'Better late than great!', coins: 10, stars: 0, xp: 5 });
    expect(r.coins).toBe(20);
    expect(r.xp).toBe(15);
  });

  it('subtasks: +2 coins each, max +10', () => {
    const sub = (n: number) => computeReward(ctx({ tasksTodayBefore: 0, completedSubtasks: n }), NO_DROP).bonuses.find((b) => b.kind === 'subtasks');
    expect(sub(0)).toBeUndefined();
    expect(sub(1)?.coins).toBe(2);
    expect(sub(3)?.coins).toBe(6);
    expect(sub(9)?.coins).toBe(10);
  });

  it('goal step: +5 coins +5 xp', () => {
    const r = computeReward(ctx({ tasksTodayBefore: 0, task: makeTask({ goalId: 'g1' }) }), NO_DROP);
    expect(r.bonuses).toContainEqual({ kind: 'goalStep', label: 'Goal step!', coins: 5, stars: 0, xp: 5 });
  });

  it('everything stacks: totals equal base*combo + bonuses', () => {
    const r = computeReward(
      ctx({
        task: makeTask({ size: 'M', goalId: 'g' }),
        tasksTodayBefore: 2,
        isFirstOfDay: false,
        wasOverdue: true,
        completedSubtasks: 2,
        streakDaysAfter: 4
      }),
      NO_DROP
    );
    // base 25 * 1.2 = 30 (+5 combo) | +10 overdue | +4 subtasks | +5 goal step
    expect(r.coins).toBe(25 + 5 + 10 + 4 + 5);
    expect(r.stars).toBe(2 + 1);
    expect(r.xp).toBe(25 + 5 + 5 + 5);
    const sum = r.bonuses.reduce((a, b) => a + b.coins, r.base.coins);
    expect(sum).toBe(r.coins);
    expect(r.streakDays).toBe(4);
  });

  it('goal complete reward constant', () => {
    expect(GOAL_COMPLETE_REWARD).toMatchObject({ coins: 100, stars: 5, xp: 100, items: [] });
  });
});

describe('computeReward — drops', () => {
  const table = [makeItem('c1', 'common'), makeItem('c2', 'common'), makeItem('r1', 'rare'), makeItem('l1', 'legendary')];

  it('drop chances by size with first-of-day boost', () => {
    expect(dropChanceFor('S', false)).toBeCloseTo(0.06);
    expect(dropChanceFor('M', false)).toBeCloseTo(0.12);
    expect(dropChanceFor('L', false)).toBeCloseTo(0.2);
    expect(dropChanceFor('S', true)).toBeCloseTo(0.11);
  });

  it('rolls below the chance drop an item and include it in items', () => {
    // roll 0.05 < 0.06 hits; rarity 0.1*100=10 -> common; item index 0.6*2 -> c2
    const r = computeReward(ctx({ dropTable: table }), scriptedRng([0.05, 0.1, 0.6]));
    expect(r.drop).toEqual({ itemId: 'c2', rarity: 'common' });
    expect(r.items).toEqual(['c2']);
  });

  it('rolls above the chance give no drop', () => {
    const r = computeReward(ctx({ dropTable: table }), scriptedRng([0.07]));
    expect(r.drop).toBeNull();
    expect(r.items).toEqual([]);
  });

  it('first-of-day boost turns a miss into a hit', () => {
    const r = computeReward(ctx({ dropTable: table, isFirstOfDay: true, tasksTodayBefore: 0 }), scriptedRng([0.1, 0.0, 0.0]));
    expect(r.drop?.rarity).toBe('common');
  });

  it('falls back to the nearest available rarity', () => {
    // rarity roll 0.85 -> cumulative 50,80,94 -> 'rare' at 85; table without rare: neighbours uncommon(none)/epic(none) -> common/legendary tie -> common
    const noRare = [makeItem('c1', 'common'), makeItem('l1', 'legendary')];
    expect(pickDrop(noRare, scriptedRng([0.85, 0]))).toEqual({ itemId: 'c1', rarity: 'common' });
    // epic roll (0.96) with only legendary + common: legendary is nearer
    expect(pickDrop(noRare, scriptedRng([0.96, 0]))).toEqual({ itemId: 'l1', rarity: 'legendary' });
  });

  it('empty drop table never drops and does not throw', () => {
    const r = computeReward(ctx({ dropTable: [] }), scriptedRng([0]));
    expect(r.drop).toBeNull();
    expect(pickDrop([], scriptedRng([0]))).toBeNull();
  });

  it('seeded drop rate is close to the configured chance', () => {
    const rng = mulberry32(1234);
    let hits = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) if (computeReward(ctx({ task: makeTask({ size: 'L' }), dropTable: table }), rng).drop) hits++;
    expect(hits / n).toBeGreaterThan(0.18);
    expect(hits / n).toBeLessThan(0.22);
  });
});
