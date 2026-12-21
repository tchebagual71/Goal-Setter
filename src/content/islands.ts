/** The 8 islands. OWNER: content agent (ids/biomes/starCost fixed by docs/CONTRACTS.md). */
import type { IslandDef } from '../core/types';

export const ISLANDS: IslandDef[] = [
  {
    id: 'sprout-cove', name: 'Sprout Cove', blurb: 'Your first little home: soft meadows, a sleepy dock and a lot of potential.',
    biome: 'meadow', starCost: 0, seed: 1201, musicMood: 'breezy',
    palette: { grass: '#9bd77a', grassAlt: '#86c96b', sand: '#f7e2b0', rock: '#b9b2a6', water: '#6cc3d5', foliage: ['#6fbf73', '#8fd17e', '#5fae6a'], accent: '#ffd166' }
  },
  {
    id: 'blossom-key', name: 'Blossom Key', blurb: 'An orchard island where petals drift on every breeze.',
    biome: 'orchard', starCost: 10, seed: 2417, musicMood: 'sunny',
    palette: { grass: '#a9dc8a', grassAlt: '#95cf78', sand: '#f9e6c0', rock: '#c4b8ae', water: '#7ccfe0', foliage: ['#f7a8c4', '#f9c6d8', '#8cc97a'], accent: '#f28bb0' }
  },
  {
    id: 'pebble-shoals', name: 'Pebble Shoals', blurb: 'Sandy coves, tide pools and the best sunsets in the archipelago.',
    biome: 'beach', starCost: 25, seed: 3329, musicMood: 'mellow',
    palette: { grass: '#b5dd8c', grassAlt: '#a2d07a', sand: '#fbe9bd', rock: '#a9a39b', water: '#5fc1d9', foliage: ['#5fb86a', '#7cc76f', '#b7d96a'], accent: '#5cc6c6' }
  },
  {
    id: 'mossy-hollow', name: 'Mossy Hollow', blurb: 'A hushed forest of giant mushrooms and dappled light.',
    biome: 'forest', starCost: 45, seed: 4483, musicMood: 'mysterious',
    palette: { grass: '#7fc06a', grassAlt: '#6daf5c', sand: '#e9d6a6', rock: '#8f9a8a', water: '#5fb3c4', foliage: ['#4f9e5a', '#3f8a4e', '#6cb563'], accent: '#e76f6f' }
  },
  {
    id: 'lantern-bay', name: 'Lantern Bay', blurb: 'A cheerful harbor town strung with paper lanterns.',
    biome: 'harbor', starCost: 70, seed: 5591, musicMood: 'festive',
    palette: { grass: '#9fd27e', grassAlt: '#8cc56d', sand: '#f2dcae', rock: '#b0a79c', water: '#4fb0cf', foliage: ['#6fbf73', '#f4a259', '#8fd17e'], accent: '#ffb43b' }
  },
  {
    id: 'frostberry-isle', name: 'Frostberry Isle', blurb: 'Snowy hills, cozy cabins and berries that sparkle like frost.',
    biome: 'snow', starCost: 100, seed: 6607, musicMood: 'snowy',
    palette: { grass: '#eef6f7', grassAlt: '#dcecef', sand: '#e8eef0', rock: '#a9b7c2', water: '#7fb9d6', foliage: ['#5f9e8a', '#7fb7a3', '#c3e3ea'], accent: '#c3b1e1' }
  },
  {
    id: 'ember-mesa', name: 'Ember Mesa', blurb: 'Warm red cliffs, cacti in bloom and a gently glowing hot spring.',
    biome: 'mesa', starCost: 140, seed: 7723, musicMood: 'warm',
    palette: { grass: '#e3b97c', grassAlt: '#d8a868', sand: '#f3d3a1', rock: '#c97b5a', water: '#58b9c9', foliage: ['#7fae6a', '#a6c46b', '#f28b6b'], accent: '#e9965b' }
  },
  {
    id: 'starfall-atoll', name: 'Starfall Atoll', blurb: 'A dreamy ring of crystal sand where the stars come down to rest.',
    biome: 'crystal', starCost: 190, seed: 8849, musicMood: 'dreamy',
    palette: { grass: '#b9b4e8', grassAlt: '#a69fdf', sand: '#e9e3fb', rock: '#9a8fd0', water: '#7a8fe0', foliage: ['#c3b1e1', '#9fd8f0', '#f7c6e8'], accent: '#ffcf3f' }
  }
];
