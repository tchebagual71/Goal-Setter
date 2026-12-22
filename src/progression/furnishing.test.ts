/** Placement layers, walls, undo/redo, migration, sets, shop shelf and wishlist, with the real furnishing pieces. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../world', () => import('./test-fixtures').then((m) => m.worldMock));
vi.mock('../avatar', () => import('./test-fixtures').then((m) => m.avatarMock));
vi.mock('../villagers', () => import('./test-fixtures').then((m) => m.villagersMock));
vi.mock('../content', () => import('./test-fixtures').then((m) => m.contentMockWithFurnishings()));

import { FURNISHINGS, setPieces } from '../content/items/furnish';
import { bus } from '../core/events';
import { setFrozenTime } from '../core/time';
import type { CompletionRecord } from '../core/types';
import { useUI } from '../core/ui-store';
import { setProgressionContent } from './content-source';
import { useDecor } from './decor-store';
import { HOME_ROOM_NODES, homeRoomArea } from './home';
import { __resetProgressionListeners, initProgression } from './listeners';
import { modelBounds, pieceInfo } from './mount';
import type { PlacedPiece } from './placement';
import { setProgressList, setReward } from './sets';
import { computeShopStock, LOCAL_PICKS } from './shop-logic';
import {
  checkFurnishSets, grant, handleTaskCompleted, hydrateProgress, placementProblemFor, resetProgress, revertCompletion, serializeProgress, settleWallPieces, shopStock, surfaceAt, useProgress, wishGoal, WISHLIST_MAX
} from './store';
import { FIXTURE_CONTENT, FIXTURE_ITEMS, mockState, worldMock } from './test-fixtures';
import { nearestWall, nudgeOnWall, ROW_Y, sideWallHeight, wallPose, wallProblem, wallSlots } from './walls';

const TABLE = 'furniture_clover_breakfast_table'; // 2x1 with a clear top
const RUG = 'decor_clover_patch_rug'; // 2x2
const LAMP = 'lighting_milk_jug_lamp'; // small
const HERBS = 'plant_windowsill_herbs'; // small
const SETTEE = 'furniture_clover_settee';
const FRAME = 'wall_pressed_flower_frame';
const CLOCK = 'wall_little_house_clock';
const RACK = 'wall_oar_coat_rack'; // 2 wide

const p = () => useProgress.getState();
const d = () => useDecor.getState();
const give = (...ids: string[]) => {
  const inventory: Record<string, number> = { ...p().inventory };
  for (const id of ids) inventory[id] = (inventory[id] ?? 0) + 1;
  useProgress.setState({ inventory });
};
const put = (id: string, x: number, z: number, rot: 0 | 1 | 2 | 3 = 0, row?: 0 | 1) => {
  give(id);
  const out = p().placeItem(id, 'home', x, z, rot, row);
  if (!out) throw new Error(`could not place ${id}: ${placementProblemFor(id, 'home', x, z, rot, undefined, row)}`);
  return out;
};
const problem = (id: string, x: number, z: number, rot: 0 | 1 | 2 | 3 = 0, row: 0 | 1 = 1, ignore?: string) => placementProblemFor(id, 'home', x, z, rot, ignore, row);
/** Everything the player owns, wherever it is. */
const owned = () => {
  const all: Record<string, number> = { ...p().inventory };
  for (const q of p().placed) all[q.itemId] = (all[q.itemId] ?? 0) + 1;
  return all;
};

const big = homeRoomArea(2);

beforeEach(() => {
  setProgressionContent({ ...FIXTURE_CONTENT, pack: { ...FIXTURE_CONTENT.pack, items: [...FIXTURE_ITEMS, ...FURNISHINGS] } });
  resetProgress();
  mockState.obstacles.clear();
  setFrozenTime(new Date(2026, 11, 21, 12).getTime());
  worldMock.useWorld.setState({ location: 'home', currentIsland: 'sprout-cove' });
  useProgress.setState({ home: { ...p().home, tasksBest: 10 }, claimedUnlocks: HOME_ROOM_NODES.map((n) => n.id), inventory: {}, placed: [], discovered: [], coins: 0 });
  useUI.setState({ decorating: true, toasts: [] });
  d().forget();
});
afterEach(() => {
  __resetProgressionListeners();
  setFrozenTime(null);
  worldMock.useWorld.setState({ location: 'island' });
});

