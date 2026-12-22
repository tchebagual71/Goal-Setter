import { describe, expect, it } from 'vitest';
import { ISLAND_IDS, type IslandId } from '../core/types';
import { CHART, NEIGHBOUR_NEAR, neighbourSpots } from './archipelago';

describe('archipelago chart', () => {
  it('has a place for every island', () => {
    for (const id of ISLAND_IDS) expect(CHART[id]).toBeDefined();
  });

  it('shows only charted islands, plus the next one as a blank', () => {
    expect(neighbourSpots('sprout-cove', ['sprout-cove'], null)).toEqual([]);
    const spots = neighbourSpots('sprout-cove', ['sprout-cove', 'blossom-key'], 'pebble-shoals');
    expect(spots.map((s) => s.id).sort()).toEqual(['blossom-key', 'pebble-shoals']);
    expect(spots.find((s) => s.id === 'blossom-key')?.charted).toBe(true);
    expect(spots.find((s) => s.id === 'pebble-shoals')?.charted).toBe(false);
    expect(spots.some((s) => s.id === 'sprout-cove')).toBe(false);
  });

  it('puts each island in its true direction on the chart, out on the far sea', () => {
    const spots = neighbourSpots('lantern-bay', ISLAND_IDS, null);
    expect(spots).toHaveLength(ISLAND_IDS.length - 1);
    for (const s of spots) {
      const dx = CHART[s.id].x - CHART['lantern-bay'].x;
      const dz = CHART[s.id].y - CHART['lantern-bay'].y;
      const turn = Math.atan2(s.z, s.x) - Math.atan2(dz, dx);
      expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))).toBeLessThan(1e-6);
      expect(Math.hypot(s.x, s.z)).toBeGreaterThanOrEqual(NEIGHBOUR_NEAR);
      expect(Math.hypot(s.x, s.z)).toBeLessThan(120);
    }
  });

  it('never lets one miniature hide another, from any island', () => {
    for (const from of ISLAND_IDS) {
      const spots = neighbourSpots(from as IslandId, ISLAND_IDS, null);
      for (let i = 0; i < spots.length; i++) {
        for (let j = i + 1; j < spots.length; j++) {
          expect(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z), `${from}: ${spots[i].id} / ${spots[j].id}`).toBeGreaterThan(12);
        }
      }
    }
  });
});
