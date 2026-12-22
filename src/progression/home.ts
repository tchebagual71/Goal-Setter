/**
 * The player's home: pure rules. Built by finishing real tasks (never by grinding), entered once the
 * cottage stands, decorated inside on a 1 m grid, and grown with Star Tree room upgrades.
 *
 * Interior coordinates (meters, its own space): the door wall is the front (+Z) edge of row z = 0 and the
 * room grows backward (−Z) and sideways, so every placement stays valid when the room gets bigger.
 * All room sizes are even, so the doorway (cells x = −1 and x = 0 of row z = 0) is always centered.
 */
import { furnishMeta } from '../content/items/furnish';
import type { HomeStage, IslandLayout, ItemCategory, ItemDef, ItemId, PlaceId, PlacedItem } from '../core/types';

/** Lifetime completed tasks needed for each construction stage. */
export const HOME_STAGE_TASKS = [0, 2, 5, 10] as const;
export const HOME_FINISHED: HomeStage = 3;
export const HOME_STAGE_NAMES = ['Staked plot', 'Foundation', 'Timber frame', 'Cozy cottage'] as const;

export function homeStageFor(tasks: number): HomeStage {
  const n = Number.isFinite(tasks) ? tasks : 0;
  if (n >= HOME_STAGE_TASKS[3]) return 3;
  if (n >= HOME_STAGE_TASKS[2]) return 2;
  if (n >= HOME_STAGE_TASKS[1]) return 1;
  return 0;
}

export interface HomeProgress {
  stage: HomeStage;
  finished: boolean;
  /** Lifetime tasks counted so far (capped at the final threshold). */
  tasks: number;
  /** Task count at which the next stage is built (the final threshold once finished). */
  nextAt: number;
  /** Tasks still needed for the next stage (0 once finished). */
  toNext: number;
  /** Tasks still needed for the finished cottage (0 once finished). */
  toFinish: number;
}

export function homeProgress(tasks: number): HomeProgress {
  const total = HOME_STAGE_TASKS[3];
  const n = Math.max(0, Math.min(total, Math.floor(Number.isFinite(tasks) ? tasks : 0)));
  const stage = homeStageFor(n);
  const finished = stage === HOME_FINISHED;
  const nextAt = finished ? total : HOME_STAGE_TASKS[(stage + 1) as 1 | 2 | 3];
  return { stage, finished, tasks: n, nextAt, toNext: nextAt - n, toFinish: total - n };
}

/** "Home: 3 of 5 tasks to the next stage" — friendly, never a nag. */
export function homeProgressText(tasks: number): string {
  const p = homeProgress(tasks);
  if (p.finished) return 'Your home is finished. Step inside!';
  return `Home: ${p.tasks} of ${p.nextAt} tasks to the next stage`;
}

/** Short HUD hint: "Home: 4 more tasks". */
export function homeHintText(tasks: number): string | null {
  const p = homeProgress(tasks);
  if (p.finished) return null;
  return `Home: ${p.toFinish} more ${p.toFinish === 1 ? 'task' : 'tasks'}`;
}

/* ---------------- rooms ---------------- */

export type HomeRoomLevel = 0 | 1 | 2;
/** Room edge length in meters (= cells) per level. */
export const HOME_ROOM_SIZES = [6, 8, 10] as const;
/** Star Tree nodes (kind 'feature') that grow the room. */
export const HOME_ROOM_NODES = [
  { id: 'home:room-2', targetId: 'room-2', starCost: 40, level: 1 as HomeRoomLevel, label: 'Bigger home (8 × 8)' },
  { id: 'home:room-3', targetId: 'room-3', starCost: 100, level: 2 as HomeRoomLevel, label: 'Grand home (10 × 10)' }
] as const;

export function isHomeNodeId(id: string): boolean {
  return id.startsWith('home:');
}

export function homeRoomLevelFor(claimed: readonly string[]): HomeRoomLevel {
  let level: HomeRoomLevel = 0;
  for (const n of HOME_ROOM_NODES) if (claimed.includes(n.id) && n.level > level) level = n.level;
  return level;
}

