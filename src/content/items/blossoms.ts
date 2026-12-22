/**
 * Star Blossom exclusives: the "Starbloom" set, offered only as Star Blossom rewards (one blossom for
 * every 25★ past the end of the Star Tree). Never sold, dropped or gifted. OWNER: progression (content entries).
 */
import type { ItemDef, OutfitPattern, OutfitSlot, Rarity } from '../../core/types';
import { bench, pottedPlant, sofa, table } from '../builders';
import { bx, cn, cp, cy, dd, ic, legs, model, rb, sp, tr } from '../models';
import { placeable, type PlaceableArgs } from './make';

/** Lifetime stars at which the set starts to appear (the last fixed Star Tree node). */
const STARS = 200;
const HALF_PI = Math.PI / 2;

const INDIGO = '#5a4fb0';
const NIGHT = '#3b3a7a';
const LILAC = '#c3b1e1';
const MIST = '#e9e3fb';
const GOLD = '#ffcf3f';
const BRASS = '#e8b54a';
const PETAL = '#f7a8c4';
const CREAM = '#fdf6e9';
const LEAF = '#6daf5c';

type BlossomArgs = Omit<PlaceableArgs, 'price' | 'stars' | 'sources'>;
const b = (category: 'furniture' | 'decor' | 'lighting' | 'outdoor' | 'plant', a: BlossomArgs): ItemDef =>
  placeable(category, { ...a, price: 0, stars: STARS, sources: ['blossom'] });

