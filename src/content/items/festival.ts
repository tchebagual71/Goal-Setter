/**
 * Festival and traveler items. Never sold in the shop, dropped or sent as a surprise gift: festival items are
 * exchanged for festival tokens at the festival stall (every year again), traveler items come from the
 * traveling visitors. OWNER: seasons (content entries).
 */
import type { ItemCategory, ItemDef, OutfitPattern, OutfitSlot, Rarity } from '../../core/types';
import { bench, paperLantern, pottedPlant, rug, sofa, wallPanel } from '../builders';
import { bx, cn, cp, cy, dd, ic, model, rb, sp, tr } from '../models';
import { placeable, type PlaceableArgs } from './make';

type Args = Omit<PlaceableArgs, 'price' | 'stars' | 'sources'>;
const e = (category: ItemCategory, a: Args): ItemDef => placeable(category, { ...a, price: 0, stars: 0, sources: ['quest'] });

const wear = (
  slot: OutfitSlot, style: string, key: string, name: string, color: string, accent: string, pattern: OutfitPattern, rarity: Rarity, desc: string
): ItemDef => ({
  id: `outfit_festival_${key}`,
  name,
  category: 'outfit',
  rarity,
  description: desc,
  price: 0,
  unlockStars: 0,
  sources: ['quest'],
  outfit: { slot, style, color, accent, pattern },
  iconColor: color
});

const CREAM = '#fdf6e9';
const WHITE = '#ffffff';
const GOLD = '#ffcf3f';
const WOOD = '#c99a6b';
const DARK_WOOD = '#8a6247';
const INK = '#3d2f2a';
const FLAT: [number, number, number] = [Math.PI / 2, 0, 0];

/* ------------------------------------------------------------------ */
/* Festivals                                                           */
/* ------------------------------------------------------------------ */

const PETAL: ItemDef[] = [
  e('decor', {
    id: 'decor_festival_petal_basket', name: 'Basket of Parade Petals', rarity: 'common', icon: '#f7a8c4',
    desc: 'Petals gathered for tossing. There is always one more handful.',
    model: model([
      cy(0.24, 0.18, 0.24, [0, 0.12, 0], WOOD),
      tr(0.235, 0.025, [0, 0.24, 0], DARK_WOOD, { rot: FLAT }),
      sp(0.21, [0, 0.24, 0], '#f7a8c4', { scale: [1, 0.55, 1] }),
      sp(0.07, [0.1, 0.35, 0.05], '#fbd3e0'),
      sp(0.07, [-0.09, 0.34, -0.04], WHITE),
      sp(0.06, [0.01, 0.36, 0.11], '#f28bb0'),
      tr(0.2, 0.018, [0, 0.27, 0], DARK_WOOD)
    ])
  }),
  e('lighting', {
    id: 'lighting_festival_petal_lantern', name: 'Petal Paper Lantern', rarity: 'uncommon', icon: '#f9c6d8',
    desc: 'Pressed petals in pink paper. By evening it glows like a sunset.',
    model: paperLantern({ paper: '#f9c6d8', trim: '#f28bb0', glow: '#f7a8c4', stand: DARK_WOOD })
  }),
  e('furniture', {
    id: 'furniture_festival_orchard_bench', name: 'Orchard Parade Bench', rarity: 'uncommon',
    desc: 'The best seat for watching petals go by. Room for one friend and one pie.',
    model: bench({ wood: '#f7a8c4', frame: CREAM })
  }),
  e('outdoor', {
    id: 'outdoor_festival_petal_arch', name: 'Petal Arch', rarity: 'rare', icon: '#f28bb0',
    desc: 'Walk under it and the parade has officially begun.',
    model: model([
      cy(0.06, 0.07, 1.7, [-0.8, 0.85, 0], CREAM),
      cy(0.06, 0.07, 1.7, [0.8, 0.85, 0], CREAM),
      cy(0.05, 0.05, 1.7, [0, 1.72, 0], CREAM, { rot: [0, 0, Math.PI / 2] }),
      ic(0.24, [-0.82, 1.7, 0], '#f7a8c4'),
      ic(0.24, [0.82, 1.7, 0], '#f7a8c4'),
      ic(0.22, [-0.42, 1.88, 0], '#fbd3e0'),
      ic(0.22, [0.42, 1.88, 0], '#fbd3e0'),
      ic(0.25, [0, 1.96, 0], '#f28bb0'),
      ic(0.17, [-0.84, 1.25, 0.04], '#8cc97a'),
      ic(0.17, [0.84, 1.25, 0.04], '#8cc97a'),
      dd(0.13, [-0.8, 0.12, 0.08], '#fbd3e0'),
      dd(0.13, [0.8, 0.12, 0.08], '#fbd3e0')
    ], [2, 1])
  }),
  wear('hat', 'flowerCrown', 'parade_crown', 'Parade Flower Crown', '#f28bb0', '#fff2b8', 'plain', 'uncommon', 'Woven while walking, so it is a little lopsided and entirely perfect.'),
  wear('top', 'kimono', 'petal_kimono', 'Petal Parade Robe', '#fbd3e0', '#f28bb0', 'flowers', 'rare', 'Soft as an orchard morning, with wide sleeves for tossing petals.')
];

