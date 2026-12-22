/**
 * The player's home seen from outside, on its plot: a staked plot → stone foundation → timber frame →
 * finished cottage, as the player finishes real tasks. Each stage is one baked vertex-colored mesh (plus
 * a night-glow mesh for windows and the door lantern). A new stage rises with a little dust-and-sparkle
 * ceremony (skipped for reduced motion).
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { bus } from '../../core/events';
import { getSettings } from '../../core/settings';
import { toonMaterial } from '../../core/three/toon';
import type { HomeStage, Vec2 } from '../../core/types';
import { homeExterior, homeStageFor, useProgress } from '../../progression';
import type { IslandData } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import { HOME_HALF_D, HOME_HALF_W, homeSignSpot } from '../home';
import { worldRuntime } from '../store';
import { GeoBuilder, T } from './bake';
import { useNightMaterial, vertexColorMat, warmGlowMat } from './materials';

const WOOD = '#c89b6d';
const WOOD_DARK = '#9b7250';
const WOOD_LIGHT = '#e3bf8f';
const STONE = '#cfc6b6';
const STONE_DARK = '#b3a99a';
const CREAM = '#fffaf0';
const WALL = '#fff1d6';
const SOIL = '#d8bf94';
const WINDOW = '#ffe6a6';
const SNOW = '#f7fbff';
/** Roof (and shutter) color follows the wallpaper the player picked inside. */
export const HOME_ROOFS = ['#f2a093', '#86cdb0', '#eda2c2', '#8dbfe8'] as const;

interface PlotGeo {
  fixed: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  snow: THREE.BufferGeometry;
  /** The "Your home" signpost (does not take part in the build animation). */
  sign: THREE.BufferGeometry;
}

/** Unit gable prism: triangle (base 1 along z, height 1) extruded 1 along x, sitting on y = 0. */
let prism: THREE.BufferGeometry | null = null;
function prismGeo(): THREE.BufferGeometry {
  if (prism) return prism;
  const a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [0.5, 1, 0], d = [-0.5, 1, 0], e = [-0.5, 0, -0.5], f = [0.5, 0, -0.5];
  const tris = [
    a, b, c, a, c, d, // front slope
    f, e, d, f, d, c, // back slope
    e, a, d, // left gable
    b, f, c, // right gable
    e, f, b, e, b, a // underside
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  prism = g;
  return g;
}

const W = HOME_HALF_W; // 1.9
const D = HOME_HALF_D; // 1.6
const BASE_H = 0.3;

function soil(f: GeoBuilder): void {
  f.add(T.box(), SOIL, [0, 0.015, 0], [W * 2 - 0.1, 0.03, D * 2 - 0.1]);
}

function foundation(f: GeoBuilder): void {
  f.add(T.box(), STONE, [0, BASE_H / 2, 0], [W * 2 + 0.1, BASE_H, D * 2 + 0.1], { ao: 0.2 });
  f.add(T.box(), STONE_DARK, [0, 0.05, 0], [W * 2 + 0.22, 0.1, D * 2 + 0.22]);
  f.add(T.box(), STONE, [0, 0.09, D + 0.4], [1.3, 0.18, 0.6], { ao: 0.15 });
}

function plankStack(f: GeoBuilder, x: number, y: number, z: number, rot: number, n = 3): void {
  for (let i = 0; i < n; i++) {
    f.add(T.box(), i % 2 === 0 ? WOOD_LIGHT : WOOD, [x + (i % 2) * 0.05, y + 0.05 + i * 0.1, z], [1.5 - i * 0.12, 0.09, 0.3], { rot: [0, rot + i * 0.07, 0] });
  }
}

function sign(f: GeoBuilder, sx: number, sz: number, roof: string): void {
  // A friendly signpost with a tiny house on it: "Your home".
  f.add(T.box(), WOOD_DARK, [sx, 0.5, sz], [0.12, 1.0, 0.12]);
  f.add(T.box(), WOOD, [sx, 1.08, sz + 0.02], [0.98, 0.66, 0.1], { ao: 0.1 });
  f.add(T.box(), CREAM, [sx, 1.08, sz + 0.075], [0.84, 0.52, 0.03]);
  f.add(T.box(), WALL, [sx, 0.98, sz + 0.1], [0.3, 0.22, 0.03]);
  f.add(T.box(), '#e9d3ac', [sx, 0.98, sz + 0.095], [0.34, 0.26, 0.02]);
  f.add(prismGeo(), roof, [sx, 1.09, sz + 0.1], [0.05, 0.2, 0.5], { rot: [0, Math.PI / 2, 0] });
  f.add(T.box(), WOOD_DARK, [sx, 0.93, sz + 0.118], [0.08, 0.12, 0.02]);
  f.add(T.smoothBall(), '#ff9fb5', [sx - 0.34, 0.1, sz + 0.2], [0.16, 0.14, 0.16]);
  f.add(T.smoothBall(), '#ffd166', [sx + 0.3, 0.09, sz + 0.16], [0.14, 0.12, 0.14]);
  f.add(T.ball(), '#7cc47a', [sx - 0.02, 0.1, sz + 0.24], [0.3, 0.2, 0.26]);
}

function stage0(f: GeoBuilder): void {
  soil(f);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      f.add(T.cyl(6), WOOD_DARK, [sx * W, 0.36, sz * D], [0.1, 0.72, 0.1]);
      f.add(T.box(), '#ff8fab', [sx * W + 0.13, 0.62, sz * D], [0.24, 0.14, 0.02]);
    }
  const rope = '#f3ead8';
  for (const sz of [-1, 1]) f.add(T.box(), rope, [0, 0.52, sz * D], [W * 2, 0.035, 0.035]);
  for (const sx of [-1, 1]) f.add(T.box(), rope, [sx * W, 0.52, 0], [0.035, 0.035, D * 2]);
  plankStack(f, -0.75, 0.03, 0.35, 0.3);
  // A shovel stuck in the soil and a few stones: work is about to begin.
  f.add(T.cyl(6), WOOD, [0.95, 0.5, -0.4], [0.06, 0.95, 0.06], { rot: [0.12, 0, -0.14] });
  f.add(T.box(), '#9fb3c1', [0.9, 0.1, -0.46], [0.24, 0.3, 0.04], { rot: [0.12, 0, -0.14] });
  f.add(T.rock(), STONE, [0.6, 0.12, 0.75], [0.42, 0.3, 0.38], { rot: [0, 0.5, 0] });
  f.add(T.rock(), STONE_DARK, [0.98, 0.09, 0.62], [0.3, 0.22, 0.28], { rot: [0, 1.2, 0] });
  f.add(T.rock(), STONE, [0.78, 0.26, 0.68], [0.26, 0.2, 0.24], { rot: [0.3, 2, 0] });
}

