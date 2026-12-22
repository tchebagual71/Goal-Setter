/**
 * The ten goal landmarks, modelled part by part. OWNER: content agent.
 * Each stands on y = 0 and faces +Z; the first three parts name its main colours (goal badges read them).
 * What moves and glows on them is in ./landmarks.ts (LANDMARK_LIFE): keep the two in step.
 */
import type { ModelSpec, Primitive } from '../core/types';
import { GLOW, around, boss, circle, door, facing, flower, footStones, gable, lampPost, lantern, lattice, railing, shingles, shrub, star, steppedRoof } from './craft';
import { bx, cn, cp, cy, dd, ic, model, sp, tr } from './models';

const PI = Math.PI;
const FLAT: [number, number, number] = [PI / 2, 0, 0];
const STONE = ['#b9b2a6', '#a9a39b', '#c6bfb3'] as const;
const LEAF: [string, string] = ['#5fae66', '#83c873'];

/* ---------------- lighthouse ---------------- */

const LIGHT_R = (y: number) => 1.02 - (y - 0.45) * 0.135;
const band = (y0: number, y1: number, color: string): Primitive => cy(LIGHT_R(y1), LIGHT_R(y0), y1 - y0, [0, (y0 + y1) / 2, 0], color);

const lighthouse: ModelSpec = model(
  [
    band(0.45, 1.15, '#fdf8ec'),
    band(1.15, 1.75, '#e76f6f'),
    cy(1.22, 1.42, 0.46, [0, 0.23, 0], '#c6bfb3'),
    band(1.75, 2.4, '#fdf8ec'),
    band(2.4, 2.95, '#e76f6f'),
    band(2.95, 3.6, '#fdf8ec'),
    ...[1.15, 1.75, 2.4, 2.95].map((y) => cy(LIGHT_R(y) + 0.025, LIGHT_R(y) + 0.025, 0.05, [0, y, 0], '#d15a5c')),
    ...footStones(13, 1.36, 0.27, STONE, (a) => Math.abs(a) < 0.35),
    // Gallery on carved brackets
    ...circle(10, (a) => facing(0.08, 0.2, 0.22, around(0.68, 3.58, a), a, '#3f5a78')),
    cy(0.92, 0.84, 0.11, [0, 3.72, 0], '#4f6d8f'),
    ...railing(12, 0.86, 3.77, 0.3, '#e9eef2'),
    // Lamp room
    cy(0.52, 0.56, 0.16, [0, 3.85, 0], '#e76f6f'),
    cy(0.46, 0.46, 0.56, [0, 4.18, 0], '#fff6d8', { opacity: 0.45 }),
    cy(0.17, 0.2, 0.34, [0, 4.12, 0], '#fff1b8', { emissive: '#ffe08a' }),
    sp(0.2, [0, 4.25, 0], '#fff1b8', { emissive: '#ffe08a' }),
    ...circle(8, (a) => bx(0.04, 0.58, 0.04, around(0.47, 4.18, a), '#3f5a78', { rot: [0, a, 0] })),
    cy(0.56, 0.56, 0.06, [0, 4.48, 0], '#3f5a78'),
    ...shingles(0.66, 0.52, 4.5, ['#e76f6f', '#d15a5c'], { rows: 4, flare: 0.8, tip: 0.05 }),
    sp(0.1, [0, 5.07, 0], '#ffd166'),
    // Door, steps and winding windows
    ...door(0.5, 0.86, [0, 0.46, 0.99], 0, '#3f6f8f', '#8a6247'),
    bx(0.82, 0.16, 0.4, [0, 0.38, 1.26], '#d9d2c5'),
    bx(0.98, 0.16, 0.42, [0, 0.22, 1.42], '#c6bfb3'),
    ...lattice(0.26, 0.36, around(LIGHT_R(2.05), 2.05, 0.35), 0.35, '#8a6247'),
    ...lattice(0.24, 0.32, around(LIGHT_R(3.2), 3.2, -0.35), -0.35, '#8a6247'),
    ...lattice(0.24, 0.32, around(LIGHT_R(2.65), 2.65, 1.5), 1.5, '#8a6247'),
    // The keeper's cottage leaning on the tower
    bx(0.86, 0.66, 0.92, [1.06, 0.62, -0.12], '#fdf8ec'),
    ...gable(1.08, 1.1, 0.42, [1.06, 0.95, -0.12], ['#5b7fa6', '#4f6d8f'], '#fdf8ec'),
    bx(0.17, 0.5, 0.17, [1.28, 1.38, -0.34], '#c97b5a'),
    bx(0.23, 0.06, 0.23, [1.28, 1.64, -0.34], '#a9624a'),
    ...lattice(0.3, 0.28, [1.06, 0.68, 0.34], 0, '#8a6247'),
    bx(0.42, 0.1, 0.13, [1.06, 0.45, 0.43], '#a77b52'),
    ...[-0.13, 0, 0.13].map((x, i) => ic(0.07, [1.06 + x, 0.54, 0.44], ['#f7a8c4', '#ffd166', '#f7a8c4'][i])),
    // Harbour things
    tr(0.17, 0.05, [-0.52, 0.98, 0.94], '#f28b6b', { rot: [0, -0.5, 0] }),
    cy(0.17, 0.15, 0.36, [-1.02, 0.6, 0.72], '#a77b52'),
    tr(0.165, 0.02, [-1.02, 0.6, 0.72], '#5a4a3c', { rot: FLAT }),
    tr(0.13, 0.04, [-0.72, 0.5, 1.04], '#e8d3a8', { rot: FLAT }),
    tr(0.1, 0.035, [-0.72, 0.56, 1.04], '#d9c08e', { rot: FLAT })
  ],
  [3, 3]
);

/* ---------------- windmill ---------------- */

const MILL_R = (y: number) => 1.02 - (y - 0.35) * 0.115;

