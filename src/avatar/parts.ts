/**
 * Data-driven avatar parts. OWNER: avatar.
 * Every style key is a small list of geometries attached to a rig anchor; rig.ts fits, colours and merges them.
 *
 * AUTHORING frames (meters, model faces +Z, feet at origin). Wearables from content use these too, so they are frozen;
 * bodySpace.ts warps them onto the real body:
 * - torso: body space (torso spans y 0.245..0.595, radius 0.18 at y 0.33, hips at 0.27)
 * - head:  head center (radius 0.25)
 * - armL/armR: shoulder pivot, arm hangs along -Y, hand at y = -0.2 (L is the model's left = +X)
 * - handL/handR: palm center, +Y up the arm, +Z forward (moves with the forearm)
 * - legL/legR: hip joint pivot, sole at y = -0.27
 * - cape / wingL / wingR / tail: animated sub-anchors on the back / head
 *
 * Parts with `space: 'body'` are modelled on the real (neutral) body instead: torso in body coordinates, limbs
 * relative to the shoulder / hip joint. Tops, bottoms and shoes use it, so they follow the body exactly.
 */
import type * as THREE from 'three';
import type { AvatarStyle } from '../core/types';
import { armR, HIP_Y, KNEE, legR, TORSO, type Flow } from './bodySpace';
import { footGeo, lastGeo, soleGeo } from './body';
import { G } from './geo';
import { hairParts as buildHair, HAIR_STYLES } from './hair';
import { blob, curve, gauss, lerp, loft, newMesh, profileRings, smooth, stitch, sweep, toGeometry, type Ring } from './sculpt';

export type Anchor = 'torso' | 'head' | 'armL' | 'armR' | 'handL' | 'handR' | 'legL' | 'legR' | 'cape' | 'wingL' | 'wingR' | 'tail';
export const ANCHORS: readonly Anchor[] = ['torso', 'head', 'armL', 'armR', 'handL', 'handR', 'legL', 'legR', 'cape', 'wingL', 'wingR', 'tail'];

/**
 * Material slots. 'main'/'mainD'/'accent' resolve to the owning outfit item's (dyed) colors; 'cover' is the fabric of
 * covered hair styles, 'brow' the eyebrow / beard colour; a '#rrggbb' string is a fixed trim colour.
 */
export type MatSlot = 'main' | 'mainD' | 'accent' | 'skin' | 'hair' | 'hairDark' | 'cover' | 'brow' | 'tie' | 'white' | 'dark' | 'gold' | 'glass' | 'leaf' | 'under' | `#${string}`;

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
  /** Hair only: part of the fringe. */
  fringe?: boolean;
  /** Modelled on the real body rather than in the authoring frame. */
  space?: 'body';
  /** 'skirt' hems swing with the legs. */
  flow?: Flow;
  /** Brightness multiplier baked into the vertex colours. */
  shade?: number;
  /** Metres this surface yields to anything lying on it, so skin never shows through close-fitting cloth or hair. */
  tuck?: number;
}

export interface ResolvedPart {
  geo: THREE.BufferGeometry;
  mat: MatSlot;
  pos: V3;
  rot: V3;
  scl: V3;
  anchor: Anchor;
  top: boolean;
  /** True for the mirrored copy of a symmetric part: geometry is reflected across x before placing. */
  mirror: boolean;
  space?: 'body';
  flow: Flow;
  shade: number;
  tuck: number;
}

const MIRROR_ANCHOR: Partial<Record<Anchor, Anchor>> = { armL: 'armR', armR: 'armL', handL: 'handR', handR: 'handL', legL: 'legR', legR: 'legL', wingL: 'wingR', wingR: 'wingL' };

/** Expand symmetric parts and fill defaults. */
export function expandParts(parts: readonly Part[], anchor: Anchor): ResolvedPart[] {
  const out: ResolvedPart[] = [];
  for (const p of parts) {
    const a = p.anchor ?? anchor;
    const base: ResolvedPart = { geo: p.geo, mat: p.mat, pos: p.pos ?? [0, 0, 0], rot: p.rot ?? [0, 0, 0], scl: p.scl ?? [1, 1, 1], anchor: a, top: !!p.top, mirror: false, space: p.space, flow: p.flow ?? 'none', shade: p.shade ?? 1, tuck: p.tuck ?? 0 };
    out.push(base);
    if (p.sym) {
      const ma = MIRROR_ANCHOR[a] ?? a;
      out.push({ ...base, mirror: true, anchor: ma, pos: [-base.pos[0], base.pos[1], base.pos[2]], rot: [base.rot[0], -base.rot[1], -base.rot[2]] });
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
/* Hair (see hair.ts)                                                  */
/* ------------------------------------------------------------------ */

export type HairStyle = AvatarStyle<'hair'>;
export const HAIR_BUILDERS = Object.fromEntries(Object.keys(HAIR_STYLES).map((k) => [k, () => buildHair(k)])) as Record<HairStyle, () => Part[]>;

/* ------------------------------------------------------------------ */
/* Hats                                                                */
/* ------------------------------------------------------------------ */

export type HatStyle = AvatarStyle<'hat'>;
/** How a hat treats the hair under it. */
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
    { geo: G.sphere(0.31, 20, 14), mat: 'main', pos: [0, 0.03, -0.115] },
    { geo: G.torus(0.222, 0.032), mat: 'accent', pos: [0, -0.005, 0.108] },
    { geo: G.cone(0.22, 0.2, 14), mat: 'main', pos: [0, -0.26, -0.15] }
  ])
};