function floorBoards(f: GeoBuilder): void {
  for (let i = 0; i < 6; i++) {
    f.add(T.box(), i % 2 === 0 ? WOOD_LIGHT : WOOD, [0, BASE_H + 0.03, -D + 0.3 + i * ((D * 2 - 0.6) / 5)], [W * 2 - 0.3, 0.06, (D * 2 - 0.6) / 5 - 0.03]);
  }
}

function sawhorse(f: GeoBuilder, x: number, z: number): void {
  f.add(T.box(), WOOD, [x, 0.6, z], [1.1, 0.1, 0.14]);
  for (const s of [-1, 1])
    for (const t of [-1, 1]) f.add(T.box(), WOOD_DARK, [x + s * 0.42, 0.3, z + t * 0.14], [0.07, 0.62, 0.07], { rot: [t * -0.3, 0, 0] });
  f.add(T.box(), WOOD_LIGHT, [x + 0.05, 0.69, z], [1.5, 0.07, 0.22], { rot: [0, 0.25, 0] });
}

function stage1(f: GeoBuilder): void {
  foundation(f);
  floorBoards(f);
  plankStack(f, -0.7, BASE_H + 0.06, -0.5, 0.2, 4);
  f.add(T.cyl(8), '#9fb3c1', [0.9, BASE_H + 0.2, 0.3], [0.34, 0.3, 0.34]);
  f.add(T.cyl(8), '#f3ead8', [0.9, BASE_H + 0.33, 0.3], [0.28, 0.06, 0.28]);
  sawhorse(f, -W - 0.95, 0.9);
}

const POST_H = 1.9;
const EAVE_Y = BASE_H + POST_H;
const RIDGE_H = 1.25;
const SLOPE = Math.atan2(RIDGE_H, D - 0.1);

