/** Static island rendering: terrain, water, foam, structures and instanced props. */
import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getSettings } from '../../core/settings';
import { frameGovernor } from '../../core/three/FrameGovernor';
import { toonMaterial } from '../../core/three/toon';
import type { IslandId, Season } from '../../core/types';
import { useGameClock } from '../clock';
import type { PropType } from '../gen/biomes';
import { getIslandData, type IslandData, type PropInstance } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import { propTint } from './colors';
import { crystalMat, useNightMaterial, vertexColorMat, warmGlowMat } from './materials';
import { HomePlot } from './HomePlot';
import { propParts } from './propGeometry';
import { bakeStructures, type BakedStructures } from './structures';
import { buildFoam, buildTerrain, buildWater, WATER_INNER_R } from './terrainGeometry';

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

const farRingGeo = new THREE.RingGeometry(WATER_INNER_R - 0.05, 320, 72, 1).rotateX(-Math.PI / 2);

function Water({ data }: { data: IslandData }) {
  const built = useMemo(() => buildWater(data), [data]);
  useEffect(() => () => built.geo.dispose(), [built]);
  const ref = useRef<THREE.Mesh>(null);
  const foam = useRef<THREE.Mesh>(null);
  const frame = useRef(0);
  const farMat = useMemo(() => toonMaterial(`#${new THREE.Color(data.def.palette.water).multiplyScalar(0.8).getHexString()}`), [data]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const reduced = getSettings().reducedMotion;
    const speed = reduced ? 0.4 : 1;
    if (foam.current) {
      const s = 1 + Math.sin(t * 0.9 * speed) * 0.006;
      foam.current.scale.set(s, 1, s);
    }
    frame.current++;
    // Waves are subtle: update every other frame to halve the CPU cost (every frame at the governor's idle ~30 fps,
    // so they never drop to 15).
    if ((frame.current % 2 === 1 && !frameGovernor.throttled) || !ref.current) return;
    const attr = ref.current.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const amp = built.amp;
    const A = reduced ? 0.035 : 0.065;
    for (let i = 0, n = amp.length; i < n; i++) {
      const a = amp[i];
      if (a === 0) continue;
      const x = arr[i * 3];
      const z = arr[i * 3 + 2];
      arr[i * 3 + 1] = A * a * (Math.sin(x * 0.33 + t * 1.1 * speed) + Math.sin(z * 0.41 - t * 0.85 * speed) * 0.8 + Math.sin((x + z) * 0.9 + t * 1.7 * speed) * 0.25);
    }
    attr.needsUpdate = true;
  });
  return (
    <group>
      <mesh ref={ref} geometry={built.geo} material={toonMaterial('#ffffff', { vertexColors: true, opacity: 0.86 })} renderOrder={1} />
      <mesh geometry={farRingGeo} material={farMat} position={[0, -0.01, 0]} />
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

function PropBatch({ type, items, data, season, snowy }: { type: PropType; items: PropInstance[]; data: IslandData; season: Season; snowy: boolean }) {
  const parts = propParts(type);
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
      {parts.fixed && <instancedMesh ref={fixedRef} args={[parts.fixed, vertexColorMat(), n]} />}
      {parts.tinted && <instancedMesh ref={tintRef} args={[parts.tinted, parts.crystal ? crystalMat(0) : vertexColorMat(), n]} />}
      {parts.glow && <instancedMesh ref={glowRef} args={[parts.glow, warmGlowMat(0), n]} />}
      {parts.cap && snowy && <instancedMesh ref={capRef} args={[parts.cap, vertexColorMat(), n]} />}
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
      <Water data={data} />
      <Structures data={data} snowy={snowy} />
      {data.layout.home && <HomePlot data={data} snowy={snowy} />}
      <Props data={data} season={season} snowy={snowy} />
    </group>
  );
}