const windmill: ModelSpec = model(
  [
    cy(MILL_R(2.95), MILL_R(0.35), 2.6, [0, 1.65, 0], '#fbefc9'),
    cy(1.18, 1.28, 0.36, [0, 0.18, 0], '#c6bfb3'),
    cy(MILL_R(1.42) + 0.03, MILL_R(1.42) + 0.03, 0.1, [0, 1.42, 0], '#e07a7a'),
    ...footStones(12, 1.2, 0.24, ['#cdc6b8', '#b9b2a6', '#d9d2c5'], (a) => Math.abs(a) < 0.4),
    // Timber frame
    ...circle(8, (a) => cy(0.045, 0.05, 1.5, around(MILL_R(2.18) - 0.005, 2.18, a), '#b98b5e', { rot: [-0.115 * Math.cos(a), 0, 0.115 * Math.sin(a)] }), PI / 8),
    cy(MILL_R(2.95) + 0.07, MILL_R(2.95) + 0.03, 0.12, [0, 2.96, 0], '#a77b52'),
    // Reefing stage
    ...circle(8, (a) => bx(0.07, 0.07, 0.5, around(1.02, 1.22, a), '#a77b52', { rot: [0, a, 0] }), PI / 8),
    cy(1.32, 1.28, 0.08, [0, 1.38, 0], '#c79b6b'),
    ...railing(12, 1.25, 1.42, 0.3, '#fdf8ec'),
    // Cap
    ...shingles(0.92, 1.0, 3.0, ['#e07a7a', '#c96464'], { rows: 6, flare: 0.62, tip: 0.06 }),
    sp(0.11, [0, 4.06, 0], '#ffd166'),
    bx(0.36, 0.34, 0.5, [0, 3.06, 0.66], '#c96464'),
    cy(0.1, 0.1, 0.72, [0, 3.0, 1.1], '#8a6247', { rot: FLAT }),
    // Door and windows
    ...door(0.52, 0.84, [0, 0.36, 0.99], 0, '#6fa287', '#8a6247'),
    bx(0.86, 0.18, 0.44, [0, 0.27, 1.2], '#d9d2c5'),
    bx(1.0, 0.12, 0.4, [0, 0.12, 1.42], '#c6bfb3'),
    ...lattice(0.3, 0.38, [0, 2.12, MILL_R(2.12) - 0.01], 0, '#8a6247'),
    ...lattice(0.26, 0.34, around(MILL_R(2.1) - 0.01, 2.1, PI / 2), PI / 2, '#8a6247'),
    ...lattice(0.26, 0.34, around(MILL_R(2.1) - 0.01, 2.1, -PI / 2), -PI / 2, '#8a6247'),
    // Flour sacks, a barrow wheel and hollyhocks
    sp(0.21, [1.02, 0.42, 0.78], '#f3e6cc', { scale: [1, 1.15, 0.85] }),
    sp(0.19, [1.26, 0.36, 0.52], '#e8d8b8', { scale: [1, 1.15, 0.9] }),
    cn(0.08, 0.12, [1.02, 0.7, 0.78], '#d9c08e', { rot: [PI, 0, 0] }),
    cn(0.07, 0.11, [1.26, 0.62, 0.52], '#d9c08e', { rot: [PI, 0, 0] }),
    ...shrub(0.26, [-0.98, 0.1, 0.84], LEAF, '#f7a8c4'),
    ...shrub(0.2, [-1.32, 0.02, 0.34], LEAF, '#ffd166'),
    ...[0, 1, 2].map((i) => cy(0.018, 0.022, 0.7 + i * 0.12, [-0.72 - i * 0.13, 0.62 + i * 0.05, 0.92 - i * 0.1], '#5fae66')),
    ...[0, 1, 2].flatMap((i) => [0, 1, 2].map((k) => ic(0.065 - k * 0.012, [-0.72 - i * 0.13, 0.78 + i * 0.1 + k * 0.13, 0.95 - i * 0.1], ['#e8628a', '#f7a8c4', '#fff0f4'][i])))
  ],
  [3, 3]
);

/* ---------------- clock tower ---------------- */

const CLOCK_SIDES = [0, PI / 2, PI, -PI / 2];
const clockFace = (a: number): Primitive[] => {
  const s = Math.sin(a);
  const c = Math.cos(a);
  const on = (x: number, y: number, z: number): [number, number, number] => [s * z + c * x, y, c * z - s * x];
  return [
    boss(0.5, 0.08, on(0, 3.42, 0.66), a, '#e8b54a'),
    boss(0.43, 0.08, on(0, 3.42, 0.675), a, '#fffaf0'),
    ...Array.from({ length: 12 }, (_, i) => {
      const t = (i / 12) * PI * 2;
      const big = i % 3 === 0;
      return facing(big ? 0.05 : 0.03, big ? 0.05 : 0.03, 0.03, on(Math.sin(t) * 0.35, 3.42 + Math.cos(t) * 0.35, 0.715), a, '#4f6d8f');
    }),
    bx(0.05, 0.24, 0.03, on(0.075, 3.5, 0.722), '#3d474d', { rot: [0, a, -0.75] })
  ];
};

const clockTower: ModelSpec = model(
  [
    bx(1.42, 2.1, 1.42, [0, 1.5, 0], '#f2e3cf'),
    bx(1.3, 1.1, 1.3, [0, 3.4, 0], '#f7ecdb'),
    bx(2.1, 0.22, 2.1, [0, 0.11, 0], '#b9ada2'),
    bx(1.8, 0.24, 1.8, [0, 0.33, 0], '#cbbfb3'),
    // Quoins up every corner
    ...[1, -1].flatMap((sx) => [1, -1].flatMap((sz) => [0, 1, 2, 3, 4, 5, 6].map((i) => bx(i % 2 ? 0.2 : 0.3, 0.24, i % 2 ? 0.3 : 0.2, [sx * 0.63, 0.6 + i * 0.29, sz * 0.63], i % 2 ? '#d8bfa0' : '#c9ab88')))),
    // Cornice with little teeth, and the ledge the clock sits on
    bx(1.66, 0.12, 1.66, [0, 2.62, 0], '#b98b5e'),
    bx(1.82, 0.12, 1.82, [0, 2.8, 0], '#a77b52'),
    ...CLOCK_SIDES.flatMap((a) => [-3, -2, -1, 0, 1, 2, 3].map((k) => facing(0.12, 0.12, 0.1, [Math.sin(a) * 0.86 + Math.cos(a) * k * 0.22, 2.7, Math.cos(a) * 0.86 - Math.sin(a) * k * 0.22], a, '#f2e3cf'))),
    ...CLOCK_SIDES.flatMap(clockFace),
    ...[1, -1].flatMap((sx) => [1, -1].map((sz) => cy(0.08, 0.1, 1.12, [sx * 0.64, 3.4, sz * 0.64], '#d8bfa0'))),
    bx(1.6, 0.12, 1.6, [0, 4.0, 0], '#a77b52'),
    // Open belfry with a bell
    ...[1, -1].flatMap((sx) => [1, -1].map((sz) => bx(0.14, 0.62, 0.14, [sx * 0.5, 4.36, sz * 0.5], '#f2e3cf'))),
    cy(0.1, 0.25, 0.32, [0, 4.42, 0], '#e8b54a'),
    cy(0.26, 0.29, 0.06, [0, 4.25, 0], '#d19a35'),
    ic(0.07, [0, 4.2, 0], '#8a6247'),
    bx(1.1, 0.07, 0.08, [0, 4.6, 0], '#8a6247'),
    // Spire
    ...steppedRoof(1.62, 1.35, 4.68, ['#6cc3d5', '#4fa8be'], 9),
    cy(0.03, 0.04, 0.34, [0, 6.14, 0], '#e8b54a'),
    sp(0.1, [0, 6.02, 0], '#e8b54a'),
    // Door with an awning, windows, a letter slot for good news
    ...door(0.56, 1.02, [0, 0.45, 0.72], 0, '#4f8f9f', '#8a6247'),
    bx(0.92, 0.12, 0.34, [0, 0.39, 0.98], '#d9cfc4'),
    bx(0.86, 0.05, 0.36, [0, 1.62, 0.86], '#6cc3d5', { rot: [0.42, 0, 0] }),
    ...[-0.3, 0, 0.3].map((x) => bx(0.12, 0.052, 0.36, [x, 1.624, 0.862], '#fffaf0', { rot: [0.42, 0, 0] })),
    ...lattice(0.24, 0.42, [0.42, 2.14, 0.72], 0, '#8a6247'),
    ...lattice(0.24, 0.42, [-0.42, 2.14, 0.72], 0, '#8a6247'),
    ...lattice(0.3, 0.5, [0.72, 1.6, 0], PI / 2, '#8a6247'),
    ...lattice(0.3, 0.5, [-0.72, 1.6, 0], -PI / 2, '#8a6247'),
    ...shrub(0.24, [0.98, 0.2, 0.98], LEAF, '#fff3f8'),
    ...shrub(0.24, [-0.98, 0.2, 0.98], LEAF, '#fff3f8'),
    ...lampPost([0.56, 0.4, 1.1], 0.62, '#4f6d8f'),
    ...lampPost([-0.56, 0.4, 1.1], 0.62, '#4f6d8f')
  ],
  [3, 3]
);