/* ------------------------------------------------------------------ */
/* Clothes modelled on the body                                        */
/* ------------------------------------------------------------------ */

/** Point on the neutral torso surface: `az` radians from the front, `out` metres off the skin. */
function onTorso(az: number, y: number, out: number): V3 {
  const rx = curve(TORSO, 1, y) + out;
  const rz = curve(TORSO, 2, y) + out;
  return [Math.sin(az) * rx, y, Math.cos(az) * rz + curve(TORSO, 3, y)];
}

/** Body of a garment between two heights, with a turned-in hem so the edge has thickness. */
function shirt(mat: MatSlot, out: number, y0: number, y1: number, o: { rows?: number; seg?: number; gap?: number; flare?: number; hem?: boolean } = {}): Part {
  const rings = profileRings(TORSO, y0, y1, o.rows ?? 9, out);
  const span = y1 - y0;
  for (const r of rings) {
    const k = 1 - (r.y - y0) / span;
    // Cloth hangs off the chest and belly instead of hugging the waist, and darkens slightly towards the hem.
    r.rx += (o.flare ?? 0.004) * smooth(0.35, 1, k);
    r.rz += (o.flare ?? 0.004) * smooth(0.35, 1, k);
    r.shade = 1 - 0.07 * smooth(0.6, 1, k);
  }
  if (o.hem !== false) rings.unshift({ ...rings[0], y: y0 + 0.012, rx: rings[0].rx - 0.014, rz: rings[0].rz - 0.014, shade: 0.7 }, { ...rings[0], y: y0 - 0.002, rx: rings[0].rx - 0.004, rz: rings[0].rz - 0.004, shade: 0.88 });
  return { geo: loft(rings, { seg: o.seg ?? 20, capBottom: false, capTop: false, gap: o.gap }), mat, space: 'body' };
}

/** Sleeve from a rounded shoulder cap to `len` metres down the arm, `e0`/`e1` metres wider than the arm. */
function sleeve(mat: MatSlot, len: number, e0: number, e1: number, o: { puff?: number; seg?: number } = {}): Part {
  const rings: Ring[] = [
    { y: 0.035 + e0 * 0.4, rx: 0.01, rz: 0.012 },
    { y: 0.03 + e0 * 0.4, rx: 0.025 + e0 * 0.4, rz: 0.03 + e0 * 0.4 },
    { y: 0.014, rx: 0.039 + e0, rz: 0.041 + e0 },
    { y: -0.004, rx: armR(0) + e0 + 0.001, rz: armR(0) + e0 }
  ];
  const n = len > 0.12 ? 6 : 3;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const d = lerp(0.004, len, t);
    const e = lerp(e0, e1, t) + (o.puff ?? 0) * Math.sin(Math.min(1, t * 1.05) * Math.PI);
    rings.push({ y: -d, rx: armR(d) + e, rz: armR(d) + e, shade: 1 - 0.06 * t });
  }
  const last = rings[rings.length - 1];
  rings.push({ ...last, y: last.y - 0.002, rx: last.rx - 0.004, rz: last.rz - 0.004, shade: 0.85 }, { ...last, y: last.y + 0.012, rx: last.rx - 0.012, rz: last.rz - 0.012, shade: 0.68 });
  return { geo: loft(rings, { seg: o.seg ?? 12, capBottom: true, capTop: false }), mat, anchor: 'armL', space: 'body', sym: true };
}

/** Soft rolled band around the arm / leg / torso at a height. */
function roll(mat: MatSlot, anchor: 'armL' | 'legL' | 'torso', y: number, r: number, rz: number, tube: number, h = tube, cz = 0): Part {
  const rings: Ring[] = [];
  for (let i = 0; i <= 4; i++) {
    const a = lerp(-Math.PI / 2, Math.PI / 2, i / 4);
    rings.push({ y: y + Math.sin(a) * h, rx: r + Math.cos(a) * tube, rz: rz + Math.cos(a) * tube, cz, shade: 0.94 + 0.08 * Math.sin(a) });
  }
  return { geo: loft(rings, { seg: anchor === 'torso' ? 20 : 12, capBottom: false, capTop: false }), mat, anchor, space: 'body', sym: anchor !== 'torso' };
}
const torsoRoll = (mat: MatSlot, y: number, out: number, tube: number, h = tube): Part => roll(mat, 'torso', y, curve(TORSO, 1, y) + out, curve(TORSO, 2, y) + out, tube, h, curve(TORSO, 3, y));
const cuff = (mat: MatSlot, d: number, e: number, h = 0.012): Part => roll(mat, 'armL', -d, armR(d) + e - 0.004, armR(d) + e - 0.004, 0.007, h);

/** Neckline trim. */
const collar = (mat: MatSlot, tube = 0.0085, y = 0.603): Part => torsoRoll(mat, y, 0.006, tube, tube * 1.1);
const turtleneck = (mat: MatSlot, e = 0.012): Part => roll(mat, 'torso', 0.622, 0.046 + e * 0.4, 0.045 + e * 0.4, e, 0.017);

