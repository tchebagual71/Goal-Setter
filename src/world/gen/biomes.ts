/** Per-biome generation rules: terrain character, structures, prop mix and tool spot weights. */
import type { Biome, SpotKind } from '../../core/types';

export type PropType =
  | 'puff'
  | 'pine'
  | 'palm'
  | 'blossom'
  | 'fruit'
  | 'mushroom'
  | 'cactus'
  | 'crystal'
  | 'lantern'
  | 'bush'
  | 'berrybush'
  | 'rock'
  | 'hoodoo'
  | 'haybale'
  | 'snowman'
  | 'stump'
  | 'log'
  | 'flower'
  | 'tuft'
  | 'shell'
  | 'reed'
  | 'succulent'
  | 'shard'
  | 'cypress'
  | 'willow'
  | 'fern'
  | 'parasol'
  | 'dandelion'
  | 'starbloom';

export const PROP_TYPES: readonly PropType[] = [
  'puff', 'pine', 'palm', 'blossom', 'fruit', 'mushroom', 'cactus', 'crystal', 'lantern', 'bush', 'berrybush', 'rock',
  'hoodoo', 'haybale', 'snowman', 'stump', 'log', 'flower', 'tuft', 'shell', 'reed', 'succulent', 'shard', 'cypress', 'willow',
  'fern', 'parasol', 'dandelion', 'starbloom'
];

/** Collision radius at scale 1 (0 = decorative, walk-through). */
export const PROP_RADIUS: Record<PropType, number> = {
  puff: 0.5, pine: 0.45, palm: 0.35, blossom: 0.5, fruit: 0.5, mushroom: 0.55, cactus: 0.4, crystal: 0.5, lantern: 0.2,
  bush: 0.55, berrybush: 0.5, rock: 0.6, hoodoo: 0.85, haybale: 0.6, snowman: 0.45, stump: 0.4, log: 0.5,
  flower: 0, tuft: 0, shell: 0, reed: 0, succulent: 0, shard: 0,
  // Cypress and willow stand in for the cloud tree on their islands and keep its footprint, so nothing else moved.
  cypress: 0.5, willow: 0.5, fern: 0, parasol: 0, dandelion: 0, starbloom: 0
};

export type PropZone = 'inner' | 'rim' | 'any' | 'pond';

export interface PropRule {
  type: PropType;
  count: number;
  zone: PropZone;
  /** Scale range. */
  scale: [number, number];
  /** Scatter in clumps around a few centers (flowers, tufts). */
  clustered?: boolean;
}

export type PlazaKind = 'well' | 'fountain' | 'bonfire' | 'crystal';
export type RoofStyle = 'pyramid' | 'mushroom' | 'flat' | 'dome';

export interface BiomeRules {
  pond: boolean;
  plateaus: number;
  plateauHeight: [number, number];
  /** Added to the beach factor (−: more cliffs, +: more sand). */
  beachBias: number;
  plaza: PlazaKind;
  hut: { wall: string; roof: string; trim: string; door: string; style: RoofStyle };
  /** Extra harbor houses and strung lanterns. */
  town: boolean;
  /** Terrain always snowy regardless of season. */
  alwaysSnow: boolean;
  props: PropRule[];
  spots: [SpotKind, number][];
  /** Colors flowers pick from (palette accent is added). */
  flowers: string[];
}

const S: [number, number] = [0.8, 1.2];

