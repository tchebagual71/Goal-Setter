/**
 * The avatar's body: proportions, skeleton, and the warps that make everything fit. OWNER: avatar.
 *
 * Three spaces, all in metres with the feet at the origin and facing +Z:
 * 1. AUTHORING space: the anchor frames wearables are modelled in (see parts.ts). It never changes, so every item
 *    written against it keeps fitting whatever the body looks like.
 * 2. NEUTRAL body: medium build, medium height. `fromAuthoring()` warps authored vertices onto it.
 * 3. FINAL body: `shapeBody()` applies the player's build and height to neutral vertices and bone positions.
 */
import type { AvatarLook } from '../core/types';
import type { Anchor } from './parts';
import { clamp, curve, lerp, pwl, smooth, type V3 } from './sculpt';

/* ---------------- neutral body ---------------- */

/** Torso profile: [y, half width, half depth, centre z]. */
export const TORSO: readonly (readonly number[])[] = [
  [0.262, 0.03, 0.03, 0],
  [0.278, 0.082, 0.074, 0],
  [0.3, 0.116, 0.1, 0],
  [0.34, 0.134, 0.118, 0.001],
  [0.385, 0.134, 0.12, 0.004],
  [0.44, 0.127, 0.114, 0.006],
  [0.5, 0.122, 0.104, 0.003],
  [0.55, 0.116, 0.092, -0.002],
  [0.585, 0.096, 0.076, -0.004],
  [0.61, 0.062, 0.056, -0.004],
  [0.635, 0.046, 0.045, -0.002],
  [0.7, 0.044, 0.044, 0]
];
export const HIP_Y = 0.325;
export const LEG_X = 0.066;
export const SHOULDER: V3 = [0.124, 0.562, 0];
export const NECK_Y = 0.635;
/** Head centre above the head pivot. */
export const HEAD_UP = 0.216;
export const HEAD_Y = NECK_Y + HEAD_UP;
export const HEAD_R = 0.25;
/** Arm lengths from the shoulder. */
export const ELBOW = 0.112;
export const HAND = 0.226;
export const KNEE = 0.165;
export const ANKLE = 0.27;

/** Limb radius along the arm (d = distance below the shoulder) and the leg (d = distance below the hip). */
export const armR = (d: number): number => pwl([[0, 0.046], [0.05, 0.043], [0.112, 0.038], [0.19, 0.032]], d);
export const legR = (d: number): number => pwl([[0, 0.066], [0.06, 0.06], [0.165, 0.049], [0.28, 0.041]], d);

/* ---------------- skeleton ---------------- */

export const BONES = ['pelvis', 'spine', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR', 'cape', 'wingL', 'wingR', 'tail', 'drape', 'handL', 'handR'] as const;
export type BoneName = (typeof BONES)[number];
export const BONE_INDEX = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;
export const BONE_PARENT: Record<BoneName, BoneName | null> = {
  pelvis: null,
  spine: 'pelvis',
  chest: 'spine',
  head: 'chest',
  armL: 'chest',
  foreL: 'armL',
  armR: 'chest',
  foreR: 'armR',
  legL: 'pelvis',
  shinL: 'legL',
  legR: 'pelvis',
  shinR: 'legR',
  cape: 'chest',
  wingL: 'chest',
  wingR: 'chest',
  tail: 'head',
  drape: 'head',
  handL: 'foreL',
  handR: 'foreR'
};

/** Bone pivots on the neutral body. */
export const BONE_REST: Record<BoneName, V3> = {
  pelvis: [0, 0, 0],
  spine: [0, HIP_Y, 0],
  chest: [0, 0.45, 0],
  head: [0, NECK_Y, 0],
  armL: SHOULDER,
  foreL: [SHOULDER[0], SHOULDER[1] - ELBOW, 0],
  armR: [-SHOULDER[0], SHOULDER[1], 0],
  foreR: [-SHOULDER[0], SHOULDER[1] - ELBOW, 0],
  legL: [LEG_X, HIP_Y, 0],
  shinL: [LEG_X, HIP_Y - KNEE, 0],
  legR: [-LEG_X, HIP_Y, 0],
  shinR: [-LEG_X, HIP_Y - KNEE, 0],
  cape: [0, 0.59, -0.06],
  wingL: [0.045, 0.49, -0.115],
  wingR: [-0.045, 0.49, -0.115],
  tail: [0, HEAD_Y + 0.1, -0.24],
  drape: [0, HEAD_Y - 0.08, -0.16],
  handL: [SHOULDER[0], SHOULDER[1] - HAND, 0],
  handR: [-SHOULDER[0], SHOULDER[1] - HAND, 0]
};

/* ---------------- authoring space → neutral body ---------------- */

/** Anchor pivots in authoring space (body coordinates). */
export const AUTHOR_PIVOT: Record<Anchor, V3> = {
  torso: [0, 0, 0],
  head: [0, 0.83, 0],
  armL: [0.165, 0.53, 0],
  armR: [-0.165, 0.53, 0],
  handL: [0.165, 0.33, 0],
  handR: [-0.165, 0.33, 0],
  legL: [0.075, 0.27, 0],
  legR: [-0.075, 0.27, 0],
  cape: [0, 0.585, 0],
  wingL: [0.05, 0.46, -0.15],
  wingR: [-0.05, 0.46, -0.15],
  tail: [0, 0.93, -0.25]
};

const AUTHOR_TORSO: readonly (readonly number[])[] = [
  [0.245, 0.02],
  [0.25, 0.12],
  [0.28, 0.168],
  [0.33, 0.18],
  [0.4, 0.176],
  [0.47, 0.16],
  [0.535, 0.128],
  [0.578, 0.075],
  [0.595, 0.05]
];
const AUTHOR_DEPTH = 0.86;
const TORSO_Y: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.245, 0.27],
  [0.28, 0.305],
  [0.33, 0.355],
  [0.4, 0.43],
  [0.47, 0.5],
  [0.535, 0.56],
  [0.578, 0.603],
  [0.62, 0.64],
  [1.4, 1.42]
];

