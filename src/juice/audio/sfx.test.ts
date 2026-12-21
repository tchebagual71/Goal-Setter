import { afterEach, describe, expect, it } from 'vitest';
import { SFX_NAMES } from '../../core/events';
import { asCtx, FakeAudioContext, installFakeAudio } from '../testing/fakeAudio';
import { __resetEngineForTests, getEngine, unlockAudio } from './engine';
import { playSfx, reserveVoice, SFX } from './sfx';
import { playBabble, babbleNote } from './babble';
import type { SfxName } from '../../core/events';

afterEach(() => __resetEngineForTests());

describe('sfx registry', () => {
  it('has a recipe for every SFX name', () => {
    for (const name of SFX_NAMES) {
      expect(SFX[name], name).toBeDefined();
      expect(SFX[name].limit).toBeGreaterThan(0);
    }
    expect(Object.keys(SFX).sort()).toEqual([...SFX_NAMES].sort());
  });

  it('every recipe builds a graph without throwing', () => {
    const fake = new FakeAudioContext();
    const ctx = asCtx(fake);
    const out = ctx.createGain();
    const noiseBuf = ctx.createBuffer(1, 100, 8000);
    for (const name of SFX_NAMES) {
      const before = fake.created.osc ?? 0;
      const beforeBuf = fake.created.buffer ?? 0;
      SFX[name].play({ ctx, out, noiseBuf, t: 0, p: 1, v: 1 });
      expect((fake.created.osc ?? 0) + (fake.created.buffer ?? 0), name).toBeGreaterThan(before + beforeBuf);
    }
  });

  it('voice limiting caps concurrent instances', () => {
    const table = new Map<SfxName, number[]>();
    let ok = 0;
    for (let i = 0; i < 20; i++) if (reserveVoice('coin', 0, 8, 0.14, table)) ok++;
    expect(ok).toBe(8);
    expect(reserveVoice('coin', 1, 8, 0.14, table)).toBe(true);
  });

  it('no-ops safely without an AudioContext', () => {
    expect(() => unlockAudio()).not.toThrow();
    expect(getEngine()).toBeNull();
    expect(() => playSfx('complete', { pitch: 2 })).not.toThrow();
    expect(() => playBabble('a', { pitch: 200, speed: 1 })).not.toThrow();
  });

  it('plays through the engine once unlocked', async () => {
    const uninstall = installFakeAudio();
    try {
      unlockAudio();
      await Promise.resolve();
      const e = getEngine();
      expect(e).not.toBeNull();
      const fake = FakeAudioContext.instances[0];
      const before = fake.created.osc ?? 0;
      playSfx('coin');
      expect(fake.created.osc ?? 0).toBeGreaterThan(before);
      const b2 = fake.created.osc ?? 0;
      playBabble('h', { pitch: 240, speed: 1 });
      expect(fake.created.osc ?? 0).toBe(b2 + 1);
    } finally {
      uninstall();
    }
  });
});

describe('babble', () => {
  it('is silent for spaces and punctuation', () => {
    expect(babbleNote(' ', { pitch: 200, speed: 1 })).toBeNull();
    expect(babbleNote('!', { pitch: 200, speed: 1 })).toBeNull();
  });
  it('varies by letter and follows voice pitch/speed', () => {
    const a = babbleNote('a', { pitch: 200, speed: 1 });
    const k = babbleNote('k', { pitch: 200, speed: 1 });
    const hi = babbleNote('a', { pitch: 400, speed: 1 });
    const fast = babbleNote('a', { pitch: 200, speed: 1.4 });
    expect(a && k && hi && fast).toBeTruthy();
    if (!a || !hi || !fast) return;
    expect(hi.freq).toBeCloseTo(a.freq * 2);
    expect(fast.dur).toBeLessThan(a.dur);
    expect(babbleNote('A', { pitch: 200, speed: 1 })).toEqual(a);
  });
});
