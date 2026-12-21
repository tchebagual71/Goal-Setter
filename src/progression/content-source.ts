/**
 * Content access for progression. Everything reads content through `progressionContent()` so tests can
 * swap in a fixture pack with `setProgressionContent()`. Defaults to the real CONTENT pack (read lazily,
 * because the content module may extend its arrays after import).
 */
import { CATALOG_MILESTONES, CONTENT, STARTER_ITEM_IDS, TOOL_ITEM_IDS } from '../content';
import type { ContentPack, ItemDef, ItemId, LandmarkDef, ToolKind, VillagerDef } from '../core/types';

export interface ProgressionContent {
  pack: ContentPack;
  starterItemIds: ItemId[];
  toolItemIds: Record<ToolKind, ItemId>;
  catalogMilestones: { count: number; itemId: ItemId }[];
}

let override: ProgressionContent | null = null;

/** Test hook: replace the content used by progression (null restores the real content). */
export function setProgressionContent(c: ProgressionContent | null): void {
  override = c;
  itemMapFor = null;
  itemMap = new Map();
}

export function progressionContent(): ProgressionContent {
  return (
    override ?? {
      pack: CONTENT,
      starterItemIds: STARTER_ITEM_IDS,
      toolItemIds: TOOL_ITEM_IDS,
      catalogMilestones: CATALOG_MILESTONES
    }
  );
}

let itemMapFor: ItemDef[] | null = null;
let itemMap = new Map<ItemId, ItemDef>();

/** Fast item lookup, rebuilt whenever the items array identity changes. */
export function itemById(id: ItemId): ItemDef | undefined {
  const items = progressionContent().pack.items;
  if (items !== itemMapFor || itemMap.size !== items.length) {
    itemMap = new Map(items.map((i) => [i.id, i]));
    itemMapFor = items;
  }
  return itemMap.get(id);
}

export function allItems(): ItemDef[] {
  return progressionContent().pack.items;
}

export function villagerById(id: string): VillagerDef | undefined {
  return progressionContent().pack.villagers.find((v) => v.id === id);
}

export function landmarkById(id: string): LandmarkDef | undefined {
  return progressionContent().pack.landmarks.find((l) => l.id === id);
}

/** Which tool kind an item id represents (via the tool id table or the item's own tool def). */
export function toolKindOfItem(id: ItemId): ToolKind | null {
  const ids = progressionContent().toolItemIds;
  for (const k of Object.keys(ids) as ToolKind[]) if (ids[k] === id) return k;
  return itemById(id)?.tool?.kind ?? null;
}

export const PLACEABLE_CATEGORIES = ['furniture', 'decor', 'plant', 'lighting', 'outdoor', 'wall', 'collectible'] as const;

export function isPlaceable(item: ItemDef | undefined): item is ItemDef & { model: NonNullable<ItemDef['model']> } {
  return !!item && !!item.model && !item.outfit && !item.tool && (PLACEABLE_CATEGORIES as readonly string[]).includes(item.category);
}

export function isTool(item: ItemDef | undefined): boolean {
  return !!item && (item.category === 'tool' || !!item.tool);
}
