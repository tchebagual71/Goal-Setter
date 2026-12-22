/**
 * Details shared by the landmark and furniture models: shingled roofs, framed windows, planting, stonework.
 * OWNER: content agent. Plain data builders: the renderer merges everything into one mesh per material group.
 *
 * Angles around a round building are measured from the front (+Z) toward +X.
 */
import type { Primitive } from '../core/types';
import { bx, cn, cy, dd, ic, sp, type PartOpts, type V3 } from './models';

const PI = Math.PI;

/** The one warm glow every lit window and lantern shares, so they all merge into a single mesh. */
export const GLOW = '#a8802a';

/** A point on a circle of radius `r` at height `y`. */
export const around = (r: number, y: number, a: number, cx = 0, cz = 0): V3 => [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r];

/** `n` parts evenly spaced on a circle, starting `from` radians off the front. */
export function circle(n: number, make: (a: number, i: number) => Primitive | Primitive[], from = 0): Primitive[] {
  const out: Primitive[] = [];
  for (let i = 0; i < n; i++) {
    const made = make(from + (i / n) * PI * 2, i);
    if (Array.isArray(made)) out.push(...made);
    else out.push(made);
  }
  return out;
}

/** A flat disc (or stub) facing outward from a round wall. */
export const boss = (r: number, depth: number, at: V3, a: number, color: string, o?: PartOpts): Primitive => cy(r, r, depth, at, color, { ...o, rot: [PI / 2, 0, -a] });

/** A box turned to face outward at angle `a`. */
export const facing = (w: number, h: number, d: number, at: V3, a: number, color: string, o?: PartOpts): Primitive => bx(w, h, d, at, color, { ...o, rot: [0, a, 0] });

/**
 * A round shingled roof: overlapping courses in alternating tones, each lip a little proud of the one above.
 * `flare` bends the slope outward at the eave (1 = straight).
 */
export function shingles(r: number, h: number, y: number, tones: [string, string], o: { rows?: number; flare?: number; tip?: number; x?: number; z?: number } = {}): Primitive[] {
  const { rows = 5, flare = 1.25, tip = 0, x = 0, z = 0 } = o;
  const at = (k: number) => tip + (r - tip) * Math.pow(1 - k, flare);
  const out: Primitive[] = [];
  for (let i = 0; i < rows; i++) {
    const k0 = i / rows;
    const k1 = (i + 1) / rows;
    const rh = h / rows;
    out.push(cy(at(k1) + (i === rows - 1 ? 0 : 0.015), at(k0) + 0.035, rh + 0.03, [x, y + rh * (i + 0.5), z], tones[i % 2]));
  }
  return out;
}

/** A square stepped roof (pagodas, towers): thin courses that close in toward the top. */
export function steppedRoof(w: number, h: number, y: number, tones: [string, string], rows = 7, top = 0.12): Primitive[] {
  const out: Primitive[] = [];
  for (let i = 0; i < rows; i++) {
    const k = i / (rows - 1);
    const s = w + (top - w) * Math.pow(k, 0.82);
    out.push(bx(s, h / rows + 0.02, s, [0, y + (h / rows) * (i + 0.5), 0], tones[i % 2]));
  }
  return out;
}

/** A gabled roof with its ridge along Z: two slopes of overlapping boards, a ridge cap and gable ends. */
export function gable(w: number, d: number, h: number, at: V3, tones: [string, string], wall: string, rows = 4): Primitive[] {
  const [x, y, z] = at;
  const half = w / 2;
  const slope = Math.atan2(h, half);
  const len = Math.hypot(h, half);
  const step = len / rows;
  const out: Primitive[] = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.5) / rows;
      out.push(bx(step + 0.05, 0.05, d, [x + s * half * (1 - t), y + h * t + 0.02 + 0.006 * (i % 2), z], tones[i % 2], { rot: [0, 0, -s * slope] }));
    }
  }
  out.push(bx(0.09, 0.07, d + 0.05, [x, y + h + 0.045, z], tones[1]));
  // Gable ends: narrowing boards under the slopes.
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) out.push(bx(w * (0.8 - i * 0.27), h / 3, 0.05, [x, y + h * (i / 3) + h / 6 - 0.03, z + s * (d / 2 - 0.09)], wall));
  return out;
}

/** A framed window that glows a little: sill, frame, pane and glazing bars. `a` = the way it faces. */
export function lattice(w: number, h: number, at: V3, a: number, frame: string, pane = '#ffe9a8', glow: string | null = GLOW): Primitive[] {
  const s = Math.sin(a);
  const c = Math.cos(a);
  const off = (out: number, side = 0, up = 0): V3 => [at[0] + s * out + c * side, at[1] + up, at[2] + c * out - s * side];
  return [
    facing(w + 0.09, h + 0.09, 0.05, at, a, frame),
    facing(w, h, 0.05, off(0.012), a, pane, glow ? { emissive: glow } : undefined),
    facing(0.025, h, 0.05, off(0.024), a, frame),
    facing(w, 0.025, 0.05, off(0.024), a, frame),
    facing(w + 0.16, 0.05, 0.12, off(0.03, 0, -h / 2 - 0.05), a, frame)
  ];
}

/** An arched door with planks, a knob and a stone step. `at` is the middle of its foot. */
export function door(w: number, h: number, at: V3, a: number, wood: string, frame: string, knob = '#e8b54a'): Primitive[] {
  const s = Math.sin(a);
  const c = Math.cos(a);
  const off = (out: number, side: number, y: number): V3 => [at[0] + s * out + c * side, at[1] + y, at[2] + c * out - s * side];
  const r = w / 2;
  const low = h - r;
  return [
    facing(w + 0.14, low, 0.08, off(0, 0, low / 2), a, frame),
    boss(r + 0.07, 0.08, off(0, 0, low), a, frame),
    facing(w, low, 0.08, off(0.025, 0, low / 2), a, wood),
    boss(r, 0.08, off(0.025, 0, low), a, wood),
    facing(0.018, h - 0.08, 0.08, off(0.032, -w * 0.17, h / 2 - 0.05), a, frame),
    facing(0.018, h - 0.08, 0.08, off(0.032, w * 0.17, h / 2 - 0.05), a, frame),
    ic(0.035, off(0.09, w * 0.32, h * 0.42), knob)
  ];
}

