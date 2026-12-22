/** Furnishing sets for rooms and hobbies: kitchen, bath, reading, music, crafting, tea and the garden. OWNER: progression (interiors). */
import type { ItemDef } from '../../core/types';
import { bx, cn, cy, legs, rb, sp, tr } from '../models';
import { disc, face, furnishSet, mat, QUARTER as Q } from './furnishKit';

/* ---------------- Sunny Kitchen ---------------- */
const MINT = '#a8dcc8', MINT_D = '#6fb59c', ENAMEL = '#fdf8ee', TOP = '#d9ae7c', STEEL = '#aeb6bd', TOMATO = '#e8705f';

const KITCHEN = furnishSet('kitchen', [
  ['furniture_farmhouse_sink', 'Farmhouse Sink', 'kitchen', 'uncommon', 200, 8, 'Deep enough for the big pot. Bubbles come standard.', [
    rb(0.96, 0.78, 0.66, [0, 0.4, 0], MINT), bx(1.0, 0.06, 0.72, [0, 0.82, 0], TOP), rb(0.62, 0.24, 0.5, [0, 0.76, 0.1], ENAMEL), bx(0.5, 0.02, 0.36, [0, 0.885, 0.1], '#9fd8e8'),
    cy(0.02, 0.02, 0.26, [0, 0.97, -0.24], STEEL), tr(0.07, 0.018, [0, 1.09, -0.17], STEEL, { rot: [0, Q, 0] }), sp(0.03, [-0.14, 0.88, -0.24], TOMATO), sp(0.03, [0.14, 0.88, -0.24], '#8fc9e8'),
    sp(0.05, [0.12, 0.91, 0.12], '#ffffff'), sp(0.04, [0.04, 0.905, 0.18], '#ffffff'), sp(0.025, [-0.06, 0.4, 0.34], TOP), sp(0.025, [0.06, 0.4, 0.34], TOP), bx(0.015, 0.5, 0.01, [0, 0.36, 0.335], MINT_D)
  ]],
  ['furniture_enamel_range', 'Enamel Range Cooker', 'kitchen', 'rare', 380, 20, 'Four burners, one oven, endless soup.', [
    rb(0.94, 0.86, 0.7, [0, 0.45, 0], TOMATO), bx(0.96, 0.04, 0.72, [0, 0.89, 0], '#4f5358'), bx(0.6, 0.36, 0.03, [0, 0.38, 0.35], '#4f5358'), bx(0.48, 0.24, 0.02, [0, 0.38, 0.37], '#ffb86b', { emissive: '#b8601a' }), cy(0.015, 0.015, 0.6, [0, 0.62, 0.4], STEEL, { rot: [0, 0, Q] }),
    sp(0.035, [-0.3, 0.75, 0.36], ENAMEL), sp(0.035, [-0.1, 0.75, 0.36], ENAMEL), sp(0.035, [0.1, 0.75, 0.36], ENAMEL), sp(0.035, [0.3, 0.75, 0.36], ENAMEL),
    cy(0.17, 0.16, 0.2, [-0.22, 1.01, -0.08], MINT), sp(0.03, [-0.22, 1.14, -0.08], TOP), cy(0.15, 0.15, 0.02, [0.23, 0.92, 0.06], '#33373b'), bx(0.96, 0.2, 0.05, [0, 1.0, -0.33], TOMATO)
  ]],
  ['furniture_butcher_island', 'Butcher Block Island', 'kitchen', 'uncommon', 260, 17, 'The place everyone ends up standing at a party.', [
    rb(1.5, 0.66, 0.6, [0, 0.4, 0], MINT), rb(1.8, 0.1, 0.82, [0, 0.79, 0], TOP), bx(1.4, 0.1, 0.5, [0, 0.05, 0], MINT_D), bx(0.6, 0.18, 0.02, [-0.36, 0.58, 0.31], ENAMEL), bx(0.6, 0.18, 0.02, [0.36, 0.58, 0.31], ENAMEL),
    sp(0.025, [-0.36, 0.58, 0.33], MINT_D), sp(0.025, [0.36, 0.58, 0.33], MINT_D), cy(0.014, 0.014, 0.56, [0.86, 0.66, 0], STEEL, { rot: [Q, 0, 0] }), bx(0.02, 0.3, 0.2, [0.88, 0.52, 0], TOMATO)
  ], { fp: [2, 1], top: 0.84 }],
  ['furniture_cookie_stool', 'Cookie Counter Stool', 'seating', 'common', 90, 3, 'A tall stool with a chocolate chip seat. Strictly not edible.', [
    cy(0.24, 0.24, 0.09, [0, 0.62, 0], '#d9a25a'), sp(0.03, [0.09, 0.665, 0.06], '#6f4b3a'), sp(0.03, [-0.1, 0.665, 0.02], '#6f4b3a'), sp(0.03, [0.02, 0.665, -0.12], '#6f4b3a'), sp(0.025, [-0.03, 0.665, 0.14], '#6f4b3a'), ...legs(0.42, 0.42, 0.58, 0.025, MINT_D), tr(0.19, 0.015, [0, 0.24, 0], MINT_D, { rot: [Q, 0, 0] })
  ]],
  ['decor_gingham_rug', 'Gingham Kitchen Mat', 'rugs', 'common', 80, 1, 'Red checks underfoot. Crumbs blend right in.', [
    mat(1.8, 0.86, 0, 0, ENAMEL, 0), mat(0.18, 0.86, -0.72, 0, '#f4b5a8', 1), mat(0.18, 0.86, -0.36, 0, '#f4b5a8', 1), mat(0.18, 0.86, 0, 0, '#f4b5a8', 1), mat(0.18, 0.86, 0.36, 0, '#f4b5a8', 1), mat(0.18, 0.86, 0.72, 0, '#f4b5a8', 1), mat(1.8, 0.16, 0, -0.24, TOMATO, 2), mat(1.8, 0.16, 0, 0.24, TOMATO, 2)
  ], { fp: [2, 1], mount: 'rug' }],
  ['decor_stand_mixer', 'Trusty Stand Mixer', 'kitchen', 'uncommon', 170, 9, 'Hums while it works. So do most people, near it.', [
    rb(0.24, 0.05, 0.38, [0, 0.025, 0.02], MINT), rb(0.14, 0.26, 0.12, [0, 0.17, -0.11], MINT), rb(0.17, 0.15, 0.4, [0, 0.35, 0.02], MINT), cy(0.12, 0.08, 0.13, [0, 0.12, 0.1], STEEL), cy(0.015, 0.03, 0.12, [0, 0.23, 0.1], ENAMEL), sp(0.02, [0.09, 0.35, -0.04], TOMATO), bx(0.175, 0.02, 0.3, [0, 0.35, 0.04], ENAMEL)
  ], { mount: 'small' }],
  ['wall_copper_pan_rail', 'Copper Pan Rail', 'wall', 'uncommon', 190, 12, 'Three pans in a row, polished for company.', [
    cy(0.015, 0.015, 1.4, [0, 0.2, 0.08], '#6f4b3a', { rot: [0, 0, Q] }), bx(0.03, 0.08, 0.08, [-0.64, 0.2, 0.04], '#6f4b3a'), bx(0.03, 0.08, 0.08, [0.64, 0.2, 0.04], '#6f4b3a'),
    bx(0.03, 0.22, 0.015, [-0.42, 0.09, 0.08], STEEL), face(0.15, 0.06, -0.42, -0.12, 0.08, '#d98b5a'), bx(0.03, 0.2, 0.015, [0, 0.1, 0.08], STEEL), face(0.12, 0.06, 0, -0.08, 0.08, '#e39a68'), bx(0.03, 0.18, 0.015, [0.38, 0.11, 0.08], STEEL), face(0.09, 0.06, 0.38, -0.03, 0.08, '#d98b5a')
  ], { fp: [2, 1] }],
  ['wall_spice_shelf', 'Little Spice Shelf', 'wall', 'common', 110, 5, 'Cinnamon, paprika and a jar labeled "probably thyme".', [
    rb(0.74, 0.04, 0.17, [0, -0.1, 0.09], TOP), rb(0.74, 0.04, 0.17, [0, 0.16, 0.09], TOP), bx(0.04, 0.4, 0.16, [-0.36, 0.02, 0.08], TOP), bx(0.04, 0.4, 0.16, [0.36, 0.02, 0.08], TOP),
    cy(0.05, 0.05, 0.13, [-0.22, -0.01, 0.1], TOMATO), cy(0.05, 0.05, 0.13, [-0.06, -0.01, 0.1], '#e8b54a'), cy(0.05, 0.05, 0.13, [0.1, -0.01, 0.1], '#8fae7a'), cy(0.05, 0.05, 0.13, [0.25, -0.01, 0.1], '#a0704f'), rb(0.2, 0.08, 0.1, [-0.16, 0.22, 0.1], ENAMEL), sp(0.07, [0.16, 0.23, 0.1], MINT_D)
  ]]
]);

