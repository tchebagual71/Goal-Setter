/**
 * The chart of the Tidy Isles: where each island lies relative to the others, and so which way the player's
 * other islands appear on the horizon. Pure. The positions match the hand-drawn travel map (percent of a square
 * map, north at the top), so the world and the map agree.
 */
import { ISLAND_IDS, type IslandId } from '../core/types';

export const CHART: Record<IslandId, { x: number; y: number }> = {
  'sprout-cove': { x: 18, y: 84 },
  'blossom-key': { x: 50, y: 76 },
  'pebble-shoals': { x: 82, y: 84 },
  'mossy-hollow': { x: 80, y: 52 },
  'lantern-bay': { x: 46, y: 46 },
  'frostberry-isle': { x: 15, y: 46 },
  'ember-mesa': { x: 26, y: 15 },
  'starfall-atoll': { x: 70, y: 16 }
};

export interface NeighbourSpot {
  id: IslandId;
  /** World position of the miniature, on the sea around the current island (x east, z south). */
  x: number;
  z: number;
  /** Size of the miniature relative to a real island. */
  scale: number;
  /** Charted (the player's own, in colour) or the next island still to chart (a pale outline in the haze). */
  charted: boolean;
}

/** Nearest a miniature stands to the island's centre: beyond the animated sea, inside the far haze. */
export const NEIGHBOUR_NEAR = 40;
const NEIGHBOUR_SPREAD = 0.14;
/** Miniatures closer together than this (radians, seen from the island) are pushed apart in depth. */
const MIN_ANGLE = 0.34;

/**
 * Where the other islands appear around `current`: every charted island in its true direction, plus the next
 * uncharted one (if any) as a hint of what more stars will reveal. Distances are compressed (a diorama, not a
 * survey), and two islands in nearly the same direction are staggered so neither hides the other.
 */
export function neighbourSpots(current: IslandId, charted: readonly IslandId[], next: IslandId | null): NeighbourSpot[] {
  const from = CHART[current];
  const ids = ISLAND_IDS.filter((id) => id !== current && (charted.includes(id) || id === next));
  const raw = ids.map((id) => {
    const dx = CHART[id].x - from.x;
    const dz = CHART[id].y - from.y;
    return { id, angle: Math.atan2(dz, dx), far: Math.hypot(dx, dz) };
  });
  raw.sort((a, b) => a.far - b.far);
  const placed: { angle: number; dist: number }[] = [];
  return raw.map((n) => {
    let dist = NEIGHBOUR_NEAR + n.far * NEIGHBOUR_SPREAD;
    for (const p of placed) {
      const gap = Math.abs(Math.atan2(Math.sin(n.angle - p.angle), Math.cos(n.angle - p.angle)));
      if (gap < MIN_ANGLE && dist < p.dist + 13) dist = p.dist + 13;
    }
    placed.push({ angle: n.angle, dist });
    return { id: n.id, x: Math.cos(n.angle) * dist, z: Math.sin(n.angle) * dist, scale: 0.45, charted: n.id !== next || charted.includes(n.id) };
  });
}