/** Rough stones ringing the foot of a building. */
export function footStones(n: number, r: number, size: number, tones: readonly string[], skip?: (a: number) => boolean): Primitive[] {
  return circle(n, (a, i) => {
    if (skip?.(Math.atan2(Math.sin(a), Math.cos(a)))) return [];
    const k = 0.8 + 0.45 * Math.abs(Math.sin(i * 2.39));
    return dd(size * k, around(r + 0.05 * Math.sin(i * 4.1), size * 0.42, a), tones[i % tones.length], { rot: [i * 1.3, a, i * 0.7], scale: [1.15, 0.8, 1] });
  });
}

/** A rounded shrub of three tones, with blossoms scattered on its sunny side. */
export function shrub(r: number, at: V3, leaf: [string, string], bloom?: string): Primitive[] {
  const [x, y, z] = at;
  const out = [
    ic(r, [x, y + r * 0.7, z], leaf[0], { scale: [1.1, 0.9, 1.05], rot: [0.3, 0.7, 0] }),
    ic(r * 0.75, [x + r * 0.6, y + r * 0.5, z + r * 0.35], leaf[1], { rot: [0.5, 0.2, 0] }),
    ic(r * 0.66, [x - r * 0.65, y + r * 0.48, z + r * 0.2], leaf[1], { rot: [0.1, 1.2, 0] })
  ];
  if (bloom) for (const [dx, dy, dz] of [[0.15, 1.35, 0.55], [0.85, 0.95, 0.75], [-0.6, 0.95, 0.75], [-0.15, 0.85, 1.0]]) out.push(ic(r * 0.17, [x + r * dx, y + r * dy, z + r * dz], bloom));
  return out;
}

/** An open five-petal flower facing up and a little forward; `r` is its radius. */
export function flower(r: number, at: V3, petal: string, core = '#ffd95e', o: { petals?: number; tilt?: number; glow?: string } = {}): Primitive[] {
  const { petals = 5, tilt = 0.35, glow } = o;
  const [x, y, z] = at;
  const st = Math.sin(tilt);
  const ct = Math.cos(tilt);
  const out: Primitive[] = [];
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * PI * 2;
    const px = Math.sin(a) * r * 0.58;
    const pz = Math.cos(a) * r * 0.58;
    out.push(ic(r * 0.5, [x + px, y - pz * st, z + pz * ct], petal, { rot: [tilt, 0, 0], scale: [0.95, 0.42, 0.95], ...(glow ? { emissive: glow } : {}) }));
  }
  out.push(ic(r * 0.3, [x, y + r * 0.16 * ct, z + r * 0.16 * st], core, glow ? { emissive: glow } : undefined));
  return out;
}

/** A five-pointed star standing in the XY plane. */
export function star(r: number, at: V3, color: string, o: { glow?: string; depth?: number } = {}): Primitive[] {
  const { glow, depth = 0.45 } = o;
  const opt = glow ? { emissive: glow } : {};
  const out: Primitive[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    out.push(cn(r * 0.36, r * 0.72, [at[0] - Math.sin(a) * r * 0.62, at[1] + Math.cos(a) * r * 0.62, at[2]], color, { rot: [0, 0, a], scale: [1, 1, depth], ...opt }));
  }
  out.push(sp(r * 0.42, at, color, { scale: [1, 1, depth * 0.95], ...opt }));
  return out;
}

/** A little hanging lantern: cap, glowing body and base. */
export const lantern = (r: number, at: V3, trim: string, glow = '#ffd98a', light = GLOW): Primitive[] => [
  cy(r * 0.8, r * 0.95, r * 1.7, at, glow, { emissive: light }),
  cy(r * 0.35, r * 1.2, r * 0.5, [at[0], at[1] + r * 1.05, at[2]], trim),
  cy(r * 1.05, r * 0.8, r * 0.3, [at[0], at[1] - r * 0.95, at[2]], trim)
];

/** A garden lamp on a turned post; the lantern hangs over the path at `reach`. */
export function lampPost(at: V3, h: number, post: string): Primitive[] {
  const [x, y, z] = at;
  return [cy(0.07, 0.1, 0.1, [x, y + 0.05, z], post), cy(0.028, 0.035, h, [x, y + h / 2, z], post), ...lantern(0.085, [x, y + h + 0.1, z], post)];
}

/** Railing around a round deck: posts and two rails, with an opening where `skip` says so. */
export function railing(n: number, r: number, y: number, h: number, color: string, skip?: (a: number) => boolean): Primitive[] {
  const seg = (2 * r * Math.sin(PI / n)) * 1.02;
  const mid = r * Math.cos(PI / n);
  const open = (a: number) => !!skip?.(Math.atan2(Math.sin(a), Math.cos(a)));
  return [
    ...circle(n, (a) => (open(a - PI / n) && open(a + PI / n) ? [] : bx(0.05, h, 0.05, around(r, y + h / 2, a), color, { rot: [0, a, 0] }))),
    ...circle(n, (a) => (open(a) ? [] : [facing(seg, 0.045, 0.06, around(mid, y + h, a), a, color), facing(seg, 0.03, 0.03, around(mid, y + h * 0.5, a), a, color)]), PI / n)
  ];
}