/* ---------------- Bubble Bath ---------------- */
const BATH = '#bfe4f2', BATH_D = '#7fb8d4', WHITE = '#ffffff', PINK = '#f7c0d0', WICKER = '#d9b884', BRASS = '#e2b45c';

const BATHROOM = furnishSet('bath', [
  ['furniture_clawfoot_tub', 'Bubble Clawfoot Tub', 'bath', 'rare', 400, 22, 'Hot water, tall bubbles, nowhere to be.', [
    cy(0.46, 0.34, 0.48, [0, 0.38, 0], WHITE, { scale: [1.85, 1, 0.92] }), tr(0.45, 0.04, [0, 0.62, 0], BATH_D, { rot: [Q, 0, 0], scale: [1.85, 0.92, 1] }), cy(0.42, 0.42, 0.03, [0, 0.59, 0], BATH, { scale: [1.8, 1, 0.9] }),
    sp(0.14, [-0.4, 0.66, 0.04], WHITE), sp(0.11, [-0.22, 0.65, -0.12], WHITE), sp(0.12, [-0.2, 0.66, 0.14], WHITE), sp(0.08, [0.06, 0.64, 0.06], WHITE), sp(0.07, [0.5, 0.17, 0.26], BRASS), sp(0.07, [-0.5, 0.17, 0.26], BRASS), sp(0.07, [0.5, 0.17, -0.26], BRASS), sp(0.07, [-0.5, 0.17, -0.26], BRASS),
    cy(0.025, 0.025, 0.3, [0.76, 0.74, 0], BRASS), cy(0.025, 0.025, 0.2, [0.68, 0.88, 0], BRASS, { rot: [0, 0, Q] })
  ], { fp: [2, 1] }],
  ['furniture_pedestal_basin', 'Shell Pedestal Basin', 'bath', 'uncommon', 190, 10, 'Wash your hands, splash your face, start again. It is allowed.', [
    cy(0.12, 0.2, 0.68, [0, 0.34, 0], WHITE), cy(0.36, 0.2, 0.2, [0, 0.78, 0], WHITE, { scale: [1, 1, 0.8] }), cy(0.29, 0.29, 0.02, [0, 0.885, 0], BATH, { scale: [1, 1, 0.78] }), cy(0.02, 0.02, 0.16, [0, 0.95, -0.24], BRASS), cy(0.018, 0.018, 0.14, [0, 1.02, -0.18], BRASS, { rot: [Q, 0, 0] }), sp(0.028, [-0.1, 0.92, -0.24], BRASS), sp(0.028, [0.1, 0.92, -0.24], BRASS), rb(0.1, 0.04, 0.07, [0.26, 0.9, 0.02], PINK)
  ]],
  ['furniture_towel_tower', 'Fluffy Towel Tower', 'storage', 'common', 130, 8, 'Rolled, stacked and warm from the sun.', [
    bx(0.05, 1.3, 0.05, [-0.36, 0.65, 0.16], WICKER), bx(0.05, 1.3, 0.05, [0.36, 0.65, 0.16], WICKER), bx(0.05, 1.3, 0.05, [-0.36, 0.65, -0.16], WICKER), bx(0.05, 1.3, 0.05, [0.36, 0.65, -0.16], WICKER), bx(0.78, 0.04, 0.4, [0, 0.2, 0], WICKER), bx(0.78, 0.04, 0.4, [0, 0.7, 0], WICKER), bx(0.78, 0.04, 0.4, [0, 1.2, 0], WICKER),
    rb(0.56, 0.13, 0.32, [0, 0.29, 0], BATH), rb(0.54, 0.13, 0.32, [0, 0.42, 0], WHITE), cy(0.09, 0.09, 0.34, [-0.18, 0.81, 0], PINK, { rot: [Q, 0, 0] }), cy(0.09, 0.09, 0.34, [0.02, 0.81, 0], WHITE, { rot: [Q, 0, 0] }), cy(0.09, 0.09, 0.34, [0.22, 0.81, 0], BATH_D, { rot: [Q, 0, 0] }), sp(0.12, [0, 1.32, 0], '#8fbf7a')
  ]],
  ['decor_duck_bath_mat', 'Duck Pond Bath Mat', 'rugs', 'common', 70, 2, 'Soft, blue and home to one very calm duck.', [
    disc(0.46, 0, 0, BATH_D, 0), disc(0.4, 0, 0, BATH, 1), disc(0.17, -0.03, 0.06, '#ffd84d', 2, [1.2, 0.85]), disc(0.09, 0.14, -0.08, '#ffd84d', 2), disc(0.04, 0.24, -0.07, '#ff9a4a', 2, [1.2, 0.7]), disc(0.014, 0.16, -0.1, '#4a3f35', 3)
  ], { mount: 'rug' }],
  ['decor_bath_bottles', 'Bath Potion Bottles', 'bath', 'common', 60, 0, 'Lavender, mint and one that just says "calm".', [
    bx(0.4, 0.03, 0.18, [0, 0.015, 0], WICKER), cy(0.05, 0.06, 0.16, [-0.12, 0.11, 0], '#c3b1e1'), sp(0.03, [-0.12, 0.21, 0], WICKER), cy(0.04, 0.05, 0.2, [0, 0.13, 0], MINT), sp(0.028, [0, 0.25, 0], WICKER), sp(0.065, [0.12, 0.09, 0], PINK), cy(0.02, 0.02, 0.05, [0.12, 0.17, 0], WICKER)
  ], { mount: 'small', src: ['shop', 'gift'] }],
  ['wall_scallop_mirror', 'Scalloped Bath Mirror', 'wall', 'uncommon', 150, 9, 'Fogs up politely so you can draw a smile on it.', [
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => face(0.08, 0.04, Math.sin((i * Math.PI) / 4) * 0.17, Math.cos((i * Math.PI) / 4) * 0.17, 0.025, PINK)), face(0.18, 0.05, 0, 0, 0.03, WHITE), face(0.155, 0.056, 0, 0, 0.03, '#cfeeff'), bx(0.025, 0.17, 0.01, [-0.04, 0.02, 0.06], WHITE, { rot: [0, 0, -0.6] })
  ]]
]);

