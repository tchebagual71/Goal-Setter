import { describe, expect, it } from 'vitest';
import { SFX_NAMES } from '../../core/events';
import { DEFAULT_SETTINGS } from '../../core/settings';
import { BUS_COMPRESSOR, CEILING, LIMITER, MIX, MUSIC_MIX, SFX_TIER, SFX_TRIM, softClip, softClipCurve } from './mix';

const dB = (x: number) => 20 * Math.log10(x);

describe('mix constants', () => {
  it('has a tier and a positive trim for every sound', () => {
    expect(Object.keys(SFX_TIER).sort()).toEqual([...SFX_NAMES].sort());
    expect(Object.keys(SFX_TRIM).sort()).toEqual([...SFX_NAMES].sort());
    for (const n of SFX_NAMES) {
      expect(SFX_TRIM[n], n).toBeGreaterThan(0.5);
      expect(SFX_TRIM[n], n).toBeLessThan(6);
    }
  });

  it('puts the celebration fanfares in the loudest tier', () => {
    for (const n of ['complete', 'levelUp', 'unlock', 'rareDrop'] as const) expect(SFX_TIER[n]).toBe('fanfare');
    expect(SFX_TIER.footstep).toBe('ambient');
    expect(SFX_TIER.whoosh).toBe('ambient');
    expect(SFX_TIER.tap).toBe('ui');
  });

  it('keeps the volume sliders linear and the default settings in a sane place', () => {
    // bus gain at the defaults: sfx bus sits well above the music bus, nothing is boosted past unity
    const music = DEFAULT_SETTINGS.masterVolume * MIX.master * DEFAULT_SETTINGS.musicVolume * MIX.music;
    const sfx = DEFAULT_SETTINGS.masterVolume * MIX.master * DEFAULT_SETTINGS.sfxVolume * MIX.sfx;
    const voice = DEFAULT_SETTINGS.masterVolume * MIX.master * DEFAULT_SETTINGS.voiceVolume * MIX.voice;
    expect(sfx).toBeGreaterThan(music);
    for (const g of [music, sfx, voice, MIX.master * MIX.music, MIX.master * MIX.sfx]) expect(g).toBeLessThanOrEqual(1);
    for (const g of [MIX.master, MIX.music, MIX.sfx, MIX.voice]) expect(g).toBeGreaterThan(0);
  });

  it('ducks and goes indoors by sensible amounts', () => {
    expect(dB(MUSIC_MIX.duck)).toBeLessThan(-6);
    expect(dB(MUSIC_MIX.duck)).toBeGreaterThan(-15);
    expect(MUSIC_MIX.interiorLevel).toBeLessThan(1);
    expect(MUSIC_MIX.interiorLevel).toBeGreaterThan(0.5);
  });

  it('orders the dynamics chain: gentle bus compressor below a hard limiter below the ceiling', () => {
    expect(BUS_COMPRESSOR.threshold).toBeLessThan(LIMITER.threshold);
    expect(BUS_COMPRESSOR.ratio).toBeLessThan(4);
    expect(LIMITER.ratio).toBeGreaterThanOrEqual(12);
    expect(LIMITER.threshold).toBeLessThanOrEqual(-1);
    expect(dB(CEILING.ceiling)).toBeLessThanOrEqual(-1);
  });

  it('soft clip is transparent below the knee, monotonic, symmetric and never exceeds -1 dBFS', () => {
    for (const x of [0, 0.1, -0.3, 0.5, CEILING.knee]) expect(softClip(x)).toBe(x);
    let prev = -Infinity;
    for (let x = -1; x <= 1.0001; x += 0.001) {
      const y = softClip(x);
      expect(y).toBeGreaterThanOrEqual(prev);
      expect(Math.abs(y)).toBeLessThanOrEqual(CEILING.ceiling);
      expect(softClip(-x)).toBeCloseTo(-y, 10);
      prev = y;
    }
    expect(softClip(5)).toBeLessThanOrEqual(CEILING.ceiling);
    const curve = softClipCurve(513);
    expect(curve).toHaveLength(513);
    expect(curve[256]).toBe(0);
    expect(Math.max(...curve)).toBeLessThanOrEqual(CEILING.ceiling);
    // continuous at the knee (no step that would click)
    expect(softClip(CEILING.knee + 1e-6) - softClip(CEILING.knee)).toBeLessThan(1e-5);
  });
});