/** Folded collar: two soft lapels meeting at the front. */
const lapels = (mat: MatSlot, w = 0.019): Part => ({
  geo: sweep([onTorso(2.2, 0.612, 0.014), onTorso(1.3, 0.606, 0.018), onTorso(0.6, 0.588, 0.018), onTorso(0.2, 0.558, 0.014)], { seg: 6, steps: 7, width: (t) => w * (0.8 + 0.5 * Math.sin(t * Math.PI)) * (t > 0.92 ? 0.4 : 1), thick: () => 0.006, facing: (p) => [p[0], 0.05, p[2]] }),
  mat, space: 'body', sym: true
});

/** A panel lying on the torso (pockets, bibs, plackets), rounded corners, `out` metres off the skin. */
function panel(mat: MatSlot, az0: number, az1: number, y0: number, y1: number, out: number, o: { round?: number; taper?: number; thick?: number } = {}): Part {
  const m = newMesh();
  const W = 8;
  const H = 6;
  const th = o.thick ?? 0.005;
  for (let i = 0; i <= H; i++) {
    for (let j = 0; j <= W; j++) {
      const u = (j / W) * 2 - 1;
      const v = (i / H) * 2 - 1;
      // Squircle mapping keeps the grid regular while rounding the corners.
      const k = o.round ?? 0.25;
      const su = u * Math.sqrt(1 - (k * v * v) / 2);
      const sv = v * Math.sqrt(1 - (k * u * u) / 2);
      const edge = i === 0 || j === 0 || i === H || j === W;
      const y = lerp(y0, y1, (sv + 1) / 2);
      const nar = 1 - (o.taper ?? 0) * ((sv + 1) / 2);
      const az = (az0 + az1) / 2 + (su * nar * (az1 - az0)) / 2;
      const p = onTorso(az, y, edge ? out - 0.004 : out + th);
      m.pos.push(p[0], p[1], p[2]);
      m.uv.push((az * 0.14) / 0.68, y / 0.51);
      m.shade.push(edge ? 0.84 : 1);
    }
  }
  stitch(m, 0, H + 1, W + 1, true);
  return { geo: toGeometry(m), mat, space: 'body' };
}

const buttons = (n: number, mat: MatSlot, out: number, from: number, step: number, az = 0): Part[] =>
  Array.from({ length: n }, (_, i): Part => ({ geo: blob(0.0105, 0.0105, 0.006, 8, 5), mat, pos: onTorso(az, from - i * step, out + 0.002), space: 'body' }));

/** Placket line down the front. */
const placket = (mat: MatSlot, out: number, y0: number, y1: number, w = 0.05, az = 0): Part => panel(mat, az - w, az + w, y0, y1, out, { round: 0.05, thick: 0.004 });

const hoodBack = (mat: MatSlot): Part[] => [
  { geo: sweep([onTorso(0.5, 0.578, 0.014), onTorso(1.25, 0.606, 0.026), onTorso(2.2, 0.614, 0.036), onTorso(Math.PI, 0.604, 0.044), onTorso(-2.2, 0.614, 0.036), onTorso(-1.25, 0.606, 0.026), onTorso(-0.5, 0.578, 0.014)], { seg: 8, steps: 16, width: (t) => 0.03 * (0.45 + 0.75 * Math.sin(t * Math.PI)), thick: (t) => 0.022 * (0.5 + 0.7 * Math.sin(t * Math.PI)), facing: (p) => [p[0], 0.06, p[2]] }), mat, space: 'body' },
  { geo: blob(0.075, 0.062, 0.042, 12, 8), mat, pos: [0, 0.555, -0.108], space: 'body', shade: 0.95 }
];

/** Bell of a skirt or dress with soft folds that deepen towards the hem. */
function skirt(mat: MatSlot, y0: number, y1: number, hem: number, o: { folds?: number; depth?: number; out?: number; curve?: number; pleat?: boolean; seg?: number; rows?: number } = {}): Part {
  const folds = o.folds ?? 9;
  const depth = o.depth ?? 0.012;
  const rows = o.rows ?? 8;
  const rings: Ring[] = [];
  const top = { rx: curve(TORSO, 1, y1) + (o.out ?? 0.01), rz: curve(TORSO, 2, y1) + (o.out ?? 0.01) };
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const k = Math.pow(t, o.curve ?? 0.78);
    rings.push({ y: lerp(y1, y0, t), rx: lerp(top.rx, hem, k), rz: lerp(top.rz, hem * 0.93, k) });
  }
  const e = rings[rings.length - 1];
  rings.push({ ...e, y: e.y - 0.003, rx: e.rx - 0.005, rz: e.rz - 0.005, shade: 0.86 }, { ...e, y: e.y + 0.02, rx: e.rx - 0.02, rz: e.rz - 0.02, shade: 0.62 });
  const fold = (az: number) => (o.pleat ? 1 - 2 * Math.abs((((az * folds) / (Math.PI * 2)) % 1) - 0.5) * 2 : Math.cos(az * folds));
  return {
    geo: loft(rings, { seg: o.seg ?? (o.pleat ? folds * 4 : 36), capTop: false, capBottom: false, bump: (az, t) => depth * smooth(0.1, 0.9, t) * fold(az), tone: (az, t) => 1 + 0.09 * smooth(0.1, 0.8, t) * fold(az) }),
    mat, space: 'body', flow: 'skirt'
  };
}

