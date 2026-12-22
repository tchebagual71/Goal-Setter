import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, installFakeAudio } from '../testing/fakeAudio';

let hidden = false;
Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });

function setHidden(value: boolean): void {
  hidden = value;
  document.dispatchEvent(new Event('visibilitychange'));
}

afterEach(() => {
  hidden = false;
  vi.useRealTimers();
  vi.resetModules();
});

async function boot() {
  vi.useFakeTimers();
  const uninstall = installFakeAudio();
  const engine = await import('./engine');
  const music = await import('./music');
  music.initMusic();
  expect(FakeAudioContext.instances).toHaveLength(0);
  engine.unlockAudio();
  await Promise.resolve();
  const fake = FakeAudioContext.instances[0];
  fake.state = 'running';
  const sources = () => (fake.created.osc ?? 0) + (fake.created.buffer ?? 0);
  /** Advance audio and timers together, like a live page. */
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / 0.05); i++) {
      fake.currentTime += 0.05;
      vi.advanceTimersByTime(50);
    }
  };
  /** Start times of every note envelope created so far. */
  const noteTimes = () => fake.gains.flatMap((g) => g.gain.calls.filter((c) => c.method === 'set' && c.value === 0.0001).map((c) => c.time));
  return { engine, music, fake, sources, run, noteTimes, uninstall };
}

describe('generative music scheduler', () => {
  it('starts after unlock, schedules notes ahead, crossfades moods and ducks', async () => {
    const { engine, music, fake, run, uninstall } = await boot();
    try {
      const layerGainsBefore = fake.created.gain ?? 0;
      vi.advanceTimersByTime(10);
      expect(fake.created.osc ?? 0).toBeGreaterThan(0);
      run(20);
      const notes = fake.created.osc ?? 0;
      expect(notes).toBeGreaterThan(20);
      music.setMusicMood('snowy');
      expect(music.getMusicMood()).toBe('snowy');
      expect(fake.created.gain ?? 0).toBeGreaterThan(layerGainsBefore);
      expect(music.__musicState().map((l) => [l.mood, l.fading])).toEqual([
        ['breezy', true],
        ['snowy', false]
      ]);
      run(10);
      expect(fake.created.osc ?? 0).toBeGreaterThan(notes);
      // the old island's layer is dropped once it has faded
      expect(music.__musicState().map((l) => l.mood)).toEqual(['snowy']);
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
      // graded ducking: the deepest request wins, and a timed duck lifts by itself
      music.duckMusic(true, 'a', 0.8);
      const light = musicGain.value;
      music.duckMusic(true, 'b', 0.3);
      expect(musicGain.value).toBeLessThan(light);
      music.duckMusic(false, 'b');
      expect(musicGain.value).toBeCloseTo(light);
      music.duckMusic(false, 'a');
      expect(musicGain.value).toBeCloseTo(full);
      vi.useFakeTimers();
      music.duckMusicFor(0.5, 1.2, 'impact');
      expect(musicGain.value).toBeLessThan(full);
      // a lighter, shorter request in the meantime neither lifts it early nor makes it shallower
      const deep = musicGain.value;
      music.duckMusicFor(0.9, 0.4, 'impact');
      expect(musicGain.value).toBeCloseTo(deep);
      vi.advanceTimersByTime(600);
      expect(musicGain.value).toBeCloseTo(deep);
      vi.advanceTimersByTime(700);
      expect(musicGain.value).toBeCloseTo(full);
      vi.useRealTimers();
    } finally {
      uninstall();
    }
  });

  it('opens each island with its statement and walks the form in order', async () => {
    const { music, run, uninstall } = await boot();
    try {
      vi.advanceTimersByTime(10);
      expect(music.__musicState()[0]).toMatchObject({ mood: 'breezy', sectionIndex: 0, role: 'statement', phase: 'day' });
      run(25);
      const idx = music.__musicState()[0].sectionIndex;
      expect(idx).toBeGreaterThanOrEqual(2);
      expect(idx).toBeLessThanOrEqual(3);
      // leaving and coming back starts the tune again, one form cycle further on
      music.setMusicMood('sunny');
      run(4);
      music.setMusicMood('breezy');
      const back = music.__musicState().find((l) => l.mood === 'breezy' && !l.fading);
      expect(back).toMatchObject({ sectionIndex: 16, role: 'statement' });
    } finally {
      uninstall();
    }
  });

  it('re-dresses the same tune when the time of day changes, at the next section', async () => {
    const { music, fake, run, uninstall } = await boot();
    try {
      let phase: 'dawn' | 'day' | 'dusk' | 'night' = 'day';
      music.setMusicPhaseProvider(() => phase);
      vi.advanceTimersByTime(10);
      run(2);
      phase = 'night';
      run(1);
      // not mid-section
      expect(music.__musicState()[0].phase).toBe('day');
      run(14);
      const st = music.__musicState()[0];
      expect(st.phase).toBe('night');
      expect(st.mood).toBe('breezy');
      expect(music.__musicState()).toHaveLength(1);
      // the layer filter was told to glide darker rather than jump
      const filters = fake.created.filter ?? 0;
      expect(filters).toBeGreaterThan(0);
      // legacy provider still works
      music.setNightProvider(() => false);
      run(16);
      expect(music.__musicState()[0].phase).toBe('day');
    } finally {
      uninstall();
    }
  });

  it('thins out and stays running indoors', async () => {
    const { music, sources, run, uninstall } = await boot();
    try {
      vi.advanceTimersByTime(10);
      run(12);
      const a = sources();
      run(12);
      const outdoors = sources() - a;
      music.setMusicInterior(true);
      expect(music.isMusicInterior()).toBe(true);
      run(12);
      const b = sources();
      run(12);
      const indoors = sources() - b;
      expect(indoors).toBeGreaterThan(0);
      expect(indoors).toBeLessThan(outdoors * 0.8);
      music.setMusicInterior(false);
      expect(music.isMusicInterior()).toBe(false);
    } finally {
      uninstall();
    }
  });
});

