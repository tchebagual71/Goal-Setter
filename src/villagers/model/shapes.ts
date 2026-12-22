/**
 * Geometry for the villager models: sculpted orbs, ears, limbs and tails. OWNER: villagers.
 * Built on the avatar's modelling helpers; every result carries position, smooth normal, uv and a `shade` attribute
 * (brightness baked into the vertex colour). Results are cached by their parameters and never disposed.
 */
import * as THREE from 'three';
import { sculpt } from '../../avatar';

export type V3 = [number, number, number];

const cache = new Map<string, THREE.BufferGeometry>();
const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
export function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) {
    g = make();
    cache.set(key, g);
  }
  return g;
}
export const keyOf = (...n: (number | string | undefined)[]): string => n.map((v) => (typeof v === 'number' ? r4(v) : (v ?? ''))).join(':');

// Small maths of our own (and `loft` below as a function), so this module touches the avatar's helpers only when a
// model is actually built: tests that stand in for the avatar module can still load the villagers.
export const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const gauss = (x: number, w: number): number => Math.exp(-(x * x) / (w * w));

export interface OrbOpts {
  w?: number;
  h?: number;
  /** Radius multiplier by unit direction: cheeks, brows, flat faces. */
  shape?: (x: number, y: number, z: number) => number;
  tone?: (x: number, y: number, z: number) => number;
}

/** Default shading of a rounded form: a touch darker underneath, like soft ambient light. */
export const underTone = (x: number, y: number): number => 1 - 0.13 * smooth(0.05, 0.95, -y) - 0.03 * x * 0;

/** Ellipsoid whose radius is modulated per direction. Not cached (callers cache with their own key). */
export function orb(rx: number, ry: number, rz: number, o: OrbOpts = {}): THREE.BufferGeometry {
  const w = o.w ?? 16;
  const h = o.h ?? 12;
  const m = sculpt.newMesh();
  for (let i = 0; i <= h; i++) {
    const th = (i / h) * Math.PI;
    for (let j = 0; j <= w; j++) {
      const az = (j / w) * Math.PI * 2;
      const x = Math.sin(th) * Math.sin(az);
      const y = Math.cos(th);
      const z = Math.sin(th) * Math.cos(az);
      const k = o.shape ? o.shape(x, y, z) : 1;
      m.pos.push(x * rx * k, y * ry * k, z * rz * k);
      m.uv.push(j / w, 1 - i / h);
      m.shade.push(o.tone ? o.tone(x, y, z) : underTone(x, y));
    }
  }
  sculpt.stitch(m, 0, h + 1, w + 1);
  return sculpt.toGeometry(m);
}

/** A cached plain orb. */
export const ball = (rx: number, ry = rx, rz = rx, w = 12, h = 9): THREE.BufferGeometry => cached(keyOf('ball', rx, ry, rz, w, h), () => orb(rx, ry, rz, { w, h }));

/**
 * Flat leaf-like form standing up from the origin: ears, fins, feathers. `width(t)` and `thick(t)` are half sizes
 * along its height `h` (t = 0 base .. 1 tip), `bend(t)` pushes it back (−Z) and `lean(t)` sideways (+X).
 */
export function leaf(o: { h: number; width: (t: number) => number; thick: (t: number) => number; bend?: (t: number) => number; lean?: (t: number) => number; rows?: number; seg?: number; cup?: number }): THREE.BufferGeometry {
  const rows = o.rows ?? 7;
  const seg = o.seg ?? 10;
  const m = sculpt.newMesh();
  for (let i = 0; i <= rows + 1; i++) {
    const t = Math.min(1, i / rows);
    const tip = i === rows + 1;
    const wd = tip ? 0 : Math.max(0.0005, o.width(t));
    const th = tip ? 0 : Math.max(0.0005, o.thick(t));
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      // A cupped ear: the front face sinks in towards the middle.
      const dent = o.cup && cz > 0 ? o.cup * th * 1.6 * cz * (1 - sx * sx) * Math.sin(Math.PI * Math.min(1, t * 1.1)) : 0;
      m.pos.push(sx * wd + (o.lean ? o.lean(t) : 0), t * o.h, cz * th - dent - (o.bend ? o.bend(t) : 0));
      m.uv.push(j / seg, t);
      m.shade.push(1 - 0.1 * (1 - t) - (o.cup && cz > 0 ? 0.1 * (1 - sx * sx) : 0));
    }
  }
  sculpt.stitch(m, 0, rows + 2, seg + 1, true);
  // Close the base.
  const c = m.pos.length / 3;
  m.pos.push(o.lean ? o.lean(0) : 0, 0, -(o.bend ? o.bend(0) : 0));
  m.uv.push(0.5, 0);
  m.shade.push(0.9);
  for (let j = 0; j < seg; j++) m.idx.push(c, j + 1, j);
  return sculpt.toGeometry(m);
}

/** Round tube through points with a radius per point (limbs, tails, antlers). */
export function tube(pts: V3[], radius: (t: number) => number, o: { seg?: number; steps?: number; flat?: number; tone?: (t: number, a: number) => number } = {}): THREE.BufferGeometry {
  return sculpt.sweep(pts, { seg: o.seg ?? 8, steps: o.steps ?? 8, width: radius, thick: (t) => radius(t) * (o.flat ?? 1), tone: o.tone });
}

export const loft: typeof sculpt.loft = (rings, o) => sculpt.loft(rings, o);
export type Ring = sculpt.Ring;

/** Blend two hex colours (t = 0 → a, 1 → b). */
export function mixHex(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
/** Darker (k > 0) or lighter (k < 0) by a fraction. */
export const shadeHex = (hex: string, k: number): string => (k >= 0 ? mixHex(hex, '#2a1f2e', k) : mixHex(hex, '#ffffff', -k));
export function lumaHex(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** Plain cached box (12 triangles), for thin flat things where rounded edges would be wasted. */
export const box = (w: number, h: number, d: number): THREE.BufferGeometry => cached(keyOf('box', w, h, d), () => new THREE.BoxGeometry(w, h, d));

/** A fur accent that would look odd as a muzzle (a blue or lilac one) gives way to a pale tint of the coat. */
export function naturalAccent(body: string, accent: string): string {
  const n = parseInt(accent.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(1, Math.max(r, g, b));
  return sat < 0.12 || (r >= g && g >= b - 8) ? accent : mixHex(body, '#ffffff', 0.62);
}