const SEEDLING: ItemDef[] = [
  e('decor', {
    id: 'decor_festival_ribbon_radish', name: 'Blue-Ribbon Radish', rarity: 'common', icon: '#e8638a',
    desc: 'Judged "very round" by a very serious panel of ducks.',
    model: model([
      rb(0.4, 0.08, 0.4, [0, 0.04, 0], WOOD),
      sp(0.17, [0, 0.24, 0], '#e8638a'),
      cn(0.05, 0.12, [0, 0.09, 0], WHITE, { rot: [Math.PI, 0, 0] }),
      cn(0.05, 0.26, [0, 0.5, 0], '#6fbf73'),
      cn(0.05, 0.24, [0.07, 0.47, 0], '#8fd17e', { rot: [0, 0, -0.5] }),
      cn(0.05, 0.24, [-0.07, 0.47, 0], '#8fd17e', { rot: [0, 0, 0.5] }),
      cy(0.07, 0.07, 0.03, [0.08, 0.22, 0.17], '#6c9bd2', { rot: FLAT }),
      bx(0.05, 0.12, 0.012, [0.08, 0.12, 0.18], '#6c9bd2')
    ])
  }),
  e('plant', {
    id: 'plant_festival_giant_sprout', name: 'Prize Giant Sprout', rarity: 'uncommon', icon: '#8fd17e',
    desc: 'Nobody knows what it is going to be. Everybody is very proud of it.',
    model: model([
      cy(0.26, 0.2, 0.36, [0, 0.18, 0], '#d9825b'),
      tr(0.25, 0.035, [0, 0.36, 0], '#c26d48', { rot: FLAT }),
      cy(0.23, 0.23, 0.03, [0, 0.35, 0], '#6b4a3a'),
      cy(0.045, 0.06, 0.75, [0, 0.72, 0], '#8fd17e'),
      sp(0.24, [0.25, 1.15, 0], '#6fbf73', { scale: [1.25, 0.35, 0.75], rot: [0, 0, 0.45] }),
      sp(0.24, [-0.25, 1.15, 0], '#8fd17e', { scale: [1.25, 0.35, 0.75], rot: [0, 0, -0.45] }),
      sp(0.06, [0, 1.12, 0], '#c9ec9c')
    ])
  }),
  e('outdoor', {
    id: 'outdoor_festival_seed_cart', name: 'Seed Swap Cart', rarity: 'rare', icon: '#9bd77a',
    desc: 'Take a packet, leave a packet. The cart keeps no count.',
    model: model([
      rb(1.3, 0.42, 0.68, [0, 0.55, 0], '#9bd77a'),
      rb(1.4, 0.06, 0.76, [0, 0.79, 0], CREAM),
      cy(0.25, 0.25, 0.08, [-0.45, 0.25, 0.38], DARK_WOOD, { rot: FLAT }),
      cy(0.25, 0.25, 0.08, [0.45, 0.25, 0.38], DARK_WOOD, { rot: FLAT }),
      cy(0.035, 0.035, 0.95, [-0.6, 1.25, -0.28], WOOD),
      cy(0.035, 0.035, 0.95, [0.6, 1.25, -0.28], WOOD),
      rb(1.5, 0.07, 0.75, [0, 1.74, -0.1], '#ffd166', { rot: [0.22, 0, 0] }),
      rb(0.2, 0.24, 0.05, [-0.42, 0.94, 0.05], '#f28bb0', { rot: [-0.2, 0, 0] }),
      rb(0.2, 0.24, 0.05, [-0.14, 0.94, 0.05], '#6c9bd2', { rot: [-0.2, 0, 0] }),
      rb(0.2, 0.24, 0.05, [0.14, 0.94, 0.05], '#f4a259', { rot: [-0.2, 0, 0] }),
      rb(0.2, 0.24, 0.05, [0.42, 0.94, 0.05], '#c3b1e1', { rot: [-0.2, 0, 0] })
    ], [2, 1])
  }),
  e('outdoor', {
    id: 'outdoor_festival_friendly_scarecrow', name: 'Friendly Scarecrow', rarity: 'uncommon', icon: '#f2d38a',
    desc: 'It has never scared a single crow. The crows bring it snacks.',
    model: model([
      cy(0.04, 0.04, 1.2, [0, 0.6, 0], DARK_WOOD),
      cy(0.035, 0.035, 1.0, [0, 0.95, 0], DARK_WOOD, { rot: [0, 0, Math.PI / 2] }),
      rb(0.44, 0.5, 0.24, [0, 0.86, 0], '#6c9bd2'),
      cp(0.07, 0.2, [-0.33, 0.96, 0], '#6c9bd2', { rot: [0, 0, Math.PI / 2] }),
      cp(0.07, 0.2, [0.33, 0.96, 0], '#6c9bd2', { rot: [0, 0, Math.PI / 2] }),
      sp(0.2, [0, 1.3, 0], '#f2d38a'),
      cy(0.33, 0.33, 0.03, [0, 1.42, 0], '#d9a24f'),
      cy(0.14, 0.18, 0.16, [0, 1.5, 0], '#d9a24f'),
      sp(0.025, [-0.07, 1.32, 0.18], INK),
      sp(0.025, [0.07, 1.32, 0.18], INK),
      sp(0.06, [0.42, 1.09, 0], '#4a5a72')
    ])
  }),
  wear('hat', 'strawHat', 'fair_hat', 'Fair Day Straw Hat', '#f2d38a', '#9bd77a', 'plain', 'common', 'Wide enough to shade you and one small duck.'),
  wear('bottom', 'cargo', 'seed_keeper_pants', 'Seed Keeper Pants', '#8a9a5b', '#ffd166', 'plain', 'uncommon', 'Eleven pockets. Nine of them have seeds in. Good luck.')
];

