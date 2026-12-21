/**
 * Exposes a small automation API on window.__tidy when the URL contains `?e2e` (used by Playwright),
 * plus time controls. OWNER: lead (src/core). Never relied on by gameplay.
 */
import { useAvatar } from '../avatar';
import { useProgress } from '../progression';
import { useQuests } from '../quests';
import { useVillagers } from '../villagers';
import { villagerPositions } from '../villagers';
import { enterHome, exitHome, getIslandLayout, homeDoorFront, playerRuntime, useWorld, walkTo } from '../world';
import { bus } from './events';
import { exportSaveJson, importSaveJson, saveNow } from './save';
import { useSettings } from './settings';
import { now, setFrozenTime, setTimeOffset } from './time';
import { useUI } from './ui-store';

declare global {
  interface Window {
    __tidy?: Record<string, unknown>;
  }
}

export function installTestHooks(): void {
  if (typeof window === 'undefined' || !new URLSearchParams(window.location.search).has('e2e')) return;
  window.__tidy = {
    bus,
    now,
    setFrozenTime,
    setTimeOffset,
    exportSaveJson,
    importSaveJson,
    saveNow,
    quests: useQuests,
    progress: useProgress,
    villagers: useVillagers,
    villagerPositions,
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
