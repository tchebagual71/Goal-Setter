/** Furnishing sets themed after the eight islands. OWNER: progression (interiors). */
import type { ItemDef } from '../../core/types';
import { bx, cn, cp, cy, dd, ic, legs, rb, sp, tr } from '../models';
import { disc, face, furnishSet, mat, QUARTER as Q } from './furnishKit';

/* ---------------- Clover Cottage (Sprout Cove) ---------------- */
const OAK = '#c99a6b', OAK_D = '#a97b52', BUTTER = '#ffe3a3', CLOVER = '#8fd17e', CLOVER_D = '#5fae6a', MILK = '#fdf6e9', POPPY = '#e76f6f';

const COTTAGE = furnishSet('cottage', [
  ['furniture_clover_settee', 'Clover Settee', 'seating', 'uncommon', 190, 4, 'A two-seat settee with a curved oak back. There is always room for one more.', [
    rb(1.6, 0.16, 0.7, [0, 0.36, 0], OAK),
    rb(0.72, 0.15, 0.6, [-0.37, 0.5, 0.03], CLOVER),
    rb(0.72, 0.15, 0.6, [0.37, 0.5, 0.03], CLOVER),
    rb(1.6, 0.42, 0.1, [0, 0.72, -0.31], OAK),
    cy(0.36, 0.36, 0.1, [0, 0.9, -0.31], OAK, { rot: [Q, 0, 0] }),
    sp(0.07, [0, 1.08, -0.25], CLOVER_D), sp(0.07, [-0.08, 0.96, -0.25], CLOVER_D), sp(0.07, [0.08, 0.96, -0.25], CLOVER_D),
    rb(0.3, 0.26, 0.1, [-0.52, 0.7, -0.18], BUTTER, { rot: [0.2, 0, 0.12] }),
    ...legs(1.5, 0.62, 0.3, 0.04, OAK_D)
  ], { fp: [2, 1] }],
  ['furniture_clover_breakfast_table', 'Breakfast Nook Table', 'tables', 'common', 120, 1, 'Scrubbed oak with a green runner. Mornings start here, whenever morning is.', [
    rb(1.7, 0.08, 0.85, [0, 0.7, 0], OAK), bx(0.5, 0.012, 0.87, [0, 0.745, 0], CLOVER), bx(0.36, 0.016, 0.88, [0, 0.745, 0], MILK),
    bx(1.4, 0.1, 0.05, [0, 0.58, 0.32], OAK_D), bx(1.4, 0.1, 0.05, [0, 0.58, -0.32], OAK_D),
    ...legs(1.6, 0.78, 0.66, 0.05, OAK_D)
  ], { fp: [2, 1], top: 0.75 }],
  ['furniture_patchwork_bed', 'Patchwork Dream Bed', 'beds', 'uncommon', 280, 6, 'A big bed under a quilt of saved scraps. Every square has a story.', [
    rb(1.6, 0.28, 1.9, [0, 0.2, 0], OAK), rb(1.5, 0.18, 1.8, [0, 0.42, 0], MILK),
    rb(1.56, 0.1, 1.25, [0, 0.52, 0.3], '#8fc9e8'),
    bx(0.36, 0.02, 0.36, [-0.5, 0.575, 0.05], BUTTER), bx(0.36, 0.02, 0.36, [0.12, 0.575, 0.05], '#f4a6a6'), bx(0.36, 0.02, 0.36, [-0.18, 0.575, 0.52], CLOVER), bx(0.36, 0.02, 0.36, [0.46, 0.575, 0.52], BUTTER),
    rb(0.6, 0.14, 0.34, [-0.36, 0.56, -0.7], '#ffffff'), rb(0.6, 0.14, 0.34, [0.36, 0.56, -0.7], '#ffffff'),
    rb(1.6, 0.8, 0.1, [0, 0.55, -0.93], OAK_D), cy(0.45, 0.45, 0.1, [0, 0.9, -0.93], OAK_D, { rot: [Q, 0, 0] }), rb(1.6, 0.4, 0.09, [0, 0.32, 0.93], OAK_D)
  ], { fp: [2, 2] }],
  ['furniture_plate_dresser', 'Grandma Plate Dresser', 'storage', 'uncommon', 240, 7, 'Cupboard below, best plates above. The best plates are for every day.', [
    rb(0.92, 0.8, 0.46, [0, 0.42, 0], MILK), bx(0.98, 0.06, 0.5, [0, 0.85, 0], OAK),
    bx(0.02, 0.6, 0.02, [0, 0.42, 0.235], OAK_D), sp(0.03, [-0.08, 0.46, 0.25], OAK_D), sp(0.03, [0.08, 0.46, 0.25], OAK_D),
    bx(0.9, 0.86, 0.05, [0, 1.3, -0.19], MILK), bx(0.94, 0.05, 0.26, [0, 1.28, -0.09], OAK), bx(0.98, 0.07, 0.3, [0, 1.75, -0.08], OAK),
    face(0.14, 0.03, -0.24, 1.46, -0.11, '#8fc9e8'), face(0.14, 0.03, 0.1, 1.46, -0.11, '#f4a6a6'), face(0.06, 0.04, -0.24, 1.46, -0.1, '#ffffff'), face(0.06, 0.04, 0.1, 1.46, -0.1, '#ffffff'),
    cy(0.07, 0.05, 0.12, [-0.22, 0.95, 0.02], POPPY), sp(0.1, [0.2, 0.95, 0.02], BUTTER)
  ]],
  ['decor_clover_patch_rug', 'Lucky Leaf Rug', 'rugs', 'common', 90, 2, 'Four soft leaves and one tiny stem. Luck not guaranteed, comfort is.', [
    disc(0.52, -0.42, -0.42, CLOVER, 0), disc(0.52, 0.42, -0.42, CLOVER, 0), disc(0.52, -0.42, 0.42, CLOVER, 0), disc(0.52, 0.42, 0.42, CLOVER, 0),
    disc(0.3, -0.42, -0.42, '#b7e4a4', 1), disc(0.3, 0.42, -0.42, '#b7e4a4', 1), disc(0.3, -0.42, 0.42, '#b7e4a4', 1), disc(0.3, 0.42, 0.42, '#b7e4a4', 1),
    disc(0.16, 0, 0, MILK, 2)
  ], { fp: [2, 2], mount: 'rug' }],
  ['lighting_milk_jug_lamp', 'Milk Jug Lamp', 'lamps', 'common', 80, 1, 'An old jug with a gingham shade. Glows like warm milk.', [
    cy(0.09, 0.12, 0.2, [0, 0.1, 0], '#8fc9e8'), cy(0.06, 0.09, 0.08, [0, 0.24, 0], '#8fc9e8'), tr(0.06, 0.014, [0.13, 0.15, 0], '#8fc9e8'),
    cy(0.012, 0.012, 0.1, [0, 0.32, 0], OAK_D), cy(0.1, 0.18, 0.18, [0, 0.44, 0], MILK, { emissive: '#c08a3a' }), cy(0.182, 0.188, 0.03, [0, 0.355, 0], POPPY), sp(0.05, [0, 0.36, 0], '#fff1b8', { emissive: '#ffe08a' })
  ], { mount: 'small', src: ['shop', 'gift'] }],
  ['plant_windowsill_herbs', 'Windowsill Herbs', 'plants', 'common', 55, 0, 'Basil, thyme and one mystery sprout. Smells like supper.', [
    bx(0.62, 0.03, 0.24, [0, 0.015, 0], OAK),
    cy(0.09, 0.07, 0.14, [-0.2, 0.1, 0], '#d98b62'), cy(0.09, 0.07, 0.14, [0, 0.1, 0], '#d98b62'), cy(0.09, 0.07, 0.14, [0.2, 0.1, 0], '#d98b62'),
    sp(0.1, [-0.2, 0.24, 0], CLOVER_D), dd(0.1, [0, 0.25, 0], CLOVER), cn(0.07, 0.24, [0.2, 0.28, 0], '#a6cf6b'), sp(0.025, [0.02, 0.35, 0.04], '#ffffff')
  ], { mount: 'small', src: ['shop', 'gift'] }],
  ['wall_pressed_flower_frame', 'Pressed Flower Frame', 'wall', 'common', 60, 0, 'Three flowers from a very good walk, kept behind glass.', [
    rb(0.62, 0.48, 0.05, [0, 0, 0.025], OAK), bx(0.5, 0.36, 0.02, [0, 0, 0.05], MILK),
    bx(0.012, 0.2, 0.01, [-0.14, -0.05, 0.062], CLOVER_D), bx(0.012, 0.24, 0.01, [0, -0.03, 0.062], CLOVER_D), bx(0.012, 0.18, 0.01, [0.14, -0.06, 0.062], CLOVER_D),
    face(0.05, 0.016, -0.14, 0.06, 0.066, '#f7a8c4'), face(0.06, 0.016, 0, 0.1, 0.066, '#ffd166'), face(0.05, 0.016, 0.14, 0.04, 0.066, '#8fc9e8')
  ]],
  ['wall_little_house_clock', 'Little House Clock', 'wall', 'uncommon', 130, 5, 'A tiny cottage that tells time. Someone small lives behind the door.', [
    rb(0.36, 0.3, 0.12, [0, -0.02, 0.06], OAK), rb(0.34, 0.06, 0.18, [-0.1, 0.17, 0.09], POPPY, { rot: [0, 0, 0.62] }), rb(0.34, 0.06, 0.18, [0.1, 0.17, 0.09], POPPY, { rot: [0, 0, -0.62] }),
    face(0.11, 0.03, 0, 0, 0.13, MILK), bx(0.016, 0.07, 0.01, [0, 0.03, 0.15], '#4a3f35'), bx(0.05, 0.016, 0.01, [0.02, 0, 0.15], '#4a3f35'),
    sp(0.02, [0, 0.14, 0.13], BUTTER), cy(0.008, 0.008, 0.12, [-0.08, -0.22, 0.06], OAK_D), cn(0.03, 0.06, [-0.08, -0.25, 0.06], BUTTER), cy(0.008, 0.008, 0.08, [0.08, -0.2, 0.06], OAK_D), cn(0.03, 0.06, [0.08, -0.23, 0.06], BUTTER)
  ]]
]);

