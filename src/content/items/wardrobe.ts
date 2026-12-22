/** The wardrobe collection: every themed set, its items, and lookups for custom models and set membership. OWNER: content agent. */
import type { IslandId, ItemDef, ItemId, Season } from '../../core/types';
import { ISLAND_SETS } from './wardrobe-islands';
import { THEME_SETS } from './wardrobe-themes';
import { wardrobeItem, wardrobeItemId, type WardrobeSetDef, type WearableKind, type WearableModel } from './wardrobe-model';

export interface WardrobeSet {
  id: string;
  name: string;
  blurb: string;
  islandId?: IslandId;
  season?: Season;
  itemIds: ItemId[];
}

const DEFS: WardrobeSetDef[] = [...THEME_SETS, ...ISLAND_SETS];

export const WARDROBE: ItemDef[] = DEFS.flatMap((s) => s.rows.map((r) => wardrobeItem(r, s.season)));
export const WARDROBE_SETS: WardrobeSet[] = DEFS.map(({ rows, ...s }) => ({ ...s, itemIds: rows.map(wardrobeItemId) }));

const models = new Map<ItemId, WearableModel>();
const kinds = new Map<ItemId, WearableKind>();
for (const s of DEFS) {
  for (const r of s.rows) {
    models.set(wardrobeItemId(r), r.model);
    kinds.set(wardrobeItemId(r), r.kind);
  }
}
const setByItem = new Map<ItemId, WardrobeSet>(WARDROBE_SETS.flatMap((s) => s.itemIds.map((id) => [id, s] as const)));

/** The item's own geometry; undefined for pieces drawn from a built-in style. */
export function getWearableModel(id: ItemId): WearableModel | undefined {
  return models.get(id);
}
/** What sort of piece a wardrobe item is (outerwear, bag, held...); undefined for older outfit items. */
export function wearableKind(id: ItemId): WearableKind | undefined {
  return kinds.get(id);
}
/** The named set an item belongs to, if any. */
export function wardrobeSetOf(id: ItemId): WardrobeSet | undefined {
  return setByItem.get(id);
}
