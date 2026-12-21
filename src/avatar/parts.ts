/**
 * Data-driven avatar parts. OWNER: avatar.
 * Every style key is a small list of primitives attached to a rig anchor; the Avatar component renders them.
 *
 * Coordinate frames (meters, model faces +Z, feet at origin):
 * - torso: body space (torso spans y 0.245..0.595, hips at 0.27)
 * - head:  head center (radius 0.25)
 * - armL/armR: shoulder pivot, arm hangs along -Y (L is the model's left = +X)
 * - legL/legR: hip joint pivot, sole at y = -0.27
 * - cape / wingL / wingR / tail: animated sub-anchors on the back / head
 */
import type * as THREE from 'three';
import type { AvatarStyle } from '../core/types';
import { alignY, G } from './geo';

export type Anchor = 'torso' | 'head' | 'armL' | 'armR' | 'legL' | 'legR' | 'cape' | 'wingL' | 'wingR' | 'tail';
export const ANCHORS: readonly Anchor[] = ['torso', 'head', 'armL', 'armR', 'legL', 'legR', 'cape', 'wingL', 'wingR', 'tail'];

/** Material slots. 'main'/'mainD'/'accent' resolve to the owning outfit item's colors (mainD = double sided). */
export type MatSlot = 'main' | 'mainD' | 'accent' | 'skin' | 'hair' | 'hairDark' | 'tie' | 'white' | 'dark' | 'gold' | 'glass' | 'leaf' | 'under';

type V3 = [number, number, number];

export interface Part {
  geo: THREE.BufferGeometry;
  mat: MatSlot;
  pos?: V3;
  rot?: V3;
  scl?: V3;
  /** Defaults to the builder's anchor. */
  anchor?: Anchor;
  /** Also emit a mirrored copy (x negated; L/R anchors swapped). */
  sym?: boolean;
  /** Hair only: sits on the crown and is hidden under hats that flatten hair. */
  top?: boolean;
}

export interface ResolvedPart {
  geo: THREE.BufferGeometry;
  mat: MatSlot;
  pos: V3;
  rot: V3;
  scl: V3;
  anchor: Anchor;
  top: boolean;
}

const MIRROR_ANCHOR: Partial<Record<Anchor, Anchor>> = { armL: 'armR', armR: 'armL', legL: 'legR', legR: 'legL', wingL: 'wingR', wingR: 'wingL' };

/** Expand symmetric parts and fill defaults. */
export function expandParts(parts: Part[], anchor: Anchor): ResolvedPart[] {
  const out: ResolvedPart[] = [];
  for (const p of parts) {
    const a = p.anchor ?? anchor;
    const base: ResolvedPart = { geo: p.geo, mat: p.mat, pos: p.pos ?? [0, 0, 0], rot: p.rot ?? [0, 0, 0], scl: p.scl ?? [1, 1, 1], anchor: a, top: !!p.top };
    out.push(base);
    if (p.sym) {
      const ma = MIRROR_ANCHOR[a] ?? a;
      out.push({ ...base, anchor: ma, pos: [-base.pos[0], base.pos[1], base.pos[2]], rot: [base.rot[0], -base.rot[1], -base.rot[2]] });
    }
  }
  return out;
}

function once<T>(make: () => T): () => T {
  let v: T | undefined;
  return () => {
    if (v === undefined) v = make();
    return v;
  };
}

/* ------------------------------------------------------------------ */
/* Hair                                                                */
/* ------------------------------------------------------------------ */

export type HairStyle = AvatarStyle<'hair'>;

const cap = (r = 0.268, y = 0.03, z = -0.035): Part => ({ geo: G.sphere(r, 20, 14), mat: 'hair', pos: [0, y, z], scl: [1.03, 1, 1] });

function bangs(n: number, y: number, spread: number, offset = 0, r = 0.075): Part[] {
  const out: Part[] = [];
  const ring = Math.sqrt(Math.max(0.0001, 0.0625 - y * y)) + 0.012;
  for (let i = 0; i < n; i++) {
    const a = offset + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread);
    out.push({ geo: G.sphere(r, 12, 8), mat: 'hair', pos: [Math.sin(a) * ring, y, Math.cos(a) * ring - 0.01], rot: [-0.5, a, 0], scl: [1, 0.72, 0.5] });
  }
  return out;
}

function spikes(): Part[] {
  const dirs: V3[] = [
    [0, 1, -0.1],
    [0.55, 0.8, 0.05],
    [-0.55, 0.8, 0.05],
    [0.25, 0.75, -0.6],
    [-0.25, 0.75, -0.6],
    [0, 0.55, -0.85],
    [0.25, 0.8, 0.5],
    [-0.25, 0.8, 0.5],
    [0.8, 0.45, -0.3],
    [-0.8, 0.45, -0.3]
  ];
  return dirs.map((d) => {
    const len = Math.hypot(...d);
    const n: V3 = [d[0] / len, d[1] / len, d[2] / len];
    return { geo: G.cone(0.075, 0.18, 6), mat: 'hair' as const, pos: [n[0] * 0.27, 0.03 + n[1] * 0.27, -0.03 + n[2] * 0.27] as V3, rot: alignY(n), top: true };
  });
}

