import { describe, expect, it } from 'vitest';
import type { VillagerDef } from '../core/types';
import { VISIT_STARS, dayPart, greetingFor, pickScene, sceneSeconds, visitSlots, visitingFriends, warmthOf, type SceneKind } from './logic/scenes';

const ALL: SceneKind[] = ['sit', 'garden', 'fish', 'read', 'chat', 'stretch', 'admire'];

describe('idle scenes by time of day', () => {
  it('splits the day into parts', () => {
    expect([3, 6, 9, 12, 16, 19, 22].map(dayPart)).toEqual(['night', 'dawn', 'morning', 'midday', 'afternoon', 'evening', 'night']);
  });

  it('wanders about half the time and never picks what the villager cannot do', () => {
    expect(pickScene('cheerful', 10, ALL, 0.9, 0.5)).toBeNull();
    expect(pickScene('cheerful', 10, [], 0.1, 0.5)).toBeNull();
    for (let h = 0; h < 24; h++) for (let i = 0; i < 20; i++) {
      const k = pickScene('bookish', h, ['read', 'sit'], 0.1, i / 20);
      expect(k === null || k === 'read' || k === 'sit').toBe(true);
    }
  });

  it('follows the clock: stretching at dawn, never fishing at night', () => {
    const at = (h: number) => new Set(Array.from({ length: 50 }, (_, i) => pickScene('sporty', h, ALL, 0, i / 50)));
    expect(at(6).has('stretch')).toBe(true);
    expect(at(23).has('fish')).toBe(false);
    expect(at(23).has('stretch')).toBe(false);
    expect(at(15).has('fish')).toBe(true);
  });

  it('personality tilts the choice', () => {
    const count = (p: 'bookish' | 'sporty', k: SceneKind) => Array.from({ length: 200 }, (_, i) => pickScene(p, 12, ALL, 0, i / 200)).filter((x) => x === k).length;
    expect(count('bookish', 'read')).toBeGreaterThan(count('sporty', 'read'));
  });

  it('scenes last a sensible while', () => {
    for (const k of ALL) for (const r of [0, 0.5, 1]) expect(sceneSeconds(k, r)).toBeGreaterThan(2);
    expect(sceneSeconds('fish', 1)).toBeGreaterThan(sceneSeconds('fish', 0));
  });
});

describe('greetings warm with friendship', () => {
  it('maps hearts to four tiers', () => {
    expect([0, 19, 20, 49, 50, 79, 80, 100].map(warmthOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
  it('a stranger nods, a friend waves, a best friend cheers with a heart', () => {
    expect(greetingFor(0)).toEqual({ anim: 'nod', hop: false, emote: null });
    expect(greetingFor(1).anim).toBe('wave');
    expect(greetingFor(2)).toEqual({ anim: 'wave', hop: true, emote: null });
    expect(greetingFor(3)).toEqual({ anim: 'cheer', hop: true, emote: 'heart' });
  });
});

describe('friends visiting from other islands', () => {
  const v = (id: string, islandId: string): VillagerDef => ({ id, islandId } as VillagerDef);
  const islands = ['sprout-cove', 'blossom-key', 'pebble-shoals', 'mossy-hollow'];
  const all = islands.flatMap((isl, i) => [0, 1, 2, 3, 4].map((n) => v(`v_${i}_${n}`, isl)));
  const yes = () => true;
  const days = Array.from({ length: 60 }, (_, i) => `2026-03-${String((i % 28) + 1).padStart(2, '0')}-${i}`);

  it('more stars open more visiting slots', () => {
    expect([0, VISIT_STARS[0] - 1, VISIT_STARS[0], VISIT_STARS[1], VISIT_STARS[2], 9999].map(visitSlots)).toEqual([0, 0, 1, 2, 3, 3]);
  });

  it('nobody visits before the first star mark, and visits grow with stars', () => {
    const total = (stars: number) => days.reduce((n, d) => n + visitingFriends(all, yes, 'sprout-cove', d, stars).length, 0);
    expect(total(0)).toBe(0);
    expect(total(VISIT_STARS[0])).toBeGreaterThan(0);
    expect(total(VISIT_STARS[2])).toBeGreaterThan(total(VISIT_STARS[0]));
  });

  it('only friends who have moved in travel, never to their own island, and the day is stable', () => {
    for (const d of days) {
      const here = visitingFriends(all, (id) => !id.endsWith('_4'), 'sprout-cove', d, 500);
      expect(here.length).toBeLessThanOrEqual(3);
      for (const f of here) {
        expect(f.islandId).not.toBe('sprout-cove');
        expect(f.id.endsWith('_4')).toBe(false);
      }
      expect(visitingFriends(all, (id) => !id.endsWith('_4'), 'sprout-cove', d, 500).map((x) => x.id)).toEqual(here.map((x) => x.id));
    }
  });

  it('a friend is on one island at a time, and never on a locked one', () => {
    for (const d of days.slice(0, 20)) {
      const seen = new Map<string, number>();
      for (const isl of islands) for (const f of visitingFriends(all, yes, isl as VillagerDef['islandId'], d, 9999)) seen.set(f.id, (seen.get(f.id) ?? 0) + 1);
      for (const n of seen.values()) expect(n).toBe(1);
      expect(visitingFriends(all, yes, 'mossy-hollow', d, 9999, (i) => i !== 'mossy-hollow')).toEqual([]);
    }
  });

  it('earlier visitors keep their place when more stars open another slot', () => {
    for (const d of days) {
      const one = visitingFriends(all, yes, 'blossom-key', d, VISIT_STARS[0]).map((x) => x.id);
      const three = visitingFriends(all, yes, 'blossom-key', d, VISIT_STARS[2]).map((x) => x.id);
      expect(three.slice(0, one.length)).toEqual(one);
    }
  });
});
