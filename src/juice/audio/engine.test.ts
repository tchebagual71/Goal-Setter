import { afterEach, describe, expect, it } from 'vitest';
import { useSettings } from '../../core/settings';
import { FakeAudioContext, installFakeAudio } from '../testing/fakeAudio';
import { __resetEngineForTests, getEngine, isAudioUnlocked, onAudioUnlocked, peekEngine, unlockAudio } from './engine';

afterEach(() => __resetEngineForTests());

describe('audio engine', () => {
  it('stays null and silent without Web Audio', () => {
    unlockAudio();
    expect(getEngine()).toBeNull();
    expect(peekEngine()).toBeNull();
    expect(isAudioUnlocked()).toBe(false);
  });

  it('creates buses bound to settings and fires unlock callbacks once', async () => {
    const uninstall = installFakeAudio();
    try {
      let calls = 0;
      onAudioUnlocked(() => calls++);
      unlockAudio();
      unlockAudio();
      await Promise.resolve();
      expect(calls).toBe(1);
      expect(FakeAudioContext.instances).toHaveLength(1);
      const e = getEngine();
      expect(e).not.toBeNull();
      if (!e) return;
      const master = e.master.gain as unknown as { value: number };
      useSettings.getState().update({ masterVolume: 0.5 });
      expect(master.value).toBeCloseTo(0.45);
      const music = e.music.gain as unknown as { value: number };
      useSettings.getState().update({ musicVolume: 0 });
      expect(music.value).toBe(0);
      // late subscriber runs immediately
      let late = 0;
      onAudioUnlocked(() => late++);
      expect(late).toBe(1);
    } finally {
      uninstall();
    }
  });
});
