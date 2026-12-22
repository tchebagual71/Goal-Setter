/**
 * Haptic feedback: which patterns there are, when they are allowed and how often. Playing them is the platform's
 * job (core/platform.ts): the web vibrates with the pattern, a native shell plays the system haptic of that name.
 *
 * Always safe to call: it does nothing where there is no haptics (every iOS browser, most desktops), when the
 * player switched haptics off, and when the browser blocks vibration by policy.
 */
import { hapticsSupported, playHaptic, type HapticKind } from '../../core/platform';
import { getSettings } from '../../core/settings';

export type HapticPattern = HapticKind;

/** Vibration patterns in ms (on, off, on, …). The light ones stay under 20 ms so they read as a tap, not a buzz. */
export const HAPTIC_PATTERNS: Record<HapticPattern, number | number[]> = {
  /** Lightest touch: zoom steps, sliders, list movement. */
  tick: 8,
  /** A confirmed choice: adding a task, pressing the action button. */
  select: 14,
  /** Something good finished. */
  success: [14, 40, 22],
  big: [20, 40, 30, 40, 60],
  error: [30, 60, 30]
};

/** Light patterns arriving faster than this are dropped so a dragged control cannot turn into a buzz. */
export const LIGHT_HAPTIC_GAP_MS = 40;

let lastLight = -Infinity;
/** While a multi-pulse pattern is still playing, light taps are dropped: `vibrate()` would cut it short. */
let busyUntil = -Infinity;

function clock(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

/**
 * Is haptic feedback allowed by the player's settings? Reads the setting at call time and treats a
 * missing value as "on", so only an explicit `false` (or 'off') silences it.
 */
export function hapticsEnabled(): boolean {
  let settings: unknown;
  try {
    settings = getSettings();
  } catch {
    return true;
  }
  if (!settings || typeof settings !== 'object') return true;
  const s = settings as Record<string, unknown>;
  for (const key of ['haptics', 'hapticsEnabled', 'vibration']) {
    const v = s[key];
    if (v === false || v === 'off' || v === 0) return false;
  }
  return true;
}

export function haptic(pattern: HapticPattern): void {
  const p = HAPTIC_PATTERNS[pattern];
  if (p === undefined) return;
  if (!hapticsEnabled()) return;
  if (!hapticsSupported()) return;
  const t = clock();
  if (typeof p === 'number') {
    if (t - lastLight < LIGHT_HAPTIC_GAP_MS || t < busyUntil) return;
    lastLight = t;
  } else {
    busyUntil = t + p.reduce((a, b) => a + b, 0);
  }
  playHaptic(pattern, p);
}

/** Test helper: forget the light-pattern throttle. */
export function __resetHapticsForTests(): void {
  lastLight = -Infinity;
  busyUntil = -Infinity;
}
