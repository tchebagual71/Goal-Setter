import { describe, expect, it } from 'vitest';
import { MAX_RAISES, qualityState, raiseWait, resetWindow, stepQuality, type QualityState } from './quality';

/** Run `seconds` of play at a steady frame time; returns how often the quality changed. */
function play(s: QualityState, seconds: number, dt: number, throttled = false): number {
  let changes = 0;
  for (let t = 0; t < seconds; t += dt) if (stepQuality(s, dt, throttled)) changes++;
  return changes;
}

describe('adaptive quality', () => {
  it('leaves a steady 60 or 120 Hz device alone', () => {
    for (const hz of [60, 120]) {
      const s = qualityState(1.75);
      expect(play(s, 120, 1 / hz)).toBe(0);
      expect(s).toMatchObject({ dpr: 1.75, particles: 1, extras: true });
    }
  });

  it('helps a slow device step by step, extras last, and stops at the floor', () => {
    const s = qualityState(1.75);
    play(s, 2.2, 1 / 30);
    expect(s).toMatchObject({ dpr: 1.5, particles: 0.8, extras: true });
    play(s, 30, 1 / 30);
    expect(s.dpr).toBe(1);
    expect(s.particles).toBeCloseTo(0.4);
    expect(s.extras).toBe(false);
    expect(play(s, 30, 1 / 30)).toBe(0);
  });

  it('helps a device below 10 fps too', () => {
    const s = qualityState(1.75);
    play(s, 20, 1 / 6);
    expect(s.dpr).toBe(1);
    expect(s.extras).toBe(false);
  });

  it('does not count the governor\'s reduced pace, or the frame that ends it, as slow', () => {
    const s = qualityState(1.75);
    expect(play(s, 60, 0.033, true)).toBe(0);
    for (let i = 0; i < 40; i++) {
      stepQuality(s, 0.033, true);
      stepQuality(s, 0.033, false);
      for (let k = 0; k < 130; k++) stepQuality(s, 1 / 60, false);
    }
    expect(s.dpr).toBe(1.75);
  });

  it('forgives one hitch and any pause', () => {
    const s = qualityState(1.75);
    play(s, 1, 1 / 60);
    stepQuality(s, 0.6, false);
    play(s, 3, 1 / 60);
    stepQuality(s, 45, false);
    play(s, 3, 1 / 60);
    expect(s.dpr).toBe(1.75);
    stepQuality(s, 0.05, false);
    resetWindow(s);
    expect(s).toMatchObject({ acc: 0, frames: 0, worst: 0 });
  });

  it('comes back after one slow moment at 60 Hz, but only after a wait', () => {
    const s = qualityState(1.75);
    play(s, 2.2, 1 / 30);
    expect(s.dpr).toBe(1.5);
    expect(play(s, 10, 1 / 60)).toBe(0);
    play(s, 12, 1 / 60);
    expect(s).toMatchObject({ dpr: 1.75, particles: 1 });
  });

  it('cannot oscillate: a device that is only fast at low quality settles', () => {
    const s = qualityState(1.75);
    let changes = 0;
    for (let t = 0; t < 1800; ) {
      const dt = s.dpr > 1.25 ? 1 / 40 : 1 / 60;
      if (stepQuality(s, dt, false)) changes++;
      t += dt;
    }
    expect(s.raises).toBeLessThanOrEqual(MAX_RAISES);
    expect(changes).toBeLessThanOrEqual(6);
    expect(s.dpr).toBeLessThanOrEqual(1.25);
    expect(raiseWait(3)).toBeGreaterThan(raiseWait(2));
  });
});