function curls(): Part[] {
  const out: Part[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < 26; i++) {
    const y = 1 - (i / 25) * 1.35;
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const th = i * golden;
    const d: V3 = [Math.cos(th) * rad, y, Math.sin(th) * rad];
    // keep the face clear
    if (d[2] > 0.35 && d[1] < 0.45) continue;
    out.push({ geo: G.ico(0.078, 1), mat: i % 3 === 0 ? 'hairDark' : 'hair', pos: [d[0] * 0.27, 0.03 + d[1] * 0.27, -0.035 + d[2] * 0.27], top: d[1] > 0.55 });
  }
  return out;
}

export const HAIR_BUILDERS: Record<HairStyle, () => Part[]> = {
  bob: once(() => [
    cap(),
    { geo: G.sphere(0.14), mat: 'hair', pos: [0.205, -0.07, -0.02], scl: [0.62, 1.25, 1], sym: true },
    { geo: G.sphere(0.22), mat: 'hair', pos: [0, -0.07, -0.12], scl: [1.18, 0.9, 0.8] },
    ...bangs(5, 0.145, 1.5)
  ]),
  pigtails: once(() => [
    cap(),
    ...bangs(4, 0.15, 1.3),
    { geo: G.sphere(0.1), mat: 'hair', pos: [0.33, -0.08, -0.06], rot: [0, 0, 0.45], scl: [0.8, 1.35, 0.85], sym: true },
    { geo: G.torus(0.042, 0.018), mat: 'tie', pos: [0.27, -0.0, -0.055], rot: [0, Math.PI / 2, 0.4], sym: true }
  ]),
  spiky: once(() => [cap(0.262), ...spikes(), ...bangs(3, 0.16, 0.9, 0, 0.06)]),
  long: once(() => [
    cap(),
    ...bangs(4, 0.15, 1.1, 0.35),
    { geo: G.capsule(0.16, 0.3), mat: 'hair', pos: [0, -0.24, -0.135], scl: [1.38, 1, 0.55] },
    { geo: G.capsule(0.06, 0.24), mat: 'hair', pos: [0.215, -0.17, 0.0], rot: [0, 0, 0.06], sym: true }
  ]),
  bun: once(() => [
    cap(0.262),
    ...bangs(3, 0.155, 0.9, 0, 0.065),
    { geo: G.sphere(0.115), mat: 'hair', pos: [0, 0.27, -0.12], top: true },
    { geo: G.torus(0.085, 0.022), mat: 'tie', pos: [0, 0.2, -0.1], rot: [Math.PI / 2 - 0.5, 0, 0], top: true }
  ]),
  curly: once(() => [cap(0.262), ...curls()]),
  short: once(() => [
    cap(0.264),
    { geo: G.sphere(0.1), mat: 'hair', pos: [0.07, 0.19, 0.155], rot: [-0.4, 0, -0.35], scl: [1.6, 0.6, 0.75] },
    { geo: G.sphere(0.07), mat: 'hair', pos: [-0.12, 0.17, 0.15], rot: [-0.4, -0.5, 0.3], scl: [1.1, 0.6, 0.6] }
  ]),
  ponytail: once(() => [
    cap(),
    ...bangs(4, 0.15, 1.2),
    { geo: G.capsule(0.075, 0.22), mat: 'hair', anchor: 'tail', pos: [0, -0.14, -0.05], rot: [0.35, 0, 0] },
    { geo: G.sphere(0.07), mat: 'hair', anchor: 'tail', pos: [0, -0.28, -0.1] },
    { geo: G.torus(0.05, 0.02), mat: 'tie', anchor: 'tail', pos: [0, -0.01, 0], rot: [Math.PI / 2 - 0.35, 0, 0] }
  ]),
  buzz: once(() => [{ geo: G.sphere(0.257, 20, 14), mat: 'hairDark', pos: [0, 0.02, -0.022], scl: [1.02, 1, 1] }]),
  wavy: once(() => [
    cap(),
    { geo: G.sphere(0.088), mat: 'hair', pos: [0.225, -0.02, -0.04], sym: true },
    { geo: G.sphere(0.082), mat: 'hair', pos: [0.25, -0.13, -0.06], sym: true },
    { geo: G.sphere(0.078), mat: 'hair', pos: [0.215, -0.24, -0.07], sym: true },
    { geo: G.sphere(0.1), mat: 'hair', pos: [0.1, -0.12, -0.2], sym: true },
    { geo: G.sphere(0.095), mat: 'hair', pos: [0.0, -0.24, -0.19] },
    { geo: G.sphere(0.12), mat: 'hair', pos: [0.1, 0.16, 0.13], rot: [-0.6, 0.3, -0.5], scl: [1.4, 0.6, 0.6] },
    { geo: G.sphere(0.1), mat: 'hair', pos: [-0.12, 0.15, 0.13], rot: [-0.6, -0.3, 0.5], scl: [1.3, 0.6, 0.6] }
  ])
};

