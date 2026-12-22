/** Low-poly faceted terrain mesh + sea geometry for an island. */
import * as THREE from 'three';
import type { IslandData } from '../gen/island';
import { smoothstep } from '../gen/noise';
import { baseHeight, innerAt, LAND_Y, SEA_FLOOR, segDist, waterlineAt } from '../gen/shape';
import { splitByField, type Field, type Tri } from './edgeSplit';

const STEP = 1.15;
const PATH_HALF_WIDTH = 0.78;
/** Sand reaches up the shore slope to this height. */
const BEACH_TOP = 0.75;
export const PLAZA_R = 4.3;
const PLAZA_RING_STEP = 1.3;
/** Radii where the plaza paving changes tone. */
const PLAZA_RINGS = [1.3, 2.6, 3.9];

/** Face kinds written to the `aMat` attribute (read by the ground shader, materials.ts). */
export const GROUND_GRASS = 0;
export const GROUND_SAND = 1;
export const GROUND_PATH = 2;
export const GROUND_PLAZA = 3;
export const GROUND_ROCK = 4;
export const GROUND_SEABED = 5;
/** `aField` distances are clamped to ± this many metres (the inland side of the sand line to `INLAND_REACH`). */
const FIELD_REACH = 3;
const INLAND_REACH = 14;

const OFF_PATH: [number, number] = [9, 0];

const c = new THREE.Color();
const tmp = new THREE.Color();

