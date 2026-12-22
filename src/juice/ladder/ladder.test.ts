import { describe, expect, it } from 'vitest';
import type { CompletionRecord, RewardBreakdown, TaskSize } from '../../core/types';
import { SCALES } from '../audio/theory';
import { MOODS } from '../audio/moods';
import { cardRung, flyerCount, INTENSITIES, LADDER, layersFor, PARTICLE_BUDGET, RUNGS, taskRung, type Layers } from './ladder';
import { hasMoment, isStreakMilestone, taskMoments } from './moments';
import { COMBO_CONTOUR, comboFigure, comboMidi, comboStep, keyShift, pentatonicClasses, type Key } from './phrase';

function reward(over: Partial<RewardBreakdown> = {}): RewardBreakdown {
  return { coins: 25, stars: 2, xp: 25, items: [], base: { coins: 25, stars: 2, xp: 25 }, bonuses: [], comboMultiplier: 1, tasksToday: 1, streakDays: 1, drop: null, ...over };
}
function rec(size: TaskSize, over: Partial<RewardBreakdown> = {}): Pick<CompletionRecord, 'size' | 'reward'> {
  return { size, reward: reward(over) };
}
const spectacleSize = (L: Layers) => L.confetti + L.cannons * 2 + L.rain;

describe('ladder selection', () => {
  it('tasks climb by size, and an unpaid repeat is only a tick', () => {
    expect(taskRung(rec('S'))).toBe('pop');
    expect(taskRung(rec('M'))).toBe('burst');
    expect(taskRung(rec('L'))).toBe('big');
    expect(taskRung(rec('L', { coins: 0, stars: 0, xp: 0 }))).toBe('tick');
  });

  it('cards land on milestone or spectacle', () => {
    expect(cardRung('levelUp')).toBe('milestone');
    expect(cardRung('questClaim')).toBe('milestone');
    expect(cardRung('gift')).toBe('milestone');
    expect(cardRung('goal')).toBe('spectacle');
    expect(cardRung('unlock', { unlockKind: 'island' })).toBe('spectacle');
    expect(cardRung('unlock', { unlockKind: 'shop' })).toBe('milestone');
    expect(cardRung('home', { homeStage: 3 })).toBe('spectacle');
    expect(cardRung('home', { homeStage: 1 })).toBe('milestone');
  });

  it('every task rung is bigger than the one below it, in every layer that scales', () => {
    const env = { intensity: 'standard', reducedMotion: false } as const;
    const rungs = ['tick', 'pop', 'burst', 'big'] as const;
    for (let i = 1; i < rungs.length; i++) {
      const lo = layersFor(rungs[i - 1], env);
      const hi = layersFor(rungs[i], env);
      expect(spectacleSize(hi), rungs[i]).toBeGreaterThan(spectacleSize(lo));
      expect(hi.pop).toBeGreaterThan(lo.pop);
      expect(hi.ring).toBeGreaterThan(lo.ring);
      expect(hi.flyers).toBeGreaterThan(lo.flyers);
      expect(hi.world).toBeGreaterThan(lo.world);
      expect(hi.afterglow).toBeGreaterThanOrEqual(lo.afterglow);
      expect(hi.duck).toBeLessThanOrEqual(lo.duck);
    }
    expect(spectacleSize(layersFor('spectacle', env))).toBeGreaterThan(spectacleSize(layersFor('big', env)));
  });

  it('intensity scales the spectacle: calm < standard < party, always inside the particle budget', () => {
    for (const rung of RUNGS) {
      const sizes = INTENSITIES.map((intensity) => spectacleSize(layersFor(rung, { intensity, reducedMotion: false })));
      expect(sizes[0], rung).toBeLessThanOrEqual(sizes[1]);
      expect(sizes[1], rung).toBeLessThanOrEqual(sizes[2]);
      for (const s of sizes) expect(s).toBeLessThanOrEqual(PARTICLE_BUDGET);
    }
    const calm = layersFor('big', { intensity: 'calm', reducedMotion: false });
    expect(calm.cannons).toBe(0);
    expect(calm.rain).toBe(0);
    expect(calm.bloom).toBe(0);
    expect(calm.hitStop).toBe(0);
    expect(calm.haptic).toBe('success');
    expect(calm.confetti).toBeGreaterThan(0);
  });

  it('reduced motion keeps the reward and drops everything that moves or flashes', () => {
    for (const rung of RUNGS) {
      for (const intensity of INTENSITIES) {
        const L = layersFor(rung, { intensity, reducedMotion: true });
        expect(spectacleSize(L)).toBe(0);
        expect(L.pop).toBe(0);
        expect(L.bloom).toBe(0);
        expect(L.flyers).toBe(0);
        expect(L.hitStop).toBe(0);
        expect(L.ring).toBe(0);
        // still rewarding: sparkles, a haptic, sound ducking and (on paid rungs) a glow
        expect(L.sparkles).toBeGreaterThan(0);
        expect(L.haptic).toBe(LADDER[rung].haptic);
      }
    }
  });

  it('low quality halves the particles', () => {
    const full = layersFor('big', { intensity: 'standard', reducedMotion: false });
    const low = layersFor('big', { intensity: 'standard', reducedMotion: false, lowQuality: true });
    expect(low.confetti).toBe(Math.round(full.confetti / 2));
  });

  it('flyer counts follow the amount and never flood', () => {
    expect(flyerCount(0, 'coins', 9)).toBe(0);
    expect(flyerCount(10, 'coins', 0)).toBe(0);
    expect(flyerCount(10, 'coins', 9)).toBe(3);
    expect(flyerCount(60, 'coins', 9)).toBe(7);
    expect(flyerCount(5000, 'coins', 9)).toBe(9);
    expect(flyerCount(1, 'stars', 9)).toBe(1);
    expect(flyerCount(3, 'stars', 9)).toBe(3);
    expect(flyerCount(40, 'stars', 9)).toBe(6);
    expect(flyerCount(25, 'xp', 9)).toBe(1);
    expect(flyerCount(500, 'xp', 9)).toBe(4);
  });
});

