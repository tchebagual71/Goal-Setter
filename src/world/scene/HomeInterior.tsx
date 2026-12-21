/**
 * Inside the player's home: a cozy cutaway room (floor, back + side walls, a low front curb with the doorway),
 * windows whose light follows the time of day, and wall lamps that glow at night.
 * Everything static is baked into one vertex-colored mesh per room/style; ~6 draw calls in total.
 */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { toonMaterial } from '../../core/three/toon';
import type { IslandLayout } from '../../core/types';
import { HOME_FLOORS, HOME_WALLS, homeRoomArea, homeRoomLevel, homeWindowCount, useProgress, type HomeFloorStyle, type HomeWallStyle } from '../../progression';
import { HOME_DOOR_HALF_WIDTH, HOME_DOOR_X, HOME_MAT, HOME_WALL_HEIGHT, HOME_WALL_THICKNESS, homeFloorRect } from '../home';
import { GeoBuilder, T } from './bake';
import { useNightMaterial, vertexColorMat, warmGlowMat } from './materials';

const WOOD = '#b98a5e';
const WOOD_DARK = '#8f6748';
const CREAM = '#fffaf0';

interface RoomGeo {
  fixed: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  patches: THREE.BufferGeometry;
}

function shade(hex: string, k: number): string {
  const c = new THREE.Color(hex).multiplyScalar(k);
  return `#${c.getHexString()}`;
}

function buildFloor(f: GeoBuilder, area: IslandLayout['decorArea'], style: HomeFloorStyle): void {
  const r = homeFloorRect(area);
  const w = r.maxX - r.minX;
  const d = r.maxZ - r.minZ;
  const cx = (r.minX + r.maxX) / 2;
  const cz = (r.minZ + r.maxZ) / 2;
  // Darker base slab: shows through the thin gaps between tiles as seams.
  f.add(T.box(), shade(style.b, 0.8), [cx, -0.112, cz], [w, 0.2, d]);
  const tile = (x: number, z: number, sx: number, sz: number, color: string) => f.add(T.box(), color, [x, -0.006, z], [sx, 0.02, sz]);
  const pick = (i: number) => (i % 2 === 0 ? style.a : style.b);
  switch (style.kind) {
    case 'planks':
      // Long boards running left-right, staggered row by row.
      for (let z = area.minZ, row = 0; z <= area.maxZ; z++, row++) {
        const offset = row % 2 === 0 ? 0 : 1;
        for (let x = area.minX - offset, i = 0; x <= area.maxX; x += 2, i++) {
          const x0 = Math.max(x, area.minX);
          const x1 = Math.min(x + 1, area.maxX);
          tile((x0 + x1) / 2, z, x1 - x0 + 1 - 0.05, 0.95, pick(i + row + (row % 3 === 0 ? 1 : 0)));
        }
      }
      break;
    case 'checker':
      for (let x = area.minX; x <= area.maxX; x++) for (let z = area.minZ; z <= area.maxZ; z++) tile(x, z, 0.975, 0.975, pick(x - area.minX + (z - area.minZ)));
      break;
    case 'tatami':
      // 2×1 mats, turning direction block by block.
      for (let bx = area.minX, i = 0; bx <= area.maxX; bx += 2, i++) {
        for (let bz = area.minZ, j = 0; bz <= area.maxZ; bz += 2, j++) {
          if ((i + j) % 2 === 0) {
            tile(bx + 0.5, bz, 1.95, 0.95, style.a);
            tile(bx + 0.5, bz + 1, 1.95, 0.95, style.b);
          } else {
            tile(bx, bz + 0.5, 0.95, 1.95, style.b);
            tile(bx + 1, bz + 0.5, 0.95, 1.95, style.a);
          }
        }
      }
      break;
    case 'stone':
      for (let bx = area.minX, i = 0; bx <= area.maxX; bx += 2, i++) for (let bz = area.minZ, j = 0; bz <= area.maxZ; bz += 2, j++) tile(bx + 0.5, bz + 0.5, 1.94, 1.94, pick(i + j));
      break;
  }
}