/* ---------------- Peach Orchard (Blossom Key) ---------------- */
const CHERRY = '#c98a7a', PEACH = '#ffb38a', PEACH_L = '#ffd9c0', BLUSH = '#f7a8c4', LEAF = '#7fbf72', CRATE = '#dcb483';

const ORCHARD = furnishSet('orchard', [
  ['furniture_peach_half_chair', 'Peach Half Chair', 'seating', 'uncommon', 210, 11, 'A round chair shaped like half a peach. The pit is the pillow.', [
    sp(0.46, [0, 0.46, -0.04], PEACH, { scale: [1, 0.95, 0.75] }), sp(0.38, [0, 0.52, 0.14], PEACH_L, { scale: [1, 0.92, 0.62] }),
    sp(0.14, [0, 0.52, 0.34], '#b5714f', { scale: [1, 1.2, 0.5] }), cy(0.3, 0.34, 0.08, [0, 0.04, 0], CHERRY),
    cy(0.02, 0.025, 0.14, [0, 0.92, -0.08], '#8a6247'), sp(0.1, [0.1, 0.96, -0.08], LEAF, { scale: [1.4, 0.35, 0.8], rot: [0, 0, 0.3] })
  ]],
  ['furniture_crate_bench', 'Fruit Crate Bench', 'seating', 'common', 110, 10, 'Two sturdy crates, one plank, one long cushion. Picked fresh.', [
    bx(0.6, 0.38, 0.5, [-0.5, 0.2, 0], CRATE), bx(0.6, 0.38, 0.5, [0.5, 0.2, 0], CRATE), bx(0.62, 0.04, 0.52, [-0.5, 0.2, 0], CHERRY), bx(0.62, 0.04, 0.52, [0.5, 0.2, 0], CHERRY),
    rb(1.75, 0.05, 0.58, [0, 0.42, 0], '#b98b5e'), rb(1.65, 0.11, 0.52, [0, 0.5, 0], BLUSH), bx(0.08, 0.115, 0.53, [-0.4, 0.5, 0], '#ffffff'), bx(0.08, 0.115, 0.53, [0.4, 0.5, 0], '#ffffff')
  ], { fp: [2, 1] }],
  ['furniture_cider_barrel_table', 'Cider Barrel Table', 'tables', 'common', 140, 12, 'A retired barrel with a round top. It still smells faintly of apples.', [
    cy(0.28, 0.24, 0.32, [0, 0.5, 0], CHERRY), cy(0.24, 0.28, 0.32, [0, 0.18, 0], CHERRY),
    cy(0.29, 0.29, 0.04, [0, 0.34, 0], '#8c8f94'), cy(0.265, 0.26, 0.04, [0, 0.6, 0], '#8c8f94'), cy(0.26, 0.265, 0.04, [0, 0.08, 0], '#8c8f94'),
    cy(0.46, 0.46, 0.06, [0, 0.7, 0], CRATE), cy(0.03, 0.03, 0.1, [0, 0.24, 0.3], '#8a6247', { rot: [Q, 0, 0] })
  ], { top: 0.73 }],
  ['furniture_ladder_shelf', 'Picking Ladder Shelf', 'storage', 'uncommon', 230, 14, 'An orchard ladder that retired into a shelf. Very well read.', [
    bx(0.05, 1.75, 0.06, [-0.4, 0.86, -0.02], CHERRY, { rot: [-0.16, 0, 0] }), bx(0.05, 1.75, 0.06, [0.4, 0.86, -0.02], CHERRY, { rot: [-0.16, 0, 0] }),
    bx(0.86, 0.04, 0.42, [0, 0.32, 0.02], CRATE), bx(0.86, 0.04, 0.34, [0, 0.8, -0.05], CRATE), bx(0.86, 0.04, 0.26, [0, 1.28, -0.12], CRATE),
    rb(0.34, 0.2, 0.26, [-0.16, 0.44, 0.04], PEACH_L), sp(0.09, [0.2, 0.43, 0.06], PEACH), sp(0.09, [0.31, 0.42, -0.04], PEACH),
    bx(0.07, 0.24, 0.18, [-0.26, 0.94, -0.06], BLUSH), bx(0.07, 0.22, 0.18, [-0.18, 0.93, -0.06], '#8fc9e8'), cy(0.08, 0.06, 0.12, [0.2, 0.88, -0.05], '#ffffff'), sp(0.11, [0.2, 1.0, -0.05], LEAF), cy(0.09, 0.09, 0.18, [0, 1.39, -0.12], '#ffe3a3')
  ]],
  ['decor_petal_drift_rug', 'Petal Drift Rug', 'rugs', 'common', 110, 13, 'Looks as if the tree outside leaned in and let go.', [
    mat(1.8, 1.8, 0, 0, PEACH_L, 0), mat(1.6, 1.6, 0, 0, '#fff3ea', 1),
    disc(0.16, -0.5, -0.4, BLUSH, 2, [1.4, 0.9]), disc(0.13, 0.4, -0.52, PEACH, 2, [0.9, 1.3]), disc(0.15, 0.2, 0.1, BLUSH, 2, [1.2, 0.8]), disc(0.12, -0.34, 0.42, PEACH, 2, [1.3, 0.9]), disc(0.14, 0.55, 0.5, BLUSH, 2, [0.9, 1.3])
  ], { fp: [2, 2], mount: 'rug' }],
  ['lighting_golden_apple_lamp', 'Golden Apple Lamp', 'lamps', 'common', 120, 16, 'A little glowing apple. One a day keeps the gloom away.', [
    cy(0.12, 0.14, 0.04, [0, 0.02, 0], CHERRY), sp(0.16, [0, 0.19, 0], '#ffdf8a', { emissive: '#e0a030', scale: [1, 0.92, 1] }), cy(0.015, 0.02, 0.09, [0, 0.36, 0], '#8a6247'), sp(0.07, [0.07, 0.38, 0], LEAF, { scale: [1.4, 0.3, 0.8], rot: [0, 0, 0.3] })
  ], { mount: 'small', src: ['shop', 'gift'] }],
  ['decor_peach_basket', 'Basket of Peaches', 'decor', 'common', 70, 10, 'Six peaches and a promise of pie.', [
    cy(0.22, 0.16, 0.18, [0, 0.09, 0], CRATE), tr(0.21, 0.025, [0, 0.18, 0], '#b98b5e', { rot: [Q, 0, 0] }), tr(0.2, 0.018, [0, 0.2, 0], '#b98b5e'),
    sp(0.085, [-0.09, 0.21, 0.05], PEACH), sp(0.085, [0.09, 0.21, 0.05], '#ffa07a'), sp(0.085, [0, 0.21, -0.09], PEACH), sp(0.08, [0.01, 0.28, 0.01], '#ffc49a'), sp(0.04, [0.06, 0.34, 0.02], LEAF, { scale: [1.5, 0.4, 0.8] })
  ], { mount: 'small', src: ['shop', 'gift'] }],
  ['wall_blossom_window_box', 'Blossom Window Box', 'wall', 'common', 95, 15, 'A flower box for the inside of the wall. The bees knock politely.', [
    rb(0.72, 0.2, 0.22, [0, -0.12, 0.12], CHERRY), bx(0.66, 0.03, 0.18, [0, -0.02, 0.12], '#6f4b3a'),
    sp(0.11, [-0.24, 0.06, 0.12], LEAF), sp(0.12, [0, 0.07, 0.12], LEAF), sp(0.11, [0.24, 0.06, 0.12], LEAF),
    sp(0.06, [-0.26, 0.16, 0.17], BLUSH), sp(0.06, [-0.1, 0.13, 0.22], '#ffffff'), sp(0.065, [0.05, 0.19, 0.16], BLUSH), sp(0.055, [0.2, 0.13, 0.22], PEACH), sp(0.055, [0.3, 0.16, 0.13], '#ffffff'), cn(0.05, 0.2, [-0.33, -0.16, 0.22], LEAF, { rot: [Math.PI, 0, 0] })
  ]],
  ['wall_branch_vase', 'Blossom Branch Vase', 'wall', 'uncommon', 150, 18, 'One branch, one hook, one whole spring.', [
    cn(0.09, 0.28, [0, -0.1, 0.08], '#8fc9e8', { rot: [Math.PI, 0, 0] }), tr(0.08, 0.015, [0, 0.03, 0.08], '#ffffff', { rot: [Q, 0, 0] }),
    cy(0.012, 0.016, 0.36, [0.07, 0.12, 0.08], '#8a6247', { rot: [0, 0, -0.5] }), cy(0.01, 0.012, 0.24, [-0.07, 0.12, 0.08], '#8a6247', { rot: [0, 0, 0.6] }),
    ic(0.06, [0.16, 0.24, 0.09], BLUSH), ic(0.05, [0.08, 0.16, 0.11], '#ffe0ec'), ic(0.05, [-0.14, 0.2, 0.09], BLUSH), ic(0.04, [-0.05, 0.12, 0.12], '#ffe0ec'), ic(0.045, [0.21, 0.14, 0.09], '#ffe0ec')
  ]]
]);