describe('rhythm moments', () => {
  it('marks the first task of the day and streak milestones on it', () => {
    const first = taskMoments(rec('S', { tasksToday: 1, streakDays: 7 }), null);
    expect(hasMoment(first, 'firstToday')).toBe(true);
    expect(first.find((m) => m.kind === 'streak')?.label).toBe('7 days in a row!');
    expect(hasMoment(taskMoments(rec('S', { tasksToday: 1, streakDays: 8 }), null), 'streak')).toBe(false);
    // the streak moment belongs to the task that grew it, not to every task of that day
    expect(hasMoment(taskMoments(rec('S', { tasksToday: 2, streakDays: 7 }), null), 'streak')).toBe(false);
  });

  it('streak milestones are arrivals only', () => {
    for (const d of [3, 7, 14, 30, 100, 365, 400, 730]) expect(isStreakMilestone(d), String(d)).toBe(true);
    for (const d of [0, 1, 2, 4, 8, 99, 366, 401]) expect(isStreakMilestone(d), String(d)).toBe(false);
  });

  it('"last one for today" needs a Today task and an empty Today list', () => {
    const r = rec('M', { tasksToday: 3 });
    expect(hasMoment(taskMoments(r, { openToday: 0, wasOnToday: true }), 'dayClear')).toBe(true);
    expect(hasMoment(taskMoments(r, { openToday: 1, wasOnToday: true }), 'dayClear')).toBe(false);
    expect(hasMoment(taskMoments(r, { openToday: 0, wasOnToday: false }), 'dayClear')).toBe(false);
    expect(hasMoment(taskMoments(r, null), 'dayClear')).toBe(false);
    expect(hasMoment(taskMoments(r, null), 'combo')).toBe(true);
  });

  it('an unpaid completion carries no moment at all', () => {
    expect(taskMoments(rec('M', { coins: 0, stars: 0, xp: 0, tasksToday: 1, streakDays: 7 }), { openToday: 0, wasOnToday: true })).toEqual([]);
  });
});

describe('combo phrase', () => {
  const keys: Key[] = Object.values(MOODS).map((m) => ({ root: m.root, scale: m.scale }));

  it('every note of every figure is in the key of the island music', () => {
    for (const key of keys) {
      const classes = new Set(SCALES[key.scale].map((s) => (((key.root + s) % 12) + 12) % 12));
      const penta = new Set(pentatonicClasses(key));
      for (const p of penta) expect(classes.has(p)).toBe(true);
      for (const rung of RUNGS) {
        for (let n = 0; n < 24; n++) {
          for (const note of comboFigure(key, n, rung)) {
            expect(classes.has(((note.midi % 12) + 12) % 12), `${key.scale} n${n} ${rung} ${note.role}`).toBe(true);
          }
        }
      }
    }
  });

  it('the tune rises over the day, in small steps, and is capped', () => {
    const key = keys[0];
    expect(comboMidi(key, 0)).toBeLessThan(comboMidi(key, 4));
    expect(comboMidi(key, 4)).toBeLessThan(comboMidi(key, 8));
    expect(comboMidi(key, 8)).toBeLessThan(comboMidi(key, 15));
    for (let n = 1; n < COMBO_CONTOUR.length; n++) expect(Math.abs(comboStep(n) - comboStep(n - 1))).toBeLessThanOrEqual(2);
    const top = Math.max(...COMBO_CONTOUR);
    for (let n = 0; n < 500; n++) {
      expect(comboStep(n)).toBeLessThanOrEqual(top);
      expect(comboStep(n)).toBeGreaterThanOrEqual(0);
    }
    // a very long day keeps riffing on the last bar instead of climbing out of range
    expect(comboStep(16)).toBe(COMBO_CONTOUR[12]);
    expect(comboStep(20)).toBe(COMBO_CONTOUR[12]);
    expect(comboMidi(key, 400)).toBeLessThanOrEqual(key.root + 24);
  });

  it('is deterministic, and bigger rungs play fuller figures around the same melody note', () => {
    const key = keys[0];
    expect(comboFigure(key, 5, 'burst')).toEqual(comboFigure(key, 5, 'burst'));
    const sizes = (['tick', 'pop', 'burst', 'big'] as const).map((r) => comboFigure(key, 5, r).length);
    expect(sizes[0]).toBeLessThanOrEqual(sizes[1]);
    expect(sizes[1]).toBeLessThan(sizes[2]);
    expect(sizes[2]).toBeLessThan(sizes[3]);
    for (const r of ['tick', 'pop', 'burst', 'big'] as const) {
      expect(comboFigure(key, 5, r).find((f) => f.role === 'main')?.midi).toBe(comboMidi(key, 5));
    }
  });

  it('fanfares are moved into the key by the smallest shift', () => {
    for (const key of keys) {
      const s = keyShift(key);
      expect(s).toBeGreaterThanOrEqual(-5);
      expect(s).toBeLessThanOrEqual(6);
    }
    expect(keyShift({ root: 60, scale: 'major' })).toBe(0);
    expect(keyShift({ root: 62, scale: 'major' })).toBe(2);
    expect(keyShift({ root: 57, scale: 'minor' })).toBe(0);
  });
});
