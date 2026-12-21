import { describe, expect, it } from 'vitest';
import { splitByField, triArea, type Field, type Tri } from './edgeSplit';

/** A jittered grid of triangles on a tilted plane, like the terrain mesh. */
function grid(n = 8, step = 1.15): Tri[] {
  const at = (i: number, j: number): [number, number, number] => {
    const edge = i === 0 || j === 0 || i === n || j === n;
    const x = i * step + (edge ? 0 : Math.sin(i * 12.9 + j * 78.2) * 0.25);
    const z = j * step + (edge ? 0 : Math.cos(i * 4.1 + j * 9.7) * 0.25);
    return [x, 0.3 * x - 0.1 * z, z];
  };
  const out: Tri[] = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = at(i, j);
      const b = at(i + 1, j);
      const d = at(i, j + 1);
      const e = at(i + 1, j + 1);
      out.push([...a, ...d, ...b], [...b, ...d, ...e]);
    }
  }
  return out;
}

const circle = (cx: number, cz: number, r: number): Field => (x, z) => Math.hypot(x - cx, z - cz) - r;
/** A thin straight path, narrower than a grid cell. */
const strip = (halfWidth: number): Field => (x, z) => Math.abs(x - z) / Math.SQRT2 - halfWidth;
const total = (tris: readonly Tri[]) => tris.reduce((n, t) => n + triArea(t), 0);

describe('splitByField', () => {
  it('leaves triangles that do not touch the boundary untouched', () => {
    const tris = grid();
    const out = splitByField(tris, circle(100, 100, 3));
    expect(out).toHaveLength(tris.length);
    expect(out[0]).toBe(tris[0]);
  });

  it('covers exactly the same ground (no gaps, no overlaps)', () => {
    const tris = grid();
    for (const f of [circle(4.6, 4.6, 3.1), circle(4, 5, 1.3), strip(0.5), strip(0.3)]) {
      expect(total(splitByField(tris, f))).toBeCloseTo(total(tris), 6);
    }
  });

  it('keeps every piece in the plane of its parent', () => {
    for (const t of splitByField(grid(), circle(4.6, 4.6, 3.1))) {
      for (let v = 0; v < 3; v++) expect(t[v * 3 + 1]).toBeCloseTo(0.3 * t[v * 3] - 0.1 * t[v * 3 + 2], 9);
    }
  });

  it('puts every piece on one side of the boundary, so its edge follows the curve', () => {
    const f = circle(4.6, 4.6, 3.1);
    const out = splitByField(grid(), f);
    let cutArea = 0;
    for (const t of out) {
      const corners = [f(t[0], t[2]), f(t[3], t[5]), f(t[6], t[8])];
      // Corners are either all inside, all outside, or (new vertices) on the boundary itself.
      const tol = 0.02;
      const mixed = corners.some((c) => c < -tol) && corners.some((c) => c > tol);
      if (mixed) cutArea += triArea(t);
    }
    expect(cutArea).toBe(0);
    // The inside pieces add up to the disc: the stair-stepped area error is gone.
    const insideArea = out.filter((t) => f((t[0] + t[3] + t[6]) / 3, (t[2] + t[5] + t[8]) / 3) < 0).reduce((n, t) => n + triArea(t), 0);
    expect(Math.abs(insideArea - Math.PI * 3.1 * 3.1) / (Math.PI * 3.1 * 3.1)).toBeLessThan(0.02);
  });

  it('does not lose a path that slips between two corners', () => {
    const f = strip(0.3);
    const out = splitByField(grid(), f);
    const insideArea = out.filter((t) => f((t[0] + t[3] + t[6]) / 3, (t[2] + t[5] + t[8]) / 3) < 0).reduce((n, t) => n + triArea(t), 0);
    // 0.6 m wide strip along the diagonal of the 9.2 m grid.
    const expected = 0.6 * (9.2 * Math.SQRT2) - 0.3 * 0.6;
    expect(Math.abs(insideArea - expected) / expected).toBeLessThan(0.08);
  });

  it('cuts a shared edge at the same point from both sides (watertight)', () => {
    const f = circle(4.6, 4.6, 3.1);
    const out = splitByField(grid(), f);
    const key = (x: number, y: number, z: number) => `${x.toFixed(9)},${y.toFixed(9)},${z.toFixed(9)}`;
    const edges = new Map<string, number>();
    for (const t of out) {
      for (let e = 0; e < 3; e++) {
        const a = key(t[e * 3], t[e * 3 + 1], t[e * 3 + 2]);
        const n = ((e + 1) % 3) * 3;
        const b = key(t[n], t[n + 1], t[n + 2]);
        const k = a < b ? `${a}|${b}` : `${b}|${a}`;
        edges.set(k, (edges.get(k) ?? 0) + 1);
      }
    }
    // Interior edges are shared by exactly two pieces; only the outer border of the grid is used once.
    const once = [...edges.values()].filter((n) => n === 1).length;
    expect([...edges.values()].every((n) => n <= 2)).toBe(true);
    expect(once).toBe(8 * 4);
  });

  it('adds only a modest number of triangles', () => {
    const tris = grid();
    expect(splitByField(tris, circle(4.6, 4.6, 3.1)).length).toBeLessThan(tris.length * 1.6);
  });
});
