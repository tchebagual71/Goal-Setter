/**
 * The avatar's own body: head (with face shapes), ears, nose, neck, arms, hands, legs, feet, and the curved patch
 * the drawn face sits on. OWNER: avatar. Everything here is modelled on the neutral body (see bodySpace.ts).
 */
import * as THREE from 'three';
import type { AvatarLook } from '../core/types';
import { ANKLE, armR, HEAD_R, legR } from './bodySpace';
import { blob, gauss, lerp, loft, newMesh, smooth, stitch, sweep, toGeometry, type Ring, type V3 } from './sculpt';

type FaceShape = AvatarLook['faceShape'];

interface HeadForm {
  /** How much the jaw narrows towards the chin. */
  taper: number;
  /** Vertical length of the lower half. */
  chin: number;
  /** Cheek fullness. */
  cheek: number;
  /** Squareness of the jaw. */
  square: number;
  /** Overall width. */
  wide: number;
}

export const HEAD_FORMS: Record<FaceShape, HeadForm> = {
  round: { taper: 0.1, chin: 0.88, cheek: 0.014, square: 0, wide: 1 },
  oval: { taper: 0.2, chin: 0.99, cheek: 0.003, square: 0, wide: 0.965 },
  heart: { taper: 0.34, chin: 0.97, cheek: 0.014, square: 0, wide: 1.01 },
  square: { taper: 0.02, chin: 0.92, cheek: 0.004, square: 0.34, wide: 0.985 },
  wide: { taper: 0.08, chin: 0.84, cheek: 0.024, square: 0.08, wide: 1.035 }
};

/** Point on the head surface (head-centre frame) in direction (x, y, z), pushed `out` metres along the direction. */
export function headPoint(shape: FaceShape, dir: V3, out = 0): V3 {
  const f = HEAD_FORMS[shape] ?? HEAD_FORMS.round;
  const l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const dx = dir[0] / l;
  const dy = dir[1] / l;
  const dz = dir[2] / l;
  const low = smooth(0.05, -0.95, dy);
  // The crown stays a plain sphere of HEAD_R so hats and hair fit every face shape.
  let x = dx * HEAD_R * lerp(1, f.wide, smooth(0.5, 0, dy));
  let y = dy * HEAD_R;
  let z = dz * HEAD_R;
  x *= 1 - f.taper * low;
  if (f.square > 0) x *= 1 + f.square * low * (1 - low * 0.35) * smooth(0.05, 0.5, Math.abs(dx));
  if (dy < 0) y *= f.chin;
  const front = smooth(-0.1, 0.6, dz);
  x += Math.sign(dx) * f.cheek * gauss(dy + 0.42, 0.34) * smooth(0.15, 0.6, Math.abs(dx)) * front;
  // A slightly flatter face with a soft muzzle, and a skull that is fuller at the back.
  z *= dz > 0 ? 0.965 : 1.02;
  z += 0.007 * gauss(dy + 0.38, 0.3) * gauss(dx, 0.45) * front;
  return [x + dx * out, y + dy * out, z + dz * out];
}

function headMesh(shape: FaceShape): THREE.BufferGeometry {
  const W = 26;
  const H = 18;
  const m = newMesh();
  for (let i = 0; i <= H; i++) {
    const th = (i / H) * Math.PI;
    for (let j = 0; j <= W; j++) {
      const az = (j / W) * Math.PI * 2;
      const d: V3 = [Math.sin(th) * Math.sin(az), Math.cos(th), Math.sin(th) * Math.cos(az)];
      const p = headPoint(shape, d);
      m.pos.push(p[0], p[1], p[2]);
      m.uv.push(j / W, 1 - i / H);
      m.shade.push(1 - 0.1 * smooth(-0.62, -1, d[1]));
    }
  }
  stitch(m, 0, H + 1, W + 1);
  return toGeometry(m);
}

const memo = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = memo.get(key);
  if (!g) {
    g = make();
    memo.set(key, g);
  }
  return g;
}

export const headGeo = (shape: FaceShape) => cached(`head:${shape}`, () => headMesh(shape));

/** Half size of the square the drawn face covers, metres (head-centre frame, looking along -Z). */
export const FACE_HALF = 0.2;
/** Row where the patch splits between the eye frames (above) and the mouth frames (below). */
export const FACE_SPLIT = -0.082;