/* ---------------- bandstand ---------------- */

const EIGHT = PI / 8;

const bandstand: ModelSpec = model(
  [
    ...shingles(1.98, 0.95, 2.62, ['#f28bb0', '#fff1f5'], { rows: 6, flare: 1.15, tip: 0.36 }),
    cy(1.62, 1.66, 0.12, [0, 0.42, 0], '#f7ead7'),
    cy(1.74, 1.82, 0.36, [0, 0.18, 0], '#e7c9a4'),
    ...circle(16, (a, i) => facing(0.5, 0.26, 0.05, around(1.77, 0.19, a), a, i % 2 ? '#f7ead7' : '#dcb68c')),
    tr(1.66, 0.045, [0, 0.47, 0], '#e8b54a', { rot: FLAT }),
    // Posts with collars and curved brackets
    ...circle(8, (a) => [
      cy(0.055, 0.07, 1.95, around(1.45, 1.45, a), '#fffaf3'),
      cy(0.1, 0.1, 0.07, around(1.45, 0.56, a), '#e8b54a'),
      cy(0.1, 0.08, 0.08, around(1.45, 2.26, a), '#e8b54a')
    ], EIGHT),
    ...railing(8, 1.45, 0.48, 0.42, '#fffaf3', (a) => Math.abs(a) < 0.5).map((p) => p),
    cy(1.62, 1.55, 0.14, [0, 2.46, 0], '#fffaf3'),
    // Scalloped valance
    ...circle(20, (a, i) => boss(0.27, 0.09, around(1.9, 2.64, a), a, i % 2 ? '#fff1f5' : '#ea7aa3')),
    // Cupola
    cy(0.36, 0.4, 0.1, [0, 3.6, 0], '#e8b54a'),
    ...circle(6, (a) => cy(0.03, 0.03, 0.26, around(0.27, 3.76, a), '#fffaf3')),
    ...shingles(0.44, 0.4, 3.88, ['#ea7aa3', '#f28bb0'], { rows: 3, flare: 1, tip: 0.03 }),
    sp(0.09, [0, 4.32, 0], '#ffd166'),
    // Steps
    bx(0.95, 0.3, 0.3, [0, 0.15, 1.9], '#f7ead7'),
    bx(1.1, 0.15, 0.3, [0, 0.075, 2.16], '#e7c9a4'),
    // The band's things: a drum, a cello on its stand, a music stand and a stool
    cy(0.27, 0.27, 0.3, [0.6, 0.66, -0.15], '#e0605f', { rot: [0.25, 0, 0] }),
    cy(0.29, 0.29, 0.05, [0.6, 0.81, -0.11], '#fffaf3', { rot: [0.25, 0, 0] }),
    cy(0.285, 0.285, 0.04, [0.6, 0.52, -0.19], '#e8b54a', { rot: [0.25, 0, 0] }),
    sp(0.21, [-0.55, 0.72, -0.35], '#b9713f', { scale: [1, 1.15, 0.45] }),
    sp(0.16, [-0.55, 1.02, -0.38], '#c9824c', { scale: [1, 1, 0.45] }),
    bx(0.06, 0.62, 0.05, [-0.55, 1.36, -0.4], '#5a3b2e'),
    ic(0.06, [-0.55, 1.7, -0.4], '#5a3b2e'),
    cy(0.02, 0.02, 0.62, [0.02, 0.79, 0.35], '#4a4f57'),
    bx(0.36, 0.26, 0.03, [0.02, 1.16, 0.35], '#4a4f57', { rot: [-0.4, 0, 0] }),
    bx(0.3, 0.2, 0.03, [0.02, 1.165, 0.372], '#fffaf0', { rot: [-0.4, 0, 0] }),
    cy(0.17, 0.15, 0.3, [0.02, 0.62, -0.72], '#c79b6b'),
    cy(0.18, 0.18, 0.06, [0.02, 0.79, -0.72], '#8fd3c7'),
    // Flower tubs by the steps
    ...[1, -1].flatMap((s) => [cy(0.2, 0.15, 0.26, [s * 0.86, 0.13, 2.0], '#c97b5a'), ...shrub(0.19, [s * 0.86, 0.2, 2.0], LEAF, s > 0 ? '#ffd166' : '#f28bb0')])
  ],
  [4, 4]
);

/* ---------------- treehouse ---------------- */

const canopy = (r: number, x: number, y: number, z: number, c: string, k = 1): Primitive => ic(r, [x, y, z], c, { rot: [x * 2.1 + 0.4, y * 1.7, z * 1.9], scale: [1.08, 0.88 * k, 1.08] });

