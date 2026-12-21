/** Progression public API. OWNER: progression agent. (Phase-0 stub; replaced in Phase 1.) */
import { create } from 'zustand';
import type { BuiltLandmark, DayKey, IslandId, ItemDef, ItemId, PlacedItem, RewardBundle, ToolKind, UnlockNode, VillagerId } from '../core/types';

export interface ProgressState {
  coins: number;
  stars: number;
  xp: number;
  level: number;
  inventory: Record<ItemId, number>;
  discovered: ItemId[];
  claimedUnlocks: string[];
  placed: PlacedItem[];
  landmarks: BuiltLandmark[];
  completionsSinceGift: number;
  catalogMilestonesClaimed: number[];
  buy: (itemId: ItemId) => boolean;
  claimUnlock: (nodeId: string) => boolean;
  placeItem: (itemId: ItemId, islandId: IslandId, x: number, z: number, rot: 0 | 1 | 2 | 3) => PlacedItem | null;
  moveItem: (uid: string, x: number, z: number, rot: 0 | 1 | 2 | 3) => boolean;
  storeItem: (uid: string) => void;
}
export const useProgress = create<ProgressState>(() => ({
  coins: 0, stars: 0, xp: 0, level: 1, inventory: {}, discovered: [], claimedUnlocks: [], placed: [], landmarks: [],
  completionsSinceGift: 0, catalogMilestonesClaimed: [],
  buy: () => false, claimUnlock: () => false, placeItem: () => null, moveItem: () => false, storeItem: () => undefined
}));
export function grant(_r: RewardBundle, _s: string): void {}
export function levelForXp(_xp: number) {
  return { level: 1, into: 0, needed: 75 };
}
export function getUnlockTree(): UnlockNode[] {
  return [];
}
export function availableUnlocks(): UnlockNode[] {
  return [];
}
export function isIslandUnlocked(id: IslandId): boolean {
  return id === 'sprout-cove';
}
export function isVillagerUnlocked(_id: VillagerId): boolean {
  return false;
}
export function isLandmarkUnlocked(_id: string): boolean {
  return false;
}
export function hasTool(_k: ToolKind): boolean {
  return false;
}
export function ownsItem(_id: ItemId): boolean {
  return false;
}
export function shopStock(_d: DayKey): ItemDef[] {
  return [];
}
export function PlacedDecor() {
  return null;
}
export function Landmarks() {
  return null;
}
export function ShopPanel() {
  return null;
}
export function CatalogPanel() {
  return null;
}
export function InventoryPanel() {
  return null;
}
export function StarTreePanel() {
  return null;
}
export function DecorateToolbar() {
  return null;
}
export function ItemIcon(_p: { itemId: ItemId; size?: number }) {
  return null;
}
export function initProgression(): void {}
