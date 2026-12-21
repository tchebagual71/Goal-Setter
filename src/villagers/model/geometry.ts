/**
 * Cached unit geometries for villager models. Every mesh scales one of these, so all villagers
 * share a handful of GPU buffers.
 */
import * as THREE from 'three';

export type GeoKind = 'sphere' | 'hemi' | 'cone' | 'cyl' | 'frustum' | 'torus' | 'arc' | 'box' | 'disc' | 'ring';

const cache = new Map<GeoKind, THREE.BufferGeometry>();

function build(kind: GeoKind): THREE.BufferGeometry {
  switch (kind) {
    case 'sphere':
      return new THREE.SphereGeometry(1, 16, 12);
    case 'hemi':
      return new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    case 'cone':
      return new THREE.ConeGeometry(1, 1, 12);
    case 'cyl':
      return new THREE.CylinderGeometry(1, 1, 1, 16);
    case 'frustum':
      return new THREE.CylinderGeometry(0.78, 1, 1, 16);
    case 'torus':
      return new THREE.TorusGeometry(1, 0.22, 8, 20);
    case 'arc':
      return new THREE.TorusGeometry(1, 0.2, 6, 12, Math.PI);
    case 'box':
      return new THREE.BoxGeometry(1, 1, 1);
    case 'disc':
      return new THREE.CircleGeometry(1, 20);
    case 'ring':
      return new THREE.RingGeometry(0.7, 1, 20);
    default:
      return new THREE.SphereGeometry(1, 8, 6);
  }
}

export function unitGeo(kind: GeoKind): THREE.BufferGeometry {
  let g = cache.get(kind);
  if (!g) {
    g = build(kind);
    cache.set(kind, g);
  }
  return g;
}