const treehouse: ModelSpec = model(
  [
    bx(1.42, 1.02, 1.2, [0.1, 3.0, 0.08], '#e3c094'),
    cy(0.5, 0.78, 2.5, [0, 1.25, 0], '#8a6247'),
    cy(0.42, 0.5, 2.6, [-0.25, 3.7, -0.62], '#7d5840', { rot: [-0.12, 0, 0.1] }),
    // Roots, bark and a knot hole
    ...circle(7, (a, i) => cy(0.1, 0.27, 0.95, around(0.78, 0.3, a), i % 2 ? '#7d5840' : '#8a6247', { rot: [Math.cos(a) * 0.95, 0, -Math.sin(a) * 0.95] }), 0.35),
    ...circle(6, (a, i) => cy(0.05, 0.08, 1.5, around(0.6 - (i % 2) * 0.03, 1.4 + (i % 3) * 0.2, a), '#6f4d37', { rot: [-0.11 * Math.cos(a), 0, 0.11 * Math.sin(a)] }), 0.7),
    boss(0.17, 0.12, around(0.63, 1.05, -0.35), -0.35, '#5a3b2e'),
    boss(0.11, 0.14, around(0.63, 1.05, -0.35), -0.35, '#3a261d'),
    // Boughs that carry the deck
    ...[[0.62, 0.55, -0.75], [-0.7, 0.4, 0.85], [0.3, -0.75, -0.35], [-0.35, 0.72, 0.4]].map(([x, z, t]) => cy(0.1, 0.17, 1.1, [x, 2.05, z], '#7d5840', { rot: [z * 0.7, 0, t] })),
    // Plank deck and railing
    ...Array.from({ length: 9 }, (_, i) => bx(0.255, 0.09, 2.2 - (i % 2) * 0.09, [-1.04 + i * 0.26, 2.42, 0.08], i % 2 ? '#c79b6b' : '#b98b5e')),
    ...[-1.06, -0.55, 0.55, 1.06].map((x) => bx(0.06, 0.46, 0.06, [x, 2.68, 1.12], '#a77b52')),
    ...[-1.06, 1.06].flatMap((x) => [0.35, -0.4, -0.95].map((z) => bx(0.06, 0.46, 0.06, [x, 2.68, z], '#a77b52'))),
    ...[-0.8, 0.8].map((x) => bx(0.58, 0.05, 0.07, [x, 2.88, 1.12], '#c79b6b')),
    ...[-1.06, 1.06].map((x) => bx(0.07, 0.05, 2.1, [x, 2.88, 0.08], '#c79b6b')),
    // The house: board lines, a shingled gable, a round window
    ...[2.62, 2.84, 3.06, 3.28].map((y) => bx(1.44, 0.03, 1.22, [0.1, y, 0.08], '#cda678')),
    ...[[-0.61, 0.68], [0.81, 0.68], [-0.61, -0.52], [0.81, -0.52]].map(([x, z]) => bx(0.1, 1.04, 0.1, [x, 3.0, z], '#a77b52')),
    ...gable(1.86, 1.66, 0.82, [0.1, 3.46, 0.08], ['#d65f5f', '#bf4d50'], '#e3c094', 5),
    ...door(0.38, 0.72, [-0.18, 2.48, 0.69], 0, '#6fa287', '#8a6247'),
    boss(0.23, 0.07, [0.45, 3.04, 0.69], 0, '#8a6247'),
    boss(0.17, 0.07, [0.45, 3.04, 0.705], 0, '#ffe9a8', { emissive: GLOW }),
    bx(0.34, 0.03, 0.05, [0.45, 3.04, 0.725], '#8a6247'),
    bx(0.03, 0.34, 0.05, [0.45, 3.04, 0.725], '#8a6247'),
    ...lattice(0.32, 0.36, [0.82, 3.02, 0.08], PI / 2, '#8a6247'),
    boss(0.13, 0.05, [0.1, 3.72, 0.86], 0, '#ffd166'),
    bx(0.18, 0.62, 0.18, [0.62, 4.16, -0.25], '#b9b2a6'),
    bx(0.24, 0.07, 0.24, [0.62, 4.48, -0.25], '#8f887c'),
    ...lantern(0.075, [-0.5, 3.12, 0.8], '#5a3b2e'),
    // Crown of leaves around and behind the roof
    canopy(0.95, -1.05, 4.35, -0.55, '#4f9e5a'),
    canopy(0.86, 0.95, 4.55, -0.85, '#5fae66'),
    canopy(0.98, -0.1, 5.1, -0.75, '#6cb563'),
    canopy(0.62, -1.4, 3.75, -0.1, '#83c873'),
    canopy(0.6, 1.45, 3.95, -0.45, '#4f9e5a'),
    canopy(0.6, -0.72, 5.25, -0.2, '#83c873'),
    canopy(0.52, 0.62, 5.35, -0.4, '#93d27f'),
    canopy(0.45, -1.5, 4.55, 0.05, '#6cb563'),
    ...[[-1.0, 4.95, 0.15], [-1.5, 4.1, 0.38], [0.95, 5.05, -0.1], [-0.35, 5.62, 0.02], [1.6, 4.25, 0.02], [0.35, 5.65, -0.12]].map(([x, y, z], i) => ic(0.09, [x, y, z], i % 2 ? '#ffd9e6' : '#f7a8c4')),
    // Rope ladder, tyre swing and a mushroom ring
    ...[0.92, 1.24].map((x) => cy(0.018, 0.018, 2.3, [x * 0.55 - 0.55, 1.28, 1.2], '#e8d3a8')),
    ...[0.35, 0.72, 1.09, 1.46, 1.83, 2.2].map((y, i) => bx(0.3, 0.045, 0.08, [0.045, y, 1.2], i % 2 ? '#c79b6b' : '#b98b5e')),
    cy(0.014, 0.014, 1.75, [1.3, 1.52, 0.55], '#e8d3a8'),
    cy(0.07, 0.11, 0.9, [1.05, 2.3, 0.35], '#7d5840', { rot: [0.2, 0, -1.25] }),
    tr(0.21, 0.07, [1.3, 0.48, 0.55], '#5a5f66', { rot: [0, 0.6, 0] }),
    ...[[-1.0, 0.95, 0.15], [-1.28, 0.62, 0.11], [-0.72, 1.18, 0.1]].flatMap(([x, z, r]) => [cy(r * 0.38, r * 0.5, r * 1.2, [x, r * 0.6, z], '#f7ecd8'), sp(r, [x, r * 1.25, z], '#e76f6f', { scale: [1, 0.62, 1] }), ic(r * 0.2, [x + r * 0.2, r * 1.78, z + r * 0.35], '#fffaf0')])
  ],
  [3, 3]
);

/* ---------------- fountain ---------------- */