/** Placeable cells of the room (inclusive cell coords), same shape as an island decor area. */
export function homeRoomArea(level: HomeRoomLevel): IslandLayout['decorArea'] {
  const size = HOME_ROOM_SIZES[level] ?? HOME_ROOM_SIZES[0];
  return { minX: -size / 2, maxX: size / 2 - 1, minZ: -(size - 1), maxZ: 0 };
}

/** The two cells just inside the door; kept clear so the player can always get in and out. */
export const HOME_DOOR_CELLS = [
  { x: -1, z: 0 },
  { x: 0, z: 0 }
] as const;

export function isHomeDoorCell(x: number, z: number): boolean {
  return z === 0 && (x === -1 || x === 0);
}

/** Number of windows on the back wall (the grand room gets a second one). */
export function homeWindowCount(level: HomeRoomLevel): number {
  return level >= 2 ? 2 : 1;
}

/* ---------------- style ---------------- */

export interface HomeWallStyle {
  id: string;
  name: string;
  color: string;
  trim: string;
}
export interface HomeFloorStyle {
  id: string;
  name: string;
  kind: 'planks' | 'checker' | 'tatami' | 'stone';
  a: string;
  b: string;
}

export const HOME_WALLS: readonly HomeWallStyle[] = [
  { id: 'cream', name: 'Buttercream', color: '#fbeed3', trim: '#e9cfa0' },
  { id: 'mint', name: 'Mint', color: '#d9f0de', trim: '#a9d6b6' },
  { id: 'blush', name: 'Blush', color: '#fbdfe2', trim: '#f0b5bf' },
  { id: 'sky', name: 'Sky', color: '#d8ebf7', trim: '#a8cde6' },
  // Saved as indexes: only ever append.
  { id: 'peach', name: 'Peach', color: '#ffe3cf', trim: '#f4b48f' },
  { id: 'lemon', name: 'Lemon curd', color: '#fdf1bf', trim: '#ecd074' },
  { id: 'lilac', name: 'Lilac', color: '#e9e0f6', trim: '#c3b0e0' },
  { id: 'sage', name: 'Sage', color: '#dfe8d3', trim: '#a5ba8b' },
  { id: 'seaglass', name: 'Sea glass', color: '#d3efec', trim: '#86c8c4' },
  { id: 'timber', name: 'Cabin timber', color: '#ecd3b2', trim: '#b98b62' },
  { id: 'terracotta', name: 'Terracotta', color: '#f3c9ae', trim: '#cf8261' },
  { id: 'festival', name: 'Festival red', color: '#f7d9cd', trim: '#c4615a' },
  { id: 'midnight', name: 'Midnight', color: '#8f90c4', trim: '#5f5c9c' },
  { id: 'snow', name: 'Fresh snow', color: '#f7f9fb', trim: '#c4d8e4' }
];

export const HOME_FLOORS: readonly HomeFloorStyle[] = [
  { id: 'planks', name: 'Honey planks', kind: 'planks', a: '#e2b784', b: '#d6a870' },
  { id: 'checker', name: 'Cream checker', kind: 'checker', a: '#f6ecd6', b: '#cfe3d2' },
  { id: 'tatami', name: 'Woven mat', kind: 'tatami', a: '#cfd99a', b: '#bccb86' },
  { id: 'stone', name: 'Soft stone', kind: 'stone', a: '#d9d3ca', b: '#c9c2b8' },
  // Saved as indexes: only ever append.
  { id: 'driftwood', name: 'Driftwood', kind: 'planks', a: '#e6dac6', b: '#d8cab2' },
  { id: 'walnut', name: 'Walnut', kind: 'planks', a: '#b98a68', b: '#a97a5a' },
  { id: 'cherry', name: 'Cherry wood', kind: 'planks', a: '#dba28c', b: '#cd907a' },
  { id: 'rosecheck', name: 'Rose checker', kind: 'checker', a: '#fdf3ee', b: '#f4c6cc' },
  { id: 'seacheck', name: 'Sea checker', kind: 'checker', a: '#f3faf9', b: '#a9d8dc' },
  { id: 'nightcheck', name: 'Night checker', kind: 'checker', a: '#a9a6d6', b: '#7f7cb8' },
  { id: 'straw', name: 'Golden straw', kind: 'tatami', a: '#ead79a', b: '#dcc584' },
  { id: 'terratile', name: 'Terracotta tile', kind: 'stone', a: '#e0a184', b: '#d18e70' },
  { id: 'slate', name: 'Blue slate', kind: 'stone', a: '#b4c3cf', b: '#a1b2c0' }
];