function stage2(f: GeoBuilder): void {
  foundation(f);
  floorBoards(f);
  const px = W - 0.15;
  const pz = D - 0.15;
  const posts: [number, number][] = [
    [-px, -pz], [px, -pz], [-px, pz], [px, pz],
    [0, -pz], [-px, 0], [px, 0], [-0.55, pz], [0.55, pz]
  ];
  for (const [x, z] of posts) f.add(T.box(), WOOD, [x, BASE_H + POST_H / 2, z], [0.16, POST_H, 0.16], { ao: 0.15 });
  for (const z of [-pz, pz]) f.add(T.box(), WOOD_DARK, [0, EAVE_Y + 0.07, z], [px * 2 + 0.3, 0.14, 0.18]);
  for (const x of [-px, px]) f.add(T.box(), WOOD_DARK, [x, EAVE_Y + 0.07, 0], [0.18, 0.14, pz * 2 + 0.3]);
  // Mid rails and a door header.
  f.add(T.box(), WOOD_LIGHT, [0, BASE_H + 1.0, -pz], [px * 2, 0.1, 0.1]);
  for (const x of [-px, px]) f.add(T.box(), WOOD_LIGHT, [x, BASE_H + 1.0, 0], [0.1, 0.1, pz * 2]);
  f.add(T.box(), WOOD_LIGHT, [0, BASE_H + 1.55, pz], [1.26, 0.1, 0.12]);
  for (const s of [-1, 1]) f.add(T.box(), WOOD_LIGHT, [(s * (px + 0.55)) / 2, BASE_H + 1.0, pz], [px - 0.55, 0.1, 0.1]);
  // Rafters up to the ridge beam.
  const len = Math.hypot(pz, RIDGE_H) + 0.3;
  for (let i = 0; i < 5; i++) {
    const x = -px + (i * px * 2) / 4;
    for (const s of [-1, 1]) {
      f.add(T.box(), WOOD, [x, EAVE_Y + 0.1 + RIDGE_H / 2 - 0.06, s * (pz / 2 + 0.06)], [0.1, 0.1, len], { rot: [s * SLOPE, 0, 0] });
    }
  }
  f.add(T.box(), WOOD_DARK, [0, EAVE_Y + RIDGE_H + 0.12, 0], [px * 2 + 0.5, 0.14, 0.14]);
  // A ladder against the side, and spare boards waiting.
  const lx = W + 0.55;
  for (const s of [-1, 1]) f.add(T.box(), WOOD_LIGHT, [lx, 1.15, 0.5 + s * 0.22], [0.07, 2.4, 0.07], { rot: [0, 0, 0.22] });
  for (let i = 0; i < 5; i++) f.add(T.box(), WOOD_LIGHT, [lx + 0.42 - i * 0.2, 0.3 + i * 0.44, 0.5], [0.06, 0.06, 0.44]);
  plankStack(f, -W - 0.9, 0.02, 0.8, 1.45, 3);
}

