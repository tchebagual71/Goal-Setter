/**
 * Circle obstacles (static props/structures + dynamically registered decor, landmarks…) and movement resolution.
 * Pure helpers + a small per-island spatial index.
 */
import type { IslandId, PlaceId } from '../core/types';
import { getIslandData } from './gen/island';
import { groundWalkable, PLAYER_RADIUS, type IslandShape } from './gen/shape';

export interface Obstacle {
  x: number;
  z: number;
  r: number;
}

/** Push a circle (x,z,radius) out of overlapping obstacles. Returns the corrected position. */
export function resolveCircle(x: number, z: number, radius: number, obstacles: readonly Obstacle[], iterations = 3): { x: number; z: number; hit: boolean } {
  let hit = false;
  for (let it = 0; it < iterations; it++) {
    let moved = false;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const dx = x - o.x;
      const dz = z - o.z;
      const min = o.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2);
      if (d < 1e-6) {
        x = o.x + min;
      } else {
        const push = (min - d) / d;
        x += dx * push;
        z += dz * push;
      }
      hit = true;
      moved = true;
    }
    if (!moved) break;
  }
  return { x, z, hit };
}

/** Uniform-grid spatial hash for circle obstacles. */
export class ObstacleIndex {
  private cells = new Map<number, Obstacle[]>();
  private readonly size: number;
  constructor(cellSize = 4) {
    this.size = cellSize;
  }
  private key(cx: number, cz: number): number {
    return (cx + 512) * 1024 + (cz + 512);
  }
  add(o: Obstacle): void {
    const s = this.size;
    const x0 = Math.floor((o.x - o.r) / s);
    const x1 = Math.floor((o.x + o.r) / s);
    const z0 = Math.floor((o.z - o.r) / s);
    const z1 = Math.floor((o.z + o.r) / s);
    for (let cx = x0; cx <= x1; cx++)
      for (let cz = z0; cz <= z1; cz++) {
        const k = this.key(cx, cz);
        let list = this.cells.get(k);
        if (!list) {
          list = [];
          this.cells.set(k, list);
        }
        list.push(o);
      }
  }
  /** Obstacles whose cells overlap the query circle (may include a few extra). */
  query(x: number, z: number, r: number, out: Obstacle[] = []): Obstacle[] {
    out.length = 0;
    const s = this.size;
    const x0 = Math.floor((x - r) / s);
    const x1 = Math.floor((x + r) / s);
    const z0 = Math.floor((z - r) / s);
    const z1 = Math.floor((z + r) / s);
    for (let cx = x0; cx <= x1; cx++)
      for (let cz = z0; cz <= z1; cz++) {
        const list = this.cells.get(this.key(cx, cz));
        if (!list) continue;
        for (const o of list) if (!out.includes(o)) out.push(o);
      }
    return out;
  }
}

/* ---------------- registry ---------------- */

interface Registered extends Obstacle {
  islandId: PlaceId;
}
const dynamic = new Map<string, Registered>();
const indexCache = new Map<PlaceId, ObstacleIndex>();

/** `islandId` may also be 'home': obstacles inside the player's home (its own coordinate space). */
export function registerObstacle(id: string, islandId: PlaceId, x: number, z: number, radius: number): void {
  const prev = dynamic.get(id);
  dynamic.set(id, { islandId, x, z, r: Math.max(0, radius) });
  indexCache.delete(islandId);
  if (prev && prev.islandId !== islandId) indexCache.delete(prev.islandId);
}

export function unregisterObstacle(id: string): void {
  const prev = dynamic.get(id);
  if (!prev) return;
  dynamic.delete(id);
  indexCache.delete(prev.islandId);
}

export function obstacleIndex(islandId: PlaceId): ObstacleIndex {
  let idx = indexCache.get(islandId);
  if (!idx) {
    idx = new ObstacleIndex(4);
    if (islandId !== 'home') for (const o of getIslandData(islandId).obstacles) idx.add(o);
    for (const o of dynamic.values()) if (o.islandId === islandId && o.r > 0) idx.add(o);
    indexCache.set(islandId, idx);
  }
  return idx;
}

const scratch: Obstacle[] = [];

/** True if (x,z) lies inside any obstacle (optionally inflated by `pad`). */
export function insideObstacle(islandId: PlaceId, x: number, z: number, pad = 0): boolean {
  const list = obstacleIndex(islandId).query(x, z, pad + 0.1, scratch);
  for (const o of list) if (Math.hypot(x - o.x, z - o.z) < o.r + pad) return true;
  return false;
}

/**
 * Move a walker of `radius` by (dx,dz): resolves obstacle overlap and slides along the island boundary.
 * Pure given the shape and obstacle list.
 */
export function stepMovement(
  shape: IslandShape,
  obstacles: readonly Obstacle[],
  x: number,
  z: number,
  dx: number,
  dz: number,
  radius = PLAYER_RADIUS
): { x: number; z: number; blocked: boolean } {
  const tryMove = (tx: number, tz: number) => {
    const r = resolveCircle(tx, tz, radius, obstacles);
    return groundWalkable(shape, r.x, r.z) ? r : null;
  };
  const full = tryMove(x + dx, z + dz);
  if (full) return { x: full.x, z: full.z, blocked: false };
  const sx = Math.abs(dx) > 1e-5 ? tryMove(x + dx, z) : null;
  if (sx) return { x: sx.x, z: sx.z, blocked: true };
  const sz = Math.abs(dz) > 1e-5 ? tryMove(x, z + dz) : null;
  if (sz) return { x: sz.x, z: sz.z, blocked: true };
  // Stuck inside something (e.g. decor placed on top of the player): allow pushing out.
  const here = resolveCircle(x, z, radius, obstacles);
  if (groundWalkable(shape, here.x, here.z)) return { x: here.x, z: here.z, blocked: true };
  return { x, z, blocked: true };
}

/** Move the walker on an island, querying the spatial index. */
export function moveOnIsland(islandId: IslandId, x: number, z: number, dx: number, dz: number, radius = PLAYER_RADIUS) {
  const reach = Math.hypot(dx, dz) + radius + 2.5;
  const list = obstacleIndex(islandId).query(x, z, reach, []);
  return stepMovement(getIslandData(islandId), list, x, z, dx, dz, radius);
}
