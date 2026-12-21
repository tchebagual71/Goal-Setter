/**
 * Compact builders for procedural ModelSpecs. OWNER: content agent.
 * All units are meters, y is up, and every model sits on the ground at y = 0, centered on its footprint.
 */
import type { ModelSpec, Primitive } from '../core/types';

export type V3 = [number, number, number];
export interface PartOpts {
  rot?: V3;
  scale?: V3;
  emissive?: string;
  opacity?: number;
}

function withOpts(p: Primitive, o?: PartOpts): Primitive {
  if (!o) return p;
  if (o.rot) p.rotation = o.rot;
  if (o.scale) p.scale = o.scale;
  if (o.emissive) p.emissive = o.emissive;
  if (o.opacity !== undefined) p.opacity = o.opacity;
  return p;
}

/* ---------------- primitive shorthands ---------------- */
export const bx = (w: number, h: number, d: number, pos: V3, color: string, o?: PartOpts): Primitive =>
  withOpts({ shape: 'box', size: [w, h, d], position: pos, color }, o);
export const rb = (w: number, h: number, d: number, pos: V3, color: string, o?: PartOpts): Primitive =>
  withOpts({ shape: 'roundedBox', size: [w, h, d], position: pos, color }, o);
export const sp = (r: number, pos: V3, color: string, o?: PartOpts): Primitive =>
  withOpts({ shape: 'sphere', size: [r], position: pos, color }, o);
export const cy = (rt: number, rbot: number, h: number, pos: V3, color: string, o?: PartOpts): Primitive =>
  withOpts({ shape: 'cylinder', size: [rt, rbot, h], position: pos, color }, o);
export const cn = (r: number, h: number, pos: V3, color: string, o?: PartOpts): Primitive =>
  withOpts({ shape: 'cone', size: [r, h], position: pos, color }, o);
export const tr = (r: number, tube: number, pos: V3, color: string, o?: PartOpts): Primitive =>
  withOpts({ shape: 'torus', size: [r, tube], position: pos, color }, o);
export const cp = (r: number, len: number, pos: V3, color: string, o?: PartOpts): Primitive =>
  withOpts({ shape: 'capsule', size: [r, len], position: pos, color }, o);
export const ic = (r: number, pos: V3, color: string, o?: PartOpts): Primitive =>
  withOpts({ shape: 'icosahedron', size: [r], position: pos, color }, o);
export const dd = (r: number, pos: V3, color: string, o?: PartOpts): Primitive =>
  withOpts({ shape: 'dodecahedron', size: [r], position: pos, color }, o);

export const model = (parts: Primitive[], footprint: [number, number] = [1, 1]): ModelSpec => ({ parts, footprint });

/** Four legs at the corners of a w×d rectangle. */
export function legs(w: number, d: number, h: number, r: number, color: string): Primitive[] {
  const x = w / 2 - r * 1.5;
  const z = d / 2 - r * 1.5;
  return [
    cy(r, r, h, [x, h / 2, z], color),
    cy(r, r, h, [-x, h / 2, z], color),
    cy(r, r, h, [x, h / 2, -z], color),
    cy(r, r, h, [-x, h / 2, -z], color)
  ];
}

/* ---------------- furniture ---------------- */
export function chair(o: { wood: string; seat: string; back?: boolean; tall?: boolean }): ModelSpec {
  const parts = [...legs(0.48, 0.48, 0.42, 0.03, o.wood), rb(0.5, 0.08, 0.5, [0, 0.46, 0], o.seat)];
  if (o.back !== false) parts.push(rb(0.5, o.tall ? 0.7 : 0.45, 0.07, [0, o.tall ? 0.85 : 0.72, -0.22], o.wood));
  return model(parts);
}

export function armchair(o: { frame: string; cushion: string; accent: string }): ModelSpec {
  return model([
    rb(0.8, 0.34, 0.75, [0, 0.27, 0], o.frame),
    rb(0.62, 0.14, 0.6, [0, 0.5, 0.04], o.cushion),
    rb(0.8, 0.55, 0.16, [0, 0.62, -0.3], o.frame),
    rb(0.14, 0.3, 0.7, [0.36, 0.55, 0], o.frame),
    rb(0.14, 0.3, 0.7, [-0.36, 0.55, 0], o.frame),
    rb(0.3, 0.22, 0.1, [0, 0.66, -0.18], o.accent),
    ...legs(0.7, 0.66, 0.1, 0.04, o.accent)
  ]);
}

