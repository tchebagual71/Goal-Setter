/** Shared fixtures for avatar unit tests. OWNER: avatar. */
import type { ItemDef, OutfitPattern, OutfitSlot } from '../core/types';

export function outfitItem(id: string, slot: OutfitSlot, style: string, pattern: OutfitPattern = 'plain'): ItemDef {
  return {
    id,
    name: id.replace(/_/g, ' '),
    category: 'outfit',
    rarity: 'common',
    description: 'test item',
    price: 10,
    unlockStars: 0,
    sources: ['shop'],
    outfit: { slot, style, color: '#f4a259', accent: '#ffffff', pattern },
    iconColor: '#f4a259'
  };
}

export const FIXTURE_ITEMS: Record<string, ItemDef> = {
  outfit_hat_beanie: outfitItem('outfit_hat_beanie', 'hat', 'beanie', 'stripes'),
  outfit_hat_cap: outfitItem('outfit_hat_cap', 'hat', 'cap'),
  outfit_top_tee: outfitItem('outfit_top_tee', 'top', 'tee'),
  outfit_bottom_shorts: outfitItem('outfit_bottom_shorts', 'bottom', 'shorts'),
  outfit_shoes_sneakers: outfitItem('outfit_shoes_sneakers', 'shoes', 'sneakers'),
  outfit_acc_scarf: outfitItem('outfit_acc_scarf', 'accessory', 'scarf', 'dots'),
  furniture_chair: { ...outfitItem('furniture_chair', 'hat', 'none'), category: 'furniture', outfit: undefined }
};