describe('piece info', () => {
  it('every furnishing fits its wall row, tabletop or rug layer', () => {
    for (const i of FURNISHINGS) {
      const info = pieceInfo(i);
      const b = modelBounds(i.model!.parts);
      const h = b.max[1] - b.min[1];
      if (info.mount === 'wall') {
        expect(h, i.id).toBeLessThanOrEqual(info.tall ? 1.05 : 0.62);
        expect(b.min[2], i.id).toBeGreaterThan(-0.06);
        expect(b.max[2], i.id).toBeLessThan(0.45);
        expect(b.max[0] - b.min[0], i.id).toBeLessThanOrEqual(i.model!.footprint[0]);
      }
      if (info.mount === 'rug') expect(b.max[1], i.id).toBeLessThanOrEqual(0.06);
      if (info.mount === 'small') {
        expect(Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]), i.id).toBeLessThanOrEqual(0.7);
        expect(h, i.id).toBeLessThanOrEqual(0.8);
      }
      if (info.top !== null) expect(Math.abs(b.max[1] - info.top), i.id).toBeLessThan(0.2);
    }
  });

  it('treats an un-annotated wall item as a wall piece at home', () => {
    expect(pieceInfo(FIXTURE_ITEMS.find((i) => i.id === 'wall_clock')!)).toMatchObject({ mount: 'wall', tall: true });
    expect(pieceInfo(FIXTURE_ITEMS.find((i) => i.id === 'furniture_chair')!).mount).toBe('floor');
  });
});

describe('rugs', () => {
  it('lie under furniture in either order, but not under each other', () => {
    put(RUG, 0, -4);
    expect(problem(TABLE, 0, -4)).toBeNull();
    put(TABLE, 0, -4);
    expect(problem(RUG, 1, -4)).toBe('overlap');
    put(SETTEE, -4, -6);
    expect(problem(RUG, -4, -6)).toBeNull();
  });

  it('may cross the doorway and never block walking', () => {
    expect(problem(RUG, 0, -1)).toBeNull();
    expect(problem('furniture_chair', 0, 0)).toBe('doorway');
    put(RUG, 0, -4);
    expect(mockState.obstacles.size).toBe(0);
    put(TABLE, 0, -4);
    expect(mockState.obstacles.size).toBe(2);
  });
});

describe('small pieces on tables', () => {
  it('stand on a clear top, one per cell', () => {
    const t = put(TABLE, 0, -4);
    expect(surfaceAt('home', 0, -4)).toEqual({ uid: t.uid, top: 0.75 });
    expect(problem(LAMP, 0, -4)).toBeNull();
    put(LAMP, 0, -4);
    expect(problem(HERBS, 0, -4)).toBe('overlap');
    expect(problem(HERBS, 1, -4)).toBeNull();
    expect(problem('furniture_chair', 0, -4)).toBe('overlap');
  });

  it('need a surface: a settee is not one', () => {
    put(SETTEE, 0, -4);
    expect(problem(LAMP, 0, -4)).toBe('overlap');
    expect(problem(LAMP, 3, -4)).toBeNull();
  });

  it('ride along when the table moves and turns, and stay on it', () => {
    const t = put(TABLE, 0, -4);
    const lamp = put(LAMP, 0, -4);
    const herbs = put(HERBS, 1, -4);
    for (const [x, z, rot] of [[2, -6, 0], [2, -6, 1], [-3, -5, 2], [-3, -5, 3], [0, -4, 0]] as const) {
      expect(p().moveItem(t.uid, x, z, rot)).toBe(true);
      const at = (id: string) => p().placed.find((q) => q.uid === id)!;
      for (const r of [lamp, herbs]) expect(surfaceAt('home', at(r.uid).x, at(r.uid).z)?.uid).toBe(t.uid);
      expect([at(lamp.uid).x, at(lamp.uid).z]).not.toEqual([at(herbs.uid).x, at(herbs.uid).z]);
    }
    expect(p().placed.find((q) => q.uid === lamp.uid)).toMatchObject({ x: 0, z: -4, rot: 0 });
  });

  it('settle onto the floor when the table is put away', () => {
    const t = put(TABLE, 0, -4);
    const lamp = put(LAMP, 0, -4);
    p().storeItem(t.uid);
    expect(surfaceAt('home', 0, -4)).toBeNull();
    expect(p().placed).toEqual([lamp]);
    expect(problem(TABLE, 0, -4)).toBe('overlap');
  });
});

