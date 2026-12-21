/** All items, in catalog order. OWNER: content agent. */
import type { ItemDef } from '../../core/types';
import { BLOSSOMS } from './blossoms';
import { COLLECTIBLES } from './collectibles';
import { DECOR } from './decor';
import { FURNITURE } from './furniture';
import { BIRTHDAY_KEEPSAKES, FRIENDSHIP_KEEPSAKES, KEEPSAKES } from './keepsakes';
import { OUTFITS, STARTER_OUTFIT } from './outfits';
import { TOOLS } from './tools';

export const ITEMS: ItemDef[] = [...FURNITURE, ...DECOR, ...OUTFITS, ...TOOLS, ...COLLECTIBLES, ...BLOSSOMS, ...KEEPSAKES];
export { STARTER_OUTFIT, BIRTHDAY_KEEPSAKES, FRIENDSHIP_KEEPSAKES };