const bowl = (r: number, y: number, petals: number): Primitive[] => [
  cy(r, r * 0.42, 0.24, [0, y, 0], '#efe6d8'),
  ...circle(petals, (a) => dd(r * 0.34, around(r * 0.84, y - 0.02, a), '#d9cfc0', { rot: [0, a, 0], scale: [0.95, 0.5, 0.5] })),
  tr(r, 0.05, [0, y + 0.13, 0], '#fbf4e8', { rot: FLAT }),
  cy(r - 0.04, r - 0.04, 0.03, [0, y + 0.13, 0], '#7cd0e6', { emissive: '#1f6f8a' })
];

const fountain: ModelSpec = model(
  [
    cy(1.22, 1.3, 0.5, [0, 0.33, 0], '#d9cfc0'),
    cy(1.17, 1.17, 0.04, [0, 0.575, 0], '#7cd0e6', { emissive: '#1f6f8a' }),
    cy(2.0, 2.04, 0.08, [0, 0.04, 0], '#e8dccb'),
    // Mosaic paving
    ...circle(20, (a, i) => facing(0.36, 0.03, 0.44, around(1.7, 0.085, a), a, i % 2 ? '#c9b79f' : '#8fd3c7')),
    // Basin: panelled wall and a rolled rim
    ...circle(12, (a, i) => facing(0.5, 0.3, 0.05, around(1.255, 0.32, a), a, i % 2 ? '#efe6d8' : '#c6bbaa')),
    tr(1.22, 0.085, [0, 0.57, 0], '#fbf4e8', { rot: FLAT }),
    // Tiers on a fluted stem
    cy(0.24, 0.36, 0.22, [0, 0.64, 0], '#efe6d8'),
    cy(0.17, 0.22, 0.85, [0, 1.1, 0], '#d9cfc0'),
    ...circle(6, (a) => cy(0.045, 0.055, 0.78, around(0.17, 1.12, a), '#fbf4e8')),
    ...bowl(0.82, 1.62, 10),
    cy(0.11, 0.15, 0.62, [0, 2.0, 0], '#d9cfc0'),
    sp(0.17, [0, 1.95, 0], '#fbf4e8', { scale: [1, 0.6, 1] }),
    ...bowl(0.46, 2.4, 8),
    // The wishbloom
    cy(0.05, 0.09, 0.34, [0, 2.68, 0], '#6cb563'),
    ...circle(6, (a) => sp(0.17, around(0.17, 2.93, a), '#f7a8c4', { rot: [0.75 * Math.cos(a), 0, -0.75 * Math.sin(a)], scale: [0.72, 1, 0.42] })),
    ...circle(6, (a) => sp(0.12, around(0.08, 3.02, a), '#ffd9e6', { rot: [0.35 * Math.cos(a), 0, -0.35 * Math.sin(a)], scale: [0.7, 1.05, 0.45] }), PI / 6),
    ic(0.11, [0, 3.14, 0], '#ffe08a', { emissive: GLOW }),
    // Falling water
    ...circle(10, (a) => cy(0.02, 0.035, 0.98, around(0.89, 1.14, a), '#d6f3fa', { opacity: 0.62 })),
    ...circle(8, (a) => cy(0.014, 0.026, 0.64, around(0.51, 2.06, a), '#d6f3fa', { opacity: 0.62 })),
    // Lily pads
    ...[[0.92, 0.6], [0.98, 2.5], [0.88, 4.3]].flatMap(([r, a], i) => [cy(0.14, 0.14, 0.025, around(r, 0.605, a), '#5fae66'), ...flower(0.085, around(r, 0.645, a), i % 2 ? '#fffaf0' : '#f7a8c4', '#ffd166', { petals: 5 })]),
    // Beds of flowers in the corners and two benches
    ...circle(4, (a, i) => [
      facing(0.86, 0.2, 0.32, around(1.82, 0.17, a), a, '#c97b5a'),
      facing(0.78, 0.06, 0.24, around(1.82, 0.27, a), a, '#6b4a35'),
      ...[-0.28, 0, 0.28].flatMap((k, j) => {
        const [x, , z] = around(1.82, 0, a);
        const px = x + Math.cos(a) * k;
        const pz = z - Math.sin(a) * k;
        return [ic(0.13, [px, 0.34, pz], j % 2 ? LEAF[0] : LEAF[1]), ...flower(0.085, [px, 0.47, pz], [['#f28bb0', '#ffd166', '#fffaf0'], ['#c3a6f0', '#fffaf0', '#f28bb0']][i % 2][j])];
      })
    ], PI / 4),
    ...[PI / 2, -PI / 2].flatMap((a) => {
      const [x, , z] = around(1.72, 0, a);
      return [
        facing(0.92, 0.06, 0.13, [x, 0.36, z + 0], a, '#c79b6b'),
        facing(0.92, 0.06, 0.13, [x + Math.sin(a) * 0.16, 0.36, z], a, '#b98b5e'),
        facing(0.92, 0.2, 0.05, [x + Math.sin(a) * 0.27, 0.56, z], a, '#c79b6b'),
        ...[-0.36, 0.36].map((k) => bx(0.36, 0.3, 0.07, [x + Math.sin(a) * 0.08, 0.2, k], '#6f7a86'))
      ];
    }),
    ...lampPost([1.2, 0.06, -1.42], 1.15, '#4f6d8f'),
    ...lampPost([-1.2, 0.06, -1.42], 1.15, '#4f6d8f')
  ],
  [4, 4]
);

/* ---------------- observatory ---------------- */

