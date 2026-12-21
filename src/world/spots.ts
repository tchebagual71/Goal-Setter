/** Daily tool spots: deterministic per island + day. */
import { hashString, mulberry32, weightedPick } from '../core/rng';
import type { DayKey, IslandId, SpotKind, Vec2 } from '../core/types';
import { getIslandData, type IslandData } from './gen/island';
import { groundWalkable, radiusAt, rectDist, waterlineAt } from './gen/shape';

export interface DailySpot {
  id: string;
  kind: SpotKind;
  /** Where the spot is drawn (fish spots are in the water). */
  x: number;
  z: number;
  /** Where the player stands to use it (walkable). */
  stand: Vec2;
}

export const MAX_SPOTS_PER_DAY = 4;
/**
 * Spots keep this far from every villager home position (`layout.villagerSpots`, where a villager stands when
 * idle and returns to at night), so a spot is never under a villager or hidden inside their talk circle.
 */
export const VILLAGER_CLEARANCE = 2.6;

function nearObstacle(data: IslandData, x: number, z: number, pad: number): boolean {
  for (const o of data.obstacles) if (Math.hypot(x - o.x, z - o.z) < o.r + pad) return true;
  return false;
}

function landOk(data: IslandData, x: number, z: number, taken: readonly Vec2[]): boolean {
  if (!groundWalkable(data, x, z)) return false;
  const { pier } = data;
  const along = (x - pier.x) * pier.dirX + (z - pier.z) * pier.dirZ;
  const across = -(x - pier.x) * pier.dirZ + (z - pier.z) * pier.dirX;
  if (along > -1.5 && along < pier.length + 1 && Math.abs(across) < 2.2) return false;
  if (nearObstacle(data, x, z, 1.0)) return false;
  if (rectDist(data.decorRect, x, z) < 1) return false;
  const L = data.layout;
  for (const p of [L.plaza, L.shop, L.dock, L.playerSpawn]) if (Math.hypot(p.x - x, p.z - z) < 3.2) return false;
  for (const s of L.landmarkSlots) if (Math.hypot(s.x - x, s.z - z) < 3.2) return false;
  for (const v of L.villagerSpots) if (Math.hypot(v.x - x, v.z - z) < VILLAGER_CLEARANCE) return false;
  if (L.home && Math.hypot(L.home.x - x, L.home.z - z) < 4.2) return false;
  for (const t of taken) if (Math.hypot(t.x - x, t.z - z) < 3) return false;
  return true;
}

/** Today's spots for an island (3–4, kinds weighted by biome). */
export function nextSpots(islandId: IslandId, dayKey: DayKey): DailySpot[] {
  const data = getIslandData(islandId);
  const rng = mulberry32(hashString(`${islandId}|${dayKey}|spots`));
  const count = 3 + (rng() < 0.55 ? 1 : 0);
  const spots: DailySpot[] = [];
  const taken: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    const kind = weightedPick(rng, data.rules.spots);
    let made: DailySpot | null = null;
    for (let attempt = 0; attempt < 120 && !made; attempt++) {
      if (kind === 'fish') {
        if (data.pond && rng() < 0.4) {
          const a = rng() * Math.PI * 2;
          const p = data.pond;
          const x = p.x + Math.cos(a) * p.r * 0.45;
          const z = p.z + Math.sin(a) * p.r * 0.45;
          const sx = p.x + Math.cos(a) * (p.r + 0.9);
          const sz = p.z + Math.sin(a) * (p.r + 0.9);
          if (landOk(data, sx, sz, taken)) made = { id: '', kind, x, z, stand: { x: sx, z: sz } };
          continue;
        }
        const th = rng() * Math.PI * 2;
        const wl = waterlineAt(data, th);
        const c = { x: Math.cos(th), z: Math.sin(th) };
        // Stand on the last walkable ground before the water.
        let standR = -1;
        for (let r = radiusAt(data, th) - 0.6; r > radiusAt(data, th) - 6; r -= 0.25) {
          if (groundWalkable(data, c.x * r, c.z * r) && !nearObstacle(data, c.x * r, c.z * r, 0.7)) {
            standR = r;
            break;
          }
        }
        if (standR < 0) continue;
        const sx = c.x * standR;
        const sz = c.z * standR;
        if (!landOk(data, sx, sz, taken)) continue;
        const fr = Math.max(wl + 1.2, standR + 1.8);
        made = { id: '', kind, x: c.x * fr, z: c.z * fr, stand: { x: sx, z: sz } };
      } else {
        let x: number;
        let z: number;
        if (kind === 'bug' && data.flowerPatches.length > 0) {
          const p = data.flowerPatches[Math.floor(rng() * data.flowerPatches.length)];
          const a = rng() * Math.PI * 2;
          x = p.x + Math.cos(a) * (1 + rng() * 2.5);
          z = p.z + Math.sin(a) * (1 + rng() * 2.5);
        } else {
          const th = rng() * Math.PI * 2;
          const rr = Math.sqrt(rng()) * radiusAt(data, th) * 0.85;
          x = Math.cos(th) * rr;
          z = Math.sin(th) * rr;
        }
        if (landOk(data, x, z, taken)) made = { id: '', kind, x, z, stand: { x, z } };
      }
    }
    if (made) {
      made.id = `${islandId}:${dayKey}:${i}`;
      spots.push(made);
      taken.push(made.stand, { x: made.x, z: made.z });
    }
  }
  return spots.slice(0, MAX_SPOTS_PER_DAY);
}
