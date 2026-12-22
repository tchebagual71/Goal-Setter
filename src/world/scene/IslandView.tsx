/** Static island rendering: terrain, water, foam, structures and instanced props. */
import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getSettings, useSettings } from '../../core/settings';
import { toonMaterial } from '../../core/three/toon';
import type { IslandId, Season } from '../../core/types';
import { useGameClock } from '../clock';
import { registerObstacle, unregisterObstacle } from '../collision';
import { landLayers } from '../atmosphere';
import type { GrowthLevel } from '../growth';
import type { NeighbourSpot } from '../archipelago';
import type { PropType } from '../gen/biomes';
import { getIslandData, type IslandData, type PropInstance } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import { propTint } from './colors';
import { GroundDecals } from './GroundDecals';
import { useGrowth } from './growthHooks';
import { bloomMat, crystalMat, groundMat, groundUniforms, swayMat, useNightMaterial, vertexColorMat, warmGlowMat, waterMat, waterUniforms } from './materials';
import { HomePlot } from './HomePlot';
import { Neighbours, useNeighbourSpots } from './Neighbours';
import { propParts } from './propGeometry';
import { bakeStructures, type BakedStructures } from './structures';
import { buildTerrain, buildWater, PLAZA_R, seaTones } from './terrainGeometry';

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
/* ---------------- terrain ---------------- */

export function isSnowy(data: IslandData, season: Season): boolean {
  return data.rules.alwaysSnow || season === 'winter';
}

const Terrain = memo(function Terrain({ data, snowy, growth }: { data: IslandData; snowy: boolean; growth: GrowthLevel }) {
  const geo = terrainGeo(data, snowy);
  // One island is on screen at a time, so its ground and sea tones are plain shared uniforms.
  useLayoutEffect(() => {
    const tones = seaTones(data);
    groundUniforms.uGroundSand.value.copy(tones.sand);
    groundUniforms.uGroundDeep.value.copy(tones.bed);
    groundUniforms.uGround.value.y = snowy ? 1 : 0;
    groundUniforms.uGroundPlaza.value.set(data.layout.plaza.x, data.layout.plaza.z, PLAZA_R, 0);
    waterUniforms.uSeaShallow.value.copy(tones.shallow);
    waterUniforms.uSeaMid.value.copy(tones.mid);
    waterUniforms.uSeaDeep.value.copy(tones.deep);
    landLayers(data.def.biome, snowy).forEach((c, i) => groundUniforms.uGroundLayers.value[i].set(c));
    groundUniforms.uGroundAccent.value.set(data.def.palette.accent);
    groundUniforms.uGroundRose.value = growth;
  }, [data, snowy, growth]);
  return <mesh geometry={geo} material={groundMat()} name="ground" />;
});

/* ---------------- water ---------------- */

function Water({ data }: { data: IslandData }) {
  const built = useMemo(() => buildWater(data), [data]);
  useEffect(() => () => built.geo.dispose(), [built]);
  // Waves, foam, depth bands and glitter all run in the water shader (materials.ts); this only advances the swell.
  useFrame((_, dt) => {
    const reduced = getSettings().reducedMotion;
    waterUniforms.uWaveAmp.value = reduced ? 0.035 : 0.065;
    waterUniforms.uWavePhase.value += Math.min(dt, 0.1) * (reduced ? 0.4 : 1);
  });
  return <mesh geometry={built.geo} material={waterMat()} renderOrder={1} name="water" />;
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
const SWAYING: ReadonlySet<PropType> = new Set<PropType>(['puff', 'pine', 'palm', 'blossom', 'fruit', 'bush', 'berrybush', 'flower', 'tuft', 'reed', 'cypress', 'willow', 'fern', 'dandelion', 'starbloom']);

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

  const tintNight = type === 'starbloom' ? bloomMat : parts.crystal ? crystalMat : null;
  useNightMaterial(glowRef, warmGlowMat);
  useNightMaterial(tintNight ? tintRef : { current: null }, tintNight ?? crystalMat);

  if (n === 0) return null;
  return (
    <>
      {parts.fixed && <instancedMesh ref={fixedRef} args={[parts.fixed, baseMat, n]} />}
      {parts.tinted && <instancedMesh ref={tintRef} args={[parts.tinted, tintNight ? tintNight(0) : baseMat, n]} />}
      {parts.glow && <instancedMesh ref={glowRef} args={[parts.glow, warmGlowMat(0), n]} />}
      {parts.cap && snowy && <instancedMesh ref={capRef} args={[parts.cap, baseMat, n]} />}
    </>
  );
}

function Props({ data, season, snowy, growth }: { data: IslandData; season: Season; snowy: boolean; growth: readonly PropInstance[] }) {
  const groups = useMemo(() => {
    const m = new Map<PropType, PropInstance[]>();
    // The island's own props, then what has grown here (path lanterns join the lantern batch: no extra draw call).
    for (const list of [data.props, growth]) {
      for (const p of list) {
        const group = m.get(p.type);
        if (group) group.push(p);
        else m.set(p.type, [p]);
      }
    }
    return [...m.entries()];
  }, [data, growth]);
  return (
    <group>
      {groups.map(([type, items]) => (
        <PropBatch key={`${type}:${items.length}`} type={type} items={items} data={data} season={season} snowy={snowy} />
      ))}
    </group>
  );
}

/* ---------------- island ---------------- */

const NO_NEIGHBOURS: readonly NeighbourSpot[] = [];

export function IslandView({ islandId }: { islandId: IslandId }) {
  const data = getIslandData(islandId);
  const season = useGameClock().season;
  const snowy = isSnowy(data, season);
  const growth = useGrowth(data);
  const low = useSettings((s) => s.settings.quality === 'low');
  const allNeighbours = useNeighbourSpots(islandId);
  // The other islands on the horizon are an extra: the low tier goes without.
  const neighbours = low ? NO_NEIGHBOURS : allNeighbours;
  // Grown lanterns are solid, like the island's own.
  useEffect(() => {
    growth.lanterns.forEach((l, i) => registerObstacle(`growth-lantern:${i}`, islandId, l.x, l.z, 0.2));
    return () => growth.lanterns.forEach((_, i) => unregisterObstacle(`growth-lantern:${i}`));
  }, [growth.lanterns, islandId]);
  return (
    <group>
      <Terrain data={data} snowy={snowy} growth={growth.level} />
      <GroundDecals data={data} lanterns={growth.lanterns} neighbours={neighbours} />
      <Water data={data} />
      <Structures data={data} snowy={snowy} />
      {data.layout.home && <HomePlot data={data} snowy={snowy} />}
      <Props data={data} season={season} snowy={snowy} growth={growth.props} />
      <Neighbours spots={neighbours} />
    </group>
  );
}

