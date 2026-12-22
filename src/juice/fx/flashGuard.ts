/**
 * Photosensitivity guard. Every brightening effect asks here first.
 *
 * The rule the game holds itself to is stricter than the usual "no more than three flashes in any one
 * second": a screen-wide brightening may start at most once every SCREEN_GAP_MS (1.25 per second), a small
 * local glow at most once every LOCAL_GAP_MS (under 3 per second), and both are capped in strength so a
 * flash is a soft warm bloom with a slow tail, never a hard white frame. Reduced motion and the calm
 * intensity ask for no flash at all (see ladder.ts); this guard is the backstop when completions pile up.
 */
export const MAX_FLASHES_PER_SECOND = 3;
export const SCREEN_GAP_MS = 800;
export const LOCAL_GAP_MS = 340;
/** Peak opacity of a screen-wide bloom. */
export const SCREEN_FLASH_MAX_ALPHA = 0.14;
/** Peak opacity of a local glow (it covers a small part of the screen). */
export const LOCAL_GLOW_MAX_ALPHA = 0.6;
/** Largest radius of a local glow as a share of the shorter screen side. */
export const LOCAL_GLOW_MAX_SHARE = 0.22;

export type FlashArea = 'local' | 'screen';

export interface FlashGuard {
  /** True when a flash of this area may start at `nowMs`; the slot is then taken. */
  allow(area: FlashArea, nowMs: number): boolean;
  reset(): void;
}

export function createFlashGuard(): FlashGuard {
  let lastScreen = -Infinity;
  let lastLocal = -Infinity;
  return {
    allow(area, nowMs) {
      if (area === 'screen') {
        // A screen bloom also counts as a local one: the two must not alternate into a faster flicker.
        if (nowMs - lastScreen < SCREEN_GAP_MS || nowMs - lastLocal < LOCAL_GAP_MS) return false;
        lastScreen = nowMs;
        lastLocal = nowMs;
        return true;
      }
      if (nowMs - lastLocal < LOCAL_GAP_MS) return false;
      lastLocal = nowMs;
      return true;
    },
    reset() {
      lastScreen = -Infinity;
      lastLocal = -Infinity;
    }
  };
}

export const flashGuard = createFlashGuard();

export function clampScreenFlash(alpha: number): number {
  return Math.min(SCREEN_FLASH_MAX_ALPHA, Math.max(0, alpha));
}

export function clampLocalGlow(alpha: number): number {
  return Math.min(LOCAL_GLOW_MAX_ALPHA, Math.max(0, alpha));
}