const observatory: ModelSpec = model(
  [
    cy(1.23, 1.27, 1.6, [0, 1.16, 0], '#f4efe4'),
    sp(1.17, [0, 2.06, 0], '#7a8fe0'),
    cy(1.55, 1.66, 0.2, [0, 0.1, 0], '#b9ada2'),
    cy(1.38, 1.46, 0.2, [0, 0.29, 0], '#cbbfb3'),
    // Pilasters, tall lit windows and a cornice of brass studs
    ...circle(10, (a) => [facing(0.16, 1.5, 0.1, around(1.23, 1.13, a), a, '#dcd2c0'), facing(0.22, 0.1, 0.14, around(1.24, 0.44, a), a, '#cbbfb3'), facing(0.22, 0.1, 0.14, around(1.22, 1.84, a), a, '#cbbfb3')], PI / 10),
    ...[1, 2, 3, 7, 8, 9].flatMap((i) => lattice(0.24, 0.62, around(1.24, 1.16, (i / 10) * PI * 2), (i / 10) * PI * 2, '#5a4fb0')),
    cy(1.33, 1.28, 0.14, [0, 1.98, 0], '#efe6d8'),
    tr(1.3, 0.05, [0, 2.07, 0], '#e8b54a', { rot: FLAT }),
    ...circle(20, (a) => ic(0.045, around(1.32, 1.97, a), '#e8b54a')),
    // Ribbed dome with constellations, and the open slit
    ...[0.45, 0.9, 1.35, 1.8, 2.25, 2.7].map((a) => tr(1.168, 0.026, [0, 2.06, 0], '#5a6cc4', { rot: [0, a, 0] })),
    bx(0.44, 0.5, 1.12, [0, 2.86, 0.42], '#2c2b63', { rot: [0.5, 0, 0] }),
    ...[-0.25, 0.25].map((x) => bx(0.07, 0.56, 1.22, [x, 2.87, 0.43], '#e8b54a', { rot: [0.5, 0, 0] })),
    ...[[0.55, 0.95], [0.75, 1.35], [1.02, 0.75], [0.85, 2.1], [0.6, 2.35], [0.7, -1.0], [0.95, -1.4], [0.5, -0.75], [0.8, -2.0]].map(([lift, a], i) => ic(i % 3 ? 0.045 : 0.065, [Math.sin(a) * 1.175 * Math.cos(lift), 2.06 + Math.sin(lift) * 1.175, Math.cos(a) * 1.175 * Math.cos(lift)], '#fff4b8', { emissive: GLOW })),
    // Brass telescope
    cy(0.19, 0.24, 1.15, [0, 3.02, 0.62], '#e8b54a', { rot: [0.8, 0, 0] }),
    cy(0.26, 0.2, 0.62, [0, 3.56, 1.18], '#f2c763', { rot: [0.8, 0, 0] }),
    ...[[2.98, 0.58, 0.25], [3.33, 0.94, 0.24], [3.76, 1.39, 0.29]].map(([y, z, r]) => cy(r, r, 0.08, [0, y, z], '#b98534', { rot: [0.8, 0, 0] })),
    cy(0.25, 0.25, 0.04, [0, 3.8, 1.43], '#bfeaf5', { rot: [0.8, 0, 0], emissive: '#5fb0e0' }),
    cy(0.05, 0.05, 0.55, [0.24, 3.36, 0.72], '#b98534', { rot: [0.8, 0, 0] }),
    // Door under a moon, steps, chart table and a lamp
    ...door(0.52, 1.02, [0, 0.38, 1.24], 0, '#5a4fb0', '#3b3a7a'),
    sp(0.13, [0, 1.62, 1.29], '#ffe08a', { scale: [1, 1, 0.4] }),
    sp(0.11, [0.055, 1.645, 1.32], '#f4efe4', { scale: [1, 1, 0.4] }),
    bx(0.92, 0.14, 0.34, [0, 0.27, 1.5], '#d9cfc4'),
    bx(1.06, 0.13, 0.34, [0, 0.13, 1.74], '#cbbfb3'),
    cy(0.05, 0.08, 0.5, [1.14, 0.45, 1.0], '#8a6247'),
    bx(0.56, 0.04, 0.4, [1.14, 0.72, 1.0], '#a77b52', { rot: [0.25, 0.75, 0] }),
    bx(0.46, 0.045, 0.32, [1.14, 0.725, 1.0], '#3b3a7a', { rot: [0.25, 0.75, 0] }),
    ...[[-0.08, 0.05], [0.07, -0.03], [0.02, 0.1]].map(([x, z]) => ic(0.022, [1.14 + x, 0.76, 1.0 + z], '#ffe08a')),
    ...lampPost([-1.12, 0.2, 1.1], 0.85, '#3b3a7a'),
    ...shrub(0.2, [-1.42, 0.05, 0.6], ['#5c8f86', '#7fb3a4'], '#c3a6f0'),
    ...shrub(0.2, [1.46, 0.05, 0.42], ['#5c8f86', '#7fb3a4'], '#c3a6f0')
  ],
  [3, 3]
);

/* ---------------- arch ---------------- */

const SAND = ['#e3b97c', '#d6a45f', '#edca94', '#cf9a58'] as const;
const pier = (x: number): Primitive[] =>
  [0, 1, 2, 3, 4, 5].flatMap((i) => {
    const y = 0.42 + i * 0.4;
    // Coursed like a dry-stone wall: one long stone, then two short ones.
    return i % 2
      ? [bx(0.8, 0.38, 0.8, [x, y, 0], SAND[(i + (x > 0 ? 1 : 0)) % 4])]
      : [bx(0.4, 0.38, 0.86, [x - 0.21, y, 0], SAND[(i + 1) % 4]), bx(0.4, 0.38, 0.82, [x + 0.21, y, 0], SAND[(i + 2) % 4])];
  });

const arch: ModelSpec = model(
  [
    bx(1.0, 0.24, 1.04, [1.4, 0.12, 0], '#d8a868'),
    bx(1.0, 0.24, 1.04, [-1.4, 0.12, 0], '#c97b5a'),
    ...pier(1.4),
    ...pier(-1.4),
    ...[1.4, -1.4].flatMap((x) => [bx(1.02, 0.13, 1.02, [x, 2.68, 0], '#c97b5a'), bx(0.92, 0.1, 0.94, [x, 2.8, 0], '#f3d3a1')]),
    // Wedge stones around the curve, and an inner ring of small bricks
    ...Array.from({ length: 11 }, (_, i) => {
      const a = ((i + 0.5) / 11) * PI;
      return bx(0.62, 0.47, 0.76 + (i % 2) * 0.06, [Math.cos(a) * 1.4, 2.85 + Math.sin(a) * 1.4, 0], SAND[(i * 3) % 4], { rot: [0, 0, a] });
    }),
    ...Array.from({ length: 13 }, (_, i) => {
      const a = ((i + 0.5) / 13) * PI;
      return bx(0.13, 0.25, 0.9, [Math.cos(a) * 1.06, 2.85 + Math.sin(a) * 1.06, 0], i % 2 ? '#c97b5a' : '#b5654a', { rot: [0, 0, a] });
    }),
    // Keystone and its star
    bx(0.62, 0.86, 1.02, [0, 4.3, 0], '#f3d3a1'),
    bx(0.78, 0.14, 1.12, [0, 4.78, 0], '#c97b5a'),
    ...star(0.3, [0, 4.32, 0.54], '#ffcf3f', { glow: GLOW }),
    cy(0.16, 0.24, 0.16, [0, 4.92, 0], '#d6a45f'),
    ...star(0.44, [0, 5.32, 0], '#ffd84a', { glow: GLOW, depth: 0.5 }),
    // The small steps: a path of ever larger stones leading through
    ...[[-0.18, 1.75, 0.15], [0.2, 1.36, 0.18], [-0.16, 0.95, 0.21], [0.2, 0.48, 0.24], [-0.12, -0.04, 0.27], [0.18, -0.6, 0.3], [-0.1, -1.2, 0.33]].map(([x, z, r], i) => cy(r, r * 1.08, 0.07 + i * 0.012, [x, 0.04, z], SAND[i % 4])),
    // Vines spilling down one side, planters and lanterns
    ...[[1.9, 3.95], [1.72, 3.6], [1.95, 3.25], [1.86, 2.9], [1.95, 2.45], [1.88, 2.05], [1.93, 1.65]].flatMap(([x, y], i) => [ic(0.2 - i * 0.012, [x - 0.1, y, 0.3 - (i % 2) * 0.2], i % 2 ? '#83c873' : '#5fae66', { rot: [i, i * 2, 0] }), ...(i % 2 ? [] : flower(0.09, [x + 0.02, y + 0.04, 0.5], '#f28b9b', '#ffd95e', { tilt: 1.2 }))]),
    ...[[-1.05, 4.2], [-1.32, 3.98], [-0.72, 4.45]].map(([x, y], i) => ic(0.19, [x, y, 0.28], i % 2 ? '#83c873' : '#5fae66', { rot: [i, 1, i] })),
    ...[1, -1].flatMap((s) => [
      ...lantern(0.13, [s * 1.0, 2.42, 0.56], '#8a4a3f'),
      bx(0.05, 0.05, 0.4, [s * 1.0, 2.66, 0.42], '#8a4a3f'),
      cy(0.24, 0.18, 0.3, [s * 1.45, 0.15, 0.86], '#b5654a'),
      cp(0.1, 0.3, [s * 1.45 - 0.06, 0.52, 0.86], '#7fae6a'),
      cp(0.055, 0.12, [s * 1.45 + 0.1, 0.5, 0.9], '#a6c46b', { rot: [0, 0, -0.5] }),
      ...flower(0.075, [s * 1.45 - 0.06, 0.8, 0.86], '#f7a8c4')
    ]),
    ...[[2.0, -0.35], [-1.98, 0.3], [-1.9, -0.5]].map(([x, z], i) => dd(0.2, [x, 0.1, z], SAND[i], { rot: [i, i, 0], scale: [1.2, 0.8, 1] }))
  ],
  [4, 4]
);