/* ---------------- Reading Nook ---------------- */
const WALNUT = '#8d6248', TEAL = '#4f8f8b', TEAL_L = '#7fbab2', PAGE = '#fbf0d8', RUST = '#cf7a52', MUSTARD = '#e8b54a';

const READING = furnishSet('reading', [
  ['furniture_wingback_chair', 'One More Chapter Chair', 'seating', 'uncommon', 260, 15, 'High wings to keep the draft and the interruptions out.', [
    rb(0.78, 0.26, 0.72, [0, 0.3, 0.02], TEAL), rb(0.62, 0.14, 0.6, [0, 0.47, 0.06], TEAL_L), rb(0.74, 0.86, 0.16, [0, 0.78, -0.3], TEAL), rb(0.13, 0.6, 0.34, [-0.34, 0.86, -0.18], TEAL), rb(0.13, 0.6, 0.34, [0.34, 0.86, -0.18], TEAL), rb(0.14, 0.22, 0.6, [-0.35, 0.52, 0.06], TEAL), rb(0.14, 0.22, 0.6, [0.35, 0.52, 0.06], TEAL), rb(0.34, 0.26, 0.1, [0, 0.66, -0.16], MUSTARD, { rot: [0.2, 0, 0] }), ...legs(0.7, 0.64, 0.18, 0.035, WALNUT)
  ]],
  ['furniture_tall_story_bookcase', 'Tall Story Bookcase', 'storage', 'uncommon', 300, 21, 'Floor to very nearly ceiling. The top shelf is for exaggerations.', [
    bx(0.94, 1.85, 0.05, [0, 0.95, -0.17], WALNUT), bx(0.05, 1.85, 0.38, [-0.46, 0.95, 0], WALNUT), bx(0.05, 1.85, 0.38, [0.46, 0.95, 0], WALNUT), bx(0.98, 0.06, 0.42, [0, 1.88, 0], WALNUT), bx(0.9, 0.05, 0.36, [0, 0.08, 0], WALNUT), bx(0.9, 0.04, 0.36, [0, 0.66, 0], WALNUT), bx(0.9, 0.04, 0.36, [0, 1.26, 0], WALNUT),
    bx(0.36, 0.4, 0.24, [-0.22, 0.31, 0], RUST), bx(0.34, 0.34, 0.24, [0.2, 0.28, 0], TEAL_L), bx(0.3, 0.42, 0.24, [0.24, 0.89, 0], MUSTARD), bx(0.2, 0.36, 0.24, [-0.06, 0.86, 0], TEAL), sp(0.12, [-0.3, 0.8, 0.02], '#8fbf7a'), bx(0.44, 0.4, 0.24, [-0.18, 1.48, 0], '#a86f8a'), bx(0.26, 0.34, 0.24, [0.24, 1.45, 0], PAGE)
  ]],
  ['furniture_page_turner_table', 'Stack of Books Table', 'tables', 'common', 130, 11, 'Four enormous books pretending to be furniture.', [
    rb(0.7, 0.13, 0.56, [0, 0.07, 0], RUST), bx(0.66, 0.09, 0.57, [0.03, 0.07, 0.01], PAGE), rb(0.64, 0.12, 0.52, [0.02, 0.2, 0], TEAL, { rot: [0, 0.18, 0] }), rb(0.68, 0.13, 0.54, [-0.02, 0.33, 0], MUSTARD, { rot: [0, -0.12, 0] }), rb(0.64, 0.12, 0.52, [0, 0.46, 0], '#a86f8a', { rot: [0, 0.08, 0] }), bx(0.06, 0.004, 0.5, [0.16, 0.522, 0], PAGE, { rot: [0, 0.08, 0] })
  ], { top: 0.52 }],
  ['decor_library_rug', 'Library Hush Rug', 'rugs', 'uncommon', 160, 18, 'Thick enough to soften footsteps and cliffhangers.', [
    mat(1.9, 1.9, 0, 0, TEAL, 0), mat(1.72, 1.72, 0, 0, MUSTARD, 1), mat(1.64, 1.64, 0, 0, TEAL, 2), mat(0.8, 0.8, 0, 0, TEAL_L, 3, Math.PI / 4), mat(0.5, 0.5, 0, 0, PAGE, 4, Math.PI / 4), disc(0.1, -0.62, -0.62, MUSTARD, 3), disc(0.1, 0.62, -0.62, MUSTARD, 3), disc(0.1, -0.62, 0.62, MUSTARD, 3), disc(0.1, 0.62, 0.62, MUSTARD, 3)
  ], { fp: [2, 2], mount: 'rug' }],
  ['lighting_bankers_lamp', 'Green Glass Desk Lamp', 'lamps', 'uncommon', 170, 16, 'The official light of getting to the end of the page.', [
    cy(0.12, 0.14, 0.04, [0, 0.02, 0], BRASS), cy(0.015, 0.015, 0.3, [0, 0.18, -0.03], BRASS), cy(0.1, 0.1, 0.36, [0, 0.36, 0.02], '#5fae7a', { rot: [0, 0, Q], scale: [0.75, 1, 1] }), cy(0.07, 0.07, 0.3, [0, 0.315, 0.03], '#fff1b8', { rot: [0, 0, Q], scale: [0.6, 1, 1], emissive: '#ffd060' }), sp(0.02, [0.06, 0.24, 0.05], BRASS)
  ], { mount: 'small' }],
  ['wall_book_ledge', 'Picture Book Ledge', 'wall', 'common', 120, 13, 'Covers facing out, because some books like to be seen.', [
    rb(0.78, 0.04, 0.14, [0, -0.16, 0.08], WALNUT), bx(0.78, 0.05, 0.02, [0, -0.12, 0.14], WALNUT), bx(0.22, 0.28, 0.03, [-0.24, 0.0, 0.07], RUST, { rot: [-0.12, 0, 0] }), face(0.06, 0.02, -0.24, 0.02, 0.09, PAGE), bx(0.2, 0.24, 0.03, [0.02, -0.02, 0.07], TEAL_L, { rot: [-0.12, 0, 0] }), cn(0.06, 0.1, [0.02, -0.01, 0.09], MUSTARD, { scale: [1, 1, 0.2] }), bx(0.2, 0.3, 0.03, [0.26, 0.01, 0.07], MUSTARD, { rot: [-0.12, 0, 0] }), sp(0.05, [0.26, 0.02, 0.09], RUST, { scale: [1, 1, 0.3] })
  ]]
]);