/* ------------------------------------------------------------------ */
/* Hats                                                                */
/* ------------------------------------------------------------------ */

export type HatStyle = AvatarStyle<'hat'>;
export type HairMode = 'show' | 'flatten' | 'hide';

export const HAT_HAIR_MODE: Record<HatStyle, HairMode> = {
  none: 'show',
  beanie: 'flatten',
  cap: 'flatten',
  strawHat: 'flatten',
  flowerCrown: 'show',
  beret: 'flatten',
  bucketHat: 'flatten',
  wizard: 'flatten',
  crown: 'show',
  bow: 'show',
  headband: 'show',
  bunnyEars: 'show',
  catEars: 'show',
  chefHat: 'flatten',
  topHat: 'flatten',
  hood: 'hide'
};

const band = (): Part => ({ geo: G.torus(0.275, 0.022, Math.PI), mat: 'main', pos: [0, 0.0, -0.03], rot: [-0.35, 0, 0] });

export const HAT_BUILDERS: Record<HatStyle, () => Part[]> = {
  none: once(() => []),
  beanie: once(() => [
    { geo: G.hemi(0.29), mat: 'main', pos: [0, 0.06, -0.025], scl: [1, 1.08, 1] },
    { geo: G.torus(0.284, 0.042), mat: 'accent', pos: [0, 0.07, -0.025], rot: [Math.PI / 2, 0, 0] },
    { geo: G.ico(0.07, 1), mat: 'accent', pos: [0, 0.385, -0.03] }
  ]),
  cap: once(() => [
    { geo: G.hemi(0.285), mat: 'main', pos: [0, 0.075, -0.025] },
    { geo: G.halfCyl(0.2, 0.022), mat: 'accent', pos: [0, 0.09, 0.19], rot: [0.14, 0, 0], scl: [1, 1, 1.15] },
    { geo: G.sphere(0.028), mat: 'accent', pos: [0, 0.358, -0.025] }
  ]),
  strawHat: once(() => [
    { geo: G.cyl(0.17, 0.215, 0.15, 16), mat: 'main', pos: [0, 0.29, -0.025] },
    { geo: G.cyl(0.45, 0.45, 0.024, 24), mat: 'main', pos: [0, 0.215, -0.025] },
    { geo: G.cyl(0.218, 0.222, 0.05, 16), mat: 'accent', pos: [0, 0.245, -0.025] }
  ]),
  flowerCrown: once(() => {
    const out: Part[] = [{ geo: G.torus(0.258, 0.022), mat: 'leaf', pos: [0, 0.15, -0.03], rot: [Math.PI / 2, 0, 0] }];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const p: V3 = [Math.sin(a) * 0.258, 0.165, Math.cos(a) * 0.258 - 0.03];
      out.push({ geo: G.sphere(0.048, 10, 8), mat: i % 2 === 0 ? 'main' : 'accent', pos: p, scl: [1, 0.8, 1] });
      out.push({ geo: G.sphere(0.02, 8, 6), mat: 'gold', pos: [p[0] * 1.12, p[1] + 0.02, p[2] * 1.12 + 0.004] });
    }
    return out;
  }),
  beret: once(() => [
    { geo: G.sphere(0.275, 20, 10), mat: 'main', pos: [0.04, 0.25, -0.03], rot: [0, 0, -0.2], scl: [1.1, 0.32, 1.1] },
    { geo: G.torus(0.24, 0.022), mat: 'accent', pos: [0.03, 0.205, -0.03], rot: [Math.PI / 2, 0.2, 0] },
    { geo: G.cyl(0.014, 0.018, 0.06, 8), mat: 'accent', pos: [0.02, 0.36, -0.03], rot: [0, 0, -0.2] }
  ]),
  bucketHat: once(() => [
    { geo: G.cyl(0.2, 0.27, 0.17, 18), mat: 'main', pos: [0, 0.235, -0.025] },
    { geo: G.cyl(0.27, 0.38, 0.05, 20), mat: 'main', pos: [0, 0.13, -0.025] },
    { geo: G.cyl(0.262, 0.272, 0.04, 18), mat: 'accent', pos: [0, 0.175, -0.025] }
  ]),
  wizard: once(() => [
    { geo: G.cyl(0.42, 0.42, 0.024, 24), mat: 'main', pos: [0, 0.18, -0.025] },
    { geo: G.cone(0.25, 0.58, 16), mat: 'main', pos: [0, 0.46, -0.06], rot: [-0.18, 0, 0.06] },
    { geo: G.cyl(0.24, 0.25, 0.05, 16), mat: 'accent', pos: [0, 0.215, -0.03] },
    { geo: G.ico(0.045, 0), mat: 'gold', pos: [0.045, 0.75, -0.17] }
  ]),
  crown: once(() => {
    const out: Part[] = [{ geo: G.cyl(0.17, 0.165, 0.1, 18), mat: 'main', pos: [0, 0.31, -0.03] }];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      out.push({ geo: G.cone(0.04, 0.1, 6), mat: 'main', pos: [Math.sin(a) * 0.15, 0.4, Math.cos(a) * 0.15 - 0.03] });
      out.push({ geo: G.ico(0.026, 0), mat: 'accent', pos: [Math.sin(a) * 0.172, 0.31, Math.cos(a) * 0.172 - 0.03] });
    }
    return out;
  }),
  bow: once(() => [
    { geo: G.sphere(0.1, 12, 10), mat: 'main', pos: [0.04, 0.3, 0.0], rot: [0, 0, 0.45], scl: [1, 0.68, 0.45] },
    { geo: G.sphere(0.1, 12, 10), mat: 'main', pos: [0.23, 0.24, 0.0], rot: [0, 0, -0.75], scl: [1, 0.68, 0.45] },
    { geo: G.sphere(0.045), mat: 'accent', pos: [0.135, 0.275, 0.01] }
  ]),
  headband: once(() => [band(), { geo: G.sphere(0.04, 10, 8), mat: 'accent', pos: [0.15, 0.22, 0.05], scl: [1, 1, 0.6] }]),
  bunnyEars: once(() => [
    band(),
    { geo: G.capsule(0.048, 0.22), mat: 'main', pos: [0.09, 0.43, -0.09], rot: [-0.2, 0, -0.16], sym: true },
    { geo: G.capsule(0.026, 0.17), mat: 'accent', pos: [0.092, 0.43, -0.058], rot: [-0.2, 0, -0.16], scl: [1, 1, 0.5], sym: true }
  ]),
  catEars: once(() => [
    band(),
    { geo: G.cone(0.08, 0.13, 4), mat: 'main', pos: [0.15, 0.3, -0.07], rot: [-0.25, 0.78, -0.45], sym: true },
    { geo: G.cone(0.045, 0.08, 4), mat: 'accent', pos: [0.15, 0.295, -0.035], rot: [-0.25, 0.78, -0.45], scl: [1, 1, 0.5], sym: true }
  ]),
  chefHat: once(() => [
    { geo: G.cyl(0.232, 0.24, 0.12, 18), mat: 'accent', pos: [0, 0.2, -0.025] },
    { geo: G.sphere(0.15), mat: 'main', pos: [0, 0.4, -0.025] },
    { geo: G.sphere(0.13), mat: 'main', pos: [0.12, 0.33, -0.025], sym: true },
    { geo: G.sphere(0.13), mat: 'main', pos: [0, 0.33, 0.09] },
    { geo: G.sphere(0.13), mat: 'main', pos: [0, 0.34, -0.13] }
  ]),
  topHat: once(() => [
    { geo: G.cyl(0.31, 0.31, 0.024, 22), mat: 'main', pos: [0, 0.235, -0.025] },
    { geo: G.cyl(0.185, 0.17, 0.32, 18), mat: 'main', pos: [0, 0.41, -0.025] },
    { geo: G.cyl(0.176, 0.174, 0.06, 18), mat: 'accent', pos: [0, 0.285, -0.025] }
  ]),
  hood: once(() => [
    { geo: G.sphere(0.31, 20, 14), mat: 'main', pos: [0, 0.0, -0.09] },
    { geo: G.torus(0.2, 0.035), mat: 'accent', pos: [0, -0.01, 0.155] },
    { geo: G.cone(0.22, 0.2, 14), mat: 'main', pos: [0, -0.24, -0.13] }
  ])
};

