/** Pure decor placement geometry: rotated footprints on the 1 m grid and validity checks. */
import type { IslandLayout, PlacedItem } from '../core/types';

export type Rot = 0 | 1 | 2 | 3;
export interface Cell {
  x: number;
  z: number;
}

export function rotatedFootprint(footprint: readonly [number, number] | readonly number[], rot: Rot): [number, number] {
  const w = Math.max(1, Math.round(footprint[0] ?? 1));
  const d = Math.max(1, Math.round(footprint[1] ?? 1));
  return rot % 2 === 1 ? [d, w] : [w, d];
}

/** Cells covered by a footprint anchored at integer cell (x, z). Anchor is the (lower-)middle cell. */
export function footprintCells(footprint: readonly [number, number] | readonly number[], x: number, z: number, rot: Rot): Cell[] {
  const [w, d] = rotatedFootprint(footprint, rot);
  const sx = x - Math.floor((w - 1) / 2);
  const sz = z - Math.floor((d - 1) / 2);
  const out: Cell[] = [];
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) out.push({ x: sx + i, z: sz + j });
  return out;
}

/** World-space center of a footprint (the model origin). */
export function footprintCenter(footprint: readonly [number, number] | readonly number[], x: number, z: number, rot: Rot): Cell {
  const [w, d] = rotatedFootprint(footprint, rot);
  return { x: x - Math.floor((w - 1) / 2) + (w - 1) / 2, z: z - Math.floor((d - 1) / 2) + (d - 1) / 2 };
}

export const cellKey = (x: number, z: number): string => `${x},${z}`;

export function snap(v: number): number {
  return Math.round(v);
}

export interface PlacementCheck {
  footprint: readonly [number, number] | readonly number[];
  x: number;
  z: number;
  rot: Rot;
  decorArea: IslandLayout['decorArea'];
  /** Cells occupied by other placed items. */
  occupied: ReadonlySet<string>;
  /** World walkability probe (land, not water, not blocked by props). */
  walkable: (x: number, z: number) => boolean;
  /** Cells the item being moved currently covers (its own obstacle must not block it). */
  selfCells?: ReadonlySet<string>;
}

/**
 * 'wrongPlace': indoor piece in the garden (or the reverse); 'doorway': would block the home's door.
 * Wall pieces add: 'needsWall' (not against a wall), 'window' (a window or built-in lamp is there) and
 * 'lowWall' (the side wall is too low at that spot).
 */
export type PlacementProblem = 'outside' | 'overlap' | 'blocked' | 'wrongPlace' | 'doorway' | 'needsWall' | 'window' | 'lowWall' | null;

/** A saved placement. `row: 0` = the lower wall row (absent = upper row, and always absent off the walls). */
export type PlacedPiece = PlacedItem & { row?: 0 };

export function placementProblem(c: PlacementCheck): PlacementProblem {
  const cells = footprintCells(c.footprint, c.x, c.z, c.rot);
  const a = c.decorArea;
  for (const cell of cells) {
    if (cell.x < a.minX || cell.x > a.maxX || cell.z < a.minZ || cell.z > a.maxZ) return 'outside';
  }
  for (const cell of cells) if (c.occupied.has(cellKey(cell.x, cell.z))) return 'overlap';
  for (const cell of cells) {
    if (c.selfCells?.has(cellKey(cell.x, cell.z))) continue;
    if (!c.walkable(cell.x, cell.z)) return 'blocked';
  }
  return null;
}

/** Occupied cell set for placements on an island, optionally ignoring one uid. */
export function occupiedCells(placed: readonly PlacedItem[], islandId: string, footprintOf: (itemId: string) => readonly number[] | null, ignoreUid?: string): Set<string> {
  const set = new Set<string>();
  for (const p of placed) {
    if (p.islandId !== islandId || p.uid === ignoreUid) continue;
    const fp = footprintOf(p.itemId) ?? [1, 1];
    for (const c of footprintCells(fp, p.x, p.z, p.rot)) set.add(cellKey(c.x, c.z));
  }
  return set;
}

export function clampToArea(x: number, z: number, area: IslandLayout['decorArea']): Cell {
  return { x: Math.min(area.maxX, Math.max(area.minX, snap(x))), z: Math.min(area.maxZ, Math.max(area.minZ, snap(z))) };
}
