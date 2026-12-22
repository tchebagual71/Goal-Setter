/** The furnishing expansion: every set, its pieces and how each piece sits in a room. OWNER: progression (interiors). */
import type { IslandId, ItemDef, ItemId } from '../../core/types';
import { HOME_SET_ITEMS } from './furnishHomes';
import { FURNISH_META, type FurnishMeta } from './furnishKit';
import { STYLE_SET_ITEMS } from './furnishStyles';

export { FURNISH_KINDS, type FurnishKind, type FurnishMeta, type FurnishMount } from './furnishKit';

export const FURNISHINGS: ItemDef[] = [...HOME_SET_ITEMS, ...STYLE_SET_ITEMS];

export interface FurnishSetDef {
  id: string;
  name: string;
  blurb: string;
  /** Island whose look the set follows (its pieces show up more often in that island's daily picks). */
  islandId?: IslandId;
}

export const FURNISH_SETS: readonly FurnishSetDef[] = [
  { id: 'cottage', name: 'Clover Cottage', blurb: 'Honey oak, clover green and a quilt with stories.', islandId: 'sprout-cove' },
  { id: 'kitchen', name: 'Sunny Kitchen', blurb: 'Mint enamel, butcher block and something simmering.' },
  { id: 'bath', name: 'Bubble Bath', blurb: 'Fluffy towels, tall bubbles, nowhere to be.' },
  { id: 'reading', name: 'Reading Nook', blurb: 'High wings, soft light and one more chapter.' },
  { id: 'music', name: 'Music Room', blurb: 'A little out of tune, entirely in the mood.' },
  { id: 'craft', name: "Maker's Corner", blurb: 'Yarn, paint, clay and brave ideas.' },
  { id: 'tea', name: 'Afternoon Tea', blurb: 'Warm cups and unhurried company.' },
  { id: 'garden', name: 'Garden Party', blurb: 'Paths, petals and water for the plot outside.' },
  { id: 'orchard', name: 'Peach Orchard', blurb: 'Blossom pink and baskets of fruit.', islandId: 'blossom-key' },
  { id: 'seaside', name: 'Driftwood Bay', blurb: 'Sea glass, shells and sun-bleached wood.', islandId: 'pebble-shoals' },
  { id: 'forest', name: 'Fern Hollow', blurb: 'Bark, moss and friendly mushrooms.', islandId: 'mossy-hollow' },
  { id: 'lantern', name: 'Lantern Festival', blurb: 'Red lacquer, gold tassels and paper light.', islandId: 'lantern-bay' },
  { id: 'winter', name: 'Frostlight Cabin', blurb: 'Pine logs, thick wool and a crackling hearth.', islandId: 'frostberry-isle' },
  { id: 'desert', name: 'Sunbaked Adobe', blurb: 'Warm clay, bright tiles and long sunsets.', islandId: 'ember-mesa' },
  { id: 'starry', name: 'Night Sky', blurb: 'Moons, clouds and furniture from orbit.', islandId: 'starfall-atoll' }
];

/** Older pieces with a clear top that small things can stand on (height in meters). */
const OLD_TOPS: Record<ItemId, number> = {
  furniture_sprout_table: 0.755,
  furniture_picnic_table: 0.76,
  furniture_driftwood_table: 0.755,
  furniture_mesa_dining_table: 0.765,
  furniture_seaglass_dresser: 1.0,
  furniture_captain_chest: 0.73,
  furniture_orchard_crate_shelf: 0.98,
  furniture_terracotta_shelf: 1.3,
  furniture_oak_bookcase: 1.6,
  furniture_icebox_fridge: 1.62
};

/** Older "wall" pieces that stand on their own feet: they stay dividers instead of hanging up. */
const STANDING_WALLS: readonly ItemId[] = ['wall_hedge', 'wall_painted_screen', 'wall_moss_stone', 'wall_log_cabin', 'wall_adobe_arch'];

/** Stands and feet to leave off when an older panel hangs on a wall (indexes into its model parts). */
const HUNG_WITHOUT: Record<ItemId, readonly number[]> = {
  wall_notice_board: [2, 3],
  wall_shell_mosaic: [2, 3],
  wall_star_tapestry: [2, 3],
  wall_harbor_map: [0, 1, 2]
};

/** Hand-written placement metadata, or undefined when it should be derived from the item itself. */
export function furnishMeta(id: ItemId): FurnishMeta | undefined {
  return FURNISH_META.get(id);
}
export const surfaceTopOf = (id: ItemId): number | undefined => FURNISH_META.get(id)?.top ?? OLD_TOPS[id];
export const isStandingWall = (id: ItemId): boolean => STANDING_WALLS.includes(id);
export const hungWithout = (id: ItemId): readonly number[] => HUNG_WITHOUT[id] ?? [];

let bySet: Map<string, ItemId[]> | null = null;
/** Piece ids per set, in catalog order. */
export function setPieces(setId: string): readonly ItemId[] {
  if (!bySet) {
    bySet = new Map(FURNISH_SETS.map((s) => [s.id, []]));
    for (const i of FURNISHINGS) bySet.get(FURNISH_META.get(i.id)?.setId ?? '')?.push(i.id);
  }
  return bySet.get(setId) ?? [];
}
