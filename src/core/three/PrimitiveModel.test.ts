import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { ModelSpec } from '../types';
import { mergedModel, primitiveGeometry } from './PrimitiveModel';

const spec: ModelSpec = {
  footprint: [1, 1],
  parts: [
    { shape: 'box', size: [1, 1, 1], position: [0, 0.5, 0], color: '#ff0000' },
    { shape: 'sphere', size: [0.4], position: [0, 1.4, 0], color: '#00ff00' },
    { shape: 'cone', size: [0.3, 0.6], position: [0, 2, 0], color: '#ffd166', emissive: '#ffcf3f' },
    { shape: 'cylinder', size: [0.2, 0.2, 0.5], position: [0.5, 0.3, 0], color: '#ffffff', opacity: 0.6 },
    { shape: 'box', size: [0.2, 0.2, 0.2], position: [-0.5, 0.1, 0], scale: [-1, 1, 1], color: '#0000ff' }
  ]
};

const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

describe('mergedModel', () => {
  it('batches parts by emissive + opacity, opaque first', () => {
    const mm = mergedModel(spec);
    expect(mm.batches).toHaveLength(3);
    expect(mm.batches[0].mat.transparent).toBe(false);
    expect(mm.batches[mm.batches.length - 1].mat.transparent).toBe(true);
    for (const b of mm.batches) expect(b.mat.vertexColors).toBe(true);
  });

  it('keeps every triangle and bakes vertex colors', () => {
    const mm = mergedModel(spec);
    const expected = spec.parts.reduce((n, p) => n + triCount(primitiveGeometry(p)), 0);
    expect(mm.batches.reduce((n, b) => n + triCount(b.geo), 0)).toBe(expected);
    expect(triCount(mm.all)).toBe(expected);
    const opaque = mm.batches[0].geo;
    const col = opaque.getAttribute('color');
    const red = new THREE.Color('#ff0000');
    expect(col.getX(0)).toBeCloseTo(red.r);
    expect(col.getY(0)).toBeCloseTo(red.g);
  });

  it('applies part transforms in model space', () => {
    const mm = mergedModel(spec);
    mm.all.computeBoundingBox();
    const bb = mm.all.boundingBox!;
    expect(bb.min.y).toBeCloseTo(0);
    expect(bb.max.y).toBeCloseTo(2.3);
  });

  it('keeps front faces facing outward for mirrored parts', () => {
    const mirrored: ModelSpec = { footprint: [1, 1], parts: [{ shape: 'box', size: [1, 1, 1], scale: [-1, 1, 1], color: '#ffffff' }] };
    const g = mergedModel(mirrored).all;
    const pos = g.getAttribute('position');
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), centroid = new THREE.Vector3();
    for (let t = 0; t < pos.count; t += 3) {
      a.fromBufferAttribute(pos, t);
      b.fromBufferAttribute(pos, t + 1);
      c.fromBufferAttribute(pos, t + 2);
      n.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b));
      centroid.copy(a).add(b).add(c).divideScalar(3);
      expect(n.dot(centroid)).toBeGreaterThan(0);
    }
  });

  it('caches per spec object', () => {
    expect(mergedModel(spec)).toBe(mergedModel(spec));
  });
});