export function sofa(o: { frame: string; cushion: string; pillow: string; wide?: boolean }): ModelSpec {
  const w = o.wide ? 1.8 : 1.5;
  return model(
    [
      rb(w, 0.34, 0.8, [0, 0.27, 0], o.frame),
      rb(w / 2 - 0.12, 0.14, 0.62, [-w / 4 + 0.04, 0.51, 0.05], o.cushion),
      rb(w / 2 - 0.12, 0.14, 0.62, [w / 4 - 0.04, 0.51, 0.05], o.cushion),
      rb(w, 0.55, 0.18, [0, 0.62, -0.31], o.frame),
      rb(0.16, 0.32, 0.8, [w / 2 - 0.08, 0.56, 0], o.frame),
      rb(0.16, 0.32, 0.8, [-w / 2 + 0.08, 0.56, 0], o.frame),
      rb(0.32, 0.26, 0.1, [-w / 4, 0.7, -0.18], o.pillow, { rot: [0.2, 0, 0.1] }),
      rb(0.32, 0.26, 0.1, [w / 4, 0.7, -0.18], o.pillow, { rot: [0.2, 0, -0.1] })
    ],
    [2, 1]
  );
}

export function table(o: { top: string; leg: string; w?: number; d?: number; h?: number; round?: boolean; cloth?: string }): ModelSpec {
  const w = o.w ?? 0.9;
  const d = o.d ?? 0.9;
  const h = o.h ?? 0.72;
  const parts: Primitive[] = [];
  if (o.round) {
    parts.push(cy(w / 2, w / 2, 0.06, [0, h, 0], o.top), cy(0.05, 0.05, h, [0, h / 2, 0], o.leg), cy(0.25, 0.28, 0.05, [0, 0.025, 0], o.leg));
  } else {
    parts.push(rb(w, 0.07, d, [0, h, 0], o.top), ...legs(w, d, h, 0.035, o.leg));
  }
  if (o.cloth) parts.push(bx(o.round ? w * 0.7 : w * 0.4, 0.01, o.round ? w * 0.7 : d + 0.02, [0, h + 0.04, 0], o.cloth));
  const fx = Math.max(1, Math.ceil(w - 0.05));
  const fz = Math.max(1, Math.ceil(d - 0.05));
  return model(parts, [fx, fz]);
}

export function bed(o: { frame: string; sheet: string; blanket: string; pillow: string; double?: boolean }): ModelSpec {
  const w = o.double ? 1.5 : 1.0;
  return model(
    [
      rb(w, 0.3, 1.9, [0, 0.2, 0], o.frame),
      rb(w - 0.08, 0.16, 1.8, [0, 0.42, 0], o.sheet),
      rb(w - 0.04, 0.1, 1.1, [0, 0.52, 0.35], o.blanket),
      rb(w * 0.42, 0.12, 0.3, [o.double ? -0.33 : 0, 0.55, -0.7], o.pillow),
      ...(o.double ? [rb(w * 0.42, 0.12, 0.3, [0.33, 0.55, -0.7], o.pillow)] : []),
      rb(w, 0.85, 0.1, [0, 0.45, -0.95], o.frame),
      rb(w, 0.45, 0.08, [0, 0.27, 0.95], o.frame)
    ],
    [o.double ? 2 : 1, 2]
  );
}

export function bookcase(o: { wood: string; books: string[]; h?: number; w?: number }): ModelSpec {
  const h = o.h ?? 1.6;
  const w = o.w ?? 0.9;
  const shelves = Math.max(2, Math.round(h / 0.45));
  const parts: Primitive[] = [
    bx(w, h, 0.05, [0, h / 2, -0.17], o.wood),
    bx(0.05, h, 0.38, [w / 2 - 0.025, h / 2, 0], o.wood),
    bx(0.05, h, 0.38, [-w / 2 + 0.025, h / 2, 0], o.wood),
    bx(w, 0.05, 0.38, [0, h - 0.025, 0], o.wood)
  ];
  for (let i = 0; i < shelves; i++) {
    const y = 0.04 + (i * (h - 0.1)) / shelves;
    parts.push(bx(w - 0.08, 0.04, 0.34, [0, y, 0], o.wood));
    const c = o.books[i % o.books.length] ?? o.wood;
    if (parts.length < 13) parts.push(bx(w * 0.55, 0.26, 0.24, [(i % 2 ? 0.1 : -0.1), y + 0.15, 0.02], c));
  }
  return model(parts.slice(0, 14));
}

