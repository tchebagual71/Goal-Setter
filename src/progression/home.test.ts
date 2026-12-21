import { describe, expect, it } from 'vitest';
import type { ItemCategory, PlacedItem } from '../core/types';
import {
  canPlaceIn,
  clampStyleIndex,
  HOME_DOOR_CELLS,
  HOME_ROOM_NODES,
  HOME_ROOM_SIZES,
  HOME_STAGE_TASKS,
  homeHintText,
  homeProgress,
  homeProgressText,
  homeRoomArea,
  homeRoomLevelFor,
  homeStageFor,
  homeWindowCount,
  isHomeDoorCell,
  packIndoorPlacements,
  placeKindOf
} from './home';

describe('home stages', () => {
  it('derives the stage from lifetime finished tasks', () => {
    expect([0, 1, 2, 4, 5, 9, 10, 500].map(homeStageFor)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(homeStageFor(-3)).toBe(0);
    expect(homeStageFor(Number.NaN)).toBe(0);
    expect(HOME_STAGE_TASKS).toEqual([0, 2, 5, 10]);
  });

  it('describes progress toward the next stage and the finished home', () => {
    expect(homeProgress(3)).toMatchObject({ stage: 1, finished: false, nextAt: 5, toNext: 2, toFinish: 7 });
    expect(homeProgressText(3)).toBe('Home: 3 of 5 tasks to the next stage');
    expect(homeHintText(3)).toBe('Home: 7 more tasks');
    expect(homeHintText(9)).toBe('Home: 1 more task');
    expect(homeProgress(10)).toMatchObject({ stage: 3, finished: true, toNext: 0, toFinish: 0 });
    expect(homeHintText(10)).toBeNull();
  });
});

describe('home room', () => {
  it('grows with the Star Tree nodes and keeps every earlier cell', () => {
    expect(homeRoomLevelFor([])).toBe(0);
    expect(homeRoomLevelFor([HOME_ROOM_NODES[0].id])).toBe(1);
    expect(homeRoomLevelFor([HOME_ROOM_NODES[1].id])).toBe(2);
    expect(HOME_ROOM_NODES.map((n) => n.starCost)).toEqual([40, 100]);
    let prev = homeRoomArea(0);
    for (const level of [0, 1, 2] as const) {
      const a = homeRoomArea(level);
      expect(a.maxX - a.minX + 1).toBe(HOME_ROOM_SIZES[level]);
      expect(a.maxZ - a.minZ + 1).toBe(HOME_ROOM_SIZES[level]);
      expect(a.maxZ).toBe(0);
      expect(a.minX).toBeLessThanOrEqual(prev.minX);
      expect(a.maxX).toBeGreaterThanOrEqual(prev.maxX);
      expect(a.minZ).toBeLessThanOrEqual(prev.minZ);
      for (const c of HOME_DOOR_CELLS) expect(c.x >= a.minX && c.x <= a.maxX && c.z === a.maxZ).toBe(true);
      prev = a;
    }
    expect([0, 1, 2].map((l) => homeWindowCount(l as 0 | 1 | 2))).toEqual([1, 1, 2]);
  });

  it('keeps the doorway cells free', () => {
    expect(isHomeDoorCell(-1, 0)).toBe(true);
    expect(isHomeDoorCell(0, 0)).toBe(true);
    expect(isHomeDoorCell(1, 0)).toBe(false);
    expect(isHomeDoorCell(0, -1)).toBe(false);
  });

  it('clamps saved style indexes', () => {
    expect(clampStyleIndex(2, 4)).toBe(2);
    expect(clampStyleIndex(9, 4)).toBe(0);
    expect(clampStyleIndex('1', 4)).toBe(0);
    expect(clampStyleIndex(-1, 4)).toBe(0);
  });
});

describe('where things go', () => {
  const cat = (category: ItemCategory) => ({ category });
  it('sorts categories into indoor, garden and both', () => {
    expect((['furniture', 'decor', 'lighting', 'collectible'] as const).map((c) => placeKindOf(cat(c)))).toEqual(['indoor', 'indoor', 'indoor', 'indoor']);
    expect(placeKindOf(cat('outdoor'))).toBe('garden');
    expect(placeKindOf(cat('plant'))).toBe('both');
    expect(placeKindOf(cat('wall'))).toBe('both');
    expect(canPlaceIn(cat('furniture'), 'home')).toBe(true);
    expect(canPlaceIn(cat('furniture'), 'sprout-cove')).toBe(false);
    expect(canPlaceIn(cat('outdoor'), 'home')).toBe(false);
    expect(canPlaceIn(cat('outdoor'), 'blossom-key')).toBe(true);
    expect(canPlaceIn(cat('plant'), 'home') && canPlaceIn(cat('plant'), 'sprout-cove')).toBe(true);
  });

  it('packs indoor pieces left out on islands and leaves the rest alone', () => {
    const cats: Record<string, ItemCategory> = { chair: 'furniture', lamp: 'lighting', gnome: 'outdoor', fern: 'plant' };
    const at = (uid: string, itemId: string, islandId: PlacedItem['islandId']): PlacedItem => ({ uid, itemId, islandId, x: 0, z: 0, rot: 0 });
    const placed = [at('a', 'chair', 'sprout-cove'), at('b', 'gnome', 'sprout-cove'), at('c', 'lamp', 'blossom-key'), at('d', 'fern', 'sprout-cove'), at('e', 'chair', 'home'), at('f', 'chair', 'sprout-cove')];
    const r = packIndoorPlacements(placed, { chair: 1 }, (id) => (cats[id] ? { category: cats[id] } : undefined));
    expect(r.placed.map((p) => p.uid)).toEqual(['b', 'd', 'e']);
    expect(r.packed.map((p) => p.uid)).toEqual(['a', 'c', 'f']);
    expect(r.inventory).toEqual({ chair: 3, lamp: 1 });
    // Running it again changes nothing.
    const again = packIndoorPlacements(r.placed, r.inventory, (id) => (cats[id] ? { category: cats[id] } : undefined));
    expect(again.packed).toHaveLength(0);
    expect(again.inventory).toEqual(r.inventory);
  });
});
