import { describe, expect, it, vi } from 'vitest';

vi.mock('../world', () => ({ heightAt: () => 0, useWorld: { getState: () => ({ location: 'island', currentIsland: 'sprout-cove' }) }, playerRuntime: { x: 0, y: 0, z: 0, facing: 0, moving: false, running: false } }));
vi.mock('../content', () => ({ getItem: () => undefined, STARTER_OUTFIT_IDS: {} }));
vi.mock('../progression', () => ({ ownsItem: () => false }));

import { onPlayerEmote, playEmote, useEmoteWheel } from './emotes';
import { choosePlayerAnim, SIT_AFTER_S } from './PlayerAvatar';

describe('player animation choice', () => {
  it('locomotion follows playerRuntime', () => {
    expect(choosePlayerAnim(1, false, false, null, 0)).toBe('idle');
    expect(choosePlayerAnim(1, true, false, null, 0)).toBe('walk');
    expect(choosePlayerAnim(1, true, true, null, 0)).toBe('run');
  });
  it('one-shots win until they end; moving cancels a wave but not a cheer', () => {
    const cheer = { anim: 'cheer' as const, intensity: 1, until: 2 };
    expect(choosePlayerAnim(1, true, false, cheer, 0)).toBe('cheer');
    expect(choosePlayerAnim(2.5, false, false, cheer, 0)).toBe('idle');
    expect(choosePlayerAnim(1, true, false, { ...cheer, anim: 'wave' }, 0)).toBe('walk');
  });
  it('sits down after a long idle', () => {
    expect(choosePlayerAnim(SIT_AFTER_S + 1, false, false, null, 0)).toBe('sit');
    expect(choosePlayerAnim(SIT_AFTER_S + 1, true, false, null, 0)).toBe('walk');
  });
  it('an emote plays until the first step', () => {
    const sit = { anim: 'sit' as const, intensity: 1, until: Infinity };
    expect(choosePlayerAnim(500, false, false, sit, 499)).toBe('sit');
    expect(choosePlayerAnim(500, true, false, sit, 499)).toBe('walk');
    expect(choosePlayerAnim(1, true, true, { ...sit, anim: 'dance' }, 0)).toBe('run');
  });
});

describe('emote wheel', () => {
  it('playing an emote tells every listener once and closes the wheel', () => {
    const heard: string[] = [];
    const off = onPlayerEmote((k) => heard.push(k));
    useEmoteWheel.getState().setOpen(true);
    playEmote('dance');
    expect(heard).toEqual(['dance']);
    expect(useEmoteWheel.getState().open).toBe(false);
    off();
    playEmote('bow');
    expect(heard).toEqual(['dance']);
  });
});