/* ---------------- Music Room ---------------- */
const MAPLE = '#c98a55', EBONY = '#4a403c', IVORY = '#fffaf0', FELT = '#c9596a';

const MUSIC = furnishSet('music', [
  ['furniture_upright_piano', 'Cottage Upright Piano', 'hobby', 'epic', 640, 24, 'A little out of tune, entirely in the mood.', [
    rb(1.6, 1.1, 0.4, [0, 0.57, -0.18], MAPLE), rb(1.68, 0.07, 0.48, [0, 1.15, -0.16], '#a96f42'), bx(1.56, 0.08, 0.3, [0, 0.62, 0.14], '#a96f42'), bx(1.44, 0.03, 0.2, [0, 0.675, 0.17], IVORY), bx(0.18, 0.04, 0.11, [-0.5, 0.69, 0.13], EBONY), bx(0.18, 0.04, 0.11, [-0.16, 0.69, 0.13], EBONY), bx(0.18, 0.04, 0.11, [0.18, 0.69, 0.13], EBONY), bx(0.18, 0.04, 0.11, [0.52, 0.69, 0.13], EBONY),
    bx(0.1, 0.6, 0.12, [-0.72, 0.3, 0.18], '#a96f42'), bx(0.1, 0.6, 0.12, [0.72, 0.3, 0.18], '#a96f42'), bx(0.44, 0.28, 0.02, [0, 0.9, 0.05], IVORY, { rot: [-0.2, 0, 0] }), sp(0.03, [-0.06, 0.05, 0.1], BRASS), sp(0.03, [0.06, 0.05, 0.1], BRASS)
  ], { fp: [2, 1] }],
  ['furniture_drum_pouf', 'Drum Stool', 'seating', 'common', 110, 9, 'Sit on it, tap on it, both at once if you are careful.', [
    cy(0.3, 0.3, 0.36, [0, 0.2, 0], FELT), cy(0.32, 0.32, 0.05, [0, 0.05, 0], MAPLE), cy(0.32, 0.32, 0.05, [0, 0.36, 0], MAPLE), cy(0.29, 0.29, 0.08, [0, 0.41, 0], IVORY), bx(0.02, 0.32, 0.02, [0.13, 0.2, 0.28], MUSTARD, { rot: [0, 0, 0.4] }), bx(0.02, 0.32, 0.02, [-0.13, 0.2, 0.28], MUSTARD, { rot: [0, 0, -0.4] })
  ]],
  ['furniture_cello_stand', 'Resting Cello', 'hobby', 'rare', 350, 23, 'It hums along when the wind is in the right mood.', [
    sp(0.3, [0, 0.42, 0], MAPLE, { scale: [1, 0.95, 0.42] }), sp(0.23, [0, 0.78, 0], MAPLE, { scale: [1, 0.95, 0.46] }), bx(0.07, 0.72, 0.05, [0, 1.12, 0.06], EBONY), sp(0.06, [0, 1.5, 0.05], '#a96f42'), bx(0.16, 0.05, 0.05, [0, 0.5, 0.15], IVORY), bx(0.035, 0.9, 0.01, [0, 0.95, 0.12], IVORY), cn(0.05, 0.16, [0, 0.34, 0.14], EBONY, { rot: [Math.PI, 0, 0] }), cy(0.02, 0.02, 0.16, [0, 0.1, 0], EBONY), cy(0.24, 0.28, 0.05, [0, 0.025, 0], EBONY), sp(0.03, [0.09, 1.42, 0.05], EBONY), sp(0.03, [-0.09, 1.42, 0.05], EBONY)
  ]],
  ['decor_little_metronome', 'Patient Metronome', 'decor', 'common', 90, 7, 'Tick. Tock. No rush, that is just how it breathes.', [
    cn(0.17, 0.36, [0, 0.21, 0], MAPLE, { rot: [0, Math.PI / 4, 0] }), rb(0.27, 0.05, 0.27, [0, 0.025, 0], '#a96f42'), bx(0.07, 0.2, 0.02, [0, 0.16, 0.085], IVORY, { rot: [-0.32, 0, 0] }), bx(0.012, 0.28, 0.012, [0.03, 0.24, 0.1], EBONY, { rot: [-0.2, 0, -0.24] }), sp(0.028, [0.05, 0.3, 0.085], BRASS)
  ], { mount: 'small', src: ['shop', 'gift'] }],
  ['wall_ukulele_hook', 'Ukulele on a Hook', 'wall', 'uncommon', 180, 14, 'Four strings, zero pressure.', [
    face(0.13, 0.07, 0, -0.17, 0.05, MUSTARD), face(0.1, 0.07, 0, -0.02, 0.05, MUSTARD), face(0.045, 0.075, 0, -0.08, 0.05, EBONY), bx(0.045, 0.28, 0.03, [0, 0.16, 0.08], '#a96f42'), rb(0.08, 0.1, 0.03, [0, 0.32, 0.08], EBONY), bx(0.1, 0.02, 0.02, [0, -0.2, 0.09], EBONY), bx(0.02, 0.5, 0.004, [0, 0.06, 0.1], IVORY), sp(0.018, [0.05, 0.33, 0.09], IVORY), sp(0.018, [-0.05, 0.33, 0.09], IVORY), sp(0.03, [0, 0.26, 0.03], BRASS)
  ], { tall: true }]
]);