const ellipse = (rx: number, rz: number, x: number, z: number, r: number): number => {
  if (r < 1e-6) return rx;
  const s = x / r;
  const c = z / r;
  return 1 / Math.sqrt((s * s) / (rx * rx) + (c * c) / (rz * rz));
};

/** Radial offset that carries the authored torso surface onto the neutral one at height `y` (authoring). */
function warpTorso(p: V3): V3 {
  const [x, y, z] = p;
  const ny = pwl(TORSO_Y, y);
  const r = Math.hypot(x, z);
  const ay = clamp(y, 0.28, 0.56);
  const nyc = pwl(TORSO_Y, ay);
  const a = curve(AUTHOR_TORSO, 1, ay);
  const R0 = ellipse(a, a * AUTHOR_DEPTH, x, z, r);
  const R1 = ellipse(curve(TORSO, 1, nyc), curve(TORSO, 2, nyc), x, z, r);
  // Neck and collar pieces already fit; fade the correction out above the shoulders.
  const k = 1 - 0.65 * smooth(0.55, 0.6, y);
  const nr = r >= R0 ? r + (R1 - R0) * k : r * lerp(1, R1 / R0, k);
  const f = r > 1e-6 ? nr / r : 1;
  return [x * f, ny, z * f];
}

const ARM_K = HAND / 0.2;
const LEG_Y: readonly (readonly [number, number])[] = [
  [-0.28, -HIP_Y - 0.01],
  [-0.27, -HIP_Y],
  [-0.16, -HIP_Y + 0.11],
  [0, 0],
  [0.1, 0.1]
];

function warpLimb(p: V3, yn: number, r0: number, r1: number): V3 {
  const r = Math.hypot(p[0], p[2]);
  if (r < 1e-6) return [p[0], yn, p[2]];
  const f = r >= r0 ? (r + r1 - r0) / r : r1 / r0;
  return [p[0] * f, yn, p[2] * f];
}

/**
 * Warp a point given in an anchor's authoring frame to neutral body coordinates. `centre` is the part's own
 * centre in the same frame: small parts that sit on the body (buttons, pockets, buckles) move rigidly with the
 * surface under them instead of being bent.
 */