/* ------------------------------------------------------------------ */
/* Tops (include the torso and sleeves)                                */
/* ------------------------------------------------------------------ */

export type TopStyle = AvatarStyle<'top'>;

const SHORT = 0.082;
const LONG = 0.188;

export const TOP_BUILDERS: Record<TopStyle, () => Part[]> = {
  tee: once(() => [shirt('main', 0.009, 0.298, 0.608), sleeve('main', SHORT, 0.009, 0.016), collar('accent')]),
  hoodie: once(() => [
    shirt('main', 0.018, 0.312, 0.606, { flare: 0.008 }),
    torsoRoll('main', 0.31, 0.018, 0.007, 0.014),
    sleeve('main', LONG - 0.008, 0.015, 0.02, { puff: 0.004 }),
    cuff('main', LONG, 0.012),
    ...hoodBack('main'),
    panel('accent', -0.72, 0.72, 0.335, 0.42, 0.024, { taper: 0.3, thick: 0.008 }),
    { geo: sweep([onTorso(0.3, 0.578, 0.034), onTorso(0.27, 0.545, 0.03), onTorso(0.28, 0.5, 0.026)], { seg: 5, steps: 4, width: () => 0.0048, thick: () => 0.0048 }), mat: 'accent', space: 'body', sym: true },
    { geo: blob(0.0075, 0.011, 0.0075, 6, 5), mat: 'accent', pos: onTorso(0.28, 0.495, 0.027), space: 'body', sym: true }
  ]),
  sweater: once(() => [
    shirt('main', 0.016, 0.31, 0.606, { flare: 0.008 }),
    torsoRoll('accent', 0.308, 0.017, 0.007, 0.014),
    sleeve('main', LONG - 0.008, 0.014, 0.019, { puff: 0.006 }),
    cuff('accent', LONG, 0.012, 0.014),
    turtleneck('accent', 0.014)
  ]),
  overalls: once(() => [
    shirt('accent', 0.008, 0.36, 0.608, { hem: false }),
    sleeve('accent', SHORT, 0.009, 0.015),
    collar('accent'),
    shirt('main', 0.014, 0.275, 0.425, { rows: 6, hem: false }),
    torsoRoll('main', 0.425, 0.012, 0.005, 0.008),
    panel('main', -0.62, 0.62, 0.41, 0.532, 0.013, { round: 0.12, taper: 0.12 }),
    panel('main', -0.3, 0.3, 0.448, 0.505, 0.019, { round: 0.3 }),
    { geo: sweep([onTorso(0.5, 0.522, 0.017), onTorso(0.62, 0.575, 0.017), [0.072, 0.606, 0.02], [0.074, 0.604, -0.035], onTorso(Math.PI - 0.62, 0.55, 0.014), onTorso(Math.PI - 0.35, 0.425, 0.014)], { seg: 6, steps: 12, width: () => 0.015, thick: () => 0.005, facing: (p) => [p[0] * 0.6, (p[1] - 0.52) * 3, p[2]] }), mat: 'main', space: 'body', sym: true },
    { geo: blob(0.0125, 0.0125, 0.007, 8, 6), mat: 'gold', pos: onTorso(0.5, 0.518, 0.022), space: 'body', sym: true },
    ...trouserLegs('main', 0.235, 0.013, 0.018),
    roll('main', 'legL', -0.232, legR(0.232) + 0.016, legR(0.232) + 0.016, 0.007, 0.013)
  ]),
  dress: once(() => [
    shirt('main', 0.009, 0.42, 0.608, { hem: false, rows: 7 }),
    sleeve('main', 0.07, 0.013, 0.014, { puff: 0.012 }),
    skirt('main', 0.165, 0.44, 0.235, { folds: 10, depth: 0.013 }),
    torsoRoll('accent', 0.437, 0.01, 0.006, 0.013),
    { geo: bowGeo(0.034), mat: 'accent', pos: onTorso(Math.PI, 0.44, 0.022), space: 'body', scl: [1, 1, 1] },
    collar('accent')
  ]),
  raincoat: once(() => [
    shirt('main', 0.021, 0.33, 0.606, { hem: false }),
    skirt('main', 0.225, 0.345, 0.182, { folds: 6, depth: 0.004, out: 0.021, rows: 5, seg: 24 }),
    sleeve('main', LONG - 0.012, 0.017, 0.026),
    ...hoodBack('main'),
    placket('main', 0.025, 0.24, 0.585, 0.16),
    ...buttons(4, 'accent', 0.031, 0.55, 0.07),
    panel('accent', 0.42, 0.95, 0.335, 0.35, 0.026, { round: 0.1 }),
    panel('accent', -0.95, -0.42, 0.335, 0.35, 0.026, { round: 0.1 }),
    lapels('accent', 0.016)
  ]),
  kimono: once(() => [
    shirt('main', 0.012, 0.35, 0.604, { hem: false }),
    skirt('main', 0.225, 0.37, 0.166, { folds: 5, depth: 0.004, out: 0.013, rows: 5, seg: 24 }),
    sleeve('main', 0.165, 0.013, 0.055, { seg: 14 }),
    { geo: sweep([[0.05, 0.608, -0.045], [0.068, 0.602, 0.03], onTorso(0.32, 0.55, 0.015), onTorso(-0.12, 0.47, 0.016), onTorso(-0.42, 0.42, 0.014)], { seg: 6, steps: 10, width: () => 0.0165, thick: () => 0.007, facing: (p) => [p[0], (p[1] - 0.5) * 0.6, p[2]] }), mat: 'accent', space: 'body' },
    { geo: sweep([[-0.05, 0.608, -0.045], [-0.068, 0.602, 0.03], onTorso(-0.34, 0.55, 0.012), onTorso(0.0, 0.485, 0.012)], { seg: 6, steps: 8, width: () => 0.0165, thick: () => 0.006, facing: (p) => [p[0], (p[1] - 0.5) * 0.6, p[2]] }), mat: 'accent', space: 'body' },
    torsoRoll('accent', 0.415, 0.013, 0.008, 0.028),
    { geo: bowGeo(0.05), mat: 'accent', pos: onTorso(Math.PI, 0.42, 0.03), space: 'body' }
  ]),
  vest: once(() => [
    shirt('accent', 0.008, 0.3, 0.608),
    sleeve('accent', SHORT, 0.009, 0.015),
    lapels('accent', 0.015),
    shirt('main', 0.018, 0.292, 0.592, { gap: 0.62 }),
    panel('main', 0.5, 1.05, 0.33, 0.39, 0.026, { round: 0.2 }),
    panel('main', -1.05, -0.5, 0.33, 0.39, 0.026, { round: 0.2 }),
    panel('main', 0.48, 0.95, 0.475, 0.52, 0.024, { round: 0.2 }),
    ...buttons(3, 'gold', 0.024, 0.45, 0.055, 0.4)
  ]),
  tank: once(() => [
    shirt('main', 0.008, 0.298, 0.555, { hem: true }),
    { geo: sweep([onTorso(0.62, 0.535, 0.006), onTorso(0.72, 0.585, 0.008), [0.062, 0.606, 0], onTorso(Math.PI - 0.72, 0.585, 0.008), onTorso(Math.PI - 0.62, 0.535, 0.006)], { seg: 6, steps: 9, width: () => 0.0185, thick: () => 0.006, facing: (p) => [p[0], (p[1] - 0.5) * 2, p[2]] }), mat: 'main', space: 'body', sym: true },
    torsoRoll('accent', 0.553, 0.006, 0.005, 0.006)
  ]),
  cardigan: once(() => [
    shirt('accent', 0.008, 0.3, 0.608),
    collar('accent'),
    shirt('main', 0.018, 0.28, 0.602, { gap: 0.5, flare: 0.01 }),
    sleeve('main', LONG - 0.006, 0.014, 0.018, { puff: 0.004 }),
    cuff('main', LONG, 0.011),
    { geo: sweep([[0.0, 0.612, -0.06], [0.056, 0.608, -0.02], onTorso(0.5, 0.565, 0.022), onTorso(0.3, 0.5, 0.023), onTorso(0.27, 0.4, 0.024), onTorso(0.27, 0.29, 0.028)], { seg: 6, steps: 12, width: () => 0.0125, thick: () => 0.007 , facing: (p) => [p[0], (p[1] - 0.45) * 0.3, p[2]] }), mat: 'main', space: 'body', sym: true, shade: 0.9 },
    ...buttons(4, 'accent', 0.03, 0.48, 0.055, 0.28)
  ]),
  puffer: once(() => [
    { geo: loft(puffRings(), { seg: 22, capBottom: false, capTop: false }), mat: 'main', space: 'body' },
    { geo: loft(puffSleeve(), { seg: 12, capBottom: false, capTop: false }), mat: 'main', anchor: 'armL', space: 'body', sym: true },
    cuff('accent', LONG, 0.014, 0.012),
    turtleneck('accent', 0.022),
    placket('accent', 0.036, 0.31, 0.585, 0.055)
  ]),
  apron: once(() => [
    shirt('accent', 0.009, 0.298, 0.608),
    sleeve('accent', SHORT, 0.009, 0.016),
    collar('accent'),
    panel('main', -0.55, 0.55, 0.42, 0.55, 0.016, { round: 0.16, taper: 0.12 }),
    { ...skirt('main', 0.215, 0.43, 0.165, { folds: 6, depth: 0.005, out: 0.017, rows: 6, seg: 24 }), geo: apronSkirt() },
    panel('accent', -0.42, 0.42, 0.345, 0.4, 0.024, { round: 0.35 }),
    torsoRoll('main', 0.428, 0.012, 0.005, 0.009),
    { geo: bowGeo(0.038), mat: 'main', pos: onTorso(Math.PI, 0.43, 0.024), space: 'body' },
    { geo: sweep([onTorso(0.44, 0.545, 0.016), onTorso(0.6, 0.588, 0.016), [0.052, 0.616, -0.01], [0, 0.616, -0.06]], { seg: 5, steps: 8, width: () => 0.009, thick: () => 0.004, facing: (p) => [p[0], 0.1, p[2]] }), mat: 'main', space: 'body', sym: true }
  ])
};

