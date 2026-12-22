/**
 * Hair styles, coverings and facial hair. OWNER: avatar.
 * A style is a head-hugging shell (volume, hairline, strand grooves, optional length) plus swept locks for fringes,
 * tails and braids. All in the head-centre frame. `mode` tells the style what is worn on top, so hair is flattened
 * under caps and beanies instead of poking through.
 */
import type * as THREE from 'three';
import type { AvatarLook } from '../core/types';
import type { HairStyle } from './looks';
import { facePoint, HEAD_FORMS } from './body';
import { HEAD_R } from './bodySpace';
import type { Part } from './parts';
import { blob, clamp, gauss, lerp, loft, newMesh, smooth, stitch, sweep, toGeometry, type V3 } from './sculpt';

/** What the hat does to hair: nothing worn, an open hat (bows, crowns), a cap pressed on the crown, or a full hood. */
export type HairMode = 'free' | 'show' | 'flatten' | 'hide';

const RAD = Math.PI / 180;

/** Point on a sphere slightly larger than the head. az 0 = front, 90 = model's left; th = degrees down from the crown. */
export function onHead(az: number, th: number, out = 0): V3 {
  const a = az * RAD;
  const t = th * RAD;
  const r = HEAD_R + out;
  return [Math.sin(t) * Math.sin(a) * r, Math.cos(t) * r, Math.sin(t) * Math.cos(a) * r];
}

/** Interpolate symmetric control points over |azimuth| in degrees. */
const byAz = (pts: [number, number][]) => (az: number): number => {
  const d = Math.abs(((((az / RAD + 180) % 360) + 360) % 360) - 180);
  if (d <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (d <= pts[i][0]) {
      const t = (d - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]);
      return lerp(pts[i - 1][1], pts[i][1], t * t * (3 - 2 * t));
    }
  }
  return pts[pts.length - 1][1];
};

interface ShellOpts {
  /** Hairline: degrees down from the crown where the hair ends, by |azimuth|. */
  line: [number, number][];
  /** Extra length hanging straight down past the head, metres, by |azimuth|. */
  drop?: [number, number][];
  /** Hair thickness in metres. */
  vol: number;
  /** Extra thickness at the crown / back, as fractions of vol. */
  top?: number;
  back?: number;
  /** Strand grooves: count around the head and depth 0..1. */
  strands?: number;
  groove?: number;
  /** Sideways swirl of the grooves from crown to tip, radians. */
  swirl?: number;
  /** Sideways offset of hanging hair by fraction of its length (curl in < 0, flare out > 0) and waves. */
  flare?: (t: number, az: number) => number;
  /** Extra lumpy volume (curls), metres. */
  lump?: number;
  lumpScale?: number;
  shine?: number;
  cols?: number;
  rows?: number;
  mode: HairMode;
}

const lumpy = (x: number, y: number, z: number, k: number): number =>
  (Math.sin(x * k + 1.3) * Math.sin(y * k * 1.1 + 0.4) + Math.sin(y * k * 0.9 + z * k) * Math.cos(x * k * 0.8 - 0.7) + Math.sin(z * k * 1.2 + 2.1 + x * k * 0.5)) / 3;

export function hairShell(o: ShellOpts): THREE.BufferGeometry {
  const cols = o.cols ?? 40;
  const rows = o.rows ?? 13;
  const line = byAz(o.line);
  const dropAt = o.drop ? byAz(o.drop) : () => 0;
  const n = o.strands ?? 14;
  const g = o.groove ?? 0.3;
  const m = newMesh();
  const TH0 = 98;
  for (let i = 0; i <= rows + 1; i++) {
    // Rows bunch up near the edge so it reads as a soft rounded lip.
    const v = i > rows ? 1 : 1 - Math.pow(1 - i / rows, 1.35);
    for (let j = 0; j <= cols; j++) {
      const az = (j / cols) * Math.PI * 2;
      const drop = dropAt(az);
      const end = drop > 0.004 ? Math.max(TH0, line(az)) : line(az);
      const S = HEAD_R * end * RAD + Math.max(0, drop);
      const s = v * S;
      let th = Math.min(end, s / HEAD_R / RAD);
      let hang = 0;
      if (drop > 0.004 && s > HEAD_R * TH0 * RAD) {
        th = TH0;
        hang = s - HEAD_R * TH0 * RAD;
      }
      const a = az + (o.swirl ?? 0) * v * 0.4;
      const d: V3 = [Math.sin(th * RAD) * Math.sin(az), Math.cos(th * RAD), Math.sin(th * RAD) * Math.cos(az)];
      const crown = smooth(0.2, 0.95, d[1]);
      const back = smooth(0.2, -0.9, d[2]);
      let t = o.vol * (1 + (o.top ?? 0.35) * crown + (o.back ?? 0.45) * back);
      const fade = smooth(10, 34, th);
      const wave = Math.cos(a * n + Math.sin(a * 3) * 0.8 + v * (o.swirl ?? 0) * 3);
      t *= 1 - g * fade * (0.5 - 0.5 * wave);
      let shade = 1 - 0.13 * g * 3 * fade * smooth(0.1, -1, wave);
      if (o.lump) {
        const l = lumpy(d[0], d[1] - hang * 3, d[2], o.lumpScale ?? 12);
        t += o.lump * l;
        shade *= 1 + 0.2 * l;
      }
      // Broken highlight band around the crown.
      shade *= 1 + (o.shine ?? 0.3) * gauss(th - 40 - 7 * wave, 11);
      shade *= 1 - 0.12 * smooth(0.55, 1, v);
      const y0 = d[1] * HEAD_R;
      if (o.mode === 'flatten') t = lerp(t, Math.min(t, 0.009), smooth(-0.02, 0.05, y0));
      else if (o.mode === 'show') t = lerp(t, Math.min(t, 0.04), smooth(-0.02, 0.06, y0));
      const lip = i > rows ? -0.012 : t * Math.sqrt(Math.max(0, 1 - Math.pow(clamp((v - 0.8) / 0.2), 2.2))) + 0.001;
      const len = Math.max(0.0001, drop);
      const off = hang > 0 && o.flare ? o.flare(hang / len, az) : 0;
      const r = HEAD_R + (hang > 0 ? Math.max(lip, i > rows ? -0.03 : 0.004) : lip) + off;
      m.pos.push(d[0] * r, d[1] * r - hang, d[2] * r);
      m.uv.push(j / cols, v);
      m.shade.push(shade);
    }
  }
  stitch(m, 0, rows + 2, cols + 1);
  return toGeometry(m);
}

