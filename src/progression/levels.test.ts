import { describe, expect, it } from 'vitest';
import { levelForXp, MAX_XP, totalXpForLevel, xpToNext } from './levels';

describe('level curve', () => {
  it('matches adding up the steps one by one', () => {
    let total = 0;
    for (let level = 1; level <= 400; level++) {
      expect(totalXpForLevel(level)).toBe(total);
      expect(levelForXp(total)).toEqual({ level, into: 0, needed: xpToNext(level) });
      expect(levelForXp(total + 0.9)).toEqual({ level, into: 0, needed: xpToNext(level) });
      expect(levelForXp(total + xpToNext(level) - 1)).toEqual({ level, into: xpToNext(level) - 1, needed: xpToNext(level) });
      total += xpToNext(level);
    }
  });

  it('answers at once, with a bounded level, for absurd values', () => {
    const top = levelForXp(MAX_XP);
    for (const xp of [1e300, Number.MAX_VALUE, Infinity]) expect(levelForXp(xp)).toEqual(top);
    expect(top.level).toBeLessThan(10_000);
    for (const xp of [Number.NaN, -1, -Infinity]) expect(levelForXp(xp).level).toBe(1);
  });
});