/* ---------------- Driftwood Bay (Pebble Shoals) ---------------- */
const DRIFT = '#dccfb8', DRIFT_D = '#b9a88c', AQUA = '#9fdcd6', AQUA_D = '#5cbcb8', NAVY = '#4f6d8f', CORAL = '#ff9f8a', SAND = '#fbe9bd';

const SEASIDE = furnishSet('seaside', [
  ['furniture_clam_loveseat', 'Clamshell Loveseat', 'seating', 'rare', 360, 28, 'A giant shell that opened just enough for two and a blanket.', [
    cy(0.8, 0.62, 0.3, [0, 0.2, 0.02], CORAL, { scale: [1.05, 1, 0.5] }), rb(1.36, 0.14, 0.58, [0, 0.4, 0.06], '#fff3ea'),
    cy(0.78, 0.78, 0.12, [0, 0.62, -0.28], CORAL, { rot: [Q - 0.18, 0, 0], scale: [1, 1, 0.8] }),
    cp(0.05, 0.62, [0, 0.8, -0.24], '#ffd0c2', { rot: [-0.18, 0, 0] }), cp(0.05, 0.56, [-0.27, 0.76, -0.23], '#ffd0c2', { rot: [-0.18, 0, 0.34] }), cp(0.05, 0.56, [0.27, 0.76, -0.23], '#ffd0c2', { rot: [-0.18, 0, -0.34] }),
    cp(0.05, 0.42, [-0.5, 0.66, -0.22], '#ffd0c2', { rot: [-0.18, 0, 0.7] }), cp(0.05, 0.42, [0.5, 0.66, -0.22], '#ffd0c2', { rot: [-0.18, 0, -0.7] }), sp(0.14, [0.42, 0.56, 0.02], '#fffaf0')
  ], { fp: [2, 1] }],
  ['furniture_surfboard_table', 'Surfboard Table', 'tables', 'uncommon', 220, 30, 'It caught its last wave years ago and has held snacks ever since.', [
    cy(0.42, 0.42, 0.06, [0, 0.5, 0], AQUA, { scale: [2.15, 1, 1] }), cy(0.42, 0.42, 0.064, [0, 0.5, 0], SAND, { scale: [2.0, 1, 0.22] }), cy(0.42, 0.42, 0.068, [0, 0.5, 0], CORAL, { scale: [1.94, 1, 0.07] }),
    bx(0.08, 0.5, 0.5, [-0.45, 0.24, 0], DRIFT_D, { rot: [0, 0, 0.16] }), bx(0.08, 0.5, 0.5, [0.45, 0.24, 0], DRIFT_D, { rot: [0, 0, -0.16] })
  ], { fp: [2, 1], top: 0.535 }],
  ['furniture_rowboat_bed', 'Rowboat Bed', 'beds', 'uncommon', 330, 33, 'Climb aboard. Destination: a very good night.', [
    rb(0.95, 0.42, 1.7, [0, 0.28, 0.02], NAVY), cn(0.48, 0.42, [0, 0.28, 0.93], NAVY, { rot: [Q, 0, 0], scale: [1, 1, 0.45] }), rb(0.99, 0.07, 1.74, [0, 0.49, 0.02], '#fdf6e9'),
    rb(0.8, 0.12, 1.55, [0, 0.52, 0.02], '#ffffff'), rb(0.82, 0.08, 0.95, [0, 0.58, 0.3], AQUA), bx(0.83, 0.085, 0.08, [0, 0.582, 0.05], '#ffffff'), rb(0.56, 0.13, 0.3, [0, 0.62, -0.6], CORAL),
    bx(0.99, 0.5, 0.07, [0, 0.62, -0.88], DRIFT), cy(0.025, 0.025, 1.5, [0.55, 0.44, 0.1], DRIFT, { rot: [Q, 0, 0] }), bx(0.05, 0.16, 0.34, [0.55, 0.44, 0.8], DRIFT)
  ], { fp: [1, 2] }],
  ['furniture_crab_pot_side_table', 'Lobster Pot Side Table', 'tables', 'common', 120, 26, 'The lobster moved out years ago and left a nice review.', [
    ...legs(0.62, 0.62, 0.5, 0.03, DRIFT_D), bx(0.6, 0.03, 0.03, [0, 0.16, 0.27], DRIFT_D), bx(0.6, 0.03, 0.03, [0, 0.32, 0.27], DRIFT_D), bx(0.03, 0.03, 0.56, [0.27, 0.16, 0], DRIFT_D), bx(0.03, 0.03, 0.56, [-0.27, 0.32, 0], DRIFT_D),
    rb(0.7, 0.06, 0.7, [0, 0.52, 0], DRIFT), sp(0.1, [0.1, 0.1, 0.05], CORAL), sp(0.09, [-0.12, 0.09, -0.05], AQUA_D), tr(0.13, 0.02, [0, 0.02, 0], '#e8d3a8', { rot: [Q, 0, 0] })
  ], { top: 0.55 }],
  ['decor_tide_ripple_rug', 'Low Tide Rug', 'rugs', 'uncommon', 150, 31, 'Sand on one side, sea on the other. Feet pick a favorite.', [
    mat(1.86, 1.86, 0, 0, SAND, 0), mat(1.86, 1.1, 0, -0.38, AQUA, 1), mat(1.86, 0.6, 0, -0.63, AQUA_D, 2),
    disc(0.24, -0.62, 0.17, '#ffffff', 2, [1.3, 0.35]), disc(0.24, 0, 0.17, '#ffffff', 2, [1.3, 0.35]), disc(0.24, 0.62, 0.17, '#ffffff', 2, [1.3, 0.35]),
    disc(0.07, -0.5, 0.6, CORAL, 1), disc(0.05, 0.42, 0.55, '#ffffff', 1), disc(0.05, 0.56, 0.7, DRIFT_D, 1)
  ], { fp: [2, 2], mount: 'rug' }],
  ['lighting_sea_glass_lamp', 'Sea Glass Lamp', 'lamps', 'common', 130, 27, 'Pieces of old bottles, polished by patience, lit from inside.', [
    cy(0.13, 0.15, 0.04, [0, 0.02, 0], DRIFT), dd(0.13, [0, 0.17, 0], '#a8e6dc', { emissive: '#3f9f94' }), dd(0.09, [0.03, 0.34, 0.01], '#cfeedd', { emissive: '#5fae8c' }), dd(0.06, [-0.01, 0.46, 0], '#bfe6ff', { emissive: '#5a9cc4' }), sp(0.02, [0, 0.53, 0], SAND)
  ], { mount: 'small', src: ['shop', 'gift'] }],
  ['wall_porthole_mirror', 'Porthole Mirror', 'wall', 'uncommon', 180, 29, 'A round brass mirror. The view through it is always you, doing fine.', [
    tr(0.21, 0.045, [0, 0, 0.05], '#e8b54a'), face(0.2, 0.03, 0, 0, 0.03, '#cfeeff'), bx(0.03, 0.24, 0.012, [-0.05, 0.02, 0.05], '#ffffff', { rot: [0, 0, -0.6] }), bx(0.02, 0.16, 0.012, [0.05, -0.02, 0.05], '#ffffff', { rot: [0, 0, -0.6] }),
    sp(0.025, [0, 0.21, 0.09], '#c98a12'), sp(0.025, [0, -0.21, 0.09], '#c98a12'), sp(0.025, [0.21, 0, 0.09], '#c98a12'), sp(0.025, [-0.21, 0, 0.09], '#c98a12')
  ]],
  ['wall_oar_coat_rack', 'Oar Coat Rack', 'wall', 'common', 100, 32, 'Holds hats, coats and one very small life jacket.', [
    cy(0.025, 0.025, 1.1, [-0.05, 0.08, 0.05], DRIFT, { rot: [0, 0, Q] }), rb(0.4, 0.17, 0.05, [0.62, 0.08, 0.05], CORAL), bx(0.06, 0.175, 0.055, [0.56, 0.08, 0.05], '#ffffff'),
    cy(0.015, 0.015, 0.12, [-0.45, 0.04, 0.1], '#8a6247', { rot: [1.1, 0, 0] }), cy(0.015, 0.015, 0.12, [-0.1, 0.04, 0.1], '#8a6247', { rot: [1.1, 0, 0] }), cy(0.015, 0.015, 0.12, [0.25, 0.04, 0.1], '#8a6247', { rot: [1.1, 0, 0] }),
    rb(0.24, 0.24, 0.07, [-0.45, -0.1, 0.1], '#ffd166'), cy(0.17, 0.17, 0.03, [0.25, -0.04, 0.12], '#f2dcae', { rot: [Q, 0, 0] }), sp(0.09, [0.25, -0.04, 0.13], '#f2dcae', { scale: [1, 1, 0.8] })
  ], { fp: [2, 1] }]
]);

/* ---------------- Fern Hollow (Mossy Hollow) ---------------- */
const BARK = '#8a6247', BARK_D = '#6f4b3a', MOSS = '#7fae6a', FERN = '#4f9e5a', CAP = '#e07a5f', RING = '#e8cfa0';