describe('walls', () => {
  it('need a wall in front of them, and mind windows, lamps and low stretches', () => {
    expect(problem(FRAME, 0, -4)).toBe('needsWall');
    expect(problem(FRAME, 0, -4, 2)).toBe('needsWall');
    expect(problem(FRAME, 3, big.minZ)).toBe('window');
    expect(problem(FRAME, -1, big.minZ, 0, 0)).toBeNull();
    expect(problem(FRAME, big.minX, big.minZ, 1)).toBeNull();
    expect(problem(FRAME, big.maxX, big.minZ + 1, 3)).toBeNull();
    expect(problem(FRAME, big.minX, big.maxZ, 1)).toBe('lowWall');
    expect(problem(FRAME, big.maxX + 1, big.minZ, 3)).toBe('outside');
    expect(sideWallHeight(big, big.maxZ)).toBeLessThan(sideWallHeight(big, big.minZ));
  });

  it('ignore the furniture below, and each other in different rows or cells', () => {
    put(SETTEE, big.minX + 1, big.minZ + 1);
    put(FRAME, big.minX, big.minZ + 1, 1, 1);
    expect(problem(CLOCK, big.minX, big.minZ + 1, 1, 1)).toBe('overlap');
    expect(problem(CLOCK, big.minX, big.minZ + 1, 1, 0)).toBeNull();
    // Tall panels need both rows.
    expect(problem('wall_clock', big.minX, big.minZ + 1, 1)).toBe('overlap');
    expect(problem('wall_clock', big.minX, big.minZ + 2, 1)).toBeNull();
    expect(problem('furniture_chair', big.minX, big.minZ + 3)).toBeNull();
  });

  it('save the lower row only when it is used, and survive a save round trip', () => {
    const up = put(FRAME, big.minX, big.minZ, 1, 1);
    const low = put(CLOCK, big.minX, big.minZ, 1, 0);
    expect('row' in up).toBe(false);
    expect(low.row).toBe(0);
    const back = hydrateProgress(JSON.parse(JSON.stringify(serializeProgress())));
    expect(back.placed).toEqual(p().placed);
  });

  it('wide pieces cover two slots and sit flush with the wall', () => {
    const piece = { footprint: [2, 1], x: big.minX, z: big.minZ + 1, rot: 1 as const, row: 1 as const, tall: false };
    expect(wallSlots(piece)).toHaveLength(2);
    expect(wallProblem(piece, 2)).toBeNull();
    expect(wallPose(piece, 2)).toMatchObject({ x: big.minX - 0.49, y: ROW_Y[1] });
    expect(problem(RACK, big.minX, big.minZ, 1)).toBeNull();
  });

  it('finds the nearest wall and walks around the corner with the arrows', () => {
    expect(nearestWall(0, big.minZ + 1, [1, 1], 2)).toEqual({ x: 0, z: big.minZ, rot: 0 });
    expect(nearestWall(big.minX, -3, [1, 1], 2)).toEqual({ x: big.minX, z: -3, rot: 1 });
    const corner = { x: big.minX, z: big.minZ, rot: 0 as const, row: 1 as const };
    const left = nudgeOnWall(corner, -1, 0, [1, 1], 2);
    expect(left).toEqual({ x: big.minX, z: big.minZ, rot: 1, row: 1 });
    expect(nudgeOnWall(left, 0, -1, [1, 1], 2)).toEqual(corner);
    expect(nudgeOnWall(corner, 0, 1, [1, 1], 2).row).toBe(0);
  });
});