export function cabinet(o: { body: string; knob: string; top?: string; w?: number; h?: number }): ModelSpec {
  const w = o.w ?? 0.8;
  const h = o.h ?? 0.85;
  return model([
    rb(w, h, 0.5, [0, h / 2 + 0.06, 0], o.body),
    bx(w + 0.04, 0.05, 0.54, [0, h + 0.08, 0], o.top ?? o.body),
    bx(0.01, h - 0.1, 0.02, [0, h / 2 + 0.06, 0.26], o.knob),
    sp(0.03, [0.07, h / 2 + 0.1, 0.27], o.knob),
    sp(0.03, [-0.07, h / 2 + 0.1, 0.27], o.knob),
    ...legs(w - 0.04, 0.46, 0.08, 0.03, o.knob)
  ]);
}

/* ---------------- lighting ---------------- */
export function floorLamp(o: { shade: string; pole: string; glow: string }): ModelSpec {
  return model([
    cy(0.18, 0.2, 0.05, [0, 0.025, 0], o.pole),
    cy(0.025, 0.025, 1.3, [0, 0.67, 0], o.pole),
    cy(0.17, 0.27, 0.32, [0, 1.42, 0], o.shade, { opacity: 0.92 }),
    sp(0.09, [0, 1.35, 0], o.glow, { emissive: o.glow })
  ]);
}

export function tableLamp(o: { base: string; shade: string; glow: string; table: string }): ModelSpec {
  return model([
    ...legs(0.5, 0.5, 0.55, 0.03, o.table),
    rb(0.5, 0.05, 0.5, [0, 0.57, 0], o.table),
    sp(0.1, [0, 0.69, 0], o.base),
    cy(0.02, 0.02, 0.2, [0, 0.82, 0], o.base),
    cy(0.1, 0.17, 0.2, [0, 0.98, 0], o.shade),
    sp(0.06, [0, 0.93, 0], o.glow, { emissive: o.glow })
  ]);
}

export function lanternPost(o: { post: string; cage: string; glow: string; h?: number }): ModelSpec {
  const h = o.h ?? 1.6;
  return model([
    cy(0.14, 0.18, 0.12, [0, 0.06, 0], o.post),
    cy(0.04, 0.05, h, [0, h / 2 + 0.1, 0], o.post),
    rb(0.24, 0.3, 0.24, [0, h + 0.25, 0], o.cage, { opacity: 0.85 }),
    sp(0.09, [0, h + 0.25, 0], o.glow, { emissive: o.glow }),
    cn(0.2, 0.16, [0, h + 0.48, 0], o.post),
    sp(0.03, [0, h + 0.58, 0], o.post)
  ]);
}

export function paperLantern(o: { paper: string; trim: string; glow: string; stand: string }): ModelSpec {
  return model([
    cy(0.16, 0.18, 0.06, [0, 0.03, 0], o.stand),
    cy(0.02, 0.02, 1.1, [0, 0.58, 0], o.stand),
    bx(0.36, 0.03, 0.03, [0.15, 1.12, 0], o.stand),
    sp(0.2, [0.3, 0.85, 0], o.paper, { scale: [1, 1.2, 1], emissive: o.glow }),
    cy(0.08, 0.08, 0.04, [0.3, 1.1, 0], o.trim),
    cy(0.08, 0.08, 0.04, [0.3, 0.6, 0], o.trim),
    cy(0.006, 0.006, 0.12, [0.3, 1.18, 0], o.trim)
  ]);
}

