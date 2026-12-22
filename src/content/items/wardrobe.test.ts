import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { ISLAND_IDS, type Rarity, type Season } from '../../core/types';
import { G } from '../../avatar/geo';
import { getIsland, getItem, validateContent } from '../index';
import { getWearableModel, ITEMS, WARDROBE, WARDROBE_SETS, wardrobeSetOf, wearableKind } from './index';
import { bloom, facing, KIND_SLOT, KIND_WEAR, type WearableModel } from './wardrobe-model';

/** Ceilings per item, both sides of mirrored parts counted. The heaviest built-in styles have 2,984 triangles (puffer) and 17 meshes (flower crown). */
const MAX_TRIANGLES = 2600;
const MAX_MESHES = 17;
const FIXED_MATS = ['main', 'mainD', 'accent', 'skin', 'white', 'dark', 'gold', 'glass', 'leaf'];
const HEX = /^#[0-9a-f]{6}$/;
const ANCHORS = ['torso', 'head', 'armL', 'armR', 'handL', 'handR', 'legL', 'legR', 'cape', 'wingL', 'wingR', 'tail'];

const geometry = (shape: string, size: number[]): THREE.BufferGeometry => (G as unknown as Record<string, (...n: number[]) => THREE.BufferGeometry>)[shape]!(...size);
const triangles = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
const cost = (m: WearableModel) =>
  m.parts.reduce((t, p) => ({ meshes: t.meshes + (p.sym ? 2 : 1), tris: t.tris + triangles(geometry(p.shape, p.size)) * (p.sym ? 2 : 1) }), { meshes: 0, tris: 0 });

describe('wardrobe items', () => {
  it('adds a large collection with unique ids and names, all registered and valid', () => {
    expect(WARDROBE.length).toBeGreaterThanOrEqual(120);
    expect(new Set(WARDROBE.map((i) => i.id)).size).toBe(WARDROBE.length);
    for (const i of WARDROBE) {
      expect(getItem(i.id), i.id).toBe(i);
      expect(ITEMS.filter((x) => x.name === i.name), `duplicate name ${i.name}`).toHaveLength(1);
      expect(i.description.length, i.id).toBeLessThanOrEqual(100);
    }
    expect(validateContent().filter((p) => WARDROBE.some((i) => p.includes(i.id)))).toEqual([]);
  });

  it('comes only from real tasks: bought with coins, or a drop, gift or level reward on top of that', () => {
    for (const i of WARDROBE) {
      expect(i.sources, i.id).toContain('shop');
      expect(i.price, i.id).toBeGreaterThan(0);
      for (const s of i.sources) expect(['shop', 'drop', 'gift', 'level'], i.id).toContain(s);
    }
  });

  it('keeps basics cheap and spreads prices across the bands', () => {
    const basics = WARDROBE_SETS.find((s) => s.id === 'set_everyday_easy')!.itemIds.map((id) => getItem(id)!);
    for (const b of basics) expect(b.price, b.id).toBeLessThanOrEqual(120);
    // Every wear slot except one-pieces has something a first good day of tasks can buy.
    for (const wear of ['hat', 'top', 'bottom', 'shoes', 'neck', 'back', 'held', 'glasses', 'accessory']) {
      expect(WARDROBE.some((i) => i.outfit!.wear === wear && i.price <= 150 && i.unlockStars <= 75), wear).toBe(true);
    }
    const rarities = new Set<Rarity>(WARDROBE.map((i) => i.rarity));
    expect([...rarities].sort()).toEqual(['common', 'epic', 'legendary', 'rare', 'uncommon']);
  });

  it('puts every piece in the right slot with a fallback style, wear slot and dye labels', () => {
    for (const i of WARDROBE) {
      const kind = wearableKind(i.id)!;
      const m = getWearableModel(i.id)!;
      expect(i.outfit!.slot).toBe(KIND_SLOT[kind]);
      expect(i.outfit!.wear).toBe(KIND_WEAR[kind]);
      expect(i.outfit!.dye).toEqual(m.dye);
      expect(i.outfit!.legs !== undefined, i.id).toBe(kind === 'onepiece');
      expect(m.hair !== undefined, i.id).toBe(kind === 'headwear');
      // A dye label promises a part of that color (patterns draw the accent on the main fabric).
      expect(m.parts.some((p) => p.mat === 'main' || p.mat === 'mainD'), i.id).toBe(true);
      expect(m.parts.some((p) => p.mat === 'accent') || i.outfit!.pattern !== 'plain', i.id).toBe(m.dye.accent !== undefined);
    }
  });
});