const REGATTA: ItemDef[] = [
  e('decor', {
    id: 'decor_festival_shell_trophy', name: 'Everyone-Wins Shell', rarity: 'common', icon: '#ffc2a8',
    desc: 'Awarded to first place, last place and the boat that went in circles.',
    model: model([
      rb(0.26, 0.08, 0.22, [0, 0.04, 0], '#4f8fb0'),
      cy(0.03, 0.05, 0.12, [0, 0.14, 0], GOLD),
      sp(0.17, [0, 0.33, 0], '#ffc2a8', { scale: [1, 0.95, 0.35] }),
      cp(0.018, 0.2, [0, 0.35, 0.055], '#fff1e6'),
      cp(0.018, 0.18, [-0.07, 0.34, 0.05], '#fff1e6', { rot: [0, 0, 0.35] }),
      cp(0.018, 0.18, [0.07, 0.34, 0.05], '#fff1e6', { rot: [0, 0, -0.35] }),
      sp(0.035, [0, 0.21, 0.06], WHITE)
    ])
  }),
  e('decor', {
    id: 'decor_festival_toy_sailboat', name: 'Regatta Toy Sailboat', rarity: 'uncommon', icon: '#5cc6c6',
    desc: 'Built from a crate and a pillowcase. Holds a course, more or less.',
    model: model([
      cp(0.16, 0.42, [0, 0.2, 0], '#e76f6f', { rot: [0, 0, Math.PI / 2], scale: [0.75, 1, 1] }),
      rb(0.66, 0.05, 0.3, [0, 0.3, 0], CREAM),
      cy(0.022, 0.022, 0.8, [0, 0.72, 0], DARK_WOOD),
      cn(0.3, 0.64, [0.13, 0.72, 0], WHITE, { scale: [0.75, 1, 0.08] }),
      cn(0.2, 0.46, [-0.13, 0.62, 0], '#5cc6c6', { scale: [0.7, 1, 0.08] }),
      bx(0.16, 0.08, 0.012, [0.08, 1.1, 0], '#ffd166'),
      rb(0.5, 0.05, 0.12, [0, 0.03, 0], WOOD)
    ])
  }),
  e('lighting', {
    id: 'lighting_festival_buoy_lamp', name: 'Bobbing Buoy Lamp', rarity: 'uncommon', icon: '#e76f6f',
    desc: 'Marks the finish line. Also the snack line.',
    model: model([
      cy(0.3, 0.34, 0.24, [0, 0.12, 0], '#e76f6f'),
      cy(0.2, 0.29, 0.34, [0, 0.41, 0], WHITE),
      cy(0.12, 0.19, 0.3, [0, 0.73, 0], '#e76f6f'),
      cy(0.14, 0.14, 0.04, [0, 0.9, 0], '#4a5a72'),
      sp(0.11, [0, 1.02, 0], '#fff2b8', { emissive: '#ffd166' }),
      cn(0.13, 0.1, [0, 1.17, 0], '#4a5a72'),
      tr(0.32, 0.03, [0, 0.24, 0], '#4a5a72', { rot: FLAT })
    ])
  }),
  e('furniture', {
    id: 'furniture_festival_deck_chair', name: 'Judge\'s Deck Chair', rarity: 'rare', icon: '#5cc6c6',
    desc: 'For watching races closely, or with your eyes shut.',
    model: model([
      bx(0.6, 0.05, 0.62, [0, 0.36, 0.1], '#5cc6c6', { rot: [-0.12, 0, 0] }),
      bx(0.6, 0.78, 0.05, [0, 0.72, -0.34], '#5cc6c6', { rot: [-0.45, 0, 0] }),
      bx(0.14, 0.06, 0.63, [0, 0.365, 0.1], WHITE, { rot: [-0.12, 0, 0] }),
      bx(0.14, 0.785, 0.06, [0, 0.72, -0.335], WHITE, { rot: [-0.45, 0, 0] }),
      cy(0.028, 0.028, 0.5, [0.3, 0.2, 0.3], WOOD, { rot: [0.3, 0, 0] }),
      cy(0.028, 0.028, 0.5, [-0.3, 0.2, 0.3], WOOD, { rot: [0.3, 0, 0] }),
      cy(0.028, 0.028, 0.52, [0.3, 0.2, -0.22], WOOD, { rot: [-0.3, 0, 0] }),
      cy(0.028, 0.028, 0.52, [-0.3, 0.2, -0.22], WOOD, { rot: [-0.3, 0, 0] }),
      rb(0.06, 0.04, 0.6, [0.33, 0.6, 0.02], WOOD),
      rb(0.06, 0.04, 0.6, [-0.33, 0.6, 0.02], WOOD),
      rb(0.36, 0.14, 0.08, [0, 1.0, -0.42], '#ffd166', { rot: [-0.45, 0, 0] })
    ])
  }),
  wear('hat', 'cap', 'regatta_cap', 'Regatta Captain Cap', '#ffffff', '#4f8fb0', 'plain', 'uncommon', 'Captain of a very small boat is still captain.'),
  wear('top', 'tank', 'deckhand_tank', 'Deckhand Tank', '#5cc6c6', '#ffffff', 'stripes', 'common', 'Dries fast. You will find out why that matters.')
];

const EMBER: ItemDef[] = [
  e('decor', {
    id: 'decor_festival_painted_pot', name: 'Many-Hands Painted Pot', rarity: 'common', icon: '#c97b5a',
    desc: 'Every neighbor painted one stripe. You can tell which is Ruddle\'s.',
    model: model([
      cy(0.12, 0.09, 0.06, [0, 0.03, 0], '#a65f42'),
      sp(0.21, [0, 0.23, 0], '#c97b5a', { scale: [1, 0.95, 1] }),
      cy(0.12, 0.13, 0.12, [0, 0.45, 0], '#c97b5a'),
      tr(0.125, 0.025, [0, 0.51, 0], '#a65f42', { rot: FLAT }),
      tr(0.2, 0.018, [0, 0.27, 0], '#ffd166', { rot: FLAT }),
      tr(0.2, 0.018, [0, 0.2, 0], '#58b9c9', { rot: FLAT }),
      tr(0.175, 0.016, [0, 0.35, 0], CREAM, { rot: FLAT })
    ])
  }),
  e('lighting', {
    id: 'lighting_festival_fire_bowl', name: 'Ember Bowl', rarity: 'uncommon', icon: '#f28b4a',
    desc: 'A bowl of friendly coals. Bring a story, take some warmth.',
    model: model([
      cy(0.13, 0.2, 0.16, [0, 0.08, 0], '#8f5a45'),
      cy(0.4, 0.2, 0.22, [0, 0.27, 0], '#c97b5a'),
      tr(0.39, 0.035, [0, 0.38, 0], '#a65f42', { rot: FLAT }),
      dd(0.14, [0.12, 0.4, 0.06], '#5a4038'),
      dd(0.13, [-0.13, 0.4, -0.02], '#5a4038'),
      cn(0.13, 0.4, [0, 0.58, 0], '#ff9a4a', { emissive: '#ff8a3a' }),
      cn(0.08, 0.26, [0.13, 0.5, 0.03], '#ffcf5a', { emissive: '#ff8a3a' }),
      cn(0.08, 0.24, [-0.12, 0.5, 0.05], '#ffcf5a', { emissive: '#ff8a3a' })
    ])
  }),
  e('furniture', {
    id: 'furniture_festival_woven_sofa', name: 'Sunset Woven Sofa', rarity: 'rare',
    desc: 'Woven in every color the mesa turns between supper and stars.',
    model: sofa({ frame: '#e9965b', cushion: '#f3d3a1', pillow: '#58b9c9' })
  }),
  e('outdoor', {
    id: 'outdoor_festival_clay_kiln', name: 'Little Clay Kiln', rarity: 'rare', icon: '#d98a5a',
    desc: 'Wobbly pots go in. Wobbly pots come out, but shiny.',
    model: model([
      cy(0.44, 0.5, 0.2, [0, 0.1, 0], '#a65f42'),
      sp(0.45, [0, 0.46, 0], '#d98a5a', { scale: [1, 1.05, 1] }),
      cy(0.1, 0.13, 0.4, [0, 1.05, -0.05], '#a65f42'),
      sp(0.18, [0, 0.38, 0.32], '#5a332a', { scale: [1, 1, 0.55] }),
      sp(0.12, [0, 0.33, 0.37], '#ffb05a', { scale: [1, 0.7, 0.4], emissive: '#ff8a3a' }),
      tr(0.19, 0.035, [0, 0.38, 0.38], '#f3d3a1'),
      cy(0.07, 0.05, 0.14, [0.42, 0.27, 0.22], '#58b9c9')
    ])
  }),
  wear('accessory', 'cape', 'sunset_cape', 'Sunset Cape', '#e9965b', '#ffd166', 'stripes', 'rare', 'Catches the evening light on purpose.'),
  wear('shoes', 'sandals', 'warmstone_sandals', 'Warmstone Sandals', '#c97b5a', '#58b9c9', 'plain', 'common', 'For hot sand, warm rocks and slow walks.')
];

