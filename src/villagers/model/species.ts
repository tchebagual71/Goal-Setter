/**
 * The sixteen species: head shape, ears, muzzle or beak, tail, markings and how hats sit. OWNER: villagers.
 * Coordinates are head-local metres for a head of scale 1 (the builder scales them with the body's `head` factor).
 */
import type { Species } from '../../core/types';
import { primitives as G } from '../../avatar';
import type { EyeStyle, FaceSpec, MouthStyle } from './face';
import type { Build, Character, Ctx, Palette } from './blueprint';
import type { FaceGeoSpec, VPart } from './rig';
import { ball, cached, keyOf, leaf, lumaHex, mixHex, naturalAccent, orb, shadeHex, smooth, tube, type V3 } from './shapes';

type Paint = NonNullable<VPart['paint']>;

export interface SpeciesKit {
  head: V3;
  headShape?: (x: number, y: number, z: number) => number;
  build?: Partial<Build>;
  /** Ear root on the model's left. */
  earAt: V3;
  jawAt?: V3;
  tailLen?: number;
  /** How far ears or antlers rise above the head (for bubbles). */
  topExtra?: number;
  eye: EyeStyle;
  eyeX: number;
  eyeY: number;
  eyeSize?: number;
  mouth: MouthStyle;
  mouthY: number;
  arm?: 'paw' | 'wing' | 'flipper';
  foot?: 'paw' | 'web' | 'hoof';
  /** Lumpiness of a woolly body, metres. */
  wool?: number;
  palette?: (pal: Palette, ch: Character) => void;
  bodyPaint?: (c: Ctx) => Paint | undefined;
  headPaint?: (c: Ctx) => Paint | undefined;
  wingColor?: (pal: Palette) => string;
  legColor?: (pal: Palette) => string;
  footColor?: (pal: Palette) => string;
  faceFur?: (pal: Palette) => string;
  muzzleColor?: (pal: Palette) => string;
  face?: (c: Ctx) => Partial<FaceSpec>;
  buildHead: (c: Ctx, fg: FaceGeoSpec) => void;
  buildTail?: (c: Ctx) => void;
  /** Hats: height of the rim as a fraction of the head's half-height, and a size factor. */
  hat: { y: number; r: number };
}

/** Bump on a unit direction: 1 at (dx,dy,dz), fading over `w`. */
const lobe = (x: number, y: number, z: number, dx: number, dy: number, dz: number, w: number): number => {
  const l = Math.hypot(dx, dy, dz);
  return Math.exp(-(Math.pow(x - dx / l, 2) + Math.pow(y - dy / l, 2) + Math.pow(z - dz / l, 2)) / (w * w));
};
const cheeks = (amount: number, dy = -0.45, dz = 0.35, w = 0.5) => (x: number, y: number, z: number) => 1 + amount * lobe(Math.abs(x), y, z, 0.85, dy, dz, w);

/** A muzzle: adds the form and makes the mouth patch follow it. */
function muzzle(c: Ctx, fg: FaceGeoSpec, r: V3, at: V3, color: string, paint?: Paint): void {
  const s = c.b.head;
  const R: V3 = [r[0] * s, r[1] * s, r[2] * s];
  const A: V3 = [at[0] * s, at[1] * s, at[2] * s];
  c.head({ geo: cached(keyOf('muz', ...R), () => orb(R[0], R[1], R[2], { w: 14, h: 10 })), color, pos: A, paint });
  const mz = (x: number, y: number): number => {
    const q = 1 - Math.pow((x - A[0]) / R[0], 2) - Math.pow((y - A[1]) / R[1], 2);
    return q > 0 ? A[2] + R[2] * Math.sqrt(q) : -1;
  };
  c.muzzleZ = mz;
  fg.mouthZ = (x, y) => Math.max(c.headZ(x, y), mz(x, y));
}

function nose(c: Ctx, r: V3, at: V3, color: string): void {
  const s = c.b.head;
  c.head({ geo: ball(r[0] * s, r[1] * s, r[2] * s, 10, 7), color, pos: [at[0] * s, at[1] * s, at[2] * s], shade: 1.05 });
}

function ear(c: Ctx, geo: VPart['geo'], pos: V3, rot: V3, color: string, paint?: Paint, scl?: V3): void {
  const s = c.b.head;
  c.head({ geo, color, pos: [pos[0] * s, pos[1] * s, pos[2] * s], rot, scl: scl ? [scl[0] * s, scl[1] * s, scl[2] * s] : s, paint, skin: c.skin.ear, sym: true });
}

/** Pointed ear with a cupped, coloured inside. */
const pointEar = (h: number, w: number, tip = 0.85) =>
  cached(keyOf('pear', h, w, tip), () => leaf({ h, width: (t) => w * Math.pow(1 - t, tip) + 0.004, thick: (t) => 0.03 * (1 - t) + 0.007, bend: (t) => 0.02 * t * t, cup: 1, rows: 7, seg: 10 }));
const innerEar = (inner: string, h: number, w: number, from = 0.12, to = 0.72): Paint => (_x, _y, _z, lx, ly, lz) =>
  lz > 0.004 && ly > h * from && ly < h * to && Math.abs(lx) < w * 0.62 * (1 - ly / h) ? inner : undefined;
