/** Tools that unlock daily tool spots and world interactions. OWNER: content agent. */
import type { ItemDef, ModelSpec, Rarity, ToolKind } from '../../core/types';
import { bx, cn, cp, cy, model, rb, sp, tr } from '../models';

function tool(id: string, kind: ToolKind, name: string, rarity: Rarity, price: number, stars: number, desc: string, m: ModelSpec, iconColor: string): ItemDef {
  return { id, name, category: 'tool', rarity, description: desc, price, unlockStars: stars, sources: ['shop'], tool: { kind }, model: m, iconColor };
}

export const TOOLS: ItemDef[] = [
  tool('tool_net', 'net', 'Breezy Bug Net', 'common', 80, 3,
    'A light net for meeting bugs politely. Lets you collect them for the catalog.',
    model([cy(0.02, 0.02, 1.0, [0, 0.5, 0], '#c99a6b'), tr(0.18, 0.02, [0, 1.12, 0], '#9bd77a'), cn(0.17, 0.3, [0, 1.12, 0.12], '#f4fbf0', { rot: [Math.PI / 2, 0, 0], opacity: 0.6 })]),
    '#9bd77a'),
  tool('tool_watering_can', 'watering-can', 'Sprinkle Watering Can', 'common', 100, 6,
    'Gives thirsty flowers a drink so they bloom into keepsakes.',
    model([cy(0.15, 0.17, 0.28, [0, 0.14, 0], '#6cc3d5'), cy(0.02, 0.03, 0.3, [0.2, 0.22, 0], '#6cc3d5', { rot: [0, 0, -0.9] }), cy(0.05, 0.03, 0.05, [0.33, 0.32, 0], '#6cc3d5', { rot: [0, 0, -0.9] }), tr(0.1, 0.015, [-0.05, 0.32, 0], '#4fa8bb')]),
    '#6cc3d5'),
  tool('tool_rod', 'rod', 'Willow Fishing Rod', 'uncommon', 180, 15,
    'A bendy rod with a bobber. Fish say hi, pose for the catalog, and swim home.',
    model([cy(0.015, 0.025, 1.5, [0, 0.75, 0], '#b98b5e', { rot: [0, 0, 0.3] }), cy(0.04, 0.04, 0.06, [0.05, 0.25, 0], '#5c6b73', { rot: [0, 0, Math.PI / 2] }), sp(0.04, [-0.4, 1.1, 0], '#e76f6f')]),
    '#b98b5e'),
  tool('tool_shovel', 'shovel', 'Sturdy Shovel', 'uncommon', 240, 30,
    'For digging up fossils, trinkets and the occasional surprise.',
    model([cy(0.02, 0.02, 0.9, [0, 0.6, 0], '#c99a6b'), bx(0.14, 0.04, 0.04, [0, 1.06, 0], '#c99a6b'), rb(0.2, 0.26, 0.03, [0, 0.13, 0], '#9aa5ad')]),
    '#9aa5ad'),
  tool('tool_camera', 'camera', 'Pocket Snapshot Camera', 'rare', 420, 50,
    'Snap memories of your island. Villagers love striking a pose.',
    model([rb(0.3, 0.2, 0.12, [0, 0.1, 0], '#f28bb0'), cy(0.06, 0.06, 0.06, [0, 0.1, 0.08], '#3d474d', { rot: [Math.PI / 2, 0, 0] }), bx(0.06, 0.03, 0.04, [0.09, 0.215, 0], '#fdf6e9')]),
    '#f28bb0'),
  tool('tool_umbrella', 'umbrella', 'Rainbow Umbrella', 'rare', 500, 80,
    'Keeps drizzle off your head and puts a rainbow over it instead.',
    model([cy(0.015, 0.015, 0.9, [0, 0.45, 0], '#8a6247'), cn(0.45, 0.22, [0, 0.95, 0], '#f7a8c4'), cn(0.3, 0.16, [0, 0.99, 0], '#ffd166'), cp(0.015, 0.06, [0.03, 0.05, 0], '#8a6247')]),
    '#f7a8c4')
];