function puffRings(): Ring[] {
  const rings: Ring[] = [];
  const y0 = 0.3;
  const y1 = 0.6;
  const n = 4;
  for (let i = 0; i <= n * 4; i++) {
    const t = i / (n * 4);
    const y = lerp(y0, y1, t);
    const q = Math.abs(Math.sin(t * n * Math.PI));
    const out = 0.017 + 0.02 * Math.pow(q, 0.6) * (1 - 0.35 * smooth(0.7, 1, t));
    rings.push({ y, rx: curve(TORSO, 1, y) + out, rz: curve(TORSO, 2, y) + out, cz: curve(TORSO, 3, y), shade: 0.8 + 0.22 * q });
  }
  const f = rings[0];
  rings.unshift({ ...f, y: f.y + 0.014, rx: f.rx - 0.014, rz: f.rz - 0.014, shade: 0.65 });
  return rings;
}
function puffSleeve(): Ring[] {
  const rings: Ring[] = [{ y: 0.05, rx: 0.014, rz: 0.014 }, { y: 0.041, rx: 0.036, rz: 0.038 }, { y: 0.018, rx: 0.056, rz: 0.057 }];
  const n = 3;
  for (let i = 0; i <= n * 4; i++) {
    const t = i / (n * 4);
    const d = lerp(0.0, LONG - 0.006, t);
    const q = Math.abs(Math.sin((t * n + 0.45) * Math.PI));
    const e = 0.013 + 0.012 * Math.pow(q, 0.6);
    rings.push({ y: -d, rx: armR(d) + e, rz: armR(d) + e, shade: 0.82 + 0.2 * q });
  }
  return rings;
}
function apronSkirt(): THREE.BufferGeometry {
  const rings: Ring[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    rings.push({ y: lerp(0.43, 0.215, t), rx: lerp(curve(TORSO, 1, 0.43) + 0.014, 0.163, Math.pow(t, 0.7)), rz: lerp(curve(TORSO, 2, 0.43) + 0.014, 0.155, Math.pow(t, 0.7)), shade: 1 - 0.06 * t });
  }
  return loft(rings, { seg: 20, gap: Math.PI * 2 - 2.5, capBottom: false, capTop: false, tiles: 4, bump: (az, t) => 0.004 * t * Math.cos(az * 7) }).rotateY(Math.PI);
}

