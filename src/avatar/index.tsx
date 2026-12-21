/** Avatar public API (CONTRACTS §4.3). OWNER: avatar. */
import { lazyComponent } from '../core/lazy';
export { useAvatar, isEquipped, STARTER_OUTFIT, initAvatar, slotForItemId, slotOfItem, starterOutfit, type AvatarState } from './store';
export { Avatar, outfitVisual, type AvatarController, type AvatarProps, type OutfitVisual } from './Avatar';
export { PlayerAvatar } from './PlayerAvatar';
export type { AvatarPreviewProps } from './AvatarPreview';
export type { OutfitIconProps } from './OutfitIcon';
// DOM-only UI (preview canvas, creator, wardrobe, outfit icons, look pickers) is code-split: these wrappers load
// their chunk on first render (and everything is prefetched when idle). Import OutfitIcon / LookControls directly
// from their files inside this module.
export const AvatarPreview = lazyComponent(() => import('./AvatarPreview').then((m) => m.AvatarPreview));
export const CharacterCreator = lazyComponent(() => import('./CharacterCreator').then((m) => m.CharacterCreator));
export const WardrobePanel = lazyComponent(() => import('./WardrobePanel').then((m) => m.WardrobePanel));
export { patternMaterial } from './patterns';
export { SKIN_TONES, HAIR_COLORS, EYE_COLORS, HAIR_LABELS, DEFAULT_LOOK } from './looks';
