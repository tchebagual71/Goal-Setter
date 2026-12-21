/** Light haptics for small UI moments, only once the player has actually touched the page. */
import { haptic } from '../juice';

let gestureSeen = false;
if (typeof window !== 'undefined') {
  const mark = () => {
    gestureSeen = true;
  };
  window.addEventListener('pointerdown', mark, { capture: true, passive: true });
  window.addEventListener('keydown', mark, { capture: true, passive: true });
}

/** Browsers refuse (and log) vibration before the first tap, e.g. when a saved zoom level is restored at boot. */
function activated(): boolean {
  const ua = typeof navigator !== 'undefined' ? (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation : undefined;
  return ua ? ua.hasBeenActive : gestureSeen;
}

/**
 * A light touch (honours the Vibration setting through `haptic`). Silent until the first user gesture.
 * `tick` is the lightest (zoom steps, checkboxes); `select` confirms a choice (adding a task, the action button).
 */
export function tick(kind: 'tick' | 'select' = 'tick'): void {
  if (activated()) haptic(kind);
}

/** Test helper: pretend the player has (not) touched the page yet. */
export function __setGestureSeenForTests(seen: boolean): void {
  gestureSeen = seen;
}
