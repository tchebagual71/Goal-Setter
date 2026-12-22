/**
 * Exposes a small automation API on window.__tidy when the URL contains `?e2e` (used by Playwright),
 * plus time controls. OWNER: lead (src/core). Never relied on by gameplay.
 * With the flag the save system works on its own test database, so nothing done here can reach the real save
 * (src/core/e2e.ts). Without it nothing is installed.
 */
import { useAvatar } from '../avatar';
import { useProgress } from '../progression';
import { useQuests } from '../quests';
import { useVillagers } from '../villagers';
import { villagerPositions } from '../villagers';
import { useSeasons, visitorRuntime } from '../seasons';
import { enterHome, exitHome, getIslandLayout, homeDoorFront, playerRuntime, useWorld, walkTo } from '../world';
import { E2E_MODE } from './e2e';
import { bus } from './events';
import { exportSaveJson, importSaveJson, saveNow, saveStats } from './save';
import { useSettings } from './settings';
import { now, setFrozenTime, setTimeOffset } from './time';
import { useUI } from './ui-store';

declare global {
  interface Window {
    __tidy?: Record<string, unknown>;
  }
}

export function installTestHooks(): void {
  if (!E2E_MODE) return;
  document.title = 'Tidy Isles (test mode)';
  window.__tidy = {
    bus,
    now,
    setFrozenTime,
    setTimeOffset,
    exportSaveJson,
    importSaveJson,
    saveNow,
    /** Main-thread cost of saving, and how many writes went through the save worker (e2e/perf). */
    saveStats,
    quests: useQuests,
    progress: useProgress,
    villagers: useVillagers,
    villagerPositions,
    seasons: useSeasons,
    visitorAt: () => visitorRuntime.at,
    world: useWorld,
    avatar: useAvatar,
    ui: useUI,
    settings: useSettings,
    /** Island layout (decor area, landmark slots, spawn) for constructing profiling scenes. */
    islandLayout: getIslandLayout,
    walkTo,
    player: playerRuntime,
    /** Home: step in / out without walking to the door, and where the door is. */
    enterHome,
    exitHome,
    homeDoorFront
  };
}
