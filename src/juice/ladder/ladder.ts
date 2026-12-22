/**
 * The reward ladder (GDD §11.1): which rung an event stands on, and exactly what each layer of the
 * celebration does on that rung. Pure: the controller reads a `Layers` object and plays it, so the whole
 * design is one table that can be read, tuned and unit tested in one place.
 *
 *   tick < pop < burst < big < milestone < spectacle
 *
 * Tasks climb the first four by size (an unpaid repeat is a tick); cards for level-ups, bonus quests, gifts
 * and home stages are milestones; a goal built, an island charted and the finished home are spectacles.
 */
import type { CelebrationKind } from '../../core/events';
import type { CompletionRecord } from '../../core/types';
import type { HapticPattern } from '../fx/haptics';

export const RUNGS = ['tick', 'pop', 'burst', 'big', 'milestone', 'spectacle'] as const;
export type Rung = (typeof RUNGS)[number];

export const INTENSITIES = ['calm', 'standard', 'party'] as const;
export type CelebrationIntensity = (typeof INTENSITIES)[number];

export interface Layers {
  rung: Rung;
  /* impact */
  /** Seconds the burst waits after the hit: the held breath of an impact. */
  hitStop: number;
  /** Screen pop strength (0 = none). */
  pop: number;
  /** Impact ring radius in px (0 = none). */
  ring: number;
  /** Local glow opacity at the point of impact. */
  glow: number;
  /** Screen-wide warm bloom opacity (0 = none; capped and rate limited by fx/flashGuard). */
  bloom: number;
  /** Confetti pieces from the point of impact. */
  confetti: number;
  /** Pieces from each of the two bottom-corner cannons. */
  cannons: number;
  /** Pieces falling from the top. */
  rain: number;
  /** Share of coin and star pieces in the confetti. */
  treasure: number;
  /** Still sparkles (what reduced motion and calm show instead of confetti). */
  sparkles: number;
  /* payout */
  /** Most coin / star / XP pieces that fly to the HUD. 0 = the counters tick up on their own. */
  flyers: number;
  /** Seconds a piece takes to reach the HUD. */
  flight: number;
  /* afterglow */
  /** In-world burst strength around the player (0 = none). */
  world: number;
  /** Seconds of slow island sparkle after the burst. */
  afterglow: number;
  /* sound + touch */
  haptic: HapticPattern;
  /** Music level while the moment plays (1 = untouched). */
  duck: number;
  /** Seconds the music stays down for a moment that has no card. */
  duckFor: number;
}

interface Row {
  hitStop: number;
  pop: number;
  ring: number;
  glow: number;
  bloom: number;
  confetti: number;
  cannons: number;
  rain: number;
  treasure: number;
  sparkles: number;
  flyers: number;
  flight: number;
  world: number;
  afterglow: number;
  haptic: HapticPattern;
  duck: number;
  duckFor: number;
}

/** The ladder at standard intensity with full motion. */
export const LADDER: Record<Rung, Row> = {
  tick: { hitStop: 0, pop: 0, ring: 34, glow: 0, bloom: 0, confetti: 0, cannons: 0, rain: 0, treasure: 0, sparkles: 4, flyers: 0, flight: 0.5, world: 0.3, afterglow: 0, haptic: 'tick', duck: 1, duckFor: 0 },
  pop: { hitStop: 0.04, pop: 0.45, ring: 56, glow: 0.34, bloom: 0, confetti: 26, cannons: 0, rain: 0, treasure: 0.14, sparkles: 6, flyers: 6, flight: 0.56, world: 0.7, afterglow: 0.8, haptic: 'success', duck: 0.75, duckFor: 1.1 },
  burst: { hitStop: 0.06, pop: 0.8, ring: 74, glow: 0.44, bloom: 0, confetti: 48, cannons: 0, rain: 0, treasure: 0.16, sparkles: 8, flyers: 9, flight: 0.62, world: 1, afterglow: 1.2, haptic: 'success', duck: 0.6, duckFor: 1.5 },
  big: { hitStop: 0.09, pop: 1.25, ring: 104, glow: 0.55, bloom: 0.1, confetti: 84, cannons: 28, rain: 60, treasure: 0.2, sparkles: 12, flyers: 14, flight: 0.7, world: 1.4, afterglow: 2.2, haptic: 'big', duck: 0.4, duckFor: 2.4 },
  milestone: { hitStop: 0.07, pop: 0.9, ring: 90, glow: 0.5, bloom: 0.08, confetti: 60, cannons: 0, rain: 0, treasure: 0.3, sparkles: 10, flyers: 10, flight: 0.66, world: 1.1, afterglow: 1.6, haptic: 'success', duck: 0.4, duckFor: 2 },
  spectacle: { hitStop: 0.11, pop: 1.4, ring: 130, glow: 0.6, bloom: 0.14, confetti: 100, cannons: 36, rain: 130, treasure: 0.3, sparkles: 16, flyers: 16, flight: 0.74, world: 1.5, afterglow: 3.5, haptic: 'big', duck: 0.3, duckFor: 3 }
};

