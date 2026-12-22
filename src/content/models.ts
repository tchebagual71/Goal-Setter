/**
 * Primitive shorthands for procedural ModelSpecs (whole pieces are in builders.ts, details in craft.ts). OWNER: content agent.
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