const roundEar = (r: number, d = 0.4) => cached(keyOf('rear', r, d), () => orb(r, r, r * d, { w: 12, h: 9, shape: (x, y, z) => (z > 0.3 ? 1 - 0.35 * (1 - x * x - y * y * 0.4) * z : 1) }));
const innerRound = (inner: string, r: number): Paint => (_x, _y, _z, lx, ly, lz) => (lz > 0 && Math.hypot(lx, ly) < r * 0.62 ? inner : undefined);

function tail(c: Ctx, pts: V3[], radius: (t: number) => number, color: string, paint?: Paint, o: { seg?: number; steps?: number } = {}): void {
  const [bx, by, bz] = c.f.tail;
  c.add({ geo: tube(pts, radius, { seg: o.seg ?? 8, steps: o.steps ?? 9 }), color, pos: [bx, by, bz + 0.02], paint, skin: c.skin.tail });
}

const tuft = (h: number, w: number) => cached(keyOf('tuft', h, w), () => leaf({ h, width: (t) => w * (1 - t) + 0.002, thick: (t) => w * 0.7 * (1 - t) + 0.002, rows: 4, seg: 7 }));

export const SPECIES: Record<Species, SpeciesKit> = {
  cat: {
    head: [0.29, 0.25, 0.262],
    headShape: cheeks(0.09),
    earAt: [0.15, 0.17, 0],
    topExtra: 0.14,
    tailLen: 0.3,
    eye: 'oval',
    eyeX: 0.108,
    eyeY: 0.008,
    mouth: 'cat',
    mouthY: -0.108,
    muzzleColor: (p) => naturalAccent(p.body, p.accent),
    hat: { y: 0.62, r: 0.8 },
    buildHead(c, fg) {
      const p = c.pal;
      ear(c, pointEar(0.17, 0.09), [0.15, 0.165, -0.01], [0, 0.15, -0.34], p.body, innerEar(p.pink, 0.17, 0.09));
      muzzle(c, fg, [0.088, 0.058, 0.05], [0, -0.09, 0.218], naturalAccent(p.body, p.accent));
      nose(c, [0.021, 0.015, 0.013], [0, -0.058, 0.272], p.pink);
      // Cheek fluff.
      for (const [y, r] of [[-0.07, -1.9], [-0.12, -2.25]] as const) c.head({ geo: tuft(0.075, 0.03), color: p.body, pos: [0.25 * c.b.head, y * c.b.head, 0.06], rot: [0, 0, r], sym: true });
    },
    buildTail(c) {
      const fluffy = c.design.tailStyle === 'fluffy';
      tail(c, [[0, 0, 0], [0, 0.0, -0.1], [0, 0.1, -0.19], [0.01, 0.23, -0.17], [0.04, 0.31, -0.1]], (t) => (fluffy ? 0.03 + 0.035 * Math.sin(Math.PI * Math.min(1, t * 1.1)) : 0.03 - 0.006 * t), c.pal.body, (_x, y) => (y > c.f.tail[1] + 0.22 ? c.pal.accent : undefined));
    }
  },
  dog: {
    head: [0.29, 0.26, 0.262],
    earAt: [0.225, 0.175, -0.01],
    tailLen: 0.17,
    eye: 'oval',
    eyeX: 0.104,
    eyeY: 0.022,
    mouth: 'smile',
    mouthY: -0.118,
    muzzleColor: (p) => p.accent,
    hat: { y: 0.6, r: 0.82 },
    face: (c) => (c.design.marks === 'patch' ? { mask: { kind: 'patch', color: mixHex(c.pal.body, c.pal.accent, 0.8) } } : {}),
    buildHead(c, fg) {
      const p = c.pal;
      if (c.design.earStyle === 'perky') {
        // Upright ears with the tips folded forward.
        ear(c, cached('dogperk', () => leaf({ h: 0.16, width: (t) => 0.075 * Math.pow(1 - t, 0.7) + 0.004, thick: (t) => 0.026 * (1 - t) + 0.006, bend: (t) => -0.07 * smooth(0.55, 1, t), cup: 0.8 })), [0.17, 0.16, 0], [0, 0.2, -0.3], p.body, innerEar(p.accent, 0.16, 0.075));
      } else {
        // Soft ears that hang from high on the head, a shade apart from the coat.
        const tone = lumaHex(p.accent) < lumaHex(p.body) - 0.04 ? p.accent : shadeHex(p.body, 0.26);
        ear(c, cached('dogflop', () => leaf({ h: 0.23, width: (t) => 0.03 + 0.05 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)), thick: (t) => 0.024 - 0.008 * t, bend: (t) => 0.03 * Math.sin(t * Math.PI), rows: 7, seg: 10 })), [0.225, 0.175, -0.01], [0, 0, -(Math.PI - 0.2)], tone);
      }
      muzzle(c, fg, [0.115, 0.085, 0.092], [0, -0.082, 0.2], p.accent);
      nose(c, [0.036, 0.027, 0.024], [0, -0.038, 0.292], p.nose);
    },
    buildTail(c) {
      tail(c, [[0, 0, 0], [0, 0.05, -0.08], [0, 0.14, -0.11], [0, 0.2, -0.08]], (t) => 0.032 - 0.014 * t, c.pal.body, (_x, y) => (y > c.f.tail[1] + 0.13 ? c.pal.accent : undefined), { steps: 7 });
    }
  },
  bunny: {
    head: [0.28, 0.25, 0.26],
    headShape: cheeks(0.07),
    earAt: [0.085, 0.21, -0.02],
    topExtra: 0.33,
    tailLen: 0.08,
    eye: 'oval',
    eyeX: 0.105,
    eyeY: 0.012,
    mouth: 'cat',
    mouthY: -0.106,
    muzzleColor: (p) => p.white,
    hat: { y: 0.66, r: 0.74 },
    buildHead(c, fg) {
      const p = c.pal;
      const h = 0.34;
      ear(c, cached('bunear', () => leaf({ h, width: (t) => 0.022 + 0.04 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)), thick: (t) => 0.022 * (1 - 0.6 * t), bend: (t) => 0.035 * t * t, cup: 1, rows: 9, seg: 10 })), [0.085, 0.2, -0.025], [-0.1, 0.12, -0.12], p.body, (_x, _y, _z, lx, ly, lz) => (lz > 0.003 && ly > 0.05 && ly < 0.3 && Math.abs(lx) < 0.034 * Math.sin(Math.PI * (ly / h)) ? p.pink : undefined));
      muzzle(c, fg, [0.08, 0.055, 0.05], [0, -0.088, 0.215], p.white);
      nose(c, [0.019, 0.014, 0.012], [0, -0.058, 0.268], p.pink);
    },
    buildTail(c) {
      const [x, y, z] = c.f.tail;
      c.add({ geo: cached('puff', () => orb(0.062, 0.058, 0.058, { w: 10, h: 8, shape: (a, b2, d) => 1 + 0.06 * Math.sin(a * 9) * Math.sin(b2 * 8 + d * 7) })), color: c.pal.white, pos: [x, y + 0.01, z - 0.02], skin: 'pelvis' });
    }
  },
  bear: {
    head: [0.31, 0.27, 0.28],
    build: { girth: 1.14, belly: 0.7, chest: 1.12, armR: 0.052, legR: 0.064 },
    earAt: [0.205, 0.2, -0.01],
    tailLen: 0.06,
    eye: 'round',
    eyeX: 0.108,
    eyeY: 0.03,
    eyeSize: 0.82,
    mouth: 'smile',
    mouthY: -0.125,
    muzzleColor: (p) => p.accent,
    hat: { y: 0.6, r: 0.84 },
    buildHead(c, fg) {
      const p = c.pal;
      ear(c, roundEar(0.08), [0.205, 0.205, -0.01], [0, 0.1, -0.2], p.body, innerRound(p.accent, 0.08));
      muzzle(c, fg, [0.122, 0.09, 0.082], [0, -0.084, 0.218], p.accent);
      nose(c, [0.042, 0.03, 0.026], [0, -0.04, 0.298], p.nose);
    },
    buildTail(c) {
      const [x, y, z] = c.f.tail;
      c.add({ geo: ball(0.05, 0.046, 0.046), color: c.pal.body, pos: [x, y, z - 0.012], skin: 'pelvis' });
    }
  },
  fox: {
    head: [0.29, 0.25, 0.262],
    headShape: (x, y, z) => 1 + 0.15 * lobe(Math.abs(x), y, z, 0.9, -0.32, 0.25, 0.42),
    build: { girth: 0.94, belly: 0.25 },
    earAt: [0.16, 0.17, 0],
    topExtra: 0.17,
    tailLen: 0.36,
    eye: 'oval',
    eyeX: 0.106,
    eyeY: 0.016,
    mouth: 'smile',
    mouthY: -0.116,
    muzzleColor: (p) => p.accent,
    hat: { y: 0.62, r: 0.8 },
    headPaint: (c) => (x, y, z) => (z > -0.04 && y < (-0.05 + 0.1 * Math.max(0, Math.abs(x) / c.b.head - 0.12)) * c.b.head ? c.pal.accent : undefined),
    buildHead(c, fg) {
      const p = c.pal;
      ear(c, pointEar(0.21, 0.095, 0.8), [0.16, 0.165, -0.01], [0, 0.18, -0.3], p.body, (x, y, z, lx, ly, lz) => (ly > 0.145 ? p.dark : innerEar(p.accent, 0.21, 0.095)(x, y, z, lx, ly, lz)));
      muzzle(c, fg, [0.086, 0.066, 0.108], [0, -0.086, 0.2], p.accent);
      nose(c, [0.03, 0.022, 0.02], [0, -0.062, 0.3], p.nose);
      for (const [y, r] of [[-0.06, -1.85], [-0.115, -2.2]] as const) c.head({ geo: tuft(0.085, 0.034), color: p.accent, pos: [0.265 * c.b.head, y * c.b.head, 0.05], rot: [0, 0, r], sym: true });
    },
    buildTail(c) {
      const ty = c.f.tail[1];
      const tz = c.f.tail[2];
      tail(c, [[0, 0, 0], [0, 0.03, -0.1], [0, 0.13, -0.22], [0, 0.27, -0.26], [0, 0.38, -0.2]], (t) => 0.03 + 0.068 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.04)), 0.9), c.pal.body, (_x, y, z) => (y > ty + 0.27 && z > tz - 0.36 ? c.pal.accent : undefined), { seg: 10, steps: 11 });
    }
  },
  duck: {
    head: [0.272, 0.255, 0.262],
    build: { legLen: 0.11, belly: 0.75, girth: 1.04, torsoH: 0.26 },
    earAt: [0.1, 0.2, 0],
    jawAt: [0, -0.082, 0.2],
    tailLen: 0.1,
    eye: 'oval',
    eyeX: 0.108,
    eyeY: 0.02,
    mouth: 'none',
    mouthY: -0.1,
    arm: 'wing',
    foot: 'web',
    legColor: () => '#f4a640',
    footColor: () => '#f4a640',
    hat: { y: 0.6, r: 0.8 },
    buildHead(c) {
      const s = c.b.head;
      const beak = '#f4a640';
      const bill = (ry: number, k: number) => cached(keyOf('bill', ry, k), () => orb(0.092 * k, ry, 0.098 * k, { w: 14, h: 8, shape: (x, _y, z) => (z > 0 ? 1 + 0.12 * (1 - x * x) : 0.8) }));
      c.head({ geo: bill(0.027, 1), color: beak, pos: [0, -0.07 * s, 0.235 * s], rot: [0.12, 0, 0], scl: s, shade: 1.04 });
      c.head({ geo: bill(0.017, 0.88), color: shadeHex(beak, 0.1), pos: [0, -0.094 * s, 0.226 * s], rot: [0.1, 0, 0], scl: s, skin: 'jaw' });
      // A curl of down on the crown.
      c.head({ geo: cached('ducktuft', () => tube([[0, 0, 0], [0.005, 0.05, -0.01], [0.03, 0.085, -0.02], [0.06, 0.08, -0.02]], (t) => 0.02 * (1 - 0.7 * t), { seg: 7, steps: 6 })), color: c.pal.body, pos: [0, (c.headR[1] - 0.012), -0.01] });
    },
    buildTail(c) {
      const [x, y, z] = c.f.tail;
      c.add({ geo: cached('ducktail', () => leaf({ h: 0.11, width: (t) => 0.06 * (1 - t * 0.8), thick: (t) => 0.03 * (1 - t), rows: 4, seg: 8 })), color: c.pal.body, pos: [x, y + 0.01, z + 0.03], rot: [-1.05, 0, 0], skin: c.skin.tail });
    }
  },
  penguin: {
    head: [0.28, 0.25, 0.262],
    build: { legLen: 0.085, belly: 0.9, girth: 1.08, torsoH: 0.3, chest: 0.95 },
    earAt: [0.1, 0.2, 0],
    jawAt: [0, -0.07, 0.22],
    tailLen: 0.08,
    eye: 'oval',
    eyeX: 0.1,
    eyeY: 0.02,
    mouth: 'none',
    mouthY: -0.1,
    arm: 'flipper',
    foot: 'web',
    legColor: () => '#f4a640',
    faceFur: (p) => p.accent,
    hat: { y: 0.6, r: 0.8 },
    // A heart-shaped white face and a white front.
    headPaint: (c) => (x, y, z) => {
      const s = c.b.head;
      const ax = Math.abs(x) / s;
      const yy = y / s;
      return z > 0 && yy < 0.105 - 0.9 * Math.pow(Math.max(0, 0.085 - ax), 1) - 2.2 * Math.pow(Math.max(0, ax - 0.1), 2) && ax < 0.215 - 0.25 * Math.max(0, -yy - 0.05) ? c.pal.accent : undefined;
    },
    bodyPaint: (c) => (x, y, z) => (z > 0 && Math.abs(x) < c.rx(y) * 0.74 ? c.pal.accent : undefined),
    buildHead(c) {
      const s = c.b.head;
      const beak = '#f4a640';
      c.head({ geo: cached('pbeak', () => orb(0.045, 0.024, 0.07, { w: 10, h: 7 })), color: beak, pos: [0, -0.062 * s, 0.245 * s], scl: s });
      c.head({ geo: cached('pbeak2', () => orb(0.038, 0.014, 0.06, { w: 10, h: 6 })), color: shadeHex(beak, 0.12), pos: [0, -0.08 * s, 0.24 * s], scl: s, skin: 'jaw' });
    },
    buildTail(c) {
      const [x, y, z] = c.f.tail;
      c.add({ geo: cached('ptail', () => leaf({ h: 0.08, width: (t) => 0.05 * (1 - t), thick: (t) => 0.02 * (1 - t), rows: 3, seg: 7 })), color: c.pal.body, pos: [x, y - 0.03, z + 0.03], rot: [-1.5, 0, 0], skin: c.skin.tail });
    }
  },
  frog: {
    head: [0.31, 0.215, 0.25],
    headShape: (x, y, z) => 1 + 0.36 * lobe(Math.abs(x), y, z, 0.44, 0.78, 0.44, 0.36),
    build: { legLen: 0.12, belly: 0.6, girth: 1.02, armLen: 0.19 },
    earAt: [0.13, 0.2, 0.05],
    tailLen: 0.05,
    eye: 'big',
    eyeX: 0.135,
    eyeY: 0.125,
    eyeSize: 0.92,
    mouth: 'wide',
    mouthY: -0.062,
    foot: 'web',
    footColor: (p) => shadeHex(p.body, 0.1),
    hat: { y: 0.42, r: 0.6 },
    headPaint: (c) => (_x, y, z) => (z > 0 && y < -0.085 * c.b.head ? mixHex(c.pal.body, c.pal.accent, 0.75) : undefined),
    bodyPaint: (c) => (x, y, z) => (z > 0 && Math.abs(x) < c.rx(y) * 0.7 ? mixHex(c.pal.body, c.pal.accent, 0.75) : undefined),
    face: (c) => ({ blushX: 0.19 * c.b.head, blushY: -0.01, brows: 'none' }),
    buildHead(_c, fg) {
      // The eyes sit high on their bumps: a taller patch, centred between brow and cheek.
      fg.eyeHalf = [0.23, 0.115];
    }
  },
  hamster: {
    head: [0.3, 0.26, 0.27],
    headShape: (x, y, z) => 1 + 0.17 * lobe(Math.abs(x), y, z, 0.82, -0.42, 0.42, 0.5),
    build: { scale: 0.88, legLen: 0.1, belly: 0.9, girth: 1.1, torsoH: 0.24, armLen: 0.17 },
    earAt: [0.2, 0.2, -0.01],
    tailLen: 0.04,
    eye: 'round',
    eyeX: 0.1,
    eyeY: 0.03,
    eyeSize: 0.9,
    mouth: 'tiny',
    mouthY: -0.1,
    muzzleColor: (p) => p.white,
    hat: { y: 0.6, r: 0.8 },
    headPaint: (c) => (x, y, z) => (z > 0.03 && y < -0.02 * c.b.head + 0.22 * Math.abs(x) - 0.03 ? c.pal.white : undefined),
    bodyPaint: (c) => (x, y, z) => (z > 0 && Math.abs(x) < c.rx(y) * 0.66 ? c.pal.white : undefined),
    buildHead(c, fg) {
      const p = c.pal;
      ear(c, roundEar(0.058, 0.45), [0.2, 0.2, -0.01], [0, 0.1, -0.35], p.body, innerRound(p.pink, 0.058));
      muzzle(c, fg, [0.07, 0.05, 0.04], [0, -0.075, 0.232], p.white);
      nose(c, [0.017, 0.013, 0.011], [0, -0.05, 0.275], p.pink);
    },
    buildTail(c) {
      const [x, y, z] = c.f.tail;
      c.add({ geo: ball(0.028), color: c.pal.body, pos: [x, y - 0.01, z], skin: 'pelvis' });
    }
  },
  sheep: {
    head: [0.262, 0.245, 0.255],
    build: { belly: 0.75, girth: 1.12 },
    earAt: [0.22, 0.06, 0],
    tailLen: 0.06,
    wool: 0.016,
    eye: 'oval',
    eyeX: 0.098,
    eyeY: 0.0,
    mouth: 'cat',
    mouthY: -0.118,
    palette: (p) => {
      p.paw = mixHex(p.body, '#7a6a66', 0.72);
    },
    faceFur: (p) => mixHex(p.body, '#e2c4a8', 0.6),
    muzzleColor: (p) => mixHex(p.body, '#e2c4a8', 0.6),
    legColor: (p) => mixHex(p.body, '#7a6a66', 0.72),
    hat: { y: 0.78, r: 0.86 },
    headPaint: (c) => () => mixHex(c.pal.body, '#e2c4a8', 0.6),
    buildHead(c, fg) {
      const p = c.pal;
      const s = c.b.head;
      const face = mixHex(p.body, '#e2c4a8', 0.6);
      // A cloud of wool over the crown and down the back of the head.
      const puff = cached('woolpuff', () => orb(1, 1, 1, { w: 9, h: 7 }));
      const spots: [number, number, number, number][] = [
        [0, 0.2, 0.06, 0.125], [0.13, 0.17, 0.05, 0.105], [-0.13, 0.17, 0.05, 0.105], [0.2, 0.1, -0.03, 0.1], [-0.2, 0.1, -0.03, 0.1],
        [0, 0.16, -0.12, 0.14], [0.15, 0.04, -0.14, 0.115], [-0.15, 0.04, -0.14, 0.115], [0, 0, -0.2, 0.12], [0.07, 0.23, -0.04, 0.095], [-0.07, 0.23, -0.04, 0.095]
      ];
      for (const [x, y, z, r] of spots) c.head({ geo: puff, color: p.body, pos: [x * s, y * s, z * s], scl: r * s });
      ear(c, cached('sheepear', () => leaf({ h: 0.13, width: (t) => 0.02 + 0.035 * Math.sin(Math.PI * Math.min(1, t + 0.05)), thick: () => 0.016, cup: 0.6, rows: 5, seg: 8 })), [0.215, 0.07, 0.0], [0, 0, -1.85], face, (_x, _y, _z, lx, ly, lz) => (lz > 0.002 && ly > 0.03 && ly < 0.1 && Math.abs(lx) < 0.025 ? p.pink : undefined));
      muzzle(c, fg, [0.09, 0.068, 0.062], [0, -0.092, 0.208], face);
      nose(c, [0.02, 0.013, 0.012], [0, -0.066, 0.27], p.pink);
    },
    buildTail(c) {
      const [x, y, z] = c.f.tail;
      c.add({ geo: ball(0.055), color: c.pal.body, pos: [x, y + 0.01, z - 0.02], skin: 'pelvis' });
    }
  },
  raccoon: {
    head: [0.3, 0.25, 0.262],
    headShape: (x, y, z) => 1 + 0.13 * lobe(Math.abs(x), y, z, 0.9, -0.3, 0.25, 0.42),
    build: { belly: 0.6, girth: 1.04 },
    earAt: [0.18, 0.18, 0],
    topExtra: 0.1,
    tailLen: 0.34,
    eye: 'round',
    eyeX: 0.105,
    eyeY: 0.014,
    eyeSize: 0.86,
    mouth: 'smile',
    mouthY: -0.116,
    muzzleColor: (p) => mixHex(p.body, '#ffffff', 0.72),
    hat: { y: 0.62, r: 0.82 },
    face: (c) => ({ mask: { kind: 'band', color: c.pal.accent }, ink: '#2c2428', browColor: mixHex(c.pal.body, '#ffffff', 0.7), blushY: -0.085 }),
    headPaint: (c) => (x, y, z) => (z > 0.02 && y > 0.085 * c.b.head && y < 0.17 * c.b.head && Math.abs(x) < 0.2 ? mixHex(c.pal.body, '#ffffff', 0.5) : undefined),
    buildHead(c, fg) {
      const p = c.pal;
      const light = mixHex(p.body, '#ffffff', 0.72);
      ear(c, cached('racear', () => leaf({ h: 0.12, width: (t) => 0.075 * Math.pow(1 - t, 0.55) + 0.004, thick: (t) => 0.028 * (1 - t) + 0.007, cup: 0.9, rows: 6, seg: 10 })), [0.18, 0.175, -0.01], [0, 0.15, -0.36], p.accent, (_x, _y, _z, lx, ly) => (ly > 0.085 || Math.abs(lx) > 0.05 ? light : undefined));
      muzzle(c, fg, [0.092, 0.07, 0.09], [0, -0.088, 0.202], light);
      nose(c, [0.03, 0.022, 0.02], [0, -0.058, 0.288], '#2c2428');
      for (const [y, r] of [[-0.06, -1.85], [-0.115, -2.2]] as const) c.head({ geo: tuft(0.08, 0.034), color: light, pos: [0.272 * c.b.head, y * c.b.head, 0.04], rot: [0, 0, r], sym: true });
    },
    buildTail(c) {
      const tz = c.f.tail[2];
      const ty = c.f.tail[1];
      tail(c, [[0, 0, 0], [0, 0.02, -0.1], [0, 0.09, -0.21], [0, 0.2, -0.27], [0, 0.31, -0.25]], (t) => 0.034 + 0.04 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.06)), c.pal.body, (_x, y, z) => (Math.floor(Math.hypot(y - ty, z - tz) / 0.055) % 2 === 1 ? c.pal.accent : undefined), { seg: 10, steps: 14 });
    }
  },
  owl: {
    head: [0.3, 0.265, 0.268],
    build: { legLen: 0.085, belly: 0.85, girth: 1.1, torsoH: 0.29 },
    earAt: [0.17, 0.2, 0],
    jawAt: [0, -0.06, 0.24],
    topExtra: 0.1,
    tailLen: 0.1,
    eye: 'big',
    eyeX: 0.108,
    eyeY: 0.022,
    eyeSize: 0.98,
    mouth: 'none',
    mouthY: -0.1,
    arm: 'wing',
    foot: 'web',
    legColor: () => '#e8b04a',
    footColor: () => '#e8b04a',
    wingColor: (p) => shadeHex(p.body, 0.16),
    hat: { y: 0.6, r: 0.82 },
    face: (c) => ({ mask: { kind: 'rings', color: c.pal.accent }, blush: null, brows: 'none' }),
    // Scalloped breast feathers.
    bodyPaint: (c) => (x, y, z) => (z > 0 && Math.abs(x) < c.rx(y) * 0.78 ? (Math.sin(y * 78) * Math.cos(x * 62 + Math.floor(y * 12.4) * 1.6) > 0.25 ? mixHex(c.pal.accent, c.pal.body, 0.35) : c.pal.accent) : undefined),
    buildHead(c) {
      const p = c.pal;
      const s = c.b.head;
      ear(c, cached('owltuft', () => leaf({ h: 0.11, width: (t) => 0.045 * Math.pow(1 - t, 0.7) + 0.003, thick: (t) => 0.026 * (1 - t) + 0.004, rows: 5, seg: 8 })), [0.17, 0.19, 0.02], [0.1, 0, -0.75], shadeHex(p.body, 0.16));
      const beak = '#f0b445';
      c.head({ geo: cached('obeak', () => orb(0.03, 0.036, 0.04, { w: 9, h: 7, shape: (_x, y) => (y < 0 ? 1 + 0.25 * -y : 0.9) })), color: beak, pos: [0, -0.046 * s, 0.262 * s], rot: [0.5, 0, 0], scl: s });
      c.head({ geo: cached('obeak2', () => orb(0.022, 0.012, 0.026, { w: 8, h: 5 })), color: shadeHex(beak, 0.15), pos: [0, -0.078 * s, 0.252 * s], scl: s, skin: 'jaw' });
    },
    buildTail(c) {
      const [x, y, z] = c.f.tail;
      c.add({ geo: cached('owltail', () => leaf({ h: 0.11, width: (t) => 0.05 + 0.03 * t, thick: () => 0.014, rows: 3, seg: 8 })), color: shadeHex(c.pal.body, 0.16), pos: [x, y - 0.01, z + 0.03], rot: [-2.1, 0, 0], skin: c.skin.tail });
    }
  },
  pig: {
    head: [0.3, 0.262, 0.27],
    build: { belly: 0.85, girth: 1.12, legLen: 0.12 },
    earAt: [0.18, 0.2, 0.02],
    tailLen: 0.1,
    eye: 'oval',
    eyeX: 0.11,
    eyeY: 0.034,
    eyeSize: 0.9,
    mouth: 'smile',
    mouthY: -0.138,
    hat: { y: 0.6, r: 0.82 },
    buildHead(c) {
      const p = c.pal;
      const s = c.b.head;
      const snout = shadeHex(mixHex(p.body, '#f08a9c', 0.35), 0.04);
      ear(c, cached('pigear', () => leaf({ h: 0.13, width: (t) => 0.075 * Math.pow(1 - t, 0.6) + 0.004, thick: (t) => 0.02 * (1 - t) + 0.006, bend: (t) => -0.075 * t * t, rows: 6, seg: 9 })), [0.18, 0.19, 0.02], [0.25, 0.3, -0.5], shadeHex(p.body, 0.05));
      c.head({ geo: cached('snout', () => orb(0.082, 0.062, 0.05, { w: 14, h: 9, shape: (_x, _y, z) => (z > 0.6 ? 0.9 : 1) })), color: snout, pos: [0, -0.052 * s, 0.25 * s], scl: s });
      for (const sx of [-1, 1]) c.head({ geo: ball(0.012, 0.017, 0.008, 7, 5), color: shadeHex(snout, 0.42), pos: [sx * 0.027 * s, -0.05 * s, 0.298 * s] });
    },
    buildTail(c) {
      const pts: V3[] = [];
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI * 3.2;
        pts.push([Math.sin(a) * 0.03, 0.02 + Math.cos(a) * 0.03 - 0.03, -0.012 * i]);
      }
      tail(c, pts, () => 0.011, shadeHex(c.pal.body, 0.06), undefined, { seg: 6, steps: 20 });
    }
  },
  mouse: {
    head: [0.272, 0.242, 0.255],
    build: { scale: 0.84, legLen: 0.11, belly: 0.55, girth: 0.96, torsoH: 0.24, armLen: 0.17, armR: 0.04 },
    earAt: [0.2, 0.17, -0.02],
    topExtra: 0.14,
    tailLen: 0.34,
    eye: 'round',
    eyeX: 0.1,
    eyeY: 0.02,
    mouth: 'tiny',
    mouthY: -0.104,
    muzzleColor: (p) => mixHex(p.body, '#ffffff', 0.5),
    hat: { y: 0.66, r: 0.62 },
    buildHead(c, fg) {
      const p = c.pal;
      ear(c, roundEar(0.128, 0.22), [0.215, 0.175, -0.03], [0, 0.25, -0.3], p.body, innerRound(p.accent, 0.128));
      muzzle(c, fg, [0.068, 0.052, 0.07], [0, -0.076, 0.215], mixHex(p.body, '#ffffff', 0.5));
      nose(c, [0.018, 0.015, 0.014], [0, -0.058, 0.286], p.pink);
      // Whiskers.
      for (const r of [-0.18, 0.12]) c.head({ geo: G.cyl(0.0028, 0.0018, 0.11, 5), color: mixHex(p.body, '#ffffff', 0.7), pos: [0.11 * c.b.head, (-0.078 + r * 0.06) * c.b.head, 0.225 * c.b.head], rot: [0, 0.5, Math.PI / 2 + r], sym: true });
    },
    buildTail(c) {
      tail(c, [[0, 0, 0], [0, -0.04, -0.1], [0.03, -0.05, -0.2], [0.08, 0.02, -0.27], [0.06, 0.12, -0.3]], (t) => 0.016 - 0.009 * t, mixHex(c.pal.accent, c.pal.body, 0.3), undefined, { seg: 6, steps: 12 });
    }
  },
  koala: {
    head: [0.31, 0.262, 0.272],
    build: { belly: 0.8, girth: 1.1, legLen: 0.12, armR: 0.05 },
    earAt: [0.25, 0.14, -0.02],
    tailLen: 0.04,
    topExtra: 0.06,
    eye: 'round',
    eyeX: 0.118,
    eyeY: 0.028,
    eyeSize: 0.8,
    mouth: 'smile',
    mouthY: -0.128,
    hat: { y: 0.62, r: 0.8 },
    headPaint: (c) => (x, y, z) => (z > 0.05 && y < -0.085 * c.b.head && Math.abs(x) < 0.12 ? c.pal.accent : undefined),
    bodyPaint: (c) => (x, y, z) => (z > 0 && Math.abs(x) < c.rx(y) * 0.6 ? c.pal.accent : undefined),
    buildHead(c) {
      const p = c.pal;
      const s = c.b.head;
      // Big ears with a fringe of pale fluff.
      ear(c, cached('koalaear', () => orb(0.118, 0.108, 0.05, { w: 14, h: 10, shape: (x, y) => 1 + 0.07 * Math.sin(Math.atan2(y, x) * 9) })), [0.262, 0.14, -0.03], [0, 0.25, -0.25], p.body, (_x, _y, _z, lx, ly, lz) => (lz > 0 && Math.hypot(lx, ly) < 0.075 ? p.accent : undefined));
      c.head({ geo: cached('koalanose', () => orb(0.041, 0.06, 0.034, { w: 10, h: 9 })), color: '#3b3338', pos: [0, -0.03 * s, 0.262 * s], scl: s, shade: 1.08 });
    },
    buildTail(c) {
      const [x, y, z] = c.f.tail;
      c.add({ geo: ball(0.03), color: c.pal.body, pos: [x, y, z], skin: 'pelvis' });
    }
  },
  deer: {
    head: [0.262, 0.248, 0.258],
    build: { scale: 1.06, legLen: 0.2, belly: 0.15, girth: 0.9, torsoH: 0.27, neck: 0.05, armLen: 0.22, armR: 0.038, legR: 0.046 },
    earAt: [0.2, 0.13, -0.02],
    topExtra: 0.24,
    tailLen: 0.08,
    eye: 'oval',
    eyeX: 0.108,
    eyeY: 0.02,
    eyeSize: 1.04,
    mouth: 'smile',
    mouthY: -0.128,
    foot: 'hoof',
    muzzleColor: (p) => p.accent,
    hat: { y: 0.62, r: 0.74 },
    face: (c) => ({ mask: { kind: 'spots', color: c.pal.accent }, lashes: true }),
    bodyPaint: (c) => (x, y, z) => (z > 0 && Math.abs(x) < c.rx(y) * 0.55 ? c.pal.accent : z < -0.02 && Math.sin(x * 70 + y * 31) * Math.sin(y * 64 - x * 17) > 0.72 ? c.pal.accent : undefined),
    buildHead(c, fg) {
      const p = c.pal;
      const s = c.b.head;
      ear(c, cached('deerear', () => leaf({ h: 0.17, width: (t) => 0.018 + 0.05 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.04)), thick: (t) => 0.018 * (1 - 0.5 * t), cup: 1, rows: 7, seg: 10 })), [0.2, 0.135, -0.02], [0, 0.35, -1.05], p.body, (_x, _y, _z, lx, ly, lz) => (lz > 0.002 && ly > 0.03 && ly < 0.14 && Math.abs(lx) < 0.036 * Math.sin(Math.PI * (ly / 0.17)) ? p.accent : undefined));
      muzzle(c, fg, [0.086, 0.07, 0.105], [0, -0.092, 0.196], p.accent);
      nose(c, [0.03, 0.022, 0.02], [0, -0.07, 0.296], p.nose);
      if (c.design.marks !== 'doe') {
        const antler = '#b58958';
        const main = cached('antler', () => tube([[0, 0, 0], [0.02, 0.08, -0.01], [0.07, 0.16, -0.02], [0.09, 0.25, 0]], (t) => 0.017 - 0.009 * t, { seg: 6, steps: 8 }));
        const tine = cached('tine', () => tube([[0, 0, 0], [0.02, 0.04, 0.02], [0.02, 0.09, 0.03]], (t) => 0.012 - 0.007 * t, { seg: 5, steps: 4 }));
        c.head({ geo: main, color: antler, pos: [0.085 * s, (c.headR[1] / s - 0.035) * s, -0.02], scl: s, sym: true });
        c.head({ geo: tine, color: antler, pos: [0.115 * s, (c.headR[1] / s + 0.055) * s, -0.03], rot: [0, -0.4, 0.3], scl: s, sym: true });
        c.head({ geo: tine, color: antler, pos: [0.15 * s, (c.headR[1] / s + 0.115) * s, -0.04], rot: [0, 0.6, -0.9], scl: s, sym: true });
      }
    },
    buildTail(c) {
      const [x, y, z] = c.f.tail;
      c.add({ geo: cached('deertail', () => leaf({ h: 0.085, width: (t) => 0.035 * (1 - t * 0.7), thick: (t) => 0.02 * (1 - t), rows: 3, seg: 7 })), color: c.pal.accent, pos: [x, y + 0.01, z + 0.03], rot: [-0.9, 0, 0], skin: c.skin.tail });
    }
  }
};
