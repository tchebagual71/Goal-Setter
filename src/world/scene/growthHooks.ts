/** React access to island growth (growth.ts): re-renders only when a level or a claimed Star Blossom changes. */
import { useMemo } from 'react';
import type { IslandId } from '../../core/types';
import { useProgress, type ProgressState } from '../../progression';
import { getIslandData, type IslandData, type PropInstance } from '../gen/island';
import { bloomCount, growthLevel, growthPlan, growthProgress, lanternCount, ringCount, type GrowthLevel, type GrowthProgress } from '../growth';

/** The never-regressing lifetime star mark (progression's Star Blossoms keep it): what growth is derived from. */
export const starsBestOf = (s: ProgressState): number => Math.max(s.stars, s.blossoms.starsBest);

export function useGrowthLevel(islandId: IslandId): GrowthLevel {
  const cost = getIslandData(islandId).def.starCost;
  return useProgress((s) => growthLevel(starsBestOf(s), cost));
}

/** An island's growth right now (not reactive): for UI that wants to name it. */
export function islandGrowth(islandId: IslandId): GrowthProgress {
  return growthProgress(starsBestOf(useProgress.getState()), getIslandData(islandId).def.starCost);
}

/**
 * What has grown on this island: star blooms, golden plaza blooms and path lanterns, as extra prop instances.
 */
export function useGrowth(data: IslandData): { level: GrowthLevel; props: PropInstance[]; lanterns: PropInstance[] } {
  const level = useGrowthLevel(data.id);
  const rings = useProgress((s) => ringCount(s.blossoms.picks.length));
  return useMemo(() => {
    const plan = growthPlan(data);
    const lanterns = plan.lanterns.slice(0, lanternCount(level));
    return { level, lanterns, props: [...plan.blooms.slice(0, bloomCount(level)), ...plan.ring.slice(0, rings), ...lanterns] };
  }, [data, level, rings]);
}