/* ---------------- plants ---------------- */
export type PlantKind = 'bush' | 'tall' | 'flower' | 'fern' | 'cactus' | 'succulent' | 'bonsai' | 'tulips';
export function pottedPlant(o: { pot: string; leaf: string; bloom?: string; kind: PlantKind; potRim?: string }): ModelSpec {
  const rim = o.potRim ?? o.pot;
  const base: Primitive[] = [cy(0.2, 0.15, 0.32, [0, 0.16, 0], o.pot), tr(0.19, 0.03, [0, 0.32, 0], rim, { rot: [Math.PI / 2, 0, 0] })];
  const b = o.bloom ?? o.leaf;
  switch (o.kind) {
    case 'bush':
      return model([...base, sp(0.26, [0, 0.55, 0], o.leaf), sp(0.17, [0.15, 0.68, 0.05], o.leaf), sp(0.07, [-0.12, 0.72, 0.1], b), sp(0.06, [0.18, 0.55, 0.18], b)]);
    case 'tall':
      return model([...base, cy(0.03, 0.04, 0.6, [0, 0.62, 0], '#8a6a4a'), dd(0.3, [0, 1.05, 0], o.leaf), dd(0.2, [0.12, 1.3, 0.05], o.leaf), sp(0.05, [-0.15, 1.15, 0.15], b)]);
    case 'flower':
      return model([
        ...base,
        cy(0.012, 0.012, 0.4, [0, 0.52, 0], o.leaf),
        cy(0.012, 0.012, 0.32, [0.08, 0.48, 0.04], o.leaf, { rot: [0, 0, -0.25] }),
        cy(0.012, 0.012, 0.32, [-0.08, 0.48, -0.04], o.leaf, { rot: [0, 0, 0.25] }),
        sp(0.09, [0, 0.76, 0], b),
        sp(0.08, [0.15, 0.66, 0.06], b),
        sp(0.08, [-0.15, 0.66, -0.06], b),
        sp(0.035, [0, 0.8, 0.07], '#ffe08a')
      ]);
    case 'fern':
      return model([
        ...base,
        cn(0.08, 0.6, [0.12, 0.6, 0], o.leaf, { rot: [0, 0, -0.6] }),
        cn(0.08, 0.6, [-0.12, 0.6, 0], o.leaf, { rot: [0, 0, 0.6] }),
        cn(0.08, 0.6, [0, 0.6, 0.12], o.leaf, { rot: [0.6, 0, 0] }),
        cn(0.08, 0.6, [0, 0.6, -0.12], o.leaf, { rot: [-0.6, 0, 0] }),
        cn(0.08, 0.6, [0, 0.66, 0], b)
      ]);
    case 'cactus':
      return model([
        ...base,
        cp(0.11, 0.45, [0, 0.62, 0], o.leaf),
        cp(0.06, 0.16, [0.15, 0.62, 0], o.leaf, { rot: [0, 0, 0.3] }),
        cp(0.05, 0.12, [-0.14, 0.7, 0], o.leaf, { rot: [0, 0, -0.4] }),
        sp(0.05, [0, 0.95, 0], b)
      ]);
    case 'succulent':
      return model([
        ...base,
        cn(0.1, 0.22, [0, 0.42, 0], o.leaf, { rot: [0, 0, 0.9] }),
        cn(0.1, 0.22, [0, 0.42, 0], o.leaf, { rot: [0, 0, -0.9] }),
        cn(0.1, 0.22, [0, 0.42, 0], o.leaf, { rot: [0.9, 0, 0] }),
        cn(0.1, 0.22, [0, 0.42, 0], o.leaf, { rot: [-0.9, 0, 0] }),
        sp(0.08, [0, 0.43, 0], b)
      ]);
    case 'bonsai':
      return model([
        rb(0.5, 0.14, 0.32, [0, 0.07, 0], o.pot),
        cy(0.04, 0.06, 0.35, [0.04, 0.3, 0], '#7a5a40', { rot: [0, 0, -0.3] }),
        cy(0.03, 0.04, 0.2, [-0.06, 0.45, 0], '#7a5a40', { rot: [0, 0, 0.8] }),
        sp(0.14, [0.12, 0.5, 0], o.leaf, { scale: [1.4, 0.7, 1] }),
        sp(0.11, [-0.16, 0.52, 0], o.leaf, { scale: [1.4, 0.7, 1] }),
        sp(0.09, [0, 0.62, 0], b, { scale: [1.4, 0.7, 1] })
      ]);
    case 'tulips':
      return model([
        rb(0.7, 0.24, 0.3, [0, 0.12, 0], o.pot),
        cy(0.012, 0.012, 0.3, [-0.2, 0.38, 0], o.leaf),
        cy(0.012, 0.012, 0.34, [0, 0.4, 0], o.leaf),
        cy(0.012, 0.012, 0.3, [0.2, 0.38, 0], o.leaf),
        cp(0.06, 0.06, [-0.2, 0.56, 0], b),
        cp(0.06, 0.06, [0, 0.6, 0], b),
        cp(0.06, 0.06, [0.2, 0.56, 0], b)
      ]);
  }
}

