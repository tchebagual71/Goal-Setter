/**
 * Ambient daytime life: a few butterflies over the flower patches and two or three birds circling high above.
 * One InstancedMesh; every bit of motion (flight path, heading, wing flap) is computed in the vertex shader from
 * per-instance attributes and the shared clock, so there is no per-frame CPU work or allocation at all, and it
 * looks the same at the idle 30 fps. Not rendered with reduced motion, at night, or (butterflies) in the snow.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '../../core/rng';
import { useSettings } from '../../core/settings';
import { noRaycast } from '../../core/three/decals';
import { toonMaterial, toonUniforms, type ToonShaderPatch } from '../../core/three/toon';
import type { IslandId } from '../../core/types';
import { useGameClock } from '../clock';
import { getIslandData } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import { lifeShare } from '../growth';
import { worldRuntime } from '../store';
import { useGrowthLevel } from './growthHooks';

const MAX_BUTTERFLIES = 12;
const BIRDS = 3;
const BUTTERFLY_COLORS = ['#ffd166', '#ff9fc4', '#ffffff', '#a7d8f0', '#ffb38a', '#c3b1e1'];

/** Two wings, each a flat quad hinged on the body axis (z). `position.x` is ±1 at the wing tips. */
let wings: THREE.BufferGeometry | null = null;
function wingGeometry(): THREE.BufferGeometry {
  if (wings) return wings;
  const g = new THREE.BufferGeometry();
  // prettier-ignore
  const p = [
    0, 0, 0.5,   1, 0, 0.7,   1, 0, -0.35,   0, 0, 0.5,   1, 0, -0.35,   0, 0, -0.5,
    0, 0, 0.5,  -1, 0, -0.35, -1, 0, 0.7,    0, 0, 0.5,   0, 0, -0.5,   -1, 0, -0.35
  ];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  const n = new Float32Array(p.length);
  for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  wings = g;
  return g;
}

const critterUniforms = { uCritterVis: { value: 0 } };

/**
 * aPath = (anchor x, anchor y, anchor z, roam radius); aFlight = (phase, speed, wing span, kind: 0 butterfly, 1 bird).
 * Butterflies wander on a slow Lissajous curve around their anchor; birds fly a wide circle around it.
 */
