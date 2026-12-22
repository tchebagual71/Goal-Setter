/** Island ground decals: one mesh of blob shadows (always), one of additive light pools and one of light halos (night only). */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { useSettings } from '../../core/settings';
import { glowMaterial, haloMaterial, noRaycast, shadowMaterial } from '../../core/three/decals';
import type { HomeStage } from '../../core/types';
import { homeStageFor, useProgress } from '../../progression';
import type { IslandData, PropInstance } from '../gen/island';
import { worldRuntime } from '../store';
import type { NeighbourSpot } from '../archipelago';
import { bakeGroundDecals, type GroundDecalGeo } from './groundDecals';
import { bakeHalos } from './halos';

const cache = new Map<string, GroundDecalGeo>();
function decals(data: IslandData, stage: HomeStage, lanterns: readonly PropInstance[]): GroundDecalGeo {
  // Only the home island's decals depend on the build stage; grown lanterns are a prefix of a fixed list.
  const key = `${data.id}:${data.layout.home ? stage : 0}:${lanterns.length}`;
  let g = cache.get(key);
  if (!g) {
    g = bakeGroundDecals(data, stage, lanterns);
    cache.set(key, g);
  }
  return g;
}

/** Brightness of the glow shells around lights at deep night. */
const HALO_STRENGTH = 0.5;

/** Light pools fade in from dusk and are fully lit by deep night. */
export function poolLevel(night: number): number {
  const t = Math.min(1, Math.max(0, (night - 0.3) / 0.5));
  return t * t * (3 - 2 * t);
}

export function GroundDecals({ data, lanterns, neighbours }: { data: IslandData; lanterns: readonly PropInstance[]; neighbours: readonly NeighbourSpot[] }) {
  const stage = useProgress((s) => homeStageFor(s.home.tasksBest));
  const geo = useMemo(() => decals(data, stage, lanterns), [data, stage, lanterns]);
  // Halos are an extra: the low tier goes without.
  const low = useSettings((s) => s.settings.quality === 'low');
  const haloGeo = useMemo(() => (low ? null : bakeHalos(data, lanterns, neighbours)), [low, data, lanterns, neighbours]);
  useEffect(() => () => haloGeo?.dispose(), [haloGeo]);
  const pools = useRef<THREE.Mesh>(null);
  const halos = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const level = poolLevel(worldRuntime.night);
    const m = pools.current;
    if (m) {
      m.visible = level > 0.02;
      if (m.visible) glowMaterial().opacity = level;
    }
    const h = halos.current;
    if (h) {
      h.visible = level > 0.02;
      if (h.visible) haloMaterial().opacity = level * HALO_STRENGTH;
    }
  });
  return (
    <group name="ground-decals">
      <mesh geometry={geo.shadows} material={shadowMaterial()} renderOrder={2} raycast={noRaycast} />
      {geo.pools && <mesh ref={pools} geometry={geo.pools} material={glowMaterial()} renderOrder={3} visible={false} raycast={noRaycast} />}
      {haloGeo && <mesh ref={halos} geometry={haloGeo} material={haloMaterial()} renderOrder={5} visible={false} raycast={noRaycast} name="halos" />}
    </group>
  );
}
