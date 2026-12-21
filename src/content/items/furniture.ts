/** Furniture: seats, tables, beds, storage and kitchen pieces, themed per island. OWNER: content agent. */
import type { ItemDef } from '../../core/types';
import { armchair, bed, bookcase, bx, cabinet, chair, cn, cp, cy, dd, ic, legs, model, rb, sofa, sp, table, tr } from '../models';
import { placeable, type PlaceableArgs } from './make';

const f = (a: PlaceableArgs): ItemDef => placeable('furniture', a);

export const FURNITURE: ItemDef[] = [
  /* ---- Sprout Cove: honest meadow wood ---- */
  f({
    id: 'furniture_sprout_stool', name: 'Sprout Stool', rarity: 'common', price: 40, stars: 0, sources: ['starter', 'shop'],
    desc: 'A sturdy little stool. Perfect for sitting and planning your next small win.',
    model: chair({ wood: '#c99a6b', seat: '#9bd77a', back: false })
  }),
  f({
    id: 'furniture_sprout_table', name: 'Sprout Table', rarity: 'common', price: 60, stars: 0, sources: ['starter', 'shop'],
    desc: 'A square table with room for a mug, a notebook and big ideas.',
    model: table({ top: '#d9b38c', leg: '#b98b5e', w: 0.8, d: 0.8 })
  }),
  f({
    id: 'furniture_meadow_cot', name: 'Meadow Cot', rarity: 'common', price: 90, stars: 0, sources: ['starter', 'shop'],
    desc: 'A snug single bed with a leaf-green quilt. Rest counts as progress too.',
    model: bed({ frame: '#c99a6b', sheet: '#fdf6e9', blanket: '#8fd17e', pillow: '#ffffff' })
  }),
  f({
    id: 'furniture_meadow_chair', name: 'Meadow Chair', rarity: 'common', price: 60, stars: 0, sources: ['shop'],
    desc: 'A friendly ladder-back chair with a buttercup cushion.',
    model: chair({ wood: '#c99a6b', seat: '#ffd166' })
  }),
  f({
    id: 'furniture_kitchen_counter', name: 'Butter Counter', rarity: 'common', price: 150, stars: 6, sources: ['shop'],
    desc: 'A creamy kitchen counter with a mixing bowl that always smells like cookies.',
    model: model([
      ...cabinet({ body: '#fbefc9', knob: '#b98b5e', top: '#e8d3a8', w: 0.9 }).parts,
      cy(0.16, 0.1, 0.1, [0.15, 1.0, 0], '#9fd8f0'),
      sp(0.05, [-0.22, 0.98, 0.05], '#f28b6b')
    ])
  }),
  f({
    id: 'furniture_picnic_table', name: 'Gingham Picnic Table', rarity: 'common', price: 130, stars: 2, sources: ['shop'],
    desc: 'Long enough for the whole neighborhood. The gingham is non-negotiable.',
    model: table({ top: '#d9b38c', leg: '#a97b52', w: 1.7, d: 0.9, cloth: '#f28b8b' })
  }),
  f({
    id: 'furniture_patchwork_armchair', name: 'Patchwork Armchair', rarity: 'uncommon', price: 180, stars: 4, sources: ['shop', 'gift'],
    desc: 'Stitched from a dozen happy scraps. It hugs back.',
    model: armchair({ frame: '#f4a6a6', cushion: '#ffe3a3', accent: '#8fc9e8' })
  }),
  f({
    id: 'furniture_oak_bookcase', name: 'Oak Bookcase', rarity: 'uncommon', price: 220, stars: 8, sources: ['shop'],
    desc: 'Shelves for stories, journals and that one book you will totally finish.',
    model: bookcase({ wood: '#b98b5e', books: ['#e76f6f', '#6cc3d5', '#ffd166', '#8fd17e'] })
  }),
  f({
    id: 'furniture_cozy_stove', name: 'Kettle Stove', rarity: 'uncommon', price: 260, stars: 15, sources: ['shop'],
    desc: 'A round-bellied stove with a kettle that hums when it is happy.',
    model: model([
      rb(0.8, 0.8, 0.6, [0, 0.46, 0], '#8fc9b8'),
      bx(0.84, 0.05, 0.64, [0, 0.88, 0], '#5c6b73'),
      rb(0.5, 0.32, 0.03, [0, 0.42, 0.31], '#4a5a62'),
      cy(0.1, 0.1, 0.02, [-0.18, 0.92, 0.05], '#3d474d'),
      cy(0.1, 0.1, 0.02, [0.18, 0.92, 0.05], '#3d474d'),
      sp(0.12, [0.18, 1.02, 0.05], '#f28b6b', { scale: [1, 0.8, 1] }),
      cn(0.03, 0.1, [0.3, 1.04, 0.05], '#f28b6b', { rot: [0, 0, -1.2] }),
      ...legs(0.76, 0.56, 0.06, 0.03, '#5c6b73')
    ])
  }),
  f({
    id: 'furniture_icebox_fridge', name: 'Minty Icebox', rarity: 'uncommon', price: 280, stars: 20, sources: ['shop'],
    desc: 'A retro fridge in mint. Keeps snacks cool and your plans fresh.',
    model: model([
      rb(0.7, 1.6, 0.6, [0, 0.82, 0], '#b8ead6'),
      bx(0.68, 0.02, 0.02, [0, 1.15, 0.31], '#8fc9b8'),
      rb(0.05, 0.3, 0.05, [0.26, 1.35, 0.32], '#e8e8e8'),
      rb(0.05, 0.4, 0.05, [0.26, 0.75, 0.32], '#e8e8e8'),
      sp(0.06, [-0.15, 1.45, 0.31], '#f28b8b', { scale: [1, 1, 0.3] })
    ])
  }),

  /* ---- Blossom Key: cherry wood and petal pink ---- */
  f({
    id: 'furniture_blossom_vanity', name: 'Blossom Vanity', rarity: 'uncommon', price: 240, stars: 10, sources: ['shop'],
    desc: 'A petal-pink dresser with a round mirror for practicing proud faces.',
    model: model([
      ...cabinet({ body: '#f9c6d8', knob: '#f28bb0', top: '#e8a3b8', w: 0.9 }).parts,
      tr(0.26, 0.04, [0, 1.3, -0.15], '#f28bb0'),
      cy(0.24, 0.24, 0.02, [0, 1.3, -0.16], '#dff3fb', { rot: [Math.PI / 2, 0, 0] })
    ])
  }),
  f({
    id: 'furniture_cherry_sofa', name: 'Cherry Loveseat', rarity: 'uncommon', price: 280, stars: 12, sources: ['shop'],
    desc: 'Soft as a spring afternoon and twice as pink.',
    model: sofa({ frame: '#f2a7b8', cushion: '#fbd3dd', pillow: '#ffffff' })
  }),
  f({
    id: 'furniture_petal_bed', name: 'Petal Canopy Bed', rarity: 'rare', price: 440, stars: 18, sources: ['shop'],
    desc: 'A double bed draped in blossom tones. Dreams arrive pre-scented.',
    model: model([
      ...bed({ frame: '#e8a3a0', sheet: '#fff5f8', blanket: '#f7a8c4', pillow: '#ffffff', double: true }).parts,
      cy(0.03, 0.03, 1.6, [0.7, 0.8, 0.9], '#e8a3a0'),
      cy(0.03, 0.03, 1.6, [-0.7, 0.8, 0.9], '#e8a3a0'),
      bx(1.5, 0.04, 1.9, [0, 1.62, 0], '#fbd3dd', { opacity: 0.85 })
    ], [2, 2])
  }),
  f({
    id: 'furniture_orchard_crate_shelf', name: 'Orchard Crate Shelf', rarity: 'common', price: 120, stars: 14, sources: ['shop'],
    desc: 'Stacked fruit crates turned into shelves. A few apples came free.',
    model: model([
      bx(0.7, 0.4, 0.4, [0, 0.2, 0], '#d9b38c'),
      bx(0.6, 0.32, 0.02, [0, 0.2, 0.19], '#b98b5e'),
      bx(0.7, 0.4, 0.4, [0.05, 0.62, 0], '#cfa57c', { rot: [0, 0.12, 0] }),
      sp(0.08, [-0.15, 0.9, 0], '#e76f6f'),
      sp(0.08, [0.02, 0.9, 0.05], '#f28b6b'),
      sp(0.08, [0.18, 0.9, -0.03], '#a6c46b')
    ])
  }),

  /* ---- Pebble Shoals: driftwood and sea glass ---- */
  f({
    id: 'furniture_driftwood_table', name: 'Driftwood Table', rarity: 'common', price: 110, stars: 25, sources: ['shop'],
    desc: 'Washed ashore, sanded smooth, and now the star of your patio.',
    model: table({ top: '#dccfb8', leg: '#bfae94', w: 0.9, round: true })
  }),
  f({
    id: 'furniture_shell_chair', name: 'Scallop Chair', rarity: 'uncommon', price: 200, stars: 28, sources: ['shop'],
    desc: 'A chair with a fanned scallop back. Hold it to your ear for wave sounds.',
    model: model([
      ...legs(0.5, 0.5, 0.42, 0.03, '#e8d3b8'),
      rb(0.52, 0.08, 0.52, [0, 0.46, 0], '#ffd6c2'),
      cy(0.34, 0.34, 0.06, [0, 0.82, -0.22], '#ffc2a8', { rot: [Math.PI / 2 - 0.15, 0, 0], scale: [1, 1, 1] }),
      bx(0.04, 0.5, 0.07, [0, 0.82, -0.19], '#f4a98a', { rot: [-0.15, 0, 0] }),
      bx(0.04, 0.46, 0.07, [0.16, 0.8, -0.19], '#f4a98a', { rot: [-0.15, 0, -0.45] }),
      bx(0.04, 0.46, 0.07, [-0.16, 0.8, -0.19], '#f4a98a', { rot: [-0.15, 0, 0.45] })
    ])
  }),
  f({
    id: 'furniture_seaglass_dresser', name: 'Sea Glass Dresser', rarity: 'uncommon', price: 240, stars: 32, sources: ['shop'],
    desc: 'Aqua drawers with frosted knobs collected one low tide at a time.',
    model: cabinet({ body: '#9fdcd6', knob: '#e9fbff', top: '#dccfb8', w: 0.9, h: 0.9 })
  }),
  f({
    id: 'furniture_beach_lounger', name: 'Sunny Lounger', rarity: 'uncommon', price: 210, stars: 36, sources: ['shop'], seasons: ['spring', 'summer'],
    desc: 'Striped and stretched out. For sunbathing between tasks.',
    model: model([
      bx(0.6, 0.06, 1.2, [0, 0.3, 0.2], '#f7f3ea'),
      bx(0.6, 0.06, 0.7, [0, 0.55, -0.55], '#f7f3ea', { rot: [0.7, 0, 0] }),
      bx(0.5, 0.07, 1.1, [0, 0.34, 0.2], '#5cc6c6'),
      bx(0.5, 0.07, 0.6, [0, 0.58, -0.52], '#5cc6c6', { rot: [0.7, 0, 0] }),
      ...legs(0.6, 1.2, 0.28, 0.025, '#dccfb8').map((p) => ({ ...p, position: [p.position?.[0] ?? 0, 0.14, (p.position?.[2] ?? 0) + 0.2] as [number, number, number] }))
    ], [1, 2])
  }),

  /* ---- Mossy Hollow: mushrooms and moss ---- */
  f({
    id: 'furniture_mushroom_stool', name: 'Toadstool Seat', rarity: 'common', price: 90, stars: 45, sources: ['shop'],
    desc: 'A plump red-capped mushroom that is very proud to be sat on.',
    model: model([
      cy(0.13, 0.17, 0.35, [0, 0.175, 0], '#f7ecd8'),
      sp(0.28, [0, 0.38, 0], '#e76f6f', { scale: [1, 0.45, 1] }),
      sp(0.05, [0.12, 0.48, 0.1], '#ffffff'),
      sp(0.04, [-0.13, 0.47, 0.06], '#ffffff'),
      sp(0.045, [0, 0.5, -0.14], '#ffffff')
    ])
  }),
  f({
    id: 'furniture_mossy_armchair', name: 'Mossy Armchair', rarity: 'uncommon', price: 260, stars: 48, sources: ['shop'],
    desc: 'Upholstered in velvet moss. Smells faintly of rain and good decisions.',
    model: armchair({ frame: '#7fb069', cushion: '#a9d18e', accent: '#8a6247' })
  }),
  f({
    id: 'furniture_toadstool_table', name: 'Speckled Cap Table', rarity: 'rare', price: 380, stars: 55, sources: ['shop'],
    desc: 'A giant mushroom grown into a dining table. Tea parties guaranteed.',
    model: model([
      cy(0.16, 0.24, 0.62, [0, 0.31, 0], '#f7ecd8'),
      cy(0.6, 0.5, 0.14, [0, 0.69, 0], '#d65f5f'),
      sp(0.07, [0.3, 0.77, 0.2], '#fff3e6', { scale: [1, 0.4, 1] }),
      sp(0.06, [-0.25, 0.77, 0.28], '#fff3e6', { scale: [1, 0.4, 1] }),
      sp(0.08, [-0.1, 0.77, -0.32], '#fff3e6', { scale: [1, 0.4, 1] }),
      sp(0.05, [0.35, 0.77, -0.2], '#fff3e6', { scale: [1, 0.4, 1] })
    ], [2, 2])
  }),
  f({
    id: 'furniture_hollow_log_bookcase', name: 'Hollow Log Bookcase', rarity: 'rare', price: 420, stars: 60, sources: ['shop'],
    desc: 'A fallen log carved into shelves. Owls approve of the filing system.',
    model: model([
      cy(0.5, 0.55, 1.7, [0, 0.85, 0], '#8a6247'),
      cy(0.42, 0.42, 1.5, [0, 0.85, 0.12], '#5f4535'),
      bx(0.7, 0.04, 0.35, [0, 0.55, 0.2], '#b98b5e'),
      bx(0.7, 0.04, 0.35, [0, 1.1, 0.2], '#b98b5e'),
      bx(0.36, 0.26, 0.22, [-0.1, 0.71, 0.25], '#6cb563'),
      bx(0.3, 0.24, 0.22, [0.12, 1.25, 0.25], '#e9965b'),
      sp(0.18, [0.3, 1.7, 0.1], '#6daf5c', { scale: [1.4, 0.5, 1.2] })
    ])
  }),

  /* ---- Lantern Bay: nautical and lacquer ---- */
  f({
    id: 'furniture_captain_chest', name: "Captain's Chest", rarity: 'uncommon', price: 220, stars: 70, sources: ['shop', 'gift'],
    desc: 'A brass-cornered chest for treasures, mittens and finished to-do lists.',
    model: model([
      rb(0.9, 0.45, 0.55, [0, 0.24, 0], '#a0603f'),
      cy(0.28, 0.28, 0.9, [0, 0.46, 0], '#b8714c', { rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.98] }),
      bx(0.06, 0.6, 0.58, [0.3, 0.38, 0], '#e8b54a'),
      bx(0.06, 0.6, 0.58, [-0.3, 0.38, 0], '#e8b54a'),
      rb(0.12, 0.14, 0.04, [0, 0.42, 0.29], '#e8b54a')
    ])
  }),
  f({
    id: 'furniture_sailcloth_sofa', name: 'Sailcloth Sofa', rarity: 'rare', price: 460, stars: 75, sources: ['shop'],
    desc: 'Navy and cream like a summer regatta. Anchor pillow included.',
    model: sofa({ frame: '#4f6d8f', cushion: '#f4efe4', pillow: '#e76f6f', wide: true })
  }),
  f({
    id: 'furniture_lacquer_tea_table', name: 'Lacquer Tea Table', rarity: 'rare', price: 400, stars: 82, sources: ['shop'],
    desc: 'Low, glossy and red. Brews conversations as well as tea.',
    model: model([
      rb(1.1, 0.08, 0.7, [0, 0.36, 0], '#d65f5f'),
      ...legs(1.0, 0.6, 0.32, 0.04, '#2f2a2a'),
      cy(0.08, 0.1, 0.14, [0.15, 0.47, 0], '#fdf6e9'),
      cy(0.05, 0.04, 0.07, [-0.15, 0.43, 0.1], '#fdf6e9'),
      cy(0.05, 0.04, 0.07, [-0.28, 0.43, -0.1], '#fdf6e9')
    ], [1, 1])
  }),
  f({
    id: 'furniture_harbor_hammock_chair', name: 'Rope Swing Chair', rarity: 'rare', price: 480, stars: 88, sources: ['shop'],
    desc: 'A hanging chair woven from harbor rope. Gently sways when you smile.',
    model: model([
      cy(0.2, 0.25, 0.06, [0, 0.03, 0], '#5c6b73'),
      cy(0.03, 0.03, 1.9, [0, 0.95, -0.35], '#5c6b73'),
      bx(0.04, 0.04, 0.5, [0, 1.88, -0.12], '#5c6b73'),
      cy(0.006, 0.006, 0.7, [0, 1.55, 0.1], '#d9c9a3'),
      sp(0.38, [0, 0.95, 0.1], '#f2dcae', { scale: [1, 1.15, 1] , opacity: 0.95 }),
      sp(0.28, [0, 0.9, 0.2], '#ffb43b', { scale: [1, 0.6, 0.9] })
    ])
  }),

  /* ---- Frostberry Isle: cabin knits ---- */
  f({
    id: 'furniture_knit_armchair', name: 'Cable-Knit Armchair', rarity: 'uncommon', price: 300, stars: 100, sources: ['shop'],
    desc: 'Wrapped in a chunky sweater. It is cold outside; this chair does not care.',
    model: armchair({ frame: '#f4efe4', cushion: '#e07a7a', accent: '#8a6247' })
  }),
  f({
    id: 'furniture_cabin_bed', name: 'Plaid Cabin Bed', rarity: 'rare', price: 520, stars: 105, sources: ['shop'],
    desc: 'A log-frame double bed under a plaid quilt. Snow days were made for it.',
    model: bed({ frame: '#8a6247', sheet: '#fdf6e9', blanket: '#c95f5f', pillow: '#f4efe4', double: true })
  }),
  f({
    id: 'furniture_cocoa_counter', name: 'Cocoa Counter', rarity: 'rare', price: 480, stars: 115, sources: ['shop'], seasons: ['autumn', 'winter'],
    desc: 'Three mugs, one pot and endless marshmallows. Warmth on tap.',
    model: model([
      rb(1.1, 0.9, 0.55, [0, 0.45, 0], '#b98b5e'),
      bx(1.16, 0.06, 0.6, [0, 0.93, 0], '#f4efe4'),
      cy(0.12, 0.14, 0.24, [-0.3, 1.08, 0], '#c3b1e1'),
      cy(0.05, 0.05, 0.1, [0.05, 1.01, 0.05], '#e07a7a'),
      cy(0.05, 0.05, 0.1, [0.22, 1.01, -0.05], '#7fb9d6'),
      cy(0.05, 0.05, 0.1, [0.38, 1.01, 0.08], '#ffd166'),
      sp(0.03, [0.05, 1.08, 0.05], '#ffffff'),
      rb(0.8, 0.2, 0.02, [0, 0.55, 0.28], '#e07a7a')
    ])
  }),

  /* ---- Ember Mesa: terracotta sunsets ---- */
  f({
    id: 'furniture_terracotta_shelf', name: 'Terracotta Shelf', rarity: 'uncommon', price: 320, stars: 140, sources: ['shop'],
    desc: 'Sun-baked clay shelves with a warm, earthy glow.',
    model: bookcase({ wood: '#d98b62', books: ['#7fae6a', '#f3d3a1', '#58b9c9'], h: 1.3, w: 1 })
  }),
  f({
    id: 'furniture_sunset_daybed', name: 'Sunset Daybed', rarity: 'epic', price: 720, stars: 150, sources: ['shop'],
    desc: 'Layered in orange and rose like the mesa at golden hour.',
    model: sofa({ frame: '#e9965b', cushion: '#f8c9a0', pillow: '#f28b8b', wide: true })
  }),
  f({
    id: 'furniture_mesa_dining_table', name: 'Canyon Dining Table', rarity: 'rare', price: 460, stars: 160, sources: ['shop'],
    desc: 'A long table cut with canyon stripes. Seats every friend you have made.',
    model: model([
      rb(1.7, 0.08, 0.9, [0, 0.72, 0], '#e3b97c'),
      bx(1.6, 0.02, 0.15, [0, 0.765, 0.2], '#c97b5a'),
      bx(1.6, 0.02, 0.15, [0, 0.765, -0.2], '#c97b5a'),
      rb(0.2, 0.7, 0.7, [0.6, 0.35, 0], '#c97b5a'),
      rb(0.2, 0.7, 0.7, [-0.6, 0.35, 0], '#c97b5a')
    ], [2, 1])
  }),

  /* ---- Starfall Atoll: crystal dreams ---- */
  f({
    id: 'furniture_nebula_vanity', name: 'Nebula Vanity', rarity: 'epic', price: 820, stars: 195, sources: ['shop'],
    desc: 'A lavender vanity whose mirror shows a sky full of tiny stars.',
    model: model([
      ...cabinet({ body: '#c3b1e1', knob: '#ffcf3f', top: '#a69fdf', w: 0.9 }).parts,
      tr(0.27, 0.04, [0, 1.32, -0.15], '#ffcf3f'),
      cy(0.25, 0.25, 0.02, [0, 1.32, -0.16], '#3b3a7a', { rot: [Math.PI / 2, 0, 0], emissive: '#5a4fb0' })
    ])
  }),
  f({
    id: 'furniture_starlight_bed', name: 'Starlight Bed', rarity: 'epic', price: 880, stars: 190, sources: ['shop'],
    desc: 'A double bed with a quilt that twinkles softly all night.',
    model: model([
      ...bed({ frame: '#9a8fd0', sheet: '#e9e3fb', blanket: '#7a8fe0', pillow: '#ffffff', double: true }).parts,
      sp(0.05, [0.3, 0.58, 0.3], '#fff4b8', { emissive: '#ffe066' }),
      sp(0.04, [-0.35, 0.58, 0.55], '#fff4b8', { emissive: '#ffe066' }),
      sp(0.05, [-0.1, 0.58, 0.1], '#fff4b8', { emissive: '#ffe066' })
    ], [2, 2])
  }),
  f({
    id: 'furniture_moonbeam_throne', name: 'Moonbeam Throne', rarity: 'legendary', price: 1150, stars: 200, sources: ['shop'],
    desc: 'A crystal armchair that glows like moonlight. For a reigning task champion.',
    model: model([
      ...armchair({ frame: '#b9b4e8', cushion: '#e9e3fb', accent: '#ffcf3f' }).parts,
      ic(0.12, [0.36, 0.85, -0.3], '#a7d8f0', { emissive: '#7fc8ff' }),
      ic(0.12, [-0.36, 0.85, -0.3], '#a7d8f0', { emissive: '#7fc8ff' }),
      ic(0.16, [0, 1.0, -0.32], '#f7c6e8', { emissive: '#f7a8e0' })
    ])
  }),

  /* ---- Gifts, drops & keepsakes ---- */
  f({
    id: 'furniture_music_box', name: 'Twirl Music Box', rarity: 'rare', price: 0, stars: 0, sources: ['drop', 'gift', 'level'],
    desc: 'Wind it up and a tiny dancer spins to a tune nobody else knows.',
    model: model([
      ...legs(0.5, 0.5, 0.6, 0.03, '#b98b5e'),
      rb(0.5, 0.05, 0.5, [0, 0.62, 0], '#b98b5e'),
      rb(0.34, 0.2, 0.26, [0, 0.75, 0], '#f7a8c4'),
      bx(0.34, 0.2, 0.02, [0, 0.95, -0.12], '#f7a8c4', { rot: [-0.5, 0, 0] }),
      cy(0.04, 0.04, 0.04, [0, 0.87, 0.02], '#ffcf3f'),
      cn(0.05, 0.12, [0, 0.95, 0.02], '#ffffff'),
      sp(0.025, [0, 1.03, 0.02], '#ffe0c2'),
      cy(0.01, 0.01, 0.08, [0.18, 0.76, 0], '#ffcf3f', { rot: [0, 0, Math.PI / 2] })
    ])
  }),
  f({
    id: 'furniture_rocking_horse', name: 'Dapple Rocking Pony', rarity: 'uncommon', price: 0, stars: 0, sources: ['gift', 'level'],
    desc: 'A wooden pony that rocks with gentle enthusiasm. Giddy-up, goals!',
    model: model([
      tr(0.45, 0.03, [0, 0.12, 0], '#b98b5e', { scale: [1, 0.35, 1] }),
      rb(0.55, 0.28, 0.22, [0, 0.5, 0], '#f4efe4'),
      rb(0.18, 0.36, 0.16, [0.28, 0.72, 0], '#f4efe4', { rot: [0, 0, -0.4] }),
      rb(0.24, 0.14, 0.14, [0.4, 0.86, 0], '#f4efe4'),
      bx(0.05, 0.3, 0.1, [0.2, 0.78, 0], '#e07a7a', { rot: [0, 0, -0.4] }),
      cy(0.03, 0.03, 0.34, [0.18, 0.28, 0.08], '#b98b5e'),
      cy(0.03, 0.03, 0.34, [-0.18, 0.28, 0.08], '#b98b5e'),
      cy(0.03, 0.03, 0.34, [0.18, 0.28, -0.08], '#b98b5e'),
      cy(0.03, 0.03, 0.34, [-0.18, 0.28, -0.08], '#b98b5e'),
      cp(0.03, 0.2, [-0.32, 0.55, 0], '#e07a7a', { rot: [0, 0, 1] })
    ])
  }),
  f({
    id: 'furniture_gramophone', name: 'Bloom Gramophone', rarity: 'epic', price: 0, stars: 30, sources: ['drop'],
    desc: 'Its horn opens like a morning glory and plays only cheerful records.',
    model: model([
      ...legs(0.5, 0.5, 0.55, 0.03, '#8a6247'),
      rb(0.5, 0.18, 0.5, [0, 0.64, 0], '#8a6247'),
      cy(0.2, 0.2, 0.02, [0, 0.74, 0], '#2f2a2a'),
      cy(0.015, 0.015, 0.35, [0.12, 0.9, -0.1], '#e8b54a', { rot: [0.3, 0, 0] }),
      cn(0.24, 0.42, [0.12, 1.15, 0.05], '#c3b1e1', { rot: [-2.2, 0, 0] }),
      sp(0.03, [0.12, 0.76, 0], '#e8b54a')
    ])
  }),

  /* ---- Catalog milestone rewards ---- */
  f({
    id: 'furniture_collector_cabinet', name: "Collector's Cabinet", rarity: 'rare', price: 0, stars: 0, sources: ['quest'],
    desc: 'Awarded for 10 discoveries. Glass doors show off your favorite finds.',
    model: model([
      rb(0.9, 1.5, 0.45, [0, 0.8, 0], '#b98b5e'),
      bx(0.76, 1.3, 0.02, [0, 0.8, 0.23], '#dff3fb', { opacity: 0.5 }),
      bx(0.76, 0.03, 0.38, [0, 0.55, 0], '#d9b38c'),
      bx(0.76, 0.03, 0.38, [0, 1.05, 0], '#d9b38c'),
      sp(0.08, [-0.15, 0.65, 0], '#ffd166'),
      ic(0.08, [0.18, 1.15, 0], '#a7d8f0'),
      cp(0.05, 0.08, [0.15, 0.66, 0], '#e76f6f')
    ])
  }),
  f({
    id: 'furniture_curio_display', name: 'Curio Display Case', rarity: 'epic', price: 0, stars: 0, sources: ['quest'],
    desc: 'Awarded for 25 discoveries. A rotating pedestal for your proudest piece.',
    model: model([
      cy(0.4, 0.45, 0.7, [0, 0.35, 0], '#f4efe4'),
      tr(0.4, 0.04, [0, 0.7, 0], '#e8b54a', { rot: [Math.PI / 2, 0, 0] }),
      cy(0.36, 0.36, 0.6, [0, 1.02, 0], '#dff3fb', { opacity: 0.45 }),
      dd(0.15, [0, 0.95, 0], '#f7a8c4', { emissive: '#f7a8c4' }),
      cn(0.38, 0.2, [0, 1.42, 0], '#e8b54a')
    ])
  }),
  f({
    id: 'furniture_grand_globe', name: 'Grand Archipelago Globe', rarity: 'epic', price: 0, stars: 0, sources: ['quest'],
    desc: 'Awarded for 50 discoveries. Every island you love, spinning in brass.',
    model: model([
      cy(0.25, 0.32, 0.08, [0, 0.04, 0], '#8a6247'),
      cy(0.05, 0.06, 0.7, [0, 0.42, 0], '#8a6247'),
      tr(0.36, 0.025, [0, 1.12, 0], '#e8b54a', { rot: [0, 0, 0.4] }),
      sp(0.32, [0, 1.12, 0], '#6cc3d5'),
      sp(0.1, [0.15, 1.25, 0.2], '#9bd77a'),
      sp(0.08, [-0.2, 1.05, 0.18], '#f7a8c4'),
      sp(0.07, [0.05, 0.95, -0.27], '#e3b97c')
    ])
  }),
  f({
    id: 'furniture_archivist_desk', name: "Archivist's Writing Desk", rarity: 'legendary', price: 0, stars: 0, sources: ['quest'],
    desc: 'Awarded for 100 discoveries. A desk with a drawer for every story you have lived.',
    model: model([
      rb(1.4, 0.08, 0.75, [0, 0.78, 0], '#6f4b3a'),
      rb(0.4, 0.74, 0.7, [0.48, 0.38, 0], '#8a6247'),
      rb(0.4, 0.74, 0.7, [-0.48, 0.38, 0], '#8a6247'),
      rb(1.3, 0.5, 0.2, [0, 1.07, -0.26], '#8a6247'),
      sp(0.03, [0.48, 0.55, 0.36], '#e8b54a'),
      sp(0.03, [-0.48, 0.55, 0.36], '#e8b54a'),
      bx(0.3, 0.02, 0.22, [0.1, 0.83, 0.1], '#fdf6e9'),
      cy(0.04, 0.05, 0.1, [-0.4, 0.87, 0.1], '#3b3a7a'),
      cn(0.01, 0.22, [-0.38, 1.0, 0.1], '#ffffff', { rot: [0, 0, -0.3] }),
      ic(0.07, [0.45, 1.4, -0.26], '#ffcf3f', { emissive: '#ffcf3f' })
    ], [2, 1])
  })
];