function stage3(f: GeoBuilder, g: GeoBuilder, s: GeoBuilder, roof: string, door: string): void {
  foundation(f);
  const wx = W - 0.2; // wall half width
  const wz = D - 0.2;
  const wallH = POST_H;
  const top = BASE_H + wallH;
  f.add(T.box(), WALL, [0, BASE_H + wallH / 2, 0], [wx * 2, wallH, wz * 2], { ao: 0.14 });
  f.add(prismGeo(), WALL, [0, top, 0], [wx * 2, RIDGE_H, wz * 2]);
  // Timber corner posts and a cream band under the eaves.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.add(T.box(), WOOD, [sx * wx, BASE_H + wallH / 2, sz * wz], [0.16, wallH, 0.16]);
  f.add(T.box(), CREAM, [0, top - 0.06, wz + 0.005], [wx * 2 + 0.02, 0.12, 0.03]);
  f.add(T.box(), '#e9d3ac', [0, BASE_H + 0.12, wz + 0.01], [wx * 2 + 0.02, 0.24, 0.04]);

  // Gable roof: two pastel slabs with a generous overhang, a ridge cap and a scalloped eave.
  const reach = Math.hypot(wz, RIDGE_H) + 0.5;
  const cs = Math.cos(SLOPE);
  const sn = Math.sin(SLOPE);
  for (const sgn of [-1, 1]) {
    const mid = reach / 2 - 0.06;
    f.add(T.box(), roof, [0, top + RIDGE_H - sn * mid + 0.09, sgn * cs * mid], [wx * 2 + 0.75, 0.16, reach], { rot: [sgn * SLOPE, 0, 0], ao: 0.1 });
    s.add(T.box(), SNOW, [0, top + RIDGE_H - sn * (mid - 0.1) + 0.19, sgn * cs * (mid - 0.1)], [wx * 2 + 0.6, 0.1, reach - 0.5], { rot: [sgn * SLOPE, 0, 0] });
  }
  f.add(T.box(), CREAM, [0, top + RIDGE_H + 0.16, 0], [wx * 2 + 0.85, 0.14, 0.3]);
  const eaveZ = cs * (reach - 0.06);
  const eaveY = top + RIDGE_H - sn * (reach - 0.06) + 0.02;
  for (let i = 0; i < 9; i++) f.add(T.smoothBall(), CREAM, [-wx - 0.2 + (i * (wx * 2 + 0.4)) / 8, eaveY, eaveZ], [0.36, 0.2, 0.14]);

  // Chimney.
  f.add(T.box(), '#d99484', [1.0, top + 1.0, -0.75], [0.46, 1.3, 0.46], { ao: 0.15 });
  f.add(T.box(), CREAM, [1.0, top + 1.68, -0.75], [0.58, 0.12, 0.58]);
  s.add(T.box(), SNOW, [1.0, top + 1.77, -0.75], [0.5, 0.08, 0.5]);

  // Door with a little glowing window, an awning and a lantern.
  const fz = wz;
  f.add(T.box(), CREAM, [0, BASE_H + 0.78, fz + 0.02], [1.0, 1.56, 0.06]);
  f.add(T.box(), door, [0, BASE_H + 0.74, fz + 0.05], [0.82, 1.44, 0.07], { ao: 0.12 });
  f.add(T.box(), CREAM, [0, BASE_H + 1.1, fz + 0.09], [0.4, 0.4, 0.03]);
  g.add(T.box(), WINDOW, [0, BASE_H + 1.1, fz + 0.1], [0.3, 0.3, 0.03]);
  f.add(T.smoothBall(), '#ffd166', [0.28, BASE_H + 0.68, fz + 0.11], [0.1, 0.1, 0.1]);
  f.add(T.box(), roof, [0, BASE_H + 1.72, fz + 0.3], [1.3, 0.08, 0.62], { rot: [0.32, 0, 0] });
  f.add(T.box(), WOOD_DARK, [0.72, BASE_H + 1.42, fz + 0.06], [0.06, 0.06, 0.2]);
  g.add(T.smoothBall(), '#ffe9b0', [0.72, BASE_H + 1.3, fz + 0.16], [0.2, 0.24, 0.2]);
  f.add(T.box(), '#e58f6f', [0, 0.2, D + 0.42], [0.9, 0.03, 0.44]);

  // Front windows with shutters and flower boxes.
  for (const sx of [-1, 1]) {
    const x = sx * 1.12;
    f.add(T.box(), CREAM, [x, BASE_H + 1.02, fz + 0.02], [0.7, 0.74, 0.06]);
    g.add(T.box(), WINDOW, [x, BASE_H + 1.02, fz + 0.045], [0.56, 0.6, 0.04]);
    f.add(T.box(), CREAM, [x, BASE_H + 1.02, fz + 0.07], [0.05, 0.6, 0.02]);
    f.add(T.box(), CREAM, [x, BASE_H + 1.02, fz + 0.07], [0.56, 0.05, 0.02]);
    for (const t of [-1, 1]) f.add(T.box(), roof, [x + t * 0.43, BASE_H + 1.02, fz + 0.04], [0.14, 0.72, 0.05]);
    f.add(T.box(), WOOD_DARK, [x, BASE_H + 0.58, fz + 0.13], [0.74, 0.14, 0.2]);
    ['#ff9fb5', '#ffd166', '#ffffff', '#ff9fb5'].forEach((c, i) => f.add(T.smoothBall(), c, [x - 0.26 + i * 0.17, BASE_H + 0.7, fz + 0.14], [0.15, 0.13, 0.15]));
  }
  // Side windows.
  for (const sx of [-1, 1]) {
    f.add(T.box(), CREAM, [sx * (wx + 0.01), BASE_H + 1.05, 0.1], [0.05, 0.7, 0.74]);
    g.add(T.box(), WINDOW, [sx * (wx + 0.03), BASE_H + 1.05, 0.1], [0.04, 0.56, 0.6]);
  }
  // Round bushes hugging the corners and stepping stones to the door.
  for (const sx of [-1, 1]) {
    f.add(T.ball(), '#79c47a', [sx * (W + 0.2), 0.3, D - 0.1], [0.85, 0.66, 0.8]);
    f.add(T.ball(), '#8fd38a', [sx * (W + 0.42), 0.2, D + 0.4], [0.55, 0.42, 0.52]);
    f.add(T.smoothBall(), '#ff9fb5', [sx * (W + 0.2), 0.58, D + 0.12], [0.12, 0.1, 0.12]);
  }
  for (let i = 0; i < 3; i++) f.add(T.disc(10), STONE, [(i % 2 === 0 ? -0.1 : 0.14), 0.03, D + 1.05 + i * 0.52], [0.5, 1, 0.42]);
}

