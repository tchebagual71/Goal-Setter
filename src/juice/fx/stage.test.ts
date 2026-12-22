import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettings } from '../../core/settings';
import { FakeAudioContext, installFakeAudio } from '../testing/fakeAudio';
import { __resetEngineForTests, unlockAudio } from '../audio/engine';
import { __resetStingsForTests } from '../audio/stings';
import { createFlashGuard, clampLocalGlow, clampScreenFlash, LOCAL_GLOW_MAX_ALPHA, MAX_FLASHES_PER_SECOND, SCREEN_FLASH_MAX_ALPHA, SCREEN_GAP_MS } from './flashGuard';
import { __resetPayoutForTests, activePayouts, hudCounterShown, PAYOUT_GIVE_UP_MS, registerHudCounter, reversePayout, setHudCounterValue, startPayout, tagForRecord } from './payout';
import { IndexPool } from './pool';
import { __resetStageForTests, __stepStageForTests, aliveWithTag, BURST_MAX, cancelTag, confettiAlive, confettiAt, flyerTo, glowAt, screenBloom, SLOT_COINS, STAGE_CAPACITY, stageRunning } from './stage';

afterEach(() => {
  __resetStageForTests();
  __resetPayoutForTests();
  __resetStingsForTests();
  __resetEngineForTests();
  useSettings.getState().update({ motionPreference: 'full' });
  document.body.innerHTML = '';
});

function settle(seconds: number): void {
  for (let t = 0; t < seconds; t += 1 / 30) __stepStageForTests(1 / 30);
}

describe('index pool', () => {
  it('hands out every slot once, refuses when full, and reuses released slots without growing', () => {
    const pool = new IndexPool(4);
    const got = [pool.acquire(), pool.acquire(), pool.acquire(), pool.acquire()];
    expect(new Set(got).size).toBe(4);
    expect(pool.acquire()).toBe(-1);
    expect(pool.count).toBe(4);
    pool.release(got[1]);
    expect(pool.count).toBe(3);
    expect(pool.isLive(got[1])).toBe(false);
    // releasing twice is harmless
    pool.release(got[1]);
    expect(pool.count).toBe(3);
    expect(pool.acquire()).toBe(got[1]);
    expect(pool.acquire()).toBe(-1);
    const live = Array.from(pool.active.subarray(0, pool.count)).sort();
    expect(live).toEqual([...got].sort());
    pool.clear();
    expect(pool.count).toBe(0);
    expect(pool.acquire()).toBeGreaterThanOrEqual(0);
  });
});

describe('effects stage', () => {
  it('is budgeted: one burst is capped and the pool never grows past its capacity', () => {
    confettiAt(100, 100, 5000);
    expect(confettiAlive()).toBe(BURST_MAX);
    for (let i = 0; i < 10; i++) confettiAt(100, 100, 5000);
    expect(confettiAlive()).toBe(STAGE_CAPACITY);
  });

  it('every particle dies on its own and the stage is idle afterwards', () => {
    confettiAt(100, 100, 60);
    expect(confettiAlive()).toBe(60);
    settle(8);
    expect(confettiAlive()).toBe(0);
    expect(stageRunning()).toBe(false);
  });

  it('cancelling a tag takes back only that completion', () => {
    confettiAt(50, 50, 20, { tag: 7 });
    confettiAt(50, 50, 20, { tag: 8 });
    confettiAt(50, 50, 10, { tag: 7, delay: 2 });
    expect(aliveWithTag(7)).toBe(30);
    cancelTag(7);
    // pieces still waiting are gone at once; the ones in the air fade within a quarter second
    expect(aliveWithTag(7)).toBe(20);
    settle(0.4);
    expect(aliveWithTag(7)).toBe(0);
    expect(aliveWithTag(8)).toBe(20);
  });

  it('cancelled flyers never arrive, and are counted per counter', () => {
    for (let i = 0; i < 4; i++) flyerTo(SLOT_COINS, 0, 0, 200, 0, { tag: 3, dur: 0.5, delay: i * 0.3 });
    settle(0.7);
    const lost = cancelTag(3);
    expect(lost[0]).toBeGreaterThan(0);
    expect(lost[0]).toBeLessThan(4);
    settle(3);
    expect(confettiAlive()).toBe(0);
  });
});

