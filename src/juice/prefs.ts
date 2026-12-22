/**
 * Juice's own player preferences (save slice `juice`): how big celebrations are.
 *
 *   calm     — colour, sound and a gentle tick-up; a few sparkles, nothing bursts or flashes
 *   standard — the reward ladder as designed
 *   party    — more confetti, more rain, a little more pop
 *
 * Reduced motion always wins over this: with it on, every intensity is the calm, still version.
 */
import { create } from 'zustand';
import { persistStore, registerSlice } from '../core/save';
import { INTENSITIES, type CelebrationIntensity } from './ladder/ladder';

export interface JuicePrefs {
  celebrationIntensity: CelebrationIntensity;
}

export const DEFAULT_JUICE_PREFS: JuicePrefs = { celebrationIntensity: 'standard' };

/** Prefs from a save or an import: anything missing or unreadable gets its default. */
export function sanitizeJuicePrefs(raw: unknown): JuicePrefs {
  const out = { ...DEFAULT_JUICE_PREFS };
  if (!raw || typeof raw !== 'object') return out;
  const v = (raw as Record<string, unknown>).celebrationIntensity;
  if ((INTENSITIES as readonly unknown[]).includes(v)) out.celebrationIntensity = v as CelebrationIntensity;
  return out;
}

export const useJuicePrefs = create<JuicePrefs>(() => ({ ...DEFAULT_JUICE_PREFS }));

export function celebrationIntensity(): CelebrationIntensity {
  return useJuicePrefs.getState().celebrationIntensity;
}

export function setCelebrationIntensity(value: CelebrationIntensity): void {
  if (!(INTENSITIES as readonly string[]).includes(value)) return;
  useJuicePrefs.setState({ celebrationIntensity: value });
}

registerSlice<JuicePrefs>({
  key: 'juice',
  version: 1,
  migrations: [],
  serialize: () => ({ celebrationIntensity: useJuicePrefs.getState().celebrationIntensity }),
  hydrate: (data) => useJuicePrefs.setState(sanitizeJuicePrefs(data)),
  reset: () => useJuicePrefs.setState({ ...DEFAULT_JUICE_PREFS }),
  validate: (d) => !!d && typeof d === 'object'
});
persistStore(useJuicePrefs, (s) => s.celebrationIntensity);