/** Head surface point whose x,y match the target (front half). */
export function facePoint(shape: FaceShape, x: number, y: number, out = 0): V3 {
  let dx = x / HEAD_R;
  let dy = y / HEAD_R;
  let p: V3 = [0, 0, 0];
  for (let i = 0; i < 10; i++) {
    const l = Math.hypot(dx, dy);
    if (l > 0.97) {
      dx *= 0.97 / l;
      dy *= 0.97 / l;
    }
    const dz = Math.sqrt(Math.max(0.05, 1 - dx * dx - dy * dy));
    p = headPoint(shape, [dx, dy, dz]);
    dx += (x - p[0]) / HEAD_R;
    dy += (y - p[1]) / HEAD_R;
  }
  const l = Math.hypot(p[0], p[1], p[2]) || 1;
  const k = 1 + out / l;
  return [p[0] * k, p[1] * k, p[2] * k];
}

/** The patch carrying the face texture. `facePart` is 0 for the eye half and 1 for the mouth half. */
export const facePatchGeo = (shape: FaceShape) =>
  cached(`face:${shape}`, () => {
    const W = 16;
    const m = newMesh();
    const part: number[] = [];
    const half = (y0: number, y1: number, rows: number, id: number) => {
      const base = m.pos.length / 3;
      for (let i = 0; i <= rows; i++) {
        const y = lerp(y1, y0, i / rows);
        for (let j = 0; j <= W; j++) {
          const x = lerp(-0.185, 0.185, j / W);
          const p = facePoint(shape, x, y, 0.0022);
          m.pos.push(p[0], p[1], p[2]);
          m.uv.push((x + FACE_HALF) / (2 * FACE_HALF), (y + FACE_HALF) / (2 * FACE_HALF));
          m.shade.push(1);
          part.push(id);
        }
      }
      stitch(m, base, rows + 1, W + 1);
    };
    half(FACE_SPLIT, 0.125, 9, 0);
    half(-0.17, FACE_SPLIT, 5, 1);
    const g = toGeometry(m);
    g.setAttribute('facePart', new THREE.Float32BufferAttribute(part, 1));
    return g;
  });

/** Ear on the model's left (+X), head-centre frame; mirrored for the right. */
export const earGeo = () => cached('ear', () => blob(0.026, 0.044, 0.036, 9, 7, { tone: (x, _y, z) => 1 - 0.14 * smooth(0.2, 0.9, x) * gauss(z - 0.15, 0.5) }));

export const noseGeo = (kind: AvatarLook['nose']): { geo: THREE.BufferGeometry; y: number; out: number } | null => {
  switch (kind) {
    case 'none':
      return null;
    case 'small':
      return { geo: cached('nose:small', () => blob(0.01, 0.0075, 0.009, 8, 6)), y: -0.066, out: -0.001 };
    case 'round':
      return { geo: cached('nose:round', () => blob(0.021, 0.017, 0.018, 10, 7)), y: -0.064, out: 0 };
    case 'long':
      return { geo: cached('nose:long', () => blob(0.013, 0.027, 0.017, 9, 7)), y: -0.056, out: 0 };
    case 'button':
    default:
      return { geo: cached('nose:button', () => blob(0.0145, 0.0115, 0.013, 9, 6)), y: -0.065, out: 0 };
  }
};

/** Neck and collarbones (body coordinates). Always present; most tops cover the lower part. */
export const neckGeo = () =>
  cached('neck', () => {
    const rings: Ring[] = [
      { y: 0.55, rx: 0.104, rz: 0.082, cz: -0.003 },
      { y: 0.58, rx: 0.092, rz: 0.072, cz: -0.004 },
      { y: 0.603, rx: 0.062, rz: 0.055, cz: -0.004 },
      { y: 0.622, rx: 0.043, rz: 0.042, cz: -0.002, shade: 0.93 },
      { y: 0.7, rx: 0.042, rz: 0.042, shade: 0.84 }
    ];
    return loft(rings, { seg: 14, capBottom: false, capTop: false });
  });

/** Whole arm of the model's left side, shoulder at the origin, hanging along -Y, with a mitten hand and thumb. */
export const armGeo = () =>
  cached('arm', () => {
    const rings: Ring[] = [];
    for (const d of [0.0, 0.04, 0.085, ELBOW_LO, ELBOW_HI, 0.16, 0.192]) rings.push({ y: -d, rx: armR(d), rz: armR(d) });
    rings.unshift({ y: 0.026, rx: 0.02, rz: 0.024 }, { y: 0.018, rx: 0.034, rz: 0.036 });
    return loft(rings, { seg: 10, capBottom: true, capTop: false });
  });
const ELBOW_LO = 0.102;
const ELBOW_HI = 0.124;