describe('photosensitivity guard', () => {
  it('never lets screen flashes through faster than the limit, however often they are asked for', () => {
    const guard = createFlashGuard();
    let passed = 0;
    for (let t = 0; t < 10_000; t += 16) if (guard.allow('screen', t)) passed++;
    expect(passed).toBeLessThanOrEqual(Math.ceil(10_000 / SCREEN_GAP_MS));
    expect(passed / 10).toBeLessThan(MAX_FLASHES_PER_SECOND);
    let local = 0;
    for (let t = 0; t < 10_000; t += 16) if (guard.allow('local', t)) local++;
    expect(local / 10).toBeLessThan(MAX_FLASHES_PER_SECOND);
  });

  it('clamps how bright a flash may be', () => {
    expect(clampScreenFlash(1)).toBe(SCREEN_FLASH_MAX_ALPHA);
    expect(clampLocalGlow(5)).toBe(LOCAL_GLOW_MAX_ALPHA);
    expect(clampScreenFlash(-1)).toBe(0);
  });

  it('the stage drops a bloom or glow that comes too soon, and blooms never play under reduced motion', () => {
    expect(screenBloom(0.14, { nowMs: 1000 })).toBe(true);
    expect(screenBloom(0.14, { nowMs: 1200 })).toBe(false);
    expect(screenBloom(0.14, { nowMs: 1000 + SCREEN_GAP_MS })).toBe(true);
    expect(glowAt(10, 10, { nowMs: 5000 })).toBe(true);
    expect(glowAt(10, 10, { nowMs: 5100 })).toBe(false);
    __resetStageForTests();
    useSettings.getState().update({ motionPreference: 'reduced' });
    expect(screenBloom(0.14, { nowMs: 9000 })).toBe(false);
  });
});