/* ------------------------------------------------------------------ */
/* Tops (include the torso and sleeves)                                */
/* ------------------------------------------------------------------ */

export type TopStyle = AvatarStyle<'top'>;

type Sleeve = 'none' | 'short' | 'long' | 'wide' | 'puffy';

function sleeves(kind: Sleeve, mat: MatSlot, cuff: MatSlot = 'accent'): Part[] {
  switch (kind) {
    case 'short':
      return [{ geo: G.cyl(0.064, 0.068, 0.085, 12), mat, anchor: 'armL', pos: [0, -0.04, 0], sym: true }];
    case 'long':
      return [
        { geo: G.cyl(0.062, 0.064, 0.17, 12), mat, anchor: 'armL', pos: [0, -0.085, 0], sym: true },
        { geo: G.torus(0.058, 0.014), mat: cuff, anchor: 'armL', pos: [0, -0.165, 0], rot: [Math.PI / 2, 0, 0], sym: true }
      ];
    case 'wide':
      return [{ geo: G.cyl(0.062, 0.105, 0.18, 12), mat, anchor: 'armL', pos: [0, -0.09, 0], sym: true }];
    case 'puffy':
      return [
        { geo: G.capsule(0.074, 0.1), mat, anchor: 'armL', pos: [0, -0.08, 0], sym: true },
        { geo: G.torus(0.06, 0.016), mat: cuff, anchor: 'armL', pos: [0, -0.17, 0], rot: [Math.PI / 2, 0, 0], sym: true }
      ];
    case 'none':
    default:
      return [];
  }
}

