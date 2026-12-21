import { describe, expect, it } from 'vitest';
import { formatCompact, formatExact } from './hudFormat';

describe('formatCompact', () => {
  it('leaves numbers below 1,000 alone', () => {
    expect(formatCompact(0)).toBe('0');
    expect(formatCompact(7)).toBe('7');
    expect(formatCompact(999)).toBe('999');
  });

  it('abbreviates thousands with one decimal below 10k and none above', () => {
    expect(formatCompact(1000)).toBe('1k');
    expect(formatCompact(1044)).toBe('1k');
    expect(formatCompact(1200)).toBe('1.2k');
    expect(formatCompact(9999)).toBe('9.9k');
    expect(formatCompact(10_000)).toBe('10k');
    expect(formatCompact(12_550)).toBe('12k');
    expect(formatCompact(100_044)).toBe('100k');
    expect(formatCompact(999_999)).toBe('999k');
  });

  it('abbreviates millions and billions', () => {
    expect(formatCompact(1_000_000)).toBe('1M');
    expect(formatCompact(1_250_000)).toBe('1.2M');
    expect(formatCompact(45_900_000)).toBe('45M');
    expect(formatCompact(2_000_000_000)).toBe('2B');
    expect(formatCompact(5e13)).toBe('999B+');
  });

  it('never rounds up past what the player has', () => {
    expect(formatCompact(1999)).toBe('1.9k');
    expect(formatCompact(99_999)).toBe('99k');
    expect(formatCompact(999_950)).toBe('999k');
  });

  it('stays within 4 characters for anything a wallet can hold', () => {
    for (const n of [0, 5, 42, 999, 1000, 1001, 1234, 9999, 10_000, 54_321, 100_044, 999_999, 1_000_000, 9_876_543, 123_456_789, 999_999_999, 1e9, 9.9e10]) {
      expect(formatCompact(n).length, String(n)).toBeLessThanOrEqual(4);
    }
  });

  it('is safe for odd input', () => {
    expect(formatCompact(-5)).toBe('0');
    expect(formatCompact(12.9)).toBe('12');
    expect(formatCompact(Number.NaN)).toBe('0');
    expect(formatCompact(Number.POSITIVE_INFINITY)).toBe('0');
  });
});

describe('formatExact', () => {
  it('writes the full value with thousands separators', () => {
    expect(formatExact(0)).toBe('0');
    expect(formatExact(999)).toBe('999');
    expect(formatExact(1000)).toBe('1,000');
    expect(formatExact(100_044)).toBe('100,044');
    expect(formatExact(1_234_567)).toBe('1,234,567');
  });
});