/* ---------------- pagoda ---------------- */

/** One storey: lacquered posts, lit paper screens, a balcony rail and a deep layered eave with upturned corners. */
function pagodaTier(y: number, w: number, h: number): Primitive[] {
  const e = w / 2 + 0.44;
  const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  return [
    bx(w - 0.06, h, w - 0.06, [0, y + h / 2, 0], '#c94f4f'),
    ...corners.map(([sx, sz]) => cy(0.06, 0.07, h, [sx * (w / 2 - 0.02), y + h / 2, sz * (w / 2 - 0.02)], '#9c3a3d')),
    ...[0, PI / 2, PI, -PI / 2].flatMap((a) => {
      const s = Math.sin(a);
      const c = Math.cos(a);
      const n = w > 1.5 ? [-0.29, 0.29] : [0];
      const pane = w > 1.5 ? w * 0.22 : w * 0.46;
      if (w > 1.5 && a === 0) return [];
      return n.flatMap((k) => lattice(pane, h * 0.5, [s * (w / 2 - 0.02) + c * k * w * 0.85, y + h * 0.5, c * (w / 2 - 0.02) - s * k * w * 0.85], a, '#7a3330', '#ffe3ad'));
    }),
    bx(w + 0.14, 0.08, w + 0.14, [0, y + h - 0.02, 0], '#e8b54a'),
    bx(w + 0.34, 0.07, w + 0.34, [0, y + h + 0.05, 0], '#7a3330'),
    // Eave: three courses that lift toward the corners
    bx(e * 2, 0.08, e * 2, [0, y + h + 0.13, 0], '#2f5f7f'),
    bx(e * 1.72, 0.09, e * 1.72, [0, y + h + 0.21, 0], '#4f86a8'),
    bx(e * 1.4, 0.09, e * 1.4, [0, y + h + 0.3, 0], '#3f6f8f'),
    bx(e * 1.1, 0.09, e * 1.1, [0, y + h + 0.39, 0], '#4f86a8'),
    ...corners.flatMap(([sx, sz]) => [
      bx(0.16, 0.08, 0.62, [sx * (e - 0.16), y + h + 0.24, sz * (e - 0.16)], '#3f6f8f', { rot: [0, Math.atan2(sx, sz), 0] }),
      cn(0.075, 0.34, [sx * (e + 0.08), y + h + 0.34, sz * (e + 0.08)], '#e8b54a', { rot: [sz * 0.5, 0, -sx * 0.5] })
    ])
  ];
}

const paperLantern = (x: number, y: number, z: number, r: number, color: string): Primitive[] => [
  sp(r, [x, y, z], color, { emissive: GLOW, scale: [1, 1.15, 1] }),
  cy(r * 0.5, r * 0.5, r * 0.3, [x, y + r * 1.15, z], '#7a3330'),
  cy(r * 0.5, r * 0.5, r * 0.3, [x, y - r * 1.15, z], '#7a3330'),
  cy(r * 0.12, r * 0.22, r * 0.9, [x, y - r * 1.75, z], '#e8b54a')
];