const torso = (mat: MatSlot, scale = 1): Part => ({ geo: G.torso(), mat, scl: [scale, 1, 0.86 * scale] });
const shell = (mat: MatSlot, gap: number): Part => ({ geo: G.torso(gap), mat, scl: [1.045, 1.01, 0.9] });
const collar = (mat: MatSlot, tube = 0.016, R = 0.072): Part => ({ geo: G.torus(R, tube), mat, pos: [0, 0.582, 0], rot: [Math.PI / 2, 0, 0] });
const hoodBack = (mat: MatSlot): Part => ({ geo: G.torus(0.095, 0.05), mat, pos: [0, 0.57, -0.075], rot: [1.15, 0, 0] });
const buttons = (n: number, mat: MatSlot, x = 0, z = 0.158, from = 0.5, step = 0.065): Part[] =>
  Array.from({ length: n }, (_, i) => ({ geo: G.sphere(0.014, 8, 6), mat, pos: [x, from - i * step, z - i * 0.004] as V3 }));

export const TOP_BUILDERS: Record<TopStyle, () => Part[]> = {
  tee: once(() => [torso('main'), ...sleeves('short', 'main'), collar('accent')]),
  hoodie: once(() => [
    torso('main'),
    ...sleeves('long', 'main'),
    hoodBack('main'),
    { geo: G.rbox(0.19, 0.07, 0.03), mat: 'accent', pos: [0, 0.35, 0.152], rot: [-0.15, 0, 0] },
    { geo: G.cyl(0.007, 0.007, 0.08, 6), mat: 'accent', pos: [0.04, 0.52, 0.128], rot: [-0.45, 0, 0], sym: true }
  ]),
  sweater: once(() => [
    torso('main'),
    ...sleeves('long', 'main'),
    collar('accent', 0.026, 0.074),
    { geo: G.torus(0.183, 0.016), mat: 'accent', pos: [0, 0.335, 0], rot: [Math.PI / 2, 0, 0], scl: [1, 0.86, 1] }
  ]),
  overalls: once(() => [
    torso('accent'),
    ...sleeves('short', 'accent', 'accent'),
    { geo: G.cyl(0.18, 0.186, 0.11, 18), mat: 'main', pos: [0, 0.31, 0], scl: [1, 1, 0.88] },
    { geo: G.rbox(0.2, 0.17, 0.04), mat: 'main', pos: [0, 0.41, 0.138], rot: [-0.12, 0, 0] },
    { geo: G.rbox(0.035, 0.18, 0.02), mat: 'main', pos: [0.07, 0.5, 0.115], rot: [-0.55, 0, 0], sym: true },
    { geo: G.sphere(0.016, 8, 6), mat: 'gold', pos: [0.07, 0.465, 0.16], sym: true }
  ]),
  dress: once(() => [
    torso('main'),
    ...sleeves('short', 'main'),
    { geo: G.cyl(0.17, 0.3, 0.22, 20), mat: 'main', pos: [0, 0.22, 0] },
    { geo: G.torus(0.172, 0.02), mat: 'accent', pos: [0, 0.335, 0], rot: [Math.PI / 2, 0, 0], scl: [1, 0.86, 1] },
    collar('accent')
  ]),
  raincoat: once(() => [
    torso('main'),
    ...sleeves('long', 'main'),
    hoodBack('main'),
    { geo: G.cyl(0.184, 0.235, 0.16, 18), mat: 'main', pos: [0, 0.235, 0], scl: [1, 1, 0.9] },
    ...buttons(3, 'accent', 0, 0.158, 0.48, 0.07),
    collar('accent', 0.02)
  ]),
  kimono: once(() => [
    torso('main'),
    ...sleeves('wide', 'main'),
    { geo: G.cyl(0.183, 0.205, 0.13, 18), mat: 'main', pos: [0, 0.26, 0], scl: [1, 1, 0.88] },
    { geo: G.cyl(0.183, 0.183, 0.075, 18), mat: 'accent', pos: [0, 0.37, 0], scl: [1, 1, 0.88] },
    { geo: G.rbox(0.03, 0.16, 0.02), mat: 'accent', pos: [0.04, 0.5, 0.125], rot: [-0.5, 0, -0.55], sym: true }
  ]),
  vest: once(() => [
    torso('accent'),
    ...sleeves('short', 'accent', 'accent'),
    shell('main', 0.75),
    ...buttons(3, 'gold', 0.04, 0.162, 0.45, 0.06),
    collar('accent')
  ]),
  tank: once(() => [
    torso('main'),
    { geo: G.rbox(0.04, 0.1, 0.03), mat: 'main', pos: [0.085, 0.555, 0.02], rot: [0, 0, -0.35], sym: true },
    collar('accent', 0.012, 0.075)
  ]),
  cardigan: once(() => [
    torso('accent'),
    ...sleeves('long', 'main'),
    shell('main', 0.55),
    ...buttons(4, 'accent', 0.045, 0.162, 0.5, 0.055)
  ]),
  puffer: once(() => [
    torso('main', 1.08),
    ...sleeves('puffy', 'main'),
    { geo: G.torus(0.19, 0.03), mat: 'main', pos: [0, 0.34, 0], rot: [Math.PI / 2, 0, 0], scl: [1, 0.9, 1] },
    { geo: G.torus(0.193, 0.03), mat: 'main', pos: [0, 0.43, 0], rot: [Math.PI / 2, 0, 0], scl: [1, 0.9, 1] },
    { geo: G.torus(0.162, 0.028), mat: 'main', pos: [0, 0.515, 0], rot: [Math.PI / 2, 0, 0], scl: [1, 0.9, 1] },
    collar('accent', 0.04, 0.085)
  ]),
  apron: once(() => [
    torso('accent'),
    ...sleeves('short', 'accent', 'accent'),
    { geo: G.rbox(0.24, 0.3, 0.02), mat: 'main', pos: [0, 0.37, 0.15], rot: [-0.08, 0, 0] },
    { geo: G.rbox(0.1, 0.06, 0.012), mat: 'accent', pos: [0, 0.33, 0.165], rot: [-0.08, 0, 0] },
    { geo: G.torus(0.178, 0.012), mat: 'main', pos: [0, 0.4, 0], rot: [Math.PI / 2, 0, 0], scl: [1, 0.86, 1] },
    { geo: G.torus(0.08, 0.012, Math.PI), mat: 'main', pos: [0, 0.52, 0.06], rot: [-0.5, 0, 0] }
  ])
};