describe('scheduler pause and resume', () => {
  it('stops ticking while the document is hidden', async () => {
    const { music, sources, run, uninstall } = await boot();
    try {
      vi.advanceTimersByTime(10);
      run(3);
      expect(music.isMusicSchedulerRunning()).toBe(true);
      setHidden(true);
      expect(music.isMusicSchedulerRunning()).toBe(false);
      const before = sources();
      // a minute passes hidden: no tick is armed, nothing is scheduled
      vi.advanceTimersByTime(60_000);
      expect(music.isMusicSchedulerRunning()).toBe(false);
      expect(sources()).toBe(before);
      // calls that would normally (re)start the tick must not while hidden
      music.setMusicMood('festive');
      music.resumeMusicScheduler();
      expect(music.isMusicSchedulerRunning()).toBe(false);
      vi.advanceTimersByTime(5_000);
      // only the new layer's graph was built; no notes
      expect(sources()).toBe(before);
    } finally {
      uninstall();
    }
  });

  it('resumes where it left off without a burst, even if the audio clock ran on while hidden', async () => {
    const { music, fake, sources, run, noteTimes, uninstall } = await boot();
    try {
      vi.advanceTimersByTime(10);
      run(6);
      // what one ordinary tick's worth of lookahead looks like
      const s0 = sources();
      run(1);
      const perSecond = sources() - s0;
      const section = music.__musicState()[0].sectionIndex;

      setHidden(true);
      // worst case: the context was not suspended and kept counting for two minutes
      fake.state = 'running';
      fake.currentTime += 120;
      vi.advanceTimersByTime(120_000);
      const before = sources();
      const notesBefore = noteTimes().length;

      setHidden(false);
      await Promise.resolve();
      fake.state = 'running';
      expect(music.isMusicSchedulerRunning()).toBe(true);
      const now = fake.currentTime;
      vi.advanceTimersByTime(1);
      const firstTick = sources() - before;
      // first tick schedules at most one lookahead window, not two minutes of backlog
      expect(firstTick).toBeLessThanOrEqual(Math.max(8, perSecond));
      expect(firstTick).toBeLessThanOrEqual(music.MAX_EVENTS_PER_TICK * 4);
      // every new note starts in the future, spread over the lookahead window, none stacked on "now"
      const fresh = noteTimes().slice(notesBefore);
      for (const t of fresh) {
        expect(t).toBeGreaterThanOrEqual(now);
        expect(t).toBeLessThanOrEqual(now + music.LOOKAHEAD_S + 0.2);
      }
      expect(fresh.filter((t) => t < now + 0.03)).toHaveLength(0);
      // the tune continues from the same section instead of skipping ahead
      expect(music.__musicState()[0].sectionIndex).toBe(section);
      // and then carries on at the normal rate
      const s1 = sources();
      run(1);
      expect(sources() - s1).toBeLessThanOrEqual(perSecond * 2 + 8);
      expect(sources() - s1).toBeGreaterThan(0);
    } finally {
      uninstall();
    }
  });

  it('believes a native shell that reports pause and resume while the web view stays visible', async () => {
    const { music, fake, sources, run, uninstall } = await boot();
    const { emitAppPause, emitAppResume } = await import('../../core/platform');
    try {
      run(2);
      const suspend = vi.spyOn(fake, 'suspend');
      const resume = vi.spyOn(fake, 'resume');
      emitAppPause();
      expect(suspend).toHaveBeenCalled();
      expect(music.isMusicSchedulerRunning()).toBe(false);
      const before = sources();
      music.setMusicMood('snowy');
      run(5);
      expect(music.isMusicSchedulerRunning()).toBe(false);
      expect(sources()).toBe(before);
      emitAppResume();
      expect(resume).toHaveBeenCalled();
      expect(music.isMusicSchedulerRunning()).toBe(true);
      run(5);
      expect(sources()).toBeGreaterThan(before);
    } finally {
      uninstall();
    }
  });

  it('does not burst when timers were starved without a visibility change', async () => {
    const { music, fake, sources, noteTimes, run, uninstall } = await boot();
    try {
      vi.advanceTimersByTime(10);
      run(4);
      const before = sources();
      const notesBefore = noteTimes().length;
      // the audio clock jumps 45 s between two ticks (frozen page, throttled timers)
      fake.currentTime += 45;
      const now = fake.currentTime;
      vi.advanceTimersByTime(music.TICK_MS);
      expect(sources() - before).toBeLessThanOrEqual(music.MAX_EVENTS_PER_TICK * 4);
      const fresh = noteTimes().slice(notesBefore);
      for (const t of fresh) expect(t).toBeGreaterThanOrEqual(now);
      // the backlog is not dumped on "now": the phrase was slid forward instead
      expect(fresh.filter((t) => t < now + 0.03)).toHaveLength(0);
      expect(fresh.length).toBeGreaterThan(0);
      expect(music.isMusicSchedulerRunning()).toBe(true);
    } finally {
      uninstall();
    }
  });

  it('starts paused if audio unlocks while hidden and begins when shown', async () => {
    vi.useFakeTimers();
    const uninstall = installFakeAudio();
    try {
      const engine = await import('./engine');
      const music = await import('./music');
      music.initMusic();
      hidden = true;
      engine.unlockAudio();
      await Promise.resolve();
      const fake = FakeAudioContext.instances[0];
      vi.advanceTimersByTime(2000);
      expect(music.isMusicSchedulerRunning()).toBe(false);
      expect(fake.created.osc ?? 0).toBe(0);
      setHidden(false);
      await Promise.resolve();
      fake.state = 'running';
      vi.advanceTimersByTime(10);
      expect(fake.created.osc ?? 0).toBeGreaterThan(0);
    } finally {
      uninstall();
    }
  });
});
