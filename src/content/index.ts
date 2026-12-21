/** Content public API. OWNER: content agent. (Phase-0 seed; expanded in Phase 1.) */
import type {
  ContentPack,
  DialogueContext,
  DialogueLine,
  IslandDef,
  IslandId,
  ItemCategory,
  ItemDef,
  ItemId,
  LandmarkDef,
  OutfitSlot,
  Personality,
  ToolKind,
  VillagerDef,
  VillagerId
} from '../core/types';
import { ISLANDS } from './islands';

export const CONTENT: ContentPack = {
  islands: ISLANDS,
  villagers: [],
  items: [],
  landmarks: [],
  dialogue: [],
  questTemplates: []
};

export function getIsland(id: IslandId): IslandDef {
  const i = CONTENT.islands.find((x) => x.id === id);
  if (!i) throw new Error(`Unknown island ${id}`);
  return i;
}
export function getVillager(id: VillagerId): VillagerDef | undefined {
  return CONTENT.villagers.find((v) => v.id === id);
}
export function getItem(id: ItemId): ItemDef | undefined {
  return CONTENT.items.find((v) => v.id === id);
}
export function getLandmark(id: string): LandmarkDef | undefined {
  return CONTENT.landmarks.find((v) => v.id === id);
}
export function villagersOnIsland(id: IslandId): VillagerDef[] {
  return CONTENT.villagers.filter((v) => v.islandId === id);
}
export function linesFor(context: DialogueContext, personality?: Personality, villagerId?: VillagerId): DialogueLine[] {
  const all = CONTENT.dialogue.filter((l) => l.context === context);
  const own = all.filter((l) => villagerId && l.villagerId === villagerId);
  const pers = all.filter((l) => !l.villagerId && personality && l.personality === personality);
  const gen = all.filter((l) => !l.villagerId && !l.personality);
  return [...own, ...pers, ...gen];
}
export function itemsByCategory(cat: ItemCategory): ItemDef[] {
  return CONTENT.items.filter((i) => i.category === cat);
}
export function dropTable(): ItemDef[] {
  return CONTENT.items.filter((i) => i.sources.includes('drop'));
}
export function giftTable(): ItemDef[] {
  return CONTENT.items.filter((i) => i.sources.includes('gift'));
}
export function fillTokens(text: string, tokens: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => tokens[k] ?? m);
}
export const STARTER_ITEM_IDS: ItemId[] = [];
export const STARTER_OUTFIT_IDS: Partial<Record<OutfitSlot, ItemId>> = {};
export const GUIDE_VILLAGER_ID: VillagerId = 'v_guide';
export const TOOL_ITEM_IDS: Record<ToolKind, ItemId> = {
  net: 'tool_net',
  rod: 'tool_rod',
  'watering-can': 'tool_watering_can',
  shovel: 'tool_shovel',
  camera: 'tool_camera',
  umbrella: 'tool_umbrella'
};
export const CATALOG_MILESTONES: { count: number; itemId: ItemId }[] = [];
export function validateContent(pack: ContentPack = CONTENT): string[] {
  return pack.islands.length === 8 ? [] : ['expected 8 islands'];
}