export function sapling(o: { trunk: string; leaf: string; accent?: string; shape: 'round' | 'cone' | 'blossom' | 'palm' }): ModelSpec {
  const trunk = cy(0.05, 0.08, 1.0, [0, 0.5, 0], o.trunk);
  const a = o.accent ?? o.leaf;
  switch (o.shape) {
    case 'round':
      return model([trunk, sp(0.45, [0, 1.25, 0], o.leaf), sp(0.3, [0.25, 1.05, 0.1], o.leaf), sp(0.06, [0.3, 1.3, 0.3], a), sp(0.06, [-0.3, 1.2, 0.25], a)]);
    case 'cone':
      return model([trunk, cn(0.5, 0.7, [0, 1.0, 0], o.leaf), cn(0.4, 0.6, [0, 1.35, 0], o.leaf), cn(0.28, 0.45, [0, 1.65, 0], a)]);
    case 'blossom':
      return model([trunk, ic(0.42, [0, 1.25, 0], o.leaf), ic(0.28, [0.28, 1.05, 0.1], a), ic(0.26, [-0.26, 1.1, -0.1], a), sp(0.08, [0, 1.62, 0.1], '#fff3f8')]);
    case 'palm':
      return model([
        cy(0.05, 0.08, 1.4, [0, 0.7, 0], o.trunk, { rot: [0, 0, 0.08] }),
        cn(0.12, 0.8, [0.38, 1.36, 0], o.leaf, { rot: [0, 0, -1.9] }),
        cn(0.12, 0.8, [-0.36, 1.36, 0], o.leaf, { rot: [0, 0, 1.9] }),
        cn(0.12, 0.8, [0, 1.36, 0.36], o.leaf, { rot: [1.9, 0, 0] }),
        cn(0.12, 0.8, [0, 1.36, -0.36], o.leaf, { rot: [-1.9, 0, 0] }),
        sp(0.07, [0.05, 1.32, 0.06], a),
        sp(0.07, [-0.05, 1.32, -0.04], a)
      ]);
  }
}

/* ---------------- outdoor ---------------- */
export function fence(o: { color: string; cap?: string; picket?: boolean }): ModelSpec {
  const cap = o.cap ?? o.color;
  const parts: Primitive[] = [bx(1, 0.07, 0.04, [0, 0.55, 0], o.color), bx(1, 0.07, 0.04, [0, 0.25, 0], o.color)];
  const xs = o.picket ? [-0.42, -0.21, 0, 0.21, 0.42] : [-0.45, 0.45];
  for (const x of xs) {
    parts.push(bx(0.09, 0.75, 0.05, [x, 0.375, 0.02], o.color));
    parts.push(o.picket ? cn(0.065, 0.12, [x, 0.81, 0.02], cap, { rot: [0, Math.PI / 4, 0] }) : sp(0.06, [x, 0.8, 0.02], cap));
  }
  return model(parts);
}

export function bench(o: { wood: string; frame: string; long?: boolean }): ModelSpec {
  const w = o.long ? 1.8 : 1.3;
  return model(
    [
      bx(w, 0.06, 0.16, [0, 0.45, 0.12], o.wood),
      bx(w, 0.06, 0.16, [0, 0.45, -0.07], o.wood),
      bx(w, 0.14, 0.04, [0, 0.72, -0.2], o.wood, { rot: [-0.15, 0, 0] }),
      bx(w, 0.12, 0.04, [0, 0.9, -0.23], o.wood, { rot: [-0.15, 0, 0] }),
      rb(0.07, 0.9, 0.5, [w / 2 - 0.12, 0.42, 0], o.frame),
      rb(0.07, 0.9, 0.5, [-w / 2 + 0.12, 0.42, 0], o.frame)
    ],
    [2, 1]
  );
}