const FOREST = furnishSet('forest', [
  ['furniture_stump_seat', 'Hundred Ring Stump', 'seating', 'common', 90, 45, 'Count the rings while you count your blessings.', [
    cy(0.32, 0.38, 0.42, [0, 0.21, 0], BARK), cy(0.29, 0.29, 0.03, [0, 0.43, 0], RING), cy(0.2, 0.2, 0.034, [0, 0.43, 0], '#d9b38c'), cy(0.1, 0.1, 0.038, [0, 0.43, 0], RING),
    sp(0.14, [0.3, 0.06, 0.12], BARK, { scale: [1.4, 0.7, 0.8] }), sp(0.13, [-0.28, 0.06, 0.18], BARK, { scale: [1.2, 0.7, 1] }), sp(0.12, [-0.24, 0.3, 0.2], MOSS, { scale: [1, 1.2, 0.5] }), cy(0.02, 0.025, 0.1, [0.32, 0.18, 0.24], '#f7ecd8'), sp(0.06, [0.32, 0.24, 0.24], CAP, { scale: [1, 0.6, 1] })
  ], { src: ['shop', 'gift'] }],
  ['furniture_canopy_nest_bed', 'Leafy Canopy Bed', 'beds', 'rare', 520, 55, 'Branches for posts, leaves for a ceiling, moss-green for dreaming.', [
    rb(1.6, 0.26, 1.85, [0, 0.2, 0], BARK), rb(1.5, 0.18, 1.75, [0, 0.41, 0], '#fdf6e9'), rb(1.55, 0.1, 1.15, [0, 0.51, 0.3], MOSS), rb(1.2, 0.14, 0.34, [0, 0.55, -0.66], '#ffffff'),
    cy(0.05, 0.07, 1.8, [-0.8, 0.9, -0.88], BARK_D), cy(0.05, 0.07, 1.8, [0.8, 0.9, -0.88], BARK_D), cy(0.035, 0.05, 0.9, [-0.8, 0.45, 0.88], BARK_D), cy(0.035, 0.05, 0.9, [0.8, 0.45, 0.88], BARK_D),
    cy(0.04, 0.04, 1.7, [0, 1.76, -0.88], BARK_D, { rot: [0, 0, Q] }), dd(0.34, [-0.62, 1.82, -0.8], FERN), dd(0.38, [0, 1.92, -0.82], MOSS), dd(0.34, [0.62, 1.82, -0.8], FERN), sp(0.06, [0.24, 1.66, -0.5], '#ffd166', { emissive: '#d99a20' }), sp(0.06, [-0.34, 1.6, -0.5], '#ffd166', { emissive: '#d99a20' })
  ], { fp: [2, 2] }],
  ['furniture_root_table', 'Old Root Table', 'tables', 'uncommon', 250, 48, 'A slab of oak resting on roots that never quite stopped growing.', [
    cy(0.46, 0.43, 0.08, [0, 0.62, 0], RING, { scale: [1.85, 1, 0.95] }), cy(0.47, 0.47, 0.05, [0, 0.6, 0], BARK, { scale: [1.85, 1, 0.95] }), cy(0.3, 0.3, 0.084, [0, 0.62, 0], '#d9b38c', { scale: [1.85, 1, 0.95] }),
    cy(0.14, 0.2, 0.56, [0, 0.3, 0], BARK), cp(0.07, 0.46, [0.34, 0.16, 0.12], BARK, { rot: [0, 0, 1.0] }), cp(0.07, 0.46, [-0.34, 0.16, -0.1], BARK, { rot: [0, 0, -1.0] }), cp(0.06, 0.2, [0.02, 0.1, 0.26], BARK, { rot: [-1.0, 0, 0] }), sp(0.1, [-0.14, 0.18, 0.16], MOSS)
  ], { fp: [2, 1], top: 0.665 }],
  ['furniture_acorn_chest', 'Acorn Chest', 'storage', 'uncommon', 230, 50, 'Where a sensible squirrel would keep the winter blankets.', [
    sp(0.4, [0, 0.34, 0], '#c98f5a', { scale: [1, 0.85, 0.85] }), cy(0.16, 0.24, 0.08, [0, 0.04, 0], BARK_D), sp(0.45, [0, 0.52, 0], BARK, { scale: [1, 0.6, 0.86] }),
    tr(0.41, 0.045, [0, 0.46, 0], BARK_D, { rot: [Q, 0, 0], scale: [1, 0.86, 1] }), cy(0.03, 0.04, 0.16, [0.02, 0.84, 0], BARK_D, { rot: [0, 0, -0.2] }), rb(0.14, 0.14, 0.05, [0, 0.42, 0.38], '#e8b54a'), sp(0.08, [0.1, 0.86, 0], MOSS, { scale: [1.5, 0.35, 0.8] })
  ]],
  ['decor_fallen_leaf_rug', 'Fallen Leaf Rug', 'rugs', 'common', 130, 47, 'One enormous leaf, sweeping not required.', [
    disc(0.62, 0, 0.12, MOSS, 0, [1.05, 1.25]), disc(0.42, 0, -0.52, MOSS, 0, [1, 1]), mat(0.05, 1.7, 0, 0.02, '#c9dfa8', 2),
    mat(0.04, 0.62, 0.2, 0.3, '#c9dfa8', 2, 0.9), mat(0.04, 0.62, -0.2, 0.3, '#c9dfa8', 2, -0.9), mat(0.04, 0.5, 0.17, -0.12, '#c9dfa8', 2, 0.9), mat(0.04, 0.5, -0.17, -0.12, '#c9dfa8', 2, -0.9), mat(0.09, 0.2, 0, 0.92, BARK, 1)
  ], { fp: [2, 2], mount: 'rug' }],
  ['lighting_toadstool_lamp', 'Toadstool Floor Lamp', 'lamps', 'uncommon', 210, 46, 'It grew here overnight and nobody had the heart to move it.', [
    cy(0.22, 0.26, 0.06, [0, 0.03, 0], MOSS), cy(0.05, 0.09, 1.0, [0, 0.55, 0], '#f7ecd8'), sp(0.36, [0, 1.1, 0], CAP, { scale: [1, 0.62, 1] }), cy(0.33, 0.3, 0.05, [0, 1.04, 0], '#fff1c8', { emissive: '#ffd070' }),
    sp(0.06, [0.14, 1.27, 0.14], '#fdf6e9', { scale: [1, 0.5, 1] }), sp(0.06, [-0.17, 1.24, 0.13], '#fdf6e9', { scale: [1, 0.5, 1] }), sp(0.05, [0.02, 1.2, 0.29], '#fdf6e9', { scale: [1, 0.8, 0.6] }), sp(0.1, [0.17, 0.07, 0.1], FERN)
  ]],
  ['decor_moss_terrarium', 'Pocket Forest Terrarium', 'decor', 'uncommon', 160, 52, 'A whole forest that fits beside your teacup.', [
    cy(0.17, 0.19, 0.05, [0, 0.025, 0], BARK), cy(0.15, 0.15, 0.06, [0, 0.08, 0], '#6f4b3a'), sp(0.13, [0, 0.11, 0], MOSS, { scale: [1, 0.5, 1] }), cn(0.05, 0.16, [0.04, 0.22, 0], FERN), cn(0.035, 0.1, [-0.06, 0.19, 0.03], '#6cb563'), sp(0.025, [0, 0.17, 0.08], CAP), cy(0.155, 0.155, 0.26, [0, 0.22, 0], '#dff3fb', { opacity: 0.35 }), sp(0.03, [0, 0.38, 0], BARK)
  ], { mount: 'small', src: ['shop', 'drop'] }],
  ['wall_branch_shelf', 'Twig and Trinket Shelf', 'wall', 'common', 120, 49, 'A crooked branch holding up very straight little treasures.', [
    cy(0.035, 0.045, 0.86, [0, -0.1, 0.1], BARK, { rot: [0, 0, Q + 0.06] }), cy(0.02, 0.03, 0.22, [0.34, 0.02, 0.1], BARK, { rot: [0, 0, -0.5] }), rb(0.78, 0.035, 0.2, [0, -0.05, 0.11], RING),
    cy(0.05, 0.04, 0.1, [-0.24, 0.02, 0.11], '#c98f5a'), sp(0.075, [-0.24, 0.11, 0.11], FERN), dd(0.055, [0, 0.01, 0.12], '#a9a39b'), dd(0.035, [0, 0.07, 0.12], '#c4bdb2'), bx(0.05, 0.16, 0.12, [0.17, 0.05, 0.1], CAP), bx(0.045, 0.14, 0.12, [0.225, 0.04, 0.1], '#6c9bd2'), sp(0.05, [0.43, 0.12, 0.1], MOSS)
  ]],
  ['wall_owl_clock', 'Sleepy Owl Clock', 'wall', 'uncommon', 190, 58, 'Wide awake at midnight, dozing at noon. Always right twice.', [
    sp(0.23, [0, -0.02, 0.05], BARK, { scale: [1, 1.12, 0.4] }), sp(0.16, [0, -0.1, 0.11], RING, { scale: [1, 0.9, 0.3] }), face(0.085, 0.03, -0.085, 0.08, 0.14, '#fdf6e9'), face(0.085, 0.03, 0.085, 0.08, 0.14, '#fdf6e9'),
    bx(0.012, 0.055, 0.01, [-0.085, 0.1, 0.16], BARK_D), bx(0.045, 0.012, 0.01, [0.1, 0.08, 0.16], BARK_D), cn(0.03, 0.06, [0, 0.02, 0.17], '#ffb43b', { rot: [Math.PI, 0, 0] }),
    cn(0.06, 0.12, [-0.14, 0.23, 0.05], BARK, { rot: [0, 0, 0.35] }), cn(0.06, 0.12, [0.14, 0.23, 0.05], BARK, { rot: [0, 0, -0.35] })
  ]]
]);

