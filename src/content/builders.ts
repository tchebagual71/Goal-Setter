/**
 * Whole pieces of furniture, lamps, plants and garden fittings, built from a few colours. OWNER: content agent.
 * Dozens of catalog items share these, so a detail added here shows up across every island's collection.
 */
import type { ModelSpec, Primitive } from '../core/types';
import { around, circle, flower } from './craft';
import { bx, cn, cp, cy, dd, ic, model, rb, sp, type PartOpts, type V3 } from './models';

const PI = Math.PI;
/** The gentle light a lamp shade or paper lantern gives off by itself. */
const SHADE_GLOW = '#4a3510';

/** A lighter (k > 0) or darker (k < 0) neighbour of a colour, for planks, trims and seams. */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k));
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((c) => mix(c).toString(16).padStart(2, '0')).join('')}`;
}

/** Rotation that leans something upright by `lean` toward the direction `a` (from the front, toward +X). */
export function aim(a: number, lean: number): V3 {
  const sa = Math.sin(a);
  const ca = Math.cos(a);
  const sl = Math.sin(lean);
  const cl = Math.cos(lean);
  return [Math.atan2(sl, ca * cl), Math.asin(sa * cl), Math.atan2(-sa * sl, ca)];
}

/** The point `len` along that leaning direction. */
export const along = (from: V3, a: number, lean: number, len: number): V3 => [
  from[0] + Math.sin(a) * Math.sin(lean) * len,
  from[1] + Math.cos(lean) * len,
  from[2] + Math.cos(a) * Math.sin(lean) * len
];

/** A leaning stem or leg from a point. */
export const rod = (from: V3, a: number, lean: number, len: number, r: number, color: string, r2 = r): Primitive =>
  cy(r2, r, len, along(from, a, lean, len / 2), color, { rot: aim(a, lean) });

/** A flat pointed leaf growing from a point. `smooth` rounds it off (for the big ones). */
export function leaf(from: V3, a: number, lean: number, len: number, w: number, color: string, smooth = false): Primitive {
  const at = along(from, a, lean, len / 2);
  const o: PartOpts = { rot: aim(a, lean), scale: [w / 2, len / 2, Math.min(w, len) * 0.13] };
  return smooth ? sp(1, at, color, o) : ic(1, at, color, o);
}

/** Leafy clumps: a big one with smaller ones around it. */
function clump(r: number, at: V3, tones: [string, string], n = 5): Primitive[] {
  const [x, y, z] = at;
  return [
    ic(r, at, tones[0], { rot: [0.4, 0.3, 0.1] }),
    ...circle(n, (a, i) => ic(r * (0.62 + 0.12 * (i % 2)), [x + Math.sin(a) * r * 0.72, y + r * (i % 2 ? 0.28 : -0.22), z + Math.cos(a) * r * 0.72], tones[(i + 1) % 2], { rot: [i, a, 0.4] }), 0.4)
  ];
}

/** A turned foot under upholstery. */
const bun = (x: number, z: number, color: string, h = 0.1): Primitive => cy(0.045, 0.03, h, [x, h / 2, z], color);
const feet = (w: number, d: number, color: string, h?: number): Primitive[] => [bun(w / 2, d / 2, color, h), bun(-w / 2, d / 2, color, h), bun(w / 2, -d / 2, color, h), bun(-w / 2, -d / 2, color, h)];

/** Four tapered legs leaning out a little at the corners. */
function splayed(w: number, d: number, h: number, color: string, lean = 0.1): Primitive[] {
  const out: Primitive[] = [];
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) {
      const a = Math.atan2(sx, sz);
      const foot: V3 = [sx * (w / 2), 0, sz * (d / 2)];
      out.push(rod(foot, a + PI, lean, h / Math.cos(lean), 0.022, color, 0.034));
    }
  }
  return out;
}

/* ---------------- seats ---------------- */
export function chair(o: { wood: string; seat: string; back?: boolean; tall?: boolean }): ModelSpec {
  const dark = shade(o.wood, -0.14);
  if (o.back === false) {
    return model([
      ...splayed(0.4, 0.4, 0.4, o.wood, 0.14),
      ...[0, PI / 2].flatMap((a) => [bx(0.32, 0.03, 0.03, [0, 0.16 + a * 0.02, 0], dark, { rot: [0, a + PI / 4, 0] })]),
      cy(0.24, 0.22, 0.05, [0, 0.4, 0], dark),
      cy(0.225, 0.245, 0.055, [0, 0.45, 0], o.seat),
      cy(0.17, 0.225, 0.03, [0, 0.49, 0], shade(o.seat, 0.12)),
      sp(0.028, [0, 0.505, 0], dark, { scale: [1, 0.5, 1] })
    ]);
  }
  const top = o.tall ? 1.16 : 0.96;
  const n = o.tall ? 4 : 3;
  const lean = 0.12;
  const z = (y: number) => -0.2 - (y - 0.42) * Math.tan(lean);
  const parts = [
    ...splayed(0.42, 0.42, 0.42, o.wood, 0.06),
    bx(0.38, 0.03, 0.025, [0, 0.17, 0.19], dark),
    bx(0.025, 0.03, 0.38, [0.19, 0.22, 0], dark),
    bx(0.025, 0.03, 0.38, [-0.19, 0.22, 0], dark),
    rb(0.48, 0.055, 0.46, [0, 0.42, 0], o.wood),
    rb(0.43, 0.075, 0.41, [0, 0.475, 0.01], o.seat),
    rb(0.34, 0.03, 0.32, [0, 0.508, 0.01], shade(o.seat, 0.14))
  ];
  for (const s of [1, -1]) {
    parts.push(cy(0.022, 0.028, top - 0.4, [s * 0.205, (top + 0.42) / 2, z((top + 0.42) / 2)], o.wood, { rot: [-lean, 0, 0] }));
    parts.push(sp(0.034, [s * 0.205, top + 0.015, z(top)], dark));
  }
  for (let i = 0; i < n; i++) {
    const y = 0.62 + ((top - 0.68) * i) / (n - 1);
    parts.push(rb(0.4, i === n - 1 ? 0.11 : 0.065, 0.03, [0, y, z(y)], i === n - 1 ? o.wood : dark, { rot: [-lean, 0, 0] }));
  }
  return model(parts);
}

/** Upholstered seating of any width: rolled arms, plump cushions, piping and turned feet. */
function upholstery(o: { w: number; d: number; seats: number; frame: string; cushion: string; pillow: string; foot: string }): Primitive[] {
  const { w, d, seats, frame, cushion } = o;
  const dark = shade(frame, -0.1);
  const pale = shade(cushion, 0.18);
  const inner = w - 0.3;
  const cw = inner / seats;
  const parts: Primitive[] = [
    rb(w - 0.04, 0.24, d - 0.06, [0, 0.21, 0], frame),
    bx(w - 0.08, 0.03, d - 0.04, [0, 0.12, 0], dark),
    rb(w - 0.06, 0.6, 0.16, [0, 0.62, -d / 2 + 0.1], frame, { rot: [-0.08, 0, 0] }),
    ...feet(w - 0.16, d - 0.14, o.foot)
  ];
  // The back finishes in a soft roll.
  parts.push(cp(0.085, w - 0.24, [0, 0.92, -d / 2 + 0.07], frame, { rot: [0, 0, PI / 2] }));
  for (const s of [1, -1]) {
    const x = s * (w / 2 - 0.08);
    parts.push(rb(0.13, 0.32, d - 0.08, [x, 0.42, 0.01], frame));
    parts.push(cy(0.095, 0.095, d - 0.05, [x, 0.6, 0.02], frame, { rot: [PI / 2, 0, 0] }));
    parts.push(cy(0.07, 0.07, 0.02, [x, 0.6, d / 2], dark, { rot: [PI / 2, 0, 0] }), ic(0.022, [x, 0.6, d / 2 + 0.012], o.foot));
  }
  for (let i = 0; i < seats; i++) {
    const x = -inner / 2 + cw * (i + 0.5);
    parts.push(rb(cw - 0.015, 0.17, d - 0.2, [x, 0.41, 0.06], cushion), rb(cw - 0.1, 0.03, d - 0.3, [x, 0.492, 0.06], pale));
    parts.push(rb(cw - 0.02, 0.4, 0.14, [x, 0.68, -d / 2 + 0.23], cushion, { rot: [-0.16, 0, 0] }));
    parts.push(ic(0.02, [x, 0.7, -d / 2 + 0.31], frame));
  }
  const px = seats > 1 ? inner / 2 - 0.16 : 0.1;
  const pz = -d / 2 + 0.36;
  parts.push(rb(0.3, 0.28, 0.1, [px, 0.62, pz], o.pillow, { rot: [-0.3, -0.2, 0.18] }), ic(0.026, [px, 0.625, pz + 0.055], shade(o.pillow, -0.2)));
  if (seats > 1) parts.push(rb(0.26, 0.24, 0.1, [-px, 0.6, pz], shade(o.pillow, -0.12), { rot: [-0.3, 0.2, -0.22] }));
  return parts;
}

export const armchair = (o: { frame: string; cushion: string; accent: string }): ModelSpec => model(upholstery({ w: 0.84, d: 0.78, seats: 1, frame: o.frame, cushion: o.cushion, pillow: o.accent, foot: '#8a6247' }));

export const sofa = (o: { frame: string; cushion: string; pillow: string; wide?: boolean }): ModelSpec =>
  model(upholstery({ w: o.wide ? 1.8 : 1.5, d: 0.82, seats: o.wide ? 3 : 2, frame: o.frame, cushion: o.cushion, pillow: o.pillow, foot: '#8a6247' }), [2, 1]);

/* ---------------- tables, beds, storage ---------------- */
/** Boards side by side across X, their tones alternating. */
function planks(w: number, d: number, h: number, y: number, color: string, n: number): Primitive[] {
  const p = d / n;
  return Array.from({ length: n }, (_, i) => bx(w - (i % 2) * 0.012, h, p - 0.008, [0, y, -d / 2 + p * (i + 0.5)], i % 2 ? shade(color, -0.07) : color));
}

export function table(o: { top: string; leg: string; w?: number; d?: number; h?: number; round?: boolean; cloth?: string }): ModelSpec {
  const w = o.w ?? 0.9;
  const d = o.d ?? 0.9;
  const h = o.h ?? 0.72;
  const parts: Primitive[] = [];
  const edge = shade(o.top, -0.12);
  if (o.round) {
    parts.push(
      cy(w / 2, w / 2 + 0.012, 0.035, [0, h + 0.0125, 0], o.top),
      cy(w / 2, w / 2 - 0.05, 0.035, [0, h - 0.022, 0], edge),
      cy(w / 2 - 0.09, w / 2 - 0.09, 0.006, [0, h + 0.032, 0], shade(o.top, 0.18)),
      cy(0.12, 0.05, 0.08, [0, h - 0.08, 0], o.leg),
      cy(0.045, 0.06, h - 0.24, [0, h / 2, 0], o.leg),
      sp(0.085, [0, h * 0.42, 0], edge, { scale: [1, 0.8, 1] }),
      cy(0.07, 0.1, 0.1, [0, 0.16, 0], o.leg),
      ...circle(4, (a) => [rod(around(0.05, 0.14, a), a, 1.95, 0.27, 0.035, o.leg, 0.026), sp(0.035, around(0.3, 0.035, a), edge)], PI / 4)
    );
  } else {
    parts.push(...planks(w, d, 0.05, h + 0.01, o.top, w > 1.2 ? 5 : 4), bx(w - 0.04, 0.03, d - 0.04, [0, h - 0.03, 0], edge));
    parts.push(bx(w - 0.16, 0.08, d - 0.16, [0, h - 0.08, 0], o.leg));
    const x = w / 2 - 0.07;
    const z = d / 2 - 0.07;
    for (const sx of [x, -x]) for (const sz of [z, -z]) parts.push(cy(0.042, 0.026, h - 0.04, [sx, (h - 0.04) / 2, sz], o.leg), cy(0.036, 0.036, 0.035, [sx, 0.12, sz], edge));
    if (w > 1.2) parts.push(bx(w - 0.2, 0.04, 0.05, [0, 0.2, 0], edge), bx(0.05, 0.04, d - 0.16, [w / 2 - 0.08, 0.2, 0], edge), bx(0.05, 0.04, d - 0.16, [-w / 2 + 0.08, 0.2, 0], edge));
  }
  if (o.cloth) {
    // A checked runner that hangs over both long edges.
    const cw = o.round ? w * 0.6 : w * 0.42;
    const cd = o.round ? w * 0.6 : d + 0.03;
    const pale = shade(o.cloth, 0.62);
    parts.push(bx(cw, 0.008, cd, [0, h + 0.038, 0], o.cloth));
    for (const k of [-0.32, 0, 0.32]) parts.push(bx(cw * 0.14, 0.01, cd, [cw * k, h + 0.0385, 0], pale));
    for (const k of [-0.34, -0.11, 0.11, 0.34]) parts.push(bx(cw, 0.011, cd * 0.08, [0, h + 0.0385, cd * k], pale));
    if (!o.round) {
      for (const s of [1, -1]) {
        parts.push(bx(cw, 0.17, 0.012, [0, h - 0.04, s * (d / 2 + 0.012)], o.cloth), bx(cw, 0.03, 0.016, [0, h - 0.11, s * (d / 2 + 0.012)], pale));
        for (const k of [-0.32, 0, 0.32]) parts.push(bx(cw * 0.14, 0.17, 0.015, [cw * k, h - 0.04, s * (d / 2 + 0.012)], pale));
      }
    }
  }
  return model(parts, [Math.max(1, Math.ceil(w - 0.05)), Math.max(1, Math.ceil(d - 0.05))]);
}

export function bed(o: { frame: string; sheet: string; blanket: string; pillow: string; double?: boolean }): ModelSpec {
  const w = o.double ? 1.5 : 1.0;
  const dark = shade(o.frame, -0.13);
  const quilt = [shade(o.blanket, 0.2), o.blanket, shade(o.blanket, -0.08)] as const;
  const parts: Primitive[] = [
    rb(w - 0.04, 0.14, 1.84, [0, 0.24, 0], o.frame),
    rb(w - 0.08, 0.2, 1.8, [0, 0.4, 0], o.sheet),
    rb(w - 0.01, 0.13, 1.2, [0, 0.475, 0.3], o.blanket),
    rb(w + 0.005, 0.045, 0.2, [0, 0.545, -0.27], shade(o.sheet, -0.03))
  ];
  // The quilt hangs over the sides.
  for (const s of [1, -1]) parts.push(bx(0.03, 0.22, 1.16, [s * (w / 2 - 0.01), 0.4, 0.31], quilt[2]));
  const nx = o.double ? 5 : 3;
  const nz = 4;
  const cw = (w - 0.12) / nx;
  const cd = 0.94 / nz;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if ((i + j) % 2 === 0) parts.push(bx(cw - 0.02, 0.014, cd - 0.02, [-(w - 0.12) / 2 + cw * (i + 0.5), 0.541, -0.13 + cd * (j + 0.5)], quilt[0]));
  // Posts, headboard with raised panels, footboard.
  for (const s of [1, -1]) {
    const x = s * (w / 2 - 0.03);
    parts.push(cy(0.04, 0.045, 0.98, [x, 0.49, -0.94], dark), sp(0.055, [x, 1.01, -0.94], o.frame), cy(0.04, 0.045, 0.56, [x, 0.28, 0.94], dark), sp(0.05, [x, 0.59, 0.94], o.frame));
  }
  parts.push(rb(w - 0.08, 0.5, 0.06, [0, 0.66, -0.94], o.frame), rb(w * 0.62, 0.14, 0.06, [0, 0.94, -0.94], o.frame), rb(w - 0.08, 0.28, 0.05, [0, 0.36, 0.94], o.frame));
  const panels = o.double ? [-0.44, 0, 0.44] : [-0.2, 0.2];
  for (const x of panels) parts.push(rb(o.double ? 0.36 : 0.32, 0.24, 0.03, [x, 0.76, -0.905], shade(o.frame, 0.16)), rb(o.double ? 0.36 : 0.32, 0.14, 0.03, [x, 0.38, 0.96], shade(o.frame, 0.16)));
  for (const x of o.double ? [-0.34, 0.34] : [0]) {
    const pw = o.double ? 0.58 : 0.66;
    parts.push(rb(pw, 0.17, 0.34, [x, 0.56, -0.68], o.pillow, { rot: [0.22, 0, 0] }), rb(pw * 0.72, 0.15, 0.26, [x, 0.6, -0.56], shade(o.blanket, 0.45), { rot: [0.5, 0.06, 0.04] }));
  }
  return model(parts, [o.double ? 2 : 1, 2]);
}

/** A row of books standing on a shelf: different heights, a leaning one at the end, now and then a keepsake. */
function bookRow(w: number, y: number, room: number, colors: readonly string[], seed: number): Primitive[] {
  const out: Primitive[] = [];
  let x = -w / 2;
  for (let i = 0; x < w / 2 - 0.1; i++) {
    const k = Math.abs(Math.sin((i + 1) * 12.9 + seed * 7.7));
    const bw = 0.036 + 0.028 * k;
    const bh = Math.min(room - 0.03, 0.2 + 0.09 * Math.abs(Math.sin(i * 3.1 + seed * 1.9)));
    const c = colors[(i * 2 + seed) % colors.length] ?? '#e76f6f';
    // A gap halfway for a small treasure.
    if (i === 5 + (seed % 2)) {
      out.push(...(seed % 2 ? [cy(0.045, 0.03, 0.08, [x + 0.07, y + 0.04, 0.05], shade(c, 0.4)), ic(0.06, [x + 0.07, y + 0.11, 0.05], '#7cc07a')] : [sp(0.05, [x + 0.07, y + 0.055, 0.05], '#e8b54a'), cy(0.03, 0.04, 0.015, [x + 0.07, y + 0.008, 0.05], '#8a6247')]));
      x += 0.15;
      continue;
    }
    const tone = i % 3 === 1 ? shade(c, 0.28) : c;
    out.push(bx(bw, bh, 0.22, [x + bw / 2, y + bh / 2, 0.03], tone));
    if (i % 2 === 0) out.push(bx(bw + 0.002, 0.022, 0.222, [x + bw / 2, y + bh * 0.74, 0.03], '#fff3d6'));
    x += bw + 0.004;
  }
  const c = colors[(seed + 1) % colors.length] ?? '#6cc3d5';
  out.push(bx(0.045, 0.21, 0.2, [Math.min(x + 0.035, w / 2 - 0.04), y + 0.106, 0.03], c, { rot: [0, 0, 0.2] }));
  return out;
}

export function bookcase(o: { wood: string; books: string[]; h?: number; w?: number }): ModelSpec {
  const h = o.h ?? 1.6;
  const w = o.w ?? 0.9;
  const dark = shade(o.wood, -0.16);
  const n = Math.max(2, Math.round(h / 0.42));
  const foot = 0.1;
  const step = (h - 0.06 - foot) / n;
  const parts: Primitive[] = [
    bx(w - 0.06, h - 0.1, 0.03, [0, h / 2, -0.15], dark),
    bx(0.06, h - 0.05, 0.34, [w / 2 - 0.03, h / 2 - 0.02, 0], o.wood),
    bx(0.06, h - 0.05, 0.34, [-w / 2 + 0.03, h / 2 - 0.02, 0], o.wood),
    bx(w + 0.05, 0.05, 0.4, [0, h - 0.025, 0], o.wood),
    bx(w, 0.035, 0.37, [0, h - 0.065, 0], dark),
    bx(w + 0.03, foot, 0.37, [0, foot / 2, 0], dark)
  ];
  for (let i = 0; i < n; i++) {
    const y = foot + step * i;
    parts.push(bx(w - 0.1, 0.035, 0.32, [0, y + 0.0175, 0], o.wood), ...bookRow(w - 0.16, y + 0.035, step - 0.035, o.books, i));
  }
  return model(parts);
}

export function cabinet(o: { body: string; knob: string; top?: string; w?: number; h?: number; drawers?: boolean }): ModelSpec {
  const w = o.w ?? 0.8;
  const h = o.h ?? 0.85;
  const top = o.top ?? shade(o.body, 0.2);
  const dark = shade(o.body, -0.12);
  const pale = shade(o.body, 0.28);
  const parts: Primitive[] = [
    rb(w, h - 0.02, 0.48, [0, h / 2 + 0.07, 0], o.body),
    rb(w + 0.06, 0.05, 0.56, [0, h + 0.08, 0], top),
    bx(w - 0.06, 0.07, 0.4, [0, 0.045, 0], dark),
    bx(w - 0.07, h - 0.13, 0.012, [0, h / 2 + 0.06, 0.238], dark)
  ];
  if (o.drawers) {
    const n = 3;
    const dh = (h - 0.16) / n;
    for (let i = 0; i < n; i++) {
      const y = 0.14 + dh * (i + 0.5);
      parts.push(rb(w - 0.1, dh - 0.03, 0.04, [0, y, 0.25], o.body), bx(w - 0.2, dh - 0.11, 0.012, [0, y, 0.27], pale));
      for (const s of [1, -1]) parts.push(sp(0.028, [s * w * 0.23, y, 0.295], o.knob));
    }
  } else {
    const dw = (w - 0.12) / 2;
    const dr = 0.17;
    const doorH = h - 0.18 - dr;
    for (const s of [1, -1]) {
      const x = s * (dw / 2 + 0.012);
      parts.push(rb(dw, doorH, 0.04, [x, 0.14 + doorH / 2, 0.25], o.body), bx(dw - 0.11, doorH - 0.12, 0.012, [x, 0.14 + doorH / 2, 0.27], pale));
      parts.push(rb(dw, dr - 0.02, 0.04, [x, 0.14 + doorH + dr / 2 + 0.01, 0.25], o.body));
      parts.push(sp(0.024, [s * 0.05, 0.14 + doorH * 0.62, 0.285], o.knob), bx(0.09, 0.022, 0.03, [x, 0.14 + doorH + dr / 2 + 0.01, 0.285], o.knob));
    }
  }
  return model(parts);
}

/* ---------------- lighting ---------------- */
/** A pleated lamp shade with trimmed edges; it glows softly by itself. */
function lampShade(rt: number, rb2: number, h: number, y: number, color: string, trim: string): Primitive[] {
  const glow = { emissive: SHADE_GLOW };
  const pleat = shade(color, -0.1);
  return [
    cy(rt, rb2, h, [0, y, 0], color, glow),
    ...circle(14, (a) => cy(0.007, 0.007, Math.hypot(h, rb2 - rt), around((rt + rb2) / 2 + 0.002, y, a), pleat, { rot: aim(a + PI, Math.atan2(rb2 - rt, h)), ...glow }), PI / 14),
    cy(rb2 + 0.008, rb2 + 0.012, 0.025, [0, y - h / 2, 0], trim),
    cy(rt + 0.008, rt + 0.01, 0.02, [0, y + h / 2, 0], trim)
  ];
}

export function floorLamp(o: { shade: string; pole: string; glow: string }): ModelSpec {
  const dark = shade(o.pole, -0.15);
  return model([
    cy(0.17, 0.2, 0.035, [0, 0.0175, 0], dark),
    cy(0.07, 0.15, 0.05, [0, 0.055, 0], o.pole),
    cy(0.02, 0.026, 1.24, [0, 0.66, 0], o.pole),
    sp(0.042, [0, 0.16, 0], dark),
    sp(0.036, [0, 0.95, 0], dark, { scale: [1, 0.7, 1] }),
    ...lampShade(0.13, 0.27, 0.32, 1.42, o.shade, dark),
    sp(0.08, [0, 1.3, 0], o.glow, { emissive: SHADE_GLOW }),
    cy(0.004, 0.004, 0.16, [0.12, 1.19, 0.06], dark),
    sp(0.02, [0.12, 1.1, 0.06], '#e8b54a'),
    sp(0.03, [0, 1.61, 0], '#e8b54a')
  ]);
}

export function tableLamp(o: { base: string; shade: string; glow: string; table: string }): ModelSpec {
  const dark = shade(o.table, -0.15);
  return model([
    ...splayed(0.4, 0.4, 0.42, o.table, 0.06),
    rb(0.44, 0.15, 0.44, [0, 0.48, 0], o.table),
    rb(0.34, 0.1, 0.03, [0, 0.48, 0.22], shade(o.table, 0.2)),
    sp(0.02, [0, 0.48, 0.245], '#e8b54a'),
    rb(0.52, 0.04, 0.52, [0, 0.575, 0], dark),
    cy(0.07, 0.09, 0.03, [-0.06, 0.61, -0.05], shade(o.base, -0.15)),
    sp(0.1, [-0.06, 0.71, -0.05], o.base),
    cy(0.03, 0.05, 0.08, [-0.06, 0.82, -0.05], o.base),
    ...lampShade(0.09, 0.18, 0.2, 0.96, o.shade, o.base).map((p) => ({ ...p, position: [(p.position?.[0] ?? 0) - 0.06, p.position?.[1] ?? 0, (p.position?.[2] ?? 0) - 0.05] as V3 })),
    sp(0.055, [-0.06, 0.88, -0.05], o.glow, { emissive: SHADE_GLOW }),
    bx(0.17, 0.03, 0.13, [0.13, 0.61, 0.12], '#e76f6f', { rot: [0, 0.4, 0] }),
    bx(0.15, 0.025, 0.12, [0.13, 0.637, 0.12], '#fff3d6', { rot: [0, 0.2, 0] })
  ]);
}

export function lanternPost(o: { post: string; cage: string; glow: string; h?: number }): ModelSpec {
  const h = o.h ?? 1.6;
  const pale = shade(o.post, 0.2);
  const y = h + 0.24;
  return model([
    cy(0.13, 0.18, 0.07, [0, 0.035, 0], o.post),
    cy(0.07, 0.12, 0.12, [0, 0.13, 0], pale),
    cy(0.035, 0.045, h, [0, h / 2 + 0.08, 0], o.post),
    cy(0.06, 0.06, 0.03, [0, 0.42, 0], pale),
    cy(0.055, 0.055, 0.03, [0, h - 0.16, 0], pale),
    bx(0.34, 0.025, 0.025, [0, h - 0.06, 0], o.post),
    sp(0.026, [0.18, h - 0.06, 0], '#e8b54a'),
    sp(0.026, [-0.18, h - 0.06, 0], '#e8b54a'),
    cy(0.15, 0.08, 0.05, [0, h + 0.09, 0], o.post),
    cy(0.13, 0.095, 0.26, [0, y, 0], o.cage, { emissive: SHADE_GLOW }),
    sp(0.05, [0, y, 0.09], o.glow, { emissive: SHADE_GLOW }),
    ...circle(6, (a) => cy(0.01, 0.01, 0.28, around(0.118, y, a), o.post, { rot: aim(a, 0.13) }), PI / 6),
    cy(0.1, 0.19, 0.08, [0, h + 0.41, 0], o.post),
    cy(0.04, 0.11, 0.08, [0, h + 0.48, 0], pale),
    sp(0.035, [0, h + 0.55, 0], '#e8b54a')
  ]);
}

export function paperLantern(o: { paper: string; trim: string; glow: string; stand: string }): ModelSpec {
  const x = 0.24;
  const y = 0.86;
  const dark = shade(o.stand, -0.15);
  return model([
    cy(0.17, 0.2, 0.045, [0, 0.0225, 0], dark),
    cy(0.05, 0.12, 0.05, [0, 0.065, 0], o.stand),
    cy(0.02, 0.026, 1.16, [0, 0.62, 0], o.stand),
    bx(0.24, 0.026, 0.026, [0.1, 1.22, 0], o.stand, { rot: [0, 0, 0.12] }),
    bx(0.08, 0.026, 0.026, [0.235, 1.25, 0], o.stand, { rot: [0, 0, 0.7] }),
    bx(0.16, 0.02, 0.02, [0.05, 1.13, 0], dark, { rot: [0, 0, 0.9] }),
    sp(0.2, [x, y, 0], o.paper, { scale: [1, 1.12, 1], emissive: SHADE_GLOW }),
    ...[-0.15, -0.08, 0, 0.08, 0.15].map((dy) => cy(1, 1, 0.012, [x, y + dy, 0], shade(o.paper, -0.12), { scale: [Math.sqrt(1 - (dy / 0.224) ** 2) * 0.204, 1, Math.sqrt(1 - (dy / 0.224) ** 2) * 0.204], emissive: SHADE_GLOW })),
    cy(0.08, 0.09, 0.05, [x, y + 0.225, 0], o.trim),
    cy(0.09, 0.08, 0.05, [x, y - 0.225, 0], o.trim),
    cy(0.006, 0.006, 0.12, [x, y + 0.3, 0], dark),
    sp(0.026, [x, y - 0.275, 0], '#e8b54a'),
    cy(0.012, 0.034, 0.13, [x, y - 0.35, 0], o.trim)
  ]);
}

/* ---------------- plants ---------------- */
export type PlantKind = 'bush' | 'tall' | 'flower' | 'fern' | 'cactus' | 'succulent' | 'bonsai' | 'tulips';

/** A pot with a rolled rim, a painted band, soil and a saucer. */
function potted(pot: string, rim: string): Primitive[] {
  return [
    cy(0.2, 0.18, 0.03, [0, 0.015, 0], shade(pot, -0.12)),
    cy(0.19, 0.135, 0.28, [0, 0.16, 0], pot),
    cy(0.178, 0.168, 0.05, [0, 0.185, 0], shade(rim, rim === pot ? 0.3 : 0)),
    cy(0.218, 0.205, 0.06, [0, 0.305, 0], rim),
    cy(0.185, 0.185, 0.012, [0, 0.333, 0], '#6f4b3a')
  ];
}

export function pottedPlant(o: { pot: string; leaf: string; bloom?: string; kind: PlantKind; potRim?: string }): ModelSpec {
  const base = potted(o.pot, o.potRim ?? o.pot);
  const b = o.bloom ?? shade(o.leaf, 0.2);
  const dark = shade(o.leaf, -0.13);
  const pale = shade(o.leaf, 0.16);
  const soil: V3 = [0, 0.32, 0];
  switch (o.kind) {
    case 'bush':
      return model([
        ...base,
        ...clump(0.2, [0, 0.56, 0], [o.leaf, dark], 6),
        ic(0.14, [0.03, 0.74, 0.02], pale, { rot: [0.3, 0.8, 0] }),
        ...([[-0.12, 0.7, 0.16], [0.17, 0.62, 0.17], [0.04, 0.84, 0.09], [0.24, 0.72, -0.02], [-0.22, 0.58, 0.05]] as V3[]).flatMap((p) => flower(0.058, p, b, b === '#ffd166' ? '#fff3d6' : '#ffd95e', { tilt: 0.8 }))
      ]);
    case 'tall': {
      const trunk: V3[] = [soil, [0.02, 0.55, 0.01], [-0.02, 0.8, 0], [0.01, 1.02, 0]];
      return model([
        ...base,
        cy(0.022, 0.032, 0.72, [0, 0.66, 0], '#8a6a4a'),
        cy(0.016, 0.02, 0.4, [0.07, 0.52, 0.03], '#8a6a4a', { rot: [0, 0, -0.35] }),
        ...circle(4, (a, i) => leaf(trunk[1] ?? soil, a, 1.05, 0.34, 0.2, i % 2 ? o.leaf : dark, true), 0.3),
        ...circle(5, (a, i) => leaf(trunk[2] ?? soil, a, 0.95, 0.38, 0.21, i % 2 ? o.leaf : dark, true), 0.9),
        ...circle(4, (a, i) => leaf(trunk[3] ?? soil, a, 0.62, 0.34, 0.18, i % 2 ? pale : o.leaf, true), 0.2),
        leaf([0.01, 1.05, 0], 0, 0.08, 0.26, 0.09, pale)
      ]);
    }
    case 'flower':
      return model([
        ...base,
        ...circle(9, (a, i) => leaf(soil, a, 0.75 + 0.2 * (i % 2), 0.24, 0.085, i % 2 ? o.leaf : dark)),
        ...([[0, 0.05, 0.42], [0.9, 0.42, 0.33], [2.3, 0.34, 0.4], [4.2, 0.45, 0.32], [5.4, 0.3, 0.38]] as V3[]).flatMap(([a, lean, len]) => [
          rod(soil, a, lean, len, 0.009, dark),
          leaf(along(soil, a, lean, len * 0.5), a + 1, 0.9, 0.12, 0.05, o.leaf),
          ...flower(0.095, along(soil, a, lean, len), b, '#ffd95e', { petals: 6, tilt: 0.75 })
        ])
      ]);
    case 'fern':
      return model([
        ...base,
        // Arching fronds: two leaves each, the second one drooping.
        ...circle(11, (a, i) => {
          const lean = i % 3 === 0 ? 0.35 : 0.75;
          const len = 0.34 + 0.05 * (i % 2);
          const tone = [o.leaf, dark, b][i % 3] ?? o.leaf;
          return [leaf(soil, a, lean, len, 0.11, tone), leaf(along(soil, a, lean, len * 0.82), a, lean + 0.85, 0.24, 0.085, tone), ic(0.02, along(along(soil, a, lean, len * 0.82), a, lean + 0.85, 0.23), pale)];
        })
      ]);
    case 'cactus':
      return model([
        ...base,
        cp(0.105, 0.36, [0, 0.58, 0], o.leaf),
        ...circle(8, (a) => bx(0.014, 0.36, 0.02, around(0.1, 0.59, a), pale, { rot: [0, a, 0] })),
        cp(0.042, 0.07, [0.14, 0.56, 0], o.leaf, { rot: [0, 0, PI / 2] }),
        cp(0.045, 0.13, [0.195, 0.65, 0], o.leaf),
        cp(0.036, 0.06, [-0.13, 0.66, 0], o.leaf, { rot: [0, 0, PI / 2] }),
        cp(0.038, 0.09, [-0.175, 0.72, 0], o.leaf),
        ...flower(0.085, [0, 0.875, 0.01], b, '#ffd95e', { tilt: 0.25 }),
        ...flower(0.045, [0.195, 0.775, 0.01], b, '#ffd95e', { tilt: 0.25 }),
        dd(0.045, [0.09, 0.345, 0.1], '#d9cfc0'),
        dd(0.035, [-0.1, 0.34, 0.09], '#c4b8a6')
      ]);
    case 'succulent':
      return model([
        ...base,
        ...circle(9, (a) => leaf([0, 0.35, 0], a, 1.25, 0.2, 0.12, dark)),
        ...circle(8, (a) => leaf([0, 0.36, 0], a, 0.95, 0.19, 0.11, o.leaf), 0.35),
        ...circle(6, (a) => leaf([0, 0.37, 0], a, 0.6, 0.17, 0.09, pale), 0.1),
        ...circle(4, (a) => leaf([0, 0.38, 0], a, 0.28, 0.13, 0.06, b), 0.4),
        ic(0.05, [0.15, 0.36, 0.1], o.leaf),
        ic(0.04, [-0.14, 0.355, 0.12], b)
      ]);
    case 'bonsai':
      return model([
        rb(0.52, 0.1, 0.34, [0, 0.09, 0], o.pot),
        bx(0.56, 0.03, 0.38, [0, 0.14, 0], shade(o.pot, -0.15)),
        bx(0.06, 0.05, 0.28, [0.18, 0.025, 0], shade(o.pot, -0.25)),
        bx(0.06, 0.05, 0.28, [-0.18, 0.025, 0], shade(o.pot, -0.25)),
        sp(0.2, [0, 0.14, 0], '#7cb563', { scale: [1.1, 0.25, 0.72] }),
        dd(0.05, [-0.16, 0.17, 0.08], '#b9b2a6'),
        cy(0.045, 0.07, 0.2, [0.03, 0.26, 0], '#7a5a40', { rot: [0, 0, -0.35] }),
        cy(0.032, 0.045, 0.2, [0.03, 0.41, 0], '#8a6a4a', { rot: [0, 0, 0.45] }),
        cy(0.022, 0.032, 0.18, [-0.02, 0.56, 0], '#7a5a40', { rot: [0, 0, -0.2] }),
        cy(0.016, 0.026, 0.22, [0.15, 0.42, 0.01], '#7a5a40', { rot: [0, 0, -1.1] }),
        ...([[0.24, 0.5, 0.01, 0.12], [-0.13, 0.55, 0.03, 0.125], [0.02, 0.72, 0, 0.14]] as [number, number, number, number][]).flatMap(([x, y, z, r]) => [
          ic(r, [x, y, z], o.leaf, { scale: [1.25, 0.55, 1] }),
          ic(r * 0.75, [x + r * 0.7, y - 0.01, z + r * 0.4], dark, { scale: [1.1, 0.5, 1] }),
          ic(r * 0.7, [x - r * 0.7, y - 0.005, z + r * 0.3], dark, { scale: [1.1, 0.5, 1] }),
          ic(r * 0.6, [x + r * 0.05, y + r * 0.35, z + r * 0.1], b, { scale: [1.1, 0.5, 1] })
        ])
      ]);
    case 'tulips':
      return model(tulipBox(o.pot, o.leaf, [b]));
  }
}

/** A window box with a row of tulips. */
export function tulipBox(box: string, green: string, blooms: readonly string[]): Primitive[] {
  const dark = shade(box, -0.12);
  const out: Primitive[] = [rb(0.76, 0.2, 0.28, [0, 0.14, 0], box), bx(0.8, 0.035, 0.32, [0, 0.235, 0], dark), bx(0.7, 0.02, 0.23, [0, 0.247, 0], '#6f4b3a')];
  for (const x of [-0.3, 0.3]) out.push(bx(0.06, 0.05, 0.24, [x, 0.025, 0], dark));
  for (const x of [-0.24, 0, 0.24]) out.push(rb(0.17, 0.09, 0.02, [x, 0.14, 0.14], shade(box, 0.35)));
  for (let i = 0; i < 6; i++) {
    const x = -0.28 + i * 0.112;
    const z = i % 2 ? 0.045 : -0.045;
    const h = 0.26 + 0.05 * ((i * 2) % 3);
    const y = 0.25 + h;
    const c = blooms[i % blooms.length] ?? '#f7a8c4';
    out.push(cy(0.01, 0.011, h, [x, 0.25 + h / 2, z], green), leaf([x, 0.25, z], i * 2.1, 0.35, 0.2, 0.05, shade(green, -0.1)), leaf([x, 0.25, z], i * 2.1 + 2.6, 0.45, 0.17, 0.05, green));
    out.push(cy(0.05, 0.028, 0.075, [x, y + 0.03, z], c), ...circle(3, (a) => leaf([x, y + 0.03, z], a, 0.12, 0.09, 0.07, shade(c, 0.15)), i));
  }
  return out;
}

export function sapling(o: { trunk: string; leaf: string; accent?: string; shape: 'round' | 'cone' | 'blossom' | 'palm' }): ModelSpec {
  const a0 = o.accent ?? o.leaf;
  const dark = shade(o.leaf, -0.12);
  const pale = shade(o.leaf, 0.18);
  const roots = circle(5, (a) => rod(around(0.13, 0.0, a), a + PI, 0.75, 0.17, 0.035, o.trunk, 0.02), 0.3);
  const stem = [...roots, cy(0.045, 0.08, 0.86, [0, 0.45, 0], o.trunk), rod([0, 0.68, 0], 1.3, 0.75, 0.36, 0.03, o.trunk, 0.02), rod([0, 0.74, 0], -1.4, 0.7, 0.34, 0.028, o.trunk, 0.018)];
  switch (o.shape) {
    case 'round':
    case 'blossom': {
      const blossom = o.shape === 'blossom';
      const crown: Primitive[] = [
        ic(0.36, [0, 1.22, 0], o.leaf, { rot: [0.3, 0.4, 0] }),
        ic(0.27, [0.3, 1.04, 0.08], blossom ? a0 : dark, { rot: [0.9, 0, 0.3] }),
        ic(0.26, [-0.3, 1.08, 0.04], blossom ? pale : dark, { rot: [0.2, 1, 0] }),
        ic(0.24, [0.04, 1.04, 0.28], o.leaf, { rot: [0.5, 0.2, 0.9] }),
        ic(0.25, [0, 1.06, -0.28], blossom ? a0 : dark, { rot: [0.1, 0.5, 0.4] }),
        ic(0.25, [0.12, 1.5, -0.03], pale, { rot: [0.6, 0.6, 0] }),
        ic(0.19, [-0.18, 1.42, 0.12], blossom ? a0 : o.leaf, { rot: [0.3, 0, 0.5] })
      ];
      const spots: V3[] = [[0.3, 1.28, 0.28], [-0.26, 1.24, 0.3], [0.08, 1.12, 0.5], [0.5, 1.06, 0.2], [-0.48, 1.12, 0.18], [0.1, 1.5, 0.23], [-0.1, 0.96, 0.44], [0.2, 0.92, 0.42]];
      const fruit = blossom
        ? [...spots.slice(0, 6).flatMap((p) => flower(0.065, p, '#fff3f8', '#ffd166', { tilt: 1.1 })), ...circle(5, (a, i) => ic(0.028, around(0.3 + 0.09 * (i % 2), 0.012, a), a0, { scale: [1.3, 0.35, 1] }))]
        : spots.flatMap((p) => [sp(0.055, p, a0), leaf([p[0], p[1] + 0.045, p[2]], 0.8, 0.8, 0.07, 0.035, dark)]);
      return model([...stem, ...crown, ...fruit]);
    }
    case 'cone': {
      const tiers: [number, number, number][] = [[0.5, 0.42, 0.52], [0.42, 0.4, 0.82], [0.33, 0.36, 1.1], [0.23, 0.32, 1.36]];
      return model([
        ...roots,
        cy(0.05, 0.075, 0.5, [0, 0.25, 0], o.trunk),
        ...tiers.flatMap(([r, h, y], i) => [
          cy(r * 0.3, r, h, [0, y, 0], i % 2 ? dark : o.leaf),
          // Snow lies on each skirt and hangs off it in drops.
          cy(r * 0.36, r * 0.74, h * 0.5, [0, y + h * 0.25, 0], a0),
          ...circle(7, (a) => ic(r * 0.13, around(r * 0.72, y + 0.005, a), a0, { scale: [1, 0.8, 1] }), i * 0.4)
        ]),
        cn(0.09, 0.2, [0, 1.6, 0], a0)
      ]);
    }
    case 'palm': {
      const bend: V3[] = [[0, 0, 0], [0.03, 0.3, 0], [0.08, 0.6, 0], [0.11, 0.9, 0], [0.12, 1.2, 0]];
      const top: V3 = [0.12, 1.34, 0];
      return model([
        ...circle(6, (a, i) => dd(0.07 + 0.02 * (i % 2), around(0.15, 0.03, a), i % 2 ? '#e8d3a8' : '#d9c9a3', { scale: [1.2, 0.6, 1] })),
        ...bend.map((p, i) => cy(0.05 + 0.012 * (i % 1), 0.07 - i * 0.004, 0.31, [p[0], p[1] + 0.15, p[2]], i % 2 ? shade(o.trunk, -0.1) : o.trunk, { rot: [0, 0, -0.1 + i * 0.02] })),
        ...circle(8, (a, i) => {
          const lean = 0.95 + 0.25 * (i % 2);
          const tone = i % 2 ? dark : o.leaf;
          const knee = along(top, a, lean, 0.34);
          return [leaf(top, a, lean, 0.44, 0.17, tone), leaf(knee, a, lean + 0.75, 0.4, 0.15, tone), leaf(along(knee, a, lean + 0.75, 0.05), a, lean + 0.4, 0.3, 0.05, pale)];
        }),
        ...circle(3, (a) => sp(0.065, [0.12 + Math.sin(a) * 0.08, 1.27, Math.cos(a) * 0.08], a0), 0.4)
      ]);
    }
  }
}

/* ---------------- outdoor ---------------- */
/** A few grass blades at the foot of something. */
const tuft = (x: number, z: number, color = '#7cc06a'): Primitive[] => circle(4, (a) => leaf([x, 0, z], a, 0.4, 0.13, 0.03, color), x * 9);

export function fence(o: { color: string; cap?: string; picket?: boolean }): ModelSpec {
  const cap = o.cap ?? o.color;
  const dark = shade(o.color, -0.12);
  const parts: Primitive[] = [rb(1, 0.075, 0.035, [0, 0.55, -0.02], dark), rb(1, 0.075, 0.035, [0, 0.24, -0.02], dark)];
  if (o.picket) {
    for (const [i, x] of [-0.4, -0.2, 0, 0.2, 0.4].entries()) {
      const h = 0.68 + 0.05 * (1 - Math.abs(i - 2) / 2);
      parts.push(bx(0.115, h, 0.035, [x, h / 2 + 0.03, 0.015], o.color), bx(0.0813, 0.0813, 0.034, [x, h + 0.03, 0.015], o.color, { rot: [0, 0, PI / 4] }));
      for (const y of [0.24, 0.55]) parts.push(ic(0.012, [x, y, 0.036], '#c9c0b0'));
    }
    parts.push(...tuft(-0.31, 0.06), ...tuft(0.3, 0.05));
  } else {
    for (const s of [1, -1]) {
      const x = s * 0.44;
      parts.push(cy(0.05, 0.062, 0.8, [x, 0.4, 0], o.color), cy(0.066, 0.066, 0.03, [x, 0.72, 0], cap), cy(0.045, 0.066, 0.03, [x, 0.815, 0], cap), sp(0.045, [x, 0.845, 0], cap));
    }
    parts.push(bx(0.86, 0.05, 0.03, [0, 0.395, 0.012], o.color, { rot: [0, 0, 0.34] }), bx(0.86, 0.05, 0.03, [0, 0.395, 0.006], o.color, { rot: [0, 0, -0.34] }), sp(0.035, [0, 0.395, 0.028], cap));
    parts.push(...tuft(0.37, 0.07), ...tuft(-0.36, 0.08));
  }
  return model(parts);
}

export function bench(o: { wood: string; frame: string; long?: boolean }): ModelSpec {
  const w = o.long ? 1.8 : 1.4;
  const dark = shade(o.wood, -0.1);
  const parts: Primitive[] = [];
  for (let i = 0; i < 4; i++) parts.push(rb(w, 0.045, 0.1, [0, 0.455 + (i === 0 ? -0.008 : 0), 0.19 - i * 0.115], i % 2 ? dark : o.wood));
  for (let i = 0; i < 3; i++) parts.push(rb(w, 0.095, 0.035, [0, 0.62 + i * 0.125, -0.235 - i * 0.026], i % 2 ? dark : o.wood, { rot: [-0.2, 0, 0] }));
  for (const s of [1, -1]) {
    const x = s * (w / 2 - 0.12);
    parts.push(
      cy(0.028, 0.024, 0.45, [x, 0.22, 0.17], o.frame, { rot: [0.1, 0, 0] }),
      cy(0.028, 0.024, 0.45, [x, 0.22, -0.2], o.frame, { rot: [-0.12, 0, 0] }),
      bx(0.045, 0.04, 0.46, [x, 0.42, 0], o.frame),
      bx(0.045, 0.56, 0.04, [x, 0.68, -0.275], o.frame, { rot: [-0.2, 0, 0] }),
      bx(0.05, 0.035, 0.42, [x, 0.665, 0.0], o.frame),
      cy(0.045, 0.045, 0.05, [x, 0.655, 0.21], o.frame, { rot: [0, 0, PI / 2] }),
      cy(0.02, 0.02, 0.22, [x, 0.55, 0.19], o.frame),
      sp(0.04, [x, 0.015, 0.19], o.frame, { scale: [1, 0.6, 1.3] }),
      sp(0.04, [x, 0.015, -0.225], o.frame, { scale: [1, 0.6, 1.3] }),
      sp(0.034, [x, 0.97, -0.335], o.frame)
    );
  }
  return model(parts, [2, 1]);
}

export function mailbox(o: { box: string; post: string; flag: string }): ModelSpec {
  const dark = shade(o.box, -0.13);
  return model([
    cy(0.045, 0.055, 1.0, [0, 0.5, 0], o.post),
    bx(0.05, 0.05, 0.3, [0, 0.86, 0.08], o.post, { rot: [0.8, 0, 0] }),
    rb(0.3, 0.04, 0.5, [0, 0.985, 0], shade(o.post, -0.1)),
    bx(0.27, 0.15, 0.46, [0, 1.08, 0], o.box),
    cy(0.135, 0.135, 0.46, [0, 1.155, 0], o.box, { rot: [PI / 2, 0, 0] }),
    // The door hangs open a crack with a letter peeking out.
    bx(0.23, 0.13, 0.02, [0, 1.085, 0.235], dark),
    cy(0.115, 0.115, 0.02, [0, 1.15, 0.235], dark, { rot: [PI / 2, 0, 0] }),
    bx(0.16, 0.1, 0.03, [0.01, 1.14, 0.248], '#fffaf0', { rot: [0, 0, 0.12] }),
    ic(0.02, [0.015, 1.145, 0.268], '#e76f6f'),
    sp(0.018, [0, 1.235, 0.25], '#e8b54a'),
    ...[-0.1, 0.1].map((z) => cy(0.139, 0.139, 0.018, [0, 1.155, z], dark, { rot: [PI / 2, 0, 0] })),
    bx(0.018, 0.22, 0.03, [0.148, 1.25, 0.05], o.post),
    bx(0.02, 0.09, 0.14, [0.148, 1.32, 0.1], o.flag),
    ...circle(6, (a, i) => dd(0.055 + 0.015 * (i % 2), around(0.13, 0.03, a), i % 2 ? '#c4b8a6' : '#a9a39b', { rot: [i, a, 0], scale: [1.2, 0.8, 1] })),
    ...tuft(0.17, 0.12),
    rod([-0.15, 0, 0.12], 5.4, 0.12, 0.26, 0.009, '#5fae6a'),
    rod([0.17, 0, 0.1], 0.9, 0.15, 0.2, 0.009, '#5fae6a'),
    ...flower(0.06, [-0.18, 0.27, 0.14], o.flag, '#ffd95e', { tilt: 0.9 }),
    ...flower(0.05, [0.2, 0.21, 0.12], '#fff3d6', '#ffb43b', { tilt: 0.9 })
  ]);
}

export function signpost(o: { wood: string; sign: string; arrows?: number }): ModelSpec {
  const n = o.arrows ?? 2;
  const dark = shade(o.sign, -0.28);
  const parts: Primitive[] = [
    cy(0.045, 0.06, 1.62, [0, 0.81, 0], o.wood),
    cy(0.03, 0.065, 0.05, [0, 1.64, 0], shade(o.wood, -0.15)),
    sp(0.045, [0, 1.69, 0], '#e8b54a'),
    ...circle(6, (a, i) => dd(0.07 + 0.02 * (i % 2), around(0.12, 0.035, a), i % 2 ? '#c4b8a6' : '#a9a39b', { rot: [i, a, 0], scale: [1.2, 0.8, 1] })),
    ...tuft(0.2, 0.1),
    ...tuft(-0.2, 0.06)
  ];
  for (let i = 0; i < n; i++) {
    const y = 1.4 - i * 0.27;
    const dir = i % 2 ? -1 : 1;
    const rot: V3 = [0, 0, dir * 0.05 * (i === 1 ? -1.4 : 1)];
    const tone = shade(o.sign, i === 1 ? -0.07 : i === 2 ? 0.2 : 0);
    parts.push(
      bx(0.52, 0.19, 0.04, [dir * 0.14, y, 0.065], tone, { rot }),
      bx(0.1344, 0.1344, 0.039, [dir * 0.4, y + dir * rot[2] * 0.27, 0.065], tone, { rot: [0, 0, PI / 4 + rot[2]] }),
      bx(0.28, 0.022, 0.045, [dir * 0.16, y + 0.03, 0.066], dark, { rot }),
      bx(0.18, 0.022, 0.045, [dir * 0.11, y - 0.03, 0.066], dark, { rot }),
      ic(0.014, [0, y + 0.06, 0.088], '#8a8f94'),
      ic(0.014, [0, y - 0.06, 0.088], '#8a8f94')
    );
  }
  return model(parts);
}

export function planter(o: { box: string; soil: string; leaf: string; bloom: string }): ModelSpec {
  const dark = shade(o.box, -0.13);
  const second = shade(o.bloom, 0.55);
  const parts: Primitive[] = [
    ...[0.09, 0.19, 0.29].map((y, i) => bx(1.6 - 0.012 * (i % 2), 0.095, 0.56, [0, y + 0.03, 0], i % 2 ? dark : o.box)),
    bx(1.68, 0.04, 0.64, [0, 0.375, 0], shade(o.box, 0.15)),
    bx(1.5, 0.03, 0.47, [0, 0.39, 0], o.soil)
  ];
  for (const x of [-0.79, 0.79]) for (const z of [-0.27, 0.27]) parts.push(bx(0.08, 0.36, 0.08, [x, 0.18, z], dark));
  for (let i = 0; i < 7; i++) {
    const x = -0.66 + i * 0.22;
    const z = i % 2 ? 0.09 : -0.09;
    const c = i % 3 === 1 ? second : o.bloom;
    parts.push(ic(0.14, [x, 0.45, z], i % 2 ? o.leaf : shade(o.leaf, -0.12), { rot: [i, i * 2, 0] }), ic(0.1, [x + 0.08, 0.44, -z * 1.3], shade(o.leaf, 0.14), { rot: [i * 2, i, 0] }));
    parts.push(...flower(0.085, [x - 0.02, 0.61 + 0.03 * (i % 3), z + 0.04], c, i % 3 === 1 ? '#ffb43b' : '#ffd95e', { tilt: 0.7 }));
    if (i % 2) parts.push(...flower(0.06, [x + 0.1, 0.54, z + 0.12], second, '#ffb43b', { tilt: 1 }));
  }
  // Trailing leaves over the front.
  for (const x of [-0.6, -0.1, 0.45]) parts.push(leaf([x, 0.4, 0.27], 0.3, 1.9, 0.2, 0.08, o.leaf), leaf([x + 0.09, 0.4, 0.28], -0.4, 2.3, 0.2, 0.07, shade(o.leaf, 0.14)));
  return model(parts, [2, 1]);
}

export type RugMotif = 'clover' | 'petal' | 'wave' | 'braid';

/** A woven rug: bordered, fringed or scalloped, with a motif in the middle. Everything stays under 4 cm. */
export function rug(o: { color: string; accent: string; round?: boolean; large?: boolean; motif?: RugMotif }): ModelSpec {
  const s = o.large ? 1.9 : 1.4;
  const dark = shade(o.color, -0.12);
  const pale = shade(o.color, 0.25);
  // Each layer lies a few millimetres above the last.
  const lay = (k: number) => 0.012 + k * 0.004;
  const flat = (k: number) => ({ h: lay(k) * 2, y: lay(k) });
  if (o.round) {
    const r = s / 2 - 0.05;
    const rings = o.motif === 'braid' ? [1, 0.84, 0.68, 0.52, 0.36, 0.2] : [1, 0.86, 0.8, 0.46, 0.4];
    const tones = o.motif === 'braid' ? [dark, o.accent, o.color, pale, dark, o.accent] : [o.accent, pale, o.color, o.accent, pale];
    const parts: Primitive[] = [
      ...circle(o.motif === 'braid' ? 20 : 16, (a, i) => cy(o.large ? 0.15 : 0.125, o.large ? 0.15 : 0.125, 0.02, around(r - 0.06, 0.01, a), i % 2 ? o.accent : shade(o.accent, 0.3))),
      ...rings.map((k, i) => cy(r * k, r * k, flat(i).h, [0, flat(i).y, 0], tones[i] ?? o.color))
    ];
    if (o.motif !== 'braid') {
      parts.push(...circle(8, (a) => ic(1, around(r * 0.63, lay(3), a), o.accent, { rot: [0, a, 0], scale: [0.07, lay(3), r * 0.13] })));
      parts.push(...circle(6, (a) => ic(1, around(r * 0.2, lay(5), a), o.accent, { rot: [0, a, 0], scale: [r * 0.1, lay(5), r * 0.15] })), cy(r * 0.09, r * 0.09, lay(6) * 2, [0, lay(6), 0], '#ffd95e'));
    }
    return model(parts, [2, 2]);
  }
  const w = s;
  const d = s * 0.7;
  const layer = (lw: number, ld: number, k: number, c: string, x = 0, z = 0, ry = 0) => bx(lw, flat(k).h, ld, [x, flat(k).y, z], c, ry ? { rot: [0, ry, 0] } : undefined);
  const parts: Primitive[] = [layer(w - 0.12, d, 0, dark), layer(w - 0.2, d - 0.08, 1, o.accent), layer(w - 0.27, d - 0.15, 2, o.color)];
  const fringe = Math.round(d / 0.07);
  for (const side of [1, -1]) for (let i = 0; i < fringe; i++) parts.push(bx(0.09, 0.012, 0.03, [side * (w / 2 - 0.04), 0.006, -d / 2 + (d * (i + 0.5)) / fringe], i % 2 ? o.accent : shade(o.accent, -0.08)));
  if (o.motif === 'wave') {
    for (let row = -1; row <= 1; row++) {
      const n = 8;
      const sw = (w - 0.36) / n;
      for (let i = 0; i < n; i++) parts.push(layer(sw * 1.18, 0.07, 3, row ? o.accent : pale, -((w - 0.36) / 2) + sw * (i + 0.5), row * d * 0.24, i % 2 ? 0.5 : -0.5));
    }
  } else {
    // A four-leaf clover, with dots in the corners.
    for (const a of [PI / 4, (3 * PI) / 4, -PI / 4, (-3 * PI) / 4]) {
      const [x, , z] = around(0.13, 0, a);
      const side = around(0.045, 0, a + PI / 2);
      parts.push(cy(0.075, 0.075, flat(3).h, [x + side[0], flat(3).y, z + side[2]], o.accent), cy(0.075, 0.075, flat(3).h, [x - side[0], flat(3).y, z - side[2]], o.accent), layer(0.11, 0.11, 3, o.accent, x * 0.72, z * 0.72, a));
    }
    parts.push(layer(0.025, 0.22, 4, o.accent, 0.05, 0.2, 0.4));
    for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(cy(0.05, 0.05, flat(3).h, [x * (w / 2 - 0.27), flat(3).y, z * (d / 2 - 0.19)], pale));
    for (const x of [-1, 1]) parts.push(layer(0.1, 0.1, 3, pale, x * w * 0.29, 0, PI / 4));
  }
  return model(parts, [2, o.large ? 2 : 1]);
}

/**
 * Standing wall piece (screen, panel, painting easel); footprint 1×1 or 2×1.
 * Parts 2 and 3 are its feet: they are left off when the panel hangs on a wall (see HUNG_WITHOUT).
 */
export function wallPanel(o: { frame: string; face: string; accent: string; w?: number; h?: number; arch?: boolean; plain?: boolean }): ModelSpec {
  const w = o.w ?? 1;
  const h = o.h ?? 1.5;
  const pale = shade(o.frame, 0.2);
  const parts: Primitive[] = [
    bx(w, h, 0.08, [0, h / 2 + 0.05, 0], o.frame),
    bx(w - 0.14, h - 0.16, 0.1, [0, h / 2 + 0.05, 0], o.face),
    rb(0.12, 0.07, 0.42, [w / 2 - 0.1, 0.035, 0], o.frame),
    rb(0.12, 0.07, 0.42, [-w / 2 + 0.1, 0.035, 0], o.frame),
    rb(w + 0.04, 0.08, 0.12, [0, h + 0.03, 0], pale),
    rb(w + 0.02, 0.07, 0.12, [0, 0.12, 0], pale),
    rb(0.08, h - 0.02, 0.12, [w / 2 - 0.02, h / 2 + 0.05, 0], pale),
    rb(0.08, h - 0.02, 0.12, [-w / 2 + 0.02, h / 2 + 0.05, 0], pale)
  ];
  if (!o.plain) parts.push(...flower(w * 0.2, [0, h * 0.62, 0.07], o.accent, shade(o.accent, 0.4), { petals: 8, tilt: PI / 2 }));
  if (o.arch) parts.push(cy(w / 2, w / 2, 0.08, [0, h + 0.05, 0], o.frame, { rot: [PI / 2, 0, 0], scale: [1, 1, 0.45] }), ...circle(5, (_, i) => sp(0.045, [-0.32 * w + i * 0.16 * w, h + 0.05 + w * 0.21 * Math.cos((i - 2) * 0.62), 0.04], pale, { scale: [1, 1, 0.6] })));
  return model(parts, [Math.max(1, Math.round(w)), 1]);
}
