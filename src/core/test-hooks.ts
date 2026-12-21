/**
 * Exposes a small automation API on window.__tidy when the URL contains `?e2e` (used by Playwright),
 * plus time controls. OWNER: lead (src/core). Never relied on by gameplay.
 */
import { bus } from './events';
import { exportSaveJson, importSaveJson, saveNow } from './save';
import { now, setFrozenTime, setTimeOffset } from './time';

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
    saveNow
  };
}
