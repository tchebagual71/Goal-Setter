/**
 * Island shape & terrain height field. Pure functions over an `IslandShape` description.
 * Coordinates: island centered at the origin, y up, water surface at y = 0.
 */
import { angleDiff, clamp, evalHarmonics, lerp, smoothstep, type Harmonic } from './noise';

export const WATER_Y = 0;
export const LAND_Y = 1.0;
export const SEA_FLOOR = -2.6;
export const PLAYER_RADIUS = 0.35;

export interface Circle {
  x: number;
  z: number;
  r: number;
}
export interface Plateau extends Circle {
  h: number;
}
/** World-space axis-aligned rectangle (meters). */
export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
/** Walkable pier: starts at (x,z) on the beach and runs `length` meters along (dirX,dirZ). */
export interface Pier {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  length: number;
  halfWidth: number;
  deckY: number;
}
export interface Segment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

export interface IslandShape {
  baseR: number;
  shapeH: Harmonic[];
  beachH: Harmonic[];
  beachBias: number;
  dockAngle: number;
  pond: Circle | null;
  plateaus: Plateau[];
  /** Areas flattened (no bumps/plateaus): plaza, slots, spots, structures. */
  flats: Circle[];
  flatRects: Rect[];
  pier: Pier;
  noise: (x: number, z: number) => number;
}

export function radiusAt(s: IslandShape, theta: number): number {
  return s.baseR * (1 + evalHarmonics(s.shapeH, theta));
}

/** 0 = rocky cliff shore, 1 = wide sandy beach. */
export function beachAt(s: IslandShape, theta: number): number {
  const b = clamp(0.5 + evalHarmonics(s.beachH, theta) + s.beachBias, 0, 1);
  const dockBoost = 1 - smoothstep(0.35, 0.75, Math.abs(angleDiff(theta, s.dockAngle)));
  return Math.max(b, dockBoost);
}

export function sandWidth(b: number): number {
  return 1.2 + 3.0 * b;
}
function edgeHeight(b: number): number {
  return lerp(LAND_Y, 0.06, b);
}
function underwaterFall(b: number): number {
  return lerp(0.9, 6, b);
}

/** Radius where the flat interior ends and the shore slope begins. */
export function innerAt(s: IslandShape, theta: number): number {
  return radiusAt(s, theta) - sandWidth(beachAt(s, theta));
}

function invSmoothstep(y: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 18; i++) {
    const m = (lo + hi) / 2;
    if (m * m * (3 - 2 * m) < y) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

/** Distance from the center where the shore crosses the water surface. */
export function waterlineAt(s: IslandShape, theta: number): number {
  const b = beachAt(s, theta);
  const eh = edgeHeight(b);
  const t = invSmoothstep(eh / (eh - SEA_FLOOR));
  return radiusAt(s, theta) + underwaterFall(b) * t;
}

export function rectDist(r: Rect, x: number, z: number): number {
  const dx = Math.max(r.minX - x, 0, x - r.maxX);
  const dz = Math.max(r.minZ - z, 0, z - r.maxZ);
  return Math.hypot(dx, dz);
}

export function segDist(sg: Segment, x: number, z: number): number {
  const vx = sg.bx - sg.ax;
  const vz = sg.bz - sg.az;
  const len2 = vx * vx + vz * vz || 1;
  const t = clamp(((x - sg.ax) * vx + (z - sg.az) * vz) / len2, 0, 1);
  return Math.hypot(x - (sg.ax + vx * t), z - (sg.az + vz * t));
}

export function flatMask(s: IslandShape, x: number, z: number): number {
  let m = 0;
  for (let i = 0; i < s.flats.length; i++) {
    const f = s.flats[i];
    const reach = f.r + 1.8;
    const dx = x - f.x;
    const dz = z - f.z;
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
    m = Math.max(m, smoothstep(reach, f.r, Math.hypot(dx, dz)));
    if (m >= 1) return 1;
  }
  for (let i = 0; i < s.flatRects.length; i++) {
    m = Math.max(m, smoothstep(1.8, 0, rectDist(s.flatRects[i], x, z)));
  }
  return m;
}

/** Natural terrain height (no pier). */
export function baseHeight(s: IslandShape, x: number, z: number): number {
  const d = Math.hypot(x, z);
  const theta = Math.atan2(z, x);
  const r = radiusAt(s, theta);
  const b = beachAt(s, theta);
  const eh = edgeHeight(b);
  let h: number;
  if (d < r) {
    const bumps = (s.noise(x * 0.16, z * 0.16) - 0.5) * 0.24;
    let ph = 0;
    for (let i = 0; i < s.plateaus.length; i++) {
      const p = s.plateaus[i];
      ph = Math.max(ph, p.h * smoothstep(p.r + 3, p.r, Math.hypot(x - p.x, z - p.z)));
    }
    const m = ph > 0 || bumps !== 0 ? flatMask(s, x, z) : 0;
    const interior = LAND_Y + (bumps + ph) * (1 - m);
    const inner = r - sandWidth(b);
    h = d <= inner ? interior : lerp(interior, eh, smoothstep(inner, r, d));
  } else {
    h = lerp(eh, SEA_FLOOR, smoothstep(r, r + underwaterFall(b), d));
  }
  if (s.pond) {
    const pd = Math.hypot(x - s.pond.x, z - s.pond.z);
    if (pd < s.pond.r + 1) h = lerp(h, -0.7, smoothstep(s.pond.r + 1, s.pond.r - 0.8, pd));
  }
  return h;
}

/** Signed position relative to the pier: along its length and across it. */
export function pierLocal(p: Pier, x: number, z: number): { along: number; across: number } {
  const dx = x - p.x;
  const dz = z - p.z;
  return { along: dx * p.dirX + dz * p.dirZ, across: -dx * p.dirZ + dz * p.dirX };
}

export function inPier(s: IslandShape, x: number, z: number, margin = 0): boolean {
  const { along, across } = pierLocal(s.pier, x, z);
  return along >= -0.3 && along <= s.pier.length - margin && Math.abs(across) <= s.pier.halfWidth - margin;
}

/** Terrain height including the walkable pier deck. */
export function terrainHeight(s: IslandShape, x: number, z: number): number {
  const h = baseHeight(s, x, z);
  return inPier(s, x, z) ? Math.max(h, s.pier.deckY) : h;
}

/** Land you can stand on (ignores obstacles). */
export function groundWalkable(s: IslandShape, x: number, z: number): boolean {
  if (inPier(s, x, z, PLAYER_RADIUS * 0.7)) return true;
  const d = Math.hypot(x, z);
  const theta = Math.atan2(z, x);
  if (d > radiusAt(s, theta) - 0.6) return false;
  if (s.pond && Math.hypot(x - s.pond.x, z - s.pond.z) < s.pond.r + 0.45) return false;
  return baseHeight(s, x, z) > 0.22;
}