/** A task's rung: an unpaid repeat is a tick, otherwise small / medium / large. */
export function taskRung(record: Pick<CompletionRecord, 'size' | 'reward'>): Rung {
  const r = record.reward;
  if (r.coins === 0 && r.stars === 0 && r.xp === 0) return 'tick';
  return record.size === 'L' ? 'big' : record.size === 'M' ? 'burst' : 'pop';
}

/** A card's rung. `detail` narrows the kinds that span two rungs. */
export function cardRung(kind: CelebrationKind, detail: { unlockKind?: string; homeStage?: number } = {}): Rung {
  switch (kind) {
    case 'task':
      return 'burst';
    case 'bigTask':
      return 'big';
    case 'goal':
      return 'spectacle';
    case 'unlock':
      return detail.unlockKind === 'island' ? 'spectacle' : 'milestone';
    case 'home':
      return detail.homeStage === 3 ? 'spectacle' : 'milestone';
    case 'purchase':
      return 'tick';
    default:
      return 'milestone';
  }
}

export interface LayerEnv {
  intensity: CelebrationIntensity;
  reducedMotion: boolean;
  /** Low graphics quality halves the particle counts. */
  lowQuality?: boolean;
}

const SCALE: Record<CelebrationIntensity, { particles: number; pop: number; world: number; flyers: number }> = {
  calm: { particles: 0.45, pop: 0.5, world: 0.6, flyers: 0.6 },
  standard: { particles: 1, pop: 1, world: 1, flyers: 1 },
  party: { particles: 1.5, pop: 1.15, world: 1.25, flyers: 1.3 }
};

/** Confetti pieces one celebration may ask for in total, whatever the intensity. */
export const PARTICLE_BUDGET = 300;

/** The layers of one rung for the player's settings. */
export function layersFor(rung: Rung, env: LayerEnv): Layers {
  const row = LADDER[rung];
  const s = SCALE[env.intensity];
  const q = env.lowQuality ? 0.5 : 1;
  const calm = env.intensity === 'calm';
  const party = env.intensity === 'party';
  if (env.reducedMotion) {
    // Calm but still rewarding: colour, sound, a gentle tick-up. Nothing bursts, flies, shakes or flashes.
    return {
      rung,
      hitStop: 0,
      pop: 0,
      ring: 0,
      glow: Math.min(0.3, row.glow * 0.6),
      bloom: 0,
      confetti: 0,
      cannons: 0,
      rain: 0,
      treasure: 0,
      sparkles: Math.round(row.sparkles * (calm ? 0.6 : 1)),
      flyers: 0,
      flight: 0,
      world: row.world * 0.6,
      afterglow: row.afterglow * 0.5,
      haptic: row.haptic,
      duck: row.duck,
      duckFor: row.duckFor
    };
  }
  let confetti = Math.round(row.confetti * s.particles * q);
  let cannons = calm ? 0 : Math.round(row.cannons * s.particles * q);
  // party lets a medium task rain a little too
  let rain = calm ? 0 : Math.round((row.rain + (party && rung === 'burst' ? 36 : 0)) * s.particles * q);
  const total = confetti + cannons * 2 + rain;
  if (total > PARTICLE_BUDGET) {
    const k = PARTICLE_BUDGET / total;
    confetti = Math.floor(confetti * k);
    cannons = Math.floor(cannons * k);
    rain = Math.floor(rain * k);
  }
  return {
    rung,
    hitStop: calm ? 0 : row.hitStop,
    pop: row.pop * s.pop,
    ring: row.ring,
    glow: calm ? row.glow * 0.6 : row.glow,
    bloom: calm ? 0 : row.bloom,
    confetti,
    cannons,
    rain,
    treasure: row.treasure,
    sparkles: calm ? row.sparkles : 0,
    flyers: Math.max(row.flyers > 0 ? 2 : 0, Math.round(row.flyers * s.flyers)),
    flight: row.flight,
    world: row.world * s.world,
    afterglow: row.afterglow * (calm ? 0.7 : party ? 1.3 : 1),
    haptic: calm && row.haptic === 'big' ? 'success' : row.haptic,
    duck: row.duck,
    duckFor: row.duckFor
  };
}

/** How many pieces fly to one HUD counter for an amount: enough to feel like the amount, never a flood. */
export function flyerCount(amount: number, slot: 'coins' | 'stars' | 'xp', max: number): number {
  if (amount <= 0 || max <= 0) return 0;
  if (slot === 'stars') return Math.min(amount, Math.max(1, Math.min(6, max)));
  if (slot === 'xp') return Math.min(4, Math.max(1, Math.round(amount / 20)), max);
  return Math.min(max, Math.max(3, Math.round(Math.sqrt(amount) * 0.9)));
}