interface LockOpts {
  w: number;
  h?: number;
  steps?: number;
  seg?: number;
  /** 0 = pointed root, 1 = full width at the root. */
  root?: number;
  /** 0 = pointed tip, 1 = blunt tip. */
  tip?: number;
  shine?: number;
  facing?: (p: V3, t: number) => V3;
}

/** One tapered lock of hair through the given points. */
export function lock(pts: V3[], o: LockOpts): THREE.BufferGeometry {
  const root = o.root ?? 0.5;
  const tip = o.tip ?? 0.12;
  const shape = (t: number) => {
    const inn = lerp(root, 1, smooth(0, 0.4, t));
    const outt = lerp(1, tip, Math.pow(clamp((t - 0.35) / 0.65), 1.7));
    return Math.min(inn, 1) * outt;
  };
  const h = o.h ?? o.w * 0.42;
  return sweep(pts, {
    seg: o.seg ?? 6,
    steps: o.steps ?? 6,
    width: (t) => o.w * shape(t),
    thick: (t) => h * lerp(1, shape(t), 0.8),
    flatBack: 0.5,
    facing: o.facing,
    tone: (t, a) => (1 + (o.shine ?? 0.22) * gauss(t - 0.38, 0.2)) * (Math.sin(a) < -0.2 ? 0.88 : 1) * (1 - 0.1 * smooth(0.6, 1, t))
  });
}

/** Fringe made of overlapping locks: from the crown to the brow line. */
interface FringeOpts {
  n: number;
  /** Azimuth range covered at the tips, degrees. */
  from: number;
  to: number;
  /** Where the locks start (degrees). */
  rootAz?: (i: number, az: number) => number;
  rootTh?: number;
  tipTh: (i: number, az: number) => number;
  w: number;
  out?: number;
  sweepBy?: number;
}
function fringe(o: FringeOpts): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < o.n; i++) {
    const az = o.n === 1 ? o.from : lerp(o.from, o.to, i / (o.n - 1));
    const raz = o.rootAz ? o.rootAz(i, az) : az * 0.55;
    const th = o.tipTh(i, az);
    const r = o.rootTh ?? 24;
    const e = o.out ?? 0.02;
    const alt = i % 2 ? 0.004 : 0;
    out.push({
      mat: 'hair',
      geo: lock([onHead(raz, r, e * 0.8), onHead(lerp(raz, az, 0.45), lerp(r, th, 0.42), e + 0.012 + alt), onHead(lerp(raz, az, 0.85) + (o.sweepBy ?? 0) * 0.3, lerp(r, th, 0.78), e + 0.007 + alt), onHead(az + (o.sweepBy ?? 0), th, e * 0.35 + alt)], { w: o.w, h: 0.019, root: 0.35 }),
      top: true,
      fringe: true
    });
  }
  return out;
}

const hair = (geo: THREE.BufferGeometry, more: Partial<Part> = {}): Part => ({ geo, mat: 'hair', ...more });
const tie = (geo: THREE.BufferGeometry, more: Partial<Part> = {}): Part => ({ geo, mat: 'tie', ...more });
const ball = (r: number, w = 10, h = 7) => blob(r, r, r, w, h, { tone: (_x, y) => 1 + 0.14 * gauss(y - 0.55, 0.25) - 0.1 * smooth(0, -1, y) });
const band = (r: number, tube: number) =>
  sweep(
    Array.from({ length: 9 }, (_, i): V3 => [Math.sin((i / 8) * Math.PI * 2) * r, 0, Math.cos((i / 8) * Math.PI * 2) * r]),
    { seg: 6, steps: 12, width: () => tube, thick: () => tube }
  );

/** A plait: overlapping, alternately tilted lobes following a path, thinning towards the end. */
function plait(pts: V3[], n: number, w: number, seg = 8, per = 4): THREE.BufferGeometry {
  return sweep(pts, {
    seg,
    steps: n * per,
    width: (t) => w * lerp(1, 0.62, t) * (0.72 + 0.34 * Math.abs(Math.sin(t * n * Math.PI))) * (t > 0.985 ? 0.3 : 1),
    thick: (t) => w * 0.78 * lerp(1, 0.62, t) * (0.72 + 0.34 * Math.abs(Math.sin(t * n * Math.PI))) * (t > 0.985 ? 0.3 : 1),
    tone: (t, a) => 0.82 + 0.26 * Math.abs(Math.sin(t * n * Math.PI + (Math.cos(a) > 0 ? 0.5 : -0.5)))
  });
}

const NAPE: [number, number][] = [[0, 58], [40, 60], [62, 72], [80, 96], [100, 104], [130, 118], [180, 124]];
const CLOSE: [number, number][] = [[0, 52], [40, 55], [60, 66], [78, 92], [96, 98], [130, 116], [180, 122]];
/** Hair pulled back from the face. */
const PULLED: [number, number][] = [[0, 47], [38, 51], [58, 62], [76, 84], [96, 98], [130, 112], [180, 118]];

