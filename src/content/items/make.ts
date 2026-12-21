/** Small constructors that keep the item data files compact. OWNER: content agent. */
import type { ItemCategory, ItemDef, ModelSpec, Rarity, Season } from '../../core/types';

export type Source = ItemDef['sources'][number];

export interface PlaceableArgs {
  id: string;
  name: string;
  rarity: Rarity;
  /** Coin price; 0 when the item is not sold in the shop. */
  price: number;
  stars: number;
  sources: Source[];
  desc: string;
  model: ModelSpec;
  seasons?: Season[];
  /** Defaults to the color of the model's first part. */
  icon?: string;
}

export function placeable(category: ItemCategory, a: PlaceableArgs): ItemDef {
  const def: ItemDef = {
    id: a.id,
    name: a.name,
    category,
    rarity: a.rarity,
    description: a.desc,
    price: a.price,
    unlockStars: a.stars,
    sources: a.sources,
    model: a.model,
    iconColor: a.icon ?? a.model.parts[0]?.color ?? '#cccccc'
  };
  if (a.seasons) def.seasons = a.seasons;
  return def;
}
