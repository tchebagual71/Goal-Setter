/**
 * Renders a content ModelSpec (list of primitives) as a few merged, vertex-colored meshes with shared toon materials.
 * OWNER: lead (src/core). Used for items, furniture and landmarks.
 */
import { memo, useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ModelSpec, Primitive } from '../types';
import { toonMaterial } from './toon';

/**
 * Source shapes, only ever copied into merged models and never drawn themselves (so nothing to dispose on the GPU).
 * Most sizes are used by one model: emptied when full, rather than keeping every shape of the catalogue for good.
 */
const geoCache = new Map<string, THREE.BufferGeometry>();
const GEO_CACHE_MAX = 256;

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
  if (geoCache.size >= GEO_CACHE_MAX) geoCache.clear();
  geoCache.set(key, g);
  return g;
}

/* ------------------------------------------------------------------ */
/* Merging: one draw call per material group instead of one per part   */
/* ------------------------------------------------------------------ */

interface MergedBatch {
  geo: THREE.BufferGeometry;
  mat: THREE.MeshToonMaterial;
}
interface MergedModel {
  batches: MergedBatch[];
  /** Every part in one geometry (for single-material ghost previews). */
  all: THREE.BufferGeometry;
}

const mergedCache = new WeakMap<ModelSpec, MergedModel>();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

/** A part's geometry transformed into model space, non-indexed, with a baked (linear) vertex color. */
function bakedPart(p: Primitive): THREE.BufferGeometry {
  const src = primitiveGeometry(p);
  const g = src.index ? src.toNonIndexed() : src.clone();
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const r = p.rotation ?? [0, 0, 0];
  const sc = p.scale ?? [1, 1, 1];
  const pos = p.position ?? [0, 0, 0];
  _m.compose(_p.set(pos[0], pos[1], pos[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.set(sc[0], sc[1], sc[2]));
  g.applyMatrix4(_m);
  const posAttr = g.getAttribute('position') as THREE.BufferAttribute;
  const n = posAttr.count;
  if (_m.determinant() < 0) {
    // A mirrored part flips triangle winding; swap two corners so front faces stay front faces.
    const nrm = g.getAttribute('normal') as THREE.BufferAttribute;
    for (const a of [posAttr, nrm]) {
      const arr = a.array as Float32Array;
      for (let t = 0; t + 2 < n; t += 3) {
        for (let k = 0; k < 3; k++) {
          const i1 = (t + 1) * 3 + k, i2 = (t + 2) * 3 + k;
          const tmp = arr[i1];
          arr[i1] = arr[i2];
          arr[i2] = tmp;
        }
      }
    }
  }
  const colors = new Float32Array(n * 3);
  _c.set(p.color);
  for (let i = 0; i < n; i++) {
    colors[i * 3] = _c.r;
    colors[i * 3 + 1] = _c.g;
    colors[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/**
 * Bake a spec into as few meshes as possible: parts sharing emissive + opacity are merged into one vertex-colored
 * geometry (MeshToonMaterial multiplies vertex color into the white base color, so the look is identical).
 * Cached per spec object; specs are static content.
 */
export function mergedModel(spec: ModelSpec): MergedModel {
  let mm = mergedCache.get(spec);
  if (mm) return mm;
  const groups = new Map<string, { emissive?: string; opacity?: number; parts: THREE.BufferGeometry[] }>();
  const everything: THREE.BufferGeometry[] = [];
  for (const p of spec.parts) {
    const g = bakedPart(p);
    everything.push(g);
    const key = `${p.emissive ?? ''}|${p.opacity ?? 1}`;
    let grp = groups.get(key);
    if (!grp) {
      grp = { emissive: p.emissive, opacity: p.opacity, parts: [] };
      groups.set(key, grp);
    }
    grp.parts.push(g);
  }
  const batches: MergedBatch[] = [];
  // Opaque groups first so transparent ones draw over them (three also sorts, this keeps ties stable).
  const ordered = [...groups.values()].sort((a, b) => (a.opacity ?? 1) < 1 ? 1 : (b.opacity ?? 1) < 1 ? -1 : 0);
  for (const grp of ordered) {
    const geo = grp.parts.length === 1 ? grp.parts[0].clone() : mergeGeometries(grp.parts, false);
    geo.computeBoundingSphere();
    batches.push({ geo, mat: toonMaterial('#ffffff', { emissive: grp.emissive, opacity: grp.opacity, vertexColors: true }) });
  }
  const all = everything.length ? mergeGeometries(everything, false) : new THREE.BufferGeometry();
  all.computeBoundingSphere();
  for (const g of everything) g.dispose();
  mm = { batches, all };
  mergedCache.set(spec, mm);
  return mm;
}

export interface PrimitiveModelProps {
  spec: ModelSpec;
  /** Uniform scale. */
  scale?: number;
  castShadow?: boolean;
  /** Tint all parts toward this color (used for placement previews). */
  ghost?: boolean;
}

/** Renders a ModelSpec as 1–3 merged meshes (one per emissive/opacity group) rather than one mesh per part. */
export const PrimitiveModel = memo(function PrimitiveModel({ spec, scale = 1, ghost = false }: PrimitiveModelProps) {
  const mm = useMemo(() => mergedModel(spec), [spec]);
  return (
    <group scale={scale}>
      {ghost ? (
        <mesh geometry={mm.all} material={toonMaterial('#bff0ff', { opacity: 0.55 })} />
      ) : (
        mm.batches.map((b, i) => <mesh key={i} geometry={b.geo} material={b.mat} />)
      )}
    </group>
  );
});
