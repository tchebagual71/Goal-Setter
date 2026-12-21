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

const NIGHT: Omit<Key, 'h'> = { hemiSky: '#7383d2', hemiGround: '#343a6a', hemi: 1.0, sun: '#b3c4ff', sunI: 0.75, sky: '#1d2550', night: 1 };
const DAWN: Omit<Key, 'h'> = { hemiSky: '#ffc3d2', hemiGround: '#7a6a8a', hemi: 0.9, sun: '#ffc9a3', sunI: 1.1, sky: '#f9b7c8', night: 0.35 };
const DAY: Omit<Key, 'h'> = { hemiSky: '#d8f0ff', hemiGround: '#a39a7c', hemi: 0.95, sun: '#fff6e4', sunI: 1.45, sky: '#9fdcf5', night: 0 };
const DUSK: Omit<Key, 'h'> = { hemiSky: '#ffb98a', hemiGround: '#6f5068', hemi: 0.9, sun: '#ff9c62', sunI: 1.15, sky: '#f59d72', night: 0.45 };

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
  // Sun arcs east → west during the day; the moon sits high in the south-west at night.
  let dir: [number, number, number];
  if (h >= 5 && h <= 19.5) {
    const p = (h - 5) / 14.5; // 0..1
    const az = Math.PI * p;
    const el = 0.35 + Math.sin(Math.PI * p) * 0.9;
    dir = [Math.cos(az) * 0.9, el, 0.65];
  } else {
    dir = [-0.35, 1.1, 0.55];
  }
  const len = Math.hypot(dir[0], dir[1], dir[2]);
  return {
    hemiSky: lerpHex(a.hemiSky, b.hemiSky, s),
    hemiGround: lerpHex(a.hemiGround, b.hemiGround, s),
    hemiIntensity: a.hemi + (b.hemi - a.hemi) * s,
    sunColor: lerpHex(a.sun, b.sun, s),
    sunIntensity: a.sunI + (b.sunI - a.sunI) * s,
    sky: lerpHex(a.sky, b.sky, s),
    night: a.night + (b.night - a.night) * s,
    sunDir: [dir[0] / len, dir[1] / len, dir[2] / len]
  };
}