const MOON: ItemDef[] = [
  e('decor', {
    id: 'decor_festival_acorn_drum', name: 'Acorn Drum', rarity: 'common', icon: '#b07a4a',
    desc: 'Goes "tok". Under a mushroom moon, that is plenty.',
    model: model([
      cy(0.22, 0.15, 0.34, [0, 0.17, 0], '#b07a4a'),
      cy(0.225, 0.225, 0.03, [0, 0.35, 0], CREAM),
      tr(0.225, 0.022, [0, 0.33, 0], '#6daf5c', { rot: FLAT }),
      tr(0.165, 0.018, [0, 0.06, 0], '#6daf5c', { rot: FLAT }),
      cp(0.02, 0.24, [0.08, 0.4, 0.03], DARK_WOOD, { rot: [0, 0.4, 1.35] }),
      sp(0.045, [-0.04, 0.42, 0.0], '#e76f6f')
    ])
  }),
  e('furniture', {
    id: 'furniture_festival_toadstool', name: 'Moonlit Toadstool', rarity: 'uncommon', icon: '#e76f6f',
    desc: 'A stool, technically. Toads agree it counts.',
    model: model([
      cy(0.13, 0.18, 0.36, [0, 0.18, 0], CREAM),
      sp(0.34, [0, 0.38, 0], '#e76f6f', { scale: [1, 0.5, 1] }),
      sp(0.07, [0.1, 0.53, 0.08], WHITE, { scale: [1, 0.35, 1] }),
      sp(0.06, [-0.12, 0.52, 0.06], WHITE, { scale: [1, 0.35, 1] }),
      sp(0.05, [0.0, 0.53, -0.14], WHITE, { scale: [1, 0.35, 1] }),
      sp(0.05, [0.05, 0.45, 0.27], WHITE, { scale: [1, 0.6, 0.6] }),
      cy(0.24, 0.27, 0.03, [0, 0.015, 0], '#6daf5c')
    ])
  }),
  e('lighting', {
    id: 'lighting_festival_glowcaps', name: 'Glowcap Cluster', rarity: 'uncommon', icon: '#9fe0c8',
    desc: 'They light up when somebody hums. Try it.',
    model: model([
      dd(0.26, [0, 0.08, 0], '#6daf5c', { scale: [1.2, 0.45, 1] }),
      cy(0.035, 0.045, 0.5, [0, 0.36, 0], CREAM),
      cy(0.03, 0.035, 0.32, [0.17, 0.27, 0.06], CREAM),
      cy(0.028, 0.032, 0.24, [-0.16, 0.23, 0.08], CREAM),
      sp(0.17, [0, 0.62, 0], '#9fe0c8', { scale: [1, 0.65, 1], emissive: '#6fd0b0' }),
      sp(0.12, [0.17, 0.44, 0.06], '#bfeedd', { scale: [1, 0.65, 1], emissive: '#6fd0b0' }),
      sp(0.1, [-0.16, 0.36, 0.08], '#bfeedd', { scale: [1, 0.65, 1], emissive: '#6fd0b0' })
    ])
  }),
  e('wall', {
    id: 'wall_festival_moon_tapestry', name: 'Mushroom Moon Tapestry', rarity: 'rare', icon: '#4f6d5a',
    desc: 'The whole forest, stitched in one night by many small paws.',
    model: wallPanel({ frame: '#7a5a40', face: '#3f5f55', accent: '#fff2b8', h: 1.4 })
  }),
  wear('hat', 'bucketHat', 'toadstool_hat', 'Toadstool Bucket Hat', '#e76f6f', '#ffffff', 'dots', 'uncommon', 'Keeps off the drizzle. Attracts compliments and one snail.'),
  wear('top', 'cardigan', 'mossy_cardigan', 'Mossy Moon Cardigan', '#6b8f5a', '#fff2b8', 'plain', 'rare', 'Smells faintly of rain and good library books.')
];

