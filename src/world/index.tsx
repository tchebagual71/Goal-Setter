/** World public API (see docs/CONTRACTS.md §4.2). OWNER: world agent. */
// First, and before anything that reaches another module: `lighting` is pure, and modules that import the world
// barrel while it is still loading (avatar's studio lights) read it at once.
export { lightingAt } from './lighting';
import type { IslandId, IslandLayout } from '../core/types';
import { getIslandData } from './gen/island';
import { groundWalkable, terrainHeight } from './gen/shape';
import { insideObstacle } from './collision';

export {
  playerRuntime,
  useWorld,
  setNearby,
  triggerInteract,
  walkTo,
  travelTo,
  initWorld,
  enterHome,
  exitHome,
  setZoomLevel,
  cycleZoom,
  type ZoomLevel,
  type NearbyTarget,
  type WorldState,
  type DailySpot
} from './store';
export { registerObstacle, unregisterObstacle } from './collision';
export { getClock, useGameClock } from './clock';
export { ZOOM_NAMES } from './zoom';
export { HOME_ISLAND } from './gen/island';
export { homeDoorFront } from './home';
export { TravelOverlay } from './TravelOverlay';
export { WorldScene } from './scene/WorldScene';
export { BlobShadow } from './scene/Helpers';

/** Deterministic, cached island layout. */
export function getIslandLayout(id: IslandId): IslandLayout {
  return getIslandData(id).layout;
}

/** Ground height (meters) including the dock pier. Water surface is y = 0. */
export function heightAt(id: IslandId, x: number, z: number): number {
  return terrainHeight(getIslandData(id), x, z);
}

/** Land you can stand on (inside the shore, not in the pond) and not blocked by an obstacle. */
export function isWalkable(id: IslandId, x: number, z: number): boolean {
  return groundWalkable(getIslandData(id), x, z) && !insideObstacle(id, x, z);
}
// Island growth and the archipelago chart: what the player's stars have grown, for UI that wants to name it.
export { GROWTH_MAX, GROWTH_NAMES, growthLevel, growthProgress, type GrowthLevel, type GrowthProgress } from './growth';
export { islandGrowth, useGrowthLevel } from './scene/growthHooks';
export { CHART as ARCHIPELAGO_CHART } from './archipelago';
