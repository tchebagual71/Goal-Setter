/** Decor, plants, lighting, outdoor pieces and standing walls. OWNER: content agent. */
import type { ItemDef } from '../../core/types';
import {
  bench, bx, cn, cp, cy, dd, fence, floorLamp, ic, lanternPost, legs, mailbox, model, paperLantern, planter, pottedPlant, rb, rug, sapling,
  signpost, sp, tableLamp, tr, wallPanel
} from '../models';
import { placeable, type PlaceableArgs } from './make';

const decor = (a: PlaceableArgs): ItemDef => placeable('decor', a);
const plant = (a: PlaceableArgs): ItemDef => placeable('plant', a);
const light = (a: PlaceableArgs): ItemDef => placeable('lighting', a);
const outdoor = (a: PlaceableArgs): ItemDef => placeable('outdoor', a);
const wall = (a: PlaceableArgs): ItemDef => placeable('wall', a);

export const DECOR: ItemDef[] = [
  /* ================= decor ================= */
  decor({
    id: 'decor_book_stack', name: 'Wobbly Book Stack', rarity: 'common', price: 45, stars: 0, sources: ['shop', 'drop'],
    desc: 'Three books, one teacup, zero plans to tidy them. Charming chaos.',
    model: model([
      rb(0.45, 0.1, 0.32, [0, 0.05, 0], '#e76f6f'),
      rb(0.4, 0.09, 0.3, [0.02, 0.145, 0], '#6cc3d5', { rot: [0, 0.2, 0] }),
      rb(0.42, 0.1, 0.3, [-0.01, 0.24, 0], '#ffd166', { rot: [0, -0.15, 0] }),
      cy(0.06, 0.05, 0.08, [0.05, 0.33, 0], '#fdf6e9'),
      tr(0.03, 0.01, [0.12, 0.33, 0], '#fdf6e9')
    ])
  }),
  decor({
    id: 'decor_tea_set', name: 'Picnic Tea Set', rarity: 'common', price: 80, stars: 3, sources: ['shop', 'gift'],
    desc: 'A dotted teapot and two cups on a tiny tray table. Break time, officially.',
    model: model([
      ...legs(0.5, 0.5, 0.5, 0.025, '#d9b38c'),
      rb(0.55, 0.04, 0.55, [0, 0.52, 0], '#d9b38c'),
      sp(0.11, [0, 0.64, 0], '#9fd8f0'),
      cn(0.03, 0.1, [0.12, 0.66, 0], '#9fd8f0', { rot: [0, 0, -1.1] }),
      sp(0.025, [0, 0.76, 0], '#ffffff'),
      cy(0.04, 0.03, 0.05, [-0.17, 0.57, 0.1], '#fdf6e9'),
      cy(0.04, 0.03, 0.05, [0.15, 0.57, 0.15], '#fdf6e9')
    ])
  }),
  decor({
    id: 'decor_teddy_bear', name: 'Button Bear', rarity: 'uncommon', price: 0, stars: 0, sources: ['gift', 'level'],
    desc: 'A plush bear with one ear slightly floppier. Excellent listener.',
    model: model([
      sp(0.2, [0, 0.2, 0], '#d9a27a'),
      sp(0.15, [0, 0.47, 0], '#d9a27a'),
      sp(0.06, [0.11, 0.6, 0], '#d9a27a'),
      sp(0.06, [-0.11, 0.6, 0], '#d9a27a'),
      sp(0.06, [0, 0.44, 0.13], '#f4d6bd'),
      sp(0.07, [0.17, 0.28, 0.06], '#d9a27a'),
      sp(0.07, [-0.17, 0.28, 0.06], '#d9a27a'),
      sp(0.035, [0, 0.31, 0.17], '#e07a7a')
    ])
  }),
  decor({
    id: 'decor_fishbowl', name: 'Bubble Fishbowl', rarity: 'uncommon', price: 160, stars: 26, sources: ['shop'],
    desc: 'A round bowl on a stand with one very serious orange fish.',
    model: model([
      cy(0.04, 0.05, 0.6, [0, 0.3, 0], '#8fc9b8'),
      cy(0.16, 0.18, 0.04, [0, 0.62, 0], '#8fc9b8'),
      sp(0.22, [0, 0.82, 0], '#bfeaf5', { opacity: 0.55 }),
      sp(0.05, [0.03, 0.8, 0], '#f4a259', { scale: [1.4, 1, 0.7] }),
      cn(0.04, 0.05, [-0.06, 0.8, 0], '#f4a259', { rot: [0, 0, Math.PI / 2] }),
      sp(0.06, [0, 0.66, 0], '#6cb563', { scale: [1, 0.5, 1] })
    ])
  }),
  decor({
    id: 'decor_toy_sailboat', name: 'Pond Sailboat', rarity: 'common', price: 95, stars: 30, sources: ['shop', 'gift'],
    desc: 'A toy boat on a stand, ready for its maiden puddle voyage.',
    model: model([
      rb(0.3, 0.05, 0.2, [0, 0.025, 0], '#8a6247'),
      cy(0.02, 0.02, 0.15, [0, 0.1, 0], '#8a6247'),
      rb(0.45, 0.14, 0.16, [0, 0.22, 0], '#4f6d8f'),
      cy(0.012, 0.012, 0.5, [0, 0.52, 0], '#d9b38c'),
      cn(0.16, 0.4, [0.08, 0.52, 0], '#fdf6e9', { scale: [1, 1, 0.1] }),
      bx(0.08, 0.05, 0.005, [0, 0.79, 0], '#e76f6f')
    ])
  }),
  decor({
    id: 'decor_mushroom_cluster', name: 'Glowcap Cluster', rarity: 'uncommon', price: 140, stars: 46, sources: ['shop'],
    desc: 'Three little mushrooms that glow softly when the sun goes down.',
    model: model([
      cy(0.04, 0.05, 0.25, [0, 0.125, 0], '#f7ecd8'),
      sp(0.13, [0, 0.27, 0], '#7fd8c8', { scale: [1, 0.5, 1], emissive: '#4fc0b0' }),
      cy(0.03, 0.04, 0.16, [0.16, 0.08, 0.08], '#f7ecd8'),
      sp(0.09, [0.16, 0.17, 0.08], '#b9a7f0', { scale: [1, 0.5, 1], emissive: '#8f7ae0' }),
      cy(0.03, 0.03, 0.12, [-0.14, 0.06, 0.1], '#f7ecd8'),
      sp(0.07, [-0.14, 0.13, 0.1], '#f7a8c4', { scale: [1, 0.5, 1], emissive: '#e080b0' })
    ])
  }),
  decor({
    id: 'decor_pumpkin_pile', name: 'Harvest Pumpkin Pile', rarity: 'common', price: 110, stars: 12, sources: ['shop'], seasons: ['autumn'],
    desc: 'A cheerful heap of pumpkins. Autumn says hello.',
    model: model([
      sp(0.26, [0, 0.2, 0], '#f4a259', { scale: [1.2, 0.8, 1.2] }),
      cy(0.03, 0.03, 0.1, [0, 0.42, 0], '#6f8f4a'),
      sp(0.17, [0.32, 0.13, 0.15], '#f7c26b', { scale: [1.2, 0.8, 1.2] }),
      sp(0.15, [-0.3, 0.12, 0.12], '#e9965b', { scale: [1.2, 0.8, 1.2] }),
      sp(0.13, [0.05, 0.48, 0.05], '#f4efe4', { scale: [1.2, 0.8, 1.2] }),
      cn(0.06, 0.1, [-0.32, 0.27, 0.12], '#7fae6a', { rot: [0, 0, 0.6] })
    ])
  }),
  decor({
    id: 'decor_snowman', name: 'Button-Nose Snowman', rarity: 'uncommon', price: 150, stars: 0, sources: ['shop'], seasons: ['winter'],
    desc: 'Built with care, scarfed with love. Never melts on your island.',
    model: model([
      sp(0.35, [0, 0.32, 0], '#f7fbff'),
      sp(0.26, [0, 0.82, 0], '#f7fbff'),
      sp(0.19, [0, 1.18, 0], '#f7fbff'),
      cn(0.04, 0.16, [0, 1.18, 0.24], '#f4a259', { rot: [Math.PI / 2, 0, 0] }),
      tr(0.17, 0.05, [0, 1.02, 0], '#e07a7a', { rot: [Math.PI / 2, 0, 0] }),
      cy(0.14, 0.14, 0.03, [0, 1.35, 0], '#3d474d'),
      cy(0.1, 0.1, 0.18, [0, 1.44, 0], '#3d474d'),
      sp(0.03, [0, 0.9, 0.25], '#3d474d'),
      sp(0.03, [0, 0.75, 0.25], '#3d474d'),
      cy(0.015, 0.015, 0.4, [0.35, 0.9, 0], '#8a6247', { rot: [0, 0, -1] })
    ])
  }),
  decor({
    id: 'decor_sandcastle', name: 'Tidepool Sandcastle', rarity: 'common', price: 100, stars: 25, sources: ['shop'], seasons: ['summer'],
    desc: 'Four towers, one moat and a tiny flag of victory.',
    model: model([
      bx(0.8, 0.3, 0.8, [0, 0.15, 0], '#f3d9a4'),
      cy(0.12, 0.14, 0.5, [0.32, 0.25, 0.32], '#f3d9a4'),
      cy(0.12, 0.14, 0.5, [-0.32, 0.25, 0.32], '#f3d9a4'),
      cy(0.12, 0.14, 0.5, [0.32, 0.25, -0.32], '#f3d9a4'),
      cy(0.12, 0.14, 0.5, [-0.32, 0.25, -0.32], '#f3d9a4'),
      cy(0.16, 0.2, 0.5, [0, 0.55, 0], '#f7e2b0'),
      cn(0.17, 0.2, [0, 0.9, 0], '#f3d9a4'),
      cy(0.008, 0.008, 0.25, [0, 1.1, 0], '#8a6247'),
      bx(0.1, 0.06, 0.005, [0.05, 1.18, 0], '#5cc6c6'),
      sp(0.04, [0.2, 0.32, 0.4], '#ffc2a8')
    ])
  }),
  decor({
    id: 'decor_telescope', name: 'Brass Stargazer', rarity: 'rare', price: 520, stars: 90, sources: ['shop', 'drop'],
    desc: 'A tripod telescope for spotting comets, constellations and next week.',
    model: model([
      cy(0.015, 0.02, 1.0, [0.2, 0.45, 0], '#8a6247', { rot: [0, 0, 0.35] }),
      cy(0.015, 0.02, 1.0, [-0.1, 0.45, 0.17], '#8a6247', { rot: [0.35, 0, -0.2] }),
      cy(0.015, 0.02, 1.0, [-0.1, 0.45, -0.17], '#8a6247', { rot: [-0.35, 0, -0.2] }),
      sp(0.05, [0, 0.93, 0], '#e8b54a'),
      cy(0.07, 0.05, 0.8, [0.05, 1.08, 0], '#e8b54a', { rot: [0, 0, -1.0] }),
      cy(0.08, 0.08, 0.05, [0.38, 1.3, 0], '#4f6d8f', { rot: [0, 0, -1.0] })
    ])
  }),
  decor({
    id: 'decor_hourglass', name: 'Gentle Hourglass', rarity: 'uncommon', price: 180, stars: 40, sources: ['shop', 'drop'],
    desc: 'The sand falls slowly on purpose. There is always enough time.',
    model: model([
      cy(0.2, 0.2, 0.05, [0, 0.025, 0], '#8a6247'),
      cy(0.2, 0.2, 0.05, [0, 0.72, 0], '#8a6247'),
      cn(0.16, 0.3, [0, 0.52, 0], '#dff3fb', { rot: [Math.PI, 0, 0], opacity: 0.6 }),
      cn(0.16, 0.3, [0, 0.2, 0], '#dff3fb', { opacity: 0.6 }),
      cn(0.12, 0.12, [0, 0.12, 0], '#f7e2b0'),
      cy(0.015, 0.015, 0.7, [0.17, 0.37, 0], '#8a6247'),
      cy(0.015, 0.015, 0.7, [-0.17, 0.37, 0], '#8a6247')
    ])
  }),
  decor({
    id: 'decor_crystal_cluster', name: 'Wishing Crystal Cluster', rarity: 'epic', price: 0, stars: 20, sources: ['drop'],
    desc: 'A sparkly geode that hums when you finish something you were dreading.',
    model: model([
      dd(0.2, [0, 0.12, 0], '#9a8fd0', { scale: [1.4, 0.6, 1.2] }),
      cn(0.09, 0.5, [0, 0.38, 0], '#c3b1e1', { emissive: '#a08ae0' }),
      cn(0.07, 0.38, [0.13, 0.3, 0.05], '#a7d8f0', { rot: [0, 0, -0.35], emissive: '#7fc8ff' }),
      cn(0.06, 0.32, [-0.12, 0.27, 0.06], '#f7c6e8', { rot: [0, 0, 0.4], emissive: '#f7a8e0' }),
      cn(0.05, 0.25, [0.02, 0.24, -0.13], '#c3b1e1', { rot: [-0.45, 0, 0], emissive: '#a08ae0' })
    ])
  }),
  decor({
    id: 'decor_star_jar', name: 'Jar of Fallen Stars', rarity: 'legendary', price: 0, stars: 0, sources: ['drop'],
    desc: 'Tiny stars that dropped by to say: you are doing wonderfully.',
    model: model([
      cy(0.18, 0.18, 0.42, [0, 0.21, 0], '#dff3fb', { opacity: 0.45 }),
      cy(0.14, 0.14, 0.06, [0, 0.45, 0], '#e8b54a'),
      ic(0.05, [0.05, 0.12, 0.04], '#fff4b8', { emissive: '#ffe066' }),
      ic(0.05, [-0.06, 0.2, -0.03], '#fff4b8', { emissive: '#ffe066' }),
      ic(0.04, [0.04, 0.28, -0.05], '#f7c6e8', { emissive: '#f7a8e0' }),
      ic(0.045, [-0.03, 0.34, 0.05], '#a7d8f0', { emissive: '#7fc8ff' }),
      tr(0.1, 0.015, [0, 0.49, 0], '#e07a7a', { rot: [Math.PI / 2, 0, 0] })
    ])
  }),
  decor({
    id: 'decor_wind_chime', name: 'Seashell Wind Chime', rarity: 'uncommon', price: 170, stars: 34, sources: ['shop', 'gift'],
    desc: 'Shells and sea glass that tinkle whenever the breeze is proud of you.',
    model: model([
      cy(0.03, 0.04, 1.5, [0, 0.75, 0], '#dccfb8'),
      bx(0.5, 0.03, 0.03, [0.2, 1.48, 0], '#dccfb8'),
      tr(0.12, 0.012, [0.3, 1.38, 0], '#bfae94', { rot: [Math.PI / 2, 0, 0] }),
      cy(0.012, 0.012, 0.3, [0.22, 1.2, 0], '#9fdcd6'),
      cy(0.012, 0.012, 0.38, [0.3, 1.16, 0.05], '#ffc2a8'),
      cy(0.012, 0.012, 0.26, [0.38, 1.22, 0], '#e9fbff'),
      cn(0.05, 0.08, [0.3, 0.92, 0.05], '#ffd6c2', { rot: [Math.PI, 0, 0] })
    ])
  }),
  decor({
    id: 'decor_ice_sculpture', name: 'Frost Swan Sculpture', rarity: 'rare', price: 480, stars: 108, sources: ['shop'], seasons: ['winter'],
    desc: 'A glistening ice swan on a plinth. Somehow it never drips.',
    model: model([
      rb(0.6, 0.5, 0.6, [0, 0.25, 0], '#a9b7c2'),
      sp(0.22, [0, 0.68, 0], '#dff3fb', { scale: [1.3, 0.8, 0.9], opacity: 0.75 }),
      cp(0.05, 0.3, [0.15, 0.95, 0], '#dff3fb', { rot: [0, 0, -0.3], opacity: 0.75 }),
      sp(0.07, [0.22, 1.15, 0], '#dff3fb', { opacity: 0.75 }),
      cn(0.13, 0.3, [-0.2, 0.82, 0.12], '#e9f6ff', { rot: [0.3, 0, 1.0], opacity: 0.7 }),
      cn(0.13, 0.3, [-0.2, 0.82, -0.12], '#e9f6ff', { rot: [-0.3, 0, 1.0], opacity: 0.7 })
    ])
  }),
  decor({
    id: 'decor_clay_urns', name: 'Sunbaked Urn Trio', rarity: 'common', price: 130, stars: 142, sources: ['shop'],
    desc: 'Three painted clay urns, each with its own sunny mood.',
    model: model([
      sp(0.24, [0, 0.28, 0], '#d98b62', { scale: [1, 1.2, 1] }),
      cy(0.1, 0.14, 0.12, [0, 0.6, 0], '#d98b62'),
      sp(0.16, [0.3, 0.18, 0.15], '#e3b97c', { scale: [1, 1.1, 1] }),
      cy(0.07, 0.09, 0.08, [0.3, 0.38, 0.15], '#e3b97c'),
      sp(0.14, [-0.28, 0.16, 0.18], '#58b9c9', { scale: [1, 1.1, 1] }),
      tr(0.22, 0.02, [0, 0.3, 0], '#f3d3a1', { rot: [Math.PI / 2, 0, 0] })
    ])
  }),
  decor({
    id: 'decor_dream_catcher', name: 'Moonthread Hoop', rarity: 'rare', price: 560, stars: 192, sources: ['shop', 'gift'],
    desc: 'A woven hoop on a stand that catches worries and lets good dreams through.',
    model: model([
      cy(0.15, 0.18, 0.05, [0, 0.025, 0], '#9a8fd0'),
      cy(0.02, 0.02, 1.1, [0, 0.58, 0], '#9a8fd0'),
      tr(0.28, 0.025, [0, 1.3, 0], '#c3b1e1'),
      tr(0.14, 0.01, [0, 1.3, 0], '#f7c6e8'),
      ic(0.05, [0, 1.3, 0], '#ffcf3f', { emissive: '#ffcf3f' }),
      cy(0.008, 0.008, 0.3, [0.2, 0.92, 0], '#e9e3fb'),
      cy(0.008, 0.008, 0.3, [-0.2, 0.92, 0], '#e9e3fb'),
      sp(0.04, [0.2, 0.76, 0], '#9fd8f0'),
      sp(0.04, [-0.2, 0.76, 0], '#f7c6e8')
    ])
  }),

  /* ================= plants ================= */
  plant({
    id: 'plant_pocket_shrub', name: 'Pocket Shrub', rarity: 'common', price: 40, stars: 0, sources: ['starter', 'shop'],
    desc: 'A small round shrub in a terracotta pot. Low effort, high joy.',
    model: pottedPlant({ pot: '#d98b62', leaf: '#6fbf73', bloom: '#ffd166', kind: 'bush' })
  }),
  plant({
    id: 'plant_daisy_pot', name: 'Daisy Pot', rarity: 'common', price: 50, stars: 1, sources: ['shop', 'gift'],
    desc: 'Three white daisies that turn to face whoever just finished a task.',
    model: pottedPlant({ pot: '#8fc9e8', leaf: '#6fbf73', bloom: '#ffffff', kind: 'flower' })
  }),
  plant({
    id: 'plant_rose_pot', name: 'Blush Rose Pot', rarity: 'common', price: 70, stars: 10, sources: ['shop', 'gift'],
    desc: 'Soft pink roses that smell like a compliment.',
    model: pottedPlant({ pot: '#fdf6e9', leaf: '#5fae6a', bloom: '#f7a8c4', kind: 'flower', potRim: '#f28bb0' })
  }),
  plant({
    id: 'plant_leafy_tower', name: 'Leafy Tower', rarity: 'uncommon', price: 120, stars: 5, sources: ['shop'],
    desc: 'A tall indoor plant that grows a little every time you do.',
    model: pottedPlant({ pot: '#f4efe4', leaf: '#5fae6a', kind: 'tall', potRim: '#b9b2a6' })
  }),
  plant({
    id: 'plant_curly_fern', name: 'Curly Fern', rarity: 'common', price: 65, stars: 45, sources: ['shop'],
    desc: 'A shade-loving fern with fronds that wave hello.',
    model: pottedPlant({ pot: '#8a6247', leaf: '#4f9e5a', bloom: '#6cb563', kind: 'fern' })
  }),
  plant({
    id: 'plant_cactus_pot', name: 'Prickle Pal Cactus', rarity: 'common', price: 60, stars: 140, sources: ['shop', 'gift'],
    desc: 'A small cactus with a pink flower on top. Hugs not recommended.',
    model: pottedPlant({ pot: '#d98b62', leaf: '#7fae6a', bloom: '#f7a8c4', kind: 'cactus' })
  }),
  plant({
    id: 'plant_succulent_bowl', name: 'Rosette Succulent', rarity: 'common', price: 55, stars: 20, sources: ['shop'],
    desc: 'A plump little rosette that forgives forgotten watering.',
    model: pottedPlant({ pot: '#c3b1e1', leaf: '#8fc9a8', bloom: '#f7c6e8', kind: 'succulent' })
  }),
  plant({
    id: 'plant_bonsai', name: 'Patient Bonsai', rarity: 'rare', price: 360, stars: 60, sources: ['shop', 'drop'],
    desc: 'A tiny tree that teaches that small, steady snips add up.',
    model: pottedPlant({ pot: '#4f6d8f', leaf: '#6daf5c', bloom: '#8fd17e', kind: 'bonsai' })
  }),
  plant({
    id: 'plant_tulip_box', name: 'Tulip Window Box', rarity: 'uncommon', price: 110, stars: 8, sources: ['shop'], seasons: ['spring'],
    desc: 'Red, yellow and pink tulips lined up like a cheer squad.',
    model: model([
      rb(0.7, 0.24, 0.3, [0, 0.12, 0], '#f4efe4'),
      cy(0.012, 0.012, 0.3, [-0.2, 0.38, 0], '#5fae6a'),
      cy(0.012, 0.012, 0.34, [0, 0.4, 0], '#5fae6a'),
      cy(0.012, 0.012, 0.3, [0.2, 0.38, 0], '#5fae6a'),
      cp(0.06, 0.06, [-0.2, 0.56, 0], '#e76f6f'),
      cp(0.06, 0.06, [0, 0.6, 0], '#ffd166'),
      cp(0.06, 0.06, [0.2, 0.56, 0], '#f7a8c4')
    ])
  }),
  plant({
    id: 'plant_sunflower_pot', name: 'Grinning Sunflower', rarity: 'uncommon', price: 120, stars: 15, sources: ['shop'], seasons: ['summer'],
    desc: 'Taller than you and twice as sunny. Follows you around the yard.',
    model: model([
      cy(0.22, 0.17, 0.34, [0, 0.17, 0], '#d98b62'),
      cy(0.025, 0.03, 1.2, [0, 0.9, 0], '#6f9f4a'),
      cn(0.1, 0.25, [0.12, 0.8, 0], '#6fbf73', { rot: [0, 0, -1.2] }),
      cy(0.3, 0.3, 0.04, [0, 1.55, 0.03], '#ffd166', { rot: [Math.PI / 2 - 0.3, 0, 0] }),
      cy(0.15, 0.15, 0.06, [0, 1.55, 0.06], '#8a6247', { rot: [Math.PI / 2 - 0.3, 0, 0] })
    ])
  }),
  plant({
    id: 'plant_blossom_sapling', name: 'Cherry Blossom Sapling', rarity: 'uncommon', price: 200, stars: 10, sources: ['shop'], seasons: ['spring'],
    desc: 'A young blossom tree that scatters petals like confetti.',
    model: sapling({ trunk: '#8a6247', leaf: '#f9c6d8', accent: '#f7a8c4', shape: 'blossom' })
  }),
  plant({
    id: 'plant_apple_sapling', name: 'Rosy Apple Sapling', rarity: 'common', price: 150, stars: 11, sources: ['shop'],
    desc: 'A little apple tree with a few shiny red apples. An apple a day!',
    model: sapling({ trunk: '#8a6247', leaf: '#8cc97a', accent: '#e76f6f', shape: 'round' })
  }),
  plant({
    id: 'plant_pine_sapling', name: 'Snowcap Pine', rarity: 'common', price: 140, stars: 100, sources: ['shop'],
    desc: 'A small evergreen with a frosty tip. Looks great with fairy lights.',
    model: sapling({ trunk: '#6f4b3a', leaf: '#5f9e8a', accent: '#f4f7fb', shape: 'cone' })
  }),
  plant({
    id: 'plant_maple_sapling', name: 'Ember Maple Sapling', rarity: 'uncommon', price: 190, stars: 50, sources: ['shop'], seasons: ['autumn'],
    desc: 'Its leaves turn the warmest red when the air turns crisp.',
    model: sapling({ trunk: '#8a6247', leaf: '#f28b6b', accent: '#ffb43b', shape: 'round' })
  }),
  plant({
    id: 'plant_palm_sapling', name: 'Breezy Palm', rarity: 'uncommon', price: 210, stars: 27, sources: ['shop'],
    desc: 'A short palm with coconuts. Instant vacation, no packing required.',
    model: sapling({ trunk: '#c9a37a', leaf: '#5fb86a', accent: '#8a6247', shape: 'palm' })
  }),
  plant({
    id: 'plant_frost_berry_bush', name: 'Frostberry Bush', rarity: 'uncommon', price: 170, stars: 102, sources: ['shop', 'gift'],
    desc: 'Berries that sparkle like frost. Too pretty to eat (almost).',
    model: pottedPlant({ pot: '#a9b7c2', leaf: '#7fb7a3', bloom: '#c3b1e1', kind: 'bush' })
  }),
  plant({
    id: 'plant_crystal_sprout', name: 'Crystal Sprout', rarity: 'epic', price: 780, stars: 196, sources: ['shop', 'drop'],
    desc: 'A plant with leaves of living glass that chime in the wind.',
    model: model([
      cy(0.2, 0.15, 0.32, [0, 0.16, 0], '#9a8fd0'),
      cn(0.07, 0.5, [0, 0.55, 0], '#a7d8f0', { emissive: '#7fc8ff', opacity: 0.85 }),
      cn(0.06, 0.4, [0.12, 0.48, 0.05], '#f7c6e8', { rot: [0, 0, -0.4], emissive: '#f7a8e0', opacity: 0.85 }),
      cn(0.06, 0.38, [-0.12, 0.47, -0.04], '#c3b1e1', { rot: [0, 0, 0.4], emissive: '#a08ae0', opacity: 0.85 }),
      ic(0.05, [0, 0.84, 0], '#ffcf3f', { emissive: '#ffcf3f' })
    ])
  }),

  /* ================= lighting ================= */
  light({
    id: 'lighting_meadow_floor_lamp', name: 'Meadow Floor Lamp', rarity: 'common', price: 110, stars: 4, sources: ['shop'],
    desc: 'A tall lamp with a buttercup shade for golden evening glow.',
    model: floorLamp({ shade: '#ffe3a3', pole: '#8a6247', glow: '#fff1b8' })
  }),
  light({
    id: 'lighting_reading_lamp', name: 'Nook Reading Lamp', rarity: 'common', price: 95, stars: 9, sources: ['shop'],
    desc: 'A side table with a little lamp. Ideal for one more chapter.',
    model: tableLamp({ base: '#8fc9b8', shade: '#fdf6e9', glow: '#fff1b8', table: '#d9b38c' })
  }),
  light({
    id: 'lighting_garden_lantern', name: 'Garden Lantern Post', rarity: 'common', price: 120, stars: 3, sources: ['shop'],
    desc: 'Lights the path home after a productive day.',
    model: lanternPost({ post: '#4a5a62', cage: '#fff6d8', glow: '#ffe08a' })
  }),
  light({
    id: 'lighting_paper_lantern', name: 'Harbor Paper Lantern', rarity: 'uncommon', price: 160, stars: 70, sources: ['shop'],
    desc: 'A round paper lantern that glows like a little festival.',
    model: paperLantern({ paper: '#ffb43b', trim: '#d65f5f', glow: '#ffcf70', stand: '#5c4a3a' })
  }),
  light({
    id: 'lighting_rose_lantern', name: 'Petal Paper Lantern', rarity: 'uncommon', price: 160, stars: 72, sources: ['shop'], seasons: ['spring', 'summer'],
    desc: 'A pink lantern that glows like a blossom at dusk.',
    model: paperLantern({ paper: '#f7a8c4', trim: '#fdf6e9', glow: '#ffc2dc', stand: '#8a6247' })
  }),
  light({
    id: 'lighting_firefly_jar', name: 'Firefly Jar', rarity: 'uncommon', price: 0, stars: 0, sources: ['drop', 'gift', 'level'],
    desc: 'A jar of friendly glimmers (they visit, then fly home at dawn).',
    model: model([
      cy(0.15, 0.15, 0.36, [0, 0.18, 0], '#dff3fb', { opacity: 0.45 }),
      cy(0.12, 0.12, 0.05, [0, 0.38, 0], '#8a6247'),
      sp(0.03, [0.05, 0.12, 0.03], '#fff4b8', { emissive: '#ffe066' }),
      sp(0.03, [-0.05, 0.2, -0.04], '#e9ffb8', { emissive: '#c8ff66' }),
      sp(0.03, [0.03, 0.27, -0.03], '#fff4b8', { emissive: '#ffe066' }),
      tr(0.08, 0.012, [0, 0.45, 0], '#bfae94')
    ])
  }),
  light({
    id: 'lighting_campfire', name: 'Crackle Campfire', rarity: 'uncommon', price: 230, stars: 22, sources: ['shop'],
    desc: 'Stones, logs and a warm flicker for story time.',
    model: model([
      dd(0.1, [0.32, 0.06, 0], '#a9a39b'),
      dd(0.1, [-0.32, 0.06, 0], '#b9b2a6'),
      dd(0.1, [0, 0.06, 0.32], '#a9a39b'),
      dd(0.1, [0, 0.06, -0.32], '#b9b2a6'),
      cy(0.05, 0.05, 0.5, [0, 0.08, 0], '#8a6247', { rot: [0, 0.6, Math.PI / 2] }),
      cy(0.05, 0.05, 0.5, [0, 0.12, 0], '#6f4b3a', { rot: [0, -0.6, Math.PI / 2] }),
      cn(0.17, 0.4, [0, 0.3, 0], '#ffb43b', { emissive: '#ff9a2e', opacity: 0.9 }),
      cn(0.09, 0.26, [0.02, 0.32, 0.02], '#fff1b8', { emissive: '#ffe08a' })
    ])
  }),
  light({
    id: 'lighting_ice_lantern', name: 'Icicle Lantern', rarity: 'rare', price: 340, stars: 104, sources: ['shop'], seasons: ['winter'],
    desc: 'A lantern carved from blue ice with a cozy candle inside.',
    model: model([
      rb(0.4, 0.06, 0.4, [0, 0.03, 0], '#a9b7c2'),
      rb(0.34, 0.5, 0.34, [0, 0.31, 0], '#dff3fb', { opacity: 0.65 }),
      cy(0.06, 0.06, 0.12, [0, 0.12, 0], '#fdf6e9'),
      sp(0.06, [0, 0.24, 0], '#fff1b8', { emissive: '#ffd66b' }),
      cn(0.25, 0.22, [0, 0.67, 0], '#e9f6ff', { opacity: 0.8 })
    ])
  }),
  light({
    id: 'lighting_crystal_lamp', name: 'Prism Crystal Lamp', rarity: 'epic', price: 760, stars: 194, sources: ['shop'],
    desc: 'A floating crystal that throws soft rainbows across the room.',
    model: model([
      cy(0.2, 0.24, 0.08, [0, 0.04, 0], '#9a8fd0'),
      cy(0.03, 0.04, 0.7, [0, 0.43, 0], '#c3b1e1'),
      tr(0.14, 0.02, [0, 0.82, 0], '#ffcf3f', { rot: [Math.PI / 2, 0, 0] }),
      ic(0.18, [0, 1.05, 0], '#a7d8f0', { emissive: '#8fd0ff', opacity: 0.9 }),
      ic(0.06, [0.2, 1.25, 0], '#f7c6e8', { emissive: '#f7a8e0' })
    ])
  }),
  light({
    id: 'lighting_candle_cluster', name: 'Cozy Candle Cluster', rarity: 'common', price: 75, stars: 16, sources: ['shop', 'gift'],
    desc: 'Three chubby candles of different heights. Instant calm.',
    model: model([
      cy(0.25, 0.25, 0.04, [0, 0.02, 0], '#d9b38c'),
      cy(0.07, 0.07, 0.3, [0, 0.19, 0], '#fdf6e9'),
      cy(0.06, 0.06, 0.2, [0.13, 0.14, 0.05], '#f9c6d8'),
      cy(0.06, 0.06, 0.15, [-0.11, 0.115, 0.07], '#c3e3ea'),
      sp(0.03, [0, 0.37, 0], '#ffd66b', { emissive: '#ffb43b', scale: [1, 1.6, 1] }),
      sp(0.025, [0.13, 0.27, 0.05], '#ffd66b', { emissive: '#ffb43b', scale: [1, 1.6, 1] }),
      sp(0.025, [-0.11, 0.21, 0.07], '#ffd66b', { emissive: '#ffb43b', scale: [1, 1.6, 1] })
    ])
  }),
  light({
    id: 'lighting_mesa_brazier', name: 'Sunstone Brazier', rarity: 'rare', price: 420, stars: 146, sources: ['shop'],
    desc: 'A clay bowl of glowing sunstones. Warm as a desert evening.',
    model: model([
      cy(0.08, 0.12, 0.5, [0, 0.25, 0], '#c97b5a'),
      cy(0.34, 0.18, 0.22, [0, 0.6, 0], '#d98b62'),
      tr(0.33, 0.03, [0, 0.71, 0], '#f3d3a1', { rot: [Math.PI / 2, 0, 0] }),
      dd(0.1, [0.1, 0.74, 0], '#ffb43b', { emissive: '#ff9a2e' }),
      dd(0.09, [-0.1, 0.74, 0.05], '#ffcf70', { emissive: '#ffb43b' }),
      dd(0.08, [0, 0.76, -0.12], '#f28b6b', { emissive: '#ff7a4a' })
    ])
  }),

  /* ================= outdoor ================= */
  outdoor({
    id: 'outdoor_picket_fence', name: 'White Picket Fence', rarity: 'common', price: 40, stars: 0, sources: ['shop'],
    desc: 'One tidy section of classic fence. Collect the set!',
    model: fence({ color: '#fbfbf5', picket: true })
  }),
  outdoor({
    id: 'outdoor_rustic_fence', name: 'Rustic Rail Fence', rarity: 'common', price: 45, stars: 2, sources: ['shop'],
    desc: 'Split rails with round caps. Rustic, reliable, ridiculously cute.',
    model: fence({ color: '#b98b5e', cap: '#8a6247' })
  }),
  outdoor({
    id: 'outdoor_bamboo_fence', name: 'Lacquer Rail Fence', rarity: 'common', price: 60, stars: 71, sources: ['shop'],
    desc: 'A red-lacquered harbor fence with golden caps.',
    model: fence({ color: '#d65f5f', cap: '#e8b54a' })
  }),
  outdoor({
    id: 'outdoor_park_bench', name: 'Park Bench', rarity: 'common', price: 140, stars: 3, sources: ['shop'],
    desc: 'A bench for sitting, waving, and admiring how far you have come.',
    model: bench({ wood: '#c99a6b', frame: '#4a5a62' })
  }),
  outdoor({
    id: 'outdoor_blossom_bench', name: 'Blossom Bench', rarity: 'uncommon', price: 220, stars: 13, sources: ['shop'],
    desc: 'A long pink bench under which petals like to gather.',
    model: bench({ wood: '#f9c6d8', frame: '#e8a3a0', long: true })
  }),
  outdoor({
    id: 'outdoor_mailbox', name: 'Cheery Mailbox', rarity: 'common', price: 90, stars: 1, sources: ['shop'],
    desc: 'The flag goes up whenever good news is on the way.',
    model: mailbox({ box: '#6cc3d5', post: '#8a6247', flag: '#e76f6f' })
  }),
  outdoor({
    id: 'outdoor_signpost', name: 'Wayfinder Signpost', rarity: 'common', price: 80, stars: 5, sources: ['shop'],
    desc: 'Points to "Here", "There" and "Snacks". All valid destinations.',
    model: signpost({ wood: '#8a6247', sign: '#e8d3a8', arrows: 3 })
  }),
  outdoor({
    id: 'outdoor_flower_planter', name: 'Long Flower Planter', rarity: 'common', price: 130, stars: 7, sources: ['shop'],
    desc: 'A long box of blooms. Brightens every path it lines.',
    model: planter({ box: '#b98b5e', soil: '#6f4b3a', leaf: '#6fbf73', bloom: '#f7a8c4' })
  }),
  outdoor({
    id: 'outdoor_tiered_fountain', name: 'Tiered Fountain', rarity: 'rare', price: 620, stars: 35, sources: ['shop'],
    desc: 'Two stone tiers of burbling water. Coins welcome, wishes optional.',
    model: model([
      cy(0.85, 0.9, 0.35, [0, 0.175, 0], '#d9d2c5'),
      cy(0.75, 0.75, 0.05, [0, 0.33, 0], '#7cc6dc', { opacity: 0.85 }),
      cy(0.12, 0.15, 0.6, [0, 0.6, 0], '#d9d2c5'),
      cy(0.45, 0.25, 0.15, [0, 0.95, 0], '#d9d2c5'),
      cy(0.4, 0.4, 0.04, [0, 1.02, 0], '#7cc6dc', { opacity: 0.85 }),
      cy(0.06, 0.08, 0.35, [0, 1.2, 0], '#d9d2c5'),
      sp(0.1, [0, 1.42, 0], '#bfeaf5', { opacity: 0.8 }),
      tr(0.85, 0.06, [0, 0.35, 0], '#c9c0b0', { rot: [Math.PI / 2, 0, 0] })
    ], [2, 2])
  }),
  outdoor({
    id: 'outdoor_hammock', name: 'Two-Palm Hammock', rarity: 'rare', price: 540, stars: 29, sources: ['shop'], seasons: ['spring', 'summer', 'autumn'],
    desc: 'A striped hammock strung between two posts. Nap mode: on.',
    model: model([
      cy(0.07, 0.09, 1.6, [0.9, 0.8, 0], '#c9a37a'),
      cy(0.07, 0.09, 1.6, [-0.9, 0.8, 0], '#c9a37a'),
      sp(0.18, [0.9, 1.65, 0], '#5fb86a', { scale: [1.4, 0.6, 1.4] }),
      sp(0.18, [-0.9, 1.65, 0], '#5fb86a', { scale: [1.4, 0.6, 1.4] }),
      cy(0.3, 0.3, 1.4, [0, 0.75, 0], '#5cc6c6', { rot: [0, 0, Math.PI / 2], scale: [0.35, 1, 1] }),
      cy(0.012, 0.012, 0.35, [0.78, 1.0, 0], '#e8d3a8', { rot: [0, 0, 1.0] }),
      cy(0.012, 0.012, 0.35, [-0.78, 1.0, 0], '#e8d3a8', { rot: [0, 0, -1.0] })
    ], [2, 1])
  }),
  outdoor({
    id: 'outdoor_tree_swing', name: 'Frame Swing', rarity: 'uncommon', price: 300, stars: 17, sources: ['shop'],
    desc: 'A wooden swing frame. Swinging is mandatory, giggling encouraged.',
    model: model([
      cy(0.05, 0.05, 1.9, [0.7, 0.9, 0.3], '#b98b5e', { rot: [-0.3, 0, 0] }),
      cy(0.05, 0.05, 1.9, [0.7, 0.9, -0.3], '#b98b5e', { rot: [0.3, 0, 0] }),
      cy(0.05, 0.05, 1.9, [-0.7, 0.9, 0.3], '#b98b5e', { rot: [-0.3, 0, 0] }),
      cy(0.05, 0.05, 1.9, [-0.7, 0.9, -0.3], '#b98b5e', { rot: [0.3, 0, 0] }),
      cy(0.05, 0.05, 1.5, [0, 1.8, 0], '#8a6247', { rot: [0, 0, Math.PI / 2] }),
      cy(0.01, 0.01, 1.3, [0.2, 1.15, 0], '#e8d3a8'),
      cy(0.01, 0.01, 1.3, [-0.2, 1.15, 0], '#e8d3a8'),
      rb(0.5, 0.05, 0.22, [0, 0.5, 0], '#e76f6f')
    ], [2, 1])
  }),
  outdoor({
    id: 'outdoor_stone_well', name: 'Wishing Well', rarity: 'rare', price: 580, stars: 52, sources: ['shop'],
    desc: 'A mossy stone well with a little roof. Wishes echo back as encouragement.',
    model: model([
      cy(0.55, 0.6, 0.6, [0, 0.3, 0], '#a9a39b'),
      cy(0.45, 0.45, 0.05, [0, 0.58, 0], '#5fb3c4'),
      tr(0.55, 0.06, [0, 0.6, 0], '#7fc06a', { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.6] }),
      cy(0.04, 0.04, 1.0, [0.5, 1.05, 0], '#8a6247'),
      cy(0.04, 0.04, 1.0, [-0.5, 1.05, 0], '#8a6247'),
      cn(0.8, 0.45, [0, 1.75, 0], '#d65f5f', { rot: [0, Math.PI / 4, 0] }),
      cy(0.04, 0.04, 1.0, [0, 1.35, 0], '#8a6247', { rot: [0, 0, Math.PI / 2] }),
      cy(0.08, 0.07, 0.14, [0, 1.05, 0], '#b98b5e')
    ], [2, 2])
  }),
  outdoor({
    id: 'outdoor_birdbath', name: 'Songbird Bath', rarity: 'uncommon', price: 190, stars: 19, sources: ['shop'],
    desc: 'A shallow stone basin where birds gossip about your good habits.',
    model: model([
      cy(0.22, 0.26, 0.08, [0, 0.04, 0], '#d9d2c5'),
      cy(0.08, 0.1, 0.7, [0, 0.43, 0], '#d9d2c5'),
      cy(0.38, 0.18, 0.12, [0, 0.82, 0], '#d9d2c5'),
      cy(0.33, 0.33, 0.02, [0, 0.88, 0], '#7cc6dc'),
      sp(0.06, [0.24, 0.94, 0], '#8fc9e8'),
      cn(0.025, 0.05, [0.31, 0.95, 0], '#ffb43b', { rot: [0, 0, -Math.PI / 2] })
    ])
  }),
  outdoor({
    id: 'outdoor_beach_umbrella', name: 'Striped Beach Umbrella', rarity: 'uncommon', price: 180, stars: 25, sources: ['shop'], seasons: ['summer'],
    desc: 'Shade, stripes and a towel. Summer approved.',
    model: model([
      cy(0.025, 0.025, 1.9, [0, 0.95, 0], '#f4efe4'),
      cn(0.95, 0.35, [0, 1.85, 0], '#5cc6c6'),
      cn(0.6, 0.23, [0, 1.92, 0], '#fdf6e9'),
      sp(0.05, [0, 2.05, 0], '#e76f6f'),
      bx(0.6, 0.015, 1.1, [0.25, 0.01, 0.2], '#ffd166')
    ], [2, 2])
  }),
  outdoor({
    id: 'outdoor_lifebuoy_post', name: 'Lifebuoy Post', rarity: 'common', price: 100, stars: 74, sources: ['shop'],
    desc: 'A red-and-white ring on a post. Safety is always in style.',
    model: model([
      cy(0.06, 0.07, 1.4, [0, 0.7, 0], '#8a6247'),
      tr(0.24, 0.07, [0, 1.0, 0.1], '#e76f6f'),
      tr(0.24, 0.072, [0, 1.0, 0.1], '#fdf6e9', { scale: [1, 1, 0.5], rot: [0, 0, Math.PI / 4] }),
      cy(0.1, 0.06, 0.08, [0, 1.42, 0], '#5c4a3a')
    ])
  }),
  outdoor({
    id: 'outdoor_anchor', name: 'Harbor Anchor', rarity: 'uncommon', price: 260, stars: 78, sources: ['shop'],
    desc: 'A big, proud anchor planted in the ground. Keeps you grounded.',
    model: model([
      cy(0.06, 0.06, 1.2, [0, 0.7, 0], '#5c6b73'),
      tr(0.12, 0.04, [0, 1.38, 0], '#5c6b73'),
      bx(0.6, 0.08, 0.08, [0, 1.1, 0], '#5c6b73'),
      tr(0.4, 0.06, [0, 0.45, 0], '#5c6b73', { rot: [0, 0, Math.PI], scale: [1, 0.8, 1] }),
      cn(0.09, 0.16, [0.4, 0.5, 0], '#5c6b73'),
      cn(0.09, 0.16, [-0.4, 0.5, 0], '#5c6b73'),
      rb(0.5, 0.06, 0.4, [0, 0.03, 0], '#a9a39b')
    ])
  }),
  outdoor({
    id: 'outdoor_snow_sled', name: 'Red Runner Sled', rarity: 'uncommon', price: 200, stars: 101, sources: ['shop'], seasons: ['winter'],
    desc: 'A classic sled leaning on the snow. Whee is implied.',
    model: model([
      rb(0.45, 0.05, 1.0, [0, 0.2, 0], '#c95f5f'),
      bx(0.04, 0.05, 1.1, [0.18, 0.06, 0], '#e8b54a'),
      bx(0.04, 0.05, 1.1, [-0.18, 0.06, 0], '#e8b54a'),
      cy(0.02, 0.02, 0.16, [0.18, 0.13, 0.3], '#e8b54a'),
      cy(0.02, 0.02, 0.16, [-0.18, 0.13, 0.3], '#e8b54a'),
      cy(0.02, 0.02, 0.16, [0.18, 0.13, -0.3], '#e8b54a'),
      cy(0.02, 0.02, 0.16, [-0.18, 0.13, -0.3], '#e8b54a'),
      tr(0.12, 0.02, [0, 0.08, 0.55], '#e8b54a', { rot: [0, Math.PI / 2, 0] })
    ])
  }),
  outdoor({
    id: 'outdoor_sundial', name: 'Sunbeam Sundial', rarity: 'rare', price: 440, stars: 144, sources: ['shop'],
    desc: 'Tells the time in shadows and reminds you there is a time for rest.',
    model: model([
      cy(0.3, 0.35, 0.1, [0, 0.05, 0], '#c97b5a'),
      cy(0.15, 0.2, 0.7, [0, 0.45, 0], '#e3b97c'),
      cy(0.35, 0.35, 0.06, [0, 0.83, 0], '#f3d3a1'),
      cn(0.2, 0.3, [0, 0.98, 0], '#e8b54a', { scale: [0.1, 1, 1] }),
      sp(0.04, [0.25, 0.87, 0], '#c97b5a'),
      sp(0.04, [-0.25, 0.87, 0], '#c97b5a')
    ])
  }),
  outdoor({
    id: 'outdoor_moon_gate', name: 'Moon Gate Arbor', rarity: 'epic', price: 900, stars: 198, sources: ['shop'],
    desc: 'A round garden gate draped in glowing vines. Step through and feel lighter.',
    model: model([
      tr(0.9, 0.12, [0, 1.0, 0], '#b9b4e8'),
      rb(0.3, 0.12, 0.4, [0.75, 0.06, 0], '#9a8fd0'),
      rb(0.3, 0.12, 0.4, [-0.75, 0.06, 0], '#9a8fd0'),
      sp(0.07, [0.62, 1.62, 0.1], '#f7c6e8', { emissive: '#f7a8e0' }),
      sp(0.07, [-0.6, 1.64, 0.1], '#9fd8f0', { emissive: '#7fc8ff' }),
      sp(0.06, [0, 1.9, 0.1], '#ffcf3f', { emissive: '#ffcf3f' }),
      sp(0.06, [0.88, 0.9, 0.1], '#c3e3b0', { emissive: '#a0e080' }),
      sp(0.06, [-0.88, 0.8, 0.1], '#f7c6e8', { emissive: '#f7a8e0' })
    ], [2, 1])
  }),
  outdoor({
    id: 'outdoor_scarecrow', name: 'Friendly Scarecrow', rarity: 'uncommon', price: 210, stars: 14, sources: ['shop'], seasons: ['autumn'],
    desc: 'He has never scared anyone. The crows bring him snacks.',
    model: model([
      cy(0.04, 0.04, 1.7, [0, 0.85, 0], '#8a6247'),
      cy(0.035, 0.035, 1.1, [0, 1.25, 0], '#8a6247', { rot: [0, 0, Math.PI / 2] }),
      rb(0.5, 0.5, 0.22, [0, 1.1, 0], '#8fc9e8'),
      sp(0.2, [0, 1.58, 0], '#f2dcae'),
      cy(0.3, 0.3, 0.03, [0, 1.74, 0], '#e3b97c'),
      cn(0.16, 0.2, [0, 1.84, 0], '#e3b97c'),
      cn(0.06, 0.18, [0.6, 1.2, 0], '#f2dcae', { rot: [0, 0, Math.PI / 2] }),
      cn(0.06, 0.18, [-0.6, 1.2, 0], '#f2dcae', { rot: [0, 0, -Math.PI / 2] }),
      rb(0.12, 0.12, 0.02, [0.1, 1.0, 0.12], '#e76f6f')
    ])
  }),
  outdoor({
    id: 'outdoor_wheelbarrow', name: 'Garden Wheelbarrow', rarity: 'common', price: 120, stars: 6, sources: ['shop'],
    desc: 'Full of flowers, light as a feather, ready for the next project.',
    model: model([
      rb(0.55, 0.3, 0.8, [0, 0.45, 0], '#8fd17e'),
      cy(0.15, 0.15, 0.06, [0, 0.18, 0.5], '#4a5a62', { rot: [0, 0, Math.PI / 2] }),
      cy(0.02, 0.02, 0.8, [0.2, 0.4, -0.45], '#8a6247', { rot: [1.3, 0, 0] }),
      cy(0.02, 0.02, 0.8, [-0.2, 0.4, -0.45], '#8a6247', { rot: [1.3, 0, 0] }),
      sp(0.12, [0.1, 0.64, 0.1], '#f7a8c4'),
      sp(0.11, [-0.12, 0.64, -0.1], '#ffd166')
    ])
  }),
  outdoor({
    id: 'outdoor_cactus_garden', name: 'Desert Rock Garden', rarity: 'uncommon', price: 240, stars: 148, sources: ['shop'],
    desc: 'Two cacti, three rocks and one very relaxed lizard-shaped stone.',
    model: model([
      cy(0.8, 0.85, 0.06, [0, 0.03, 0], '#f3d3a1'),
      cp(0.13, 0.6, [0.25, 0.45, 0], '#7fae6a'),
      cp(0.06, 0.2, [0.42, 0.55, 0], '#7fae6a', { rot: [0, 0, 0.6] }),
      cp(0.1, 0.3, [-0.3, 0.3, 0.2], '#a6c46b'),
      sp(0.05, [-0.3, 0.55, 0.2], '#f28b6b'),
      dd(0.14, [-0.2, 0.1, -0.35], '#c97b5a'),
      dd(0.1, [0.4, 0.08, -0.35], '#d98b62')
    ], [2, 2])
  }),

  /* ================= walls & screens ================= */
  wall({
    id: 'wall_garden_trellis', name: 'Rose Trellis Wall', rarity: 'common', price: 90, stars: 2, sources: ['shop'],
    desc: 'A lattice panel with climbing roses. Privacy, but make it pretty.',
    model: model([
      bx(1, 1.5, 0.06, [0, 0.8, 0], '#f4efe4', { opacity: 0.95 }),
      bx(0.06, 1.5, 0.08, [0.47, 0.8, 0], '#e8d3a8'),
      bx(0.06, 1.5, 0.08, [-0.47, 0.8, 0], '#e8d3a8'),
      sp(0.16, [0.2, 1.2, 0.06], '#6fbf73'),
      sp(0.14, [-0.25, 0.7, 0.06], '#6fbf73'),
      sp(0.06, [0.25, 1.3, 0.15], '#f28bb0'),
      sp(0.06, [-0.2, 0.8, 0.15], '#f28bb0'),
      sp(0.06, [0.05, 1.1, 0.12], '#f7a8c4')
    ])
  }),
  wall({
    id: 'wall_notice_board', name: 'Village Notice Board', rarity: 'common', price: 110, stars: 0, sources: ['shop'],
    desc: 'Pin up your goals, doodles and gold stars for all to see.',
    model: model([
      ...wallPanel({ frame: '#8a6247', face: '#d9b38c', accent: '#ffd166', w: 1.2, h: 1.2 }).parts,
      bx(0.25, 0.3, 0.02, [-0.3, 0.75, 0.07], '#fdf6e9'),
      bx(0.25, 0.2, 0.02, [0.3, 0.55, 0.07], '#f7a8c4'),
      cn(0.6, 0.3, [0, 1.4, 0], '#6f4b3a', { scale: [1.1, 1, 0.3] })
    ])
  }),
  wall({
    id: 'wall_hedge', name: 'Tidy Hedge Wall', rarity: 'common', price: 70, stars: 0, sources: ['shop'],
    desc: 'A neatly trimmed hedge. Very tidy, very proud of itself.',
    model: model([rb(1, 1.0, 0.5, [0, 0.5, 0], '#5fae6a'), sp(0.25, [0.25, 1.0, 0], '#6fbf73', { scale: [1.2, 0.6, 1] }), sp(0.25, [-0.25, 1.0, 0], '#6fbf73', { scale: [1.2, 0.6, 1] })])
  }),
  wall({
    id: 'wall_painted_screen', name: 'Painted Folding Screen', rarity: 'uncommon', price: 260, stars: 12, sources: ['shop'],
    desc: 'Three panels painted with an orchard at dawn.',
    model: model([
      bx(0.5, 1.5, 0.05, [-0.48, 0.8, 0.08], '#f9e6c0', { rot: [0, 0.35, 0] }),
      bx(0.5, 1.5, 0.05, [0, 0.8, 0], '#f9e6c0'),
      bx(0.5, 1.5, 0.05, [0.48, 0.8, 0.08], '#f9e6c0', { rot: [0, -0.35, 0] }),
      sp(0.15, [0, 1.1, 0.03], '#f7a8c4', { scale: [1, 1, 0.2] }),
      sp(0.12, [-0.45, 0.9, 0.12], '#f9c6d8', { scale: [1, 1, 0.2] }),
      sp(0.12, [0.45, 1.2, 0.12], '#f28bb0', { scale: [1, 1, 0.2] }),
      bx(1.4, 0.05, 0.1, [0, 0.03, 0.04], '#e8a3a0')
    ], [2, 1])
  }),
  wall({
    id: 'wall_shell_mosaic', name: 'Shell Mosaic Panel', rarity: 'uncommon', price: 280, stars: 31, sources: ['shop'],
    desc: 'A driftwood frame filled with shells arranged into a smiling sun.',
    model: wallPanel({ frame: '#dccfb8', face: '#9fdcd6', accent: '#ffd6c2', w: 1, h: 1.3, arch: true })
  }),
  wall({
    id: 'wall_moss_stone', name: 'Mossy Stone Wall', rarity: 'common', price: 90, stars: 47, sources: ['shop'],
    desc: 'Old stones softened with moss. Feels like a storybook.',
    model: model([
      rb(1, 0.4, 0.45, [0, 0.2, 0], '#8f9a8a'),
      rb(0.55, 0.35, 0.42, [-0.2, 0.57, 0], '#9aa594'),
      rb(0.45, 0.35, 0.42, [0.28, 0.57, 0], '#87927f'),
      sp(0.2, [0.1, 0.8, 0], '#6cb563', { scale: [2, 0.4, 1.1] }),
      sp(0.12, [-0.4, 0.4, 0.2], '#7fc06a', { scale: [1, 0.6, 0.6] })
    ])
  }),
  wall({
    id: 'wall_harbor_map', name: 'Harbor Map Easel', rarity: 'uncommon', price: 240, stars: 76, sources: ['shop'],
    desc: 'A big map of the archipelago with your favorite spots circled.',
    model: model([
      cy(0.025, 0.025, 1.6, [0.35, 0.78, 0.1], '#8a6247', { rot: [0.12, 0, 0] }),
      cy(0.025, 0.025, 1.6, [-0.35, 0.78, 0.1], '#8a6247', { rot: [0.12, 0, 0] }),
      cy(0.025, 0.025, 1.6, [0, 0.76, -0.25], '#8a6247', { rot: [-0.25, 0, 0] }),
      bx(0.9, 0.7, 0.03, [0, 1.15, 0.16], '#f2dcae', { rot: [0.12, 0, 0] }),
      sp(0.1, [-0.2, 1.2, 0.19], '#9fd27e', { scale: [1.4, 1, 0.2] }),
      sp(0.08, [0.2, 1.05, 0.18], '#f7a8c4', { scale: [1.4, 1, 0.2] }),
      tr(0.06, 0.012, [0.2, 1.05, 0.19], '#e76f6f', { rot: [0.12, 0, 0] }),
      bx(0.9, 0.04, 0.08, [0, 0.8, 0.12], '#8a6247')
    ])
  }),
  wall({
    id: 'wall_log_cabin', name: 'Log Cabin Wall', rarity: 'common', price: 100, stars: 103, sources: ['shop'],
    desc: 'Stacked logs with a frosty windowsill. Warm on one side, cozy on both.',
    model: model([
      cy(0.12, 0.12, 1.1, [0, 0.12, 0], '#8a6247', { rot: [0, 0, Math.PI / 2] }),
      cy(0.12, 0.12, 1.1, [0, 0.36, 0], '#a0704f', { rot: [0, 0, Math.PI / 2] }),
      cy(0.12, 0.12, 1.1, [0, 0.6, 0], '#8a6247', { rot: [0, 0, Math.PI / 2] }),
      cy(0.12, 0.12, 1.1, [0, 0.84, 0], '#a0704f', { rot: [0, 0, Math.PI / 2] }),
      cy(0.12, 0.12, 1.1, [0, 1.08, 0], '#8a6247', { rot: [0, 0, Math.PI / 2] }),
      bx(0.4, 0.3, 0.26, [0, 0.72, 0], '#ffe9a8', { emissive: '#ffd66b' }),
      bx(0.5, 0.06, 0.3, [0, 0.95, 0], '#f4f7fb')
    ])
  }),
  wall({
    id: 'wall_adobe_arch', name: 'Adobe Arch Wall', rarity: 'uncommon', price: 260, stars: 152, sources: ['shop'],
    desc: 'A sun-warmed clay wall with an arched window full of sky.',
    model: model([
      rb(0.35, 1.5, 0.35, [0.5, 0.75, 0], '#e3b97c'),
      rb(0.35, 1.5, 0.35, [-0.5, 0.75, 0], '#e3b97c'),
      rb(1.35, 0.35, 0.35, [0, 1.6, 0], '#d8a868'),
      rb(0.7, 0.4, 0.3, [0, 0.2, 0], '#e3b97c'),
      tr(0.32, 0.06, [0, 1.12, 0.16], '#c97b5a'),
      sp(0.06, [0.5, 1.85, 0], '#f28b6b')
    ], [2, 1])
  }),
  wall({
    id: 'wall_star_tapestry', name: 'Constellation Tapestry', rarity: 'rare', price: 600, stars: 191, sources: ['shop', 'drop'],
    desc: 'A woven night sky on a stand. Find your own constellation in it.',
    model: model([
      ...wallPanel({ frame: '#9a8fd0', face: '#3b3a7a', accent: '#ffcf3f', w: 1.1, h: 1.5 }).parts,
      ic(0.04, [0.3, 1.3, 0.07], '#fff4b8', { emissive: '#ffe066' }),
      ic(0.035, [-0.25, 1.1, 0.07], '#fff4b8', { emissive: '#ffe066' }),
      ic(0.03, [0.15, 0.6, 0.07], '#a7d8f0', { emissive: '#7fc8ff' }),
      ic(0.03, [-0.3, 0.5, 0.07], '#f7c6e8', { emissive: '#f7a8e0' })
    ])
  }),

  /* ================= rugs (decor) ================= */
  decor({
    id: 'decor_meadow_rug', name: 'Clover Rug', rarity: 'common', price: 70, stars: 0, sources: ['shop'],
    desc: 'A soft green rug with a clover in the middle. Lucky for tasks.',
    model: rug({ color: '#9bd77a', accent: '#fdf6e9' })
  }),
  decor({
    id: 'decor_petal_rug', name: 'Round Petal Rug', rarity: 'common', price: 90, stars: 11, sources: ['shop'],
    desc: 'A round rug in rings of pink. Toes rejoice.',
    model: rug({ color: '#f9c6d8', accent: '#f28bb0', round: true })
  }),
  decor({
    id: 'decor_wave_rug', name: 'Rolling Wave Rug', rarity: 'common', price: 90, stars: 26, sources: ['shop'],
    desc: 'Stripes of sea and sand for a beachy floor.',
    model: rug({ color: '#9fdcd6', accent: '#fbe9bd', large: true })
  }),
  decor({
    id: 'decor_fireside_rug', name: 'Fireside Braided Rug', rarity: 'uncommon', price: 160, stars: 106, sources: ['shop'],
    desc: 'A big braided oval for warming paws by the fire.',
    model: rug({ color: '#c95f5f', accent: '#f4efe4', round: true, large: true })
  }),
  decor({
    id: 'decor_galaxy_rug', name: 'Galaxy Swirl Rug', rarity: 'rare', price: 420, stars: 193, sources: ['shop'],
    desc: 'A deep blue rug with swirls of starlight. Lie on it and wish.',
    model: model([
      ...rug({ color: '#3b3a7a', accent: '#7a8fe0', round: true, large: true }).parts,
      ic(0.05, [0.5, 0.04, 0.3], '#fff4b8', { emissive: '#ffe066' }),
      ic(0.05, [-0.4, 0.04, -0.45], '#fff4b8', { emissive: '#ffe066' })
    ], [2, 2])
  })
];