const pagoda: ModelSpec = model(
  [
    bx(2.2, 0.16, 2.2, [0, 0.36, 0], '#c94f4f'),
    bx(2.5, 0.28, 2.5, [0, 0.14, 0], '#4f86a8'),
    bx(2.56, 0.1, 2.56, [0, 0.3, 0], '#d8cfc2'),
    bx(2.7, 0.12, 2.7, [0, 0.06, 0], '#a49b90'),
    ...pagodaTier(0.42, 1.7, 1.0),
    ...pagodaTier(2.02, 1.3, 0.85),
    ...pagodaTier(3.42, 0.95, 0.7),
    // Balcony rails on the upper storeys
    ...[[1.95, 1.62], [3.35, 1.24]].flatMap(([y, w]) => [0, PI / 2, PI, -PI / 2].flatMap((a) => [facing(w, 0.04, 0.05, [(Math.sin(a) * w) / 2, y + 0.2, (Math.cos(a) * w) / 2], a, '#e8b54a'), ...[-0.4, -0.13, 0.13, 0.4].map((k) => facing(0.035, 0.2, 0.035, [(Math.sin(a) * w) / 2 + Math.cos(a) * k * w, y + 0.1, (Math.cos(a) * w) / 2 - Math.sin(a) * k * w], a, '#9c3a3d'))])),
    // Finial
    ...steppedRoof(0.72, 0.34, 4.58, ['#3f6f8f', '#4f86a8'], 4, 0.16),
    cy(0.04, 0.05, 0.62, [0, 5.2, 0], '#e8b54a'),
    ...[0.2, 0.15, 0.1].map((r, i) => tr(r, 0.028, [0, 5.08 + i * 0.15, 0], '#e8b54a', { rot: FLAT })),
    sp(0.09, [0, 5.56, 0], '#ffd166'),
    // Lanterns hung from the front corners of every eave
    ...paperLantern(1.16, 1.2, 1.16, 0.18, '#ffb43b'),
    ...paperLantern(-1.16, 1.2, 1.16, 0.18, '#ffb43b'),
    ...paperLantern(0.96, 2.66, 0.96, 0.15, '#f7a8c4'),
    ...paperLantern(-0.96, 2.66, 0.96, 0.15, '#f7a8c4'),
    ...paperLantern(0.79, 3.92, 0.79, 0.12, '#ffe08a'),
    ...paperLantern(-0.79, 3.92, 0.79, 0.12, '#ffe08a'),
    // Double doors, name board, steps and two incense bowls
    bx(0.82, 0.8, 0.06, [0, 0.82, 0.84], '#e8b54a'),
    ...[-0.19, 0.19].flatMap((x) => [bx(0.34, 0.72, 0.06, [x, 0.8, 0.865], '#5a2f2c'), bx(0.24, 0.3, 0.06, [x, 0.92, 0.875], '#ffe3ad', { emissive: GLOW }), ic(0.035, [x * 0.35, 0.72, 0.91], '#ffd166')]),
    bx(0.7, 0.18, 0.07, [0, 1.3, 0.9], '#2f5f7f'),
    ...[-0.18, 0, 0.18].map((x) => ic(0.045, [x, 1.3, 0.945], '#ffd166')),
    bx(0.9, 0.24, 0.3, [0, 0.24, 1.32], '#d8cfc2'),
    bx(1.05, 0.12, 0.3, [0, 0.1, 1.52], '#c2b8ab'),
    ...[0.72, -0.72].flatMap((x) => [cy(0.17, 0.1, 0.18, [x, 0.52, 1.14], '#e8b54a'), tr(0.165, 0.025, [x, 0.61, 1.14], '#f7d98a', { rot: FLAT }), cy(0.012, 0.012, 0.2, [x, 0.7, 1.14], '#9c3a3d')]),
    ...shrub(0.2, [1.32, 0.02, 0.35], LEAF, '#f7a8c4'),
    ...shrub(0.2, [-1.32, 0.02, 0.35], LEAF, '#f7a8c4')
  ],
  [3, 3]
);

/* ---------------- star monument ---------------- */

/** A cut crystal: a long faceted gem standing on its point, leaning by `lean` toward angle `a`. */
const crystal = (r: number, h: number, a: number, dist: number, lean: number, color: string, glow: string): Primitive =>
  ic(r, around(dist, 0.62 + h * 0.42, a), color, { scale: [1, h / (r * 2), 1], rot: [Math.cos(a) * lean, 0, -Math.sin(a) * lean], emissive: glow });

const starMonument: ModelSpec = model(
  [
    ic(0.52, [0, 2.45, 0], '#cdbcf2', { scale: [1, 3.5, 1], emissive: '#5a4f9c' }),
    cy(1.4, 1.5, 0.24, [0, 0.48, 0], '#b9b4e8'),
    cy(1.76, 1.86, 0.22, [0, 0.11, 0], '#8478c8'),
    cy(1.58, 1.66, 0.16, [0, 0.3, 0], '#9a8fd0'),
    // Star dust set into the steps
    tr(1.44, 0.03, [0, 0.61, 0], '#ffcf3f', { rot: FLAT }),
    ...circle(24, (a, i) => ic(i % 3 ? 0.035 : 0.06, around(1.72, 0.24, a), '#fff4b8', { emissive: GLOW })),
    ...circle(8, (a) => facing(0.3, 0.13, 0.05, around(1.45, 0.48, a), a, '#ffe9a8', { emissive: GLOW }), EIGHT),
    // The cluster
    crystal(0.3, 2.3, 1.05, 0.52, 0.24, '#9fdcf4', '#5a4f9c'),
    crystal(0.28, 2.0, -1.15, 0.52, 0.27, '#f7c6e8', '#5a4f9c'),
    crystal(0.26, 1.7, 2.9, 0.55, 0.3, '#9fdcf4', '#5a4f9c'),
    crystal(0.2, 1.15, 0.1, 0.72, 0.42, '#f7c6e8', '#5a4f9c'),
    crystal(0.17, 0.95, -0.45, 0.86, 0.5, '#cdbcf2', '#5a4f9c'),
    crystal(0.18, 1.0, 0.72, 0.9, 0.5, '#cdbcf2', '#5a4f9c'),
    crystal(0.15, 0.8, 1.85, 0.92, 0.5, '#f7c6e8', '#5a4f9c'),
    crystal(0.15, 0.8, -2.1, 0.9, 0.5, '#9fdcf4', '#5a4f9c'),
    ...circle(9, (a, i) => dd(0.17, around(1.02 + (i % 2) * 0.14, 0.64, a), i % 2 ? '#9a8fd0' : '#7d71c2', { rot: [i, i * 2, 0], scale: [1.2, 0.7, 1] })),
    // The star, cradled in a golden crescent
    ...star(0.62, [0, 4.66, 0], '#ffd84a', { glow: GLOW, depth: 0.5 }),
    ...Array.from({ length: 15 }, (_, i) => {
      const a = PI * (1.1 + (i / 14) * 0.8);
      return bx(0.2, 0.05 + 0.1 * Math.sin((i / 14) * PI), 0.12, [Math.cos(a) * 0.74, 4.66 + Math.sin(a) * 0.74, 0], '#e8b54a', { rot: [0, 0, a + PI / 2] });
    }),
    // Four small obelisks with lights, and star flowers between them
    ...circle(4, (a) => [cy(0.05, 0.11, 0.62, around(1.62, 0.62, a), '#8478c8'), ic(0.1, around(1.62, 1.02, a), '#fff4b8', { emissive: GLOW, scale: [1, 1.5, 1] })], PI / 4),
    ...circle(4, (a, i) => flower(0.12, around(1.6, 0.44, a), i % 2 ? '#fffaf0' : '#f7c6e8', '#ffd95e', { tilt: 0.5 }))
  ],
  [4, 4]
);

export const LANDMARK_MODELS = {
  lm_lighthouse: lighthouse,
  lm_windmill: windmill,
  lm_clock_tower: clockTower,
  lm_bandstand: bandstand,
  lm_treehouse: treehouse,
  lm_fountain_plaza: fountain,
  lm_observatory: observatory,
  lm_great_arch: arch,
  lm_harbor_pagoda: pagoda,
  lm_star_monument: starMonument
} as const;