/** A tied bow with two loops and tails, facing +Z, `r` = loop length. */
function bowGeo(r: number): THREE.BufferGeometry {
  const m = newMesh();
  const S = 24;
  const T = 6;
  for (let i = 0; i <= S; i++) {
    const a = (i / S) * Math.PI * 2;
    const k = Math.abs(Math.sin(a));
    const x = Math.sin(a) * r * 1.25;
    const hw = r * (0.16 + 0.58 * Math.pow(k, 1.2));
    for (let j = 0; j <= T; j++) {
      const v = (j / T) * 2 - 1;
      const z = Math.cos(a) * r * 0.32 * (0.6 + 0.4 * k) * Math.sqrt(1 - 0.75 * v * v);
      m.pos.push(x, v * hw + r * 0.12 * k, z);
      m.uv.push(i / S, j / T / 4);
      m.shade.push(0.82 + 0.2 * k);
    }
  }
  stitch(m, 0, S + 1, T + 1);
  return toGeometry(m);
}

/* ------------------------------------------------------------------ */
/* Bottoms                                                             */
/* ------------------------------------------------------------------ */

export type BottomStyle = AvatarStyle<'bottom'>;

const seat = (mat: MatSlot, out: number, top = 0.372): Part => ({ geo: loft(profileRings(TORSO, 0.264, top, 7, out), { seg: 18, capTop: false }), mat, space: 'body' });
const waist = (mat: MatSlot, out: number, y = 0.37): Part => torsoRoll(mat, y, out - 0.003, 0.005, 0.009);

/** Trouser legs down to `d` metres below the hip, `e0`/`e1` metres wider than the leg. */
function trouserLegs(mat: MatSlot, d: number, e0: number, e1: number, o: { seg?: number } = {}): Part[] {
  const rings: Ring[] = [{ y: 0.03, rx: 0.052 + e0, rz: 0.07 + e0 }];
  const n = d > 0.16 ? 7 : 3;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const q = lerp(-0.005, d, t);
    const e = lerp(e0, e1, t);
    const knee = d > 0.2 ? 0.003 * gauss(q - KNEE, 0.03) : 0;
    rings.push({ y: -q, rx: legR(Math.max(0, q)) + e + knee, rz: legR(Math.max(0, q)) * 1.03 + e + knee, shade: 1 - 0.06 * smooth(0.5, 1, t) - 0.05 * gauss(q - KNEE - 0.02, 0.012) * (d > 0.2 ? 1 : 0) });
  }
  const l = rings[rings.length - 1];
  rings.push({ ...l, y: l.y - 0.002, rx: l.rx - 0.004, rz: l.rz - 0.004, shade: 0.84 }, { ...l, y: l.y + 0.014, rx: l.rx - 0.013, rz: l.rz - 0.013, shade: 0.62 });
  return [{ geo: loft(rings, { seg: o.seg ?? 12, capTop: false, capBottom: false }), mat, anchor: 'legL', space: 'body', sym: true }];
}