/* ---------------- Lantern Festival (Lantern Bay) ---------------- */
const LACQUER = '#b8473f', LACQ_D = '#8f3430', GILT = '#e8b54a', PAPER = '#fff3d6', INK = '#46403c', PLUM = '#8a5a8f';

const LANTERN = furnishSet('lantern', [
  ['furniture_festival_cushion', 'Festival Floor Cushion', 'seating', 'common', 100, 70, 'A plump square cushion with a gold tassel on every corner.', [
    rb(0.76, 0.16, 0.76, [0, 0.09, 0], LACQUER), rb(0.5, 0.05, 0.5, [0, 0.17, 0], '#d9695f'), sp(0.035, [0, 0.2, 0], GILT),
    cn(0.03, 0.12, [0.38, 0.06, 0.38], GILT), cn(0.03, 0.12, [-0.38, 0.06, 0.38], GILT), cn(0.03, 0.12, [0.38, 0.06, -0.38], GILT), cn(0.03, 0.12, [-0.38, 0.06, -0.38], GILT)
  ], { src: ['shop', 'gift'] }],
  ['furniture_festival_feast_table', 'Night Market Table', 'tables', 'uncommon', 280, 73, 'Low, long and lacquered. Sized for dumplings and long stories.', [
    rb(1.8, 0.07, 0.86, [0, 0.4, 0], LACQUER), bx(1.62, 0.012, 0.68, [0, 0.438, 0], LACQ_D), bx(1.5, 0.016, 0.56, [0, 0.438, 0], LACQUER),
    rb(0.12, 0.36, 0.12, [0.76, 0.19, 0.32], LACQ_D), rb(0.12, 0.36, 0.12, [-0.76, 0.19, 0.32], LACQ_D), rb(0.12, 0.36, 0.12, [0.76, 0.19, -0.32], LACQ_D), rb(0.12, 0.36, 0.12, [-0.76, 0.19, -0.32], LACQ_D),
    bx(1.4, 0.07, 0.03, [0, 0.33, 0.34], GILT), bx(0.1, 0.05, 0.13, [0.76, 0.04, 0.32], GILT), bx(0.1, 0.05, 0.13, [-0.76, 0.04, 0.32], GILT)
  ], { fp: [2, 1], top: 0.445 }],
  ['furniture_lucky_drawer_chest', 'Forty Fortune Chest', 'storage', 'uncommon', 320, 75, 'Many tiny drawers. One has buttons, one has string, one has luck.', [
    rb(0.9, 1.16, 0.44, [0, 0.64, 0], LACQ_D), bx(0.96, 0.06, 0.5, [0, 1.24, 0], LACQUER),
    bx(0.38, 0.24, 0.03, [-0.21, 1.02, 0.22], LACQUER), bx(0.38, 0.24, 0.03, [0.21, 1.02, 0.22], LACQUER), bx(0.38, 0.24, 0.03, [-0.21, 0.72, 0.22], LACQUER), bx(0.38, 0.24, 0.03, [0.21, 0.72, 0.22], LACQUER), bx(0.8, 0.36, 0.03, [0, 0.36, 0.22], LACQUER),
    tr(0.035, 0.01, [-0.21, 1.0, 0.25], GILT), tr(0.035, 0.01, [0.21, 1.0, 0.25], GILT), tr(0.035, 0.01, [-0.21, 0.7, 0.25], GILT), tr(0.035, 0.01, [0.21, 0.7, 0.25], GILT), face(0.09, 0.02, 0, 0.36, 0.24, GILT), bx(0.84, 0.08, 0.4, [0, 0.04, 0], INK)
  ]],
  ['decor_koi_ripple_rug', 'Two Koi Rug', 'rugs', 'uncommon', 210, 74, 'Two fish going round and round, in no hurry at all.', [
    disc(0.94, 0, 0, '#4f8fa8', 0), disc(0.8, 0, 0, '#6fb3c4', 1), disc(0.5, 0, 0, '#8cc9d4', 2),
    disc(0.15, 0.42, -0.1, LACQUER, 3, [0.8, 1.7]), disc(0.09, 0.38, 0.22, LACQUER, 3, [1.3, 0.9]), disc(0.07, 0.42, -0.16, PAPER, 4, [0.8, 1.2]),
    disc(0.15, -0.42, 0.1, PAPER, 3, [0.8, 1.7]), disc(0.09, -0.38, -0.22, PAPER, 3, [1.3, 0.9]), disc(0.07, -0.42, 0.16, '#f28b4b', 4, [0.8, 1.2])
  ], { fp: [2, 2], mount: 'rug' }],
  ['lighting_lantern_tree', 'Lantern Tree', 'lamps', 'rare', 420, 80, 'Three paper lanterns on one tall stand. Instant festival.', [
    cy(0.22, 0.26, 0.07, [0, 0.035, 0], INK), cy(0.028, 0.035, 1.7, [0, 0.9, 0], INK), cy(0.02, 0.02, 0.56, [0.16, 1.62, 0], INK, { rot: [0, 0, Q] }), cy(0.02, 0.02, 0.5, [-0.14, 1.26, 0], INK, { rot: [0, 0, Q] }),
    sp(0.17, [0.36, 1.36, 0], '#ff9d5c', { emissive: '#d9602a', scale: [1, 1.1, 1] }), sp(0.15, [-0.34, 1.02, 0], '#ffd98a', { emissive: '#d99a30', scale: [1, 1.1, 1] }), sp(0.13, [0, 1.82, 0], '#f7a8c4', { emissive: '#c8587f', scale: [1, 1.1, 1] }),
    cy(0.06, 0.06, 0.03, [0.36, 1.56, 0], GILT), cy(0.06, 0.06, 0.03, [-0.34, 1.2, 0], GILT), cn(0.03, 0.12, [0.36, 1.12, 0], GILT), cn(0.03, 0.12, [-0.34, 0.8, 0], GILT)
  ]],
  ['lighting_wish_lantern', 'Tabletop Wish Lantern', 'lamps', 'common', 140, 71, 'Write a wish, tuck it inside, then go and do the first small bit.', [
    rb(0.3, 0.04, 0.3, [0, 0.02, 0], LACQ_D), rb(0.24, 0.28, 0.24, [0, 0.18, 0], PAPER, { emissive: '#c98a3a' }), bx(0.025, 0.3, 0.025, [0.12, 0.18, 0.12], LACQ_D), bx(0.025, 0.3, 0.025, [-0.12, 0.18, 0.12], LACQ_D), bx(0.025, 0.3, 0.025, [0.12, 0.18, -0.12], LACQ_D), bx(0.025, 0.3, 0.025, [-0.12, 0.18, -0.12], LACQ_D),
    cn(0.24, 0.12, [0, 0.38, 0], LACQUER, { rot: [0, Math.PI / 4, 0] }), sp(0.03, [0, 0.46, 0], GILT), face(0.05, 0.012, 0, 0.18, 0.125, LACQUER)
  ], { mount: 'small', src: ['shop', 'gift'] }],
  ['wall_painted_fan', 'Painted Harbor Fan', 'wall', 'uncommon', 200, 72, 'Boats at dusk, folded into something you can wave at a warm day.', [
    face(0.22, 0.02, 0, 0.06, 0.03, PLUM), face(0.19, 0.026, 0, 0.06, 0.03, '#f7b58a'), bx(0.34, 0.03, 0.01, [0, -0.02, 0.045], '#4f8fa8'), bx(0.26, 0.03, 0.01, [0, -0.06, 0.045], '#4f8fa8'),
    cn(0.045, 0.11, [0.05, 0.06, 0.05], PAPER, { scale: [1, 1, 0.2] }), bx(0.1, 0.025, 0.012, [0.05, 0, 0.05], INK), sp(0.04, [-0.08, 0.12, 0.045], '#ffd166', { scale: [1, 1, 0.2] }),
    cy(0.018, 0.022, 0.2, [0, -0.26, 0.03], INK), sp(0.03, [0, -0.17, 0.045], GILT), cn(0.022, 0.09, [0.05, -0.32, 0.04], LACQUER)
  ], { tall: true }],
  ['wall_harbor_sconce', 'Harbor Wall Lantern', 'lamps', 'uncommon', 190, 76, 'Hangs by the door and waits up for you.', [
    rb(0.14, 0.26, 0.04, [0, 0.06, 0.02], INK), cy(0.016, 0.016, 0.24, [0, 0.17, 0.13], INK, { rot: [Q, 0, 0] }), sp(0.13, [0, -0.02, 0.22], '#ff9d5c', { emissive: '#d9602a', scale: [1, 1.12, 1] }), cy(0.055, 0.055, 0.03, [0, 0.13, 0.22], GILT), cy(0.055, 0.055, 0.03, [0, -0.16, 0.22], GILT), cn(0.025, 0.09, [0, -0.21, 0.22], LACQUER)
  ]]
]);

/* ---------------- Frostlight Cabin (Frostberry Isle) ---------------- */
const PINE = '#a0704f', PINE_D = '#7d5540', WOOL = '#f4efe4', BERRY = '#c95f5f', FROST = '#a9cfe0', SPRUCE = '#5f8f7a', EMBER = '#ff9a2e';

