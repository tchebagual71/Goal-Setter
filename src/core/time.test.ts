import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isValidDayKey, seasonOf, weekdayOf } from './time';

describe('time utils', () => {
  it('adds days across month and DST boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('computes days between', () => {
    expect(daysBetween('2026-12-20', '2026-12-25')).toBe(5);
    expect(daysBetween('2026-12-25', '2026-12-20')).toBe(-5);
  });
  it('validates day keys and weekdays', () => {
    expect(isValidDayKey('2026-02-30')).toBe(false);
    expect(isValidDayKey('2026-02-28')).toBe(true);
    expect(weekdayOf('2026-12-21')).toBe(1);
  });
  it('maps seasons per hemisphere', () => {
    const dec = new Date(2026, 11, 21).getTime();
    expect(seasonOf(dec, 'north')).toBe('winter');
    expect(seasonOf(dec, 'south')).toBe('summer');
  });
});
