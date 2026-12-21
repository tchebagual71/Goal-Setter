/** All items, in catalog order. OWNER: content agent. */
import type { ItemDef } from '../../core/types';
import { COLLECTIBLES } from './collectibles';
import { DECOR } from './decor';
import { FURNITURE } from './furniture';
import { OUTFITS, STARTER_OUTFIT } from './outfits';
import { TOOLS } from './tools';

export const ITEMS: ItemDef[] = [...FURNITURE, ...DECOR, ...OUTFITS, ...TOOLS, ...COLLECTIBLES];
export { STARTER_OUTFIT };