export function fromAuthoring(anchor: Anchor, p: V3, centre: V3): V3 {
  switch (anchor) {
    case 'head':
      return [p[0], p[1] + HEAD_Y, p[2]];
    case 'tail':
      return [p[0], p[1] + BONE_REST.tail[1], p[2] + BONE_REST.tail[2]];
    case 'handL':
    case 'handR': {
      const s = anchor === 'handL' ? 1 : -1;
      return [p[0] + s * SHOULDER[0], p[1] + SHOULDER[1] - HAND, p[2]];
    }
    case 'wingL':
    case 'wingR': {
      const b = BONE_REST[anchor];
      return [p[0] + b[0], p[1] + b[1], p[2] + b[2]];
    }
    case 'armL':
    case 'armR': {
      const s = anchor === 'armL' ? 1 : -1;
      const y = p[1] < 0 ? p[1] * ARM_K : p[1];
      const q = warpLimb(p, y, 0.048, armR(-y));
      return [q[0] + s * SHOULDER[0], y + SHOULDER[1], q[2]];
    }
    case 'legL':
    case 'legR': {
      const s = anchor === 'legL' ? 1 : -1;
      const y = pwl(LEG_Y, p[1]);
      // Shoes keep their authored size; trouser legs follow the slimmer leg.
      const k = smooth(-0.2, -0.15, p[1]);
      const q = warpLimb(p, y, 0.058, lerp(0.055, legR(-y), k));
      return [q[0] + s * LEG_X, y + HIP_Y, q[2]];
    }
    case 'cape': {
      // Capes hang from the shoulders: a little closer to the slimmer body.
      const f = lerp(0.8, 0.94, clamp(-p[1] / 0.45));
      return [p[0] * f, p[1] * 1.03 + 0.612, p[2] * f];
    }
    case 'torso':
    default: {
      const off = Math.hypot(centre[0], centre[2]);
      if (off > 0.06) {
        const c = warpTorso(centre);
        return [p[0] + c[0] - centre[0], p[1] + c[1] - centre[1], p[2] + c[2] - centre[2]];
      }
      return warpTorso(p);
    }
  }
}

/* ---------------- build and height ---------------- */

export interface Physique {
  /** Width / depth multipliers of the torso: shoulders, belly and hips. */
  shoulder: number;
  belly: number;
  hip: number;
  depth: number;
  limb: number;
  leg: number;
  torso: number;
}

const BUILD: Record<AvatarLook['build'], Omit<Physique, 'leg' | 'torso'>> = {
  slim: { shoulder: 0.93, belly: 0.87, hip: 0.89, depth: 0.89, limb: 0.88 },
  medium: { shoulder: 1, belly: 1, hip: 1, depth: 1, limb: 1 },
  sturdy: { shoulder: 1.17, belly: 1.09, hip: 1.05, depth: 1.08, limb: 1.15 },
  round: { shoulder: 1.09, belly: 1.25, hip: 1.17, depth: 1.25, limb: 1.13 }
};
const HEIGHT: Record<AvatarLook['height'], { leg: number; torso: number }> = {
  short: { leg: 0.78, torso: 0.92 },
  medium: { leg: 1, torso: 1 },
  tall: { leg: 1.24, torso: 1.07 }
};

export function physique(look: Pick<AvatarLook, 'build' | 'height'>): Physique {
  return { ...(BUILD[look.build] ?? BUILD.medium), ...(HEIGHT[look.height] ?? HEIGHT.medium) };
}

const FOOT_H = 0.08;

/** Final height of a neutral-body height: feet keep their size, legs and torso stretch. */
export function shapeY(y: number, ph: Physique): number {
  const hip = FOOT_H + (HIP_Y - FOOT_H) * ph.leg;
  if (y <= FOOT_H) return y;
  if (y <= HIP_Y) return FOOT_H + (y - FOOT_H) * ph.leg;
  if (y <= NECK_Y) return hip + (y - HIP_Y) * ph.torso;
  return hip + (NECK_Y - HIP_Y) * ph.torso + (y - NECK_Y);
}

/** Height of the head's centre for a build, for framing cameras. */
export const headHeight = (look: Pick<AvatarLook, 'build' | 'height'>): number => shapeY(HEAD_Y, physique(look));

function widthAt(y: number, ph: Physique): number {
  return pwl([[0.3, ph.hip], [0.42, ph.belly], [0.55, ph.shoulder], [0.61, lerp(1, ph.shoulder, 0.5)], [0.64, 1]], y);
}
function depthAt(y: number, ph: Physique): number {
  return pwl([[0.28, lerp(1, ph.depth, 0.6)], [0.42, ph.depth], [0.55, lerp(1, ph.depth, 0.6)], [0.62, 1]], y);
}

export type Region = 'torso' | 'head' | 'armL' | 'armR' | 'legL' | 'legR' | 'back';

