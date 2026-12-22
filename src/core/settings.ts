/** Player settings store (persisted). OWNER: lead (src/core). */
import { create } from 'zustand';
import { persistStore, registerSlice } from './save';
import type { Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  masterVolume: 0.8,
  musicVolume: 0.5,
  sfxVolume: 0.8,
  voiceVolume: 0.7,
  haptics: true,
  reducedMotion: false,
  motionPreference: 'auto',
  hemisphere: 'north',
  quality: 'auto',
  textSpeed: 'normal',
  onboarded: false,
  playerNameSet: false
};

type Check<T> = (x: unknown) => x is T;

const isVolume: Check<number> = (x): x is number => typeof x === 'number' && x >= 0 && x <= 1;
const isBool: Check<boolean> = (x): x is boolean => typeof x === 'boolean';
const oneOf =
  <T extends string>(...options: readonly T[]): Check<T> =>
  (x): x is T =>
    (options as readonly unknown[]).includes(x);

/** One check per field: adding a setting without one does not compile. */
const CHECKS: { [K in keyof Settings]: Check<Settings[K]> } = {
  masterVolume: isVolume,
  musicVolume: isVolume,
  sfxVolume: isVolume,
  voiceVolume: isVolume,
  haptics: isBool,
  reducedMotion: isBool,
  motionPreference: oneOf('auto', 'full', 'reduced'),
  hemisphere: oneOf('north', 'south'),
  quality: oneOf('auto', 'low', 'high'),
  textSpeed: oneOf('slow', 'normal', 'fast', 'instant'),
  onboarded: isBool,
  playerNameSet: isBool
};

/** Settings from a save or an import: every missing or invalid field gets its default, unknown fields are dropped. */
export function sanitizeSettings(raw: unknown): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return out;
  const from = raw as Record<string, unknown>;
  const take = <K extends keyof Settings>(key: K): void => {
    const value = from[key];
    const ok: Check<Settings[K]> = CHECKS[key];
    if (Object.hasOwn(from, key) && ok(value)) out[key] = value;
  };
  for (const key of Object.keys(CHECKS) as (keyof Settings)[]) take(key);
  return out;
}

interface SettingsStore {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
}

function systemPrefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function resolveReduced(s: Settings): Settings {
  const reducedMotion = s.motionPreference === 'auto' ? systemPrefersReducedMotion() : s.motionPreference === 'reduced';
  return { ...s, reducedMotion };
}

export const useSettings = create<SettingsStore>((set) => ({
  settings: resolveReduced(DEFAULT_SETTINGS),
  update: (patch) => set((st) => ({ settings: resolveReduced({ ...st.settings, ...patch }) }))
}));

/** Non-hook accessor. */
export function getSettings(): Settings {
  return useSettings.getState().settings;
}

registerSlice<Settings>({
  key: 'settings',
  version: 1,
  serialize: () => useSettings.getState().settings,
  hydrate: (data) => useSettings.setState({ settings: resolveReduced(sanitizeSettings(data)) }),
  reset: () => useSettings.setState({ settings: resolveReduced(DEFAULT_SETTINGS) }),
  validate: (d) => !!d && typeof d === 'object'
});
persistStore(useSettings, (s) => s.settings);