export function mailbox(o: { box: string; post: string; flag: string }): ModelSpec {
  return model([
    cy(0.05, 0.05, 1.0, [0, 0.5, 0], o.post),
    rb(0.26, 0.24, 0.42, [0, 1.08, 0], o.box),
    cy(0.13, 0.13, 0.42, [0, 1.18, 0], o.box, { rot: [Math.PI / 2, 0, 0] }),
    bx(0.02, 0.2, 0.04, [0.15, 1.26, 0.1], o.post),
    bx(0.02, 0.09, 0.14, [0.15, 1.33, 0.16], o.flag),
    bx(0.18, 0.04, 0.18, [0, 0.02, 0], o.post)
  ]);
}

export function signpost(o: { wood: string; sign: string; arrows?: number }): ModelSpec {
  const n = o.arrows ?? 2;
  const parts: Primitive[] = [cy(0.05, 0.06, 1.6, [0, 0.8, 0], o.wood), sp(0.07, [0, 1.62, 0], o.wood)];
  for (let i = 0; i < n; i++) {
    const y = 1.35 - i * 0.28;
    const dir = i % 2 ? -1 : 1;
    parts.push(rb(0.6, 0.18, 0.04, [dir * 0.22, y, 0.06], o.sign, { rot: [0, 0, dir * 0.05] }));
    parts.push(cn(0.1, 0.12, [dir * 0.56, y, 0.06], o.sign, { rot: [0, 0, -dir * Math.PI / 2] }));
  }
  return model(parts);
}

export function planter(o: { box: string; soil: string; leaf: string; bloom: string }): ModelSpec {
  return model(
    [
      rb(1.6, 0.4, 0.6, [0, 0.2, 0], o.box),
      bx(1.5, 0.04, 0.5, [0, 0.39, 0], o.soil),
      sp(0.16, [-0.55, 0.5, 0], o.leaf),
      sp(0.16, [-0.18, 0.52, 0.05], o.leaf),
      sp(0.16, [0.2, 0.5, -0.04], o.leaf),
      sp(0.16, [0.56, 0.51, 0.03], o.leaf),
      sp(0.07, [-0.5, 0.64, 0.1], o.bloom),
      sp(0.07, [-0.12, 0.66, 0.1], o.bloom),
      sp(0.07, [0.24, 0.64, 0.08], o.bloom),
      sp(0.07, [0.6, 0.65, 0.1], o.bloom)
    ],
    [2, 1]
  );
}

export function rug(o: { color: string; accent: string; round?: boolean; large?: boolean }): ModelSpec {
  const s = o.large ? 1.9 : 1.4;
  if (o.round) {
    return model(
      [cy(s / 2, s / 2, 0.02, [0, 0.01, 0], o.color), cy(s * 0.34, s * 0.34, 0.025, [0, 0.012, 0], o.accent), cy(s * 0.16, s * 0.16, 0.03, [0, 0.015, 0], o.color)],
      [2, 2]
    );
  }
  return model(
    [bx(s, 0.02, s * 0.7, [0, 0.01, 0], o.color), bx(s * 0.8, 0.025, s * 0.08, [0, 0.012, s * 0.2], o.accent), bx(s * 0.8, 0.025, s * 0.08, [0, 0.012, -s * 0.2], o.accent), bx(s * 0.3, 0.03, s * 0.3, [0, 0.015, 0], o.accent, { rot: [0, Math.PI / 4, 0] })],
    [2, o.large ? 2 : 1]
  );
}

/** Standing wall piece (screen, panel, painting easel); footprint 1×1 or 2×1. */
export function wallPanel(o: { frame: string; face: string; accent: string; w?: number; h?: number; arch?: boolean }): ModelSpec {
  const w = o.w ?? 1;
  const h = o.h ?? 1.5;
  const parts: Primitive[] = [
    bx(w, h, 0.1, [0, h / 2 + 0.05, 0], o.frame),
    bx(w - 0.14, h - 0.2, 0.11, [0, h / 2 + 0.05, 0], o.face),
    bx(0.14, 0.05, 0.4, [w / 2 - 0.1, 0.025, 0], o.frame),
    bx(0.14, 0.05, 0.4, [-w / 2 + 0.1, 0.025, 0], o.frame),
    sp(w * 0.16, [0, h * 0.62, 0.06], o.accent, { scale: [1, 1, 0.3] })
  ];
  if (o.arch) parts.push(cy(w / 2, w / 2, 0.1, [0, h + 0.05, 0], o.frame, { rot: [Math.PI / 2, 0, 0] }));
  return model(parts, [Math.max(1, Math.round(w)), 1]);
}
