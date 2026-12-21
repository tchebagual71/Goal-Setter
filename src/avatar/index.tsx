/** Avatar public API (CONTRACTS §4.3). OWNER: avatar. */
export { useAvatar, isEquipped, STARTER_OUTFIT, initAvatar, slotForItemId, slotOfItem, starterOutfit, type AvatarState } from './store';
export { Avatar, outfitVisual, type AvatarController, type AvatarProps, type OutfitVisual } from './Avatar';
export { PlayerAvatar } from './PlayerAvatar';
export { AvatarPreview, type AvatarPreviewProps } from './AvatarPreview';
export { CharacterCreator } from './CharacterCreator';
export { WardrobePanel } from './WardrobePanel';
export { OutfitIcon, OutfitItemIcon, type OutfitIconProps } from './OutfitIcon';
export { HairIcon, LookPickers, NameField } from './LookControls';
export { patternMaterial } from './patterns';
export { SKIN_TONES, HAIR_COLORS, EYE_COLORS, HAIR_LABELS, DEFAULT_LOOK } from './looks';
