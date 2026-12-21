/** Static island rendering: terrain, water, foam, structures and instanced props. */
import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getSettings } from '../../core/settings';
import { toonMaterial } from '../../core/three/toon';
import type { IslandId, Season } from '../../core/types';
import { useGameClock } from '../clock';
import type { PropType } from '../gen/biomes';
import { getIslandData, type IslandData, type PropInstance } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import { propTint } from './colors';
import { GroundDecals } from './GroundDecals';
import { crystalMat, swayMat, useNightMaterial, vertexColorMat, warmGlowMat, waterMat, waterUniforms } from './materials';
import { HomePlot } from './HomePlot';
import { propParts } from './propGeometry';
import { bakeStructures, type BakedStructures } from './structures';
import { buildFoam, buildTerrain, buildWater } from './terrainGeometry';

/* ---------------- caches (per island) ---------------- */

const terrainCache = new Map<string, THREE.BufferGeometry>();
function terrainGeo(data: IslandData, snowy: boolean): THREE.BufferGeometry {
  const key = `${data.id}:${snowy ? 1 : 0}`;
  let g = terrainCache.get(key);
  if (!g) {
    g = buildTerrain(data, snowy);
    terrainCache.set(key, g);
  }
  return g;
}
const structCache = new Map<IslandId, BakedStructures>();
function structures(data: IslandData): BakedStructures {
  let s = structCache.get(data.id);
  if (!s) {
    s = bakeStructures(data);
    structCache.set(data.id, s);
  }
  return s;
}
const foamCache = new Map<IslandId, THREE.BufferGeometry>();
function foamGeo(data: IslandData): THREE.BufferGeometry {
  let g = foamCache.get(data.id);
  if (!g) {
    g = buildFoam(data);
    foamCache.set(data.id, g);
  }
  return g;
}

/* ---------------- terrain ---------------- */

export function isSnowy(data: IslandData, season: Season): boolean {
  return data.rules.alwaysSnow || season === 'winter';
}

const Terrain = memo(function Terrain({ data, snowy }: { data: IslandData; snowy: boolean }) {
  const geo = terrainGeo(data, snowy);
  return <mesh geometry={geo} material={vertexColorMat()} />;
});

/* ---------------- water ---------------- */

function Water({ data }: { data: IslandData }) {
  const built = useMemo(() => buildWater(data), [data]);
  useEffect(() => () => built.geo.dispose(), [built]);
  const foam = useRef<THREE.Mesh>(null);
  // The waves run in the vertex shader (materials.ts); this only advances their phase and breathes the foam.
  useFrame((state, dt) => {
    const reduced = getSettings().reducedMotion;
    const speed = reduced ? 0.4 : 1;
    waterUniforms.uWaveAmp.value = reduced ? 0.035 : 0.065;
    waterUniforms.uWavePhase.value += Math.min(dt, 0.1) * speed;
    if (foam.current) {
      const s = 1 + Math.sin(state.clock.elapsedTime * 0.9 * speed) * 0.006;
      foam.current.scale.set(s, 1, s);
    }
  });
  return (
    <group>
      <mesh geometry={built.geo} material={waterMat()} renderOrder={1} name="water" />
      <mesh ref={foam} geometry={foamGeo(data)} material={toonMaterial('#ffffff', { opacity: 0.72 })} renderOrder={2} />
    </group>
  );
}

/* ---------------- structures ---------------- */

const flameGeo = new THREE.ConeGeometry(0.32, 0.9, 7);
const flameInnerGeo = new THREE.ConeGeometry(0.18, 0.6, 6);

function Flames({ points }: { points: BakedStructures['flames'] }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    refs.current.forEach((g, i) => {
      if (!g) return;
      const k = 1 + Math.sin(t * 9 + i) * 0.08 + Math.sin(t * 13.7 + i * 2) * 0.06;
      g.scale.set(1 + Math.sin(t * 7 + i) * 0.05, k, 1 + Math.cos(t * 8 + i) * 0.05);
    });
  });
  return (
    <>
      {points.map((p, i) => (
        <group key={i} position={[p.x, p.y, p.z]} ref={(el) => void (refs.current[i] = el)}>
          <mesh geometry={flameGeo} position={[0, 0.45, 0]} material={toonMaterial('#ff9a3c', { emissive: '#ff7a1a', emissiveIntensity: 1.1 })} />
          <mesh geometry={flameInnerGeo} position={[0, 0.36, 0]} material={toonMaterial('#ffe066', { emissive: '#ffd23f', emissiveIntensity: 1.2 })} />
        </group>
      ))}
    </>
  );
}

