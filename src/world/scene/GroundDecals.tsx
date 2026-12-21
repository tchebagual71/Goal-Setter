/** Island ground decals: one mesh of blob shadows (always) and one of additive light pools (night only). */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { glowMaterial, noRaycast, shadowMaterial } from '../../core/three/decals';
import type { HomeStage } from '../../core/types';
import { homeStageFor, useProgress } from '../../progression';
import type { IslandData } from '../gen/island';
import { worldRuntime } from '../store';
import { bakeGroundDecals, type GroundDecalGeo } from './groundDecals';

const cache = new Map<string, GroundDecalGeo>();
function decals(data: IslandData, stage: HomeStage): GroundDecalGeo {
  // Only the home island's decals depend on the build stage.
  const key = `${data.id}:${data.layout.home ? stage : 0}`;
  let g = cache.get(key);
  if (!g) {
    g = bakeGroundDecals(data, stage);
    cache.set(key, g);
  }
  return g;
}

/** Light pools fade in from dusk and are fully lit by deep night. */
export function poolLevel(night: number): number {
  const t = Math.min(1, Math.max(0, (night - 0.3) / 0.5));
  return t * t * (3 - 2 * t);
}

export function GroundDecals({ data }: { data: IslandData }) {
  const stage = useProgress((s) => homeStageFor(s.home.tasksBest));
  const geo = useMemo(() => decals(data, stage), [data, stage]);
  const pools = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const m = pools.current;
    if (!m) return;
    const level = poolLevel(worldRuntime.night);
    m.visible = level > 0.02;
    if (m.visible) glowMaterial().opacity = level;
  });
  return (
    <group name="ground-decals">
      <mesh geometry={geo.shadows} material={shadowMaterial()} renderOrder={2} raycast={noRaycast} />
      {geo.pools && <mesh ref={pools} geometry={geo.pools} material={glowMaterial()} renderOrder={3} visible={false} raycast={noRaycast} />}
    </group>
  );
}