export const BIOMES: Record<Biome, BiomeRules> = {
  meadow: {
    pond: true, plateaus: 1, plateauHeight: [0.8, 1.1], beachBias: 0, plaza: 'well', town: false, alwaysSnow: false,
    hut: { wall: '#fff4dc', roof: '#e8735a', trim: '#b9825a', door: '#8a5a3c', style: 'pyramid' },
    props: [
      { type: 'haybale', count: 3, zone: 'inner', scale: [0.9, 1.1] },
      { type: 'lantern', count: 2, zone: 'inner', scale: [1, 1] },
      { type: 'puff', count: 20, zone: 'inner', scale: S },
      { type: 'pine', count: 6, zone: 'inner', scale: S },
      { type: 'fruit', count: 4, zone: 'inner', scale: S },
      { type: 'bush', count: 18, zone: 'any', scale: [0.7, 1.15] },
      { type: 'rock', count: 12, zone: 'any', scale: [0.6, 1.2] },
      { type: 'reed', count: 14, zone: 'pond', scale: S },
      { type: 'flower', count: 170, zone: 'inner', scale: [0.8, 1.3], clustered: true },
      { type: 'tuft', count: 170, zone: 'any', scale: [0.7, 1.3], clustered: true },
      { type: 'dandelion', count: 46, zone: 'inner', scale: [0.8, 1.35], clustered: true }
    ],
    spots: [['bug', 3], ['flower', 3], ['dig', 2], ['fish', 2]],
    flowers: ['#ff8fab', '#ffd166', '#ffffff', '#b5a8ff', '#ff9f68']
  },
  orchard: {
    pond: true, plateaus: 1, plateauHeight: [0.8, 1.1], beachBias: 0.05, plaza: 'fountain', town: false, alwaysSnow: false,
    hut: { wall: '#fff0f3', roof: '#f28bb0', trim: '#c98a6b', door: '#9b5f4a', style: 'pyramid' },
    props: [
      { type: 'blossom', count: 20, zone: 'inner', scale: S },
      { type: 'fruit', count: 14, zone: 'inner', scale: S },
      { type: 'puff', count: 4, zone: 'inner', scale: S },
      { type: 'bush', count: 16, zone: 'any', scale: [0.7, 1.15] },
      { type: 'rock', count: 8, zone: 'any', scale: [0.6, 1.1] },
      { type: 'lantern', count: 2, zone: 'inner', scale: [1, 1] },
      { type: 'reed', count: 10, zone: 'pond', scale: S },
      { type: 'flower', count: 190, zone: 'inner', scale: [0.8, 1.3], clustered: true },
      { type: 'tuft', count: 120, zone: 'any', scale: [0.7, 1.2], clustered: true }
    ],
    spots: [['flower', 4], ['bug', 3], ['dig', 1], ['fish', 1]],
    flowers: ['#ff8fab', '#ffc2d6', '#ffffff', '#ffd166', '#f7a8ff']
  },
  beach: {
    pond: false, plateaus: 0, plateauHeight: [0.6, 0.9], beachBias: 0.45, plaza: 'bonfire', town: false, alwaysSnow: false,
    hut: { wall: '#f6e7c8', roof: '#5cc6c6', trim: '#c9a46b', door: '#7a6248', style: 'pyramid' },
    props: [
      { type: 'palm', count: 22, zone: 'any', scale: [0.85, 1.25] },
      { type: 'puff', count: 4, zone: 'inner', scale: S },
      { type: 'bush', count: 12, zone: 'inner', scale: [0.7, 1.1] },
      { type: 'rock', count: 18, zone: 'rim', scale: [0.6, 1.4] },
      { type: 'log', count: 6, zone: 'rim', scale: [0.8, 1.1] },
      { type: 'lantern', count: 2, zone: 'inner', scale: [1, 1] },
      { type: 'shell', count: 50, zone: 'rim', scale: [0.8, 1.4] },
      { type: 'flower', count: 60, zone: 'inner', scale: [0.8, 1.2], clustered: true },
      { type: 'tuft', count: 80, zone: 'inner', scale: [0.7, 1.2], clustered: true },
      { type: 'parasol', count: 5, zone: 'rim', scale: [0.95, 1.15] }
    ],
    spots: [['fish', 4], ['dig', 3], ['bug', 1]],
    flowers: ['#ff9f68', '#ffd166', '#ffffff', '#ff6f91']
  },
  forest: {
    pond: true, plateaus: 2, plateauHeight: [0.8, 1.2], beachBias: -0.1, plaza: 'bonfire', town: false, alwaysSnow: false,
    hut: { wall: '#f4ead6', roof: '#e76f6f', trim: '#a07850', door: '#6d4c35', style: 'mushroom' },
    props: [
      { type: 'mushroom', count: 10, zone: 'inner', scale: [0.8, 1.4] },
      { type: 'pine', count: 24, zone: 'inner', scale: [0.85, 1.35] },
      { type: 'puff', count: 8, zone: 'inner', scale: S },
      { type: 'bush', count: 22, zone: 'any', scale: [0.7, 1.2] },
      { type: 'rock', count: 14, zone: 'any', scale: [0.6, 1.2] },
      { type: 'stump', count: 6, zone: 'inner', scale: S },
      { type: 'log', count: 4, zone: 'inner', scale: S },
      { type: 'lantern', count: 3, zone: 'inner', scale: [1, 1] },
      { type: 'reed', count: 14, zone: 'pond', scale: S },
      { type: 'tuft', count: 190, zone: 'any', scale: [0.7, 1.4], clustered: true },
      { type: 'flower', count: 80, zone: 'inner', scale: [0.7, 1.1], clustered: true },
      { type: 'fern', count: 60, zone: 'any', scale: [0.8, 1.5], clustered: true }
    ],
    spots: [['bug', 4], ['flower', 2], ['dig', 2], ['fish', 1]],
    flowers: ['#ffffff', '#b5a8ff', '#ffd166', '#9fd8f0']
  },
  harbor: {
    pond: false, plateaus: 1, plateauHeight: [0.7, 1.0], beachBias: 0.1, plaza: 'fountain', town: true, alwaysSnow: false,
    hut: { wall: '#fdf0d5', roof: '#4f8fc0', trim: '#c9875a', door: '#7a4e36', style: 'pyramid' },
    props: [
      { type: 'lantern', count: 8, zone: 'inner', scale: [1, 1] },
      { type: 'cypress', count: 12, zone: 'inner', scale: S },
      { type: 'pine', count: 4, zone: 'inner', scale: S },
      { type: 'bush', count: 16, zone: 'any', scale: [0.7, 1.1] },
      { type: 'rock', count: 10, zone: 'rim', scale: [0.6, 1.2] },
      { type: 'shell', count: 20, zone: 'rim', scale: [0.8, 1.2] },
      { type: 'flower', count: 100, zone: 'inner', scale: [0.8, 1.2], clustered: true },
      { type: 'tuft', count: 100, zone: 'any', scale: [0.7, 1.2], clustered: true }
    ],
    spots: [['fish', 4], ['flower', 2], ['dig', 1], ['bug', 1]],
    flowers: ['#ffb43b', '#ff6f6f', '#ffffff', '#ffd166', '#8fd3ff']
  },
  snow: {
    pond: false, plateaus: 2, plateauHeight: [1.0, 1.4], beachBias: -0.15, plaza: 'bonfire', town: false, alwaysSnow: true,
    hut: { wall: '#9c6b4e', roof: '#f4f8fb', trim: '#6e4a36', door: '#4f3426', style: 'pyramid' },
    props: [
      { type: 'pine', count: 30, zone: 'inner', scale: [0.85, 1.4] },
      { type: 'rock', count: 16, zone: 'any', scale: [0.6, 1.3] },
      { type: 'berrybush', count: 14, zone: 'inner', scale: [0.8, 1.15] },
      { type: 'snowman', count: 2, zone: 'inner', scale: [1, 1.15] },
      { type: 'lantern', count: 4, zone: 'inner', scale: [1, 1] },
      { type: 'shard', count: 16, zone: 'any', scale: [0.6, 1.1] },
      { type: 'tuft', count: 50, zone: 'inner', scale: [0.7, 1.1], clustered: true },
      { type: 'flower', count: 30, zone: 'inner', scale: [0.7, 1.0], clustered: true }
    ],
    spots: [['fish', 3], ['dig', 3], ['bug', 1], ['flower', 1]],
    flowers: ['#c3b1e1', '#ffffff', '#9fd8f0', '#e85d75']
  },
  mesa: {
    pond: true, plateaus: 2, plateauHeight: [1.5, 2.1], beachBias: -0.3, plaza: 'well', town: false, alwaysSnow: false,
    hut: { wall: '#e9a77d', roof: '#f3d3a1', trim: '#b5654a', door: '#7a3f2c', style: 'flat' },
    props: [
      { type: 'cactus', count: 22, zone: 'any', scale: [0.8, 1.35] },
      { type: 'hoodoo', count: 7, zone: 'inner', scale: [0.8, 1.3] },
      { type: 'rock', count: 20, zone: 'any', scale: [0.6, 1.4] },
      { type: 'palm', count: 3, zone: 'inner', scale: [0.9, 1.1] },
      { type: 'bush', count: 6, zone: 'inner', scale: [0.6, 0.9] },
      { type: 'lantern', count: 2, zone: 'inner', scale: [1, 1] },
      { type: 'reed', count: 8, zone: 'pond', scale: S },
      { type: 'succulent', count: 40, zone: 'any', scale: [0.8, 1.4], clustered: true },
      { type: 'flower', count: 40, zone: 'inner', scale: [0.7, 1.1], clustered: true },
      { type: 'tuft', count: 50, zone: 'any', scale: [0.7, 1.1], clustered: true }
    ],
    spots: [['dig', 4], ['bug', 2], ['flower', 2], ['fish', 1]],
    flowers: ['#f28b6b', '#ffd166', '#ff6f91', '#ffffff']
  },
  crystal: {
    pond: true, plateaus: 1, plateauHeight: [0.9, 1.2], beachBias: 0.1, plaza: 'crystal', town: false, alwaysSnow: false,
    hut: { wall: '#f1ecff', roof: '#9a8fd0', trim: '#c3b1e1', door: '#6a5fa8', style: 'dome' },
    props: [
      { type: 'crystal', count: 20, zone: 'any', scale: [0.7, 1.4] },
      { type: 'willow', count: 10, zone: 'inner', scale: S },
      { type: 'mushroom', count: 6, zone: 'inner', scale: [0.7, 1.1] },
      { type: 'rock', count: 12, zone: 'any', scale: [0.6, 1.2] },
      { type: 'lantern', count: 3, zone: 'inner', scale: [1, 1] },
      { type: 'shard', count: 34, zone: 'any', scale: [0.6, 1.2] },
      { type: 'reed', count: 10, zone: 'pond', scale: S },
      { type: 'flower', count: 130, zone: 'inner', scale: [0.8, 1.3], clustered: true },
      { type: 'tuft', count: 90, zone: 'any', scale: [0.7, 1.2], clustered: true }
    ],
    spots: [['bug', 2], ['dig', 2], ['fish', 2], ['flower', 2]],
    flowers: ['#ffcf3f', '#f7c6e8', '#9fd8f0', '#ffffff', '#c3b1e1']
  }
};