function Structures({ data, snowy }: { data: IslandData; snowy: boolean }) {
  const baked = structures(data);
  const glowRef = useRef<THREE.Mesh>(null);
  useNightMaterial(glowRef, warmGlowMat);
  return (
    <group>
      <mesh geometry={baked.fixed} material={vertexColorMat()} />
      <mesh ref={glowRef} geometry={baked.glow} material={warmGlowMat(0)} />
      {snowy && <mesh geometry={baked.snow} material={vertexColorMat()} />}
      <Flames points={baked.flames} />
    </group>
  );
}

/* ---------------- props ---------------- */

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Color();

function writeMatrices(mesh: THREE.InstancedMesh, data: IslandData, items: readonly PropInstance[]): void {
  items.forEach((p, i) => {
    _q.setFromAxisAngle(_up, p.rot);
    _p.set(p.x, terrainHeight(data, p.x, p.z) - 0.04, p.z);
    _s.setScalar(p.scale);
    _m.compose(_p, _q, _s);
    mesh.setMatrixAt(i, _m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

/** Plants that lean in the wind (vertex-shader sway). Rocks, crystals, cacti and man-made props stand still. */
const SWAYING: ReadonlySet<PropType> = new Set<PropType>(['puff', 'pine', 'palm', 'blossom', 'fruit', 'bush', 'berrybush', 'flower', 'tuft', 'reed']);

function PropBatch({ type, items, data, season, snowy }: { type: PropType; items: PropInstance[]; data: IslandData; season: Season; snowy: boolean }) {
  const parts = propParts(type);
  const baseMat = SWAYING.has(type) ? swayMat() : vertexColorMat();
  const fixedRef = useRef<THREE.InstancedMesh>(null);
  const tintRef = useRef<THREE.InstancedMesh>(null);
  const glowRef = useRef<THREE.InstancedMesh>(null);
  const capRef = useRef<THREE.InstancedMesh>(null);
  const n = items.length;

  useLayoutEffect(() => {
    for (const r of [fixedRef, tintRef, glowRef, capRef]) if (r.current) writeMatrices(r.current, data, items);
  }, [data, items, snowy]);

  useLayoutEffect(() => {
    const m = tintRef.current;
    if (!m) return;
    items.forEach((p, i) => m.setColorAt(i, propTint(type, data.def, data.rules.flowers, season, data.rules.alwaysSnow, p.tint, _c)));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [data, items, season, type]);

  useNightMaterial(glowRef, warmGlowMat);
  useNightMaterial(parts.crystal ? tintRef : { current: null }, crystalMat);

  return (
    <>
      {parts.fixed && <instancedMesh ref={fixedRef} args={[parts.fixed, baseMat, n]} />}
      {parts.tinted && <instancedMesh ref={tintRef} args={[parts.tinted, parts.crystal ? crystalMat(0) : baseMat, n]} />}
      {parts.glow && <instancedMesh ref={glowRef} args={[parts.glow, warmGlowMat(0), n]} />}
      {parts.cap && snowy && <instancedMesh ref={capRef} args={[parts.cap, baseMat, n]} />}
    </>
  );
}

function Props({ data, season, snowy }: { data: IslandData; season: Season; snowy: boolean }) {
  const groups = useMemo(() => {
    const m = new Map<PropType, PropInstance[]>();
    for (const p of data.props) {
      const list = m.get(p.type);
      if (list) list.push(p);
      else m.set(p.type, [p]);
    }
    return [...m.entries()];
  }, [data]);
  return (
    <group>
      {groups.map(([type, items]) => (
        <PropBatch key={type} type={type} items={items} data={data} season={season} snowy={snowy} />
      ))}
    </group>
  );
}

/* ---------------- island ---------------- */

export function IslandView({ islandId }: { islandId: IslandId }) {
  const data = getIslandData(islandId);
  const season = useGameClock().season;
  const snowy = isSnowy(data, season);
  return (
    <group>
      <Terrain data={data} snowy={snowy} />
      <GroundDecals data={data} />
      <Water data={data} />
      <Structures data={data} snowy={snowy} />
      {data.layout.home && <HomePlot data={data} snowy={snowy} />}
      <Props data={data} season={season} snowy={snowy} />
    </group>
  );
}