type Build = (mode: HairMode) => Part[];

const softFringe = (n = 6, tip = 71, spread = 47): Part[] =>
  fringe({ n, from: -spread, to: spread, tipTh: (i, az) => tip + (i % 2) * 3 + Math.abs(az) * 0.12, w: 0.044 });
const sideFringe = (dir = 1): Part[] =>
  fringe({ n: 6, from: -46 * dir, to: 52 * dir, rootAz: (i) => (-34 + i * 7) * dir, rootTh: 27, tipTh: (i) => 60 + i * 3.4, w: 0.046, sweepBy: 9 * dir });

/** Styles that leave the ears uncovered; the others hide them so they never poke through. */
const EARS: readonly HairStyle[] = ['pigtails', 'spiky', 'bun', 'short', 'ponytail', 'buzz', 'sideSweep', 'undercut', 'fauxHawk', 'topknot', 'spaceBuns', 'braid', 'twinBraids', 'cornrows', 'coils', 'puffs', 'bald', 'headwrap', 'turban', 'pixie'];
export const showsEars = (style: HairStyle, mode: HairMode): boolean => (style === 'hijab' ? false : mode === 'hide' || EARS.includes(style));

export const HAIR_STYLES: Record<HairStyle, Build> = {
  bob: (mode) => [
    hair(hairShell({ mode, line: NAPE, drop: [[52, 0], [66, 0.105], [180, 0.12]], vol: 0.028, strands: 16, groove: 0.3, flare: (t) => 0.014 * Math.sin(t * Math.PI * 0.8) - 0.012 * t * t * t })),
    ...softFringe(7, 72, 52)
  ],
  pigtails: (mode) => [
    hair(hairShell({ mode, line: PULLED, vol: 0.024, strands: 14, groove: 0.26 })),
    ...softFringe(5, 69, 40),
    ...[1, -1].flatMap((s): Part[] => [
      tie(band(0.028, 0.012), { pos: [s * 0.258, 0.0, -0.075], rot: [0, 0, s * 1.1] }),
      hair(lock([[s * 0.255, 0.004, -0.075], [s * 0.325, -0.02, -0.08], [s * 0.35, -0.11, -0.07], [s * 0.325, -0.205, -0.05]], { w: 0.062, h: 0.054, seg: 9, steps: 8, root: 0.5, tip: 0.08, facing: () => [0, 0, 1] })),
      hair(lock([[s * 0.262, 0.0, -0.09], [s * 0.315, -0.03, -0.11], [s * 0.31, -0.11, -0.115], [s * 0.27, -0.18, -0.1]], { w: 0.04, h: 0.034, seg: 7, steps: 6, root: 0.5, facing: () => [0, 0, -1] }))
    ])
  ],
  spiky: (mode) => {
    const parts: Part[] = [hair(hairShell({ mode, line: CLOSE, vol: 0.024, strands: 12, groove: 0.35 }))];
    const spikes: [number, number, number, number][] = [
      // az, th, length, width
      [0, 6, 0.095, 0.085], [62, 22, 0.1, 0.084], [-62, 22, 0.1, 0.084], [128, 28, 0.1, 0.084], [-128, 28, 0.1, 0.084], [180, 30, 0.105, 0.086],
      [180, 66, 0.095, 0.084], [142, 70, 0.09, 0.08], [-142, 70, 0.09, 0.08], [102, 54, 0.095, 0.08], [-102, 54, 0.095, 0.08], [66, 48, 0.085, 0.072], [-66, 48, 0.085, 0.072], [24, 34, 0.085, 0.074], [-24, 34, 0.085, 0.074], [160, 96, 0.07, 0.07], [-160, 96, 0.07, 0.07], [112, 84, 0.065, 0.062], [-112, 84, 0.065, 0.062]
    ];
    for (const [az, th, len, w] of spikes) {
      const lean = 20;
      parts.push(hair(lock([onHead(az, th, 0.0), onHead(az, th + lean * 0.35, len * 0.55), onHead(az, th + lean, len)], { w, h: w * 0.7, seg: 7, steps: 5, root: 1, tip: 0.03 }), { top: th < 75 }));
    }
    return [...parts, ...fringe({ n: 5, from: -44, to: 44, tipTh: (i) => 62 + (i % 2) * 6, w: 0.04, out: 0.024 })];
  },
  long: (mode) => [
    hair(hairShell({ mode, line: NAPE, drop: [[54, 0], [70, 0.2], [110, 0.27], [180, 0.3]], vol: 0.025, strands: 18, groove: 0.32, rows: 16, flare: (t) => -0.012 * t + 0.016 * Math.sin(t * 3.1) })),
    ...sideFringe(1)
  ],
  bun: (mode) => [
    hair(hairShell({ mode, line: PULLED, vol: 0.02, strands: 16, groove: 0.3 })),
    ...fringe({ n: 4, from: -34, to: 38, rootAz: (i) => -22 + i * 12, tipTh: (i) => 60 + i * 2, w: 0.042, sweepBy: 5 }),
    hair(ball(0.092, 14, 9), { pos: [0, 0.262, -0.105], scl: [1.08, 0.92, 1], top: true }),
    hair(lock([[0.075, 0.25, -0.05], [0.03, 0.335, -0.075], [-0.06, 0.32, -0.12], [-0.085, 0.25, -0.15]], { w: 0.035, h: 0.018, root: 0.3 }), { top: true }),
    tie(band(0.066, 0.015), { pos: [0, 0.205, -0.088], rot: [-0.42, 0, 0], top: true })
  ],
  curly: (mode) => {
    const out: Part[] = [hair(hairShell({ mode, line: NAPE, drop: [[56, 0], [74, 0.06], [180, 0.09]], vol: 0.03, lump: 0.016, lumpScale: 15, strands: 9, groove: 0.2 }))];
    const curl = ball(0.054, 8, 6);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < 30; i++) {
      const y = 0.95 - (i / 29) * 1.42;
      const th = Math.acos(clamp(y, -1, 1)) / RAD;
      const az = ((i * golden) / RAD) % 360;
      const front = Math.abs(((az + 180) % 360) - 180);
      if (front < 62 && th > 58) continue;
      out.push(hair(curl, { pos: onHead(az, th, 0.026), scl: [1, 0.92, 1], rot: [i, i * 2, 0], top: y > 0.02, shade: 0.92 + (i % 3) * 0.08 }));
    }
    for (const [az, th] of [[-36, 58], [-14, 61], [9, 59], [31, 61], [50, 66], [-54, 67]]) out.push(hair(curl, { pos: onHead(az, th, 0.012), scl: [0.82, 0.8, 0.7], rot: [0, az * RAD, 0], top: true, fringe: true }));
    return out;
  },
  short: (mode) => [hair(hairShell({ mode, line: CLOSE, vol: 0.024, strands: 13, groove: 0.32, top: 0.55 })), ...sideFringe(1).map((p, i) => ({ ...p, scl: [1, 1, 1] as V3, shade: i % 2 ? 0.97 : 1.02 }))],
  ponytail: (mode) => [
    hair(hairShell({ mode, line: PULLED, vol: 0.021, strands: 16, groove: 0.3 })),
    ...sideFringe(-1).slice(0, 5),
    tie(band(0.036, 0.014), { anchor: 'tail', pos: [0, 0.012, -0.012], rot: [-0.95, 0, 0] }),
    hair(lock([[0, 0.0, 0.0], [0, 0.035, -0.075], [0, -0.07, -0.135], [0, -0.215, -0.115], [0, -0.33, -0.06]], { w: 0.078, h: 0.056, seg: 10, steps: 10, root: 0.38, tip: 0.05, facing: () => [0, 0.2, -1] }), { anchor: 'tail' }),
    hair(lock([[0.012, 0.0, 0.0], [0.045, 0.02, -0.065], [0.068, -0.08, -0.105], [0.05, -0.23, -0.08]], { w: 0.04, h: 0.032, seg: 7, steps: 7, root: 0.4, facing: () => [0.6, 0, -1] }), { anchor: 'tail' }),
    hair(lock([[-0.012, 0.0, 0.0], [-0.045, 0.02, -0.065], [-0.066, -0.09, -0.1], [-0.042, -0.26, -0.075]], { w: 0.04, h: 0.032, seg: 7, steps: 7, root: 0.4, facing: () => [-0.6, 0, -1] }), { anchor: 'tail' })
  ],
  buzz: (mode) => [hair(hairShell({ mode, line: CLOSE, vol: 0.007, top: 0.2, back: 0.2, groove: 0, shine: 0.1, cols: 28, rows: 9 }), { mat: 'hairDark' })],
  wavy: (mode) => [
    hair(hairShell({ mode, line: NAPE, drop: [[52, 0], [68, 0.14], [110, 0.19], [180, 0.21]], vol: 0.032, strands: 11, groove: 0.38, rows: 16, swirl: 0.5, flare: (t, az) => 0.02 * Math.sin(t * 8.4 + Math.cos(az * 11) * 0.7) + 0.012 * t })),
    ...fringe({ n: 6, from: -50, to: 56, rootAz: (i) => 14 + i * 3 - (i < 3 ? 14 : 0), tipTh: (i) => [76, 68, 60, 60, 68, 77][i], w: 0.05, out: 0.024 })
  ],
  pixie: (mode) => [
    hair(hairShell({ mode, line: [[0, 52], [44, 56], [62, 74], [76, 102], [96, 104], [130, 120], [180, 128]], vol: 0.022, strands: 15, groove: 0.36, top: 0.5 })),
    ...fringe({ n: 7, from: 50, to: -56, rootAz: (i) => 40 - i * 7, tipTh: (i) => 60 + i * 3.2, w: 0.04, sweepBy: -7 }),
    ...[1, -1].map((s) => hair(lock([onHead(s * 70, 62, 0.02), onHead(s * 74, 84, 0.024), onHead(s * 71, 104, 0.01)], { w: 0.032, h: 0.016 })))
  ],
  sideSweep: (mode) => [
    hair(hairShell({ mode, line: CLOSE, vol: 0.02, strands: 13, groove: 0.3, top: 0.7 })),
    ...fringe({ n: 7, from: -58, to: 44, rootAz: (i) => -52 + i * 5, rootTh: 34, tipTh: (i) => 50 + i * 2.2, w: 0.052, out: 0.042, sweepBy: 20 })
  ],
  curtain: (mode) => [
    hair(hairShell({ mode, line: NAPE, drop: [[56, 0], [72, 0.045], [180, 0.05]], vol: 0.026, strands: 14, groove: 0.32, flare: (t) => -0.016 * t })),
    ...[1, -1].flatMap((s) => fringe({ n: 4, from: s * 26, to: s * 68, rootAz: (i) => s * (4 + i * 2), rootTh: 20, tipTh: (i) => 58 + i * 10, w: 0.046, out: 0.024, sweepBy: s * 5 }))
  ],
  undercut: (mode) => [
    hair(hairShell({ mode, line: CLOSE, vol: 0.006, groove: 0, shine: 0.05, cols: 28, rows: 9 }), { mat: 'hairDark' }),
    hair(hairShell({ mode, line: [[0, 46], [50, 50], [90, 52], [130, 60], [180, 74]], vol: 0.038, strands: 11, groove: 0.35, top: 0.5, rows: 9, cols: 34 }), { top: true }),
    ...fringe({ n: 6, from: -44, to: 50, rootAz: (i) => -40 + i * 6, rootTh: 26, tipTh: (i) => 49 + i * 2, w: 0.05, out: 0.046, sweepBy: 12 })
  ],
  fauxHawk: (mode) => {
    const parts: Part[] = [hair(hairShell({ mode, line: CLOSE, vol: 0.007, groove: 0, shine: 0.05, cols: 28, rows: 9 }), { mat: 'hairDark' })];
    const path: [number, number, number][] = [[0, 46, 0.055], [0, 32, 0.085], [0, 16, 0.115], [180, 4, 0.14], [180, 22, 0.135], [180, 42, 0.12], [180, 62, 0.1], [180, 82, 0.075], [180, 100, 0.05]];
    path.forEach(([az, th, len], i) => {
      const lean = az === 0 ? -20 : 16;
      for (const s of i < 8 ? [1, -1] : [0]) parts.push(hair(lock([onHead(az + (th > 10 ? s * (az ? -9 : 9) : 0), th, 0), onHead(az + s * 5, th + lean * 0.4, len * 0.6), onHead(az, Math.abs(th + lean), len)], { w: 0.058, h: 0.036, seg: 6, steps: 5, root: 1, tip: 0.06 }), { top: th < 78 }));
    });
    return parts;
  },
  topknot: (mode) => [
    hair(hairShell({ mode, line: PULLED, vol: 0.013, strands: 20, groove: 0.4, top: 0.4 })),
    hair(ball(0.066, 12, 8), { pos: [0, 0.302, -0.035], scl: [1.05, 0.95, 1.05], top: true }),
    hair(lock([[0.055, 0.285, 0.0], [0, 0.365, -0.015], [-0.055, 0.31, -0.07]], { w: 0.028, h: 0.016 }), { top: true }),
    tie(band(0.04, 0.013), { pos: [0, 0.256, -0.028], rot: [-0.1, 0, 0], top: true })
  ],
  spaceBuns: (mode) => [
    hair(hairShell({ mode, line: PULLED, vol: 0.02, strands: 16, groove: 0.28 })),
    ...softFringe(6, 69, 44),
    ...[1, -1].flatMap((s): Part[] => [
      hair(ball(0.08, 12, 8), { pos: [s * 0.172, 0.222, -0.035], top: true }),
      hair(lock([[s * 0.11, 0.24, 0.02], [s * 0.19, 0.3, 0.0], [s * 0.245, 0.22, -0.06]], { w: 0.03, h: 0.016 }), { top: true }),
      tie(band(0.052, 0.012), { pos: [s * 0.137, 0.178, -0.03], rot: [0, 0, -s * 0.66], top: true })
    ]),
    ...[1, -1].map((s) => hair(lock([onHead(s * 58, 60, 0.018), onHead(s * 66, 84, 0.026), onHead(s * 62, 112, 0.012)], { w: 0.024, h: 0.014 })))
  ],
  halfUp: (mode) => [
    hair(hairShell({ mode, line: NAPE, drop: [[60, 0], [76, 0.15], [180, 0.2]], vol: 0.024, strands: 17, groove: 0.32, rows: 15, flare: (t) => 0.01 * Math.sin(t * 5) + 0.012 * t })),
    ...[1, -1].map((s) => hair(lock([onHead(s * 20, 38, 0.02), onHead(s * 74, 50, 0.03), onHead(s * 150, 52, 0.04)], { w: 0.04, h: 0.02, tip: 0.6 }), { top: true })),
    hair(ball(0.058, 10, 7), { pos: [0, 0.2, -0.215], top: true }),
    tie(band(0.038, 0.012), { pos: [0, 0.175, -0.2], rot: [-0.9, 0, 0], top: true }),
    ...fringe({ n: 5, from: -44, to: 48, rootAz: (i) => -6 + i * 4, tipTh: (i) => [72, 64, 59, 64, 73][i], w: 0.044 })
  ],
  braid: (mode) => [
    hair(hairShell({ mode, line: PULLED, vol: 0.022, strands: 16, groove: 0.3 })),
    ...sideFringe(1),
    hair(plait([[0, -0.08, -0.255], [0, -0.17, -0.27], [0.01, -0.3, -0.25], [0.02, -0.43, -0.215]], 6, 0.054)),
    tie(band(0.024, 0.011), { pos: [0.02, -0.432, -0.214], rot: [0.2, 0, 0] }),
    hair(lock([[0.02, -0.435, -0.214], [0.024, -0.47, -0.21], [0.026, -0.51, -0.212]], { w: 0.027, h: 0.022, steps: 4 }))
  ],
  twinBraids: (mode) => [
    hair(hairShell({ mode, line: PULLED, vol: 0.022, strands: 16, groove: 0.3 })),
    ...softFringe(6, 70, 44),
    ...[1, -1].flatMap((s): Part[] => [
      hair(plait([[s * 0.222, -0.09, -0.06], [s * 0.232, -0.16, -0.02], [s * 0.2, -0.26, 0.035], [s * 0.165, -0.355, 0.075]], 5, 0.045)),
      tie(band(0.021, 0.0105), { pos: [s * 0.164, -0.358, 0.076], rot: [-0.3, 0, s * 0.3] }),
      hair(lock([[s * 0.164, -0.36, 0.076], [s * 0.158, -0.39, 0.085], [s * 0.152, -0.425, 0.092]], { w: 0.025, h: 0.02, steps: 4 }))
    ])
  ],
  boxBraids: (mode) => {
    const out: Part[] = [hair(hairShell({ mode, line: PULLED, vol: 0.013, strands: 22, groove: 0.7, shine: 0.1, cols: 44 }))];
    for (let i = 0; i < 17; i++) {
      const az = 66 + (i / 16) * 228;
      const a = az * RAD;
      const back = smooth(0, -1, Math.cos(a));
      const r = 0.262;
      const L = 0.2 + 0.09 * back + (i % 2) * 0.018;
      const at = (th: number, out: number): V3 => onHead(az, th, out);
      out.push(hair(plait([at(62, 0.012), at(88, 0.018), [Math.sin(a) * r, -0.12, Math.cos(a) * r], [Math.sin(a) * (r - 0.012), -0.04 - L, Math.cos(a) * (r - 0.012)]], 6, 0.0215, 6, 2), { shade: i % 2 ? 0.94 : 1.05 }));
    }
    return out;
  },
  cornrows: (mode) => {
    const out: Part[] = [hair(hairShell({ mode, line: PULLED, vol: 0.004, groove: 0, shine: 0.03, cols: 28, rows: 9 }), { mat: 'hairDark' })];
    for (let i = 0; i < 9; i++) {
      const k = (i - 4) / 4;
      const az0 = k * 72;
      const az1 = 180 - k * 40;
      const th0 = 47 + Math.abs(k) * 26;
      const pts: V3[] = [];
      for (let q = 0; q <= 6; q++) {
        const t = q / 6;
        // Great-circle-ish run from the hairline, over the head, to the nape.
        const p0 = onHead(az0, th0);
        const p1 = onHead(az1, 112);
        const mid = onHead(k * 88 + (k === 0 ? 180 : 0), Math.abs(k) * 62);
        const u = 1 - t;
        const v: V3 = [0, 1, 2].map((c) => u * u * p0[c] + 2 * u * t * mid[c] * 1.5 + t * t * p1[c]) as V3;
        const l = Math.hypot(...v);
        pts.push([(v[0] / l) * (HEAD_R + 0.008), (v[1] / l) * (HEAD_R + 0.008), (v[2] / l) * (HEAD_R + 0.008)]);
      }
      const e = pts[6];
      pts.push([e[0], e[1] - 0.06, e[2] - 0.004], [e[0] * 0.95, e[1] - 0.15, e[2] + 0.008]);
      out.push(hair(plait(pts, 13, 0.0235, 5, 2)));
    }
    return out;
  },
  locs: (mode) => {
    const out: Part[] = [hair(hairShell({ mode, line: NAPE, vol: 0.022, strands: 13, groove: 0.6, lump: 0.006, lumpScale: 18 }))];
    for (let i = 0; i < 18; i++) {
      const az = 54 + (i / 17) * 252;
      const a = az * RAD;
      const back = smooth(0.2, -1, Math.cos(a));
      const wob = Math.sin(i * 2.4) * 0.014;
      const r = 0.272 + (i % 2) * 0.012;
      const L = 0.1 + 0.13 * back + ((i * 7) % 5) * 0.012;
      out.push(
        hair(
          sweep([...(mode === 'flatten' ? [onHead(az, 104, 0.004)] : [onHead(az, 42, 0.024), onHead(az, 76, 0.034)]), [Math.sin(a) * r, -0.08, Math.cos(a) * r], [Math.sin(a) * r + wob, -0.09 - L, Math.cos(a) * r - 0.01]], {
            seg: 6, steps: 9, width: (t) => 0.0225 * (1 + 0.12 * Math.sin(t * 34 + i)) * (t > 0.95 ? 0.7 : 1), thick: (t) => 0.0225 * (1 + 0.12 * Math.sin(t * 34 + i)) * (t > 0.95 ? 0.7 : 1), tone: (t) => 0.95 + 0.1 * Math.sin(t * 34 + i)
          }),
          { shade: 0.93 + (i % 3) * 0.06 }
        )
      );
    }
    return [...out, ...[-34, -12, 12, 33].map((az, i) => hair(lock([onHead(az * 0.6, 26, 0.02), onHead(az, 46, 0.034), onHead(az * 1.15, 64 + (i % 2) * 4, 0.016)], { w: 0.024, h: 0.02, tip: 0.7 }), { top: true, fringe: true }))];
  },
  afro: (mode) => [hair(hairShell({ mode, line: [[0, 53], [44, 56], [64, 76], [80, 104], [110, 112], [180, 122]], vol: 0.1, top: 0.12, back: 0.12, lump: 0.013, lumpScale: 17, groove: 0, shine: 0.1, cols: 44, rows: 17 }))],
  coils: (mode) => [hair(hairShell({ mode, line: CLOSE, vol: 0.044, top: 0.7, back: 0.1, lump: 0.017, lumpScale: 25, groove: 0, shine: 0.08, cols: 48, rows: 16 }))],
  puffs: (mode) => [
    hair(hairShell({ mode, line: PULLED, vol: 0.013, strands: 20, groove: 0.4, shine: 0.1 })),
    ...[1, -1].flatMap((s): Part[] => [
      hair(puff(0.115), { pos: [s * 0.225, 0.185, -0.05], top: true }),
      tie(band(0.055, 0.013), { pos: [s * 0.155, 0.146, -0.04], rot: [0, 0, -s * 0.86], top: true })
    ]),
    ...[-24, -8, 9, 25].map((az) => hair(ball(0.03, 7, 5), { pos: onHead(az, 50, 0.006), top: true, fringe: true }))
  ],
  bald: () => [],
  headwrap: (mode) => [
    { geo: hairShell({ mode, line: [[0, 58], [50, 62], [74, 84], [100, 96], [140, 108], [180, 114]], vol: 0.026, strands: 7, groove: 0.35, swirl: 2.2, shine: 0.05, rows: 12 }), mat: 'cover' },
    ...([[0, 0], [1, 1]] as const).map(([, i]): Part => ({ geo: lock([onHead(-70 + i * 10, 70 - i * 12, 0.024), onHead(-20, 46 - i * 10, 0.036), onHead(30, 40 - i * 8, 0.036), onHead(78, 66 - i * 12, 0.024)], { w: 0.036, h: 0.018, tip: 0.6, root: 0.6, steps: 9, shine: 0.05 }), mat: 'cover', top: true })),
    { geo: blob(0.052, 0.046, 0.046, 10, 7), mat: 'cover', pos: [0.05, 0.232, 0.13], top: true },
    { geo: lock([[0.05, 0.235, 0.13], [0.1, 0.33, 0.12], [0.165, 0.33, 0.1]], { w: 0.042, h: 0.02, root: 0.4, tip: 0.3, shine: 0.05 }), mat: 'cover', top: true },
    { geo: lock([[0.045, 0.24, 0.13], [0.01, 0.34, 0.12], [-0.06, 0.345, 0.1]], { w: 0.042, h: 0.02, root: 0.4, tip: 0.3, shine: 0.05 }), mat: 'cover', top: true }
  ],
  hijab: (mode) => [
    // Snug underscarf edge, then the drape that frames the face and falls over the shoulders.
    { geo: hijabGeo(mode), mat: 'cover' },
    { geo: hijabNeck(), mat: 'cover', anchor: 'torso', space: 'body' },
    { geo: lock([[-0.13, -0.225, 0.1], [-0.03, -0.262, 0.15], [0.09, -0.262, 0.125], [0.17, -0.235, 0.03]], { w: 0.05, h: 0.026, root: 0.5, tip: 0.35, steps: 9, shine: 0.05 }), mat: 'cover' },
    { geo: lock([[0.1, -0.25, 0.115], [0.115, -0.31, 0.128], [0.105, -0.4, 0.118]], { w: 0.05, h: 0.016, root: 0.7, tip: 0.55, shine: 0.05, facing: () => [0.2, 0, 1] }), mat: 'cover' }
  ],
  turban: (mode) => [
    { geo: hairShell({ mode, line: [[0, 55], [46, 60], [74, 82], [100, 92], [140, 98], [180, 102]], vol: 0.05, top: 0.55, back: 0.2, groove: 0.1, strands: 6, shine: 0.03, rows: 12 }), mat: 'cover' },
    ...Array.from({ length: 5 }, (_, i): Part[] => {
      const th = 60 - i * 9;
      const e = 0.05 + i * 0.006;
      return [1, -1].map((s): Part => ({ geo: lock([onHead(s * 3, th - 9 + i, e), onHead(s * 42, th - 2, e + 0.006), onHead(s * 88, th + 14, e - 0.002), onHead(s * 140, th + 22, e - 0.01)], { w: 0.034, h: 0.017, root: 0.7, tip: 0.4, steps: 9, shine: 0.05 }), mat: 'cover', top: true, shade: (i + (s > 0 ? 0 : 1)) % 2 ? 0.94 : 1.04 }));
    }).flat()
  ]
};