/* ---------------- Maker's Corner ---------------- */
const BENCH = '#cfa36f', BENCH_D = '#a97b52', YARN = '#f28ba8', YARN_B = '#7fb8e0', YARN_Y = '#ffd166', SLATE = '#5f6f7d';

const CRAFT = furnishSet('craft', [
  ['furniture_sewing_table', 'Humming Sewing Table', 'hobby', 'uncommon', 290, 19, 'Turns old curtains into brave new trousers.', [
    rb(1.6, 0.07, 0.76, [0, 0.72, 0], BENCH), ...legs(1.5, 0.66, 0.68, 0.035, SLATE), rb(0.5, 0.05, 0.22, [-0.2, 0.78, 0], EBONY), rb(0.1, 0.26, 0.14, [0.0, 0.92, 0], EBONY), rb(0.5, 0.1, 0.13, [-0.2, 1.05, 0], EBONY), rb(0.09, 0.2, 0.12, [-0.42, 0.94, 0], EBONY), cy(0.07, 0.07, 0.03, [0.075, 0.98, 0], BRASS, { rot: [0, 0, Q] }), cy(0.035, 0.035, 0.08, [-0.1, 1.14, 0], YARN), bx(0.5, 0.012, 0.6, [0.48, 0.765, 0.03], YARN_B), cy(0.04, 0.04, 0.09, [0.62, 0.81, -0.22], YARN_Y)
  ], { fp: [2, 1] }],
  ['furniture_painters_easel', 'Weekend Easel', 'hobby', 'uncommon', 180, 13, 'The painting is almost done. It has been almost done since May.', [
    bx(0.045, 1.5, 0.045, [-0.26, 0.74, 0.02], BENCH_D, { rot: [-0.14, 0, -0.1] }), bx(0.045, 1.5, 0.045, [0.26, 0.74, 0.02], BENCH_D, { rot: [-0.14, 0, 0.1] }), bx(0.045, 1.4, 0.045, [0, 0.68, -0.22], BENCH_D, { rot: [0.2, 0, 0] }), bx(0.72, 0.05, 0.12, [0, 0.62, 0.09], BENCH), bx(0.66, 0.54, 0.035, [0, 0.93, 0.05], IVORY, { rot: [-0.14, 0, 0] }), bx(0.58, 0.2, 0.012, [0, 0.8, 0.1], '#7fbf72', { rot: [-0.14, 0, 0] }), bx(0.58, 0.24, 0.01, [0, 1.02, 0.065], '#a8dcf0', { rot: [-0.14, 0, 0] }), sp(0.06, [0.14, 1.04, 0.07], YARN_Y, { scale: [1, 1, 0.3] }), sp(0.03, [-0.24, 0.66, 0.1], YARN), sp(0.03, [-0.16, 0.66, 0.1], YARN_B)
  ]],
  ['furniture_potters_wheel', "Potter's Wheel", 'hobby', 'rare', 340, 25, 'Round and round until it is a bowl. Or a very proud plate.', [
    rb(0.8, 0.3, 0.76, [0, 0.2, 0], BENCH), rb(0.86, 0.1, 0.82, [0, 0.4, 0], BENCH_D), cy(0.26, 0.26, 0.05, [0, 0.48, 0.02], SLATE), cy(0.13, 0.08, 0.2, [0, 0.6, 0.02], '#d98b62'), tr(0.125, 0.02, [0, 0.7, 0.02], '#c97b5a', { rot: [Q, 0, 0] }), cy(0.09, 0.08, 0.1, [0.31, 0.5, 0.28], YARN_B), rb(0.14, 0.08, 0.1, [-0.3, 0.49, 0.28], '#c97b5a')
  ]],
  ['decor_yarn_basket', 'Overflowing Yarn Basket', 'decor', 'common', 75, 4, 'One scarf in progress, nine more in spirit.', [
    cy(0.21, 0.17, 0.18, [0, 0.09, 0], WICKER), tr(0.2, 0.02, [0, 0.18, 0], BENCH_D, { rot: [Q, 0, 0] }), sp(0.11, [-0.09, 0.22, 0.03], YARN), sp(0.1, [0.1, 0.21, 0.05], YARN_B), sp(0.1, [0.01, 0.23, -0.09], YARN_Y), cy(0.008, 0.008, 0.32, [0.02, 0.32, 0], BENCH_D, { rot: [0, 0, 0.5] }), cy(0.008, 0.008, 0.32, [-0.02, 0.32, 0.02], BENCH_D, { rot: [0, 0, -0.5] })
  ], { mount: 'small', src: ['shop', 'gift'] }],
  ['wall_tool_pegboard', 'Everything Pegboard', 'wall', 'uncommon', 170, 11, 'A place for everything, including the thing you just found.', [
    rb(1.5, 0.48, 0.04, [0, 0, 0.02], MINT), cy(0.02, 0.02, 0.26, [-0.55, -0.03, 0.06], BENCH_D), bx(0.16, 0.07, 0.05, [-0.55, 0.11, 0.06], SLATE), bx(0.2, 0.14, 0.015, [-0.26, 0.06, 0.05], SLATE), rb(0.07, 0.14, 0.04, [-0.26, -0.07, 0.06], YARN_Y), tr(0.045, 0.012, [0.0, -0.1, 0.055], YARN), tr(0.045, 0.012, [0.1, -0.1, 0.055], YARN), cn(0.03, 0.22, [0.05, 0.05, 0.055], SLATE), rb(0.4, 0.05, 0.12, [0.46, -0.12, 0.08], BENCH), cy(0.045, 0.045, 0.1, [0.34, -0.05, 0.09], YARN_B), cy(0.045, 0.045, 0.1, [0.46, -0.05, 0.09], YARN), cy(0.045, 0.045, 0.1, [0.58, -0.05, 0.09], YARN_Y)
  ], { fp: [2, 1] }]
]);