const PLACEABLES: ItemDef[] = [
  /* ---- furniture ---- */
  b('furniture', {
    id: 'furniture_wishwriter_desk', name: 'Wishwriter Desk', rarity: 'epic',
    desc: 'A writing desk with a petal quill. Plans written here tend to come true.',
    model: model([
      ...legs(0.9, 0.5, 0.62, 0.03, INDIGO),
      rb(0.95, 0.06, 0.55, [0, 0.65, 0], MIST),
      rb(0.4, 0.14, 0.45, [0.24, 0.55, 0], INDIGO),
      sp(0.025, [0.24, 0.55, 0.24], GOLD),
      rb(0.26, 0.02, 0.2, [-0.18, 0.69, 0.02], CREAM, { rot: [0, 0.2, 0] }),
      cy(0.05, 0.06, 0.09, [0.3, 0.73, -0.1], NIGHT),
      cn(0.025, 0.3, [0.34, 0.9, -0.1], PETAL, { rot: [0, 0, -0.3] })
    ])
  }),
  b('furniture', {
    id: 'furniture_bloomtime_clock', name: 'Bloomtime Clock', rarity: 'legendary',
    desc: 'A tall clock crowned with petals. It only ever chimes "nicely done".',
    model: model([
      rb(0.5, 0.5, 0.34, [0, 0.25, 0], INDIGO),
      rb(0.4, 0.8, 0.28, [0, 0.9, 0], '#6a5fc0'),
      rb(0.28, 0.62, 0.02, [0, 0.9, 0.14], CREAM, { opacity: 0.55 }),
      cy(0.012, 0.012, 0.45, [0, 0.97, 0.16], BRASS),
      sp(0.06, [0, 0.72, 0.16], GOLD),
      rb(0.52, 0.5, 0.34, [0, 1.55, 0], INDIGO),
      cy(0.19, 0.19, 0.03, [0, 1.55, 0.17], CREAM, { rot: [HALF_PI, 0, 0] }),
      bx(0.025, 0.14, 0.01, [0, 1.61, 0.19], NIGHT),
      bx(0.1, 0.025, 0.01, [0.04, 1.55, 0.19], NIGHT),
      cn(0.1, 0.22, [0, 1.91, 0], PETAL),
      cn(0.08, 0.18, [-0.17, 1.85, 0], '#f7c6e8', { rot: [0, 0, 0.5] }),
      cn(0.08, 0.18, [0.17, 1.85, 0], '#f7c6e8', { rot: [0, 0, -0.5] })
    ])
  }),
  b('furniture', {
    id: 'furniture_moonpetal_tea_table', name: 'Moonpetal Tea Table', rarity: 'rare',
    desc: 'A low round table, already set for two. The tea never goes cold.',
    model: model([
      ...table({ top: MIST, leg: INDIGO, round: true, w: 0.9, d: 0.9, h: 0.5 }).parts,
      sp(0.11, [0, 0.63, 0], CREAM, { scale: [1, 0.85, 1] }),
      cn(0.03, 0.14, [0.14, 0.66, 0], CREAM, { rot: [0, 0, -1.1] }),
      sp(0.03, [0, 0.74, 0], GOLD),
      cy(0.05, 0.04, 0.06, [-0.26, 0.56, 0.12], PETAL),
      cy(0.05, 0.04, 0.06, [0.24, 0.56, 0.2], LILAC),
      cy(0.12, 0.12, 0.015, [-0.08, 0.54, -0.26], GOLD)
    ])
  }),
  b('furniture', {
    id: 'furniture_comet_tail_sofa', name: 'Comet Tail Sofa', rarity: 'epic',
    desc: 'A wide night-sky sofa with a throw the color of a comet tail.',
    model: model(
      [
        ...sofa({ frame: NIGHT, cushion: LILAC, pillow: GOLD, wide: true }).parts,
        rb(0.42, 0.05, 0.84, [0.52, 0.6, 0.01], PETAL),
        ic(0.06, [-0.82, 0.78, 0.3], GOLD, { emissive: GOLD })
      ],
      [2, 1]
    )
  }),
  b('furniture', {
    id: 'furniture_nocturne_piano', name: 'Nocturne Piano', rarity: 'legendary',
    desc: 'An upright piano in midnight lacquer. It hums along when you are on a roll.',
    model: model(
      [
        rb(1.3, 1.05, 0.4, [0, 0.55, -0.1], NIGHT),
        bx(1.34, 0.05, 0.44, [0, 1.1, -0.1], INDIGO),
        bx(1.2, 0.06, 0.26, [0, 0.66, 0.2], NIGHT),
        bx(1.1, 0.03, 0.2, [0, 0.7, 0.22], CREAM),
        bx(1.1, 0.032, 0.07, [0, 0.705, 0.15], '#2a2950'),
        bx(0.4, 0.24, 0.02, [0, 0.9, 0.11], CREAM, { rot: [-0.2, 0, 0] }),
        ic(0.07, [0.48, 1.2, -0.1], GOLD, { emissive: GOLD }),
        cy(0.05, 0.06, 0.14, [-0.45, 1.2, -0.1], PETAL),
        bx(0.08, 0.62, 0.08, [0.56, 0.33, 0.28], NIGHT),
        bx(0.08, 0.62, 0.08, [-0.56, 0.33, 0.28], NIGHT),
        bx(0.2, 0.03, 0.08, [0, 0.03, 0.14], BRASS)
      ],
      [2, 1]
    )
  }),
  b('furniture', {
    id: 'furniture_stargazer_beanbag', name: 'Stargazer Beanbag', rarity: 'rare',
    desc: 'Sink in, look up, count what went well today.',
    model: model([
      sp(0.45, [0, 0.3, 0], INDIGO, { scale: [1, 0.66, 1] }),
      sp(0.3, [0, 0.5, -0.15], '#6a5fc0', { scale: [1.1, 0.8, 0.8] }),
      rb(0.3, 0.1, 0.26, [0.1, 0.56, 0.12], GOLD, { rot: [0.2, 0.3, 0] }),
      sp(0.04, [0.3, 0.3, 0.3], GOLD),
      sp(0.03, [-0.25, 0.4, 0.3], '#fff3c4'),
      sp(0.035, [-0.1, 0.18, 0.42], PETAL)
    ])
  }),

  /* ---- decor & lighting ---- */
  b('decor', {
    id: 'decor_star_blossom_bouquet', name: 'Star Blossom Bouquet', rarity: 'rare',
    desc: 'Three blossoms that opened the moment you finished something hard.',
    model: model([
      cy(0.1, 0.14, 0.3, [0, 0.15, 0], INDIGO),
      tr(0.1, 0.02, [0, 0.3, 0], GOLD, { rot: [HALF_PI, 0, 0] }),
      cy(0.012, 0.012, 0.4, [0, 0.5, 0], LEAF),
      cy(0.012, 0.012, 0.34, [0.08, 0.46, 0.04], LEAF, { rot: [0, 0, -0.45] }),
      cy(0.012, 0.012, 0.34, [-0.08, 0.46, -0.04], LEAF, { rot: [0, 0, 0.45] }),
      ic(0.09, [0, 0.76, 0], GOLD, { emissive: GOLD }),
      ic(0.08, [0.17, 0.64, 0.04], PETAL),
      ic(0.08, [-0.17, 0.64, -0.04], LILAC),
      sp(0.03, [0, 0.8, 0.08], CREAM)
    ])
  }),
  b('decor', {
    id: 'decor_petal_orrery', name: 'Petal Orrery', rarity: 'epic',
    desc: 'Tiny worlds circling a tiny sun, wound up by every finished task.',
    model: model([
      cy(0.2, 0.24, 0.08, [0, 0.04, 0], INDIGO),
      cy(0.03, 0.04, 0.5, [0, 0.33, 0], BRASS),
      sp(0.13, [0, 0.68, 0], GOLD, { emissive: GOLD }),
      tr(0.3, 0.012, [0, 0.68, 0], BRASS, { rot: [1.2, 0, 0.2] }),
      tr(0.42, 0.012, [0, 0.68, 0], LILAC, { rot: [1.35, 0.3, 0] }),
      sp(0.05, [0.3, 0.7, 0.05], PETAL),
      sp(0.06, [-0.4, 0.64, 0.1], '#9fd8f0'),
      sp(0.035, [0.18, 0.9, 0], CREAM)
    ])
  }),
  b('decor', {
    id: 'decor_bottled_wish', name: 'Bottled Wish', rarity: 'rare',
    desc: 'A wish you already made come true, kept safe under a cork.',
    model: model([
      cy(0.2, 0.2, 0.04, [0, 0.02, 0], '#8a6247'),
      cy(0.17, 0.17, 0.34, [0, 0.21, 0], '#cfe9f5', { opacity: 0.55 }),
      sp(0.17, [0, 0.38, 0], '#cfe9f5', { opacity: 0.55, scale: [1, 0.6, 1] }),
      cy(0.07, 0.07, 0.12, [0, 0.5, 0], '#cfe9f5', { opacity: 0.6 }),
      cy(0.075, 0.065, 0.07, [0, 0.59, 0], '#b98b5e'),
      ic(0.08, [0, 0.22, 0], GOLD, { emissive: GOLD }),
      sp(0.025, [0.07, 0.32, 0.03], '#fff3c4', { emissive: '#fff3c4' }),
      sp(0.02, [-0.06, 0.14, 0.05], '#fff3c4', { emissive: '#fff3c4' }),
      tr(0.075, 0.012, [0, 0.5, 0], PETAL, { rot: [HALF_PI, 0, 0] })
    ])
  }),
  b('decor', {
    id: 'decor_blossom_globe', name: 'Blossom Globe', rarity: 'epic',
    desc: 'Shake it and petals drift down instead of snow.',
    model: model([
      cy(0.2, 0.24, 0.12, [0, 0.06, 0], INDIGO),
      tr(0.2, 0.02, [0, 0.12, 0], GOLD, { rot: [HALF_PI, 0, 0] }),
      cy(0.02, 0.03, 0.16, [0, 0.22, 0], '#8a6a4a'),
      ic(0.1, [0, 0.36, 0], PETAL),
      ic(0.06, [0.08, 0.3, 0.03], '#f7c6e8'),
      sp(0.02, [0.1, 0.46, 0.08], '#ffffff'),
      sp(0.02, [-0.12, 0.4, 0.05], '#ffffff'),
      sp(0.02, [-0.05, 0.5, -0.05], GOLD, { emissive: GOLD }),
      sp(0.24, [0, 0.36, 0], '#dff3fb', { opacity: 0.4 })
    ])
  }),
  b('lighting', {
    id: 'lighting_moonpetal_lamp', name: 'Moonpetal Lamp', rarity: 'epic',
    desc: 'A little moon cupped in petals. It glows warmer after a good day.',
    model: model([
      cy(0.18, 0.22, 0.06, [0, 0.03, 0], INDIGO),
      cy(0.025, 0.03, 1.1, [0, 0.6, 0], BRASS),
      cn(0.09, 0.3, [0.17, 1.2, 0], PETAL, { rot: [0, 0, -0.9] }),
      cn(0.09, 0.3, [-0.17, 1.2, 0], PETAL, { rot: [0, 0, 0.9] }),
      cn(0.09, 0.3, [0, 1.2, 0.17], '#f7c6e8', { rot: [0.9, 0, 0] }),
      cn(0.09, 0.3, [0, 1.2, -0.17], '#f7c6e8', { rot: [-0.9, 0, 0] }),
      sp(0.16, [0, 1.32, 0], '#fff3c4', { emissive: '#ffe08a' }),
      sp(0.05, [0.08, 0.7, 0], LEAF, { scale: [2, 0.6, 1] })
    ])
  }),
  b('lighting', {
    id: 'lighting_starseed_lantern', name: 'Starseed Lantern', rarity: 'rare',
    desc: 'A crystal lantern with a star seed inside, waiting to sprout.',
    model: model([
      cy(0.16, 0.2, 0.06, [0, 0.03, 0], NIGHT),
      cy(0.02, 0.025, 1.2, [0, 0.63, 0], NIGHT),
      bx(0.34, 0.03, 0.03, [0.15, 1.22, 0], NIGHT),
      cy(0.006, 0.006, 0.14, [0.3, 1.14, 0], BRASS),
      cn(0.1, 0.1, [0.3, 1.1, 0], BRASS),
      ic(0.07, [0.3, 0.92, 0], GOLD, { emissive: GOLD }),
      dd(0.17, [0.3, 0.92, 0], LILAC, { opacity: 0.6, emissive: '#b8a6f0' }),
      sp(0.03, [0.3, 0.73, 0], BRASS)
    ])
  }),

  /* ---- garden ---- */
  b('outdoor', {
    id: 'outdoor_starbloom_arch', name: 'Starbloom Arch', rarity: 'legendary',
    desc: 'A garden arch in full bloom, with one star left hanging just for you.',
    model: model(
      [
        cy(0.06, 0.07, 1.5, [-0.75, 0.75, 0], CREAM),
        cy(0.06, 0.07, 1.5, [0.75, 0.75, 0], CREAM),
        rb(1.7, 0.12, 0.14, [0, 1.55, 0], CREAM),
        sp(0.14, [-0.6, 1.66, 0.02], LEAF),
        sp(0.16, [0, 1.7, 0], LEAF),
        sp(0.14, [0.6, 1.66, -0.02], LEAF),
        ic(0.09, [-0.32, 1.74, 0.06], PETAL),
        ic(0.09, [0.3, 1.75, 0.06], GOLD, { emissive: GOLD }),
        ic(0.07, [-0.76, 1.6, 0.08], LILAC),
        ic(0.07, [0.78, 1.58, 0.08], PETAL),
        cy(0.006, 0.006, 0.26, [0, 1.36, 0], BRASS),
        ic(0.09, [0, 1.18, 0], GOLD, { emissive: GOLD })
      ],
      [2, 1]
    )
  }),
  b('outdoor', {
    id: 'outdoor_comet_weathervane', name: 'Comet Weathervane', rarity: 'rare',
    desc: 'Always points toward your next small win.',
    model: model([
      cy(0.18, 0.22, 0.1, [0, 0.05, 0], '#b9b2a6'),
      cy(0.03, 0.04, 1.5, [0, 0.85, 0], '#5c6b73'),
      bx(0.5, 0.02, 0.02, [0, 1.3, 0], '#5c6b73'),
      bx(0.02, 0.02, 0.5, [0, 1.3, 0], '#5c6b73'),
      sp(0.03, [0.25, 1.3, 0], BRASS),
      sp(0.03, [-0.25, 1.3, 0], BRASS),
      bx(0.7, 0.03, 0.03, [0, 1.55, 0], BRASS),
      ic(0.12, [0.38, 1.55, 0], GOLD, { emissive: GOLD }),
      cn(0.07, 0.26, [-0.42, 1.55, 0], PETAL, { rot: [0, 0, HALF_PI] }),
      cn(0.05, 0.2, [-0.36, 1.64, 0], LILAC, { rot: [0, 0, 1.2] }),
      sp(0.04, [0, 1.63, 0], '#5c6b73')
    ])
  }),
  b('outdoor', {
    id: 'outdoor_moonpetal_pond', name: 'Moonpetal Pond', rarity: 'epic',
    desc: 'A still little pond that keeps a moon in it, even at noon.',
    model: model(
      [
        cy(0.85, 0.9, 0.16, [0, 0.08, 0], '#b9b2a6'),
        cy(0.74, 0.74, 0.17, [0, 0.085, 0], '#7fb9d6', { opacity: 0.9 }),
        cy(0.16, 0.16, 0.02, [0.3, 0.18, 0.2], LEAF),
        cy(0.12, 0.12, 0.02, [-0.35, 0.18, -0.1], LEAF),
        cy(0.1, 0.1, 0.02, [0.05, 0.18, -0.4], '#8cc97a'),
        cn(0.07, 0.12, [0.3, 0.25, 0.2], PETAL),
        cn(0.05, 0.1, [-0.35, 0.24, -0.1], CREAM),
        cy(0.14, 0.14, 0.012, [-0.1, 0.176, 0.3], '#fff3c4', { emissive: '#fff3c4' }),
        sp(0.14, [0.8, 0.12, -0.5], '#a8a196'),
        sp(0.1, [-0.78, 0.1, 0.55], '#a8a196'),
        cy(0.012, 0.012, 0.6, [0.72, 0.4, -0.38], LEAF),
        cp(0.03, 0.1, [0.72, 0.72, -0.38], '#8a6247')
      ],
      [2, 2]
    )
  }),
  b('outdoor', {
    id: 'outdoor_starlit_bench', name: 'Starlit Bench', rarity: 'rare',
    desc: 'A bench for two with a tiny star on each armrest. Sit. You earned it.',
    model: model(
      [
        ...bench({ wood: MIST, frame: INDIGO }).parts,
        rb(0.3, 0.1, 0.3, [-0.3, 0.53, 0.03], GOLD),
        rb(0.3, 0.1, 0.3, [0.3, 0.53, 0.03], PETAL),
        ic(0.07, [0.53, 0.95, 0], GOLD, { emissive: GOLD }),
        ic(0.07, [-0.53, 0.95, 0], GOLD, { emissive: GOLD })
      ],
      [2, 1]
    )
  }),
  b('plant', {
    id: 'plant_starbloom_tree', name: 'Starbloom Tree', rarity: 'legendary',
    desc: 'A lilac tree whose blossoms open one for every promise you kept.',
    model: model([
      cy(0.06, 0.09, 1.0, [0, 0.5, 0], '#8a6a7a'),
      ic(0.44, [0, 1.3, 0], LILAC),
      ic(0.3, [0.3, 1.1, 0.1], '#d9c8ee'),
      ic(0.28, [-0.28, 1.15, -0.1], '#b5a0dc'),
      ic(0.08, [0.2, 1.55, 0.3], GOLD, { emissive: GOLD }),
      ic(0.07, [-0.3, 1.4, 0.28], GOLD, { emissive: GOLD }),
      ic(0.07, [0.42, 1.2, 0.3], PETAL),
      sp(0.06, [-0.05, 1.72, 0.1], '#fff3f8')
    ])
  }),
  b('plant', {
    id: 'plant_moonpetal_lily', name: 'Moonpetal Lily', rarity: 'rare',
    desc: 'Pale lilies in a midnight pot. They lean toward whoever is trying.',
    model: model([
      ...pottedPlant({ pot: INDIGO, potRim: GOLD, leaf: LEAF, bloom: CREAM, kind: 'flower' }).parts,
      sp(0.03, [0.16, 0.74, 0.1], '#ffe08a', { emissive: '#ffe08a' })
    ])
  })
];

