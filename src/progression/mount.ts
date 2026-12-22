/**
 * How a piece sits in a place: standing on the floor, lying flat as a rug (or path), hanging on a wall, or
 * small enough to stand on a table. Derived once per item from its metadata, category and model size.
 */
import { furnishMeta, hungWithout, isStandingWall, surfaceTopOf, type FurnishKind, type FurnishMount } from '../content/items/furnish';
import type { ItemDef, ModelSpec, PlaceId, Primitive } from '../core/types';

export type Mount = FurnishMount;

export interface Bounds {
  min: [number, number, number];
  max: [number, number, number];
}

/** Half extents of a primitive before its own rotation and scale. */
export function primitiveHalfExtents(p: Primitive): [number, number, number] {
  const s = p.size;
  switch (p.shape) {
    case 'box':
    case 'roundedBox':
      return [(s[0] ?? 1) / 2, (s[1] ?? 1) / 2, (s[2] ?? 1) / 2];
    case 'cylinder': {
      const r = Math.max(s[0] ?? 0.5, s[1] ?? s[0] ?? 0.5);
      return [r, (s[2] ?? 1) / 2, r];
    }
    case 'cone':
      return [s[0] ?? 0.5, (s[1] ?? 1) / 2, s[0] ?? 0.5];
    case 'torus': {
      const R = (s[0] ?? 0.5) + (s[1] ?? 0.15);
      return [R, R, s[1] ?? 0.15];
    }
    case 'capsule': {
      const r = s[0] ?? 0.3;
      return [r, (s[1] ?? 0.6) / 2 + r, r];
    }
    default: {
      const r = s[0] ?? 0.5;
      return [r, r, r];
    }
  }
}

/** Axis-aligned bounds of a model (a close, slightly generous fit for turned parts). */
export function modelBounds(parts: readonly Primitive[]): Bounds {
  const b: Bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const p of parts) {
    const h = primitiveHalfExtents(p);
    const sc = p.scale ?? [1, 1, 1];
    const [x, y, z] = p.rotation ?? [0, 0, 0];
    const a = Math.cos(x), s = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
    // three.js 'XYZ' Euler, row-major.
    const m = [c * e, -c * f, d, a * f + s * e * d, a * e - s * f * d, -s * c, s * f - a * e * d, s * e + a * f * d, a * c];
    const pos = p.position ?? [0, 0, 0];
    for (let r = 0; r < 3; r++) {
      let ext = 0;
      for (let k = 0; k < 3; k++) ext += Math.abs(m[r * 3 + k]) * h[k] * Math.abs(sc[k]);
      b.min[r] = Math.min(b.min[r], pos[r] - ext);
      b.max[r] = Math.max(b.max[r], pos[r] + ext);
    }
  }
  return b;
}

export interface PieceInfo {
  mount: Mount;
  kind: FurnishKind;
  /** Clear top height for small pieces, or null. */
  top: number | null;
  /** Fills both rows of the wall. */
  tall: boolean;
  setId: string | null;
}

const SMALL = { w: 0.56, h: 0.8 };
const infoCache = new WeakMap<ItemDef, PieceInfo>();
const SEAT = /chair|sofa|stool|bench|seat|lounger|throne|cushion|beanbag|pouf|daybed/;
const TABLE = /table|desk|vanity|counter/;

function derivedKind(item: ItemDef): FurnishKind {
  const id = item.id;
  if (item.category === 'plant') return 'plants';
  if (item.category === 'lighting') return 'lamps';
  if (item.category === 'outdoor') return 'garden';
  if (item.category === 'wall') return isStandingWall(id) ? 'garden' : 'wall';
  if (item.category !== 'furniture') return /_rug/.test(id) ? 'rugs' : 'decor';
  if (/_bed|cot$/.test(id)) return 'beds';
  if (/kitchen|stove|fridge|cocoa/.test(id)) return 'kitchen';
  if (/piano|music|gramophone|globe|rocking_horse/.test(id)) return 'hobby';
  if (SEAT.test(id)) return 'seating';
  if (TABLE.test(id)) return 'tables';
  return 'storage';
}

export function pieceInfo(item: ItemDef): PieceInfo {
  const hit = infoCache.get(item);
  if (hit) return hit;
  const meta = furnishMeta(item.id);
  let mount: Mount = 'floor';
  if (meta) mount = meta.mount;
  else if (item.category === 'wall') mount = isStandingWall(item.id) ? 'floor' : 'wall';
  else if (item.model && item.category !== 'furniture' && item.category !== 'outdoor') {
    const b = modelBounds(item.model.parts);
    const w = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]);
    const [fw, fd] = item.model.footprint;
    if (b.max[1] <= 0.12 && item.category === 'decor') mount = 'rug';
    else if (fw === 1 && fd === 1 && w <= SMALL.w && b.max[1] <= SMALL.h) mount = 'small';
  }
  const info: PieceInfo = {
    mount,
    kind: meta?.kind ?? derivedKind(item),
    top: surfaceTopOf(item.id) ?? null,
    // Older panels are tall boards; the new wall pieces say so themselves.
    tall: meta ? !!meta.tall : mount === 'wall',
    setId: meta?.setId ?? null
  };
  infoCache.set(item, info);
  return info;
}

/** Older wall panels still stand on their feet in a garden; walls exist only at home. */
export function mountIn(item: ItemDef | undefined, place: PlaceId): Mount {
  if (!item) return 'floor';
  const m = pieceInfo(item).mount;
  return m === 'wall' && place !== 'home' ? 'floor' : m;
}

/* ---------------- hanging older panels ---------------- */

export const TALL_HEIGHT = 1.0;
const hungCache = new WeakMap<ModelSpec, { spec: ModelSpec; scale: [number, number, number]; offset: [number, number, number] }>();

/** The model to draw on a wall, plus the scale and offset that center it on its slot with its back to the wall. */
export function hungModel(item: ItemDef & { model: ModelSpec }): { spec: ModelSpec; scale: [number, number, number]; offset: [number, number, number] } {
  const hit = hungCache.get(item.model);
  if (hit) return hit;
  let out: { spec: ModelSpec; scale: [number, number, number]; offset: [number, number, number] };
  if (furnishMeta(item.id)) out = { spec: item.model, scale: [1, 1, 1], offset: [0, 0, 0] };
  else {
    const skip = hungWithout(item.id);
    const parts = item.model.parts.filter((_, i) => !skip.includes(i));
    const b = modelBounds(parts);
    const w = b.max[0] - b.min[0], h = b.max[1] - b.min[1], d = b.max[2] - b.min[2];
    const k = Math.min(1, (item.model.footprint[0] - 0.1) / w, TALL_HEIGHT / h);
    const kz = Math.min(k, 0.2 / d);
    out = {
      spec: { parts, footprint: item.model.footprint },
      scale: [k, k, kz],
      offset: [(-k * (b.min[0] + b.max[0])) / 2, (-k * (b.min[1] + b.max[1])) / 2, -kz * b.min[2]]
    };
  }
  hungCache.set(item.model, out);
  return out;
}