function puff(r: number): THREE.BufferGeometry {
  const m = newMesh();
  const W = 18;
  const H = 12;
  for (let i = 0; i <= H; i++) {
    const th = (i / H) * Math.PI;
    for (let j = 0; j <= W; j++) {
      const a = (j / W) * Math.PI * 2;
      const d: V3 = [Math.sin(th) * Math.sin(a), Math.cos(th), Math.sin(th) * Math.cos(a)];
      const l = lumpy(d[0], d[1], d[2], 8);
      const k = r * (1 + 0.1 * l);
      m.pos.push(d[0] * k, d[1] * k, d[2] * k);
      m.uv.push(j / W, i / H);
      m.shade.push(1 + 0.16 * l + 0.08 * d[1]);
    }
  }
  stitch(m, 0, H + 1, W + 1);
  return toGeometry(m);
}

/** The scarf's neck and shoulder drape, on the body so it moves with the chest. */
function hijabNeck(): THREE.BufferGeometry {
  const rows: [number, number, number][] = [[0.68, 0.092, 0.088], [0.64, 0.086, 0.088], [0.615, 0.1, 0.092], [0.59, 0.134, 0.108], [0.56, 0.158, 0.122], [0.525, 0.166, 0.13], [0.523, 0.15, 0.115]];
  return loft(
    rows.map(([y, rx, rz], i) => ({ y, rx, rz, cz: 0.002, shade: i === 6 ? 0.7 : 1 - 0.02 * i })).reverse(),
    { seg: 28, capTop: false, capBottom: false, bump: (az) => 0.004 * Math.cos(az * 9), tone: (az) => 1 + 0.05 * Math.cos(az * 9) }
  );
}