/* ------------------------------------------------------------------ */
/* Bottoms                                                             */
/* ------------------------------------------------------------------ */

export type BottomStyle = AvatarStyle<'bottom'>;

const hipBand = (mat: MatSlot): Part => ({ geo: G.hips(), mat, scl: [1, 1, 0.88] });

export const BOTTOM_BUILDERS: Record<BottomStyle, () => Part[]> = {
  shorts: once(() => [
    hipBand('main'),
    { geo: G.cyl(0.074, 0.072, 0.09, 12), mat: 'main', anchor: 'legL', pos: [0, -0.04, 0], sym: true },
    { geo: G.torus(0.072, 0.01), mat: 'accent', anchor: 'legL', pos: [0, -0.085, 0], rot: [Math.PI / 2, 0, 0], sym: true }
  ]),
  pants: once(() => [hipBand('main'), { geo: G.cyl(0.073, 0.067, 0.2, 12), mat: 'main', anchor: 'legL', pos: [0, -0.1, 0], sym: true }]),
  skirt: once(() => [
    hipBand('main'),
    { geo: G.cyl(0.18, 0.26, 0.14, 20), mat: 'main', pos: [0, 0.255, 0], scl: [1, 1, 0.92] },
    { geo: G.torus(0.258, 0.012), mat: 'accent', pos: [0, 0.188, 0], rot: [Math.PI / 2, 0, 0], scl: [1, 0.92, 1] }
  ]),
  leggings: once(() => [hipBand('main'), { geo: G.capsule(0.063, 0.13), mat: 'main', anchor: 'legL', pos: [0, -0.11, 0], sym: true }]),
  cargo: once(() => [
    hipBand('main'),
    { geo: G.cyl(0.08, 0.075, 0.2, 12), mat: 'main', anchor: 'legL', pos: [0, -0.1, 0], sym: true },
    { geo: G.rbox(0.03, 0.06, 0.06), mat: 'accent', anchor: 'legL', pos: [0.075, -0.1, 0], sym: true }
  ]),
  none: once(() => [hipBand('under')])
};

/* ------------------------------------------------------------------ */
/* Shoes                                                               */
/* ------------------------------------------------------------------ */

export type ShoeStyle = AvatarStyle<'shoes'>;

const foot = (mat: MatSlot, sx = 0.95, sy = 0.62, sz = 1.32): Part => ({ geo: G.sphere(0.07, 12, 10), mat, anchor: 'legL', pos: [0, -0.232, 0.022], scl: [sx, sy, sz], sym: true });
const sole = (mat: MatSlot): Part => ({ geo: G.cyl(0.07, 0.07, 0.02, 12), mat, anchor: 'legL', pos: [0, -0.262, 0.022], scl: [0.96, 1, 1.34], sym: true });

/** Bare feet when no shoes are equipped. */
export const BARE_FEET: () => Part[] = once(() => [foot('skin', 0.85, 0.55, 1.15)]);

