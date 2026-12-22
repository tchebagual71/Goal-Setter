/**
 * Building blocks for the furnishing sets. OWNER: progression (interiors).
 *
 * A furnishing is a normal `ItemDef` plus a little placement metadata that core's ItemDef has no field for:
 * which set it belongs to, how it is browsed, and how it sits in a room (on the floor, as a rug, on a wall,
 * or small enough to stand on a table).
 *
 * Model conventions (meters, y up, front = +Z):
 *  - floor pieces and rugs stand on y = 0, centered on their footprint;
 *  - wall pieces are centered on the origin with their back plane at z = 0 and grow toward +Z.
 */
import type { ItemCategory, ItemDef, ModelSpec, Primitive, Rarity } from '../../core/types';
import { bx, cy, model } from '../models';
import { placeable, type Source } from './make';

/** How the shop and catalog group placeable things. */
export const FURNISH_KINDS = ['seating', 'tables', 'beds', 'storage', 'rugs', 'plants', 'lamps', 'kitchen', 'bath', 'hobby', 'wall', 'garden', 'decor'] as const;
export type FurnishKind = (typeof FURNISH_KINDS)[number];

/** `floor`: solid piece. `rug`: flat, walkable, other things stand on it. `wall`: hangs on a room wall. `small`: floor or tabletop. */
export type FurnishMount = 'floor' | 'rug' | 'wall' | 'small';

export interface FurnishMeta {
  kind: FurnishKind;
  mount: FurnishMount;
  /** Height of a clear top that small pieces can stand on. */
  top?: number;
  /** Wall pieces taller than one row fill both rows of the wall. */
  tall?: boolean;
  setId?: string;
}

export interface FurnishOpts extends Partial<Omit<FurnishMeta, 'kind' | 'setId'>> {
  /** Footprint in cells (default 1×1). Wall pieces use [width, 1]. */
  fp?: [number, number];
  src?: Source[];
}

export type FurnishRow = [
  id: string,
  name: string,
  kind: FurnishKind,
  rarity: Rarity,
  price: number,
  stars: number,
  desc: string,
  parts: Primitive[],
  opts?: FurnishOpts
];

export const FURNISH_META = new Map<string, FurnishMeta>();

/** Turn the rows of one set into items, recording their placement metadata. */
export function furnishSet(setId: string, rows: FurnishRow[]): ItemDef[] {
  return rows.map(([id, name, kind, rarity, price, stars, desc, parts, o = {}]) => {
    const category = id.slice(0, id.indexOf('_')) as ItemCategory;
    const mount: FurnishMount = o.mount ?? (category === 'wall' ? 'wall' : 'floor');
    const meta: FurnishMeta = { kind, mount, setId };
    if (o.top !== undefined) meta.top = o.top;
    if (o.tall) meta.tall = true;
    FURNISH_META.set(id, meta);
    const spec: ModelSpec = model(parts, o.fp ?? [1, 1]);
    return placeable(category, { id, name, rarity, price, stars, sources: o.src ?? ['shop'], desc, model: spec });
  });
}

export const QUARTER = Math.PI / 2;

/** A flat rectangle lying on the floor; `layer` stacks patterns without flicker. */
export const mat = (w: number, d: number, x: number, z: number, color: string, layer = 0, turn = 0): Primitive => {
  const h = 0.018 + layer * 0.007;
  return bx(w, h, d, [x, h / 2, z], color, turn ? { rot: [0, turn, 0] } : undefined);
};
/** A flat disc lying on the floor. */
export const disc = (r: number, x: number, z: number, color: string, layer = 0, squash?: [number, number]): Primitive => {
  const h = 0.018 + layer * 0.007;
  return cy(r, r, h, [x, h / 2, z], color, squash ? { scale: [squash[0], 1, squash[1]] } : undefined);
};
/** A disc facing the room (for clocks, plates and plaques on a wall). */
export const face = (r: number, depth: number, x: number, y: number, z: number, color: string): Primitive => cy(r, r, depth, [x, y, z], color, { rot: [QUARTER, 0, 0] });
