/**
 * Declarative part lists for the 16 villager species and their hats. Units are meters; the head group
 * origin is the head center, the body group origin is the feet. Faces look toward +Z.
 */
import type { AvatarStyle, Species } from '../../core/types';
import type { GeoKind } from './geometry';

/** Color slots resolved against the villager's palette. Anything else is a literal hex color. */
export type ColorSlot = 'body' | 'accent' | 'eyes' | 'top' | 'hat' | 'dark' | 'white' | 'pink' | 'beak' | 'antler' | 'gold' | 'straw' | 'leaf';
export type Vec3 = [number, number, number];

export interface Part {
  g: GeoKind;
  c: ColorSlot | `#${string}`;
  p: Vec3;
  s: Vec3;
  r?: Vec3;
  /** Render both faces (open shapes like hoods). */
  double?: boolean;
}

export interface SpeciesSpec {
  /** Head ellipsoid radii. */
  head: Vec3;
  /** Extra head features (ears, snouts, masks...). */
  features: Part[];
  /** Tail parts in body space. */
  tail: Part[];
  /** Eye placement (x offset from center, y, z) and size multiplier. */
  eye: { x: number; y: number; z: number; size: number };
  /** Leg color slot (ducks/penguins have orange feet). */
  legs: ColorSlot;
  /** Show blush marks. */
  blush: boolean;
  /** Height of the head top where hats sit (defaults to head radius). */
  hatY?: number;
  /** Belly patch color on the torso front (drawn under the top's hem). */
  belly?: ColorSlot;
}

const P = Math.PI;

const defaultEye = { x: 0.1, y: 0.02, z: 0.235, size: 1 };