/** Palm + finger mass, slightly cupped, centre at the origin (fingers point down). */
export const handGeo = () =>
  cached('hand', () => {
    const rings: Ring[] = [
      { y: 0.032, rx: 0.021, rz: 0.025 },
      { y: 0.018, rx: 0.027, rz: 0.035, cz: 0.001 },
      { y: -0.004, rx: 0.029, rz: 0.039, cz: 0.002 },
      { y: -0.024, rx: 0.026, rz: 0.035, cz: 0.003, cx: -0.003 },
      { y: -0.039, rx: 0.019, rz: 0.024, cz: 0.003, cx: -0.006, shade: 0.97 },
      { y: -0.046, rx: 0.009, rz: 0.012, cz: 0.003, cx: -0.008, shade: 0.95 }
    ];
    return loft(rings, { seg: 10 });
  });
export const thumbGeo = () =>
  cached('thumb', () =>
    sweep(
      [
        [-0.004, 0.012, 0.026],
        [-0.008, -0.002, 0.044],
        [-0.01, -0.02, 0.048]
      ],
      { seg: 7, steps: 4, width: (t) => 0.0135 * Math.sqrt(1 - Math.pow(Math.max(0, t - 0.55) / 0.46, 2)), thick: (t) => 0.0125 * Math.sqrt(1 - Math.pow(Math.max(0, t - 0.55) / 0.46, 2)), facing: () => [1, 0, 0] }
    )
  );

/** Whole leg, hip joint at the origin. */
export const legGeo = () =>
  cached('leg', () => {
    const rings: Ring[] = [];
    for (const d of [-0.01, 0.05, 0.11, 0.15, 0.18, 0.23, ANKLE + 0.01]) rings.push({ y: -d, rx: legR(Math.max(0, d)), rz: legR(Math.max(0, d)) * 1.03, cz: d > 0.15 && d < 0.26 ? -0.003 : 0 });
    return loft(rings, { seg: 10, capBottom: true, capTop: true });
  });

export interface LastOpts {
  /** Half length, half width, height of the instep. */
  len: number;
  width: number;
  height: number;
  /** Toe height as a fraction of the instep. */
  toe?: number;
  /** Extra outline (soles). */
  grow?: number;
  tone?: (t: number, y: number) => number;
}

/** A foot / shoe form: heel at -Z, toe at +Z, flat underneath at y = 0. */
export function lastGeo(o: LastOpts): THREE.BufferGeometry {
  const L = 9;
  const S = 10;
  const m = newMesh();
  const grow = o.grow ?? 0;
  for (let i = 0; i <= L; i++) {
    const t = i / L;
    const u = -Math.cos(t * Math.PI);
    const end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6)));
    // Wider at the ball of the foot than at the heel; the toe turns up a touch.
    const w = (o.width * lerp(0.8, 1.06, smooth(-0.7, 0.45, u)) + grow) * end;
    const h = o.height * lerp(1, o.toe ?? 0.72, smooth(-0.1, 0.8, u)) * Math.pow(end, 0.75);
    const z = u * (o.len + grow);
    const lift = 0.006 * smooth(0.45, 1, u);
    for (let j = 0; j <= S; j++) {
      const a = (j / S) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const x = Math.sign(c) * Math.pow(Math.abs(c), 0.8) * w;
      const y = s > 0 ? s * h : 0;
      m.pos.push(x, y + lift, z);
      m.uv.push(j / S / 2, t / 2);
      m.shade.push(o.tone ? o.tone(t, y / o.height) : 1);
    }
  }
  stitch(m, 0, L + 1, S + 1, true);
  return toGeometry(m);
}

/** Flat sole matching a last: the outline extruded to `h`, with a soft edge. */
export function soleGeo(len: number, width: number, h: number, heel = 0): THREE.BufferGeometry {
  const S = 18;
  const m = newMesh();
  const row = (y: number, k: number, shade: number, lift: boolean) => {
    for (let j = 0; j <= S; j++) {
      const a = (j / S) * Math.PI * 2;
      const u = Math.cos(a);
      const w = width * lerp(0.8, 1.06, smooth(-0.7, 0.45, u));
      const x = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.8) * w * k;
      const up = lift ? heel * smooth(0.1, -0.35, u) : 0;
      m.pos.push(x, y + up + 0.006 * smooth(0.45, 1, u), u * len * k);
      m.uv.push(j / S, y);
      m.shade.push(shade);
    }
  };
  row(0, 0, 0.8, false);
  row(0, 0.95, 0.8, false);
  row(h * 0.45, 1, 0.94, false);
  row(h, 0.98, 1, true);
  row(h, 0, 1, true);
  stitch(m, 0, 5, S + 1, true);
  return toGeometry(m);
}

/** Bare foot with a hint of toes, sole at y = 0. */
export const footGeo = () => cached('foot', () => lastGeo({ len: 0.068, width: 0.042, height: 0.052, toe: 0.55, tone: (t) => 1 - 0.06 * smooth(0.86, 0.95, t) }));
