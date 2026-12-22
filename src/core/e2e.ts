/**
 * Test mode: `?e2e` in the URL. OWNER: src/core.
 *
 * The production build ships the hooks the Playwright suite drives (src/core/test-hooks.ts), so opening the game
 * with that flag must never be able to touch a real island. In test mode the save system therefore uses its own
 * database, journal and tab channel (see save.ts). The flag is read from the URL once per page load and is
 * never stored: without it in the address bar there are no hooks and the real save is used.
 */
export const E2E_MODE: boolean = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('e2e');

/** Name of a per-origin resource (database, storage key, channel), kept apart in test mode. */
export function scoped(name: string): string {
  return E2E_MODE ? `${name}--e2e` : name;
}