describe('wardrobe models', () => {
  it('build real, finite geometry on known anchors', () => {
    for (const i of WARDROBE) {
      const m = getWearableModel(i.id)!;
      expect(m.parts.length, i.id).toBeGreaterThanOrEqual(2);
      for (const p of m.parts) {
        const pos = geometry(p.shape, p.size).getAttribute('position');
        expect(pos.count, i.id).toBeGreaterThan(0);
        expect(Array.from(pos.array).every(Number.isFinite), i.id).toBe(true);
        for (const v of [p.pos, p.rot, p.scl]) if (v) expect(v.length === 3 && v.every(Number.isFinite), i.id).toBe(true);
        expect(FIXED_MATS.includes(p.mat) || HEX.test(p.mat), `${i.id} ${p.mat}`).toBe(true);
        if (p.anchor) expect(ANCHORS, i.id).toContain(p.anchor);
      }
    }
  });

  it('stay under the triangle and mesh ceilings', () => {
    for (const i of WARDROBE) {
      const c = cost(getWearableModel(i.id)!);
      expect(c.tris, `${i.id} triangles`).toBeLessThanOrEqual(MAX_TRIANGLES);
      expect(c.meshes, `${i.id} meshes`).toBeLessThanOrEqual(MAX_MESHES);
    }
  });

  it('are all different designs, not recolors of one mesh', () => {
    const shapes = WARDROBE.map((i) => JSON.stringify(getWearableModel(i.id)!.parts.map(({ mat: _mat, ...p }) => p)));
    expect(new Set(shapes).size).toBe(shapes.length);
  });

  it('orients parts placed around the body', () => {
    // No yaw: tipping only leans around X. Facing sideways: +Z turns to +X.
    expect(facing(0, 0.4).map((n) => Math.round(n * 1e6) / 1e6 + 0)).toEqual([0.4, 0, 0]);
    expect(facing(Math.PI / 2, 0)[1]).toBeCloseTo(Math.PI / 2);
    // A blossom's center sits on the side it faces.
    const [disc, , center] = bloom(0.05, 'main', 'accent', [0, 0, 0]);
    expect(disc!.pos).toEqual([0, 0, 0]);
    expect(center!.pos![2]).toBeGreaterThan(0.005);
  });
});

describe('wardrobe sets', () => {
  it('every piece is in exactly one complete, named set', () => {
    const all = WARDROBE_SETS.flatMap((s) => s.itemIds);
    expect([...all].sort()).toEqual(WARDROBE.map((i) => i.id).sort());
    expect(new Set(WARDROBE_SETS.map((s) => s.id)).size).toBe(WARDROBE_SETS.length);
    for (const s of WARDROBE_SETS) {
      expect(s.name && s.blurb, s.id).toBeTruthy();
      expect(s.itemIds.length, s.id).toBeGreaterThanOrEqual(5);
      expect(new Set(s.itemIds.map((id) => getItem(id)!.outfit!.wear)).size, `${s.id} covers several slots`).toBeGreaterThanOrEqual(3);
      for (const id of s.itemIds) expect(wardrobeSetOf(id)).toBe(s);
    }
    expect(wardrobeSetOf('outfit_top_sprout_tee')).toBeUndefined();
  });

  it('has one set per island, unlocking with or soon after that island', () => {
    for (const id of ISLAND_IDS) {
      const sets = WARDROBE_SETS.filter((s) => s.islandId === id);
      expect(sets, id).toHaveLength(1);
      for (const item of sets[0]!.itemIds.map((x) => getItem(x)!)) {
        expect(item.unlockStars, item.id).toBeGreaterThanOrEqual(getIsland(id).starCost);
        expect(item.unlockStars, item.id).toBeLessThanOrEqual(getIsland(id).starCost + 15);
      }
    }
  });

  it('has one set per season, sold only in that season and never handed out off-season', () => {
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as Season[]) {
      const sets = WARDROBE_SETS.filter((s) => s.season === season);
      expect(sets, season).toHaveLength(1);
      for (const item of sets[0]!.itemIds.map((x) => getItem(x)!)) {
        expect(item.seasons, item.id).toEqual([season]);
        expect(item.sources, item.id).toEqual(['shop']);
      }
    }
    for (const i of WARDROBE) if (i.seasons) expect(wardrobeSetOf(i.id)!.season, i.id).toBeDefined();
  });
});