const WINTER = furnishSet('winter', [
  ['furniture_log_sofa', 'Fireside Log Sofa', 'seating', 'uncommon', 340, 101, 'Peeled pine and a mountain of wool. Hard to get up from, on purpose.', [
    cy(0.1, 0.1, 1.8, [0, 0.24, 0.3], PINE, { rot: [0, 0, Q] }), cy(0.1, 0.1, 1.8, [0, 0.24, -0.28], PINE, { rot: [0, 0, Q] }), cy(0.09, 0.09, 1.7, [0, 0.86, -0.34], PINE, { rot: [0, 0, Q] }),
    cy(0.1, 0.1, 0.84, [0.84, 0.42, -0.32], PINE_D), cy(0.1, 0.1, 0.84, [-0.84, 0.42, -0.32], PINE_D), cy(0.1, 0.1, 0.6, [0.84, 0.3, 0.32], PINE_D), cy(0.1, 0.1, 0.6, [-0.84, 0.3, 0.32], PINE_D),
    rb(1.52, 0.2, 0.64, [0, 0.42, 0], WOOL), rb(1.5, 0.4, 0.16, [0, 0.66, -0.22], WOOL), rb(0.46, 0.05, 0.66, [0.42, 0.53, 0.02], BERRY), rb(0.46, 0.42, 0.18, [0.42, 0.67, -0.21], BERRY), rb(0.32, 0.28, 0.12, [-0.46, 0.66, -0.06], SPRUCE, { rot: [0.25, 0, 0.12] })
  ], { fp: [2, 1] }],
  ['furniture_stone_hearth', 'Crackling Stone Hearth', 'lamps', 'rare', 560, 104, 'A real little fire with a wide mantel. The heart of any home.', [
    rb(1.7, 1.0, 0.5, [0, 0.5, -0.16], '#b9b2a6'), bx(0.86, 0.6, 0.06, [0, 0.36, 0.08], '#4a3f38'), rb(1.84, 0.1, 0.64, [0, 1.04, -0.1], PINE), rb(1.1, 0.7, 0.4, [0, 1.42, -0.2], '#c4bdb2'),
    rb(0.36, 0.2, 0.08, [-0.6, 0.72, 0.09], '#a39c90'), rb(0.36, 0.2, 0.08, [0.62, 0.42, 0.09], '#cfc8bc'), rb(0.36, 0.2, 0.08, [-0.62, 0.22, 0.09], '#cfc8bc'), rb(1.2, 0.08, 0.34, [0, 0.04, 0.26], '#a39c90'),
    cy(0.06, 0.06, 0.56, [0, 0.14, 0.18], PINE_D, { rot: [0, 0.2, Q] }), cn(0.16, 0.4, [0, 0.34, 0.16], '#ffb43b', { emissive: EMBER }), cn(0.1, 0.28, [0.17, 0.27, 0.17], '#ff8a4a', { emissive: '#e0561e' }), cn(0.1, 0.26, [-0.17, 0.27, 0.17], '#ffd98a', { emissive: '#ffb43b' }), cy(0.05, 0.05, 0.16, [-0.66, 1.17, -0.02], BERRY), cy(0.05, 0.05, 0.1, [-0.52, 1.14, 0.02], WOOL)
  ], { fp: [2, 1] }],
  ['furniture_eiderdown_bed', 'Eiderdown Loft Bed', 'beds', 'rare', 540, 108, 'So much down that the snow outside is a little jealous.', [
    rb(1.6, 0.34, 1.9, [0, 0.22, 0], PINE), rb(1.5, 0.3, 1.8, [0, 0.5, 0], '#ffffff'), rb(1.58, 0.26, 1.2, [0, 0.62, 0.3], FROST), bx(0.05, 0.27, 1.21, [0, 0.625, 0.3], '#ffffff'), bx(1.59, 0.27, 0.05, [0, 0.625, 0.3], '#ffffff'),
    rb(0.64, 0.2, 0.36, [-0.38, 0.74, -0.66], '#ffffff'), rb(0.64, 0.2, 0.36, [0.38, 0.74, -0.66], BERRY),
    cy(0.09, 0.09, 1.3, [-0.8, 0.65, -0.93], PINE_D), cy(0.09, 0.09, 1.3, [0.8, 0.65, -0.93], PINE_D), cy(0.08, 0.08, 1.6, [0, 0.95, -0.93], PINE, { rot: [0, 0, Q] }), cy(0.08, 0.08, 1.6, [0, 1.16, -0.93], PINE, { rot: [0, 0, Q] }), cy(0.08, 0.08, 1.6, [0, 0.42, 0.95], PINE_D, { rot: [0, 0, Q] })
  ], { fp: [2, 2] }],
  ['decor_snowdrift_rug', 'Snowdrift Rug', 'rugs', 'uncommon', 190, 102, 'Shaggy, white and deep. Socks have been lost here.', [
    disc(0.62, -0.3, -0.12, '#ffffff', 0), disc(0.6, 0.32, -0.2, '#ffffff', 0), disc(0.58, 0.02, 0.32, '#ffffff', 0), disc(0.4, -0.52, 0.36, '#ffffff', 0), disc(0.4, 0.54, 0.34, '#ffffff', 0),
    disc(0.46, 0, 0.04, '#eaf4fa', 1), mat(0.05, 0.6, 0, 0.04, FROST, 2), mat(0.05, 0.6, 0, 0.04, FROST, 2, Math.PI / 3), mat(0.05, 0.6, 0, 0.04, FROST, 2, -Math.PI / 3)
  ], { fp: [2, 2], mount: 'rug' }],
  ['lighting_birch_candles', 'Birch Log Candles', 'lamps', 'common', 150, 103, 'Three small flames in a birch log. Evening, sorted.', [
    cy(0.09, 0.09, 0.6, [0, 0.09, 0], WOOL, { rot: [0, 0, Q] }), cy(0.092, 0.092, 0.03, [-0.18, 0.09, 0], '#8c8178', { rot: [0, 0, Q] }), cy(0.092, 0.092, 0.03, [0.12, 0.09, 0], '#8c8178', { rot: [0, 0, Q] }),
    cy(0.035, 0.035, 0.1, [-0.2, 0.21, 0], BERRY), cy(0.035, 0.035, 0.14, [0, 0.23, 0], BERRY), cy(0.035, 0.035, 0.1, [0.2, 0.21, 0], BERRY),
    sp(0.025, [-0.2, 0.29, 0], '#ffd66b', { emissive: '#ffb43b', scale: [1, 1.6, 1] }), sp(0.025, [0, 0.33, 0], '#ffd66b', { emissive: '#ffb43b', scale: [1, 1.6, 1] }), sp(0.025, [0.2, 0.29, 0], '#ffd66b', { emissive: '#ffb43b', scale: [1, 1.6, 1] })
  ], { mount: 'small', src: ['shop', 'gift'] }],
  ['decor_cabin_snow_globe', 'Cabin Snow Globe', 'decor', 'uncommon', 200, 106, 'Shake gently. Somebody in there just finished their chores.', [
    cy(0.15, 0.18, 0.09, [0, 0.045, 0], PINE_D), cy(0.13, 0.13, 0.03, [0, 0.1, 0], '#ffffff'), rb(0.09, 0.07, 0.08, [-0.02, 0.15, 0], PINE), cn(0.08, 0.07, [-0.02, 0.21, 0], BERRY, { rot: [0, Math.PI / 4, 0] }), cn(0.035, 0.1, [0.07, 0.17, 0.02], SPRUCE), sp(0.012, [0.04, 0.3, 0.04], '#ffffff'), sp(0.012, [-0.07, 0.28, 0.03], '#ffffff'), sp(0.17, [0, 0.23, 0], '#dff3fb', { opacity: 0.35 })
  ], { mount: 'small', src: ['shop', 'drop'] }],
  ['wall_evergreen_wreath', 'Evergreen Wreath', 'wall', 'common', 130, 100, 'Pine, berries and a bow that took four tries.', [
    tr(0.19, 0.06, [0, 0, 0.06], SPRUCE), dd(0.075, [0.18, 0.08, 0.07], '#6fa58c'), dd(0.075, [-0.17, 0.1, 0.07], '#6fa58c'), dd(0.075, [0.06, 0.19, 0.07], '#4f7f6a'), dd(0.075, [-0.1, -0.16, 0.07], '#6fa58c'),
    sp(0.028, [0.15, -0.12, 0.12], BERRY), sp(0.028, [-0.06, 0.2, 0.12], BERRY), sp(0.028, [-0.2, 0, 0.12], BERRY), cn(0.06, 0.13, [-0.07, -0.2, 0.12], BERRY, { rot: [0, 0, -1.4] }), cn(0.06, 0.13, [0.07, -0.2, 0.12], BERRY, { rot: [0, 0, 1.4] }), sp(0.03, [0, -0.2, 0.13], '#a84a4a')
  ]],
  ['wall_crossed_snowshoes', 'Crossed Snowshoes', 'wall', 'uncommon', 210, 105, 'Retired after one heroic trip to the mailbox and back.', [
    tr(0.12, 0.018, [0.1, 0.1, 0.03], PINE, { scale: [0.8, 1.35, 1], rot: [0, 0, -0.6] }), tr(0.12, 0.018, [-0.1, 0.1, 0.05], PINE, { scale: [0.8, 1.35, 1], rot: [0, 0, 0.6] }), cy(0.014, 0.014, 0.3, [-0.1, -0.14, 0.03], PINE, { rot: [0, 0, -0.6] }), cy(0.014, 0.014, 0.3, [0.1, -0.14, 0.05], PINE, { rot: [0, 0, 0.6] }),
    bx(0.2, 0.014, 0.012, [0.1, 0.1, 0.03], WOOL, { rot: [0, 0, -0.6] }), bx(0.2, 0.014, 0.012, [-0.1, 0.1, 0.05], WOOL, { rot: [0, 0, 0.6] }), bx(0.014, 0.28, 0.012, [0.1, 0.1, 0.03], WOOL, { rot: [0, 0, -0.6] }), bx(0.014, 0.28, 0.012, [-0.1, 0.1, 0.05], WOOL, { rot: [0, 0, 0.6] }), rb(0.12, 0.06, 0.05, [0, -0.02, 0.06], BERRY)
  ]]
]);

