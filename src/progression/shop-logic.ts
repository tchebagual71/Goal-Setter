/** Pure shop rules: which items are sellable and the deterministic daily picks. */
import { hashString, mulberry32 } from '../core/rng';
import type { DayKey, IslandId, ItemDef, Season } from '../core/types';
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

/** How many of the day's picks lean toward the local island's own furnishing set (when enough are on sale). */
export const LOCAL_PICKS = 3;

/**
 * Deterministic daily picks: the same day, island and unlocked pool always give the same shelf. Each island's
 * stall has its own selection, and `isLocal` items (that island's set) take up to `LOCAL_PICKS` places.
 */
export function computeShopStock(
  items: readonly ItemDef[],
  day: DayKey,
  stars: number,
  season: Season,
  count = DAILY_PICKS,
  island?: IslandId,
  isLocal: (item: ItemDef) => boolean = () => false
): ItemDef[] {
  const pool = sellableItems(items, stars, season).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const rng = mulberry32(hashString(island ? `shop:${day}:${island}` : `shop:${day}`));
  const arr = [...pool];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  const local = arr.filter(isLocal).slice(0, Math.min(LOCAL_PICKS, count));
  return [...local, ...arr.filter((i) => !local.includes(i))].slice(0, count);
}
