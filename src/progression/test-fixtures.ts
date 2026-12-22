/**
 * Test-only fixtures for progression: a small content pack plus lightweight stand-ins for the world,
 * avatar, villagers and content modules (wired with vi.mock in the *.test files).
 */
import type { ReactNode } from 'react';
import { create } from 'zustand';
import type { ContentPack, IslandDef, IslandId, IslandLayout, ItemDef, ToolKind } from '../core/types';
import type { ProgressionContent } from './content-source';

const box = (color: string, footprint: [number, number] = [1, 1]) => ({
  footprint,
  parts: [
    { shape: 'roundedBox' as const, size: [0.8, 0.6, 0.8], position: [0, 0.3, 0] as [number, number, number], color },
    { shape: 'cylinder' as const, size: [0.1, 0.1, 0.4], position: [0, 0.8, -0.2] as [number, number, number], color: '#ffffff' }
  ]
});

function item(p: Partial<ItemDef> & Pick<ItemDef, 'id' | 'category'>): ItemDef {
  return {
    name: p.id.replace(/_/g, ' '),
    rarity: 'common',
    description: `A lovely ${p.id}.`,
    price: 0,
    unlockStars: 0,
    sources: [],
    iconColor: '#88cc99',
    ...p
  };
}

const palette: IslandDef['palette'] = { grass: '#9bd77a', grassAlt: '#86c96b', sand: '#f7e2b0', rock: '#b9b2a6', water: '#6cc3d5', foliage: ['#6fbf73'], accent: '#ffd166' };
export const FIXTURE_ISLANDS: IslandDef[] = [
  { id: 'sprout-cove', name: 'Sprout Cove', blurb: 'Home.', biome: 'meadow', starCost: 0, seed: 1, palette, musicMood: 'breezy' },
  { id: 'blossom-key', name: 'Blossom Key', blurb: 'Petals.', biome: 'orchard', starCost: 10, seed: 2, palette, musicMood: 'sunny' },
  { id: 'pebble-shoals', name: 'Pebble Shoals', blurb: 'Sand.', biome: 'beach', starCost: 25, seed: 3, palette, musicMood: 'mellow' }
];

export const FIXTURE_ITEMS: ItemDef[] = [
  item({ id: 'furniture_chair', category: 'furniture', price: 50, sources: ['shop', 'starter'], model: box('#d9a066') }),
  item({ id: 'furniture_table', category: 'furniture', price: 120, unlockStars: 15, sources: ['shop'], model: box('#a0522d', [2, 1]) }),
  item({ id: 'furniture_bench', category: 'furniture', price: 90, sources: ['shop'], model: box('#c08040', [3, 1]) }),
  item({ id: 'lighting_snow_lamp', category: 'lighting', price: 70, sources: ['shop'], seasons: ['winter'], model: box('#ffffff') }),
  item({ id: 'lighting_sun_lamp', category: 'lighting', price: 70, sources: ['shop'], seasons: ['summer'], model: box('#ffee88') }),
  item({ id: 'plant_fern', category: 'plant', price: 40, sources: ['shop'], model: box('#4f9e5a') }),
  item({ id: 'decor_vase', category: 'decor', price: 60, sources: ['shop'], model: box('#88aadd') }),
  item({ id: 'decor_rug', category: 'decor', price: 65, sources: ['shop'], model: box('#dd88aa', [2, 2]) }),
  item({ id: 'outdoor_mailbox', category: 'outdoor', price: 75, sources: ['shop'], model: box('#e76f6f') }),
  item({ id: 'outdoor_bench', category: 'outdoor', rarity: 'rare', sources: [], model: box('#b98a5a', [3, 1]) }),
  item({ id: 'wall_clock', category: 'wall', price: 55, sources: ['shop'], model: box('#f4a259') }),
  item({
    id: 'outfit_hat_sun',
    category: 'outfit',
    price: 80,
    sources: ['shop'],
    outfit: { slot: 'hat', style: 'strawHat', color: '#f7e2b0', accent: '#e76f6f', pattern: 'plain' }
  }),
  item({
    id: 'outfit_top_tee',
    category: 'outfit',
    price: 0,
    sources: ['starter'],
    outfit: { slot: 'top', style: 'tee', color: '#8fd3c7', accent: '#ffffff', pattern: 'stripes' }
  }),
  item({ id: 'tool_net', category: 'tool', price: 100, sources: ['shop'], tool: { kind: 'net' } }),
  item({ id: 'tool_rod', category: 'tool', price: 150, sources: ['shop'], tool: { kind: 'rod' } }),
  item({ id: 'decor_lucky_shell', category: 'decor', rarity: 'rare', sources: ['drop'], model: box('#f7c6e8') }),
  item({ id: 'decor_gift_bear', category: 'decor', sources: ['gift'], model: box('#c49a6c') }),
  item({ id: 'decor_gift_cake', category: 'decor', sources: ['gift'], model: box('#fff0f0') }),
  item({ id: 'furniture_level_throne', category: 'furniture', rarity: 'epic', sources: ['level'], model: box('#ffd166') }),
  item({ id: 'furniture_catalog_trophy', category: 'furniture', rarity: 'rare', sources: [], model: box('#ffcf3f') }),
  item({ id: 'collectible_glow_beetle', category: 'collectible', sources: [], spot: 'bug', model: box('#c3f584') }),
  item({ id: 'collectible_moth', category: 'collectible', sources: [], spot: 'bug', model: box('#ddddcc') }),
  item({ id: 'collectible_trout', category: 'collectible', sources: [], spot: 'fish', model: box('#7fb9d6') })
];

