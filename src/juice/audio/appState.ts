/**
 * Is the game on screen? One answer for the engine and the music scheduler, fed by the platform's lifecycle
 * (core/platform.ts), so a native shell that reports pause and resume itself is believed even when the web view
 * under it still calls itself visible.
 */
import { isAppActive, onAppPause, onAppResume } from '../../core/platform';

let bound = false;
let paused = false;

/** Call before registering other lifecycle listeners: they are run in order, and they ask `appHidden()`. */
export function bindAppState(): void {
  if (bound) return;
  bound = true;
  onAppPause(() => {
    paused = true;
  });
  onAppResume(() => {
    paused = false;
  });
}

export function appHidden(): boolean {
  return paused || !isAppActive();
}

/** A touch or key press reached the page: whatever the last lifecycle event said, it is in front of someone. */
export function noteAppUsed(): void {
  paused = false;
}
