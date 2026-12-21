/** Avatar public API. OWNER: avatar agent. (Phase-0 stub; replaced in Phase 1.) */
import { create } from 'zustand';
import type { AvatarAnim, AvatarLook, EquippedOutfit, ItemId, OutfitSlot } from '../core/types';

export interface AvatarState {
  look: AvatarLook;
  equipped: EquippedOutfit;
  setLook: (patch: Partial<AvatarLook>) => void;
  equip: (itemId: ItemId) => void;
  unequip: (slot: OutfitSlot) => void;
}
const EMPTY: EquippedOutfit = { hat: null, top: null, bottom: null, shoes: null, accessory: null };
export const useAvatar = create<AvatarState>(() => ({
  look: { name: 'Islander', skin: '#f5d0b5', hairStyle: 'bob', hairColor: '#6b4a3a', eyeColor: '#3b2f2a', blush: true },
  equipped: EMPTY,
  setLook: () => undefined,
  equip: () => undefined,
  unequip: () => undefined
}));
export const STARTER_OUTFIT: Partial<EquippedOutfit> = {};
export function isEquipped(itemId: ItemId): boolean {
  return Object.values(useAvatar.getState().equipped).includes(itemId);
}
export function Avatar(_p: { look: AvatarLook; equipped: EquippedOutfit; anim: AvatarAnim; scale?: number }) {
  return null;
}
export function PlayerAvatar() {
  return null;
}
export function AvatarPreview(_p: { look?: AvatarLook; equipped?: EquippedOutfit; size?: number; anim?: AvatarAnim }) {
  return null;
}
export function CharacterCreator(_p: { onDone: () => void }) {
  return null;
}
export function WardrobePanel() {
  return null;
}
export function initAvatar(): void {}
