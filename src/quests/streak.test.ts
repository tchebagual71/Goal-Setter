import { addDays } from '../core/time';
import { deriveStreak, freshStreak } from './streak';

const D0 = '2024-03-01';
const day = (n: number) => addDays(D0, n);
const days = (...ns: number[]) => ns.map(day);
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => day(from + i));

describe('deriveStreak', () => {
  it('fresh start: no activity, one grace banked', () => {
    expect(deriveStreak([], D0)).toEqual(freshStreak());
    expect(freshStreak().graceAvailable).toBe(1);
  });

  it('counts consecutive active days', () => {
    const s = deriveStreak(days(0, 1, 2), day(2));
    expect(s).toMatchObject({ current: 3, best: 3, lastActiveDay: day(2), graceAvailable: 1, usedGraceToday: false });
  });

  it('stays alive when today is not active yet but yesterday was', () => {
    expect(deriveStreak(days(0, 1, 2), day(3)).current).toBe(3);
  });

  it('a single missed day consumes the grace and continues', () => {
    const s = deriveStreak(days(0, 1, 3), day(3));
    expect(s).toMatchObject({ current: 3, graceAvailable: 0, usedGraceToday: true });
  });

  it('stays alive two days after the last activity while grace is banked', () => {
    expect(deriveStreak(days(0, 1), day(3)).current).toBe(2);
    // without grace it lapses
    expect(deriveStreak(days(0, 1, 3, 4), day(6)).current).toBe(0);
  });

  it('a second miss without grace is a fresh start (grace refilled)', () => {
    const s = deriveStreak(days(0, 2, 4), day(4));
    expect(s).toMatchObject({ current: 1, best: 2, graceAvailable: 1 });
  });

  it('missing two days in a row restarts at 1', () => {
    expect(deriveStreak(days(0, 1, 2, 5), day(5))).toMatchObject({ current: 1, best: 3 });
  });

  it('grace refills after 7 consecutive active days', () => {
    // use grace on day 2 (miss day 1), then 7 consecutive days 2..8 -> refill
    const active = [day(0), ...range(2, 8)];
    const s = deriveStreak(active, day(8));
    expect(s.graceAvailable).toBe(1);
    expect(s.current).toBe(8);
    // only 6 consecutive after using grace: still empty
    expect(deriveStreak([day(0), ...range(2, 7)], day(7)).graceAvailable).toBe(0);
  });

  it('refilled grace can bridge another miss', () => {
    const active = [day(0), ...range(2, 8), day(10)];
    expect(deriveStreak(active, day(10))).toMatchObject({ current: 9, graceAvailable: 0, usedGraceToday: true });
  });

  it('grace never banks more than 1', () => {
    expect(deriveStreak(range(0, 20), day(20)).graceAvailable).toBe(1);
  });

  it('lapsed streak reports 0 current but keeps best and last day', () => {
    const s = deriveStreak(days(0, 1, 2, 3), day(10));
    expect(s).toMatchObject({ current: 0, best: 4, lastActiveDay: day(3) });
  });

  it('ignores duplicates and future days', () => {
    expect(deriveStreak([day(0), day(0), day(1), day(9)], day(1)).current).toBe(2);
  });

  it('undo exactness: removing today restores the previous derived state', () => {
    const before = deriveStreak(days(0, 1, 2), day(3));
    const after = deriveStreak(days(0, 1, 2, 3), day(3));
    expect(after.current).toBe(4);
    expect(deriveStreak(days(0, 1, 2), day(3))).toEqual(before);
  });
});
