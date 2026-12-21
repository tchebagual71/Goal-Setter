/**
 * Splits terrain triangles along the zero contour of a 2D field (path edge, plaza rim, shoreline…), so a colour
 * boundary follows the real curve instead of the triangle grid. Pieces stay in the plane of their parent triangle,
 * so shading is unchanged and nothing can z-fight.
 *
 * Every decision is local to an EDGE (and computed from its end points in a canonical order): two triangles that
 * share an edge always cut it at exactly the same point, which keeps the mesh watertight.
 */

/** One triangle: ax, ay, az, bx, by, bz, cx, cy, cz. */
export type Tri = number[];
/** Signed field over the ground plane; the boundary is where it crosses 0 (negative = inside). */
export type Field = (x: number, z: number) => number;

const inside = (v: number) => v < 0;

/** a before b in a fixed total order, so an edge is always walked in the same direction. */
function ordered(ax: number, az: number, bx: number, bz: number): boolean {
  return ax < bx || (ax === bx && az <= bz);
}

/** Point on edge a→b where the field changes sign (bisection: fields are distances, not linear). */
function crossing(f: Field, t: Tri, a: number, b: number, out: number[]): void {
  let ia = a * 3;
  let ib = b * 3;
  if (!ordered(t[ia], t[ia + 2], t[ib], t[ib + 2])) {
    const s = ia;
    ia = ib;
    ib = s;
  }
  const insideA = inside(f(t[ia], t[ia + 2]));
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 7; i++) {
    const m = (lo + hi) / 2;
    if (inside(f(t[ia] + (t[ib] - t[ia]) * m, t[ia + 2] + (t[ib + 2] - t[ia + 2]) * m)) === insideA) lo = m;
    else hi = m;
  }
  // Keep clear of the end points: no zero-area slivers.
  const k = Math.min(0.96, Math.max(0.04, (lo + hi) / 2));
  out.push(t[ia] + (t[ib] - t[ia]) * k, t[ia + 1] + (t[ib + 1] - t[ia + 1]) * k, t[ia + 2] + (t[ib + 2] - t[ia + 2]) * k);
}

function midpoint(t: Tri, a: number, b: number, out: number[]): void {
  const ia = a * 3;
  const ib = b * 3;
  out.push((t[ia] + t[ib]) / 2, (t[ia + 1] + t[ib + 1]) / 2, (t[ia + 2] + t[ib + 2]) / 2);
}

const vert = (t: Tri, i: number): number[] => [t[i * 3], t[i * 3 + 1], t[i * 3 + 2]];

/** Cut one triangle whose corners are not all on the same side. */
function cut(f: Field, t: Tri, sa: boolean, sb: boolean, sc: boolean, out: Tri[]): void {
  if (sa === sb && sb === sc) {
    out.push(t);
    return;
  }
  // Rotate so corner 0 is the one alone on its side (winding is preserved).
  const lone = sa !== sb && sa !== sc ? 0 : sb !== sa && sb !== sc ? 1 : 2;
  const i0 = lone;
  const i1 = (lone + 1) % 3;
  const i2 = (lone + 2) % 3;
  const p: number[] = [];
  const q: number[] = [];
  crossing(f, t, i0, i1, p);
  crossing(f, t, i0, i2, q);
  const a = vert(t, i0);
  const b = vert(t, i1);
  const c = vert(t, i2);
  out.push([...a, ...p, ...q], [...p, ...b, ...c], [...p, ...c, ...q]);
}

/**
 * Split `tris` along `f = 0`. A thin feature can pass between two corners that are both outside it; such an edge
 * (same side at both ends, other side at its midpoint) is halved first so the feature is not lost.
 */
export function splitByField(tris: readonly Tri[], f: Field): Tri[] {
  const out: Tri[] = [];
  const mids: number[][] = [[], [], []];
  for (const t of tris) {
    const s = [inside(f(t[0], t[2])), inside(f(t[3], t[5])), inside(f(t[6], t[8]))];
    let halved = 0;
    for (let e = 0; e < 3; e++) {
      const a = e;
      const b = (e + 1) % 3;
      mids[e].length = 0;
      if (s[a] !== s[b]) continue;
      const mx = (t[a * 3] + t[b * 3]) / 2;
      const mz = (t[a * 3 + 2] + t[b * 3 + 2]) / 2;
      if (inside(f(mx, mz)) !== s[a]) {
        midpoint(t, a, b, mids[e]);
        halved++;
      }
    }
    if (halved === 0) {
      cut(f, t, s[0], s[1], s[2], out);
      continue;
    }
    // Fan the triangle around its halved edges, then cut each part. A midpoint is on the far side of its edge's ends.
    const ring: { p: number[]; s: boolean }[] = [];
    for (let e = 0; e < 3; e++) {
      ring.push({ p: vert(t, e), s: s[e] });
      if (mids[e].length) ring.push({ p: [...mids[e]], s: !s[e] });
    }
    const cx = ring.reduce((n, r) => n + r.p[0], 0) / ring.length;
    const cy = ring.reduce((n, r) => n + r.p[1], 0) / ring.length;
    const cz = ring.reduce((n, r) => n + r.p[2], 0) / ring.length;
    const sCenter = inside(f(cx, cz));
    for (let i = 0; i < ring.length; i++) {
      const u = ring[i];
      const v = ring[(i + 1) % ring.length];
      cut(f, [...u.p, ...v.p, cx, cy, cz], u.s, v.s, sCenter, out);
    }
  }
  return out;
}

/** Ground-plane area of a triangle (tests). */
export function triArea(t: Tri): number {
  return Math.abs((t[3] - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (t[5] - t[2])) / 2;
}
