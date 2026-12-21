/**
 * Renders a content ModelSpec (list of primitives) with shared toon materials and cached geometries.
 * OWNER: lead (src/core). Used for items, furniture and landmarks.
 */
import { memo, useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { ModelSpec, Primitive } from '../types';
import { toonMaterial } from './toon';

const geoCache = new Map<string, THREE.BufferGeometry>();

export function primitiveGeometry(p: Primitive): THREE.BufferGeometry {
  const key = `${p.shape}:${p.size.join(',')}`;
  let g = geoCache.get(key);
  if (g) return g;
  const s = p.size;
  switch (p.shape) {
    case 'box':
      g = new THREE.BoxGeometry(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
      break;
    case 'roundedBox': {
      const w = s[0] ?? 1, h = s[1] ?? 1, d = s[2] ?? 1;
      g = new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.18);
      break;
    }
    case 'sphere':
      g = new THREE.SphereGeometry(s[0] ?? 0.5, 14, 10);
      break;
    case 'cylinder':
      g = new THREE.CylinderGeometry(s[0] ?? 0.5, s[1] ?? s[0] ?? 0.5, s[2] ?? 1, 14);
      break;
    case 'cone':
      g = new THREE.ConeGeometry(s[0] ?? 0.5, s[1] ?? 1, 14);
      break;
    case 'torus':
      g = new THREE.TorusGeometry(s[0] ?? 0.5, s[1] ?? 0.15, 8, 20);
      break;
    case 'capsule':
      g = new THREE.CapsuleGeometry(s[0] ?? 0.3, s[1] ?? 0.6, 4, 10);
      break;
    case 'icosahedron':
      g = new THREE.IcosahedronGeometry(s[0] ?? 0.5, 0);
      break;
    case 'dodecahedron':
      g = new THREE.DodecahedronGeometry(s[0] ?? 0.5, 0);
      break;
    default:
      g = new THREE.BoxGeometry(1, 1, 1);
  }
  geoCache.set(key, g);
  return g;
}

export interface PrimitiveModelProps {
  spec: ModelSpec;
  /** Uniform scale. */
  scale?: number;
  castShadow?: boolean;
  /** Tint all parts toward this color (used for placement previews). */
  ghost?: boolean;
}

export const PrimitiveModel = memo(function PrimitiveModel({ spec, scale = 1, ghost = false }: PrimitiveModelProps) {
  const parts = useMemo(
    () =>
      spec.parts.map((p, i) => ({
        key: i,
        geo: primitiveGeometry(p),
        mat: ghost ? toonMaterial('#bff0ff', { opacity: 0.55 }) : toonMaterial(p.color, { emissive: p.emissive, opacity: p.opacity }),
        p
      })),
    [spec, ghost]
  );
  return (
    <group scale={scale}>
      {parts.map(({ key, geo, mat, p }) => (
        <mesh key={key} geometry={geo} material={mat} position={p.position ?? [0, 0, 0]} rotation={p.rotation ?? [0, 0, 0]} scale={p.scale ?? [1, 1, 1]} />
      ))}
    </group>
  );
});