describe('moving in older wall pieces', () => {
  const old = (uid: string, x: number, z: number, rot: 0 | 1 | 2 | 3 = 0): PlacedPiece => ({ uid, itemId: 'wall_clock', islandId: 'home', x, z, rot });

  it('hangs pieces that stood on the floor, keeping every one', () => {
    useProgress.setState({ placed: [old('a', 0, -4), old('b', 2, -4, 2), old('c', big.minX + 1, -7, 1), { uid: 't', itemId: TABLE, islandId: 'home', x: 0, z: -3, rot: 0 }] });
    const before = owned();
    expect(settleWallPieces()).toEqual({ moved: 3, packed: 0 });
    expect(owned()).toEqual(before);
    for (const q of p().placed) expect(problem(q.itemId, q.x, q.z, q.rot, q.row ?? 1, q.uid), q.uid).toBeNull();
    expect(p().placed.find((q) => q.uid === 'c')).toMatchObject({ x: big.minX, rot: 1 });
    expect(p().placed.map((q) => q.uid)).toEqual(['a', 'b', 'c', 't']);
    expect(settleWallPieces()).toEqual({ moved: 0, packed: 0 });
  });

  it('packs what the walls have no room for', () => {
    useProgress.setState({ claimedUnlocks: [], placed: Array.from({ length: 30 }, (_, i) => old(`w${i}`, 0, -2)) });
    const r = settleWallPieces();
    expect(r.packed).toBeGreaterThan(0);
    expect(r.moved + r.packed).toBe(30);
    expect(owned()).toEqual({ wall_clock: 30 });
  });

  it('leaves garden panels standing where they are', () => {
    useProgress.setState({ placed: [{ ...old('g', 1, 1), islandId: 'sprout-cove' }] });
    expect(settleWallPieces()).toEqual({ moved: 0, packed: 0 });
    expect(p().placed[0]).toMatchObject({ x: 1, z: 1 });
  });

  it('runs on load, and carries pictures outward when the room grows', () => {
    initProgression();
    useProgress.setState({ claimedUnlocks: [], placed: [old('a', 0, -2)] });
    bus.emit('save:loaded', { fresh: false });
    expect(useUI.getState().toasts.some((t) => t.text.includes('hang on the walls'))).toBe(true);
    const small = p().placed[0];
    expect(problem(small.itemId, small.x, small.z, small.rot, 1, small.uid)).toBeNull();
    useProgress.setState({ claimedUnlocks: HOME_ROOM_NODES.map((n) => n.id) });
    bus.emit('unlock:claimed', { node: { id: HOME_ROOM_NODES[1].id } as never });
    const grown = p().placed[0];
    expect(problem(grown.itemId, grown.x, grown.z, grown.rot, 1, grown.uid)).toBeNull();
    expect(grown).not.toEqual(small);
  });
});

describe('undo and redo', () => {
  it('steps back and forward through place, move and store', () => {
    give(TABLE);
    d().startPlacing(TABLE);
    d().setCursor(0, -4);
    expect(d().confirm()).toBe(true);
    const id = p().placed[0].uid;
    d().startMoving(id);
    d().setCursor(2, -6);
    d().rotate();
    expect(d().confirm()).toBe(true);
    d().startMoving(id);
    d().storeSelected();
    expect(p().placed).toEqual([]);
    expect(d().past).toHaveLength(3);
    expect(d().undo()).toBe(true);
    expect(p().placed[0]).toMatchObject({ x: 2, z: -6, rot: 1 });
    expect(p().inventory[TABLE]).toBeUndefined();
    expect(d().undo()).toBe(true);
    expect(p().placed[0]).toMatchObject({ x: 0, z: -4, rot: 0 });
    expect(d().undo()).toBe(true);
    expect(p().placed).toEqual([]);
    expect(p().inventory[TABLE]).toBe(1);
    expect(d().undo()).toBe(false);
    expect(d().redo() && d().redo()).toBe(true);
    expect(p().placed[0]).toMatchObject({ x: 2, z: -6, rot: 1 });
    // A new change drops the redo line.
    d().startMoving(id);
    d().setCursor(0, -4);
    d().confirm();
    expect(d().redo()).toBe(false);
    expect(owned()).toEqual({ [TABLE]: 1 });
  });

  it('stores everything in this place as one step, and leaves the garden alone', () => {
    put(TABLE, 0, -4);
    put(LAMP, 0, -4);
    put(FRAME, big.minX, big.minZ, 1);
    useProgress.setState({ placed: [...p().placed, { uid: 'g', itemId: 'outdoor_mailbox', islandId: 'sprout-cove', x: 1, z: 1, rot: 0 }] });
    const before = p().placed;
    const all = owned();
    expect(d().storeAll()).toBe(3);
    expect(p().placed.map((q) => q.uid)).toEqual(['g']);
    expect(owned()).toEqual(all);
    expect(d().undo()).toBe(true);
    expect(p().placed).toEqual(before);
    expect(owned()).toEqual(all);
    expect(mockState.obstacles.size).toBeGreaterThan(0);
  });

  it('never brings back a piece the player no longer owns', () => {
    const t = put(TABLE, 0, -4);
    d().startMoving(t.uid);
    d().storeSelected();
    useProgress.setState({ inventory: {} });
    expect(d().undo()).toBe(false);
    expect(owned()).toEqual({});
    expect(d().past).toEqual([]);
  });

  it('forgets history when the session ends', () => {
    initProgression();
    const t = put(TABLE, 0, -4);
    d().startMoving(t.uid);
    d().storeSelected();
    expect(d().past).toHaveLength(1);
    useUI.getState().setDecorating(false);
    expect(d().past).toEqual([]);
  });
});