const CRITTER_PATCH: ToonShaderPatch = {
  key: 'critter',
  apply(shader) {
    shader.uniforms.uTime = toonUniforms.uTime;
    shader.uniforms.uCritterVis = critterUniforms.uCritterVis;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uCritterVis;
        attribute vec4 aPath;
        attribute vec4 aFlight;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float cT = uTime * aFlight.y + aFlight.x;
        float cBird = aFlight.w;
        vec3 cPos;
        vec2 cVel;
        if (cBird > 0.5) {
          cPos = aPath.xyz + vec3(cos(cT) * aPath.w, sin(cT * 0.7) * 0.6, sin(cT) * aPath.w);
          cVel = vec2(-sin(cT), cos(cT));
        } else {
          cPos = aPath.xyz + vec3(sin(cT) * aPath.w, sin(cT * 2.3) * 0.22 + sin(cT * 9.0) * 0.04, sin(cT * 0.63 + 1.3) * aPath.w);
          cVel = vec2(cos(cT), 0.63 * cos(cT * 0.63 + 1.3));
        }
        cVel = normalize(cVel + vec2(0.0001, 0.0));
        // Flap: wing tips swing up and down about the body axis. Birds beat slowly and glide in between.
        float cBeat = cBird > 0.5 ? sin(uTime * 5.5 + aFlight.x) * (0.35 + 0.3 * sin(cT * 1.9)) : sin(uTime * 15.0 + aFlight.x * 7.0) * 1.05;
        float cSide = abs(position.x);
        // Birds: narrow, swept-back wings that taper to a point, so from above they read as gulls.
        float cZ = cBird > 0.5 ? position.z * 0.5 * (1.0 - 0.8 * cSide) - cSide * 0.42 : position.z;
        vec3 cLocal = vec3(position.x * cos(cBeat), cSide * sin(cBeat), cZ) * aFlight.z * uCritterVis;
        // Face along the flight direction (model forward = +z).
        transformed = cPos + vec3(cLocal.x * cVel.y + cLocal.z * cVel.x, cLocal.y, -cLocal.x * cVel.x + cLocal.z * cVel.y);`
      );
  }
};

export function Critters({ islandId }: { islandId: IslandId }) {
  const reduced = useSettings((s) => s.settings.reducedMotion);
  const low = useSettings((s) => s.settings.quality === 'low');
  const season = useGameClock().season;
  const data = getIslandData(islandId);
  const ref = useRef<THREE.InstancedMesh>(null);
  // More wings as the island grows (growth.ts): a quiet island has a few, a radiant one the full flutter.
  const life = lifeShare(useGrowthLevel(islandId));
  const butterflies = data.rules.alwaysSnow || season === 'winter' ? 0 : Math.round((low ? 4 : MAX_BUTTERFLIES) * life);
  const birds = low ? 2 : BIRDS;
  const count = butterflies + birds;

  const geo = useMemo(() => {
    const rng = mulberry32(data.def.seed + 4711);
    const g = wingGeometry().clone();
    const path = new Float32Array(count * 4);
    const flight = new Float32Array(count * 4);
    const anchors = data.flowerPatches.length ? data.flowerPatches : [data.layout.plaza];
    for (let i = 0; i < count; i++) {
      const bird = i >= butterflies;
      if (bird) {
        const k = i - butterflies;
        path.set([(rng() - 0.5) * 8, 8.5 + k * 1.3 + rng(), (rng() - 0.5) * 8, 11 + k * 4 + rng() * 3], i * 4);
        flight.set([rng() * 6.28, (k % 2 ? -1 : 1) * (0.16 + rng() * 0.06), 0.62 + rng() * 0.18, 1], i * 4);
      } else {
        const a = anchors[Math.floor(rng() * anchors.length)];
        const x = a.x + (rng() - 0.5) * 3;
        const z = a.z + (rng() - 0.5) * 3;
        path.set([x, Math.max(0.3, terrainHeight(data, x, z)) + 0.55 + rng() * 0.6, z, 1.1 + rng() * 1.3], i * 4);
        flight.set([rng() * 20, 0.35 + rng() * 0.3, 0.13 + rng() * 0.05, 0], i * 4);
      }
    }
    g.setAttribute('aPath', new THREE.InstancedBufferAttribute(path, 4));
    g.setAttribute('aFlight', new THREE.InstancedBufferAttribute(flight, 4));
    return g;
  }, [data, count, butterflies]);
  // A disposed geometry is uploaded again if it is ever drawn again, so StrictMode's extra cleanup is harmless.
  useEffect(() => () => geo.dispose(), [geo]);

  const colors = useMemo(() => {
    const c = new THREE.Color();
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      c.set(i >= butterflies ? (data.rules.alwaysSnow ? '#5d6b7c' : '#fbfbf7') : BUTTERFLY_COLORS[i % BUTTERFLY_COLORS.length]);
      arr.set([c.r, c.g, c.b], i * 3);
    }
    return arr;
  }, [count, butterflies, data]);

  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    // Out in daylight, gone by dusk (fireflies take over).
    const vis = Math.min(1, Math.max(0, (0.4 - worldRuntime.night) / 0.15));
    m.visible = vis > 0.01;
    critterUniforms.uCritterVis.value = vis;
  });

  if (reduced || count === 0) return null;
  return (
    <instancedMesh key={`${islandId}:${count}`} ref={ref} args={[geo, toonMaterial('#ffffff', { side: THREE.DoubleSide, shader: CRITTER_PATCH }), count]} frustumCulled={false} name="critters" raycast={noRaycast}>
      <instancedBufferAttribute attach="instanceColor" args={[colors, 3]} />
    </instancedMesh>
  );
}