const LANTERN: ItemDef[] = [
  e('decor', {
    id: 'decor_festival_harbor_drum', name: 'Harbor Drum', rarity: 'common', icon: '#e35d4f',
    desc: 'One beat for each boat that made it home. The bay knows them all.',
    model: model([
      cy(0.24, 0.24, 0.34, [0, 0.42, 0], '#e35d4f', { rot: FLAT }),
      cy(0.2, 0.2, 0.36, [0, 0.42, 0], CREAM, { rot: FLAT }),
      tr(0.23, 0.025, [0, 0.42, 0.16], GOLD),
      tr(0.23, 0.025, [0, 0.42, -0.16], GOLD),
      rb(0.07, 0.34, 0.3, [-0.2, 0.17, 0], DARK_WOOD, { rot: [0, 0, 0.35] }),
      rb(0.07, 0.34, 0.3, [0.2, 0.17, 0], DARK_WOOD, { rot: [0, 0, -0.35] })
    ])
  }),
  e('lighting', {
    id: 'lighting_festival_lantern_boat', name: 'Drifting Lantern Boat', rarity: 'uncommon', icon: '#ffb43b',
    desc: 'Set one on the water for something you finished, or just for the glow.',
    model: model([
      cp(0.14, 0.34, [0, 0.12, 0], WOOD, { rot: [0, 0, Math.PI / 2], scale: [0.7, 1, 1.1] }),
      rb(0.5, 0.04, 0.26, [0, 0.21, 0], CREAM),
      cy(0.12, 0.12, 0.26, [0, 0.36, 0], '#ffd58a', { emissive: '#ffb43b' }),
      cy(0.135, 0.135, 0.025, [0, 0.24, 0], '#e35d4f'),
      cy(0.135, 0.135, 0.025, [0, 0.5, 0], '#e35d4f'),
      tr(0.045, 0.01, [0, 0.55, 0], DARK_WOOD)
    ])
  }),
  e('furniture', {
    id: 'furniture_festival_dumpling_table', name: 'Dumpling Night Table', rarity: 'uncommon', icon: '#d98a5a',
    desc: 'Seats four, or two very hungry harbor folk.',
    model: model([
      cy(0.48, 0.48, 0.07, [0, 0.56, 0], '#d98a5a'),
      cy(0.07, 0.1, 0.52, [0, 0.28, 0], DARK_WOOD),
      cy(0.26, 0.3, 0.05, [0, 0.025, 0], DARK_WOOD),
      cy(0.2, 0.2, 0.09, [-0.08, 0.64, 0], '#f2d9a6'),
      sp(0.06, [-0.14, 0.7, 0.04], WHITE, { scale: [1, 0.8, 1] }),
      sp(0.06, [-0.02, 0.7, 0.06], WHITE, { scale: [1, 0.8, 1] }),
      sp(0.06, [-0.08, 0.7, -0.07], WHITE, { scale: [1, 0.8, 1] }),
      cy(0.05, 0.04, 0.09, [0.26, 0.64, 0.12], '#6fb0a0'),
      cy(0.05, 0.04, 0.09, [0.24, 0.64, -0.14], '#6fb0a0')
    ])
  }),
  e('outdoor', {
    id: 'outdoor_festival_wish_tree', name: 'Lantern Wish Tree', rarity: 'rare', icon: '#ff9f5a',
    desc: 'Every lantern on it is a "thank you" somebody meant to say.',
    model: model([
      cy(0.09, 0.15, 1.1, [0, 0.55, 0], DARK_WOOD),
      cy(0.05, 0.07, 0.6, [0.2, 1.15, 0], DARK_WOOD, { rot: [0, 0, -0.75] }),
      cy(0.05, 0.07, 0.6, [-0.2, 1.15, 0], DARK_WOOD, { rot: [0, 0, 0.75] }),
      ic(0.38, [0, 1.62, 0], '#f4a259'),
      ic(0.28, [0.4, 1.42, 0.02], '#f7b96a'),
      ic(0.28, [-0.4, 1.42, 0.02], '#e98a4a'),
      sp(0.09, [0.42, 1.05, 0.12], '#ffe0a0', { scale: [1, 1.25, 1], emissive: '#ffb43b' }),
      sp(0.09, [-0.4, 1.02, 0.12], '#ffd0c0', { scale: [1, 1.25, 1], emissive: '#ffb43b' }),
      sp(0.08, [0.1, 1.2, 0.34], '#ffe0a0', { scale: [1, 1.25, 1], emissive: '#ffb43b' }),
      sp(0.08, [-0.14, 1.28, -0.3], '#ffd0c0', { scale: [1, 1.25, 1], emissive: '#ffb43b' })
    ])
  }),
  wear('accessory', 'necklace', 'lantern_charm', 'Lantern Charm', '#ffb43b', '#e35d4f', 'plain', 'common', 'A lantern the size of a thumbnail. It means "see you soon".'),
  wear('top', 'vest', 'harbor_vest', 'Harbor Night Vest', '#4f6d8f', '#ffb43b', 'stars', 'rare', 'Dark as the bay at ten, with every lantern stitched in.')
];

const SNOWGLOW: ItemDef[] = [
  e('decor', {
    id: 'decor_festival_snow_friend', name: 'Snow Friend', rarity: 'common', icon: '#f4f9fb',
    desc: 'Does not melt. Nobody has asked how, out of politeness.',
    model: model([
      sp(0.28, [0, 0.24, 0], '#f4f9fb'),
      sp(0.2, [0, 0.62, 0], '#f4f9fb'),
      cn(0.03, 0.14, [0, 0.62, 0.24], '#f28b4a', { rot: FLAT }),
      sp(0.024, [-0.07, 0.68, 0.18], INK),
      sp(0.024, [0.07, 0.68, 0.18], INK),
      tr(0.17, 0.04, [0, 0.46, 0], '#b48ae6', { rot: FLAT }),
      bx(0.08, 0.2, 0.03, [0.1, 0.36, 0.23], '#b48ae6', { rot: [-0.2, 0, -0.1] }),
      cn(0.13, 0.22, [0, 0.89, 0], '#7f9fd0'),
      sp(0.04, [0, 1.0, 0], WHITE)
    ])
  }),
  e('lighting', {
    id: 'lighting_festival_ice_lantern', name: 'Ice Lantern', rarity: 'uncommon', icon: '#bfe3f5',
    desc: 'A candle in a ring of ice. The cold keeps the light, somehow.',
    model: model([
      cy(0.24, 0.28, 0.1, [0, 0.05, 0], '#dcecef'),
      cy(0.2, 0.23, 0.36, [0, 0.28, 0], '#bfe3f5', { opacity: 0.6 }),
      sp(0.09, [0, 0.24, 0], '#fff2c8', { emissive: '#ffcf7a' }),
      dd(0.09, [0.2, 0.12, 0.12], '#e6f4fa'),
      dd(0.08, [-0.2, 0.11, 0.1], '#e6f4fa'),
      sp(0.035, [0.1, 0.49, 0.1], '#d24a6a'),
      sp(0.035, [0.15, 0.48, 0.04], '#d24a6a')
    ])
  }),
  e('furniture', {
    id: 'furniture_festival_cocoa_cart', name: 'Midnight Cocoa Cart', rarity: 'rare', icon: '#8a5a4a',
    desc: 'Two pots, six mugs and an unreasonable number of marshmallows.',
    model: model([
      rb(1.2, 0.5, 0.6, [0, 0.5, 0], '#8a5a4a'),
      rb(1.32, 0.06, 0.7, [0, 0.78, 0], CREAM),
      cy(0.17, 0.17, 0.06, [-0.42, 0.17, 0.3], INK, { rot: FLAT }),
      cy(0.17, 0.17, 0.06, [0.42, 0.17, 0.3], INK, { rot: FLAT }),
      cy(0.15, 0.17, 0.26, [-0.34, 0.94, 0], '#c3b1e1'),
      sp(0.04, [-0.34, 1.09, 0], GOLD),
      cy(0.06, 0.05, 0.11, [0.05, 0.865, 0.12], '#d24a6a'),
      cy(0.06, 0.05, 0.11, [0.25, 0.865, 0.05], '#7f9fd0'),
      cy(0.06, 0.05, 0.11, [0.45, 0.865, 0.14], '#6fb0a0'),
      sp(0.035, [0.05, 0.93, 0.12], WHITE),
      sp(0.035, [0.25, 0.93, 0.05], WHITE),
      sp(0.035, [0.45, 0.93, 0.14], WHITE),
      bx(0.5, 0.2, 0.02, [0, 0.52, 0.31], '#fff2b8')
    ], [2, 1])
  }),
  e('outdoor', {
    id: 'outdoor_festival_ribbon_sled', name: 'Ribbon Sled', rarity: 'uncommon', icon: '#d24a6a',
    desc: 'Goes down fast and up slowly. The uphill is where the talking happens.',
    model: model([
      rb(0.52, 0.06, 0.95, [0, 0.26, 0], '#d24a6a'),
      bx(0.05, 0.05, 1.0, [-0.2, 0.05, 0], WOOD),
      bx(0.05, 0.05, 1.0, [0.2, 0.05, 0], WOOD),
      bx(0.05, 0.2, 0.05, [-0.2, 0.15, 0.3], WOOD),
      bx(0.05, 0.2, 0.05, [0.2, 0.15, 0.3], WOOD),
      bx(0.05, 0.2, 0.05, [-0.2, 0.15, -0.3], WOOD),
      bx(0.05, 0.2, 0.05, [0.2, 0.15, -0.3], WOOD),
      tr(0.13, 0.025, [-0.2, 0.17, 0.5], WOOD, { rot: [0, Math.PI / 2, 0] }),
      tr(0.13, 0.025, [0.2, 0.17, 0.5], WOOD, { rot: [0, Math.PI / 2, 0] }),
      rb(0.34, 0.12, 0.4, [0, 0.35, -0.2], '#c3b1e1')
    ])
  }),
  wear('hat', 'beanie', 'snowglow_beanie', 'Snowglow Beanie', '#7f9fd0', '#ffffff', 'stars', 'uncommon', 'The pompom is doing most of the work.'),
  wear('top', 'puffer', 'snowglow_puffer', 'Snowglow Puffer', '#c3b1e1', '#fff2b8', 'plain', 'rare', 'Like wearing a warm cloud that believes in you.')
];