/** The island's three sea tones (shallow, mid, deep) and its wet-sand / sea-bed tones, from its palette. */
export function seaTones(data: IslandData): { shallow: THREE.Color; mid: THREE.Color; deep: THREE.Color; sand: THREE.Color; bed: THREE.Color } {
  const pal = data.def.palette;
  const mid = new THREE.Color(pal.water);
  const shallow = new THREE.Color(pal.water).lerp(tmp.set('#e2fff6'), 0.62);
  const deep = new THREE.Color(pal.water).offsetHSL(0.04, 0.08, -0.2);
  return { shallow, mid, deep, sand: new THREE.Color(pal.sand), bed: new THREE.Color(pal.water).offsetHSL(0.01, 0, -0.1) };
}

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

  // Ground tones are the palette's, a touch deeper and richer, so props, flowers and characters stand out on them.
  const grass = new THREE.Color(pal.grass).offsetHSL(0, 0.06, -0.035);
  const grassAlt = new THREE.Color(pal.grassAlt).offsetHSL(0, 0.06, -0.045);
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
  /**
   * Per vertex: what the face is (GROUND_*), and (signed metres inland of the sand line, signed metres to the
   * path edge, metres across the nearest path from its centre line, metres along it).
   */
  const mat: number[] = [];
  const field: number[] = [];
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
  // The height only decides near the shore: farther inland than the tallest ground is high, the distance wins.
  const tallest = LAND_Y + 0.2 + data.plateaus.reduce((m, p) => Math.max(m, p.h), 0) - BEACH_TOP;
  const shoreField: Field = (x, z) => {
    const inland = innerAt(data, Math.atan2(z, x)) - 0.4 - Math.hypot(x, z);
    return inland > tallest ? inland : Math.max(inland, baseHeight(data, x, z) - BEACH_TOP);
  };
  const pond = data.pond;
  const fields: Field[] = [shoreField, (x, z) => plazaDist(x, z) - PLAZA_R, ...PLAZA_RINGS.map((r): Field => (x, z) => plazaDist(x, z) - r), pathField];
  if (pond) fields.push((x, z) => Math.hypot(x - pond.x, z - pond.z) - pond.r - 0.7);
  /** Sand of the beach or of the pond rim (negative inside), clamped: the shader only needs it near the edge. */
  const sandField = (x: number, z: number): number => {
    const f = pond ? Math.min(shoreField(x, z), Math.hypot(x - pond.x, z - pond.z) - pond.r - 0.7) : shoreField(x, z);
    return Math.max(-FIELD_REACH, Math.min(INLAND_REACH, f));
  };
  /** Position on the nearest path: signed metres across and metres along (from its plaza end). */
  const pathAt = (x: number, z: number, cx: number, cz: number): [number, number] => {
    // The segment is chosen by the face's centroid, so all three corners measure the same path.
    let best = data.paths[0];
    for (const p of data.paths) if (segDist(p, cx, cz) < segDist(best, cx, cz)) best = p;
    if (!best) return [9, 0];
    const len = Math.hypot(best.bx - best.ax, best.bz - best.az) || 1;
    const ux = (best.bx - best.ax) / len;
    const uz = (best.bz - best.az) / len;
    return [(z - best.az) * ux - (x - best.ax) * uz, (x - best.ax) * ux + (z - best.az) * uz];
  };
  const clampField = (v: number): number => Math.max(-FIELD_REACH, Math.min(FIELD_REACH, v));
  // The two fields at the grid's own vertices, worked out once (each vertex belongs to about six faces).
  const sandAtVertex = new Float32Array(side * side).fill(NaN);
  const pathAtVertex = new Float32Array(side * side).fill(NaN);
  const pushVertexFields = (k: number, uncut: boolean, x: number, z: number): void => {
    if (!uncut) {
      field.push(sandField(x, z), clampField(pathField(x, z)));
      return;
    }
    if (Number.isNaN(sandAtVertex[k])) {
      sandAtVertex[k] = sandField(x, z);
      pathAtVertex[k] = clampField(pathField(x, z));
    }
    field.push(sandAtVertex[k], pathAtVertex[k]);
  };
  const corners = [0, 0, 0];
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
    // Sea bed and rock are painted from height alone: no cuts and no distances (they are most of the mesh).
    const plain = h < -0.04 || slope > 0.62;
    if (!plain) for (const f of fields) if (Math.abs(f(fx, fz)) < REACH) parts = splitByField(parts, f);
    const uncut = parts.length === 1;
    corners[0] = a;
    corners[1] = b;
    corners[2] = d;
    for (const t of parts) {
      const cx = (t[0] + t[3] + t[6]) / 3;
      const cz = (t[2] + t[5] + t[8]) / 3;
      let m: number;
      if (h < -0.04) {
        m = GROUND_SEABED;
        c.copy(sand).lerp(deep, smoothstep(-0.05, -2.0, h));
      } else if (slope > 0.62) {
        m = GROUND_ROCK;
        c.copy(rock).offsetHSL(0, 0, (patch(fx * 3, fz * 3) - 0.5) * 0.08);
      } else if (shoreField(cx, cz) < 0 || (pond !== null && Math.hypot(cx - pond.x, cz - pond.z) - pond.r < 0.7)) {
        m = GROUND_SAND;
        c.copy(sand).offsetHSL(0, 0, (patch(fx * 4, fz * 4) - 0.5) * 0.03);
        if (snowy) c.lerp(snow, 0.45);
      } else {
        const pd = plazaDist(cx, cz);
        if (pd < PLAZA_R) {
          m = GROUND_PLAZA;
          c.copy(Math.floor(pd / PLAZA_RING_STEP) % 2 === 0 ? paving : pavingAlt);
          if (snowy) c.lerp(snow, 0.35);
        } else if (pathField(cx, cz) < 0) {
          m = GROUND_PATH;
          c.copy(path);
          if (snowy) c.lerp(snow, 0.4);
        } else {
          // Grass tone comes from the uncut face, so a cut never shows as a seam inside the meadow. The large
          // painted tone shapes are drawn by the ground shader; here the faces only differ by a breath.
          m = GROUND_GRASS;
          const p = patch(fx, fz);
          c.copy(grass).lerp(grassAlt, smoothstep(0.35, 0.7, p) * 0.55);
          c.offsetHSL(0, 0, (jitter(fx * 2.3, fz * 2.3) - 0.5) * 0.012);
          if (snowy) c.lerp(snow, data.rules.alwaysSnow ? 0.3 : 0.82);
        }
      }
      for (let k = 0; k < 9; k++) pos.push(t[k]);
      col.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b);
      mat.push(m, m, m);
      if (plain) for (let k = 0; k < 12; k++) field.push(9);
      else {
        for (let k = 0; k < 3; k++) {
          const x = t[k * 3];
          const z = t[k * 3 + 2];
          pushVertexFields(corners[k], uncut, x, z);
          field.push(...(m === GROUND_PATH ? pathAt(x, z, cx, cz) : OFF_PATH));
        }
      }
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
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(mat), 1));
  g.setAttribute('aField', new THREE.BufferAttribute(new Float32Array(field), 4));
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
/**
 * The whole sea in one geometry: a polar disc with denser rings near the shore, plus one far ring out to the
 * horizon (it used to be a second mesh).
 * Attributes read by the water shader (materials.ts), which paints every tone itself:
 *  - color (RGBA): white; alpha is 1 on the far ring (always opaque) and 0 on the animated inner sea.
 *  - aAmp: wave amplitude factor (fades to 0 toward the far ring, which stays flat).
 *  - aShore: metres seaward of the waterline (≤ 0 over land and ponds): depth bands, foam, clear shallows.
 */
export function buildWater(data: IslandData): { geo: THREE.BufferGeometry } {
  const radii: number[] = [0, 5, 9, 12];
  for (let r = 13.5; r <= WATER_INNER_R + 1e-6; r += 1.1) radii.push(Math.min(r, WATER_INNER_R));
  if (radii[radii.length - 1] < WATER_INNER_R) radii.push(WATER_INNER_R);
  radii.push(WATER_FAR_R);
  const seg = 72;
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
      colors.push(1, 1, 1, outer ? 1 : 0);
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

