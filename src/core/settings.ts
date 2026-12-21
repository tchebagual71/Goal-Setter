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
  hydrate: (data) => useSettings.setState({ settings: resolveReduced({ ...DEFAULT_SETTINGS, ...data }) }),
  reset: () => useSettings.setState({ settings: resolveReduced(DEFAULT_SETTINGS) }),
  validate: (d) => !!d && typeof d === 'object'
});
persistStore(useSettings, (s) => s.settings);