export const FIXTURE_PACK: ContentPack = {
  islands: FIXTURE_ISLANDS,
  villagers: [
    {
      id: 'v_guide', name: 'Mabel', species: 'bunny', personality: 'cheerful', islandId: 'sprout-cove', unlockStars: 0,
      colors: { body: '#fff', accent: '#f7a8c4', eyes: '#333' }, outfit: { top: '#8fd3c7', hat: null, hatColor: '#fff' },
      voice: { pitch: 300, speed: 1 }, catchphrase: 'hop hop', favoriteCategory: 'home', bio: 'Guide.', birthday: { month: 4, day: 2 }
    },
    {
      id: 'v_otto', name: 'Otto', species: 'bear', personality: 'sleepy', islandId: 'blossom-key', unlockStars: 12,
      colors: { body: '#a77b52', accent: '#f6e7c8', eyes: '#333' }, outfit: { top: '#ffd166', hat: 'beanie', hatColor: '#e76f6f' },
      voice: { pitch: 160, speed: 0.8 }, catchphrase: 'mmh', favoriteCategory: 'self-care', bio: 'Sleepy.', birthday: { month: 1, day: 9 }
    }
  ],
  items: FIXTURE_ITEMS,
  landmarks: [
    { id: 'lm_fountain', name: 'Fountain', description: 'Splashy.', unlockStars: 0, model: box('#a7d8f0', [2, 2]) },
    { id: 'lm_tower', name: 'Clock Tower', description: 'Tall.', unlockStars: 20, model: box('#c3b1e1', [2, 2]) }
  ],
  dialogue: [],
  questTemplates: []
};

export const FIXTURE_TOOLS: Record<ToolKind, string> = {
  net: 'tool_net',
  rod: 'tool_rod',
  'watering-can': 'tool_watering_can',
  shovel: 'tool_shovel',
  camera: 'tool_camera',
  umbrella: 'tool_umbrella'
};

export const FIXTURE_CONTENT: ProgressionContent = {
  pack: FIXTURE_PACK,
  starterItemIds: ['furniture_chair', 'outfit_top_tee'],
  toolItemIds: FIXTURE_TOOLS,
  catalogMilestones: [{ count: 5, itemId: 'furniture_catalog_trophy' }]
};

/* ---------------- module stand-ins ---------------- */

export const mockState = {
  equipped: new Set<string>(),
  blocked: new Set<string>(),
  obstacles: new Map<string, { islandId: string; x: number; z: number; r: number }>(),
  nearby: [] as unknown[]
};

const LAYOUT: Omit<IslandLayout, 'islandId'> = {
  radius: 20,
  playerSpawn: { x: 0, z: 4 },
  dock: { x: 0, z: 18 },
  shop: { x: 6, z: -4 },
  plaza: { x: 0, z: 0 },
  villagerSpots: [],
  landmarkSlots: [
    { x: 8, z: 8 },
    { x: -8, z: 8 }
  ],
  decorArea: { minX: -3, maxX: 3, minZ: -3, maxZ: 3 }
};
const layouts = new Map<IslandId, IslandLayout>();

export const worldMock = {
  playerRuntime: { x: 0, y: 0, z: 0, facing: 0, moving: false, running: false },
  useWorld: create<{ currentIsland: IslandId; location: 'island' | 'home' }>(() => ({ currentIsland: 'sprout-cove', location: 'island' })),
  getIslandLayout: (id: IslandId): IslandLayout => {
    let l = layouts.get(id);
    if (!l) {
      l = { ...LAYOUT, islandId: id };
      layouts.set(id, l);
    }
    return l;
  },
  heightAt: () => 0,
  isWalkable: (_id: IslandId, x: number, z: number) => !mockState.blocked.has(`${x},${z}`),
  registerObstacle: (id: string, islandId: string, x: number, z: number, r: number) => {
    mockState.obstacles.set(id, { islandId, x, z, r });
  },
  unregisterObstacle: (id: string) => {
    mockState.obstacles.delete(id);
  },
  setNearby: (t: unknown) => {
    mockState.nearby.push(t);
  }
};

export const avatarMock = {
  ItemThumb: ({ fallback }: { fallback?: ReactNode }) => fallback ?? null,
  ModelThumb: ({ fallback }: { fallback?: ReactNode }) => fallback ?? null,
  isEquipped: (id: string) => mockState.equipped.has(id),
  wearSlotOf: (item: ItemDef | undefined) => item?.outfit?.wear ?? item?.outfit?.slot ?? null
};

export const villagersMock = {
  sayLine: () => '',
  VillagerPortrait: () => null
};

export const contentMock = {
  CONTENT: { islands: FIXTURE_ISLANDS, villagers: [], items: [], landmarks: [], dialogue: [], questTemplates: [] },
  STARTER_ITEM_IDS: [],
  TOOL_ITEM_IDS: FIXTURE_TOOLS,
  CATALOG_MILESTONES: [],
  WARDROBE_SETS: [],
  wardrobeSetOf: () => undefined,
  eventItemHint: () => null
};

/**
 * The content stand-in plus the real furnishing tables (kinds, mounts, sets), which the home's logic is tested against.
 * Use as the factory of `vi.mock('../content', ...)`.
 */
export async function contentMockWithFurnishings(): Promise<Record<string, unknown>> {
  const { vi } = await import('vitest');
  const real = await vi.importActual<typeof import('../content')>('../content');
  const { FURNISH_KINDS, FURNISH_SETS, furnishMeta, hungWithout, isStandingWall, setPieces, surfaceTopOf } = real;
  return { ...contentMock, FURNISH_KINDS, FURNISH_SETS, furnishMeta, hungWithout, isStandingWall, setPieces, surfaceTopOf };
}

/** Deterministic RNG that replays the given values (then repeats the last). */
export function seq(...vals: number[]): () => number {
  let i = 0;
  return () => vals[Math.min(i++, vals.length - 1)];
}