/* ---------------- Sunbaked Adobe (Ember Mesa) ---------------- */
const ADOBE = '#e3b98c', ADOBE_D = '#cf9a6a', TERRA = '#c97b5a', TEAL = '#58b9c9', SUN = '#ffb43b', CREAM = '#fbeed3', SAGE = '#8fae7a';

const DESERT = furnishSet('desert', [
  ['furniture_adobe_banco', 'Adobe Banco Seat', 'seating', 'uncommon', 330, 141, 'A smooth clay bench that stays warm long after sunset.', [
    rb(1.8, 0.4, 0.78, [0, 0.2, 0], ADOBE), rb(1.8, 0.5, 0.2, [0, 0.6, -0.3], ADOBE), rb(0.2, 0.3, 0.78, [0.8, 0.5, 0], ADOBE_D), rb(0.2, 0.3, 0.78, [-0.8, 0.5, 0], ADOBE_D),
    rb(1.36, 0.12, 0.54, [0, 0.45, 0.08], TERRA), bx(0.08, 0.125, 0.55, [-0.36, 0.45, 0.08], CREAM), bx(0.08, 0.125, 0.55, [0.36, 0.45, 0.08], CREAM), rb(0.34, 0.3, 0.12, [-0.4, 0.66, -0.12], TEAL, { rot: [0.25, 0, 0] }), rb(0.34, 0.3, 0.12, [0.4, 0.66, -0.12], SUN, { rot: [0.25, 0, 0] }), dd(0.07, [0, 0.62, -0.18], TEAL, { scale: [1, 1, 0.4] })
  ], { fp: [2, 1] }],
  ['furniture_sun_tile_table', 'Sun Tile Table', 'tables', 'rare', 420, 143, 'Hand-laid tiles around a small smiling sun. It rises every breakfast.', [
    cy(0.46, 0.46, 0.06, [0, 0.68, 0], TERRA), cy(0.4, 0.4, 0.064, [0, 0.68, 0], CREAM), ic(0.2, [0, 0.7, 0], SUN, { scale: [1, 0.08, 1] }), cy(0.13, 0.13, 0.072, [0, 0.68, 0], '#ffd98a'),
    sp(0.035, [0.31, 0.71, 0], TEAL, { scale: [1, 0.2, 1] }), sp(0.035, [-0.31, 0.71, 0], TEAL, { scale: [1, 0.2, 1] }), sp(0.035, [0, 0.71, 0.31], TEAL, { scale: [1, 0.2, 1] }), sp(0.035, [0, 0.71, -0.31], TEAL, { scale: [1, 0.2, 1] }),
    cy(0.12, 0.2, 0.62, [0, 0.33, 0], ADOBE), cy(0.26, 0.3, 0.06, [0, 0.03, 0], TERRA)
  ], { top: 0.72 }],
  ['furniture_beehive_oven', 'Beehive Oven', 'kitchen', 'rare', 480, 149, 'A round clay oven that turns flour and patience into bread.', [
    rb(0.94, 0.34, 0.86, [0, 0.17, 0], ADOBE_D), sp(0.44, [0, 0.48, -0.02], ADOBE, { scale: [1, 1.05, 0.94] }), cy(0.18, 0.18, 0.12, [0, 0.52, 0.38], '#4a3630', { rot: [Q, 0, 0] }), tr(0.18, 0.04, [0, 0.52, 0.42], TERRA),
    cn(0.08, 0.18, [0, 0.48, 0.41], '#ffb43b', { emissive: EMBER }), cy(0.08, 0.1, 0.3, [0, 0.98, -0.1], ADOBE_D), cy(0.05, 0.05, 0.3, [-0.2, 0.09, 0.44], '#8a6247', { rot: [Q, 0, 0] }), cy(0.05, 0.05, 0.3, [-0.08, 0.09, 0.44], '#a0704f', { rot: [Q, 0, 0] }), sp(0.09, [0.34, 0.38, 0.32], '#d9a25a', { scale: [1.3, 0.8, 1] })
  ]],
  ['decor_mesa_stripe_rug', 'Mesa Sunset Kilim', 'rugs', 'uncommon', 220, 142, 'The colors of the last ten minutes of a very good day.', [
    mat(1.9, 1.5, 0, 0, TERRA, 0), mat(1.9, 0.22, 0, -0.52, SUN, 1), mat(1.9, 0.22, 0, 0.52, SUN, 1), mat(1.9, 0.5, 0, 0, CREAM, 1),
    mat(0.32, 0.32, -0.6, 0, TERRA, 2, Math.PI / 4), mat(0.32, 0.32, 0, 0, TEAL, 2, Math.PI / 4), mat(0.32, 0.32, 0.6, 0, TERRA, 2, Math.PI / 4), mat(0.05, 1.5, 0.96, 0, CREAM, 0), mat(0.05, 1.5, -0.96, 0, CREAM, 0)
  ], { fp: [2, 2], mount: 'rug' }],
  ['lighting_pierced_clay_lamp', 'Pierced Clay Lamp', 'lamps', 'uncommon', 260, 145, 'Throws little stars of light all over the walls.', [
    sp(0.17, [0, 0.19, 0], TERRA, { scale: [1, 1.05, 1] }), cy(0.09, 0.12, 0.04, [0, 0.02, 0], ADOBE_D), cn(0.09, 0.12, [0, 0.41, 0], ADOBE_D), dd(0.045, [0, 0.21, 0.15], '#fff1b8', { emissive: '#ffcf5a' }), dd(0.045, [0.13, 0.24, 0.08], '#fff1b8', { emissive: '#ffcf5a' }), dd(0.045, [-0.13, 0.24, 0.08], '#fff1b8', { emissive: '#ffcf5a' }), dd(0.035, [0.08, 0.1, 0.13], '#fff1b8', { emissive: '#ffcf5a' }), dd(0.035, [-0.08, 0.1, 0.13], '#fff1b8', { emissive: '#ffcf5a' })
  ], { mount: 'small' }],
  ['plant_pebble_cactus_bowl', 'Pebble Cactus Bowl', 'plants', 'common', 130, 140, 'Three round cacti who agree on almost everything.', [
    cy(0.22, 0.14, 0.12, [0, 0.06, 0], TEAL), cy(0.2, 0.2, 0.02, [0, 0.12, 0], CREAM), sp(0.09, [-0.07, 0.19, 0], SAGE, { scale: [1, 1.1, 1] }), sp(0.075, [0.09, 0.17, 0.03], '#7fae6a'), sp(0.055, [0, 0.16, 0.11], '#a6c46b'), sp(0.03, [-0.07, 0.3, 0], '#f7a8c4'), sp(0.025, [0.09, 0.25, 0.03], SUN), dd(0.03, [0.02, 0.14, -0.1], TERRA)
  ], { mount: 'small', src: ['shop', 'gift'] }],
  ['wall_sun_plaque', 'Smiling Sun Plaque', 'wall', 'uncommon', 240, 144, 'Clay sun, warm grin. Shines on everybody the same.', [
    face(0.15, 0.06, 0, 0, 0.04, SUN), ...[0, 1, 2, 3, 4, 5].map((i) => cn(0.055, 0.13, [Math.sin((i * Math.PI) / 3) * 0.2, Math.cos((i * Math.PI) / 3) * 0.2, 0.03], TERRA, { rot: [0, 0, (-i * Math.PI) / 3] })),
    sp(0.018, [-0.05, 0.03, 0.075], '#4a3630'), sp(0.018, [0.05, 0.03, 0.075], '#4a3630'), tr(0.045, 0.01, [0, -0.03, 0.07], '#4a3630', { scale: [1, 0.6, 1] }), sp(0.025, [-0.09, -0.02, 0.07], '#ff8a6a', { scale: [1, 1, 0.4] }), sp(0.025, [0.09, -0.02, 0.07], '#ff8a6a', { scale: [1, 1, 0.4] })
  ]],
  ['wall_woven_basket_trio', 'Woven Basket Wall', 'wall', 'uncommon', 280, 147, 'Three flat baskets, hung like small suns over the room.', [
    face(0.24, 0.05, -0.3, 0.04, 0.03, ADOBE), face(0.16, 0.055, -0.3, 0.04, 0.03, TERRA), face(0.08, 0.06, -0.3, 0.04, 0.03, CREAM),
    face(0.2, 0.05, 0.16, 0.08, 0.03, CREAM), face(0.13, 0.055, 0.16, 0.08, 0.03, TEAL), face(0.06, 0.06, 0.16, 0.08, 0.03, CREAM), face(0.16, 0.05, 0.5, -0.1, 0.03, ADOBE_D), face(0.09, 0.055, 0.5, -0.1, 0.03, SUN)
  ], { fp: [2, 1] }]
]);