export const SPECIES_SPECS: Record<Species, SpeciesSpec> = {
  cat: {
    head: [0.3, 0.26, 0.27],
    eye: defaultEye,
    legs: 'body',
    blush: true,
    features: [
      { g: 'cone', c: 'body', p: [-0.16, 0.22, 0], s: [0.085, 0.15, 0.06], r: [0, 0, 0.35] },
      { g: 'cone', c: 'body', p: [0.16, 0.22, 0], s: [0.085, 0.15, 0.06], r: [0, 0, -0.35] },
      { g: 'cone', c: 'pink', p: [-0.155, 0.21, 0.025], s: [0.05, 0.1, 0.03], r: [0, 0, 0.35] },
      { g: 'cone', c: 'pink', p: [0.155, 0.21, 0.025], s: [0.05, 0.1, 0.03], r: [0, 0, -0.35] },
      { g: 'sphere', c: 'accent', p: [0, -0.075, 0.225], s: [0.085, 0.055, 0.05] },
      { g: 'sphere', c: 'pink', p: [0, -0.045, 0.27], s: [0.024, 0.017, 0.015] },
      { g: 'box', c: 'dark', p: [-0.2, -0.06, 0.2], s: [0.08, 0.006, 0.006], r: [0, 0.5, 0.12] },
      { g: 'box', c: 'dark', p: [0.2, -0.06, 0.2], s: [0.08, 0.006, 0.006], r: [0, -0.5, -0.12] }
    ],
    tail: [{ g: 'arc', c: 'body', p: [0, 0.32, -0.22], s: [0.13, 0.13, 0.13], r: [0, P / 2, 0] }]
  },
  dog: {
    head: [0.3, 0.27, 0.27],
    eye: defaultEye,
    legs: 'body',
    blush: true,
    features: [
      { g: 'sphere', c: 'accent', p: [-0.27, 0.0, -0.01], s: [0.07, 0.15, 0.06], r: [0, 0, 0.28] },
      { g: 'sphere', c: 'accent', p: [0.27, 0.0, -0.01], s: [0.07, 0.15, 0.06], r: [0, 0, -0.28] },
      { g: 'sphere', c: 'accent', p: [0, -0.08, 0.22], s: [0.11, 0.08, 0.08] },
      { g: 'sphere', c: 'dark', p: [0, -0.05, 0.3], s: [0.038, 0.028, 0.025] }
    ],
    tail: [{ g: 'cone', c: 'accent', p: [0, 0.3, -0.2], s: [0.04, 0.14, 0.04], r: [-0.7, 0, 0] }]
  },
  bunny: {
    head: [0.29, 0.26, 0.27],
    eye: defaultEye,
    legs: 'body',
    blush: true,
    features: [
      { g: 'sphere', c: 'body', p: [-0.09, 0.4, -0.03], s: [0.06, 0.2, 0.045], r: [0, 0, 0.12] },
      { g: 'sphere', c: 'body', p: [0.09, 0.4, -0.03], s: [0.06, 0.2, 0.045], r: [0, 0, -0.12] },
      { g: 'sphere', c: 'pink', p: [-0.09, 0.41, -0.002], s: [0.035, 0.15, 0.02], r: [0, 0, 0.12] },
      { g: 'sphere', c: 'pink', p: [0.09, 0.41, -0.002], s: [0.035, 0.15, 0.02], r: [0, 0, -0.12] },
      { g: 'sphere', c: 'accent', p: [0, -0.075, 0.225], s: [0.08, 0.055, 0.05] },
      { g: 'sphere', c: 'pink', p: [0, -0.045, 0.27], s: [0.022, 0.016, 0.014] }
    ],
    tail: [{ g: 'sphere', c: 'white', p: [0, 0.2, -0.2], s: [0.065, 0.065, 0.065] }]
  },
  bear: {
    head: [0.31, 0.27, 0.28],
    eye: { ...defaultEye, x: 0.105 },
    legs: 'body',
    blush: true,
    features: [
      { g: 'sphere', c: 'body', p: [-0.2, 0.2, -0.02], s: [0.085, 0.085, 0.06] },
      { g: 'sphere', c: 'body', p: [0.2, 0.2, -0.02], s: [0.085, 0.085, 0.06] },
      { g: 'sphere', c: 'accent', p: [-0.2, 0.2, 0.02], s: [0.05, 0.05, 0.03] },
      { g: 'sphere', c: 'accent', p: [0.2, 0.2, 0.02], s: [0.05, 0.05, 0.03] },
      { g: 'sphere', c: 'accent', p: [0, -0.08, 0.22], s: [0.12, 0.085, 0.08] },
      { g: 'sphere', c: 'dark', p: [0, -0.05, 0.3], s: [0.04, 0.028, 0.025] }
    ],
    tail: [{ g: 'sphere', c: 'body', p: [0, 0.18, -0.2], s: [0.05, 0.05, 0.05] }]
  },
  fox: {
    head: [0.3, 0.26, 0.27],
    eye: defaultEye,
    legs: 'dark',
    blush: true,
    features: [
      { g: 'cone', c: 'body', p: [-0.16, 0.24, 0], s: [0.1, 0.19, 0.06], r: [0, 0, 0.3] },
      { g: 'cone', c: 'body', p: [0.16, 0.24, 0], s: [0.1, 0.19, 0.06], r: [0, 0, -0.3] },
      { g: 'cone', c: 'dark', p: [-0.192, 0.31, 0.005], s: [0.045, 0.07, 0.04], r: [0, 0, 0.3] },
      { g: 'cone', c: 'dark', p: [0.192, 0.31, 0.005], s: [0.045, 0.07, 0.04], r: [0, 0, -0.3] },
      { g: 'sphere', c: 'accent', p: [-0.1, -0.08, 0.19], s: [0.12, 0.09, 0.09] },
      { g: 'sphere', c: 'accent', p: [0.1, -0.08, 0.19], s: [0.12, 0.09, 0.09] },
      { g: 'sphere', c: 'accent', p: [0, -0.07, 0.24], s: [0.08, 0.06, 0.07] },
      { g: 'sphere', c: 'dark', p: [0, -0.05, 0.305], s: [0.03, 0.022, 0.02] }
    ],
    tail: [
      { g: 'sphere', c: 'body', p: [0, 0.24, -0.27], s: [0.1, 0.1, 0.2], r: [0.6, 0, 0] },
      { g: 'sphere', c: 'accent', p: [0, 0.36, -0.42], s: [0.065, 0.065, 0.08], r: [0.6, 0, 0] }
    ]
  },
  frog: {
    head: [0.33, 0.23, 0.27],
    eye: { x: 0.13, y: 0.2, z: 0.15, size: 1.05 },
    hatY: 0.31,
    legs: 'body',
    blush: true,
    belly: 'accent',
    features: [
      { g: 'sphere', c: 'body', p: [-0.13, 0.18, 0.08], s: [0.095, 0.09, 0.09] },
      { g: 'sphere', c: 'body', p: [0.13, 0.18, 0.08], s: [0.095, 0.09, 0.09] },
      { g: 'arc', c: 'dark', p: [0, -0.04, 0.255], s: [0.11, 0.06, 0.05], r: [0, 0, P] },
      { g: 'sphere', c: 'accent', p: [0, -0.12, 0.17], s: [0.2, 0.08, 0.1] }
    ],
    tail: []
  },
  duck: {
    head: [0.28, 0.27, 0.27],
    eye: { ...defaultEye, y: 0.05 },
    legs: 'beak',
    blush: true,
    features: [
      { g: 'sphere', c: 'beak', p: [0, -0.06, 0.27], s: [0.11, 0.035, 0.1] },
      { g: 'sphere', c: 'beak', p: [0, -0.085, 0.26], s: [0.09, 0.025, 0.08] },
      { g: 'cone', c: 'body', p: [0, 0.3, 0], s: [0.035, 0.1, 0.035], r: [-0.3, 0, 0] },
      { g: 'cone', c: 'body', p: [0.03, 0.29, -0.02], s: [0.03, 0.08, 0.03], r: [-0.5, 0, -0.4] }
    ],
    tail: [{ g: 'cone', c: 'body', p: [0, 0.26, -0.2], s: [0.09, 0.12, 0.05], r: [-1.1, 0, 0] }]
  },
  owl: {
    head: [0.31, 0.27, 0.27],
    eye: { x: 0.11, y: 0.02, z: 0.245, size: 1.2 },
    legs: 'beak',
    blush: false,
    belly: 'accent',
    features: [
      { g: 'cone', c: 'body', p: [-0.19, 0.24, -0.01], s: [0.05, 0.13, 0.04], r: [0, 0, 0.55] },
      { g: 'cone', c: 'body', p: [0.19, 0.24, -0.01], s: [0.05, 0.13, 0.04], r: [0, 0, -0.55] },
      { g: 'sphere', c: 'accent', p: [-0.11, 0.02, 0.215], s: [0.095, 0.095, 0.04] },
      { g: 'sphere', c: 'accent', p: [0.11, 0.02, 0.215], s: [0.095, 0.095, 0.04] },
      { g: 'cone', c: 'beak', p: [0, -0.07, 0.275], s: [0.03, 0.07, 0.03], r: [P, 0, 0] }
    ],
    tail: [{ g: 'cone', c: 'body', p: [0, 0.14, -0.19], s: [0.1, 0.1, 0.04], r: [-2.4, 0, 0] }]
  },
  sheep: {
    head: [0.28, 0.25, 0.26],
    eye: defaultEye,
    legs: 'dark',
    blush: true,
    features: [
      { g: 'sphere', c: 'accent', p: [0, 0.22, 0.02], s: [0.11, 0.09, 0.1] },
      { g: 'sphere', c: 'accent', p: [-0.13, 0.19, 0.0], s: [0.1, 0.09, 0.1] },
      { g: 'sphere', c: 'accent', p: [0.13, 0.19, 0.0], s: [0.1, 0.09, 0.1] },
      { g: 'sphere', c: 'accent', p: [-0.07, 0.21, -0.12], s: [0.1, 0.09, 0.1] },
      { g: 'sphere', c: 'accent', p: [0.07, 0.21, -0.12], s: [0.1, 0.09, 0.1] },
      { g: 'sphere', c: 'accent', p: [-0.21, 0.08, -0.08], s: [0.08, 0.08, 0.08] },
      { g: 'sphere', c: 'accent', p: [0.21, 0.08, -0.08], s: [0.08, 0.08, 0.08] },
      { g: 'sphere', c: 'body', p: [-0.29, 0.0, 0], s: [0.1, 0.04, 0.05], r: [0, 0, -0.35] },
      { g: 'sphere', c: 'body', p: [0.29, 0.0, 0], s: [0.1, 0.04, 0.05], r: [0, 0, 0.35] },
      { g: 'sphere', c: 'pink', p: [0, -0.06, 0.255], s: [0.025, 0.017, 0.014] }
    ],
    tail: [{ g: 'sphere', c: 'accent', p: [0, 0.2, -0.2], s: [0.07, 0.07, 0.07] }]
  },
  penguin: {
    head: [0.29, 0.27, 0.27],
    eye: { ...defaultEye, y: 0.04, z: 0.275 },
    legs: 'beak',
    blush: true,
    belly: 'accent',
    features: [
      { g: 'sphere', c: 'accent', p: [0, -0.02, 0.14], s: [0.23, 0.2, 0.13] },
      { g: 'cone', c: 'beak', p: [0, -0.05, 0.29], s: [0.04, 0.08, 0.03], r: [P / 2, 0, 0] }
    ],
    tail: [{ g: 'cone', c: 'body', p: [0, 0.1, -0.18], s: [0.08, 0.08, 0.04], r: [-2.2, 0, 0] }]
  },
  hamster: {
    head: [0.3, 0.26, 0.27],
    eye: { ...defaultEye, size: 0.9 },
    legs: 'body',
    blush: true,
    features: [
      { g: 'sphere', c: 'body', p: [-0.18, 0.2, -0.02], s: [0.06, 0.06, 0.04] },
      { g: 'sphere', c: 'body', p: [0.18, 0.2, -0.02], s: [0.06, 0.06, 0.04] },
      { g: 'sphere', c: 'pink', p: [-0.18, 0.2, 0.005], s: [0.035, 0.035, 0.02] },
      { g: 'sphere', c: 'pink', p: [0.18, 0.2, 0.005], s: [0.035, 0.035, 0.02] },
      { g: 'sphere', c: 'accent', p: [-0.16, -0.09, 0.14], s: [0.1, 0.085, 0.09] },
      { g: 'sphere', c: 'accent', p: [0.16, -0.09, 0.14], s: [0.1, 0.085, 0.09] },
      { g: 'sphere', c: 'accent', p: [0, -0.08, 0.215], s: [0.07, 0.05, 0.05] },
      { g: 'sphere', c: 'pink', p: [0, -0.05, 0.27], s: [0.02, 0.015, 0.013] }
    ],
    tail: [{ g: 'sphere', c: 'accent', p: [0, 0.16, -0.19], s: [0.035, 0.035, 0.035] }]
  },
  deer: {
    head: [0.29, 0.26, 0.27],
    eye: defaultEye,
    legs: 'dark',
    blush: true,
    features: [
      { g: 'cyl', c: 'antler', p: [-0.1, 0.33, -0.02], s: [0.018, 0.18, 0.018], r: [0, 0, 0.35] },
      { g: 'cyl', c: 'antler', p: [0.1, 0.33, -0.02], s: [0.018, 0.18, 0.018], r: [0, 0, -0.35] },
      { g: 'cyl', c: 'antler', p: [-0.17, 0.39, -0.02], s: [0.015, 0.1, 0.015], r: [0, 0, 1.1] },
      { g: 'cyl', c: 'antler', p: [0.17, 0.39, -0.02], s: [0.015, 0.1, 0.015], r: [0, 0, -1.1] },
      { g: 'cyl', c: 'antler', p: [-0.1, 0.43, -0.02], s: [0.014, 0.09, 0.014], r: [0, 0, -0.3] },
      { g: 'cyl', c: 'antler', p: [0.1, 0.43, -0.02], s: [0.014, 0.09, 0.014], r: [0, 0, 0.3] },
      { g: 'sphere', c: 'body', p: [-0.28, 0.08, -0.01], s: [0.1, 0.045, 0.04], r: [0, 0, -0.4] },
      { g: 'sphere', c: 'body', p: [0.28, 0.08, -0.01], s: [0.1, 0.045, 0.04], r: [0, 0, 0.4] },
      { g: 'sphere', c: 'accent', p: [0, -0.08, 0.22], s: [0.09, 0.065, 0.065] },
      { g: 'sphere', c: 'dark', p: [0, -0.055, 0.28], s: [0.03, 0.022, 0.02] },
      { g: 'sphere', c: 'white', p: [-0.12, 0.17, 0.13], s: [0.022, 0.022, 0.012] },
      { g: 'sphere', c: 'white', p: [0.13, 0.19, 0.11], s: [0.018, 0.018, 0.012] }
    ],
    tail: [{ g: 'cone', c: 'white', p: [0, 0.27, -0.19], s: [0.04, 0.08, 0.035], r: [-0.6, 0, 0] }]
  },
  koala: {
    head: [0.31, 0.26, 0.27],
    eye: { ...defaultEye, x: 0.115, size: 0.9 },
    legs: 'body',
    blush: true,
    features: [
      { g: 'sphere', c: 'body', p: [-0.27, 0.12, -0.02], s: [0.12, 0.12, 0.06] },
      { g: 'sphere', c: 'body', p: [0.27, 0.12, -0.02], s: [0.12, 0.12, 0.06] },
      { g: 'sphere', c: 'accent', p: [-0.27, 0.12, 0.02], s: [0.08, 0.08, 0.035] },
      { g: 'sphere', c: 'accent', p: [0.27, 0.12, 0.02], s: [0.08, 0.08, 0.035] },
      { g: 'sphere', c: 'dark', p: [0, -0.04, 0.27], s: [0.05, 0.07, 0.04] }
    ],
    tail: []
  },
  raccoon: {
    head: [0.3, 0.26, 0.27],
    eye: { ...defaultEye, z: 0.25 },
    legs: 'dark',
    blush: false,
    features: [
      { g: 'sphere', c: 'dark', p: [0, 0.02, 0.195], s: [0.26, 0.075, 0.07] },
      { g: 'cone', c: 'body', p: [-0.17, 0.21, 0], s: [0.075, 0.11, 0.05], r: [0, 0, 0.35] },
      { g: 'cone', c: 'body', p: [0.17, 0.21, 0], s: [0.075, 0.11, 0.05], r: [0, 0, -0.35] },
      { g: 'cone', c: 'dark', p: [-0.165, 0.205, 0.02], s: [0.045, 0.07, 0.03], r: [0, 0, 0.35] },
      { g: 'cone', c: 'dark', p: [0.165, 0.205, 0.02], s: [0.045, 0.07, 0.03], r: [0, 0, -0.35] },
      { g: 'sphere', c: 'accent', p: [0, -0.08, 0.225], s: [0.09, 0.06, 0.06] },
      { g: 'sphere', c: 'dark', p: [0, -0.055, 0.285], s: [0.03, 0.022, 0.02] }
    ],
    tail: [
      { g: 'sphere', c: 'body', p: [0, 0.18, -0.21], s: [0.065, 0.065, 0.065] },
      { g: 'sphere', c: 'dark', p: [0, 0.22, -0.28], s: [0.068, 0.068, 0.06] },
      { g: 'sphere', c: 'body', p: [0, 0.27, -0.34], s: [0.066, 0.066, 0.06] },
      { g: 'sphere', c: 'dark', p: [0, 0.33, -0.39], s: [0.06, 0.06, 0.055] }
    ]
  },
  mouse: {
    head: [0.28, 0.25, 0.26],
    eye: { ...defaultEye, size: 0.95 },
    legs: 'body',
    blush: true,
    features: [
      { g: 'sphere', c: 'body', p: [-0.21, 0.21, -0.03], s: [0.13, 0.13, 0.03] },
      { g: 'sphere', c: 'body', p: [0.21, 0.21, -0.03], s: [0.13, 0.13, 0.03] },
      { g: 'sphere', c: 'pink', p: [-0.21, 0.21, -0.008], s: [0.09, 0.09, 0.015] },
      { g: 'sphere', c: 'pink', p: [0.21, 0.21, -0.008], s: [0.09, 0.09, 0.015] },
      { g: 'sphere', c: 'accent', p: [0, -0.07, 0.215], s: [0.07, 0.05, 0.06] },
      { g: 'sphere', c: 'pink', p: [0, -0.05, 0.275], s: [0.022, 0.017, 0.015] }
    ],
    tail: [
      { g: 'arc', c: 'pink', p: [0, 0.12, -0.3], s: [0.12, 0.12, 0.1], r: [0, P / 2, 0] },
      { g: 'arc', c: 'pink', p: [0, 0.36, -0.3], s: [0.12, 0.12, 0.1], r: [P, P / 2, 0] }
    ]
  },
  pig: {
    head: [0.3, 0.26, 0.27],
    eye: { ...defaultEye, y: 0.04 },
    legs: 'body',
    blush: true,
    features: [
      { g: 'cyl', c: 'accent', p: [0, -0.06, 0.26], s: [0.075, 0.05, 0.055], r: [P / 2, 0, 0] },
      { g: 'sphere', c: 'dark', p: [-0.025, -0.06, 0.288], s: [0.012, 0.018, 0.008] },
      { g: 'sphere', c: 'dark', p: [0.025, -0.06, 0.288], s: [0.012, 0.018, 0.008] },
      { g: 'cone', c: 'body', p: [-0.17, 0.2, 0.04], s: [0.07, 0.1, 0.04], r: [0.7, 0, 0.4] },
      { g: 'cone', c: 'body', p: [0.17, 0.2, 0.04], s: [0.07, 0.1, 0.04], r: [0.7, 0, -0.4] }
    ],
    tail: [{ g: 'torus', c: 'accent', p: [0, 0.22, -0.2], s: [0.04, 0.04, 0.04], r: [0, P / 2, 0] }]
  }
};

