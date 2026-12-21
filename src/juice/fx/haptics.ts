/** Haptic feedback through navigator.vibrate, respecting the haptics setting. */
import { getSettings } from '../../core/settings';

export type HapticPattern = 'tick' | 'success' | 'big' | 'error';

export const HAPTIC_PATTERNS: Record<HapticPattern, number | number[]> = {
  tick: 8,
  success: [14, 40, 22],
  big: [20, 40, 30, 40, 60],
  error: [30, 60, 30]
};

export function haptic(pattern: HapticPattern): void {
  if (!getSettings().haptics) return;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(HAPTIC_PATTERNS[pattern]);
  } catch {
    /* some browsers throw when vibration is blocked by policy */
  }
}
