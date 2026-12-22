/**
 * Wall slots of the home. A wall piece is stored like any other placement: `rot` says which wall it faces away
 * from (0 = back wall, 1 = left, 3 = right) and (x, z) is the room cell right in front of its middle, so saves
 * stay plain grid data. Each stretch of wall has two rows; `row: 0` (the lower one) is stored, the upper is implied.
 *
 * The numbers mirror the room built in src/world/scene/HomeInterior.tsx (wall steps, windows, built-in lamps).
 */
import type { IslandLayout } from '../core/types';
import { homeRoomArea, homeWindowCount, type HomeRoomLevel } from './home';
import { footprintCells, footprintCenter, type PlacementProblem, type Rot } from './placement';

export type WallSide = 'back' | 'left' | 'right';
export type WallRow = 0 | 1;
type Area = IslandLayout['decorArea'];

export const WALL_HEIGHT = 2.5;
/** Center height of each row, and of tall pieces that fill both. */
export const ROW_Y = [1.25, 1.82] as const;
export const TALL_Y = 1.54;
const HALF_ROW = 0.28;
const HALF_TALL = 0.5;

export const wallSideOf = (rot: Rot): WallSide | null => (rot === 0 ? 'back' : rot === 1 ? 'left' : rot === 3 ? 'right' : null);
export const rotForSide = (side: WallSide): Rot => (side === 'back' ? 0 : side === 'left' ? 1 : 3);

/** Height of the side wall next to row `z` (side walls step down toward the front so the camera sees in). */
export function sideWallHeight(area: Area, z: number): number {
  const depth = area.maxZ - area.minZ + 1;
  const far = z - area.minZ + 1;
  if (far <= depth * 0.45 + 1e-6) return WALL_HEIGHT;
  if (far <= depth * 0.75 + 1e-6) return WALL_HEIGHT * 0.62;
  return WALL_HEIGHT * 0.3;
}

export interface WallPiece {
  footprint: readonly number[];
  x: number;
  z: number;
  rot: Rot;
  row: WallRow;
  tall: boolean;
}

/** Slot keys a wall piece covers, e.g. `back:2:1`. */
export function wallSlots(p: WallPiece): string[] {
  const side = wallSideOf(p.rot);
  if (!side) return [];
  const out: string[] = [];
  for (const c of footprintCells(p.footprint, p.x, p.z, p.rot)) {
    const along = side === 'back' ? c.x : c.z;
    if (p.tall || p.row === 0) out.push(`${side}:${along}:0`);
    if (p.tall || p.row === 1) out.push(`${side}:${along}:1`);
  }
  return out;
}

/** Fixed things on the back wall: [center x, half width, bottom, top]. */
function backWallFixtures(level: HomeRoomLevel): [number, number, number, number][] {
  const a = homeRoomArea(level);
  const left = a.minX - 0.5, right = a.maxX + 0.5, w = right - left, cx = (left + right) / 2;
  const two = homeWindowCount(level) >= 2;
  const windows = two ? [cx - w * 0.24, cx + w * 0.24] : [cx];
  const lamps = two ? [left + 0.8, cx, right - 0.8] : [cx - 1.75, cx + 1.75];
  return [
    ...windows.map((x): [number, number, number, number] => [x, 1.0, 1.0, 2.3]),
    ...lamps.map((x): [number, number, number, number] => [x, 0.13, 1.58, 1.96])
  ];
}

/** Why a wall piece can't hang here (ignoring other pieces), or null. */
export function wallProblem(p: WallPiece, level: HomeRoomLevel): PlacementProblem {
  const area = homeRoomArea(level);
  const side = wallSideOf(p.rot);
  if (!side) return 'needsWall';
  const cells = footprintCells(p.footprint, p.x, p.z, p.rot);
  for (const c of cells) if (c.x < area.minX || c.x > area.maxX || c.z < area.minZ || c.z > area.maxZ) return 'outside';
  const against = side === 'back' ? (c: { z: number }) => c.z === area.minZ : side === 'left' ? (c: { x: number }) => c.x === area.minX : (c: { x: number }) => c.x === area.maxX;
  if (!cells.every((c) => against(c as { x: number; z: number }))) return 'needsWall';
  const y = p.tall ? TALL_Y : ROW_Y[p.row];
  const half = p.tall ? HALF_TALL : HALF_ROW;
  if (side !== 'back') return cells.some((c) => sideWallHeight(area, c.z) < y + half - 0.03) ? 'lowWall' : null;
  const cx = footprintCenter(p.footprint, p.x, p.z, p.rot).x;
  const halfW = cells.length / 2 - 0.12;
  const hit = backWallFixtures(level).some(([fx, fw, y0, y1]) => Math.abs(cx - fx) < halfW + fw && y + half > y0 && y - half < y1);
  return hit ? 'window' : null;
}

