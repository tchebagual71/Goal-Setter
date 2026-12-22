import { describe, expect, it } from 'vitest';
import { applySaveFile } from './save';
import { DEFAULT_SETTINGS, getSettings, sanitizeSettings } from './settings';

describe('settings from a save', () => {
  it('keeps valid fields', () => {
    const mine = { ...DEFAULT_SETTINGS, masterVolume: 0, haptics: false, motionPreference: 'full' as const, hemisphere: 'south' as const, quality: 'low' as const, textSpeed: 'instant' as const, onboarded: true };
    expect(sanitizeSettings(JSON.parse(JSON.stringify(mine)))).toEqual(mine);
  });

  it('replaces every invalid field with its default and drops unknown ones', () => {
    const bad = {
      masterVolume: 7, musicVolume: '0.5', sfxVolume: null, voiceVolume: Number.NaN, haptics: 'yes', reducedMotion: 1, motionPreference: 'warp', hemisphere: {},
      quality: ['low'], textSpeed: '', onboarded: 'true', playerNameSet: 0, extra: 'field'
    };
    expect(sanitizeSettings(bad)).toEqual(DEFAULT_SETTINGS);
    for (const odd of [null, 3, 'x', []]) expect(sanitizeSettings(odd)).toEqual(DEFAULT_SETTINGS);
  });

  it('hydrates through the check', () => {
    applySaveFile({ game: 'tidy-isles', version: 1, savedAt: 0, slices: { settings: { version: 1, data: { masterVolume: -4, textSpeed: 'slow' } } } });
    expect(getSettings()).toMatchObject({ masterVolume: DEFAULT_SETTINGS.masterVolume, textSpeed: 'slow' });
  });
});
