import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettings } from '../../core/settings';
import { __resetNativePlatformForTests, installNativePlatform } from '../../core/platform';
import type { Settings } from '../../core/types';
import { __resetHapticsForTests, haptic, HAPTIC_PATTERNS, hapticsEnabled, LIGHT_HAPTIC_GAP_MS, type HapticPattern } from './haptics';

const total = (p: number | number[]) => (typeof p === 'number' ? p : p.reduce((a, b) => a + b, 0));

function installVibrate(impl: (p: number | number[]) => boolean = () => true) {
  const vibrate = vi.fn(impl);
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true });
  return vibrate;
}

beforeEach(() => {
  __resetHapticsForTests();
  useSettings.getState().update({ haptics: true });
});

afterEach(() => {
  vi.restoreAllMocks();
  useSettings.getState().update({ haptics: true });
  Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true, writable: true });
});

describe('haptic patterns', () => {
  it('has light tick/select patterns and a short success', () => {
    expect(typeof HAPTIC_PATTERNS.tick).toBe('number');
    expect(typeof HAPTIC_PATTERNS.select).toBe('number');
    expect(HAPTIC_PATTERNS.tick as number).toBeLessThanOrEqual(10);
    expect(HAPTIC_PATTERNS.select as number).toBeLessThanOrEqual(20);
    expect(HAPTIC_PATTERNS.select as number).toBeGreaterThan(HAPTIC_PATTERNS.tick as number);
    expect(total(HAPTIC_PATTERNS.success)).toBeLessThanOrEqual(100);
    expect(total(HAPTIC_PATTERNS.big)).toBeGreaterThan(total(HAPTIC_PATTERNS.success));
    for (const p of Object.values(HAPTIC_PATTERNS)) expect(total(p)).toBeLessThanOrEqual(250);
  });

  it('plays each named pattern', () => {
    for (const name of Object.keys(HAPTIC_PATTERNS) as HapticPattern[]) {
      __resetHapticsForTests();
      const vibrate = installVibrate();
      haptic(name);
      expect(vibrate).toHaveBeenCalledExactlyOnceWith(HAPTIC_PATTERNS[name]);
    }
  });
});

describe('in a native shell', () => {
  it('plays the system haptic by name, with the same settings and throttle as the web', () => {
    // an iPhone web view: no navigator.vibrate at all
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true, writable: true });
    const native = vi.fn(() => true);
    installNativePlatform({ haptic: native });
    try {
      haptic('success');
      expect(native.mock.calls).toEqual([['success']]);
      __resetHapticsForTests();
      haptic('tick');
      haptic('tick');
      expect(native).toHaveBeenCalledTimes(2);
      useSettings.getState().update({ haptics: false });
      __resetHapticsForTests();
      haptic('big');
      expect(native).toHaveBeenCalledTimes(2);
    } finally {
      __resetNativePlatformForTests();
    }
  });
});

describe('haptic() is a safe no-op', () => {
  it('where navigator.vibrate is missing (iOS)', () => {
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true, writable: true });
    for (const name of Object.keys(HAPTIC_PATTERNS) as HapticPattern[]) expect(() => haptic(name)).not.toThrow();
  });

  it('when the browser throws or refuses', () => {
    installVibrate(() => {
      throw new Error('blocked by policy');
    });
    expect(() => haptic('success')).not.toThrow();
    __resetHapticsForTests();
    installVibrate(() => false);
    expect(() => haptic('tick')).not.toThrow();
  });

  it('for an unknown pattern name', () => {
    const vibrate = installVibrate();
    expect(() => haptic('nope' as HapticPattern)).not.toThrow();
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('when the player turned haptics off, read at call time', () => {
    const vibrate = installVibrate();
    useSettings.getState().update({ haptics: false });
    expect(hapticsEnabled()).toBe(false);
    haptic('tick');
    haptic('big');
    expect(vibrate).not.toHaveBeenCalled();
    useSettings.getState().update({ haptics: true });
    haptic('select');
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('treats a missing setting as on and only an explicit off as off', () => {
    const vibrate = installVibrate();
    const base = useSettings.getState().settings;
    const without = { ...base } as Partial<Settings>;
    delete without.haptics;
    useSettings.setState({ settings: without as Settings });
    expect(hapticsEnabled()).toBe(true);
    haptic('success');
    expect(vibrate).toHaveBeenCalledTimes(1);
    useSettings.setState({ settings: { ...base, haptics: undefined } as unknown as Settings });
    expect(hapticsEnabled()).toBe(true);
    useSettings.setState({ settings: { ...base, hapticsEnabled: false } as unknown as Settings });
    expect(hapticsEnabled()).toBe(false);
    useSettings.setState({ settings: base });
  });
});

describe('haptic throttling', () => {
  it('drops light taps that arrive faster than the gap', () => {
    const vibrate = installVibrate();
    let t = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => t);
    haptic('tick');
    t += LIGHT_HAPTIC_GAP_MS - 5;
    haptic('tick');
    haptic('select');
    expect(vibrate).toHaveBeenCalledTimes(1);
    t += 10;
    haptic('tick');
    expect(vibrate).toHaveBeenCalledTimes(2);
  });

  it('does not let a light tap cut a success pattern short, but lets a bigger one replace it', () => {
    const vibrate = installVibrate();
    let t = 5000;
    vi.spyOn(performance, 'now').mockImplementation(() => t);
    haptic('success');
    t += 30;
    haptic('tick');
    expect(vibrate).toHaveBeenCalledTimes(1);
    haptic('big');
    expect(vibrate).toHaveBeenLastCalledWith(HAPTIC_PATTERNS.big);
    t += total(HAPTIC_PATTERNS.big) + 1;
    haptic('tick');
    expect(vibrate).toHaveBeenLastCalledWith(HAPTIC_PATTERNS.tick);
  });
});
