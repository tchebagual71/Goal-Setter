/** The companion in the save file, through the real save system: additive, so the slice stays at version 1. */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../world', () => import('./test-fixtures').then((m) => m.worldMock));
vi.mock('../avatar', () => import('./test-fixtures').then((m) => m.avatarMock));
vi.mock('../villagers', () => import('./test-fixtures').then((m) => m.villagersMock));
vi.mock('../content', () => import('./test-fixtures').then((m) => m.contentMockWithFurnishings()));

import { exportSaveJson, importSaveJson } from '../core/save';
import { defaultCompanion } from './companion';
import { resetProgress, useProgress } from './store';

interface Slice {
  version: number;
  data: Record<string, unknown>;
}
const file = () => JSON.parse(exportSaveJson()) as { slices: { progression: Slice } };
const built = ['g1', 'g2', 'g3'].map((goalId, slot) => ({ goalId, landmarkId: 'lm_clocktower', islandId: 'sprout-cove', slot, builtAt: 1 }));

beforeEach(() => resetProgress());

describe('companion in the save file', () => {
  it('writes version 1, the version the live release reads', () => {
    expect(file().slices.progression.version).toBe(1);
  });

  it('a version 1 save without a companion counts the landmarks it has', async () => {
    useProgress.setState({ coins: 77 });
    const save = file();
    delete save.slices.progression.data.companion;
    save.slices.progression.data.landmarks = built;
    await importSaveJson(JSON.stringify(save));
    expect(useProgress.getState().coins).toBe(77);
    expect(useProgress.getState().companion).toEqual({ ...defaultCompanion(), goalsBest: 3 });
  });

  it('a save with a companion keeps it as it is', async () => {
    const companion = { streakBest: 8, goalsBest: 1, active: 'ember' as const, resting: true, seen: ['sprig' as const, 'ember' as const] };
    useProgress.setState({ companion });
    const save = file();
    save.slices.progression.data.landmarks = built;
    resetProgress();
    await importSaveJson(JSON.stringify(save));
    expect(useProgress.getState().companion).toEqual(companion);
  });
});
