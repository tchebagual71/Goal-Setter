import { afterEach, describe, expect, it } from 'vitest';
import { bus } from '../core/events';
import { useWorld } from '../world';
import { getMusicMood, isMusicInterior, setMusicInterior } from './audio/music';
import { resetCelebrations } from './celebration/store';
import { __resetJuiceForTests, initJuice } from './init';

afterEach(() => {
  __resetJuiceForTests();
  resetCelebrations();
  setMusicInterior(false);
});

describe('initJuice audio wiring', () => {
  it('moves the music indoors when the player enters the home and back out again', () => {
    initJuice();
    expect(isMusicInterior()).toBe(false);
    bus.emit('world:locationChanged', { location: 'home' });
    expect(isMusicInterior()).toBe(true);
    bus.emit('world:locationChanged', { location: 'island' });
    expect(isMusicInterior()).toBe(false);
  });

  it('follows the island on travel and re-syncs island and location from a loaded save', () => {
    initJuice();
    bus.emit('world:islandChanged', { from: 'sprout-cove', to: 'frostberry-isle' });
    expect(getMusicMood()).toBe('snowy');
    const prev = useWorld.getState();
    useWorld.setState({ currentIsland: 'sprout-cove', location: 'home' });
    bus.emit('save:loaded', { fresh: false });
    expect(getMusicMood()).toBe('breezy');
    expect(isMusicInterior()).toBe(true);
    useWorld.setState({ currentIsland: prev.currentIsland, location: prev.location });
  });
});