const STARWISH: ItemDef[] = [
  e('decor', {
    id: 'decor_festival_wish_jar', name: 'Jar of Small Wishes', rarity: 'common', icon: '#c9c2f2',
    desc: 'Folded paper stars. Each one is a wish that already came true.',
    model: model([
      cy(0.15, 0.15, 0.28, [0, 0.14, 0], '#d8d2fa', { opacity: 0.55 }),
      cy(0.12, 0.13, 0.05, [0, 0.3, 0], WOOD),
      ic(0.045, [0.04, 0.06, 0.03], '#ffcf3f'),
      ic(0.045, [-0.05, 0.09, -0.02], '#f7c6e8'),
      ic(0.045, [0.02, 0.14, -0.05], '#9fd8f0'),
      ic(0.045, [-0.03, 0.18, 0.05], WHITE),
      ic(0.04, [0.05, 0.21, 0.02], '#c3b1e1')
    ])
  }),
  e('lighting', {
    id: 'lighting_festival_star_mobile', name: 'Falling Star Mobile', rarity: 'uncommon', icon: '#ffcf3f',
    desc: 'Five stars on strings, forever halfway down.',
    model: model([
      cy(0.18, 0.2, 0.05, [0, 0.025, 0], '#5a4fb0'),
      cy(0.022, 0.022, 1.4, [0, 0.72, 0], '#5a4fb0'),
      tr(0.3, 0.018, [0, 1.42, 0], '#c3b1e1', { rot: FLAT }),
      cy(0.006, 0.006, 0.3, [0.3, 1.27, 0], CREAM),
      cy(0.006, 0.006, 0.5, [-0.3, 1.17, 0], CREAM),
      cy(0.006, 0.006, 0.4, [0, 1.22, 0.3], CREAM),
      ic(0.085, [0.3, 1.08, 0], '#fff2b8', { emissive: GOLD }),
      ic(0.085, [-0.3, 0.88, 0], '#fff2b8', { emissive: GOLD }),
      ic(0.085, [0, 0.98, 0.3], '#fff2b8', { emissive: GOLD }),
      ic(0.1, [0, 1.52, 0], '#fff2b8', { emissive: GOLD })
    ])
  }),
  e('furniture', {
    id: 'furniture_festival_wish_telescope', name: 'Wishing Telescope', rarity: 'rare', icon: '#5a4fb0',
    desc: 'Point it at tonight. Tomorrow is usually visible just past the edge.',
    model: model([
      cy(0.03, 0.035, 0.95, [0.18, 0.44, 0.1], WOOD, { rot: [-0.12, 0, 0.32] }),
      cy(0.03, 0.035, 0.95, [-0.18, 0.44, 0.1], WOOD, { rot: [-0.12, 0, -0.32] }),
      cy(0.03, 0.035, 0.95, [0, 0.44, -0.2], WOOD, { rot: [0.35, 0, 0] }),
      sp(0.09, [0, 0.9, 0], GOLD),
      cy(0.13, 0.1, 0.75, [0, 1.08, 0.12], '#5a4fb0', { rot: [0.85, 0, 0] }),
      cy(0.15, 0.15, 0.08, [0, 1.33, 0.4], GOLD, { rot: [0.85, 0, 0] }),
      cy(0.06, 0.06, 0.16, [0, 0.8, -0.2], GOLD, { rot: [0.85, 0, 0] })
    ])
  }),
  e('decor', {
    id: 'decor_festival_comet_rug', name: 'Comet Tail Rug', rarity: 'uncommon', icon: '#7a6fd0',
    desc: 'Lie down in the middle and the ceiling turns into sky.',
    model: rug({ color: '#7a6fd0', accent: '#ffe9a8', round: true, large: true })
  }),
  wear('hat', 'wizard', 'stargazer_hat', 'Stargazer Hat', '#5a4fb0', '#ffcf3f', 'stars', 'uncommon', 'Tall enough to catch a falling star, or at least a moth.'),
  wear('accessory', 'wings', 'comet_wings', 'Comet Wings', '#9fd8f0', '#f7c6e8', 'plain', 'rare', 'They do not fly. They do make you walk as if you could.')
];