describe('wall ghost', () => {
  it('starts on a free slot and moves wall to wall', () => {
    give(FRAME);
    expect(d().startPlacing(FRAME)).toBe(true);
    expect(d().valid).toBe(true);
    d().setCursor(big.minX, big.minZ + 1);
    expect(d()).toMatchObject({ x: big.minX, z: big.minZ + 1, rot: 1 });
    const seen = new Set<number>();
    for (let i = 0; i < 3; i++) {
      d().rotate();
      seen.add(d().rot);
    }
    expect([...seen].sort()).toEqual([0, 1, 3]);
    d().setCursor(big.minX, big.minZ + 1);
    d().toggleRow();
    if (d().row !== 0) d().toggleRow();
    expect(d().confirm()).toBe(true);
    expect(p().placed[0]).toMatchObject({ itemId: FRAME, x: big.minX, rot: 1, row: 0 });
  });
});

describe('set completion', () => {
  const tea = () => [...setPieces('tea')];

  it('pays a small thank-you exactly once', () => {
    const pieces = tea();
    const { reward } = setProgressList([]).find((s) => s.set.id === 'tea')!;
    grant({ coins: 0, stars: 0, xp: 0, items: pieces.slice(0, -1) }, 'gift');
    expect(p().setsClaimed ?? []).not.toContain('tea');
    expect(p().coins).toBe(0);
    grant({ coins: 0, stars: 0, xp: 0, items: pieces.slice(-1) }, 'gift');
    expect(p().setsClaimed).toEqual(['tea']);
    expect(p().coins).toBe(reward);
    checkFurnishSets();
    grant({ coins: 0, stars: 0, xp: 0, items: pieces }, 'gift');
    expect(p().coins).toBe(reward);
    expect(hydrateProgress(JSON.parse(JSON.stringify(serializeProgress()))).setsClaimed).toEqual(['tea']);
  });

  it('also counts the last piece when it is bought, and never pays for the set', () => {
    const pieces = tea();
    useProgress.setState({ discovered: pieces.slice(1), coins: 5000, stars: 300 });
    const price = FURNISHINGS.find((i) => i.id === pieces[0])!.price;
    expect(p().buy(pieces[0])).toBe(true);
    const { reward } = setProgressList([]).find((s) => s.set.id === 'tea')!;
    expect(p().coins).toBe(5000 - price + reward);
    for (const s of setProgressList([])) expect(s.reward).toBeLessThan(s.pieces.reduce((n, i) => n + i.price, 0) * 0.15);
    expect(setReward([{ price: 10 }])).toBe(50);
    expect(setReward([{ price: 99999 }])).toBe(300);
  });

  it('undoing the task that dropped the last piece and doing it again does not pay twice', () => {
    const pieces = tea();
    useProgress.setState({ discovered: pieces.slice(0, -1), coins: 0 });
    const last = pieces[pieces.length - 1];
    const reward = { coins: 10, stars: 1, xp: 5, items: [last] };
    const record = {
      id: 'r1', taskId: 't1', taskTitle: 'x', category: 'home', size: 'M', goalId: null, wasOverdue: false, at: 0, dayKey: '2026-12-21',
      reward: { ...reward, base: { coins: 10, stars: 1, xp: 5 }, bonuses: [], comboMultiplier: 1, tasksToday: 1, streakDays: 1, drop: last }, spawnedTaskId: null
    } as unknown as CompletionRecord;
    handleTaskCompleted(record);
    const paid = p().coins;
    expect(p().setsClaimed).toEqual(['tea']);
    revertCompletion(record);
    handleTaskCompleted({ ...record, id: 'r2' });
    expect(p().coins).toBeLessThanOrEqual(paid);
    expect(p().setsClaimed).toEqual(['tea']);
  });
});