export const SHOE_BUILDERS: Record<ShoeStyle, () => Part[]> = {
  sneakers: once(() => [foot('main'), sole('white'), { geo: G.rbox(0.05, 0.012, 0.045), mat: 'accent', anchor: 'legL', pos: [0, -0.193, 0.05], rot: [-0.3, 0, 0], sym: true }]),
  boots: once(() => [
    foot('main'),
    sole('accent'),
    { geo: G.cyl(0.069, 0.072, 0.11, 12), mat: 'main', anchor: 'legL', pos: [0, -0.18, 0], sym: true },
    { geo: G.torus(0.069, 0.013), mat: 'accent', anchor: 'legL', pos: [0, -0.125, 0], rot: [Math.PI / 2, 0, 0], sym: true }
  ]),
  sandals: once(() => [
    foot('skin', 0.82, 0.5, 1.15),
    { geo: G.cyl(0.07, 0.07, 0.016, 12), mat: 'main', anchor: 'legL', pos: [0, -0.262, 0.022], scl: [0.92, 1, 1.32], sym: true },
    { geo: G.torus(0.05, 0.011), mat: 'accent', anchor: 'legL', pos: [0, -0.245, 0.045], rot: [Math.PI / 2 - 0.4, 0, 0], scl: [1.1, 1, 1], sym: true }
  ]),
  slippers: once(() => [
    foot('main', 1.08, 0.74, 1.36),
    { geo: G.ico(0.032, 1), mat: 'accent', anchor: 'legL', pos: [0, -0.205, 0.095], sym: true }
  ]),
  rainBoots: once(() => [
    foot('main'),
    sole('dark'),
    { geo: G.cyl(0.076, 0.073, 0.17, 12), mat: 'main', anchor: 'legL', pos: [0, -0.16, 0], sym: true },
    { geo: G.torus(0.076, 0.014), mat: 'accent', anchor: 'legL', pos: [0, -0.075, 0], rot: [Math.PI / 2, 0, 0], sym: true }
  ]),
  loafers: once(() => [
    foot('main', 0.86, 0.5, 1.38),
    sole('dark'),
    { geo: G.rbox(0.07, 0.014, 0.022), mat: 'accent', anchor: 'legL', pos: [0, -0.214, 0.06], rot: [-0.25, 0, 0], sym: true },
    { geo: G.sphere(0.011, 8, 6), mat: 'gold', anchor: 'legL', pos: [0, -0.205, 0.072], sym: true }
  ])
};

/* ------------------------------------------------------------------ */
/* Accessories                                                         */
/* ------------------------------------------------------------------ */

export type AccessoryStyle = AvatarStyle<'accessory'>;

const EYE_X = 0.088;
const EYE_Y = -0.02;

