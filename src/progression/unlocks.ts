/** Star Tree: every star-threshold unlock in the game, derived from content. Pure. */
import type { ContentPack, ToolKind, UnlockKind, UnlockNode } from '../core/types';
import { HOME_ROOM_NODES } from './home';

export const TOOL_UNLOCK_COSTS: Record<ToolKind, number> = {
  net: 3,
  'watering-can': 6,
  rod: 15,
  shovel: 30,
  camera: 50,
  umbrella: 80
};

export const TOOL_NAMES: Record<ToolKind, string> = {
  net: 'Bug Net',
  'watering-can': 'Watering Can',
  rod: 'Fishing Rod',
  shovel: 'Shovel',
  camera: 'Camera',
  umbrella: 'Umbrella'
};

export const SHOP_TIER_COSTS = [0, 15, 40, 80, 130] as const;

const KIND_ORDER: Record<UnlockKind, number> = { island: 0, villager: 1, landmark: 2, feature: 3, shopTier: 4 };

export function nodeSort(a: UnlockNode, b: UnlockNode): number {
  return a.starCost - b.starCost || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.label.localeCompare(b.label) || a.id.localeCompare(b.id);
}

export function buildUnlockTree(pack: ContentPack, toolNames: Partial<Record<ToolKind, string>> = {}): UnlockNode[] {
  const nodes: UnlockNode[] = [];
  for (const island of pack.islands) {
    if (island.id === 'sprout-cove') continue;
    nodes.push({ id: `island:${island.id}`, kind: 'island', targetId: island.id, label: island.name, starCost: Math.max(0, island.starCost) });
  }
  for (const v of pack.villagers) {
    nodes.push({ id: `villager:${v.id}`, kind: 'villager', targetId: v.id, label: `${v.name} moves in`, starCost: Math.max(0, v.unlockStars) });
  }
  for (const l of pack.landmarks) {
    nodes.push({ id: `landmark:${l.id}`, kind: 'landmark', targetId: l.id, label: `${l.name} blueprint`, starCost: Math.max(0, l.unlockStars) });
  }
  for (const kind of Object.keys(TOOL_UNLOCK_COSTS) as ToolKind[]) {
    const name = toolNames[kind] ?? TOOL_NAMES[kind];
    nodes.push({ id: `tool:${kind}`, kind: 'feature', targetId: kind, label: `${name} at the shop`, starCost: TOOL_UNLOCK_COSTS[kind] });
  }
  for (const room of HOME_ROOM_NODES) {
    nodes.push({ id: room.id, kind: 'feature', targetId: room.targetId, label: room.label, starCost: room.starCost });
  }
  SHOP_TIER_COSTS.forEach((cost, i) => {
    nodes.push({ id: `shopTier:${i}`, kind: 'shopTier', targetId: String(i), label: 'New shop stock', starCost: cost });
  });
  return nodes.sort(nodeSort);
}

/** Nodes whose cost lies in (prevStars, nextStars] — i.e. crossed by a star gain. */
export function nodesCrossed(nodes: UnlockNode[], prevStars: number, nextStars: number, claimed: ReadonlySet<string>): UnlockNode[] {
  if (nextStars <= prevStars) return [];
  return nodes.filter((n) => n.starCost > prevStars && n.starCost <= nextStars && !claimed.has(n.id));
}