/* ------------------------------------------------------------------ */
/* Travelers                                                           */
/* ------------------------------------------------------------------ */

/** Two pieces per traveler: a rare ware and a small souvenir. */
const TRAVELER: ItemDef[] = [
  e('wall', {
    id: 'wall_traveler_star_map', name: 'Unfinished Star Map', rarity: 'epic', icon: '#33406b',
    desc: 'Odalie leaves the corners blank so there is somewhere left to go.',
    model: model([
      bx(1.1, 0.8, 0.05, [0, 1.0, 0], WOOD),
      bx(1.0, 0.7, 0.06, [0, 1.0, 0], '#33406b'),
      cy(0.03, 0.03, 1.4, [-0.45, 0.7, -0.05], DARK_WOOD),
      cy(0.03, 0.03, 1.4, [0.45, 0.7, -0.05], DARK_WOOD),
      ic(0.04, [-0.3, 1.15, 0.05], GOLD),
      ic(0.035, [-0.1, 1.05, 0.05], WHITE),
      ic(0.045, [0.12, 1.18, 0.05], GOLD),
      ic(0.03, [0.3, 0.95, 0.05], WHITE),
      bx(0.22, 0.012, 0.012, [-0.2, 1.1, 0.045], '#cfd8ff', { rot: [0, 0, -0.45] }),
      bx(0.26, 0.012, 0.012, [0.01, 1.115, 0.045], '#cfd8ff', { rot: [0, 0, 0.55] })
    ])
  }),
  e('decor', {
    id: 'decor_traveler_compass', name: 'Homeward Compass', rarity: 'uncommon', icon: '#d9a24f',
    desc: 'It does not point north. It points at wherever you left the kettle on.',
    model: model([
      cy(0.17, 0.18, 0.06, [0, 0.03, 0], '#d9a24f'),
      cy(0.145, 0.145, 0.02, [0, 0.065, 0], CREAM),
      bx(0.1, 0.02, 0.035, [0.05, 0.085, 0], '#e35d4f'),
      bx(0.1, 0.02, 0.035, [-0.05, 0.085, 0], '#4f6d8f'),
      tr(0.045, 0.012, [0, 0.05, -0.21], '#d9a24f', { rot: FLAT })
    ])
  }),
  e('decor', {
    id: 'decor_traveler_music_box', name: 'Wind-Up Tide Box', rarity: 'epic', icon: '#7fb0a8',
    desc: 'Tumbo built it to play the sea. It plays the sea, slightly flat.',
    model: model([
      rb(0.46, 0.24, 0.34, [0, 0.12, 0], '#7fb0a8'),
      rb(0.48, 0.05, 0.36, [0, 0.36, -0.17], '#5f928a', { rot: [-1.2, 0, 0] }),
      cy(0.12, 0.12, 0.03, [0, 0.255, 0.02], GOLD),
      cy(0.012, 0.012, 0.14, [0, 0.33, 0.02], GOLD),
      cp(0.05, 0.08, [0, 0.43, 0.02], '#f7fbfd', { rot: [0, 0, Math.PI / 2] }),
      cn(0.04, 0.08, [0.09, 0.45, 0.02], '#f7fbfd', { rot: [0, 0, -1.1] }),
      tr(0.05, 0.015, [0.29, 0.13, 0], GOLD, { rot: [0, Math.PI / 2, 0] }),
      cy(0.012, 0.012, 0.08, [0.25, 0.13, 0], GOLD, { rot: [0, 0, Math.PI / 2] })
    ])
  }),
  e('decor', {
    id: 'decor_traveler_cog_box', name: 'Box of Odd Cogs', rarity: 'uncommon', icon: '#b58a5a',
    desc: 'Every one of them fits something. Finding out what is the fun part.',
    model: model([
      rb(0.4, 0.16, 0.3, [0, 0.08, 0], '#b58a5a'),
      cy(0.09, 0.09, 0.03, [-0.07, 0.18, 0.02], '#d9a24f', { rot: [0.4, 0, 0.2] }),
      cy(0.06, 0.06, 0.03, [0.09, 0.19, 0.04], '#9aa0a6', { rot: [-0.3, 0, 0.3] }),
      cy(0.05, 0.05, 0.03, [0.06, 0.2, -0.07], '#c97b5a', { rot: [0.7, 0, 0] }),
      cy(0.02, 0.02, 0.04, [-0.07, 0.19, 0.02], INK, { rot: [0.4, 0, 0.2] }),
      bx(0.42, 0.03, 0.02, [0, 0.12, 0.155], DARK_WOOD)
    ])
  }),
  e('furniture', {
    id: 'furniture_traveler_tea_trunk', name: 'Unfolding Tea Trunk', rarity: 'epic', icon: '#a8503f',
    desc: 'Fizzle taps it twice and it becomes a tea room for two.',
    model: model([
      rb(0.9, 0.5, 0.5, [0, 0.29, 0], '#a8503f'),
      rb(0.9, 0.06, 0.5, [0, 0.72, -0.27], '#8c3f31', { rot: [-1.35, 0, 0] }),
      bx(0.06, 0.52, 0.52, [-0.28, 0.29, 0], GOLD),
      bx(0.06, 0.52, 0.52, [0.28, 0.29, 0], GOLD),
      rb(0.8, 0.03, 0.4, [0, 0.555, 0], CREAM),
      sp(0.12, [-0.12, 0.67, 0.02], '#6fb0a0', { scale: [1, 0.85, 1] }),
      cy(0.018, 0.028, 0.14, [0.02, 0.69, 0.02], '#6fb0a0', { rot: [0, 0, -0.9] }),
      sp(0.025, [-0.12, 0.79, 0.02], GOLD),
      cy(0.05, 0.035, 0.07, [0.18, 0.605, 0.08], WHITE),
      cy(0.05, 0.035, 0.07, [0.28, 0.605, -0.06], WHITE)
    ])
  }),
  e('decor', {
    id: 'decor_traveler_tea_tin', name: 'Tin of Faraway Tea', rarity: 'uncommon', icon: '#58a08c',
    desc: 'The label is in a language made entirely of leaves.',
    model: model([
      cy(0.12, 0.12, 0.24, [0, 0.12, 0], '#58a08c'),
      cy(0.125, 0.125, 0.05, [0, 0.26, 0], GOLD),
      sp(0.025, [0, 0.3, 0], GOLD),
      bx(0.12, 0.12, 0.02, [0, 0.12, 0.115], CREAM),
      sp(0.035, [0, 0.12, 0.128], '#6fbf73', { scale: [0.7, 1.2, 0.3], rot: [0, 0, 0.5] })
    ])
  }),
  e('lighting', {
    id: 'lighting_traveler_bottle_lamp', name: 'Message Bottle Lamp', rarity: 'epic', icon: '#9fd8e6',
    desc: 'Marnoo never opened it. "It was already glowing. It had said its piece."',
    model: model([
      cy(0.19, 0.21, 0.06, [0, 0.03, 0], DARK_WOOD),
      cy(0.17, 0.17, 0.42, [0, 0.27, 0], '#9fd8e6', { opacity: 0.5 }),
      cy(0.07, 0.17, 0.14, [0, 0.55, 0], '#9fd8e6', { opacity: 0.5 }),
      cy(0.065, 0.065, 0.14, [0, 0.69, 0], '#9fd8e6', { opacity: 0.5 }),
      cy(0.06, 0.055, 0.08, [0, 0.79, 0], WOOD),
      cy(0.05, 0.05, 0.28, [0, 0.27, 0], '#fff2c8', { rot: [0, 0, 0.25], emissive: '#ffd98a' }),
      tr(0.055, 0.012, [0, 0.27, 0], '#e35d4f', { rot: [Math.PI / 2, 0.25, 0] })
    ])
  }),
  e('decor', {
    id: 'decor_traveler_note_bottle', name: 'Bottle with a Kind Note', rarity: 'uncommon', icon: '#a8dcc0',
    desc: 'The note says: "You are doing better than you think. P.S. Nice beach."',
    model: model([
      cy(0.09, 0.09, 0.24, [0, 0.09, 0], '#a8dcc0', { rot: [0, 0, Math.PI / 2], opacity: 0.55 }),
      cy(0.04, 0.04, 0.1, [0.17, 0.09, 0], '#a8dcc0', { rot: [0, 0, Math.PI / 2], opacity: 0.55 }),
      cy(0.035, 0.035, 0.05, [0.24, 0.09, 0], WOOD, { rot: [0, 0, Math.PI / 2] }),
      cy(0.03, 0.03, 0.16, [-0.01, 0.08, 0], CREAM, { rot: [0, 0, Math.PI / 2] }),
      sp(0.05, [-0.08, 0.02, 0.1], '#f7e2b0', { scale: [1.6, 0.4, 1] })
    ])
  }),
  e('plant', {
    id: 'plant_traveler_wandering_bonsai', name: 'Wandering Bonsai', rarity: 'epic', icon: '#6daf7c',
    desc: 'Sorrelle carried it across nine islands. It liked yours.',
    model: pottedPlant({ pot: '#5f7fa8', leaf: '#6daf7c', bloom: '#fff2b8', kind: 'bonsai' })
  }),
  e('plant', {
    id: 'plant_traveler_maybe_flower', name: 'Maybe-Flower', rarity: 'uncommon', icon: '#f2a0c0',
    desc: 'Grown from a packet marked "maybe". It turned out to be a yes.',
    model: pottedPlant({ pot: '#e9c46a', leaf: '#7cc68c', bloom: '#f2a0c0', kind: 'flower' })
  }),
  e('decor', {
    id: 'decor_traveler_puppet_theater', name: 'Pocket Puppet Theater', rarity: 'epic', icon: '#c0455a',
    desc: 'Tonight\'s play is about somebody who finished one small thing. It is a hit.',
    model: model([
      rb(0.8, 0.14, 0.4, [0, 0.07, 0], DARK_WOOD),
      bx(0.08, 0.7, 0.3, [-0.34, 0.48, 0], '#c0455a'),
      bx(0.08, 0.7, 0.3, [0.34, 0.48, 0], '#c0455a'),
      bx(0.76, 0.62, 0.03, [0, 0.45, -0.13], '#4f6d8f'),
      rb(0.86, 0.16, 0.34, [0, 0.87, 0], '#c0455a'),
      cn(0.16, 0.18, [0, 1.03, 0], GOLD, { scale: [1, 1, 0.4] }),
      sp(0.07, [-0.12, 0.38, 0.02], '#f4d6a0'),
      cn(0.08, 0.2, [-0.12, 0.24, 0.02], '#7cc68c'),
      sp(0.07, [0.13, 0.42, 0.02], '#d9b48f'),
      cn(0.08, 0.22, [0.13, 0.26, 0.02], '#ffd166'),
      cy(0.07, 0.07, 0.02, [0.18, 0.66, -0.1], '#fff2b8', { rot: FLAT })
    ])
  }),
  e('decor', {
    id: 'decor_traveler_paper_bird', name: 'Folded Story Bird', rarity: 'uncommon', icon: '#fdf6e9',
    desc: 'Unfold one wing and there is the first line of a story. The rest is up to you.',
    model: model([
      cn(0.09, 0.3, [0, 0.17, 0], CREAM, { rot: [Math.PI / 2.4, 0, 0], scale: [0.7, 1, 1] }),
      cn(0.13, 0.28, [-0.13, 0.24, -0.02], WHITE, { rot: [0, 0, 1.0], scale: [1, 1, 0.12] }),
      cn(0.13, 0.28, [0.13, 0.24, -0.02], WHITE, { rot: [0, 0, -1.0], scale: [1, 1, 0.12] }),
      cn(0.035, 0.14, [0, 0.27, 0.16], CREAM, { rot: [0.5, 0, 0] }),
      cn(0.05, 0.16, [0, 0.21, -0.17], '#cfd8ff', { rot: [-1.1, 0, 0], scale: [1, 1, 0.3] }),
      cy(0.1, 0.11, 0.03, [0, 0.015, 0], '#7a6fd0')
    ])
  })
];

/** The six items of each festival, cheapest first (ids are referenced by content/festivals.ts). */
export const FESTIVAL_ITEM_SETS = {
  petal: PETAL,
  seedling: SEEDLING,
  regatta: REGATTA,
  ember: EMBER,
  moon: MOON,
  lantern: LANTERN,
  snowglow: SNOWGLOW,
  starwish: STARWISH
} as const;

export const TRAVELER_ITEMS: ItemDef[] = TRAVELER;

/** Every item that belongs to the seasons module (festival stalls and travelers). */
export const EVENT_ITEMS: ItemDef[] = [...Object.values(FESTIVAL_ITEM_SETS).flat(), ...TRAVELER];
