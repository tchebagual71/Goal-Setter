import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../content';
import { getIslandData } from '../gen/island';
import { buildTerrain } from './terrainGeometry';

describe('terrain mesh', () => {
  it('stays a small, single, valid mesh on every island (edge cuts add few triangles)', () => {
    for (const island of CONTENT.islands) {
      const data = getIslandData(island.id);
      const t0 = performance.now();
      const g = buildTerrain(data, false);
      const ms = performance.now() - t0;
      const pos = g.getAttribute('position');
      const col = g.getAttribute('color');
      const tris = pos.count / 3;
      expect(Number.isInteger(tris)).toBe(true);
      expect(col.count).toBe(pos.count);
      // The uncut grid is ~4.5–6.5k triangles; cutting along paths, plaza rings and the shore adds a few thousand at most.
      expect(tris, island.id).toBeGreaterThan(3000);
      expect(tris, island.id).toBeLessThan(9500);
      // One assertion per mesh, not per vertex: hundreds of thousands of expect() calls took seconds on their own.
      let notFinite = 0;
      for (let i = 0; i < pos.array.length; i++) if (!Number.isFinite(pos.array[i])) notFinite++;
      expect(notFinite, `${island.id} broken coordinates`).toBe(0);
      const normal = g.getAttribute('normal');
      let shortest = Infinity;
      for (let i = 0; i < normal.count; i++) shortest = Math.min(shortest, Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)));
      expect(shortest, `${island.id} normals`).toBeGreaterThan(0.99);
      expect(ms, `${island.id} build time`).toBeLessThan(1500);
    }
  });
});