export const ACCESSORY_BUILDERS: Record<AccessoryStyle, () => Part[]> = {
  none: once(() => []),
  glasses: once(() => [
    { geo: G.torus(0.05, 0.009), mat: 'main', anchor: 'head', pos: [EYE_X, EYE_Y, 0.252], rot: [0, 0.34, 0], sym: true },
    { geo: G.cyl(0.05, 0.05, 0.004, 14), mat: 'glass', anchor: 'head', pos: [EYE_X, EYE_Y, 0.252], rot: [Math.PI / 2, 0, -0.34], sym: true },
    { geo: G.cyl(0.007, 0.007, 0.05, 6), mat: 'main', anchor: 'head', pos: [0, EYE_Y + 0.01, 0.265], rot: [0, 0, Math.PI / 2] },
    { geo: G.cyl(0.006, 0.006, 0.2, 6), mat: 'main', anchor: 'head', pos: [0.2, EYE_Y + 0.005, 0.12], rot: [Math.PI / 2, 0, 0.0], sym: true }
  ]),
  sunglasses: once(() => [
    { geo: G.cyl(0.056, 0.056, 0.014, 14), mat: 'main', anchor: 'head', pos: [EYE_X, EYE_Y, 0.252], rot: [Math.PI / 2, 0, -0.34], scl: [1.1, 1, 0.85], sym: true },
    { geo: G.torus(0.058, 0.008), mat: 'accent', anchor: 'head', pos: [EYE_X, EYE_Y, 0.256], rot: [0, 0.34, 0], scl: [1.1, 0.85, 1], sym: true },
    { geo: G.cyl(0.008, 0.008, 0.05, 6), mat: 'accent', anchor: 'head', pos: [0, EYE_Y + 0.01, 0.268], rot: [0, 0, Math.PI / 2] },
    { geo: G.cyl(0.006, 0.006, 0.2, 6), mat: 'accent', anchor: 'head', pos: [0.2, EYE_Y + 0.005, 0.12], rot: [Math.PI / 2, 0, 0], sym: true }
  ]),
  scarf: once(() => [
    { geo: G.torus(0.105, 0.048), mat: 'main', pos: [0, 0.575, 0], rot: [Math.PI / 2, 0, 0] },
    { geo: G.rbox(0.075, 0.2, 0.035), mat: 'main', pos: [0.075, 0.47, 0.135], rot: [-0.25, 0, 0.12] },
    { geo: G.rbox(0.078, 0.03, 0.038), mat: 'accent', pos: [0.087, 0.38, 0.158], rot: [-0.25, 0, 0.12] }
  ]),
  backpack: once(() => [
    { geo: G.rbox(0.26, 0.26, 0.12), mat: 'main', pos: [0, 0.42, -0.2] },
    { geo: G.rbox(0.27, 0.1, 0.13), mat: 'accent', pos: [0, 0.525, -0.198] },
    { geo: G.rbox(0.16, 0.08, 0.04), mat: 'accent', pos: [0, 0.36, -0.27] },
    { geo: G.rbox(0.032, 0.17, 0.016), mat: 'accent', pos: [0.09, 0.47, 0.135], rot: [-0.35, 0, 0], sym: true }
  ]),
  flower: once(() => {
    const out: Part[] = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      out.push({ geo: G.sphere(0.034, 10, 8), mat: 'main', anchor: 'head', pos: [0.245, 0.12 + Math.cos(a) * 0.038, 0.06 + Math.sin(a) * 0.038], scl: [0.5, 1, 1] });
    }
    out.push({ geo: G.sphere(0.024, 10, 8), mat: 'accent', anchor: 'head', pos: [0.262, 0.12, 0.06] });
    return out;
  }),
  bowtie: once(() => [
    { geo: G.cone(0.042, 0.075, 8), mat: 'main', pos: [0.038, 0.555, 0.135], rot: [0, 0, Math.PI / 2], scl: [1, 1, 0.6], sym: true },
    { geo: G.sphere(0.022, 8, 6), mat: 'accent', pos: [0, 0.555, 0.14] }
  ]),
  necklace: once(() => [
    { geo: G.torus(0.105, 0.007), mat: 'main', pos: [0, 0.548, 0.025], rot: [Math.PI / 2 - 0.55, 0, 0], scl: [1, 1, 1] },
    { geo: G.ico(0.026, 0), mat: 'accent', pos: [0, 0.485, 0.142] }
  ]),
  wings: once(() => [
    { geo: G.sphere(0.15, 12, 10), mat: 'main', anchor: 'wingL', pos: [0.13, 0.05, 0], rot: [0, 0, -0.45], scl: [1, 1.3, 0.14] },
    { geo: G.sphere(0.09, 12, 10), mat: 'accent', anchor: 'wingL', pos: [0.1, -0.1, 0], rot: [0, 0, 0.5], scl: [1, 1.2, 0.14] }
  ]),
  cape: once(() => [
    { geo: G.backShell(0.165, 0.3, 0.5), mat: 'mainD', anchor: 'cape', pos: [0, -0.25, 0] },
    { geo: G.sphere(0.024, 8, 6), mat: 'accent', pos: [0.07, 0.565, 0.11], sym: true }
  ])
};

/* ------------------------------------------------------------------ */
/* Lookup with graceful fallback                                       */
/* ------------------------------------------------------------------ */

function has<K extends string>(table: Record<K, unknown>, key: string): key is K {
  return Object.prototype.hasOwnProperty.call(table, key);
}

export function hairParts(style: string): Part[] {
  return (has(HAIR_BUILDERS, style) ? HAIR_BUILDERS[style] : HAIR_BUILDERS.bob)();
}
export function hatParts(style: string): Part[] {
  return has(HAT_BUILDERS, style) ? HAT_BUILDERS[style]() : [];
}
export function hatHairMode(style: string | null): HairMode {
  return style && has(HAT_HAIR_MODE, style) ? HAT_HAIR_MODE[style] : 'show';
}
export function topParts(style: string): Part[] {
  return (has(TOP_BUILDERS, style) ? TOP_BUILDERS[style] : TOP_BUILDERS.tee)();
}
export function bottomParts(style: string): Part[] {
  return (has(BOTTOM_BUILDERS, style) ? BOTTOM_BUILDERS[style] : BOTTOM_BUILDERS.shorts)();
}
export function shoeParts(style: string | null): Part[] {
  if (style === null) return BARE_FEET();
  return (has(SHOE_BUILDERS, style) ? SHOE_BUILDERS[style] : SHOE_BUILDERS.sneakers)();
}
export function accessoryParts(style: string): Part[] {
  return has(ACCESSORY_BUILDERS, style) ? ACCESSORY_BUILDERS[style]() : [];
}

/** Every style table, for coverage tests and tooling. */
export const STYLE_TABLES = {
  hat: HAT_BUILDERS,
  hair: HAIR_BUILDERS,
  top: TOP_BUILDERS,
  bottom: BOTTOM_BUILDERS,
  shoes: SHOE_BUILDERS,
  accessory: ACCESSORY_BUILDERS
} as const;
