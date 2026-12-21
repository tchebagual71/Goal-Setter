/** Low-poly faceted terrain mesh + water/foam geometry for an island. */
import * as THREE from 'three';
import type { IslandData } from '../gen/island';
import { smoothstep } from '../gen/noise';
import { baseHeight, innerAt, SEA_FLOOR, segDist, terrainHeight, waterlineAt } from '../gen/shape';
import { splitByField, type Field, type Tri } from './edgeSplit';

const STEP = 1.15;
const PATH_HALF_WIDTH = 0.78;
/** Sand reaches up the shore slope to this height. */
const BEACH_TOP = 0.75;
const PLAZA_R = 4.3;
const PLAZA_RING_STEP = 1.3;
/** Radii where the plaza paving changes tone. */
const PLAZA_RINGS = [1.3, 2.6, 3.9];

const c = new THREE.Color();
const tmp = new THREE.Color();

export function buildTerrain(data: IslandData, snowy: boolean): THREE.BufferGeometry {
  const pal = data.def.palette;
  const extent = Math.ceil((data.maxR + 9) / STEP) * STEP;
  const n = Math.round((extent * 2) / STEP);
  const side = n + 1;
  const vx = new Float32Array(side * side);
  const vz = new Float32Array(side * side);
  const vy = new Float32Array(side * side);
  const jitter = data.noise;
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const k = j * side + i;
      let x = -extent + i * STEP;
      let z = -extent + j * STEP;
      if (i > 0 && i < n && j > 0 && j < n) {
        x += (jitter(x * 0.9 + 11.3, z * 0.9) - 0.5) * 0.55;
        z += (jitter(x * 0.9, z * 0.9 + 37.1) - 0.5) * 0.55;
      }
      vx[k] = x;
      vz[k] = z;
      vy[k] = terrainHeightNoPier(data, x, z);
    }
  }

  const grass = new THREE.Color(pal.grass);
  const grassAlt = new THREE.Color(pal.grassAlt);
  const sand = new THREE.Color(pal.sand);
  const rock = new THREE.Color(pal.rock);
  const deep = new THREE.Color(pal.water).multiplyScalar(0.55);
  const path = new THREE.Color(pal.sand).lerp(tmp.set('#c9a27a'), 0.4);
  const paving = new THREE.Color(pal.sand).lerp(tmp.set('#ffffff'), 0.35);
  const pavingAlt = new THREE.Color(pal.sand).lerp(tmp.set('#d8c3a0'), 0.35);
  const snow = new THREE.Color('#f4f8fb');
  const patch = (x: number, z: number) => jitter(x * 0.11 + 100, z * 0.11 - 50);

  const pos: number[] = [];
  const col: number[] = [];
  const deepLimit = SEA_FLOOR + 0.05;
  const plaza = data.layout.plaza;

  // Colour boundaries, as signed fields (negative = inside). Faces are cut along them (see edgeSplit.ts), so path,
  // plaza and shore edges follow the real curve instead of zig-zagging along the triangle grid.
  const plazaDist = (x: number, z: number) => Math.hypot(x - plaza.x, z - plaza.z);
  const pathField: Field = (x, z) => {
    let best = Infinity;
    for (const p of data.paths) best = Math.min(best, segDist(p, x, z));
    return best - (PATH_HALF_WIDTH + (patch(x * 2, z * 2) - 0.5) * 0.4);
  };
  // Beach sand: beyond the inner shore line AND below the grass line (so cliffs stay grassy up to their edge).
  const shoreField: Field = (x, z) => Math.max(innerAt(data, Math.atan2(z, x)) - 0.4 - Math.hypot(x, z), baseHeight(data, x, z) - BEACH_TOP);
  const pond = data.pond;
  const fields: Field[] = [shoreField, (x, z) => plazaDist(x, z) - PLAZA_R, ...PLAZA_RINGS.map((r): Field => (x, z) => plazaDist(x, z) - r), pathField];
  if (pond) fields.push((x, z) => Math.hypot(x - pond.x, z - pond.z) - pond.r - 0.7);
  /** Farther than this from a boundary (at the centroid) a face cannot touch it. */
  const REACH = 2.6;

  const face = (a: number, b: number, d: number) => {
    const ya = vy[a];
    const yb = vy[b];
    const yd = vy[d];
    const fx = (vx[a] + vx[b] + vx[d]) / 3;
    const fz = (vz[a] + vz[b] + vz[d]) / 3;
    if (ya < deepLimit && yb < deepLimit && yd < deepLimit && Math.hypot(fx, fz) > data.maxR + 5) return;
    // Sea bed and cliffs are properties of the whole (uncut) face.
    const h = (ya + yb + yd) / 3;
    const slope = (Math.max(ya, yb, yd) - Math.min(ya, yb, yd)) / STEP;
    let parts: Tri[] = [[vx[a], ya, vz[a], vx[b], yb, vz[b], vx[d], yd, vz[d]]];
    for (const f of fields) if (Math.abs(f(fx, fz)) < REACH) parts = splitByField(parts, f);
    for (const t of parts) {
      const cx = (t[0] + t[3] + t[6]) / 3;
      const cz = (t[2] + t[5] + t[8]) / 3;
      if (h < -0.04) {
        c.copy(sand).lerp(deep, smoothstep(-0.05, -2.0, h));
      } else if (slope > 0.62) {
        c.copy(rock).offsetHSL(0, 0, (patch(fx * 3, fz * 3) - 0.5) * 0.08);
      } else if (shoreField(cx, cz) < 0 || (pond !== null && Math.hypot(cx - pond.x, cz - pond.z) - pond.r < 0.7)) {
        c.copy(sand).offsetHSL(0, 0, (patch(fx * 4, fz * 4) - 0.5) * 0.05);
        if (snowy) c.lerp(snow, 0.45);
      } else {
        const pd = plazaDist(cx, cz);
        if (pd < PLAZA_R) {
          c.copy(Math.floor(pd / PLAZA_RING_STEP) % 2 === 0 ? paving : pavingAlt);
          if (snowy) c.lerp(snow, 0.35);
        } else if (pathField(cx, cz) < 0) {
          c.copy(path);
          if (snowy) c.lerp(snow, 0.4);
        } else {
          // Grass tone comes from the uncut face, so a cut never shows as a seam inside the meadow.
          const p = patch(fx, fz);
          c.copy(p > 0.55 ? grassAlt : grass).lerp(grassAlt, smoothstep(0.45, 0.65, p) * 0.5);
          c.offsetHSL(0, 0, (jitter(fx * 2.3, fz * 2.3) - 0.5) * 0.025);
          if (snowy) c.lerp(snow, data.rules.alwaysSnow ? 0.3 : 0.82);
        }
      }
      for (let k = 0; k < 9; k++) pos.push(t[k]);
      col.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b);
    }
  };

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * side + i;
      const b = a + 1;
      const d = a + side;
      const e = d + 1;
      if ((i + j) % 2 === 0) {
        face(a, d, b);
        face(b, d, e);
      } else {
        face(a, d, e);
        face(a, e, b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** Terrain without the pier (the pier is its own model). */
function terrainHeightNoPier(data: IslandData, x: number, z: number): number {
  return baseHeight(data, x, z);
}

export const WATER_INNER_R = 36;
/** Outer edge of the sea (beyond the camera's far reach at any zoom). */
export const WATER_FAR_R = 320;
/** Opacity of the animated inner sea; the far sea is opaque. */
const WATER_ALPHA = 0.86;

/**
 * The whole sea in one geometry: a polar disc with denser rings near the shore, plus one far ring out to the
 * horizon (it used to be a second mesh).
 * Attributes read by the water shader (materials.ts):
 *  - color (RGBA): shallow tint where the floor is high, deep further out; alpha 1 on the far ring.
 *  - aAmp: wave amplitude factor (fades to 0 toward the far ring, which stays flat).
 *  - aShore: metres seaward of the waterline (≤ 0 over land and ponds) for the shore band and second foam line.
 */
export function buildWater(data: IslandData): { geo: THREE.BufferGeometry } {
  const radii: number[] = [0, 5, 9, 12];
  for (let r = 13.5; r <= WATER_INNER_R + 1e-6; r += 1.1) radii.push(Math.min(r, WATER_INNER_R));
  if (radii[radii.length - 1] < WATER_INNER_R) radii.push(WATER_INNER_R);
  radii.push(WATER_FAR_R);
  const seg = 72;
  const pal = data.def.palette;
  const deep = new THREE.Color(pal.water).multiplyScalar(0.82);
  const far = new THREE.Color(pal.water).multiplyScalar(0.8);
  const shallow = new THREE.Color(pal.water).lerp(tmp.set('#d8fff6'), 0.45);
  const positions: number[] = [];
  const colors: number[] = [];
  const amp: number[] = [];
  const shore: number[] = [];
  for (let ri = 0; ri < radii.length; ri++) {
    const r = radii[ri];
    const count = ri === 0 ? 1 : seg;
    for (let s = 0; s < count; s++) {
      const a = (s / seg) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const outer = r >= WATER_INNER_R - 0.01;
      positions.push(x, r > WATER_INNER_R ? -0.01 : 0, z);
      if (r > WATER_INNER_R) c.copy(far);
      else c.copy(deep).lerp(shallow, smoothstep(-2.4, -0.2, terrainHeight(data, x, z)));
      colors.push(c.r, c.g, c.b, outer ? 1 : WATER_ALPHA);
      amp.push(outer ? 0 : 1 - smoothstep(WATER_INNER_R - 6, WATER_INNER_R, r));
      shore.push(r - waterlineAt(data, a));
    }
  }
  const idx: number[] = [];
  for (let s = 0; s < seg; s++) idx.push(0, 1 + ((s + 1) % seg), 1 + s);
  for (let ri = 1; ri < radii.length - 1; ri++) {
    const base = 1 + (ri - 1) * seg;
    const next = base + seg;
    for (let s = 0; s < seg; s++) {
      const s1 = (s + 1) % seg;
      idx.push(base + s, base + s1, next + s);
      idx.push(base + s1, next + s1, next + s);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 4));
  geo.setAttribute('aAmp', new THREE.BufferAttribute(new Float32Array(amp), 1));
  geo.setAttribute('aShore', new THREE.BufferAttribute(new Float32Array(shore), 1));
  const normals = new Float32Array(positions.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return { geo };
}

/** Foam ribbon along the shoreline (+ pond rim). */
export function buildFoam(data: IslandData): THREE.BufferGeometry {
  const seg = 160;
  const pos: number[] = [];
  const ring = (cx: number, cz: number, rAt: (a: number) => number, inW: number, outW: number) => {
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2;
      const a1 = ((s + 1) / seg) * Math.PI * 2;
      const r0 = rAt(a0);
      const r1 = rAt(a1);
      const p = (a: number, r: number): [number, number, number] => [cx + Math.cos(a) * r, 0.05, cz + Math.sin(a) * r];
      const i0 = p(a0, r0 - inW);
      const o0 = p(a0, r0 + outW);
      const i1 = p(a1, r1 - inW);
      const o1 = p(a1, r1 + outW);
      pos.push(...i0, ...i1, ...o0, ...i1, ...o1, ...o0);
    }
  };
  ring(0, 0, (a) => waterlineAt(data, a), 0.3, 0.45);
  if (data.pond) {
    const pond = data.pond;
    ring(pond.x, pond.z, () => pond.r + 0.05, 0.15, 0.25);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  const normals = new Float32Array(pos.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.computeBoundingSphere();
  return g;
}