export const BOTTOM_BUILDERS: Record<BottomStyle, () => Part[]> = {
  shorts: once(() => [seat('main', 0.006), waist('accent', 0.006), ...trouserLegs('main', 0.105, 0.008, 0.02), roll('accent', 'legL', -0.1, legR(0.1) + 0.0145, legR(0.1) * 1.03 + 0.0145, 0.0045, 0.006)]),
  pants: once(() => [seat('main', 0.006), waist('main', 0.007), ...trouserLegs('main', 0.258, 0.007, 0.014), roll('accent', 'legL', -0.25, legR(0.25) + 0.0095, legR(0.25) + 0.0095, 0.0055, 0.009)]),
  skirt: once(() => [seat('under', 0.004, 0.36), skirt('main', 0.2, 0.378, 0.205, { folds: 11, depth: 0.011, out: 0.008, rows: 6 }), waist('accent', 0.009, 0.376)]),
  leggings: once(() => [seat('main', 0.004), waist('accent', 0.004), ...trouserLegs('main', 0.262, 0.0035, 0.004)]),
  cargo: once(() => [
    seat('main', 0.008),
    waist('accent', 0.008),
    ...trouserLegs('main', 0.25, 0.012, 0.018),
    roll('main', 'legL', -0.246, legR(0.246) + 0.012, legR(0.246) + 0.012, 0.007, 0.01),
    { geo: G.rbox(0.026, 0.062, 0.06), mat: 'accent', anchor: 'legL', pos: [0.069, -0.115, 0.004], rot: [0, 0, 0.05], sym: true, space: 'body' },
    { geo: G.rbox(0.032, 0.02, 0.064), mat: 'main', anchor: 'legL', pos: [0.071, -0.09, 0.004], rot: [0, 0, 0.05], sym: true, space: 'body', shade: 0.92 }
  ]),
  none: once(() => [seat('under', 0.005, 0.36)])
};

/* ------------------------------------------------------------------ */
/* Shoes                                                               */
/* ------------------------------------------------------------------ */

export type ShoeStyle = AvatarStyle<'shoes'>;

const SOLE_Y = -HIP_Y;
const FZ = 0.016;
const shoe = (geo: THREE.BufferGeometry, mat: MatSlot, y = 0, more: Partial<Part> = {}): Part => ({ geo, mat, anchor: 'legL', pos: [0.003, SOLE_Y + y, FZ], sym: true, space: 'body', ...more });
/** Boot shaft / sock from the ankle up to `d` metres below the hip. */
const shaft = (mat: MatSlot, d: number, e: number, flare = 0): Part => {
  const rings: Ring[] = [];
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const y = lerp(-0.3, -d, t);
    rings.push({ y, rx: legR(-y) + e + flare * t, rz: legR(-y) + e + 0.004 * (1 - t) + flare * t, cz: 0.003 * (1 - t) });
  }
  const l = rings[4];
  rings.push({ ...l, y: l.y - 0.012, rx: l.rx - 0.01, rz: l.rz - 0.01, shade: 0.65 });
  return { geo: loft(rings, { seg: 12, capTop: false, capBottom: false }), mat, anchor: 'legL', space: 'body', sym: true };
};
/** Strap / lace lying across the instep. */
const strap = (mat: MatSlot, z: number, h: number, w: number, tube = 0.0055, wide = 0.007): Part => ({
  geo: sweep([[-w, h * 0.35, z], [-w * 0.6, h * 0.92, z - 0.002], [0, h * 1.05, z - 0.003], [w * 0.6, h * 0.92, z - 0.002], [w, h * 0.35, z]], { seg: 6, steps: 8, width: () => wide, thick: () => tube, facing: (p) => [p[0], p[1], 0] }),
  mat, anchor: 'legL', pos: [0.003, SOLE_Y, 0], sym: true, space: 'body'
});

/** Bare feet when no shoes are equipped. */
export const BARE_FEET: () => Part[] = once(() => [shoe(footGeo(), 'skin')]);