type HatStyle = AvatarStyle<'hat'>;

/** Hat parts in head space (head top is at y ≈ head radius). */
export function hatParts(style: HatStyle | null, headY: number): Part[] {
  const t = headY;
  switch (style) {
    case 'beanie':
      return [
        { g: 'hemi', c: 'hat', p: [0, t - 0.16, 0], s: [0.31, 0.24, 0.3] },
        { g: 'torus', c: 'hat', p: [0, t - 0.14, 0], s: [0.3, 0.3, 0.2], r: [P / 2, 0, 0] },
        { g: 'sphere', c: 'white', p: [0, t + 0.1, 0], s: [0.06, 0.06, 0.06] }
      ];
    case 'cap':
      return [
        { g: 'hemi', c: 'hat', p: [0, t - 0.13, 0], s: [0.3, 0.2, 0.29] },
        { g: 'cyl', c: 'hat', p: [0, t - 0.12, 0.25], s: [0.19, 0.015, 0.14] },
        { g: 'sphere', c: 'white', p: [0, t + 0.07, 0], s: [0.025, 0.02, 0.025] }
      ];
    case 'strawHat':
      return [
        { g: 'cyl', c: 'straw', p: [0, t - 0.06, 0], s: [0.46, 0.02, 0.46] },
        { g: 'cyl', c: 'straw', p: [0, t + 0.02, 0], s: [0.22, 0.14, 0.22] },
        { g: 'cyl', c: 'hat', p: [0, t - 0.02, 0], s: [0.225, 0.04, 0.225] }
      ];
    case 'flowerCrown': {
      const parts: Part[] = [{ g: 'torus', c: 'leaf', p: [0, t - 0.06, 0], s: [0.25, 0.25, 0.18], r: [P / 2, 0, 0] }];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * P * 2;
        parts.push({ g: 'sphere', c: i % 2 === 0 ? 'hat' : 'pink', p: [Math.sin(a) * 0.25, t - 0.04, Math.cos(a) * 0.25], s: [0.045, 0.045, 0.045] });
      }
      return parts;
    }
    case 'beret':
      return [
        { g: 'sphere', c: 'hat', p: [0.04, t - 0.02, -0.01], s: [0.3, 0.08, 0.29], r: [0, 0, -0.2] },
        { g: 'cyl', c: 'hat', p: [0.05, t + 0.07, 0], s: [0.015, 0.05, 0.015] }
      ];
    case 'bucketHat':
      return [
        { g: 'frustum', c: 'hat', p: [0, t + 0.0, 0], s: [0.24, 0.16, 0.24] },
        { g: 'frustum', c: 'hat', p: [0, t - 0.09, 0], s: [0.36, 0.03, 0.36] }
      ];
    case 'wizard':
      return [
        { g: 'cyl', c: 'hat', p: [0, t - 0.06, 0], s: [0.4, 0.02, 0.4] },
        { g: 'cone', c: 'hat', p: [0, t + 0.2, -0.02], s: [0.24, 0.52, 0.24], r: [-0.18, 0, 0.1] },
        { g: 'sphere', c: 'gold', p: [0.06, t + 0.08, 0.2], s: [0.035, 0.035, 0.02] }
      ];
    case 'crown': {
      const parts: Part[] = [{ g: 'cyl', c: 'gold', p: [0, t + 0.0, 0], s: [0.17, 0.08, 0.17] }];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * P * 2;
        parts.push({ g: 'cone', c: 'gold', p: [Math.sin(a) * 0.15, t + 0.08, Math.cos(a) * 0.15], s: [0.035, 0.08, 0.035] });
      }
      parts.push({ g: 'sphere', c: 'hat', p: [0, t + 0.01, 0.17], s: [0.03, 0.03, 0.02] });
      return parts;
    }
    case 'bow':
      return [
        { g: 'cone', c: 'hat', p: [0.07, t - 0.01, 0.06], s: [0.07, 0.11, 0.05], r: [0, 0, P / 2] },
        { g: 'cone', c: 'hat', p: [0.23, t - 0.01, 0.06], s: [0.07, 0.11, 0.05], r: [0, 0, -P / 2] },
        { g: 'sphere', c: 'hat', p: [0.15, t - 0.01, 0.07], s: [0.035, 0.035, 0.035] }
      ];
    case 'headband':
      return [{ g: 'arc', c: 'hat', p: [0, 0, 0.02], s: [0.315, t + 0.025, 0.12], r: [-0.25, 0, 0] }];
    case 'bunnyEars':
      return [
        { g: 'sphere', c: 'hat', p: [-0.09, t + 0.13, -0.02], s: [0.05, 0.17, 0.04], r: [0, 0, 0.15] },
        { g: 'sphere', c: 'hat', p: [0.09, t + 0.13, -0.02], s: [0.05, 0.17, 0.04], r: [0, 0, -0.15] },
        { g: 'arc', c: 'hat', p: [0, 0, 0.02], s: [0.315, t + 0.025, 0.12], r: [-0.25, 0, 0] }
      ];
    case 'catEars':
      return [
        { g: 'cone', c: 'hat', p: [-0.14, t + 0.02, 0], s: [0.08, 0.13, 0.05], r: [0, 0, 0.35] },
        { g: 'cone', c: 'hat', p: [0.14, t + 0.02, 0], s: [0.08, 0.13, 0.05], r: [0, 0, -0.35] },
        { g: 'arc', c: 'hat', p: [0, 0, 0.02], s: [0.315, t + 0.025, 0.12], r: [-0.25, 0, 0] }
      ];
    case 'chefHat':
      return [
        { g: 'cyl', c: 'white', p: [0, t - 0.02, 0], s: [0.22, 0.12, 0.22] },
        { g: 'sphere', c: 'white', p: [0, t + 0.1, 0], s: [0.27, 0.15, 0.27] }
      ];
    case 'topHat':
      return [
        { g: 'cyl', c: 'hat', p: [0, t - 0.06, 0], s: [0.33, 0.02, 0.33] },
        { g: 'cyl', c: 'hat', p: [0, t + 0.1, 0], s: [0.2, 0.3, 0.2] },
        { g: 'cyl', c: 'pink', p: [0, t - 0.01, 0], s: [0.205, 0.05, 0.205] }
      ];
    case 'hood':
      return [{ g: 'hemi', c: 'hat', p: [0, 0.01, 0.0], s: [0.34, 0.33, 0.36], r: [-P / 2, 0, 0], double: true }];
    case 'none':
    case null:
    default:
      return [];
  }
}

/** Fixed palette entries. */
export const FIXED_COLORS: Record<Exclude<ColorSlot, 'body' | 'accent' | 'eyes' | 'top' | 'hat'>, string> = {
  dark: '#4a3a33',
  white: '#fffaf2',
  pink: '#f6a7b8',
  beak: '#f4a640',
  antler: '#b58958',
  gold: '#f5c542',
  straw: '#f1d58c',
  leaf: '#7cbf72'
};
