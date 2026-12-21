import { describe, expect, it } from 'vitest';
import { CONTENT } from '../content';
import { getIslandLayout } from './index';
import { nextSpots, VILLAGER_CLEARANCE } from './spots';

describe('tool spots and villagers', () => {
  it('never puts a spot (or the place the player stands to use it) on a villager home position', () => {
    let checked = 0;
    for (const island of CONTENT.islands) {
      // Villagers stand at layout.villagerSpots (their idle / night-time home position).
      const homes = getIslandLayout(island.id).villagerSpots;
      expect(homes.length).toBeGreaterThan(0);
      for (let day = 1; day <= 60; day++) {
        const key = `2026-${String(1 + Math.floor((day - 1) / 28)).padStart(2, '0')}-${String(1 + ((day - 1) % 28)).padStart(2, '0')}`;
        const spots = nextSpots(island.id, key);
        expect(spots.length).toBeGreaterThanOrEqual(2);
        for (const s of spots) {
          for (const v of homes) {
            expect(Math.hypot(v.x - s.stand.x, v.z - s.stand.z), `${s.id} stand`).toBeGreaterThanOrEqual(VILLAGER_CLEARANCE);
            expect(Math.hypot(v.x - s.x, v.z - s.z), `${s.id} spot`).toBeGreaterThanOrEqual(VILLAGER_CLEARANCE);
          }
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('keeps more than an arm’s length of clearance', () => {
    expect(VILLAGER_CLEARANCE).toBeGreaterThanOrEqual(2);
  });
});
