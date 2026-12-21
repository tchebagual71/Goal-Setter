/** Pure shop rules: which items are sellable and the deterministic daily picks. */
import { hashString, mulberry32 } from '../core/rng';
import type { DayKey, ItemDef, Season } from '../core/types';
import { isTool } from './content-source';

export const DAILY_PICKS = 8;

export function inSeason(item: ItemDef, season: Season): boolean {
  return !item.seasons || item.seasons.length === 0 || item.seasons.includes(season);
}

/** Sold in the shop at all (ignoring stars/season). */
export function isShopItem(item: ItemDef): boolean {
  return item.price > 0 && item.sources.includes('shop');
}

/** Non-tool items currently on sale for this many stars in this season. */
export function sellableItems(items: readonly ItemDef[], stars: number, season: Season): ItemDef[] {
  return items.filter((i) => isShopItem(i) && !isTool(i) && i.unlockStars <= stars && inSeason(i, season));
}

/** Deterministic daily picks (same day + same unlocked pool → same picks). */
export function computeShopStock(items: readonly ItemDef[], day: DayKey, stars: number, season: Season, count = DAILY_PICKS): ItemDef[] {
  const pool = sellableItems(items, stars, season).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const rng = mulberry32(hashString(`shop:${day}`));
  const arr = [...pool];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, count);
}
