import { describe, expect, it } from 'vitest';
import { getIsland } from '../../content';
import { ISLAND_IDS, type Vec2 } from '../../core/types';
import { crowdsShop, decorWorldRect, generateIsland, getIslandData, SHOP_CLEARANCE } from './island';
import { baseHeight, groundWalkable, rectDist, terrainHeight } from './shape';

const near = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

describe('island generation', () => {
  it('is deterministic for every island', () => {
    for (const id of ISLAND_IDS) {
      const a = generateIsland(getIsland(id));
      const b = generateIsland(getIsland(id));
      expect(a.layout).toEqual(b.layout);
      expect(a.props).toEqual(b.props);
      expect(a.structures).toEqual(b.structures);
      expect(baseHeight(a, 3.3, -2.1)).toBe(baseHeight(b, 3.3, -2.1));
    }
  });

  it('islands differ from each other', () => {
    const sigs = new Set(ISLAND_IDS.map((id) => JSON.stringify(getIslandData(id).layout.landmarkSlots[0])));
    expect(sigs.size).toBe(ISLAND_IDS.length);
  });

  it('keeps every landmark slot clear of the shop stall', () => {
    for (const id of ISLAND_IDS) {
      const d = getIslandData(id);
      for (const s of d.layout.landmarkSlots) {
        expect(crowdsShop(s, d.layout.shop), `${id} slot ${JSON.stringify(s)}`).toBe(false);
        expect(near(s, d.layout.shop)).toBeGreaterThanOrEqual(SHOP_CLEARANCE);
      }
    }
  });

  for (const id of ISLAND_IDS) {
    describe(id, () => {
      const d = getIslandData(id);
      const L = d.layout;
      const clearOfObstacles = (p: Vec2, pad = 0) => d.obstacles.every((o) => near(o, p) >= o.r + pad);

      it('has a sensible radius and enough spots', () => {
        expect(L.radius).toBeGreaterThanOrEqual(20);
        expect(L.radius).toBeLessThanOrEqual(26);
        expect(L.villagerSpots.length).toBeGreaterThanOrEqual(6);
        expect(L.landmarkSlots.length).toBeGreaterThanOrEqual(6);
      });

      it('key points are walkable and clear', () => {
        const pts = [L.playerSpawn, L.dock, d.shopFront, d.dockFront, ...L.villagerSpots, ...L.landmarkSlots];
        for (const p of pts) {
          expect(groundWalkable(d, p.x, p.z), `${id} walkable ${JSON.stringify(p)}`).toBe(true);
          expect(clearOfObstacles(p, 0.35), `${id} clear ${JSON.stringify(p)}`).toBe(true);
        }
      });

      it('landmark slots are spread out and flat', () => {
        for (let i = 0; i < L.landmarkSlots.length; i++) {
          const s = L.landmarkSlots[i];
          for (let j = i + 1; j < L.landmarkSlots.length; j++) expect(near(s, L.landmarkSlots[j])).toBeGreaterThan(4);
          expect(clearOfObstacles(s, 2)).toBe(true);
          const h0 = terrainHeight(d, s.x, s.z);
          for (const [dx, dz] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) {
            expect(Math.abs(terrainHeight(d, s.x + dx, s.z + dz) - h0)).toBeLessThan(0.12);
          }
          expect(rectDist(d.decorRect, s.x, s.z)).toBeGreaterThan(2.5);
          expect(near(s, L.plaza)).toBeGreaterThan(4);
        }
      });

      it('villager spots do not overlap each other or landmark slots', () => {
        for (let i = 0; i < L.villagerSpots.length; i++) {
          for (let j = i + 1; j < L.villagerSpots.length; j++) expect(near(L.villagerSpots[i], L.villagerSpots[j])).toBeGreaterThan(2);
          for (const s of L.landmarkSlots) expect(near(L.villagerSpots[i], s)).toBeGreaterThan(3);
        }
      });

      it('decor area is 12x10, walkable, flat and free of props/obstacles', () => {
        const a = L.decorArea;
        expect(a.maxX - a.minX + 1).toBe(12);
        expect(a.maxZ - a.minZ + 1).toBe(10);
        const r = decorWorldRect(a);
        for (const o of d.obstacles) expect(rectDist(r, o.x, o.z)).toBeGreaterThan(o.r);
        for (const p of d.props) expect(rectDist(r, p.x, p.z)).toBeGreaterThan(0);
        let minH = Infinity;
        let maxH = -Infinity;
        for (let x = a.minX; x <= a.maxX; x++)
          for (let z = a.minZ; z <= a.maxZ; z++) {
            expect(groundWalkable(d, x, z), `${id} decor cell ${x},${z}`).toBe(true);
            const h = terrainHeight(d, x, z);
            minH = Math.min(minH, h);
            maxH = Math.max(maxH, h);
          }
        expect(maxH - minH).toBeLessThan(0.15);
      });

      it('dock sits on the shoreline with a walkable pier into the water', () => {
        const p = d.pier;
        const end = { x: p.x + p.dirX * (p.length - 0.5), z: p.z + p.dirZ * (p.length - 0.5) };
        expect(groundWalkable(d, end.x, end.z)).toBe(true);
        expect(baseHeight(d, end.x, end.z)).toBeLessThan(0);
        expect(terrainHeight(d, end.x, end.z)).toBeCloseTo(p.deckY, 5);
      });

      it('has a healthy number of props', () => {
        expect(d.props.length).toBeGreaterThan(150);
        expect(d.props.filter((p) => p.type !== 'flower' && p.type !== 'tuft').length).toBeGreaterThan(30);
      });
    });
  }
});