describe('shop shelf', () => {
  const pool = [...FIXTURE_ITEMS, ...FURNISHINGS];
  const ids = (l: { id: string }[]) => l.map((i) => i.id);

  it('is the same all day on one island, and changes by day and by island', () => {
    const at = (day: string, island?: 'sprout-cove' | 'lantern-bay') => ids(computeShopStock(pool, day, 200, 'winter', 8, island));
    expect(at('2026-12-21', 'sprout-cove')).toEqual(at('2026-12-21', 'sprout-cove'));
    expect(at('2026-12-21', 'sprout-cove')).not.toEqual(at('2026-12-22', 'sprout-cove'));
    expect(at('2026-12-21', 'sprout-cove')).not.toEqual(at('2026-12-21', 'lantern-bay'));
    expect(new Set(at('2026-12-21', 'sprout-cove')).size).toBe(8);
  });

  it("leads with a few pieces of the island's own set, and respects stars", () => {
    useProgress.setState({ stars: 200 });
    const lantern = new Set(setPieces('lantern'));
    const shelf = shopStock('2026-12-21', 'lantern-bay');
    expect(shelf).toHaveLength(8);
    expect(shelf.slice(0, LOCAL_PICKS).every((i) => lantern.has(i.id))).toBe(true);
    useProgress.setState({ stars: 5 });
    for (const i of shopStock('2026-12-21', 'lantern-bay')) expect(i.unlockStars).toBeLessThanOrEqual(5);
  });
});

describe('wishlist and new markers', () => {
  it('pins, focuses and counts down to the first pin', () => {
    const tub = FURNISHINGS.find((i) => i.id === 'furniture_clawfoot_tub')!;
    useProgress.setState({ coins: 30, stars: 0 });
    p().toggleWish(TABLE);
    p().toggleWish(tub.id);
    p().focusWish(tub.id);
    expect(wishGoal()).toMatchObject({ coinsToGo: tub.price - 30, starsToGo: tub.unlockStars });
    expect(wishGoal(p())).toBe(wishGoal(p()));
    p().toggleWish(tub.id);
    expect(p().wishlist).toEqual([TABLE]);
    for (const i of FURNISHINGS) if (!p().wishlist?.includes(i.id)) p().toggleWish(i.id);
    expect(p().wishlist!.length).toBeLessThanOrEqual(WISHLIST_MAX);
    p().toggleWish('nope');
    expect(p().wishlist).not.toContain('nope');
  });

  it('marks new finds until the bag has been seen', () => {
    grant({ coins: 0, stars: 0, xp: 0, items: [LAMP] }, 'gift');
    expect(p().bagNew).toContain(LAMP);
    p().markBagSeen();
    expect(p().bagNew ?? []).toEqual([]);
  });

  it('tolerates damaged values in a save', () => {
    const s = hydrateProgress({ ...(JSON.parse(JSON.stringify(serializeProgress())) as object), setsClaimed: 'x', wishlist: [1, null, TABLE], bagNew: {}, shopSeenStars: 'no' });
    expect(s.wishlist).toEqual([TABLE]);
    expect(Array.isArray(s.setsClaimed ?? [])).toBe(true);
    expect(Array.isArray(s.bagNew ?? [])).toBe(true);
  });
});