export const REGION: Record<Anchor, Region> = {
  torso: 'torso',
  head: 'head',
  tail: 'head',
  armL: 'armL',
  handL: 'armL',
  armR: 'armR',
  handR: 'armR',
  legL: 'legL',
  legR: 'legR',
  cape: 'torso',
  wingL: 'back',
  wingR: 'back'
};

/** Apply build and height to a neutral-body point belonging to `region`. */
export function shapeBody(region: Region, p: V3, ph: Physique): V3 {
  const [x, y, z] = p;
  switch (region) {
    case 'head':
      return [x, shapeY(NECK_Y, ph) + (y - NECK_Y), z];
    case 'armL':
    case 'armR': {
      const s = region === 'armL' ? 1 : -1;
      const px = s * SHOULDER[0];
      return [px * widthAt(SHOULDER[1], ph) + (x - px) * ph.limb, shapeY(SHOULDER[1], ph) + (y - SHOULDER[1]) * lerp(1, ph.torso, 1.4), z * ph.limb];
    }
    case 'legL':
    case 'legR': {
      const s = region === 'legL' ? 1 : -1;
      const px = s * LEG_X;
      const k = lerp(1, ph.limb, smooth(0.05, 0.12, y));
      return [px * lerp(ph.hip, 1, 0.3) + (x - px) * k, shapeY(y, ph), z * k];
    }
    case 'back':
      return [x, shapeY(y, ph), z * depthAt(0.48, ph)];
    case 'torso':
    default:
      return [x * widthAt(y, ph), shapeY(y, ph), z * depthAt(y, ph)];
  }
}

export const BONE_REGION: Record<BoneName, Region> = {
  pelvis: 'torso', spine: 'torso', chest: 'torso', head: 'head', armL: 'armL', foreL: 'armL', armR: 'armR', foreR: 'armR',
  legL: 'legL', shinL: 'legL', legR: 'legR', shinR: 'legR', cape: 'torso', wingL: 'back', wingR: 'back', tail: 'head', drape: 'head', handL: 'armL', handR: 'armR'
};

/* ---------------- skin weights ---------------- */

/** How torso-anchored geometry follows the legs: hems of skirts, dresses and long coats swing with them. */
export type Flow = 'none' | 'skirt';

/** Write up to four [bone, weight] influences for a neutral-body point. Returns the number written. */
export function influences(anchor: Anchor, p: V3, flow: Flow, outB: number[], outW: number[]): number {
  let n = 0;
  const put = (b: BoneName, w: number) => {
    if (w > 0.001) {
      outB[n] = BONE_INDEX[b];
      outW[n++] = w;
    }
  };
  const [x, y, z] = p;
  switch (anchor) {
    case 'head': {
      // Long hair hanging below the jaw at the back and sides swings a little behind the head.
      const rel = y - HEAD_Y;
      const w = 0.75 * smooth(-0.16, -0.34, rel) * smooth(0.1, -0.02, z);
      put('drape', w);
      put('head', 1 - w);
      break;
    }
    case 'tail':
      put('tail', 1);
      break;
    case 'handL':
    case 'handR':
      put(anchor, 1);
      break;
    case 'armL':
    case 'armR': {
      const L = anchor === 'armL';
      const w = smooth(-0.026, 0.026, SHOULDER[1] - ELBOW - y);
      put(L ? 'foreL' : 'foreR', w);
      put(L ? 'armL' : 'armR', 1 - w);
      break;
    }
    case 'legL':
    case 'legR': {
      const w = smooth(-0.03, 0.03, HIP_Y - KNEE - y);
      put(anchor === 'legL' ? 'shinL' : 'shinR', w);
      put(anchor === 'legL' ? 'legL' : 'legR', 1 - w);
      break;
    }
    case 'cape':
      put('cape', 1);
      break;
    case 'wingL':
    case 'wingR':
      put(anchor, 1);
      break;
    case 'torso':
    default: {
      const chest = smooth(0.4, 0.5, y);
      const leg = flow === 'skirt' || y < 0.29 ? 0.62 * smooth(0.33, 0.14, y) : 0;
      const side = smooth(-0.07, 0.07, x);
      put('legL', leg * side);
      put('legR', leg * (1 - side));
      put('chest', chest);
      put('spine', 1 - chest - leg);
      if (n > 4) n = 4;
    }
  }
  return n;
}
