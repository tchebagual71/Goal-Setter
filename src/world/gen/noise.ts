/** Small deterministic noise helpers for island generation. Pure functions only. */
import type { Rng } from '../../core/rng';

export interface Harmonic {
  k: number;
  amp: number;
  phase: number;
}

/** Periodic angular noise: a few seeded sine harmonics (seamless around the circle). */
export function makeHarmonics(rng: Rng, ks: readonly number[], amps: readonly number[]): Harmonic[] {
  return ks.map((k, i) => ({ k, amp: amps[i] * (0.7 + rng() * 0.6), phase: rng() * Math.PI * 2 }));
}

export function evalHarmonics(h: readonly Harmonic[], theta: number): number {
  let s = 0;
  for (let i = 0; i < h.length; i++) s += h[i].amp * Math.sin(h[i].k * theta + h[i].phase);
  return s;
}

function hash2(ix: number, iz: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth 2D value noise in [0,1). */
export function valueNoise2D(seed: number): (x: number, z: number) => number {
  return (x: number, z: number) => {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const sx = fx * fx * (3 - 2 * fx);
    const sz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz, seed);
    const b = hash2(ix + 1, iz, seed);
    const c = hash2(ix, iz + 1, seed);
    const d = hash2(ix + 1, iz + 1, seed);
    return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
  };
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

/** Signed smallest difference between two angles, in (-PI, PI]. */
export function angleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}
