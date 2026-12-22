import { afterEach, describe, expect, it } from 'vitest';
import { celebrationIntensity, DEFAULT_JUICE_PREFS, sanitizeJuicePrefs, setCelebrationIntensity, useJuicePrefs } from './prefs';

afterEach(() => useJuicePrefs.setState({ ...DEFAULT_JUICE_PREFS }));

describe('juice prefs', () => {
  it('defaults to standard and only accepts known intensities', () => {
    expect(celebrationIntensity()).toBe('standard');
    setCelebrationIntensity('party');
    expect(celebrationIntensity()).toBe('party');
    setCelebrationIntensity('LOUD' as never);
    expect(celebrationIntensity()).toBe('party');
  });

  it('repairs anything unreadable from a save or an import', () => {
    expect(sanitizeJuicePrefs(null)).toEqual(DEFAULT_JUICE_PREFS);
    expect(sanitizeJuicePrefs('party')).toEqual(DEFAULT_JUICE_PREFS);
    expect(sanitizeJuicePrefs({ celebrationIntensity: 7 })).toEqual(DEFAULT_JUICE_PREFS);
    expect(sanitizeJuicePrefs({ celebrationIntensity: 'calm', extra: 1 })).toEqual({ celebrationIntensity: 'calm' });
  });
});
