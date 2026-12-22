import { afterEach, describe, expect, it } from 'vitest';
import { useSettings } from '../../core/settings';
import { FakeAudioContext, installFakeAudio } from '../testing/fakeAudio';
import { __resetEngineForTests, unlockAudio } from './engine';
import { STING_TRIM } from './mix';
import { MOODS } from './moods';
import { getMusicMood } from './music';
import { __resetStingsForTests, currentKey, playSting, STING_NAMES } from './stings';

afterEach(() => {
  __resetStingsForTests();
  __resetEngineForTests();
  useSettings.getState().update({ sfxVolume: 0.8, masterVolume: 0.8 });
});

describe('reward stings', () => {
  it('are silent, and say so, before audio is unlocked', () => {
    for (const name of STING_NAMES) expect(playSting(name)).toBe(false);
  });

  it('every sting has a trim and builds a graph for every rung and step', () => {
    const uninstall = installFakeAudio();
    try {
      unlockAudio();
      const fake = FakeAudioContext.instances[0];
      for (const name of STING_NAMES) {
        expect(STING_TRIM[name], name).toBeGreaterThan(0);
        for (const rung of ['tick', 'pop', 'burst', 'big', 'milestone', 'spectacle'] as const) {
          __resetStingsForTests();
          const before = (fake.created.osc ?? 0) + (fake.created.buffer ?? 0);
          expect(playSting(name, { rung, step: 9 }), `${name} ${rung}`).toBe(true);
          expect((fake.created.osc ?? 0) + (fake.created.buffer ?? 0), `${name} ${rung}`).toBeGreaterThan(before);
        }
      }
    } finally {
      uninstall();
    }
  });

  it('bigger rungs play fuller combo figures', () => {
    const uninstall = installFakeAudio();
    try {
      unlockAudio();
      const fake = FakeAudioContext.instances[0];
      const voices = (rung: 'pop' | 'burst' | 'big') => {
        __resetStingsForTests();
        const before = fake.created.osc ?? 0;
        playSting('combo', { rung, step: 3 });
        return (fake.created.osc ?? 0) - before;
      };
      const pop = voices('pop');
      const burst = voices('burst');
      const big = voices('big');
      expect(burst).toBeGreaterThan(pop);
      expect(big).toBeGreaterThan(burst);
    } finally {
      uninstall();
    }
  });

  it('a pile of the same sting in one instant is voice limited, not stacked', () => {
    const uninstall = installFakeAudio();
    try {
      unlockAudio();
      let ok = 0;
      for (let i = 0; i < 40; i++) if (playSting('coinTick', { step: i })) ok++;
      expect(ok).toBeGreaterThan(0);
      expect(ok).toBeLessThan(12);
      let combos = 0;
      for (let i = 0; i < 40; i++) if (playSting('combo', { step: i, rung: 'big' })) combos++;
      expect(combos).toBeLessThanOrEqual(4);
    } finally {
      uninstall();
    }
  });

  it('follows the key of the island music', () => {
    const mood = MOODS[getMusicMood()];
    expect(currentKey()).toEqual({ root: mood.root, scale: mood.scale });
  });
});