interface OutfitRow {
  slot: OutfitSlot;
  word: string;
  style: string;
  key: string;
  name: string;
  color: string;
  accent: string;
  pattern: OutfitPattern;
  rarity: Rarity;
  desc: string;
}

const OUTFIT_ROWS: OutfitRow[] = [
  { slot: 'hat', word: 'hat', style: 'flowerCrown', key: 'starbloom_crown', name: 'Starbloom Crown', color: LILAC, accent: GOLD, pattern: 'stars', rarity: 'epic', desc: 'A crown of blossoms that never wilt. Worn by people who show up.' },
  { slot: 'top', word: 'top', style: 'kimono', key: 'moonpetal_robe', name: 'Moonpetal Robe', color: NIGHT, accent: PETAL, pattern: 'flowers', rarity: 'legendary', desc: 'A midnight wrap robe scattered with pale petals.' },
  { slot: 'bottom', word: 'bottom', style: 'skirt', key: 'petalfall_skirt', name: 'Petalfall Skirt', color: '#f7c6e8', accent: GOLD, pattern: 'stars', rarity: 'rare', desc: 'A twirly skirt that leaves a trail of imaginary petals.' },
  { slot: 'shoes', word: 'shoes', style: 'boots', key: 'comet_boots', name: 'Comet Boots', color: INDIGO, accent: GOLD, pattern: 'stars', rarity: 'rare', desc: 'Sturdy boots with gold laces. One step, then the next.' },
  { slot: 'accessory', word: 'acc', style: 'cape', key: 'starbloom_cape', name: 'Starbloom Cape', color: NIGHT, accent: GOLD, pattern: 'flowers', rarity: 'legendary', desc: 'A night-sky cape stitched with blossoms. Swishes when you finish things.' },
  { slot: 'accessory', word: 'acc', style: 'scarf', key: 'petal_trail_scarf', name: 'Petal Trail Scarf', color: PETAL, accent: CREAM, pattern: 'dots', rarity: 'epic', desc: 'A long soft scarf, pink as the first blossom of the year.' }
];

const OUTFITS: ItemDef[] = OUTFIT_ROWS.map((r) => ({
  id: `outfit_${r.word}_${r.key}`,
  name: r.name,
  category: 'outfit',
  rarity: r.rarity,
  description: r.desc,
  price: 0,
  unlockStars: STARS,
  sources: ['blossom'],
  outfit: { slot: r.slot, style: r.style, color: r.color, accent: r.accent, pattern: r.pattern },
  iconColor: r.color
}));

/** Every Star Blossom exclusive (24: 6 furniture, 6 decor & lighting, 6 garden, 6 outfit pieces). */
export const BLOSSOMS: ItemDef[] = [...PLACEABLES, ...OUTFITS];
