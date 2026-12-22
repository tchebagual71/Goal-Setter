/**
 * Organic modelling helpers for the avatar: lofts, swept locks and head-hugging shells. OWNER: avatar.
 * All return plain indexed BufferGeometry with position, smooth normal, uv and an optional per-vertex `shade`
 * (a brightness multiplier baked into the vertex colour: folds, roots, strand grooves). Pure geometry, no React.
 */
import * as THREE from 'three';

export type V3 = [number, number, number];

export interface MeshData {
  pos: number[];
  uv: number[];
  shade: number[];
  idx: number[];
}

export const newMesh = (): MeshData => ({ pos: [], uv: [], shade: [], idx: [] });

const weldKey = (x: number, y: number, z: number) => `${Math.round(x * 5e3)},${Math.round(y * 5e3)},${Math.round(z * 5e3)}`;

/** Normals averaged across vertices that share a position (uv seams, collapsed poles), so closed forms shade smoothly. */
export function weldedNormals(pos: ArrayLike<number>, idx: ArrayLike<number>): Float32Array {
  const n = pos.length / 3;
  const ids = new Int32Array(n);
  const map = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const k = weldKey(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    let id = map.get(k);
    if (id === undefined) {
      id = map.size;
      map.set(k, id);
    }
    ids[i] = id;
  }
  const acc = new Float32Array(map.size * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3;
    const b = idx[t + 1] * 3;
    const c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a];
    const uy = pos[b + 1] - pos[a + 1];
    const uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a];
    const vy = pos[c + 1] - pos[a + 1];
    const vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    for (const v of [idx[t], idx[t + 1], idx[t + 2]]) {
      const j = ids[v] * 3;
      acc[j] += nx;
      acc[j + 1] += ny;
      acc[j + 2] += nz;
    }
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const j = ids[i] * 3;
    const l = Math.hypot(acc[j], acc[j + 1], acc[j + 2]) || 1;
    out[i * 3] = acc[j] / l;
    out[i * 3 + 1] = acc[j + 1] / l;
    out[i * 3 + 2] = acc[j + 2] / l;
  }
  return out;
}

export function toGeometry(m: MeshData): THREE.BufferGeometry {
  // Drop zero-area triangles (collapsed poles) so they neither cost anything nor disturb the normals.
  const idx: number[] = [];
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [m.idx[t], m.idx[t + 1], m.idx[t + 2]];
    const k = [a, b, c].map((i) => weldKey(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]));
    if (k[0] === k[1] || k[1] === k[2] || k[0] === k[2]) continue;
    idx.push(a, b, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(weldedNormals(m.pos, idx), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(m.shade, 1));
  g.setIndex(idx);
  return g;
}

/** Stitch a (rows × cols) vertex grid already pushed to `m` starting at `base`. */
export function stitch(m: MeshData, base: number, rows: number, cols: number, flip = false): void {
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = base + r * cols + c;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      if (flip) m.idx.push(a, b, d, b, e, d);
      else m.idx.push(a, d, b, b, d, e);
    }
  }
}

export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const gauss = (x: number, w: number): number => Math.exp(-(x * x) / (w * w));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Piecewise-linear lookup in [x, y] pairs sorted by x (clamped at the ends). */
export function pwl(table: readonly (readonly [number, number])[], x: number): number {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [x1, y1] = table[i];
    if (x <= x1) {
      const [x0, y0] = table[i - 1];
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return table[table.length - 1][1];
}

/** Smooth (Catmull-Rom) lookup of one column of a table sorted by its first column. */
export function curve(table: readonly (readonly number[])[], col: number, x: number): number {
  const n = table.length;
  const up = table[n - 1][0] > table[0][0];
  const X = (i: number) => (up ? table[i][0] : -table[i][0]);
  const q = up ? x : -x;
  if (q <= X(0)) return table[0][col];
  if (q >= X(n - 1)) return table[n - 1][col];
  let i = 0;
  while (i < n - 2 && X(i + 1) < q) i++;
  const p = (k: number) => table[clamp(k, 0, n - 1)][col];
  const t = (q - X(i)) / (X(i + 1) - X(i));
  // Slopes limited to the neighbouring secants so profiles never overshoot into a bulge.
  const sec = (k: number) => (k < 0 || k >= n - 1 ? 0 : (p(k + 1) - p(k)) / (X(k + 1) - X(k)));
  const slope = (k: number) => {
    const a = sec(k - 1);
    const b = sec(k);
    if (k <= 0) return b;
    if (k >= n - 1) return a;
    return a * b <= 0 ? 0 : Math.sign(a) * Math.min(Math.abs(a + b) / 2, 2 * Math.abs(a), 2 * Math.abs(b));
  };
  const h = X(i + 1) - X(i);
  const m0 = slope(i) * h;
  const m1 = slope(i + 1) * h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p(i) + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * p(i + 1) + (t3 - t2) * m1;
}

export interface Ring {
  y: number;
  rx: number;
  rz: number;
  cx?: number;
  cz?: number;
  shade?: number;
}

export interface LoftOpts {
  seg?: number;
  /** Close the ends (default: both). */
  capTop?: boolean;
  capBottom?: boolean;
  /** Angular opening centred on the front (+Z), radians. */
  gap?: number;
  /** Extra radius per vertex: folds, scallops. `t` runs 0 (first ring) .. 1 (last). */
  bump?: (az: number, t: number) => number;
  /** Shade multiplier per vertex, on top of the ring's. */
  tone?: (az: number, t: number) => number;
  /** Pattern tiles around the form (integer keeps the seam invisible). Default from the circumference. */
  tiles?: number;
}

/** Metres covered by one pattern tile on lofted clothes (the pattern texture repeats 4×3 per uv unit). */
const TILE = 0.17;

/** Surface through horizontal elliptical rings. Rings may go up or down; az 0 faces +Z, +X at a quarter turn. */
export function loft(rings: Ring[], o: LoftOpts = {}): THREE.BufferGeometry {
  const seg = o.seg ?? 16;
  const gap = o.gap ?? 0;
  const m = newMesh();
  const list = [...rings];
  const first = rings[0];
  const last = rings[rings.length - 1];
  if (o.capBottom !== false && gap === 0) list.unshift({ ...first, rx: 0, rz: 0 });
  if (o.capTop !== false && gap === 0) list.push({ ...last, rx: 0, rz: 0 });
  const up = last.y >= first.y;
  const maxR = Math.max(...rings.map((r) => (r.rx + r.rz) / 2));
  const tiles = o.tiles ?? Math.max(1, Math.round((2 * Math.PI * maxR) / TILE));
  let len = 0;
  const lead = o.capBottom !== false && gap === 0 ? 1 : 0;
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (i > 0) len += Math.hypot(r.y - list[i - 1].y, r.rx - list[i - 1].rx);
    const t = clamp((i - lead) / Math.max(1, rings.length - 1));
    for (let j = 0; j <= seg; j++) {
      const az = gap / 2 + (j / seg) * (Math.PI * 2 - gap);
      const b = r.rx > 0 && o.bump ? o.bump(az, t) : 0;
      m.pos.push((r.cx ?? 0) + Math.sin(az) * (r.rx + b), r.y, (r.cz ?? 0) + Math.cos(az) * (r.rz + b));
      m.uv.push(((j / seg) * tiles) / 4, len / TILE / 3);
      m.shade.push((r.shade ?? 1) * (o.tone ? o.tone(az, t) : 1));
    }
  }
  stitch(m, 0, list.length, seg + 1, up);
  return toGeometry(m);
}

