/** Tools that unlock daily tool spots and world interactions. OWNER: content agent. */
import type { ItemDef, ModelSpec, Rarity, ToolKind } from '../../core/types';
import { TOOL_MODELS } from '../itemModels';

function tool(id: string, kind: ToolKind, name: string, rarity: Rarity, price: number, stars: number, desc: string, m: ModelSpec, iconColor: string): ItemDef {
  return { id, name, category: 'tool', rarity, description: desc, price, unlockStars: stars, sources: ['shop'], tool: { kind }, model: m, iconColor };
}

export const TOOLS: ItemDef[] = [
  tool('tool_net', 'net', 'Breezy Bug Net', 'common', 80, 3,
    'A light net for meeting bugs politely. Lets you collect them for the catalog.',
    TOOL_MODELS.net,
    '#9bd77a'),
  tool('tool_watering_can', 'watering-can', 'Sprinkle Watering Can', 'common', 100, 6,
    'Gives thirsty flowers a drink so they bloom into keepsakes.',
    TOOL_MODELS.can,
    '#6cc3d5'),
  tool('tool_rod', 'rod', 'Willow Fishing Rod', 'uncommon', 180, 15,
    'A bendy rod with a bobber. Fish say hi, pose for the catalog, and swim home.',
    TOOL_MODELS.rod,
    '#b98b5e'),
  tool('tool_shovel', 'shovel', 'Sturdy Shovel', 'uncommon', 240, 30,
    'For digging up fossils, trinkets and the occasional surprise.',
    TOOL_MODELS.shovel,
    '#9aa5ad'),
  tool('tool_camera', 'camera', 'Pocket Snapshot Camera', 'rare', 420, 50,
    'Snap memories of your island. Villagers love striking a pose.',
    TOOL_MODELS.camera,
    '#f28bb0'),
  tool('tool_umbrella', 'umbrella', 'Rainbow Umbrella', 'rare', 500, 80,
    'Keeps drizzle off your head and puts a rainbow over it instead.',
    TOOL_MODELS.umbrella,
    '#f7a8c4')
];