/** World transform of a wall piece: center of its slot, on the wall's surface. */
export function wallPose(p: WallPiece, level: HomeRoomLevel): { x: number; y: number; z: number } {
  const area = homeRoomArea(level);
  const c = footprintCenter(p.footprint, p.x, p.z, p.rot);
  const y = p.tall ? TALL_Y : ROW_Y[p.row];
  const side = wallSideOf(p.rot);
  if (side === 'left') return { x: area.minX - 0.49, y, z: c.z };
  if (side === 'right') return { x: area.maxX + 0.49, y, z: c.z };
  return { x: c.x, y, z: area.minZ - 0.49 };
}

/** The wall nearest to a point in the room, as a placement anchor kept inside the wall's length. */
export function nearestWall(x: number, z: number, footprint: readonly number[], level: HomeRoomLevel): { x: number; z: number; rot: Rot } {
  const a = homeRoomArea(level);
  const back = z - a.minZ, left = x - a.minX, right = a.maxX - x;
  const side: WallSide = back <= left && back <= right ? 'back' : left <= right ? 'left' : 'right';
  return onWall(side, side === 'back' ? x : z, footprint, level);
}

/** Anchor for a piece on `side` at position `along` (x on the back wall, z on the side walls), clamped to fit. */
export function onWall(side: WallSide, along: number, footprint: readonly number[], level: HomeRoomLevel): { x: number; z: number; rot: Rot } {
  const a = homeRoomArea(level);
  const w = Math.max(1, Math.round(footprint[0] ?? 1));
  const before = Math.floor((w - 1) / 2);
  const after = w - 1 - before;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi - after, Math.max(lo + before, Math.round(v)));
  if (side === 'back') return { x: clamp(along, a.minX, a.maxX), z: a.minZ, rot: 0 };
  return { x: side === 'left' ? a.minX : a.maxX, z: clamp(along, a.minZ, a.maxZ), rot: rotForSide(side) };
}

/** Every anchor on every wall, for finding a free slot. */
export function wallAnchors(footprint: readonly number[], level: HomeRoomLevel): { x: number; z: number; rot: Rot }[] {
  const a = homeRoomArea(level);
  const seen = new Map<string, { x: number; z: number; rot: Rot }>();
  const add = (p: { x: number; z: number; rot: Rot }) => seen.set(`${p.x},${p.z},${p.rot}`, p);
  for (let x = a.minX; x <= a.maxX; x++) add(onWall('back', x, footprint, level));
  for (let z = a.minZ; z <= a.maxZ; z++) for (const s of ['left', 'right'] as const) add(onWall(s, z, footprint, level));
  return [...seen.values()];
}

/**
 * One step with the nudge arrows: along the wall, around the room's back corners, and between the two rows
 * (up/down on the back wall).
 */
export function nudgeOnWall(p: { x: number; z: number; rot: Rot; row: WallRow }, dx: number, dz: number, footprint: readonly number[], level: HomeRoomLevel): { x: number; z: number; rot: Rot; row: WallRow } {
  const a = homeRoomArea(level);
  const side = wallSideOf(p.rot) ?? 'back';
  if (side === 'back') {
    if (dz !== 0) return { ...p, row: dz < 0 ? 1 : 0 };
    const next = onWall('back', p.x + dx, footprint, level);
    if (next.x !== p.x) return { ...next, row: p.row };
    return { ...onWall(dx < 0 ? 'left' : 'right', a.minZ, footprint, level), row: p.row };
  }
  if (dz !== 0) {
    const next = onWall(side, p.z + dz, footprint, level);
    if (next.z !== p.z || dz > 0) return { ...next, row: p.row };
    return { ...onWall('back', side === 'left' ? a.minX : a.maxX, footprint, level), row: p.row };
  }
  // Toward the room's middle: hop to the back wall. Away from it: nothing beyond the wall.
  const inward = side === 'left' ? dx > 0 : dx < 0;
  return inward ? { ...onWall('back', side === 'left' ? a.minX : a.maxX, footprint, level), row: p.row } : p;
}