describe('payout and its undo', () => {
  function hud(): { coins: HTMLElement; stars: HTMLElement } {
    const make = (id: string, left: number) => {
      const pill = document.createElement('div');
      pill.dataset.testid = id;
      pill.getBoundingClientRect = () => ({ left, top: 10, right: left + 80, bottom: 50, width: 80, height: 40, x: left, y: 10, toJSON: () => ({}) });
      const n = document.createElement('span');
      pill.appendChild(n);
      document.body.appendChild(pill);
      return n;
    };
    return { coins: make('hud-coins', 10), stars: make('hud-stars', 110) };
  }

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    return () => vi.unstubAllGlobals();
  });

  it('holds the counter while pieces fly, climbs as they land, and ends on the exact total', () => {
    const { coins, stars } = hud();
    registerHudCounter('coins', coins, 100);
    registerHudCounter('stars', stars, 4);
    expect(coins.textContent).toBe('100');
    startPayout({ recordId: 'r1', x: 200, y: 600, coins: 40, stars: 2, xp: 0, maxFlyers: 9, flight: 0.6 });
    expect(activePayouts()).toBe(1);
    // the store has the reward already; the HUD still shows what the player had
    setHudCounterValue('coins', 140);
    setHudCounterValue('stars', 6);
    expect(hudCounterShown('coins')).toBe(100);
    expect(hudCounterShown('stars')).toBe(4);
    const seen: number[] = [];
    for (let t = 0; t < 3; t += 1 / 30) {
      __stepStageForTests(1 / 30);
      seen.push(hudCounterShown('coins') ?? -1);
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1]);
    expect(new Set(seen).size).toBeGreaterThan(3);
    expect(hudCounterShown('coins')).toBe(140);
    expect(hudCounterShown('stars')).toBe(6);
    expect(coins.textContent).toBe('140');
    expect(activePayouts()).toBe(0);
  });

  it('undo in mid-flight takes the pieces back and the counter returns to exactly where it was', () => {
    const { coins, stars } = hud();
    registerHudCounter('coins', coins, 100);
    registerHudCounter('stars', stars, 4);
    startPayout({ recordId: 'r2', x: 200, y: 600, coins: 40, stars: 2, xp: 0, maxFlyers: 9, flight: 0.6 });
    setHudCounterValue('coins', 140);
    setHudCounterValue('stars', 6);
    settle(0.75);
    const mid = hudCounterShown('coins') ?? 0;
    expect(mid).toBeGreaterThan(100);
    expect(mid).toBeLessThan(140);
    const tag = tagForRecord('r2');
    reversePayout('r2', { coins: 40, stars: 2 });
    // the store takes the reward back
    setHudCounterValue('coins', 100);
    setHudCounterValue('stars', 4);
    expect(activePayouts()).toBe(0);
    expect(hudCounterShown('coins')).toBe(100);
    expect(hudCounterShown('stars')).toBe(4);
    settle(3);
    // nothing lands late
    expect(hudCounterShown('coins')).toBe(100);
    expect(coins.textContent).toBe('100');
    expect(aliveWithTag(tag)).toBe(0);
    expect(confettiAlive()).toBe(0);
  });

  it('undo after everything has landed is just as exact', () => {
    const { coins } = hud();
    registerHudCounter('coins', coins, 10);
    startPayout({ recordId: 'r3', x: 200, y: 600, coins: 15, stars: 0, xp: 0, maxFlyers: 6, flight: 0.5 });
    setHudCounterValue('coins', 25);
    settle(3);
    expect(hudCounterShown('coins')).toBe(25);
    reversePayout('r3', { coins: 15, stars: 0 });
    setHudCounterValue('coins', 10);
    expect(hudCounterShown('coins')).toBe(10);
  });

  it('two payouts at once each land their own amount; undoing one leaves the other', () => {
    const { coins } = hud();
    registerHudCounter('coins', coins, 0);
    startPayout({ recordId: 'a', x: 200, y: 600, coins: 20, stars: 0, xp: 0, maxFlyers: 6, flight: 0.5 });
    setHudCounterValue('coins', 20);
    startPayout({ recordId: 'b', x: 200, y: 600, coins: 30, stars: 0, xp: 0, maxFlyers: 6, flight: 0.5 });
    setHudCounterValue('coins', 50);
    expect(hudCounterShown('coins')).toBe(0);
    settle(0.3);
    reversePayout('a', { coins: 20, stars: 0 });
    setHudCounterValue('coins', 30);
    settle(3);
    expect(hudCounterShown('coins')).toBe(30);
  });

  it('lands on the totals of the card when a toast lies over the HUD, and the counter still ends exact', () => {
    vi.useFakeTimers();
    try {
      const { coins } = hud();
      registerHudCounter('coins', coins, 0);
      const box = (left: number, top: number, w: number, h: number) => () => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top, toJSON: () => ({}) });
      const toasts = document.createElement('div');
      toasts.className = 'ui-toasts';
      toasts.innerHTML = '<div></div>';
      toasts.getBoundingClientRect = box(0, 0, 390, 60);
      const card = document.createElement('div');
      card.className = 'cel-root';
      card.innerHTML = '<div class="cel-card"><span class="cel-total--coin"><svg></svg></span></div>';
      const icon = card.querySelector('svg')!;
      icon.getBoundingClientRect = box(150, 200, 26, 26);
      const hops: string[] = [];
      icon.animate = (() => (hops.push('card'), { cancel() {}, play() {} })) as unknown as typeof icon.animate;
      document.body.append(toasts, card);

      startPayout({ recordId: 'c1', x: 200, y: 600, coins: 20, stars: 0, xp: 0, maxFlyers: 6, flight: 0.5 });
      setHudCounterValue('coins', 20);
      settle(0.2);
      vi.advanceTimersByTime(450);
      settle(3);
      expect(hops.length).toBeGreaterThan(0);
      expect(hudCounterShown('coins')).toBe(20);
      expect(activePayouts()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a payout whose pieces can never land does not hold the counter for ever', () => {
    vi.useFakeTimers();
    try {
      const { coins } = hud();
      registerHudCounter('coins', coins, 0);
      startPayout({ recordId: 'g1', x: 200, y: 600, coins: 20, stars: 0, xp: 0, maxFlyers: 6, flight: 0.5 });
      setHudCounterValue('coins', 20);
      expect(hudCounterShown('coins')).toBe(0);
      vi.advanceTimersByTime(PAYOUT_GIVE_UP_MS + 1000);
      expect(hudCounterShown('coins')).toBe(20);
      expect(activePayouts()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a counter that was already counting on its own finishes when a late payout starts, instead of freezing', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {
      frames.length = 0;
    });
    try {
      const { coins } = hud();
      registerHudCounter('coins', coins, 100);
      setHudCounterValue('coins', 200);
      const t0 = performance.now();
      frames.pop()?.(t0 + 300);
      const midway = hudCounterShown('coins') ?? 0;
      expect(midway).toBeGreaterThan(100);
      expect(midway).toBeLessThan(200);
      startPayout({ recordId: null, x: 200, y: 600, coins: 100, stars: 0, xp: 0, maxFlyers: 6, flight: 0.5 });
      for (let i = 0; i < 5 && hudCounterShown('coins') !== 200; i++) frames.pop()?.(t0 + 1000);
      expect(hudCounterShown('coins')).toBe(200);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('under reduced motion nothing flies: the number is simply counted up', () => {
    const { coins } = hud();
    registerHudCounter('coins', coins, 5);
    useSettings.getState().update({ motionPreference: 'reduced' });
    startPayout({ recordId: 'r4', x: 200, y: 600, coins: 15, stars: 0, xp: 0, maxFlyers: 0, flight: 0 });
    expect(activePayouts()).toBe(0);
    expect(aliveWithTag(tagForRecord('r4'))).toBe(0);
  });

  it('plays a tick as pieces land once audio is unlocked', () => {
    const uninstall = installFakeAudio();
    try {
      unlockAudio();
      const { coins } = hud();
      registerHudCounter('coins', coins, 0);
      const before = FakeAudioContext.instances[0].created.osc ?? 0;
      startPayout({ recordId: 'r5', x: 200, y: 600, coins: 40, stars: 0, xp: 0, maxFlyers: 9, flight: 0.5 });
      settle(2);
      expect(FakeAudioContext.instances[0].created.osc ?? 0).toBeGreaterThan(before);
    } finally {
      uninstall();
    }
  });
});

describe('slow devices', () => {
  it('keeps real time at 4 frames per second: a 0.62 s flyer lands within four frames', async () => {
    vi.resetModules();
    const g = new Proxy({}, { get: (_, key) => (key === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(g as never);
    let next: FrameRequestCallback | null = null;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      next = cb;
      return 1;
    });
    try {
      const stage = await import('./stage');
      let landed = 0;
      stage.setArrivalHandler(() => landed++);
      stage.flyerTo(stage.SLOT_COINS, 200, 400, 40, 40);
      let frames = 0;
      for (let t = 1000; landed === 0 && frames < 20; t += 250) {
        const cb = next as FrameRequestCallback | null;
        next = null;
        cb?.(t);
        frames++;
      }
      expect(landed).toBe(1);
      expect(frames).toBeLessThanOrEqual(4);
    } finally {
      getContext.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
