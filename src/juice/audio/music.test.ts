import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, installFakeAudio } from '../testing/fakeAudio';

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
});

describe('generative music scheduler', () => {
  it('starts after unlock, schedules notes ahead, crossfades moods and ducks', async () => {
    vi.useFakeTimers();
    const uninstall = installFakeAudio();
    try {
      const engine = await import('./engine');
      const music = await import('./music');
      music.initMusic();
      expect(FakeAudioContext.instances).toHaveLength(0);
      engine.unlockAudio();
      await Promise.resolve();
      const fake = FakeAudioContext.instances[0];
      fake.state = 'running';
      const layerGainsBefore = fake.created.gain ?? 0;
      vi.advanceTimersByTime(10);
      expect(fake.created.osc ?? 0).toBeGreaterThan(0);
      // advance audio time through several phrases
      for (let i = 0; i < 80; i++) {
        fake.currentTime += 0.25;
        vi.advanceTimersByTime(100);
      }
      const notes = fake.created.osc ?? 0;
      expect(notes).toBeGreaterThan(20);
      music.setMusicMood('snowy');
      expect(music.getMusicMood()).toBe('snowy');
      expect(fake.created.gain ?? 0).toBeGreaterThan(layerGainsBefore);
      for (let i = 0; i < 40; i++) {
        fake.currentTime += 0.25;
        vi.advanceTimersByTime(100);
      }
      expect(fake.created.osc ?? 0).toBeGreaterThan(notes);
      const e = engine.getEngine();
      if (!e) throw new Error('engine');
      const musicGain = e.music.gain as unknown as { value: number };
      const full = musicGain.value;
      music.duckMusic(true, 'dialogue');
      music.duckMusic(true, 'celebration');
      expect(musicGain.value).toBeLessThan(full);
      music.duckMusic(false, 'dialogue');
      expect(musicGain.value).toBeLessThan(full);
      music.duckMusic(false, 'celebration');
      expect(musicGain.value).toBeCloseTo(full);
    } finally {
      uninstall();
    }
  });
});