/** Resample a sparse profile [y, rx, rz, cz] into `rows` smooth rings between y0 and y1, each `out` wider. */
export function profileRings(table: readonly (readonly number[])[], y0: number, y1: number, rows: number, out = 0): Ring[] {
  return Array.from({ length: rows }, (_, i) => {
    const y = lerp(y0, y1, i / (rows - 1));
    return { y, rx: curve(table, 1, y) + out, rz: curve(table, 2, y) + out, cz: curve(table, 3, y) };
  });
}

export interface SweepOpts {
  seg?: number;
  steps?: number;
  /** Direction the flat side faces at a point (defaults to away from the origin). */
  facing?: (p: V3, t: number) => V3;
  /** Half width and half thickness along the path. */
  width: (t: number) => number;
  thick: (t: number) => number;
  tone?: (t: number, around: number) => number;
  /** Flatten the side facing inwards (hair locks hug the head). */
  flatBack?: number;
}

/** Tube with an elliptical section swept along a smooth curve through `pts`: hair locks, braids, straps. */
export function sweep(pts: V3[], o: SweepOpts): THREE.BufferGeometry {
  const seg = o.seg ?? 6;
  const steps = o.steps ?? 6;
  const path = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
  const m = newMesh();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    path.getPoint(t, P);
    path.getTangent(t, T);
    const f = o.facing ? o.facing([P.x, P.y, P.z], t) : [P.x, P.y, P.z];
    N.set(f[0], f[1], f[2]);
    N.addScaledVector(T, -N.dot(T));
    if (N.lengthSq() < 1e-8) N.set(0, 0, 1).addScaledVector(T, -T.z);
    N.normalize();
    B.crossVectors(N, T).normalize();
    const w = o.width(t);
    const h = o.thick(t);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const c = Math.cos(a) * w;
      let s = Math.sin(a) * h;
      if (s < 0) s *= 1 - (o.flatBack ?? 0);
      m.pos.push(P.x + B.x * c + N.x * s, P.y + B.y * c + N.y * s, P.z + B.z * c + N.z * s);
      m.uv.push(j / seg / 4, t);
      m.shade.push(o.tone ? o.tone(t, a) : 1);
    }
  }
  // End caps: fans to the path ends.
  const cols = seg + 1;
  stitch(m, 0, steps + 1, cols, true);
  for (const end of [0, steps]) {
    path.getPoint(end / steps, P);
    const c = m.pos.length / 3;
    m.pos.push(P.x, P.y, P.z);
    m.uv.push(0, end / steps);
    m.shade.push(o.tone ? o.tone(end / steps, Math.PI / 2) : 1);
    for (let j = 0; j < seg; j++) {
      const a = end * cols + j;
      if (end === 0) m.idx.push(c, a + 1, a);
      else m.idx.push(c, a, a + 1);
    }
  }
  return toGeometry(m);
}

/** Smooth ellipsoid with a brightness tone, optionally flattened below `floor` (fraction of ry). */
export function blob(rx: number, ry: number, rz: number, w = 14, h = 10, o: { floor?: number; tone?: (x: number, y: number, z: number) => number } = {}): THREE.BufferGeometry {
  const m = newMesh();
  for (let i = 0; i <= h; i++) {
    const th = (i / h) * Math.PI;
    for (let j = 0; j <= w; j++) {
      const az = (j / w) * Math.PI * 2;
      const x = Math.sin(th) * Math.sin(az);
      let y = Math.cos(th);
      const z = Math.sin(th) * Math.cos(az);
      if (o.floor !== undefined && y < -o.floor) y = -o.floor;
      m.pos.push(x * rx, y * ry, z * rz);
      m.uv.push(j / w, 1 - i / h);
      m.shade.push(o.tone ? o.tone(x, y, z) : 1);
    }
  }
  stitch(m, 0, h + 1, w + 1);
  return toGeometry(m);
}