/* ---------------- Night Sky (Starfall Atoll) ---------------- */
const NIGHT = '#3b3a7a', INDIGO = '#5a4fb0', LILAC = '#c3b1e1', MIST = '#e9e3fb', GOLD = '#ffcf3f', AURORA = '#8fe0d0', ROSE = '#f7c6e8';

const STARRY = furnishSet('starry', [
  ['furniture_crescent_chair', 'Crescent Moon Chair', 'seating', 'rare', 520, 190, 'Curl into the curve of the moon. It rocks if you ask nicely.', [
    tr(0.42, 0.13, [0, 0.62, -0.06], MIST, { scale: [1, 1, 1.5] }), rb(0.66, 0.14, 0.52, [0, 0.38, 0.04], INDIGO), rb(0.52, 0.5, 0.12, [0, 0.66, -0.16], INDIGO), rb(0.26, 0.22, 0.1, [0.06, 0.58, -0.04], GOLD, { rot: [0.2, 0, 0.1] }), cy(0.3, 0.36, 0.08, [0, 0.04, 0], LILAC), ic(0.05, [0.3, 1.02, 0.1], GOLD, { emissive: '#c08a10' })
  ]],
  ['furniture_ringed_planet_table', 'Ringed Planet Table', 'tables', 'rare', 560, 191, 'The rings hold cups. The planet holds everything else together.', [
    cy(0.46, 0.46, 0.05, [0, 0.66, 0], MIST), cy(0.4, 0.4, 0.055, [0, 0.66, 0], LILAC), cy(0.3, 0.3, 0.06, [0, 0.66, 0], MIST), sp(0.24, [0, 0.36, 0], INDIGO), tr(0.33, 0.025, [0, 0.36, 0], GOLD, { rot: [Q + 0.3, 0.15, 0] }), cy(0.07, 0.07, 0.12, [0, 0.6, 0], INDIGO), cy(0.2, 0.28, 0.08, [0, 0.04, 0], NIGHT), cy(0.06, 0.08, 0.14, [0, 0.12, 0], NIGHT)
  ], { top: 0.69 }],
  ['furniture_cloudbank_bed', 'Cloudbank Bed', 'beds', 'epic', 860, 196, 'Not on cloud nine. This is the cloud, and it is all yours.', [
    rb(1.6, 0.24, 1.86, [0, 0.24, 0], MIST), sp(0.36, [-0.66, 0.24, 0.72], '#ffffff', { scale: [1, 0.7, 1] }), sp(0.36, [0.66, 0.24, 0.72], '#ffffff', { scale: [1, 0.7, 1] }), sp(0.32, [0, 0.2, 0.84], '#ffffff', { scale: [1.4, 0.7, 0.7] }), sp(0.34, [-0.76, 0.24, -0.1], '#ffffff', { scale: [0.7, 0.7, 1.4] }), sp(0.34, [0.76, 0.24, -0.1], '#ffffff', { scale: [0.7, 0.7, 1.4] }),
    rb(1.36, 0.14, 1.16, [0, 0.46, 0.22], INDIGO), rb(1.1, 0.16, 0.36, [0, 0.5, -0.6], ROSE), sp(0.42, [-0.42, 0.7, -0.84], '#ffffff', { scale: [1, 1, 0.45] }), sp(0.42, [0.42, 0.7, -0.84], '#ffffff', { scale: [1, 1, 0.45] }), sp(0.5, [0, 0.86, -0.86], '#ffffff', { scale: [1, 1, 0.4] }), ic(0.06, [0.3, 0.55, 0.3], GOLD, { emissive: '#c08a10' }), ic(0.05, [-0.34, 0.55, 0.52], GOLD, { emissive: '#c08a10' })
  ], { fp: [2, 2] }],
  ['furniture_constellation_cabinet', 'Constellation Cabinet', 'storage', 'epic', 700, 193, 'Every knob is a star. Open them in order to find the big spoon.', [
    rb(0.92, 1.4, 0.46, [0, 0.76, 0], NIGHT), rb(0.98, 0.08, 0.5, [0, 1.48, 0], INDIGO), bx(0.02, 1.2, 0.02, [0, 0.76, 0.235], LILAC), ...legs(0.86, 0.42, 0.08, 0.04, GOLD),
    ic(0.045, [-0.28, 1.2, 0.24], GOLD, { emissive: '#c08a10' }), ic(0.045, [-0.1, 0.98, 0.24], GOLD, { emissive: '#c08a10' }), ic(0.045, [0.12, 1.06, 0.24], GOLD, { emissive: '#c08a10' }), ic(0.045, [0.3, 0.76, 0.24], GOLD, { emissive: '#c08a10' }), ic(0.045, [0.14, 0.44, 0.24], GOLD, { emissive: '#c08a10' })
  ]],
  ['decor_moonrise_rug', 'Moonrise Rug', 'rugs', 'rare', 380, 192, 'A crescent moon to step on gently, first thing in the morning.', [
    disc(0.95, 0, 0, NIGHT, 0), disc(0.88, 0, 0, INDIGO, 1), disc(0.52, -0.08, 0, '#fff1b8', 2), disc(0.46, 0.14, -0.06, INDIGO, 3), disc(0.05, 0.5, -0.4, GOLD, 2), disc(0.04, 0.62, 0.1, MIST, 2), disc(0.05, 0.4, 0.5, GOLD, 2), disc(0.035, -0.5, 0.56, MIST, 2)
  ], { fp: [2, 2], mount: 'rug' }],
  ['lighting_orbit_lamp', 'Orbit Floor Lamp', 'lamps', 'rare', 600, 194, 'A tiny sun with two moons, each on its own errand.', [
    cy(0.22, 0.26, 0.06, [0, 0.03, 0], NIGHT), cy(0.025, 0.035, 1.1, [0, 0.58, 0], LILAC), sp(0.18, [0, 1.32, 0], '#fff1b8', { emissive: '#ffc94a' }), tr(0.32, 0.014, [0, 1.32, 0], GOLD, { rot: [Q - 0.35, 0, 0] }), tr(0.25, 0.012, [0, 1.32, 0], LILAC, { rot: [Q + 0.5, 0.4, 0] }), sp(0.05, [0.32, 1.32, 0], AURORA, { emissive: '#3f9f8c' }), sp(0.04, [-0.23, 1.28, 0.08], ROSE)
  ]],
  ['decor_captured_comet', 'Comet Paperweight', 'decor', 'rare', 340, 190, 'It slowed down just to keep your papers company.', [
    rb(0.26, 0.05, 0.2, [0, 0.025, 0], NIGHT), cy(0.01, 0.01, 0.12, [0, 0.1, 0], GOLD), ic(0.09, [0.05, 0.23, 0], '#dff3ff', { emissive: '#5aa8d8' }), cn(0.065, 0.3, [-0.12, 0.3, 0], AURORA, { rot: [0, 0, 1.1], opacity: 0.75 }), cn(0.035, 0.36, [-0.13, 0.31, 0], '#ffffff', { rot: [0, 0, 1.1], opacity: 0.8 })
  ], { mount: 'small', src: ['shop', 'drop'] }],
  ['wall_star_porthole', 'Window to the Stars', 'wall', 'rare', 480, 191, 'It shows the night sky at noon, for when you miss it.', [
    face(0.25, 0.05, 0, 0, 0.03, LILAC), face(0.21, 0.06, 0, 0, 0.03, NIGHT), sp(0.055, [-0.08, 0.08, 0.06], '#fff1b8', { scale: [1, 1, 0.3], emissive: '#d9a93a' }), ic(0.02, [0.09, 0.11, 0.065], '#ffffff', { emissive: '#b8b0ff' }), ic(0.016, [0.12, -0.02, 0.065], '#ffffff', { emissive: '#b8b0ff' }), ic(0.02, [0.02, -0.1, 0.065], '#ffffff', { emissive: '#b8b0ff' }), ic(0.014, [-0.11, -0.07, 0.065], '#ffffff', { emissive: '#b8b0ff' }), bx(0.02, 0.44, 0.03, [0, 0, 0.065], LILAC), bx(0.44, 0.02, 0.03, [0, 0, 0.065], LILAC)
  ]],
  ['wall_moon_phase_garland', 'Moon Phase Garland', 'wall', 'rare', 420, 192, 'New, half, full, half, new. Resting is part of the cycle.', [
    cy(0.008, 0.008, 1.6, [0, 0.16, 0.03], GOLD, { rot: [0, 0, Q] }), face(0.12, 0.03, 0, -0.04, 0.04, '#fff1b8'), face(0.1, 0.03, 0.34, 0.0, 0.04, MIST), face(0.085, 0.036, 0.385, 0.0, 0.04, INDIGO), face(0.1, 0.03, -0.34, 0.0, 0.04, MIST), face(0.085, 0.036, -0.385, 0.0, 0.04, INDIGO), face(0.08, 0.03, 0.66, 0.04, 0.04, INDIGO), face(0.08, 0.03, -0.66, 0.04, 0.04, INDIGO), bx(0.006, 0.1, 0.006, [0, 0.12, 0.03], GOLD)
  ], { fp: [2, 1] }]
]);

export const HOME_SET_ITEMS: ItemDef[] = [...COTTAGE, ...ORCHARD, ...SEASIDE, ...FOREST, ...LANTERN, ...WINTER, ...DESERT, ...STARRY];