/* ---------------- cottage exterior ---------------- */

export interface HomeColorStyle {
  id: string;
  name: string;
  color: string;
}

export const HOME_ROOF_STYLES: readonly HomeColorStyle[] = [
  { id: 'coral', name: 'Coral', color: '#f2a093' },
  { id: 'fern', name: 'Fern', color: '#86cdb0' },
  { id: 'rose', name: 'Rose', color: '#eda2c2' },
  { id: 'harbor', name: 'Harbor blue', color: '#8dbfe8' },
  { id: 'honey', name: 'Honey', color: '#f0c069' },
  { id: 'plum', name: 'Plum', color: '#b39ad8' },
  { id: 'berry', name: 'Berry', color: '#d9737c' },
  { id: 'slate', name: 'Slate', color: '#8d9bb0' }
];
export const HOME_DOOR_STYLES: readonly HomeColorStyle[] = [
  { id: 'seafoam', name: 'Seafoam', color: '#7cc4b8' },
  { id: 'butter', name: 'Butter', color: '#f6c56f' },
  { id: 'cornflower', name: 'Cornflower', color: '#8fb7e8' },
  { id: 'apricot', name: 'Apricot', color: '#f3a08c' },
  { id: 'raspberry', name: 'Raspberry', color: '#d9738f' },
  { id: 'walnut', name: 'Walnut', color: '#9a6f50' }
];

/**
 * The cottage mesh lives in src/world and still derives its roof and door from the interior wall index. Turn this
 * on once `HomePlot` reads `homeExterior()`; until then the picker stays hidden so no control does nothing.
 */
export const HOME_EXTERIOR_READY = true;

export function clampStyleIndex(n: unknown, count: number): number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < count ? n : 0;
}

/* ---------------- indoor / garden ---------------- */

export type PlaceKind = 'indoor' | 'garden' | 'both';

const PLACE_KIND: Partial<Record<ItemCategory, PlaceKind>> = {
  furniture: 'indoor',
  decor: 'indoor',
  lighting: 'indoor',
  collectible: 'indoor',
  outdoor: 'garden',
  // Potted plants and standing wall pieces (hedges, trellises, screens) feel right in both places.
  plant: 'both',
  wall: 'both'
};

export const PLACE_KIND_LABEL: Record<PlaceKind, string> = { indoor: 'Indoor', garden: 'Garden', both: 'Anywhere' };

export function placeKindOf(item: (Pick<ItemDef, 'category'> & { id?: ItemId }) | undefined): PlaceKind {
  // The furnishing sets' wall pieces need a real wall; older panels can also stand in a garden.
  if (item?.category === 'wall' && item.id && furnishMeta(item.id)) return 'indoor';
  return (item && PLACE_KIND[item.category]) ?? 'indoor';
}

export function canPlaceIn(item: (Pick<ItemDef, 'category'> & { id?: ItemId }) | undefined, place: PlaceId): boolean {
  const kind = placeKindOf(item);
  return kind === 'both' || (place === 'home' ? kind === 'indoor' : kind === 'garden');
}

/**
 * One-time move for saves from before the home existed: indoor-only pieces that were placed out on an
 * island go back to the bag (nothing is lost); garden pieces stay exactly where they are.
 */
export function packIndoorPlacements(
  placed: readonly PlacedItem[],
  inventory: Readonly<Record<ItemId, number>>,
  itemOf: (id: ItemId) => Pick<ItemDef, 'category'> | undefined
): { placed: PlacedItem[]; inventory: Record<ItemId, number>; packed: PlacedItem[] } {
  const keep: PlacedItem[] = [];
  const packed: PlacedItem[] = [];
  const inv: Record<ItemId, number> = { ...inventory };
  for (const p of placed) {
    if (p.islandId !== 'home' && !canPlaceIn(itemOf(p.itemId), p.islandId)) {
      packed.push(p);
      inv[p.itemId] = (inv[p.itemId] ?? 0) + 1;
    } else {
      keep.push(p);
    }
  }
  return { placed: keep, inventory: inv, packed };
}