/** Scarf around the head with an oval opening for the face, falling to the shoulders. */
function hijabGeo(mode: HairMode): THREE.BufferGeometry {
  const m = newMesh();
  const cols = 36;
  const rows = 15;
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    for (let j = 0; j <= cols; j++) {
      // Polar grid around the face opening (the +Z axis): v 0 = opening edge, 1 = back of the drape.
      const a = (j / cols) * Math.PI * 2;
      const up = Math.cos(a);
      const side = Math.sin(a);
      const open = 55 + 4 * up - 2 * Math.abs(side) + 17 * smooth(-0.3, -1, up);
      const ph = lerp(open, 179.9, Math.pow(v, 0.85)) * RAD;
      const d: V3 = [Math.sin(ph) * side, Math.sin(ph) * up, Math.cos(ph)];
      const fold = 0.5 + 0.5 * Math.cos(a * 9 + v * 3) * smooth(0.95, 0.6, v);
      let t = 0.024 * Math.sqrt(Math.min(1, v * 7 + 0.05)) + 0.006 * fold * smooth(0.1, 0.4, v);
      if (mode === 'flatten') t = Math.min(t, 0.01 + 0.02 * smooth(0.02, -0.1, d[1] * HEAD_R));
      const low = smooth(-0.35, -0.95, d[1]) * smooth(0, 0.4, v);
      const p: V3 = [d[0] * (HEAD_R + t) * (1 + 0.12 * low), d[1] * (HEAD_R + t) - 0.05 * low, d[2] * (HEAD_R + t) * (1 + 0.05 * low)];
      m.pos.push(p[0], p[1], p[2]);
      m.uv.push(j / cols, v);
      m.shade.push(0.92 + 0.12 * fold - 0.05 * low);
    }
  }
  stitch(m, 0, rows + 1, cols + 1, true);
  return toGeometry(m);
}

