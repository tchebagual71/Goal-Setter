/** Shared world materials (all via toonMaterial) and the night-glow level switch. */
import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import type * as THREE from 'three';
import { toonMaterial } from '../../core/three/toon';
import { worldRuntime } from '../store';

export const vertexColorMat = () => toonMaterial('#ffffff', { vertexColors: true });
export const whiteMat = () => toonMaterial('#ffffff');

const LEVELS = [0.04, 0.4, 0.75, 1.05];

/** Warm glow (windows, lanterns, fire) at a night level 0..3. */
export const warmGlowMat = (level: number) => toonMaterial('#ffffff', { vertexColors: true, emissive: '#ffcf7a', emissiveIntensity: LEVELS[level] });
/** Cool crystal glow, tinted per instance. */
export const crystalMat = (level: number) => toonMaterial('#ffffff', { emissive: '#a99cff', emissiveIntensity: 0.12 + LEVELS[level] * 0.45 });

export function nightLevel(night: number): number {
  return night < 0.15 ? 0 : night < 0.4 ? 1 : night < 0.7 ? 2 : 3;
}

/** Swap a mesh's material when the night level changes (no per-frame allocation). */
export function useNightMaterial(ref: RefObject<THREE.Mesh | THREE.InstancedMesh | null>, make: (level: number) => THREE.Material): void {
  const last = useRef(-1);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const lvl = nightLevel(worldRuntime.night);
    if (lvl !== last.current) {
      last.current = lvl;
      m.material = make(lvl);
    }
  });
}