/* ---------------- Afternoon Tea ---------------- */
const TEA_W = '#b98764', JADE = '#8fc4a5', JADE_D = '#5f9c7d', CHINA = '#fff8ee', ROSE = '#f3a9b8', STRAW = '#e6d6a0';

const TEA = furnishSet('tea', [
  ['furniture_tea_trolley', 'Rolling Tea Trolley', 'tables', 'uncommon', 210, 12, 'Biscuits on the bottom, dignity on the top.', [
    rb(0.82, 0.05, 0.52, [0, 0.72, 0], TEA_W), rb(0.82, 0.05, 0.52, [0, 0.3, 0], TEA_W), ...legs(0.78, 0.46, 0.64, 0.02, BRASS), cy(0.07, 0.07, 0.04, [0.33, 0.07, 0.24], BRASS, { rot: [Q, 0, 0] }), cy(0.07, 0.07, 0.04, [-0.33, 0.07, 0.24], BRASS, { rot: [Q, 0, 0] }), cy(0.015, 0.015, 0.5, [-0.44, 0.84, 0], BRASS, { rot: [Q, 0, 0] }), cy(0.17, 0.17, 0.02, [0.1, 0.34, 0], CHINA), cy(0.12, 0.12, 0.06, [0.1, 0.38, 0], ROSE)
  ], { top: 0.745 }],
  ['furniture_tatami_tea_seat', 'Quiet Tea Cushion', 'seating', 'common', 85, 6, 'A woven mat, a round cushion and ten slow breaths.', [
    rb(0.86, 0.05, 0.86, [0, 0.025, 0], STRAW), bx(0.88, 0.055, 0.07, [0, 0.027, 0.4], JADE_D), bx(0.88, 0.055, 0.07, [0, 0.027, -0.4], JADE_D), cy(0.31, 0.33, 0.13, [0, 0.11, 0], JADE), sp(0.03, [0, 0.18, 0], JADE_D)
  ]],
  ['decor_blossom_tea_set', 'Blossom Tea Set', 'decor', 'common', 85, 3, 'A round pot and two cups. The second cup is for whoever turns up.', [
    cy(0.24, 0.24, 0.02, [0, 0.01, 0], TEA_W), sp(0.1, [-0.03, 0.11, -0.03], CHINA, { scale: [1, 0.85, 1] }), cy(0.05, 0.05, 0.02, [-0.03, 0.2, -0.03], ROSE), sp(0.02, [-0.03, 0.22, -0.03], ROSE), cn(0.025, 0.1, [0.08, 0.13, -0.03], CHINA, { rot: [0, 0, -0.9] }), tr(0.045, 0.012, [-0.14, 0.11, -0.03], CHINA), cy(0.045, 0.032, 0.06, [0.12, 0.05, 0.1], ROSE), cy(0.045, 0.032, 0.06, [-0.08, 0.05, 0.14], ROSE)
  ], { mount: 'small', src: ['shop', 'gift'] }],
  ['decor_cake_stand', 'Three Tier Treats', 'decor', 'uncommon', 150, 10, 'Sandwiches first, they say. They are not watching.', [
    cy(0.2, 0.2, 0.02, [0, 0.05, 0], CHINA), cy(0.15, 0.15, 0.02, [0, 0.22, 0], CHINA), cy(0.1, 0.1, 0.02, [0, 0.38, 0], CHINA), cy(0.012, 0.012, 0.46, [0, 0.23, 0], BRASS), cy(0.09, 0.11, 0.04, [0, 0.02, 0], BRASS), rb(0.08, 0.05, 0.08, [0.12, 0.085, 0.04], '#d9a25a'), rb(0.08, 0.05, 0.08, [-0.11, 0.085, 0.06], '#d9a25a'), sp(0.045, [0.02, 0.09, 0.13], ROSE), sp(0.04, [0.08, 0.26, 0.04], '#a8dcc8'), sp(0.04, [-0.07, 0.26, 0.05], ROSE), sp(0.045, [0, 0.42, 0.03], '#e8705f'), tr(0.03, 0.008, [0, 0.48, 0], BRASS)
  ], { mount: 'small' }],
  ['decor_leaf_steam_kettle', 'Singing Kettle', 'kitchen', 'common', 95, 8, 'It only knows one note, but it means it.', [
    cy(0.14, 0.15, 0.04, [0, 0.02, 0], EBONY), sp(0.14, [0, 0.14, 0], JADE, { scale: [1, 0.8, 1] }), cy(0.06, 0.07, 0.03, [0, 0.25, 0], JADE_D), sp(0.022, [0, 0.28, 0], BRASS), cn(0.035, 0.14, [0.15, 0.18, 0], JADE, { rot: [0, 0, -0.9] }), tr(0.1, 0.014, [0, 0.27, 0], BRASS)
  ], { mount: 'small', src: ['shop', 'gift'] }],
  ['wall_teacup_shelf', 'Teacup Collection', 'wall', 'common', 125, 9, 'No two match, and that is the whole collection.', [
    rb(0.8, 0.04, 0.17, [0, -0.02, 0.09], TEA_W), cy(0.06, 0.04, 0.08, [-0.26, 0.04, 0.1], ROSE), cy(0.06, 0.04, 0.08, [0, 0.04, 0.1], CHINA), cy(0.06, 0.04, 0.08, [0.26, 0.04, 0.1], JADE), cy(0.055, 0.035, 0.08, [-0.13, -0.15, 0.1], '#8fc9e8'), cy(0.055, 0.035, 0.08, [0.13, -0.15, 0.1], '#ffd98a'), cy(0.008, 0.008, 0.08, [-0.13, -0.08, 0.1], BRASS), cy(0.008, 0.008, 0.08, [0.13, -0.08, 0.1], BRASS), tr(0.025, 0.008, [-0.19, 0.045, 0.1], ROSE), tr(0.025, 0.008, [0.07, 0.045, 0.1], CHINA), tr(0.025, 0.008, [0.33, 0.045, 0.1], JADE)
  ]]
]);