/* ---------------- facial hair ---------------- */

/** 3D facial hair, fitted to the face shape. Stubble is drawn on the face texture instead. */
export function facialHairParts(kind: AvatarLook['facialHair'], face: AvatarLook['faceShape']): Part[] {
  const at = (x: number, y: number, out: number) => facePoint(face, x, y, out);
  const mat = 'brow' as const;
  const stache = (reach: number, drop: number, w: number, curl = 0): Part[] =>
    [1, -1].map((s) => ({ mat, geo: lock([at(s * 0.001, -0.083, 0.005), at(s * reach * 0.5, -0.085, 0.0085), at(s * reach, -0.092 - drop, 0.005 + curl * 0.4), ...(curl ? [((p: V3): V3 => [p[0], p[1] + 0.018, p[2]])(at(s * (reach + 0.012), -0.092 - drop, 0.012))] : [])], { w: w, h: 0.0085, root: 0.8, tip: 0.1, steps: 7 }) }));
  switch (kind) {
    case 'moustache':
      return stache(0.044, 0.006, 0.0125);
    case 'handlebar':
      return stache(0.05, 0.0, 0.0115, 0.02);
    case 'goatee':
      return [...stache(0.034, 0.004, 0.009), { mat, geo: beardGeo(face, 0.016, true) }];
    case 'shortBeard':
      return [...stache(0.04, 0.012, 0.0095), { mat, geo: beardGeo(face, 0.012, false) }];
    case 'fullBeard':
      return [...stache(0.045, 0.012, 0.0135), { mat, geo: beardGeo(face, 0.034, false) }];
    default:
      return [];
  }
}