export const SHOE_BUILDERS: Record<ShoeStyle, () => Part[]> = {
  sneakers: once(() => [
    shoe(lastGeo({ len: 0.078, width: 0.049, height: 0.07, toe: 0.62 }), 'main', 0.008),
    shoe(soleGeo(0.084, 0.0535, 0.021), 'white'),
    shoe(blob(0.045, 0.034, 0.038, 14, 8, { floor: 0.1 }), 'white', 0.016, { pos: [0.003, SOLE_Y + 0.016, FZ + 0.049] }),
    strap('accent', 0.046, 0.066, 0.033, 0.004, 0.0045),
    strap('accent', 0.029, 0.078, 0.034, 0.004, 0.0045),
    roll('accent', 'legL', -0.252, legR(0.252) + 0.003, legR(0.252) + 0.005, 0.007, 0.008)
  ]),
  boots: once(() => [
    shoe(lastGeo({ len: 0.08, width: 0.052, height: 0.078, toe: 0.66 }), 'main', 0.01),
    shoe(soleGeo(0.086, 0.056, 0.02, 0.008), 'accent'),
    shaft('main', 0.2, 0.012, 0.003),
    roll('accent', 'legL', -0.2, legR(0.2) + 0.012, legR(0.2) + 0.013, 0.009, 0.013),
    strap('accent', 0.043, 0.076, 0.036, 0.004, 0.0045),
    strap('accent', 0.027, 0.09, 0.036, 0.004, 0.0045)
  ]),
  sandals: once(() => [
    shoe(footGeo(), 'skin', 0.014),
    shoe(soleGeo(0.076, 0.049, 0.017), 'main'),
    strap('accent', 0.044, 0.049, 0.039, 0.0045, 0.013),
    { geo: blob(0.012, 0.01, 0.006, 8, 5), mat: 'main', anchor: 'legL', pos: [0.003, SOLE_Y + 0.057, 0.049], rot: [-0.7, 0, 0], sym: true, space: 'body' }
  ]),
  slippers: once(() => [
    shoe(lastGeo({ len: 0.083, width: 0.056, height: 0.074, toe: 0.86 }), 'main', 0.004),
    shoe(soleGeo(0.082, 0.055, 0.012), 'accent'),
    roll('accent', 'legL', -0.262, 0.05, 0.053, 0.013, 0.012),
    { geo: blob(0.021, 0.019, 0.019, 9, 7), mat: 'accent', anchor: 'legL', pos: [0.003, SOLE_Y + 0.069, 0.066], sym: true, space: 'body' }
  ]),
  rainBoots: once(() => [
    shoe(lastGeo({ len: 0.082, width: 0.054, height: 0.08, toe: 0.74 }), 'main', 0.008),
    shoe(soleGeo(0.086, 0.057, 0.017, 0.006), 'dark'),
    shaft('main', 0.152, 0.014, 0.006),
    roll('accent', 'legL', -0.153, legR(0.153) + 0.018, legR(0.153) + 0.018, 0.007, 0.011),
    shoe(blob(0.052, 0.052, 0.046, 14, 8, { floor: 0.1 }), 'accent', 0.016, { pos: [0.003, SOLE_Y + 0.016, FZ + 0.049] })
  ]),
  loafers: once(() => [
    shaft('white', 0.235, 0.004),
    shoe(lastGeo({ len: 0.08, width: 0.047, height: 0.056, toe: 0.62 }), 'main', 0.008),
    shoe(soleGeo(0.084, 0.05, 0.013, 0.009), 'dark'),
    strap('accent', 0.03, 0.062, 0.041, 0.004, 0.011),
    { geo: blob(0.0085, 0.0085, 0.005, 7, 5), mat: 'gold', anchor: 'legL', pos: [0.003, SOLE_Y + 0.0685, 0.031], rot: [-1.1, 0, 0], sym: true, space: 'body' }
  ])
};

/** Arm of a pair of glasses, from the frame's outer edge back to the ear. */
const temple = (mat: MatSlot, x: number): Part => ({
  geo: sweep([[x, -0.022, 0.228], [0.196, -0.018, 0.176], [0.24, -0.012, 0.09], [0.257, -0.012, 0.0]], { seg: 6, steps: 7, width: () => 0.0062, thick: () => 0.0062 }),
  mat, anchor: 'head', space: 'body', sym: true
});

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
    temple('main', 0.126)
  ]),
  sunglasses: once(() => [
    { geo: G.cyl(0.056, 0.056, 0.014, 14), mat: 'main', anchor: 'head', pos: [EYE_X, EYE_Y, 0.252], rot: [Math.PI / 2, 0, -0.34], scl: [1.1, 1, 0.85], sym: true },
    { geo: G.torus(0.058, 0.008), mat: 'accent', anchor: 'head', pos: [EYE_X, EYE_Y, 0.256], rot: [0, 0.34, 0], scl: [1.1, 0.85, 1], sym: true },
    { geo: G.cyl(0.008, 0.008, 0.05, 6), mat: 'accent', anchor: 'head', pos: [0, EYE_Y + 0.01, 0.268], rot: [0, 0, Math.PI / 2] },
    temple('accent', 0.14)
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
    { geo: sweep([onTorso(1.05, 0.4, 0.016), onTorso(0.72, 0.47, 0.022), onTorso(0.62, 0.545, 0.026), [0.074, 0.609, 0.016], [0.076, 0.6, -0.05], onTorso(Math.PI - 0.6, 0.54, 0.02)], { seg: 6, steps: 12, width: () => 0.0155, thick: () => 0.006, facing: (p) => [p[0] * 0.6, (p[1] - 0.52) * 3, p[2]] }), mat: 'accent', space: 'body', sym: true }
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

export const hairParts = buildHair;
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

/** Layer under a data-driven top that has sleeves: closes the shoulders and neckline over the sculpted body. */
export function underlayer(parts: readonly Part[]): Part[] {
  const arm = parts.find((p) => p.anchor === 'armL' && p.mat !== 'skin' && (p.pos?.[1] ?? 0) > -0.13);
  const body = parts.find((p) => (p.anchor ?? 'torso') === 'torso' && (p.mat === 'main' || p.mat === 'accent' || p.mat === 'white'));
  if (!arm || !body) return [];
  return [shirt(body.mat, 0.003, 0.52, 0.604, { hem: false, rows: 4, seg: 16 }), sleeve(arm.mat, 0.045, 0.006, 0.006, { seg: 10 })];
}
