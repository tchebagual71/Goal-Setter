/**
 * The player's home as a world location (pure geometry, no three.js).
 *
 * Outside: a plot on Sprout Cove (`layout.home`), door facing +Z (toward the camera).
 * Inside: its own little coordinate space — the room's cells come from progression's `homeRoomArea`;
 * the door sits in the middle of the front (+Z) edge and the camera looks in over a low front curb.
 */
import type { IslandLayout, Vec2 } from '../core/types';
import { resolveCircle, type Obstacle } from './collision';
import { PLAYER_RADIUS, type Rect } from './gen/shape';

/** Half-size of the cottage footprint on the island (x, z). */
export const HOME_HALF_W = 1.9;
export const HOME_HALF_D = 1.6;
/** Circle that keeps walkers out of the building once it has a foundation. */
export const HOME_OBSTACLE_RADIUS = 2.0;
/** How far in front of the plot center the player stands to use the door. */
export const HOME_DOOR_DISTANCE = 2.55;
/** Action-button range around the door spot / the plot. */
export const NEAR_HOME_DOOR = 1.5;
export const NEAR_HOME_PLOT = 3.3;

/** Where the player stands to enter (and re-appears when stepping out). */
export function homeDoorFront(home: Vec2): Vec2 {
  return { x: home.x, z: home.z + HOME_DOOR_DISTANCE };
}

/** The sign stands to the right of the path, in front of the plot. */
export function homeSignSpot(home: Vec2): Vec2 {
  return { x: home.x + 2.25, z: home.z + 2.15 };
}

/* ---------------- interior ---------------- */

export const HOME_WALL_HEIGHT = 2.5;
export const HOME_WALL_THICKNESS = 0.24;
/** The door is centered between cells x = −1 and x = 0, on the front edge. */
export const HOME_DOOR_X = -0.5;
export const HOME_DOOR_HALF_WIDTH = 0.75;
/** Just inside the door: where the player appears, and where "Go outside" is offered. */
export const HOME_ENTRY: Vec2 = { x: HOME_DOOR_X, z: -0.35 };
export const HOME_MAT: Vec2 = { x: HOME_DOOR_X, z: 0.12 };
export const NEAR_HOME_EXIT = 1.15;

/** World-space floor rectangle of a room (cell edges). */
export function homeFloorRect(area: IslandLayout['decorArea']): Rect {
  return { minX: area.minX - 0.5, maxX: area.maxX + 0.5, minZ: area.minZ - 0.5, maxZ: area.maxZ + 0.5 };
}

export function insideHomeFloor(area: IslandLayout['decorArea'], x: number, z: number, margin = 0): boolean {
  const r = homeFloorRect(area);
  return x >= r.minX + margin && x <= r.maxX - margin && z >= r.minZ + margin && z <= r.maxZ - margin;
}

export function clampToHomeFloor(area: IslandLayout['decorArea'], x: number, z: number, margin = PLAYER_RADIUS): Vec2 {
  const r = homeFloorRect(area);
  return { x: Math.min(r.maxX - margin, Math.max(r.minX + margin, x)), z: Math.min(r.maxZ - margin, Math.max(r.minZ + margin, z)) };
}

/** Move a walker inside the room: slide along the walls and around placed furniture. Pure. */
export function stepInHome(
  area: IslandLayout['decorArea'],
  obstacles: readonly Obstacle[],
  x: number,
  z: number,
  dx: number,
  dz: number,
  radius = PLAYER_RADIUS
): { x: number; z: number; blocked: boolean } {
  const r = resolveCircle(x + dx, z + dz, radius, obstacles);
  const c = clampToHomeFloor(area, r.x, r.z, radius);
  // Furniture pushed us into a wall (or the reverse): resolve once more, then let the walls win.
  const again = resolveCircle(c.x, c.z, radius, obstacles, 2);
  const out = clampToHomeFloor(area, again.x, again.z, radius);
  const blocked = r.hit || Math.abs(out.x - (x + dx)) > 1e-4 || Math.abs(out.z - (z + dz)) > 1e-4;
  return { x: out.x, z: out.z, blocked };
}

/** Did a tap land on the doormat / doorway (the way out)? */
export function isHomeExitTap(x: number, z: number): boolean {
  return Math.abs(x - HOME_DOOR_X) <= HOME_DOOR_HALF_WIDTH + 0.25 && z >= -0.2;
}

const HALF_FOV_TAN = Math.tan((16 * Math.PI) / 180);

/** Farthest useful camera distance indoors: the whole room just fits the screen (width, and depth on wide screens). */
export function homeCameraFit(area: IslandLayout['decorArea'], aspect: number): number {
  const r = homeFloorRect(area);
  const byWidth = (r.maxX - r.minX + 1.4) / (2 * HALF_FOV_TAN * Math.max(0.35, aspect));
  const byDepth = (r.maxZ - r.minZ + 3) * 1.34;
  return Math.max(12, aspect >= 1 ? Math.max(byDepth, Math.min(byWidth, byDepth * 1.25)) : Math.max(byWidth, byDepth));
}

/** Camera look-at point indoors: follows the player but stays on the room instead of drifting into the dark around it. */
export function homeCameraTarget(area: IslandLayout['decorArea'], px: number, pz: number, distance: number, aspect: number): { x: number; z: number } {
  const r = homeFloorRect(area);
  const cx = (r.minX + r.maxX) / 2;
  const cz = (r.minZ + r.maxZ) / 2;
  const seenHalfW = distance * HALF_FOV_TAN * Math.max(0.35, aspect) - 0.7;
  const seenHalfD = distance * HALF_FOV_TAN * 1.1 - 1.2;
  const slackX = Math.max(0, (r.maxX - r.minX) / 2 - seenHalfW);
  const slackZ = Math.max(0, (r.maxZ - r.minZ) / 2 - seenHalfD);
  return {
    x: Math.min(cx + slackX, Math.max(cx - slackX, px)),
    z: Math.min(cz + slackZ + 0.4, Math.max(cz - slackZ - 0.6, pz))
  };
}
