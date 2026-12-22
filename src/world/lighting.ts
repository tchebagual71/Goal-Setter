/** Day/night lighting keyframes. Pure: hour → light colors/intensities/sun direction. */

export interface LightingState {
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  /** Background / far fog tint. */
  sky: string;
  /** 0 = full day, 1 = deep night: drives lamps, fireflies, stars. */
  night: number;
  /** Normalized direction the light comes FROM. */
  sunDir: [number, number, number];
}

interface Key {
  h: number;
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  sun: string;
  sunI: number;
  sky: string;
  night: number;
}

/**
 * Intensities are in "albedo units": the renderer does no tone mapping (see the Canvas in core/App.tsx), so a
 * surface facing the sun shows `albedo × (sun × sunColor + hemi × hemiSky)`. Day adds up to ~1.0 on every
 * channel, which is what makes authored colours (snow, pastels) appear as authored instead of grey.
 * Mood comes from the SUN colour and the sky; the hemisphere fill stays close to neutral at dawn and dusk,
 * because a strongly orange/pink ambient multiplies greens into olive-brown.
 */
const NIGHT: Omit<Key, 'h'> = { hemiSky: '#6f84e0', hemiGround: '#363f86', hemi: 0.32, sun: '#9db4ff', sunI: 0.36, sky: '#1d2550', night: 1 };
const DAWN: Omit<Key, 'h'> = { hemiSky: '#f3ecf6', hemiGround: '#a79db3', hemi: 0.44, sun: '#ffd6c2', sunI: 0.54, sky: '#f9b7c8', night: 0.35 };
const DAY: Omit<Key, 'h'> = { hemiSky: '#f0f6ff', hemiGround: '#bdb7a2', hemi: 0.4, sun: '#fffaf0', sunI: 0.66, sky: '#9fdcf5', night: 0 };
const DUSK: Omit<Key, 'h'> = { hemiSky: '#ece8f4', hemiGround: '#9a90a8', hemi: 0.43, sun: '#ffc999', sunI: 0.54, sky: '#f59d72', night: 0.45 };

/** three.js divides Lambert diffuse by π; multiplying here keeps the keyframes in albedo units. */
const UNIT = Math.PI;

const KEYS: Key[] = [
  { h: 0, ...NIGHT },
  { h: 4.6, ...NIGHT },
  { h: 6.2, ...DAWN },
  { h: 8.0, ...DAY },
  { h: 16.6, ...DAY },
  { h: 18.6, ...DUSK },
  { h: 20.6, ...NIGHT },
  { h: 24, ...NIGHT }
];

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function lerpHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return `#${((1 << 24) | (c[0] << 16) | (c[1] << 8) | c[2]).toString(16).slice(1)}`;
}

export function lightingAt(hour: number): LightingState {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = b.h === a.h ? 0 : (h - a.h) / (b.h - a.h);
  const s = t * t * (3 - 2 * t);
  // The sun arcs east → west, but always as a three-quarter light: never straight overhead and never from
  // behind the camera, so every form shows a lit side, a half-tone and an inked shade side. The moon sits high
  // to the left.
  let dir: [number, number, number];
  if (h >= 5 && h <= 19.5) {
    const p = (h - 5) / 14.5; // 0..1
    const az = Math.PI * p;
    const el = 0.42 + Math.sin(Math.PI * p) * 0.62;
    dir = [Math.cos(az) * 0.78 - Math.sin(az) * 0.34, el, 0.36];
  } else {
    dir = [-0.5, 0.95, 0.34];
  }
  const len = Math.hypot(dir[0], dir[1], dir[2]);
  return {
    hemiSky: lerpHex(a.hemiSky, b.hemiSky, s),
    hemiGround: lerpHex(a.hemiGround, b.hemiGround, s),
    hemiIntensity: (a.hemi + (b.hemi - a.hemi) * s) * UNIT,
    sunColor: lerpHex(a.sun, b.sun, s),
    sunIntensity: (a.sunI + (b.sunI - a.sunI) * s) * UNIT,
    sky: lerpHex(a.sky, b.sky, s),
    night: a.night + (b.night - a.night) * s,
    sunDir: [dir[0] / len, dir[1] / len, dir[2] / len]
  };
}
