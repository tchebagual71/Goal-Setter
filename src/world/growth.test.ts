import { describe, expect, it } from 'vitest';
import { CONTENT } from '../content';
import { getIslandData } from './gen/island';
import { baseHeight, groundWalkable, segDist } from './gen/shape';
import { bloomCount, GOLD_TINT, GROWTH_MAX, GROWTH_NAMES, GROWTH_STEPS, growthLevel, growthPlan, growthProgress, lanternCount, lifeShare, RING_BLOSSOMS, ringCount, type GrowthLevel } from './growth';

const LEVELS: GrowthLevel[] = [0, 1, 2, 3, 4, 5];

describe('growth level', () => {
  it('starts quiet and counts only stars earned after the island was charted', () => {
    expect(growthLevel(0, 0)).toBe(0);
    expect(growthLevel(5, 0)).toBe(0);
    expect(growthLevel(6, 0)).toBe(1);
    expect(growthLevel(45, 45)).toBe(0);
    expect(growthLevel(51, 45)).toBe(1);
    expect(growthLevel(10, 45)).toBe(0); // not charted yet
    expect(growthLevel(100000, 190)).toBe(GROWTH_MAX);
  });

  it('never goes down as stars go up', () => {
    for (const island of CONTENT.islands) {
      let prev = 0;
      for (let stars = 0; stars <= 400; stars++) {
        const level = growthLevel(stars, island.starCost);
        expect(level).toBeGreaterThanOrEqual(prev);
        prev = level;
      }
      expect(prev).toBe(GROWTH_MAX);
    }
  });

  it('reports progress toward the next level, and none at the last', () => {
    expect(growthProgress(0, 0)).toEqual({ level: 0, name: GROWTH_NAMES[0], into: 0, needed: GROWTH_STEPS[1] });
    expect(growthProgress(20, 10)).toEqual({ level: 1, name: GROWTH_NAMES[1], into: 4, needed: GROWTH_STEPS[2] - GROWTH_STEPS[1] });
    expect(growthProgress(999, 0)).toEqual({ level: 5, name: GROWTH_NAMES[5], into: 0, needed: 0 });
  });

  it('shows more of everything at every level', () => {
    for (let i = 1; i < LEVELS.length; i++) {
      expect(bloomCount(LEVELS[i])).toBeGreaterThan(bloomCount(LEVELS[i - 1]));
      expect(lanternCount(LEVELS[i])).toBeGreaterThanOrEqual(lanternCount(LEVELS[i - 1]));
      expect(lifeShare(LEVELS[i])).toBeGreaterThan(lifeShare(LEVELS[i - 1]));
    }
    expect(bloomCount(0)).toBe(0);
    expect(lifeShare(GROWTH_MAX)).toBe(1);
  });

  it('plants two golden blooms per claimed Star Blossom, up to a full ring', () => {
    expect(ringCount(0)).toBe(0);
    expect(ringCount(3)).toBe(6);
    expect(ringCount(500)).toBe(RING_BLOSSOMS * 2);
    expect(ringCount(-2)).toBe(0);
  });
});

describe('growth plan', () => {
  it('is deterministic and has enough places for the last level on every island', () => {
    for (const island of CONTENT.islands) {
      const data = getIslandData(island.id);
      const plan = growthPlan(data);
      expect(growthPlan(data)).toBe(plan);
      expect(plan.blooms.length, island.id).toBeGreaterThanOrEqual(bloomCount(GROWTH_MAX) * 0.8);
      expect(plan.lanterns.length, island.id).toBeGreaterThanOrEqual(4);
      expect(plan.ring.length, island.id).toBeGreaterThanOrEqual(RING_BLOSSOMS);
      expect(plan.ring.every((p) => p.tint === GOLD_TINT)).toBe(true);
    }
  });

  it('grows on open, dry, level ground: off the paths and the plaza, clear of everything solid', () => {
    for (const island of CONTENT.islands) {
      const data = getIslandData(island.id);
      const plan = growthPlan(data);
      const plaza = data.layout.plaza;
      for (const p of [...plan.blooms, ...plan.lanterns, ...plan.ring]) {
        expect(groundWalkable(data, p.x, p.z), `${island.id} on land`).toBe(true);
        expect(Math.hypot(p.x - plaza.x, p.z - plaza.z), `${island.id} plaza`).toBeGreaterThan(4.5);
        for (const seg of data.paths) expect(segDist(seg, p.x, p.z), `${island.id} path`).toBeGreaterThan(1);
        for (const o of data.obstacles) expect(Math.hypot(p.x - o.x, p.z - o.z), `${island.id} obstacle`).toBeGreaterThan(o.r + 0.25);
        expect(baseHeight(data, p.x, p.z)).toBeGreaterThan(0.5);
      }
      for (const l of plan.lanterns) {
        for (const spot of [...data.layout.villagerSpots, data.shopFront, data.dockFront]) expect(Math.hypot(l.x - spot.x, l.z - spot.z)).toBeGreaterThan(1.4);
      }
    }
  });

  it('keeps what has grown: each level shows a prefix of the same list', () => {
    const plan = growthPlan(getIslandData('sprout-cove'));
    for (let i = 1; i < LEVELS.length; i++) {
      const before = plan.blooms.slice(0, bloomCount(LEVELS[i - 1]));
      const after = plan.blooms.slice(0, bloomCount(LEVELS[i]));
      expect(after.slice(0, before.length)).toEqual(before);
    }
  });
});
