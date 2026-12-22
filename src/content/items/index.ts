/** All items, in catalog order. OWNER: content agent. */
import type { ItemDef } from '../../core/types';
import { BLOSSOMS } from './blossoms';
import { COLLECTIBLES } from './collectibles';
import { DECOR } from './decor';
import { EVENT_ITEMS } from './festival';
import { FURNISHINGS } from './furnish';
import { FURNITURE } from './furniture';
import { BIRTHDAY_KEEPSAKES, FRIENDSHIP_KEEPSAKES, KEEPSAKES } from './keepsakes';
import { OUTFITS, STARTER_OUTFIT } from './outfits';
import { TOOLS } from './tools';
import { WARDROBE } from './wardrobe';

export const ITEMS: ItemDef[] = [...FURNITURE, ...DECOR, ...FURNISHINGS, ...OUTFITS, ...TOOLS, ...COLLECTIBLES, ...BLOSSOMS, ...KEEPSAKES, ...EVENT_ITEMS, ...WARDROBE];
export { STARTER_OUTFIT, BIRTHDAY_KEEPSAKES, FRIENDSHIP_KEEPSAKES };
export { getWearableModel, WARDROBE, WARDROBE_SETS, wardrobeSetOf, wearableKind, type WardrobeSet } from './wardrobe';
export type { WearableAnchor, WearableKind, WearableMat, WearableModel, WearablePart, WearableShape } from './wardrobe-model';