function buildRoom(area: IslandLayout['decorArea'], wall: HomeWallStyle, floor: HomeFloorStyle, windows: number): RoomGeo {
  const f = new GeoBuilder();
  const glass = new GeoBuilder();
  const glow = new GeoBuilder();
  const patches = new GeoBuilder();
  const r = homeFloorRect(area);
  const w = r.maxX - r.minX;
  const d = r.maxZ - r.minZ;
  const cx = (r.minX + r.maxX) / 2;
  const cz = (r.minZ + r.maxZ) / 2;
  const H = HOME_WALL_HEIGHT;
  const TH = HOME_WALL_THICKNESS;
  const backZ = r.minZ - TH / 2;

  buildFloor(f, area, floor);

  // Back wall, with a soft dado band, baseboard and cap.
  f.add(T.box(), wall.color, [cx, H / 2, backZ], [w + TH * 2, H, TH], { ao: 0.1 });
  f.add(T.box(), wall.trim, [cx, 0.45, r.minZ + 0.012], [w, 0.9, 0.03], { ao: 0.12 });
  f.add(T.box(), CREAM, [cx, 0.93, r.minZ + 0.03], [w, 0.07, 0.06]);
  f.add(T.box(), CREAM, [cx, 0.08, r.minZ + 0.035], [w, 0.16, 0.07]);
  f.add(T.box(), WOOD, [cx, H + 0.05, backZ], [w + TH * 2 + 0.1, 0.1, TH + 0.1]);

  // Side walls step down toward the front so the tilted camera always sees inside.
  for (const side of [-1, 1] as const) {
    const wx = side < 0 ? r.minX - TH / 2 : r.maxX + TH / 2;
    const inner = side < 0 ? r.minX + 0.012 : r.maxX - 0.012;
    const steps: [number, number, number][] = [
      [r.minZ, r.minZ + d * 0.45, H],
      [r.minZ + d * 0.45, r.minZ + d * 0.75, H * 0.62],
      [r.minZ + d * 0.75, r.maxZ + TH, H * 0.3]
    ];
    for (const [z0, z1, h] of steps) {
      f.add(T.box(), wall.color, [wx, h / 2, (z0 + z1) / 2], [TH, h, z1 - z0], { ao: 0.1 });
      f.add(T.box(), WOOD, [wx, h + 0.05, (z0 + z1) / 2], [TH + 0.1, 0.1, z1 - z0 + 0.05]);
      const dado = Math.min(0.9, h - 0.05);
      f.add(T.box(), wall.trim, [inner, dado / 2, (z0 + z1) / 2], [0.03, dado, z1 - z0], { ao: 0.12 });
    }
    f.add(T.box(), CREAM, [inner + (side < 0 ? 0.02 : -0.02), 0.08, cz], [0.07, 0.16, d]);
  }

  // Low front curb with the doorway in the middle, door posts, mat and an outside step.
  const frontZ = r.maxZ + TH / 2;
  const doorL = HOME_DOOR_X - HOME_DOOR_HALF_WIDTH;
  const doorR = HOME_DOOR_X + HOME_DOOR_HALF_WIDTH;
  const curbH = 0.3;
  f.add(T.box(), wall.color, [(r.minX + doorL) / 2, curbH / 2, frontZ], [doorL - r.minX, curbH, TH], { ao: 0.1 });
  f.add(T.box(), wall.color, [(doorR + r.maxX) / 2, curbH / 2, frontZ], [r.maxX - doorR, curbH, TH], { ao: 0.1 });
  f.add(T.box(), WOOD, [(r.minX + doorL) / 2, curbH + 0.04, frontZ], [doorL - r.minX + 0.04, 0.08, TH + 0.1]);
  f.add(T.box(), WOOD, [(doorR + r.maxX) / 2, curbH + 0.04, frontZ], [r.maxX - doorR + 0.04, 0.08, TH + 0.1]);
  for (const px of [doorL - 0.09, doorR + 0.09]) {
    f.add(T.box(), WOOD_DARK, [px, 0.5, frontZ], [0.2, 1.0, 0.3], { ao: 0.15 });
    f.add(T.smoothBall(), '#ffd166', [px, 1.08, frontZ], [0.24, 0.24, 0.24]);
  }
  f.add(T.box(), '#cfc6b6', [HOME_DOOR_X, -0.06, frontZ + 0.02], [HOME_DOOR_HALF_WIDTH * 2, 0.12, TH + 0.1]);
  f.add(T.box(), '#cfc6b6', [HOME_DOOR_X, -0.1, frontZ + 0.55], [1.9, 0.14, 0.8]);
  f.add(T.box(), '#e58f6f', [HOME_MAT.x, 0.016, HOME_MAT.z], [1.15, 0.03, 0.58]);
  f.add(T.box(), '#f9d9b8', [HOME_MAT.x, 0.022, HOME_MAT.z], [0.95, 0.03, 0.38]);
  f.add(T.cone(3), '#e58f6f', [HOME_MAT.x, 0.03, HOME_MAT.z + 0.02], [0.3, 0.02, 0.24], { rot: [0, Math.PI, 0] });

  // Windows on the back wall: frame, glass (own mesh), curtains, sill with a little plant, a pair of wall lamps.
  const spots = windows >= 2 ? [cx - w * 0.24, cx + w * 0.24] : [cx];
  const wz = r.minZ;
  for (const wxp of spots) {
    f.add(T.box(), CREAM, [wxp, 1.62, wz + 0.03], [1.56, 1.14, 0.06]);
    glass.add(T.box(), '#ffffff', [wxp, 1.62, wz + 0.05], [1.36, 0.94, 0.05]);
    f.add(T.box(), CREAM, [wxp, 1.62, wz + 0.085], [0.07, 0.94, 0.03]);
    f.add(T.box(), CREAM, [wxp, 1.62, wz + 0.085], [1.36, 0.07, 0.03]);
    f.add(T.box(), WOOD, [wxp, 1.02, wz + 0.12], [1.7, 0.07, 0.24]);
    f.add(T.cyl(8), WOOD_DARK, [wxp, 2.27, wz + 0.12], [0.05, 1.95, 0.05], { rot: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) {
      f.add(T.box(), wall.trim, [wxp + s * 0.82, 1.68, wz + 0.13], [0.3, 1.16, 0.07], { ao: 0.18 });
      f.add(T.box(), CREAM, [wxp + s * 0.82, 1.38, wz + 0.17], [0.34, 0.07, 0.03]);
    }
    f.add(T.taper(0.75, 8), '#d98a5a', [wxp + 0.42, 1.14, wz + 0.13], [0.2, 0.17, 0.2], { rot: [Math.PI, 0, 0] });
    f.add(T.ball(), '#7cc47a', [wxp + 0.42, 1.31, wz + 0.13], [0.3, 0.26, 0.3]);
    f.add(T.smoothBall(), '#ff9fb5', [wxp + 0.36, 1.42, wz + 0.17], [0.1, 0.1, 0.1]);
    f.add(T.smoothBall(), '#ffd166', [wxp + 0.5, 1.39, wz + 0.16], [0.09, 0.09, 0.09]);
    // Light falling through the window onto the floor.
    patches.add(T.box(), '#ffffff', [wxp + 0.25, 0.012, wz + 1.75], [1.3, 0.012, 1.9]);
  }
  const lampXs = windows >= 2 ? [r.minX + 0.8, cx, r.maxX - 0.8] : [cx - 1.75, cx + 1.75];
  for (const lx of lampXs) {
    if (lx < r.minX + 0.4 || lx > r.maxX - 0.4) continue;
    f.add(T.box(), WOOD_DARK, [lx, 1.72, wz + 0.07], [0.1, 0.24, 0.1]);
    f.add(T.box(), WOOD_DARK, [lx, 1.62, wz + 0.16], [0.07, 0.07, 0.22]);
    glow.add(T.smoothBall(), '#ffe9b0', [lx, 1.8, wz + 0.24], [0.26, 0.3, 0.26]);
  }

  return { fixed: f.build(), glass: glass.build(), glow: glow.build(), patches: patches.build() };
}

const roomCache = new Map<string, RoomGeo>();
function roomGeo(level: 0 | 1 | 2, wall: number, floor: number): RoomGeo {
  const key = `${level}|${wall}|${floor}`;
  let g = roomCache.get(key);
  if (!g) {
    g = buildRoom(homeRoomArea(level), HOME_WALLS[wall] ?? HOME_WALLS[0], HOME_FLOORS[floor] ?? HOME_FLOORS[0], homeWindowCount(level));
    roomCache.set(key, g);
  }
  return g;
}

/* Window glass and floor light by night level (0 day … 3 deep night). Cached toon materials, never mutated. */
const GLASS = [
  { color: '#cfeeff', emissive: '#bfe6ff', k: 0.55 },
  { color: '#ffd9b0', emissive: '#ffb98a', k: 0.45 },
  { color: '#7f86c4', emissive: '#6a70b8', k: 0.3 },
  { color: '#3a4486', emissive: '#4a57a8', k: 0.28 }
] as const;
const glassMat = (level: number) => toonMaterial(GLASS[level].color, { emissive: GLASS[level].emissive, emissiveIntensity: GLASS[level].k });
const PATCH = [
  { color: '#fff6d0', opacity: 0.4 },
  { color: '#ffd9a8', opacity: 0.3 },
  { color: '#b9c2ff', opacity: 0.14 },
  { color: '#aab8ff', opacity: 0.1 }
] as const;
const patchMat = (level: number) => toonMaterial(PATCH[level].color, { opacity: PATCH[level].opacity });

let catcherGeo: THREE.PlaneGeometry | null = null;
function catcherGeometry(): THREE.PlaneGeometry {
  if (!catcherGeo) catcherGeo = new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2);
  return catcherGeo;
}

