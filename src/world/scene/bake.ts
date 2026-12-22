/**
 * Geometry baking: build many primitive parts into ONE BufferGeometry with per-vertex colors,
 * so whole structures/props render in a single draw call.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const templates = new Map<string, THREE.BufferGeometry>();

function template(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = templates.get(key);
  if (!g) {
    g = make();
    templates.set(key, g);
  }
  return g;
}

/** Unit templates (scale them with the part's scale). */
export const T = {
  box: () => template('box', () => new THREE.BoxGeometry(1, 1, 1)),
  /** Low-poly ball (icosahedron detail 1, smooth normals). */
  ball: () => template('ball', () => new THREE.IcosahedronGeometry(0.5, 1)),
  smoothBall: () => template('sball', () => new THREE.SphereGeometry(0.5, 12, 8)),
  gem: () => template('gem', () => new THREE.OctahedronGeometry(0.5, 0)),
  rock: () =>
    template('rock', () => {
      const g = new THREE.DodecahedronGeometry(0.5, 0);
      return g.index ? g.toNonIndexed() : g;
    }),
  cyl: (seg = 8) => template(`cyl${seg}`, () => new THREE.CylinderGeometry(0.5, 0.5, 1, seg)),
  /** Tapered cylinder: top radius ratio. */
  taper: (top: number, seg = 8) => template(`tap${top}:${seg}`, () => new THREE.CylinderGeometry(0.5 * top, 0.5, 1, seg)),
  cone: (seg = 8) => template(`cone${seg}`, () => new THREE.ConeGeometry(0.5, 1, seg)),
  torus: () => template('torus', () => new THREE.TorusGeometry(0.5, 0.12, 6, 16)),
  disc: (seg = 20) => template(`disc${seg}`, () => new THREE.CircleGeometry(0.5, seg).rotateX(-Math.PI / 2)),
  halfBall: () => template('hball', () => new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)),
  /**
   * A drooping leaf: runs from the origin along +z (length 1), folded along its midrib, arching down by `droop`.
   * Both faces are built, so it shows from above and below with a front-side material.
   */
  frond: (droop = 0.45, segments = 3) => template(`frond${droop}:${segments}`, () => frondGeometry(droop, segments)),
  /** A five-pointed star lying flat (radius 0.5), slightly domed: petals of the star flowers. */
  star: () => template('star', starGeometry)
};

function frondGeometry(droop: number, segments: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const station = (i: number): { z: number; y: number; w: number } => {
    const t = i / segments;
    return { z: t, y: -droop * t * t, w: i === segments ? 0 : 0.2 + 0.32 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.2)) };
  };
  const tri = (a: number[], b: number[], c: number[]) => {
    // Wind every face to look up; its twin (reversed) looks down.
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const up = ny >= 0 ? [a, b, c] : [a, c, b];
    pos.push(...up[0], ...up[1], ...up[2], ...up[0], ...up[2], ...up[1]);
  };
  for (let i = 0; i < segments; i++) {
    const s0 = station(i);
    const s1 = station(i + 1);
    for (const side of [-1, 1]) {
      const e0 = [side * s0.w, s0.y, s0.z];
      const m0 = [0, s0.y + s0.w * 0.28, s0.z];
      const e1 = [side * s1.w, s1.y, s1.z];
      const m1 = [0, s1.y + s1.w * 0.28, s1.z];
      tri(e0, m0, m1);
      if (s1.w > 0) tri(e0, m1, e1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

function starGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const pt = (i: number): number[] => {
    const a = (i / 10) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.5 : 0.21;
    return [Math.sin(a) * r, 0, Math.cos(a) * r];
  };
  for (let i = 0; i < 10; i++) pos.push(0, 0.12, 0, ...pt(i), ...pt((i + 1) % 10));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

export type V3 = [number, number, number];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

export interface AddOpts {
  rot?: V3;
  /** Euler order for `rot` (default 'XYZ'; use 'YXZ' for tilt-then-spin). */
  order?: THREE.EulerOrder;
  /** Vertical shading: bottom vertices darkened (0 = none). */
  ao?: number;
}

export class GeoBuilder {
  private parts: THREE.BufferGeometry[] = [];
  private frame = new THREE.Matrix4();

  /** Set the world transform applied to subsequently added parts. */
  setFrame(x: number, y: number, z: number, rotY = 0, scale = 1): this {
    _q.setFromEuler(_e.set(0, rotY, 0, 'XYZ'));
    this.frame.compose(_p.set(x, y, z), _q, _s.set(scale, scale, scale));
    return this;
  }
  setFrameMatrix(m: THREE.Matrix4): this {
    this.frame.copy(m);
    return this;
  }

  add(tpl: THREE.BufferGeometry, color: string, pos: V3, scale: V3, opts: AddOpts = {}): this {
    const g = tpl.index ? tpl.toNonIndexed() : tpl.clone();
    g.deleteAttribute('uv');
    if (g.getAttribute('uv1')) g.deleteAttribute('uv1');
    const r = opts.rot ?? [0, 0, 0];
    _q.setFromEuler(_e.set(r[0], r[1], r[2], opts.order ?? 'XYZ'));
    _m.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(scale[0], scale[1], scale[2]));
    _m.premultiply(this.frame);
    g.applyMatrix4(_m);
    const posAttr = g.getAttribute('position');
    const n = posAttr.count;
    const colors = new Float32Array(n * 3);
    _c.set(color);
    const ao = opts.ao ?? 0;
    let minY = Infinity;
    let maxY = -Infinity;
    if (ao > 0) {
      for (let i = 0; i < n; i++) {
        const y = posAttr.getY(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    const span = maxY - minY || 1;
    for (let i = 0; i < n; i++) {
      const k = ao > 0 ? 1 - ao * (1 - (posAttr.getY(i) - minY) / span) : 1;
      colors[i * 3] = _c.r * k;
      colors[i * 3 + 1] = _c.g * k;
      colors[i * 3 + 2] = _c.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    // Keep attribute set uniform: position, normal, color.
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') g.deleteAttribute(name);
    this.parts.push(g);
    return this;
  }

  get empty(): boolean {
    return this.parts.length === 0;
  }

  build(): THREE.BufferGeometry {
    if (this.parts.length === 0) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(9), 3));
      return g;
    }
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    merged.computeBoundingSphere();
    return merged;
  }
}
