/** Avatar public API (CONTRACTS §4.3). OWNER: avatar. */
import { lazyComponent } from '../core/lazy';
export { useAvatar, isEquipped, STARTER_OUTFIT, initAvatar, slotForItemId, slotOfItem, starterOutfit, type AvatarState } from './store';
export { Avatar, type AvatarController, type AvatarProps } from './Avatar';
export { outfitVisual, wearSlotOf, dyeParts, type Dyes, type OutfitVisual, type SavedOutfit } from './wear';
export { PlayerAvatar } from './PlayerAvatar';
// Player emotes: open the wheel with `useEmoteWheel.getState().setOpen(true)`, play one directly, or react to one.
export { EMOTES, onPlayerEmote, playEmote, useEmoteWheel, type PlayerEmote } from './emotes';
export type { AvatarPreviewProps } from './AvatarPreview';
export type { OutfitIconProps } from './OutfitIcon';
// DOM-only UI (preview canvas, creator, wardrobe, outfit icons, look pickers) is code-split: these wrappers load
// their chunk on first render (and everything is prefetched when idle). Import OutfitIcon / LookControls directly
// from their files inside this module.
export const AvatarPreview = lazyComponent(() => import('./AvatarPreview').then((m) => m.AvatarPreview));
export const CharacterCreator = lazyComponent(() => import('./CharacterCreator').then((m) => m.CharacterCreator));
export const WardrobePanel = lazyComponent(() => import('./WardrobePanel').then((m) => m.WardrobePanel));
/** Picture of a wearable drawn from its real model. Props: itemId, size (CSS px), dyes?, fallback? (shown until drawn, or without WebGL). */
export const ItemThumb = lazyComponent(() => import('./thumbs').then((m) => m.ItemThumb));
/** Picture of a furnishing or landmark, drawn from its real model (DOM, lazy); `fallback` shows until then. */
export const ModelThumb = lazyComponent(() => import('./thumbs').then((m) => m.ModelThumb));
export { patternMaterial } from './patterns';
export { SKIN_TONES, HAIR_COLORS, EYE_COLORS, HAIR_LABELS, DEFAULT_LOOK } from './looks';
// Modelling helpers (lofts, swept tubes, smooth blobs, cached primitives) for the other character modules.
export * as sculpt from './sculpt';
export { G as primitives, alignY } from './geo';
export { canUseWebGL } from './webgl';
export { studioLights } from './studio';