const cache = new Map<string, PlotGeo>();
function plotGeo(stage: HomeStage, roof: string, door: string, sign_: Vec2): PlotGeo {
  const key = `${stage}|${roof}|${door}`;
  let geo = cache.get(key);
  if (geo) return geo;
  const f = new GeoBuilder();
  const g = new GeoBuilder();
  const s = new GeoBuilder();
  if (stage === 0) stage0(f);
  else if (stage === 1) stage1(f);
  else if (stage === 2) stage2(f);
  else stage3(f, g, s, roof, door);
  const sg = new GeoBuilder();
  sign(sg, sign_.x, sign_.z, roof);
  geo = { fixed: f.build(), glow: g.build(), snow: s.build(), sign: sg.build() };
  cache.set(key, geo);
  return geo;
}

const RISE_SECONDS = 2.2;
const DUST = 14;
let dustGeo: THREE.BufferGeometry | null = null;
function dustGeometry(): THREE.BufferGeometry {
  if (!dustGeo) dustGeo = new THREE.OctahedronGeometry(0.14, 0);
  return dustGeo;
}
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function HomePlot({ data, snowy }: { data: IslandData; snowy: boolean }) {
  const home = data.layout.home;
  const tasks = useProgress((s) => s.home.tasksBest);
  // Roof and door colours are the player's exterior choice (progression owns the palette).
  const roof = useProgress((s) => homeExterior(s.home).roof);
  const door = useProgress((s) => homeExterior(s.home).door);
  const stage = homeStageFor(tasks);
  const rise = useRef(0);
  const group = useRef<THREE.Group>(null);
  const dust = useRef<THREE.InstancedMesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  useNightMaterial(glowRef, warmGlowMat);

  // A stage reached while the plot is on screen plays the build ceremony.
  useEffect(
    () =>
      bus.on('home:stageChanged', () => {
        rise.current = getSettings().reducedMotion ? 0 : RISE_SECONDS;
      }),
    []
  );

  const pos = useMemo(() => (home ? ([home.x, terrainHeight(data, home.x, home.z) - 0.02, home.z] as [number, number, number]) : null), [data, home]);
  const geo = useMemo(() => {
    if (!home) return null;
    const sp = homeSignSpot(home);
    return plotGeo(stage, roof, door, { x: sp.x - home.x, z: sp.z - home.z });
  }, [home, stage, roof, door]);

  useFrame((state, dt) => {
    const g = group.current;
    const d = dust.current;
    if (!g || !d) return;
    if (rise.current <= 0) {
      if (g.scale.y !== 1) g.scale.set(1, 1, 1);
      if (d.visible) d.visible = false;
      return;
    }
    rise.current = Math.max(0, rise.current - dt);
    const t = 1 - rise.current / RISE_SECONDS;
    // Squash up from the ground with a soft overshoot.
    const e = 1 - Math.pow(1 - Math.min(1, t * 1.35), 3);
    const pop = 1 + Math.sin(Math.min(1, t * 1.35) * Math.PI) * 0.06;
    g.scale.set(1 + (1 - e) * 0.08, Math.max(0.05, e * pop), 1 + (1 - e) * 0.08);
    d.visible = true;
    const n = Math.max(4, Math.round(DUST * worldRuntime.particleScale));
    d.count = n;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + i * 1.7;
      const life = (t * 1.2 + i * 0.137) % 1;
      const r = 1.6 + ((i * 37) % 10) * 0.11 + life * 0.5;
      const size = Math.sin(life * Math.PI) * (i % 3 === 0 ? 1.25 : 0.85) * (1 - t * 0.4);
      _p.set(Math.cos(a) * r, 0.15 + life * 2.6, Math.sin(a) * r * 0.85);
      _q.setFromAxisAngle(_s.set(0, 1, 0), state.clock.elapsedTime * 2 + i);
      _s.setScalar(Math.max(0.001, size));
      _m.compose(_p, _q, _s);
      d.setMatrixAt(i, _m);
    }
    d.instanceMatrix.needsUpdate = true;
  });

  if (!home || !pos || !geo) return null;
  return (
    <group position={pos} name="home-plot">
      <mesh geometry={geo.sign} material={vertexColorMat()} />
      <group ref={group}>
        <mesh geometry={geo.fixed} material={vertexColorMat()} />
        <mesh ref={glowRef} geometry={geo.glow} material={warmGlowMat(0)} />
        {snowy && <mesh geometry={geo.snow} material={vertexColorMat()} />}
      </group>
      <instancedMesh ref={dust} args={[dustGeometry(), toonMaterial('#fff3c4', { emissive: '#ffd98a', emissiveIntensity: 0.7 }), DUST]} visible={false} frustumCulled={false} />
    </group>
  );
}