export function HomeInterior() {
  // Subscribing to claimed unlocks re-renders when a room upgrade is claimed.
  useProgress((s) => s.claimedUnlocks);
  const wall = useProgress((s) => s.home.wall);
  const floor = useProgress((s) => s.home.floor);
  const level = homeRoomLevel();
  const geo = useMemo(() => roomGeo(level, wall, floor), [level, wall, floor]);
  const glassRef = useRef<THREE.Mesh>(null);
  const patchRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  useNightMaterial(glassRef, glassMat);
  useNightMaterial(patchRef, patchMat);
  useNightMaterial(glowRef, warmGlowMat);

  useEffect(() => {
    document.body.style.cursor = '';
  }, []);

  return (
    <group name="home-interior">
      <mesh geometry={geo.fixed} material={vertexColorMat()} />
      <mesh ref={glassRef} geometry={geo.glass} material={glassMat(0)} />
      <mesh ref={patchRef} geometry={geo.patches} material={patchMat(0)} renderOrder={1} />
      <mesh ref={glowRef} geometry={geo.glow} material={warmGlowMat(0)} />
      {/* Invisible catcher so taps beside the room still resolve to a floor point (or the doorway). */}
      <mesh geometry={catcherGeometry()} material={toonMaterial('#ffffff', { opacity: 0 })} position={[0, -0.02, 0]} />
    </group>
  );
}
