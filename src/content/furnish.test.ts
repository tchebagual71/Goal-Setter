/** Content rules for the furnishing sets. */
import { describe, expect, it } from 'vitest';
import { CONTENT, getItem } from './index';
import { FURNISH_KINDS, FURNISH_SETS, FURNISHINGS, furnishMeta, hungWithout, isStandingWall, setPieces, surfaceTopOf } from './items/furnish';

type P = { shape: string; size: readonly number[]; position: readonly number[]; rotation?: readonly number[]; scale?: unknown };
const ys = (parts: readonly P[]) => parts.map((p) => p.position[1]);

describe('furnishing sets', () => {
  it('adds a hundred or more pieces, all registered once with unique names', () => {
    expect(FURNISHINGS.length).toBeGreaterThanOrEqual(100);
    const all = CONTENT.items;
    expect(new Set(all.map((i) => i.id)).size).toBe(all.length);
    const names = new Set(all.filter((i) => !FURNISHINGS.includes(i)).map((i) => i.name));
    for (const i of FURNISHINGS) {
      expect(getItem(i.id), i.id).toBe(i);
      expect(names.has(i.name), i.name).toBe(false);
      names.add(i.name);
      expect(i.description.length, i.id).toBeLessThanOrEqual(110);
    }
  });

  it('gives every piece one set, and every set a useful handful of pieces', () => {
    const inSets = FURNISH_SETS.flatMap((s) => setPieces(s.id));
    expect([...inSets].sort()).toEqual(FURNISHINGS.map((i) => i.id).sort());
    for (const s of FURNISH_SETS) expect(setPieces(s.id).length, s.id).toBeGreaterThanOrEqual(5);
    expect(new Set(FURNISH_SETS.map((s) => s.id)).size).toBe(FURNISH_SETS.length);
  });

  it('has one home set for each island', () => {
    const homes = FURNISH_SETS.flatMap((s) => (s.islandId ? [s.islandId] : []));
    expect([...homes].sort()).toEqual(CONTENT.islands.map((i) => i.id).sort());
  });

  it('covers every kind of furnishing', () => {
    const kinds = new Set(FURNISHINGS.map((i) => furnishMeta(i.id)?.kind));
    for (const k of FURNISH_KINDS) expect(kinds.has(k), k).toBe(true);
  });

  it('can always be completed: every piece is sold in the shop, all year', () => {
    for (const i of FURNISHINGS) {
      expect(i.sources, i.id).toContain('shop');
      expect(i.price, i.id).toBeGreaterThan(0);
      expect(i.seasons ?? [], i.id).toEqual([]);
    }
  });

  it('puts garden pieces outdoors and everything else indoors', () => {
    for (const i of FURNISHINGS) {
      const kind = furnishMeta(i.id)?.kind;
      if (i.category === 'outdoor') expect(kind, i.id).toBe('garden');
      if (kind === 'garden') expect(['outdoor', 'plant'], i.id).toContain(i.category);
      expect(i.category === 'wall', i.id).toBe(furnishMeta(i.id)?.mount === 'wall');
    }
  });

  it('models follow the mount conventions', () => {
    for (const i of FURNISHINGS) {
      const meta = furnishMeta(i.id);
      const [w, d] = i.model!.footprint;
      const parts = i.model!.parts as readonly P[];
      if (meta?.mount === 'rug') expect(Math.max(...ys(parts)), i.id).toBeLessThan(0.06);
      if (meta?.mount === 'small') expect([w, d], i.id).toEqual([1, 1]);
      if (meta?.mount === 'wall') {
        expect(d, i.id).toBe(1);
        expect(Math.max(...ys(parts).map(Math.abs)), i.id).toBeLessThan(0.45);
      }
      if (meta?.top !== undefined) expect(meta.mount, i.id).toBe('floor');
    }
  });

  it('older items named in the placement tables still exist', () => {
    for (const id of ['wall_hedge', 'wall_painted_screen', 'wall_moss_stone', 'wall_log_cabin', 'wall_adobe_arch']) {
      expect(getItem(id), id).toBeTruthy();
      expect(isStandingWall(id)).toBe(true);
    }
    for (const id of ['wall_notice_board', 'wall_shell_mosaic', 'wall_star_tapestry', 'wall_harbor_map']) {
      const parts = getItem(id)?.model?.parts.length ?? 0;
      expect(hungWithout(id).every((n) => n < parts), id).toBe(true);
    }
    expect(surfaceTopOf('furniture_sprout_table')).toBeGreaterThan(0.5);
    expect(getItem('furniture_sprout_table')).toBeTruthy();
  });
});
