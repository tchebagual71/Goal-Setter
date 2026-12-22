/**
 * Adaptive quality ('auto' setting), as pure state and math; `AdaptiveQuality` (scene/Helpers.tsx) feeds it frame
 * times and applies the result. Going down is quick, one step for every slow window; going back up is rare and slow
 * (at most `MAX_RAISES` times, after a wait that doubles with every drop), so the picture never pumps up and down.
 */

/** Frames are judged in windows of this many seconds. */
export const WINDOW_S = 2;
/** Mean frame time above which quality drops (under 50 fps). */
export const SLOW_FRAME_S = 0.02;
/** Mean frame time that counts as comfortable. A 60 Hz display cannot go under 16.7 ms, so this sits just above. */
export const GOOD_FRAME_S = 0.0175;
/** Comfortable windows in a row before a raise, after the first drop; doubles with each further drop. */
export const RAISE_WAIT = 8;
const RAISE_WAIT_MAX = 64;
export const MAX_RAISES = 2;
/** One frame longer than this is a pause (background tab, a sleeping phone), not a frame rate. */
export const PAUSE_S = 1;
const DPR_STEP = 0.25;
const PARTICLE_STEP = 0.2;
const PARTICLE_MIN = 0.4;

export interface QualityState {
  dpr: number;
  maxDpr: number;
  /** Share of the weather and firefly particles in use. */
  particles: number;
  /** Shader extras (hatching, cloud shadows, sea glitter...): the last thing to go. */
  extras: boolean;
  /** Current window: seconds, frames and its longest frame. */
  acc: number;
  frames: number;
  worst: number;
  /** Skip the next frame: it began under the governor's reduced pace. */
  skip: boolean;
  good: number;
  drops: number;
  raises: number;
}

export function qualityState(maxDpr: number): QualityState {
  return { dpr: maxDpr, maxDpr, particles: 1, extras: true, acc: 0, frames: 0, worst: 0, skip: false, good: 0, drops: 0, raises: 0 };
}

/** Forget the current window (the app was away). What was learned about the device stays. */
export function resetWindow(s: QualityState): void {
  s.acc = 0;
  s.frames = 0;
  s.worst = 0;
}

/** Comfortable windows needed before the next raise. */
export function raiseWait(drops: number): number {
  return Math.min(RAISE_WAIT_MAX, RAISE_WAIT * 2 ** Math.max(0, drops - 1));
}

/**
 * Take one frame into account. Mutates the state (called every frame, so it never allocates) and returns true when
 * `dpr`, `particles` or `extras` changed. `throttled`: the frame governor is deliberately drawing at about 30 fps.
 */
export function stepQuality(s: QualityState, dt: number, throttled: boolean): boolean {
  if (throttled || dt > PAUSE_S) {
    resetWindow(s);
    s.skip = throttled;
    return false;
  }
  if (s.skip) {
    s.skip = false;
    return false;
  }
  s.acc += dt;
  s.frames++;
  if (dt > s.worst) s.worst = dt;
  if (s.acc < WINDOW_S) return false;
  // The longest frame is left out: a single hitch (a panel loading, a voyage) says nothing about the rate.
  const mean = s.frames > 2 ? (s.acc - s.worst) / (s.frames - 1) : s.acc / s.frames;
  resetWindow(s);
  if (mean > SLOW_FRAME_S) {
    s.good = 0;
    return lower(s);
  }
  if (mean > GOOD_FRAME_S) {
    s.good = 0;
    return false;
  }
  s.good++;
  if (s.drops === 0 || s.raises >= MAX_RAISES || s.good < raiseWait(s.drops)) return false;
  s.good = 0;
  s.raises++;
  return raise(s);
}

function lower(s: QualityState): boolean {
  if (s.dpr <= 1 && s.particles <= PARTICLE_MIN && !s.extras) return false;
  if (s.dpr <= 1 && s.particles <= PARTICLE_MIN) s.extras = false;
  s.particles = Math.max(PARTICLE_MIN, s.particles - PARTICLE_STEP);
  s.dpr = Math.max(Math.min(1, s.maxDpr), s.dpr - DPR_STEP);
  s.drops++;
  return true;
}

function raise(s: QualityState): boolean {
  if (!s.extras) {
    s.extras = true;
    return true;
  }
  s.particles = Math.min(1, s.particles + PARTICLE_STEP);
  s.dpr = Math.min(s.maxDpr, s.dpr + DPR_STEP);
  return true;
}