/* ---------------- Garden Party ---------------- */
const GREEN = '#7cc47a', GREEN_D = '#559d5c', STONE = '#c9c2b6', STONE_D = '#a39c90', WHITEWASH = '#fbf7ee', POT = '#d98b62', WATER = '#8fd8ea';

const GARDEN = furnishSet('garden', [
  ['outdoor_stepping_stones', 'Stepping Stones', 'garden', 'common', 45, 0, 'Three flat stones that always point toward home.', [
    disc(0.21, -0.22, -0.24, STONE, 2, [1.1, 0.85]), disc(0.24, 0.16, 0.0, '#d6cfc2', 2, [1.05, 0.9]), disc(0.2, -0.2, 0.28, STONE, 2, [1.1, 0.85]), disc(0.05, 0.36, -0.32, GREEN, 1), disc(0.05, 0.38, 0.34, GREEN, 1)
  ], { mount: 'rug', src: ['shop', 'gift'] }],
  ['outdoor_brick_path', 'Herringbone Path', 'garden', 'common', 55, 5, 'Neat warm bricks for a proper garden walk.', [
    mat(0.98, 0.98, 0, 0, '#d9c3a8', 0), mat(0.42, 0.18, -0.24, -0.34, '#d08a6a', 2), mat(0.42, 0.18, 0.24, -0.34, '#c97b5a', 2), mat(0.42, 0.18, -0.24, -0.11, '#c97b5a', 2), mat(0.42, 0.18, 0.24, -0.11, '#d99a78', 2), mat(0.42, 0.18, -0.24, 0.12, '#d99a78', 2), mat(0.42, 0.18, 0.24, 0.12, '#d08a6a', 2), mat(0.42, 0.18, -0.24, 0.35, '#d08a6a', 2), mat(0.42, 0.18, 0.24, 0.35, '#c97b5a', 2)
  ], { mount: 'rug' }],
  ['outdoor_daisy_fence', 'Daisy Chain Fence', 'garden', 'common', 70, 3, 'A low white fence with daisies already moved in.', [
    bx(0.08, 0.56, 0.05, [-0.38, 0.28, 0], WHITEWASH), bx(0.08, 0.62, 0.05, [-0.13, 0.31, 0], WHITEWASH), bx(0.08, 0.62, 0.05, [0.13, 0.31, 0], WHITEWASH), bx(0.08, 0.56, 0.05, [0.38, 0.28, 0], WHITEWASH), bx(1.0, 0.06, 0.04, [0, 0.18, -0.03], WHITEWASH), bx(1.0, 0.06, 0.04, [0, 0.42, -0.03], WHITEWASH), sp(0.07, [-0.26, 0.08, 0.06], GREEN), sp(0.07, [0.27, 0.08, 0.06], GREEN), face(0.05, 0.02, -0.26, 0.2, 0.08, '#ffffff'), sp(0.022, [-0.26, 0.2, 0.09], '#ffd166'), face(0.05, 0.02, 0.26, 0.17, 0.08, '#ffffff'), sp(0.022, [0.26, 0.17, 0.09], '#ffd166')
  ], { src: ['shop', 'gift'] }],
  ['outdoor_wheelbarrow_planter', 'Retired Wheelbarrow', 'garden', 'uncommon', 170, 13, 'It carried soil for years. Now it carries marigolds.', [
    rb(0.62, 0.26, 0.5, [0, 0.42, -0.06], '#6fa8c9'), cy(0.16, 0.16, 0.07, [0, 0.16, 0.34], EBONY, { rot: [0, 0, Q] }), bx(0.04, 0.05, 0.9, [-0.26, 0.28, -0.04], BENCH_D), bx(0.04, 0.05, 0.9, [0.26, 0.28, -0.04], BENCH_D), bx(0.04, 0.26, 0.04, [-0.26, 0.13, -0.3], BENCH_D), bx(0.04, 0.26, 0.04, [0.26, 0.13, -0.3], BENCH_D), sp(0.18, [-0.14, 0.58, -0.08], GREEN), sp(0.18, [0.15, 0.58, -0.04], GREEN_D), sp(0.07, [-0.18, 0.74, -0.04], '#ffb43b'), sp(0.07, [0.02, 0.7, 0.06], '#ff8a4a'), sp(0.07, [0.19, 0.74, -0.06], '#ffd166'), sp(0.06, [0.0, 0.74, -0.2], '#ffb43b')
  ]],
  ['outdoor_rose_arch', 'Climbing Rose Arch', 'garden', 'rare', 380, 26, 'Walk under it slowly. That is the entire instruction.', [
    bx(0.07, 1.7, 0.4, [-0.84, 0.85, 0], WHITEWASH), bx(0.07, 1.7, 0.4, [0.84, 0.85, 0], WHITEWASH), rb(1.2, 0.08, 0.44, [0, 2.02, 0], WHITEWASH), bx(0.5, 0.07, 0.42, [-0.7, 1.86, 0], WHITEWASH, { rot: [0, 0, 0.72] }), bx(0.5, 0.07, 0.42, [0.7, 1.86, 0], WHITEWASH, { rot: [0, 0, -0.72] }),
    sp(0.24, [-0.84, 0.3, 0.08], GREEN), sp(0.2, [-0.84, 1.1, 0.1], GREEN_D), sp(0.24, [0.82, 1.6, 0.08], GREEN), sp(0.26, [-0.44, 2.04, 0.06], GREEN), sp(0.22, [0.3, 2.08, 0.06], GREEN_D), sp(0.08, [-0.78, 1.18, 0.28], '#f28ba8'), sp(0.09, [-0.4, 2.06, 0.3], '#f28ba8'), sp(0.08, [0.3, 2.12, 0.27], '#ffc4d4'), sp(0.08, [0.78, 1.58, 0.31], '#f28ba8')
  ], { fp: [2, 1] }],
  ['outdoor_whispering_fountain', 'Whispering Fountain', 'garden', 'epic', 720, 35, 'Two tiers of water gossiping about the weather.', [
    cy(0.88, 0.8, 0.3, [0, 0.15, 0], STONE), tr(0.84, 0.06, [0, 0.31, 0], '#d6cfc2', { rot: [Q, 0, 0] }), cy(0.78, 0.78, 0.03, [0, 0.28, 0], WATER), cy(0.13, 0.2, 0.6, [0, 0.55, 0], STONE), cy(0.46, 0.2, 0.14, [0, 0.86, 0], STONE), cy(0.4, 0.4, 0.03, [0, 0.925, 0], WATER), cy(0.06, 0.09, 0.26, [0, 1.06, 0], STONE), cy(0.2, 0.09, 0.09, [0, 1.22, 0], STONE), sp(0.1, [0, 1.3, 0], WATER), disc(0.12, 0.5, 0.3, GREEN, 0, [1, 1]), sp(0.13, [-0.42, 0.29, 0.36], GREEN, { scale: [1, 0.2, 1] }), sp(0.05, [-0.42, 0.34, 0.36], '#f7a8c4')
  ], { fp: [2, 2] }],
  ['outdoor_swing_seat', 'Garden Swing Seat', 'garden', 'rare', 420, 38, 'Room for two and a long quiet evening.', [
    cy(0.04, 0.05, 1.8, [-0.86, 0.88, 0.2], BENCH_D, { rot: [-0.24, 0, 0] }), cy(0.04, 0.05, 1.8, [-0.86, 0.88, -0.2], BENCH_D, { rot: [0.24, 0, 0] }), cy(0.04, 0.05, 1.8, [0.86, 0.88, 0.2], BENCH_D, { rot: [-0.24, 0, 0] }), cy(0.04, 0.05, 1.8, [0.86, 0.88, -0.2], BENCH_D, { rot: [0.24, 0, 0] }), cy(0.045, 0.045, 1.84, [0, 1.74, 0], BENCH_D, { rot: [0, 0, Q] }), rb(1.3, 0.08, 0.5, [0, 0.46, 0], BENCH), rb(1.3, 0.44, 0.07, [0, 0.74, -0.24], BENCH), rb(1.2, 0.1, 0.44, [0, 0.54, 0.02], '#ffd98a'), bx(0.02, 1.2, 0.02, [-0.6, 1.12, 0], WHITEWASH), bx(0.02, 1.2, 0.02, [0.6, 1.12, 0], WHITEWASH), rb(1.7, 0.05, 0.8, [0, 1.8, 0], '#a8dcc8')
  ], { fp: [2, 1] }],
  ['outdoor_splash_bath', 'Splash Hour Bird Bath', 'garden', 'uncommon', 160, 6, 'Booked solid by sparrows from seven to nine.', [
    cy(0.2, 0.26, 0.08, [0, 0.04, 0], STONE_D), cy(0.08, 0.13, 0.56, [0, 0.34, 0], STONE), cy(0.38, 0.16, 0.14, [0, 0.67, 0], STONE), cy(0.32, 0.32, 0.03, [0, 0.735, 0], WATER), sp(0.07, [0.24, 0.8, 0.06], '#6fa8c9'), sp(0.045, [0.2, 0.88, 0.08], '#6fa8c9'), cn(0.018, 0.05, [0.15, 0.88, 0.1], '#ffb43b', { rot: [0, 0, Q] }), sp(0.1, [-0.2, 0.08, 0.16], GREEN)
  ]],
  ['plant_strawberry_tower', 'Strawberry Tower', 'plants', 'uncommon', 150, 16, 'Three pots tall and never quite enough strawberries.', [
    cy(0.3, 0.24, 0.24, [0, 0.12, 0], POT), cy(0.22, 0.18, 0.22, [0, 0.4, 0], POT), cy(0.15, 0.12, 0.2, [0, 0.66, 0], POT), tr(0.25, 0.06, [0, 0.26, 0], GREEN, { rot: [Q, 0, 0] }), tr(0.18, 0.05, [0, 0.53, 0], GREEN, { rot: [Q, 0, 0] }), sp(0.15, [0, 0.82, 0], GREEN), cn(0.04, 0.08, [0.2, 0.2, 0.22], '#e8505b', { rot: [Math.PI, 0, 0] }), cn(0.04, 0.08, [-0.24, 0.2, 0.17], '#e8505b', { rot: [Math.PI, 0, 0] }), cn(0.04, 0.08, [0.04, 0.47, 0.23], '#e8505b', { rot: [Math.PI, 0, 0] }), cn(0.035, 0.07, [-0.1, 0.78, 0.12], '#e8505b', { rot: [Math.PI, 0, 0] }), sp(0.03, [0.09, 0.9, 0.09], '#ffffff')
  ]],
  ['outdoor_mushroom_path_light', 'Mushroom Path Light', 'garden', 'common', 90, 7, 'A small glow at ankle height, so nobody trips over a hedgehog.', [
    cy(0.13, 0.16, 0.04, [0, 0.02, 0], STONE_D), cy(0.04, 0.05, 0.34, [0, 0.2, 0], WHITEWASH), sp(0.17, [0, 0.4, 0], '#ffe0a0', { emissive: '#d99a30', scale: [1, 0.6, 1] }), sp(0.07, [0.13, 0.05, 0.08], GREEN), sp(0.05, [-0.12, 0.04, 0.1], GREEN_D)
  ], { src: ['shop', 'gift'] }]
]);

export const STYLE_SET_ITEMS: ItemDef[] = [...KITCHEN, ...BATHROOM, ...READING, ...MUSIC, ...CRAFT, ...TEA, ...GARDEN];