/** Beard sheet over the jaw: `vol` is its thickness at the chin. */
function beardGeo(face: AvatarLook['faceShape'], vol: number, chinOnly: boolean): THREE.BufferGeometry {
  const f = HEAD_FORMS[face] ?? HEAD_FORMS.round;
  const m = newMesh();
  const cols = chinOnly ? 12 : 26;
  const rows = 8;
  const reach = chinOnly ? 24 : 84;
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    for (let j = 0; j <= cols; j++) {
      const u = (j / cols) * 2 - 1;
      const az = u * reach * RAD;
      const au = Math.abs(u);
      // Upper edge: under the lip in the middle, up along the jaw to the ears.
      const top = chinOnly ? 121 + 5 * au : lerp(120, 92, smooth(0.25, 0.95, au)) + 6 * gauss(au - 0.32, 0.16);
      const bottom = chinOnly ? 156 : lerp(162, 112, smooth(0.3, 1, au));
      const th = lerp(top, bottom, v) * RAD;
      const d: V3 = [Math.sin(th) * Math.sin(az), Math.cos(th), Math.sin(th) * Math.cos(az)];
      const strand = Math.cos(az * (chinOnly ? 22 : 15) + v * 2);
      const edge = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(v - 0.45) / 0.56, 3))) * Math.sqrt(Math.max(0, 1 - Math.pow(au, 6)));
      const t = -0.004 + edge * (vol * lerp(1, 0.45, smooth(0.2, 1, au)) * (0.85 + 0.15 * strand) + 0.006);
      const l = Math.hypot(...d);
      const low = smooth(0.05, -0.95, d[1]);
      const p: V3 = [d[0] * HEAD_R * (1 - f.taper * low) * lerp(1, f.wide, 1) * (1 + f.square * low * 0.65) + Math.sign(d[0]) * f.cheek * gauss(d[1] + 0.42, 0.34) * smooth(0.15, 0.6, Math.abs(d[0])), d[1] * HEAD_R * f.chin, d[2] * HEAD_R * 0.965 + 0.007 * gauss(d[1] + 0.38, 0.3) * gauss(d[0], 0.45)];
      m.pos.push(p[0] + (d[0] / l) * t, p[1] + (d[1] / l) * t, p[2] + (d[2] / l) * t);
      m.uv.push(u, v);
      m.shade.push(1 + 0.1 * strand);
    }
  }
  stitch(m, 0, rows + 1, cols + 1);
  return toGeometry(m);
}

/** Parts of a hair style under a hat mode (cached); unknown styles fall back to the bob. */
export function hairParts(style: string, mode: HairMode = 'free'): Part[] {
  if (mode === 'hide') {
    // A hood hides hair, but never uncovers someone who is covered.
    if (style !== 'hijab') return [];
    mode = 'flatten';
  }
  const build = Object.prototype.hasOwnProperty.call(HAIR_STYLES, style) ? HAIR_STYLES[style as HairStyle] : HAIR_STYLES.bob;
  const key = `${Object.prototype.hasOwnProperty.call(HAIR_STYLES, style) ? style : 'bob'}|${mode}`;
  let p = memo.get(key);
  if (!p) {
    p = build(mode).filter((q) => mode !== 'flatten' || !q.top);
    memo.set(key, p);
  }
  return p;
}
const memo = new Map<string, Part[]>();
