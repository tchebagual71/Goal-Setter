/** Goal landmarks: permanent monuments built when a big goal is finished. OWNER: content agent. */
import type { LandmarkDef, Primitive } from '../core/types';
import { bx, cn, cp, cy, dd, ic, model, rb, sp, tr } from './models';

const PI = Math.PI;

/** n primitives evenly spaced on a circle. */
function ring(n: number, radius: number, make: (x: number, z: number, angle: number) => Primitive): Primitive[] {
  const out: Primitive[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2;
    out.push(make(Math.cos(a) * radius, Math.sin(a) * radius, a));
  }
  return out;
}

/** One storey of the pagoda: red walls with pale panels, a wide square eave with upturned gold corners, a low roof. */
function pagodaTier(y: number, w: number, h: number): Primitive[] {
  const e = w / 2 + 0.42;
  return [
    rb(w, h, w, [0, y + h / 2, 0], '#d65f5f'),
    rb(w * 0.62, h * 0.5, w + 0.03, [0, y + h * 0.55, 0], '#f6e3c8'),
    rb(w + 0.03, h * 0.5, w * 0.62, [0, y + h * 0.55, 0], '#f6e3c8'),
    rb(w + 0.1, 0.09, w + 0.1, [0, y + h - 0.03, 0], '#8a4a3f'),
    rb(e * 2, 0.1, e * 2, [0, y + h + 0.07, 0], '#3f6f8f'),
    cy(w * 0.34, e * 1.25, 0.36, [0, y + h + 0.3, 0], '#4f86a8', { rot: [0, PI / 4, 0] }),
    cy(w * 0.2, w * 0.36, 0.12, [0, y + h + 0.54, 0], '#3f6f8f'),
    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]) => cn(0.09, 0.34, [sx * (e + 0.02), y + h + 0.2, sz * (e + 0.02)], '#e8b54a', { rot: [sz * 0.55, 0, -sx * 0.55] }))
  ];
}

export const LANDMARKS: LandmarkDef[] = [
  {
    id: 'lm_lighthouse', name: 'Tidekeeper Lighthouse', unlockStars: 0,
    description: 'A candy-striped lighthouse whose beam says "you made it" to every boat that passes.',
    model: model([
      cy(1.3, 1.45, 0.4, [0, 0.2, 0], '#b9b2a6'),
      dd(0.35, [1.2, 0.2, 0.6], '#a9a39b'),
      dd(0.28, [-1.1, 0.15, 0.8], '#b9b2a6'),
      cy(0.85, 1.05, 1.2, [0, 1.0, 0], '#fdfbf5'),
      cy(0.72, 0.85, 1.1, [0, 2.15, 0], '#e76f6f'),
      cy(0.6, 0.72, 1.0, [0, 3.2, 0], '#fdfbf5'),
      cy(0.85, 0.85, 0.12, [0, 3.76, 0], '#4f6d8f'),
      tr(0.8, 0.03, [0, 4.0, 0], '#4f6d8f', { rot: [PI / 2, 0, 0] }),
      cy(0.5, 0.5, 0.6, [0, 4.12, 0], '#fff6d8', { opacity: 0.7 }),
      sp(0.32, [0, 4.12, 0], '#fff1b8', { emissive: '#ffe08a' }),
      cn(0.65, 0.6, [0, 4.72, 0], '#e76f6f'),
      sp(0.1, [0, 5.07, 0], '#ffd166'),
      rb(0.45, 0.7, 0.1, [0, 0.95, 0.98], '#8a6247'),
      cy(0.12, 0.12, 0.05, [0, 2.2, 0.8], '#6cc3d5', { rot: [PI / 2, 0, 0] }),
      cy(0.1, 0.1, 0.05, [0, 3.2, 0.66], '#6cc3d5', { rot: [PI / 2, 0, 0] }),
      bx(1.0, 0.06, 0.04, [0.5, 1.2, 1.05], '#8a6247', { rot: [0, 0, 0.15] })
    ], [3, 3])
  },
  {
    id: 'lm_windmill', name: 'Sunny Petal Windmill', unlockStars: 0,
    description: 'A plump windmill whose sails spin a little faster on productive days.',
    model: model([
      cy(1.2, 1.3, 0.3, [0, 0.15, 0], '#d9d2c5'),
      cy(0.8, 1.1, 2.6, [0, 1.6, 0], '#fbefc9'),
      cn(1.05, 1.2, [0, 3.5, 0], '#e07a7a'),
      cy(0.12, 0.12, 0.5, [0, 3.0, 0.9], '#8a6247', { rot: [PI / 2, 0, 0] }),
      sp(0.18, [0, 3.0, 1.15], '#ffd166'),
      rb(0.55, 0.9, 0.1, [0, 0.75, 1.02], '#8a6247'),
      cy(0.18, 0.18, 0.05, [0, 1.9, 0.92], '#8fc9e8', { rot: [PI / 2 - 0.15, 0, 0] }),
      sp(0.25, [0.9, 0.35, 0.9], '#6fbf73'),
      sp(0.22, [-1.0, 0.3, 0.7], '#8fd17e'),
      sp(0.08, [0.95, 0.55, 1.05], '#f7a8c4'),
      sp(0.08, [-0.95, 0.5, 0.88], '#ffd166')
    ], [3, 3])
  },
  {
    id: 'lm_clock_tower', name: 'Kindly Clock Tower', unlockStars: 20,
    description: 'A tall clock that only ever chimes to celebrate. It has never once said "late".',
    model: model([
      rb(2.0, 0.4, 2.0, [0, 0.2, 0], '#c4b8ae'),
      rb(1.5, 2.4, 1.5, [0, 1.6, 0], '#f2e3cf'),
      rb(1.6, 0.18, 1.6, [0, 2.85, 0], '#b98b5e'),
      rb(1.3, 1.2, 1.3, [0, 3.5, 0], '#f2e3cf'),
      cy(0.5, 0.5, 0.08, [0, 3.5, 0.66], '#fdfbf5', { rot: [PI / 2, 0, 0] }),
      tr(0.5, 0.05, [0, 3.5, 0.68], '#4f6d8f'),
      bx(0.26, 0.05, 0.03, [0.1, 3.5, 0.72], '#3d474d'),
      cy(0.5, 0.5, 0.08, [0, 3.5, -0.66], '#fdfbf5', { rot: [PI / 2, 0, 0] }),
      cn(1.1, 1.3, [0, 4.75, 0], '#6cc3d5', { rot: [0, PI / 4, 0] }),
      cy(0.03, 0.03, 0.5, [0, 5.6, 0], '#e8b54a'),
      ic(0.14, [0, 5.9, 0], '#ffd166', { emissive: '#ffcf3f' }),
      rb(0.6, 1.0, 0.1, [0, 0.9, 0.76], '#8a6247'),
      cy(0.3, 0.3, 0.1, [0, 1.45, 0.76], '#8a6247', { rot: [PI / 2, 0, 0] }),
      cy(0.16, 0.16, 0.05, [0.45, 2.1, 0.76], '#8fc9e8', { rot: [PI / 2, 0, 0] }),
      cy(0.16, 0.16, 0.05, [-0.45, 2.1, 0.76], '#8fc9e8', { rot: [PI / 2, 0, 0] }),
      sp(0.22, [1.1, 0.5, 1.1], '#6fbf73'),
      sp(0.22, [-1.1, 0.5, 1.1], '#6fbf73')
    ], [3, 3])
  },
  {
    id: 'lm_bandstand', name: 'Gazebo Bandstand', unlockStars: 30,
    description: 'An open gazebo where the villagers play little concerts in your honor.',
    model: model([
      cy(1.7, 1.8, 0.3, [0, 0.15, 0], '#f2e3cf'),
      tr(1.7, 0.06, [0, 0.32, 0], '#e8b54a', { rot: [PI / 2, 0, 0] }),
      ...ring(6, 1.45, (x, z) => cy(0.08, 0.08, 2.2, [x, 1.4, z], '#fdfbf5')),
      cn(2.0, 1.1, [0, 3.05, 0], '#f28bb0'),
      cy(2.0, 2.0, 0.12, [0, 2.5, 0], '#fdfbf5'),
      cy(0.05, 0.05, 0.5, [0, 3.8, 0], '#e8b54a'),
      sp(0.14, [0, 4.1, 0], '#ffd166'),
      ...ring(6, 1.9, (x, z) => sp(0.1, [x, 2.42, z], '#ffe08a', { emissive: '#ffcf70' })),
      cy(0.3, 0.3, 0.5, [0.5, 0.55, 0], '#e07a7a'),
      cy(0.035, 0.035, 0.7, [-0.4, 0.65, 0.2], '#3d474d')
    ], [4, 4])
  },
  {
    id: 'lm_treehouse', name: 'Mossy Treehouse', unlockStars: 40,
    description: 'A snug house in a great old tree, with a rope ladder and a reading nook.',
    model: model([
      cy(0.55, 0.85, 3.0, [0, 1.5, 0], '#8a6247'),
      cy(0.22, 0.3, 1.2, [0.7, 0.4, 0.2], '#8a6247', { rot: [0, 0, -1.1] }),
      cy(0.2, 0.28, 1.1, [-0.6, 0.35, -0.4], '#8a6247', { rot: [0.5, 0, 1.0] }),
      rb(2.2, 0.15, 2.2, [0, 2.4, 0], '#b98b5e'),
      rb(1.5, 1.1, 1.3, [0, 3.05, 0], '#d9b38c'),
      cn(1.25, 0.9, [0, 4.05, 0], '#d65f5f', { rot: [0, PI / 4, 0] }),
      rb(0.4, 0.6, 0.06, [0, 2.85, 0.66], '#6f4b3a'),
      rb(0.22, 0.6, 0.22, [-0.45, 4.05, -0.2], '#b9b2a6'),
      rb(0.28, 0.08, 0.28, [-0.45, 4.36, -0.2], '#8f887c'),
      cy(0.18, 0.18, 0.05, [0.5, 3.2, 0.66], '#ffe9a8', { rot: [PI / 2, 0, 0], emissive: '#ffd66b' }),
      ...ring(8, 1.05, (x, z) => cy(0.04, 0.04, 0.4, [x, 2.65, z], '#b98b5e')),
      sp(1.1, [0.9, 4.6, -0.6], '#4f9e5a'),
      sp(0.9, [-1.0, 4.3, -0.3], '#6cb563'),
      sp(0.8, [0.2, 5.1, -0.9], '#3f8a4e'),
      cy(0.015, 0.015, 2.3, [0.85, 1.25, 0.9], '#e8d3a8'),
      cy(0.015, 0.015, 2.3, [1.15, 1.25, 0.9], '#e8d3a8'),
      bx(0.34, 0.04, 0.06, [1.0, 0.7, 0.9], '#b98b5e'),
      bx(0.34, 0.04, 0.06, [1.0, 1.2, 0.9], '#b98b5e'),
      bx(0.34, 0.04, 0.06, [1.0, 1.7, 0.9], '#b98b5e'),
      sp(0.18, [-0.8, 0.2, 1.0], '#e76f6f', { scale: [1, 0.5, 1] }),
      cy(0.06, 0.08, 0.2, [-0.8, 0.1, 1.0], '#f7ecd8')
    ], [3, 3])
  },
  {
    id: 'lm_fountain_plaza', name: 'Wishbloom Fountain Plaza', unlockStars: 60,
    description: 'A grand three-tier fountain ringed with flower beds and benches for resting.',
    model: model([
      cy(2.0, 2.0, 0.08, [0, 0.04, 0], '#e8dccb'),
      cy(1.4, 1.5, 0.5, [0, 0.3, 0], '#d9d2c5'),
      cy(1.28, 1.28, 0.05, [0, 0.54, 0], '#7cc6dc', { opacity: 0.85 }),
      cy(0.25, 0.3, 1.2, [0, 1.1, 0], '#d9d2c5'),
      cy(0.9, 0.4, 0.25, [0, 1.75, 0], '#d9d2c5'),
      cy(0.82, 0.82, 0.04, [0, 1.86, 0], '#7cc6dc', { opacity: 0.85 }),
      cy(0.12, 0.16, 0.6, [0, 2.2, 0], '#d9d2c5'),
      cy(0.5, 0.25, 0.18, [0, 2.55, 0], '#d9d2c5'),
      cy(0.44, 0.44, 0.03, [0, 2.63, 0], '#7cc6dc', { opacity: 0.85 }),
      sp(0.22, [0, 2.95, 0], '#bfeaf5', { opacity: 0.75 }),
      ic(0.12, [0, 3.3, 0], '#ffd166', { emissive: '#ffcf3f' }),
      tr(1.45, 0.08, [0, 0.55, 0], '#c9c0b0', { rot: [PI / 2, 0, 0] }),
      ...ring(4, 1.75, (x, z, a) => rb(0.7, 0.2, 0.3, [x, 0.22, z], '#6fbf73', { rot: [0, -a + PI / 2, 0] })),
      ...ring(8, 1.75, (x, z) => sp(0.09, [x, 0.38, z], '#f7a8c4')),
      ...ring(2, 1.95, (x, z, a) => rb(0.9, 0.12, 0.3, [x * 0.9, 0.45, z * 0.9], '#b98b5e', { rot: [0, -a + PI / 2, 0] }))
    ], [4, 4])
  },
  {
    id: 'lm_observatory', name: 'Dreamdome Observatory', unlockStars: 90,
    description: 'A domed observatory with a brass telescope peeking out at the stars you have earned.',
    model: model([
      cy(1.6, 1.7, 0.4, [0, 0.2, 0], '#c4b8ae'),
      cy(1.3, 1.35, 1.8, [0, 1.3, 0], '#f4efe4'),
      tr(1.32, 0.06, [0, 2.2, 0], '#e8b54a', { rot: [PI / 2, 0, 0] }),
      sp(1.3, [0, 2.2, 0], '#7a8fe0', { scale: [1, 0.85, 1] }),
      bx(0.5, 1.2, 1.4, [0, 2.9, 0], '#3b3a7a'),
      cy(0.22, 0.28, 2.0, [0, 3.4, 0.6], '#e8b54a', { rot: [0.8, 0, 0] }),
      cy(0.3, 0.3, 0.12, [0, 4.1, 1.25], '#4f6d8f', { rot: [0.8, 0, 0] }),
      sp(0.18, [0, 4.15, 1.3], '#bfeaf5', { emissive: '#8fd0ff' }),
      rb(0.6, 1.0, 0.1, [0, 0.9, 1.32], '#5a4fb0'),
      cy(0.3, 0.3, 0.1, [0, 1.45, 1.32], '#5a4fb0', { rot: [PI / 2, 0, 0] }),
      ...ring(5, 1.34, (x, z, a) => cy(0.14, 0.14, 0.05, [x, 1.6, z], '#ffe9a8', { rot: [PI / 2, 0, PI / 2 - a], emissive: '#ffd66b' })),
      cy(0.04, 0.04, 0.9, [1.4, 0.85, 0.9], '#3d474d'),
      sp(0.12, [1.4, 1.35, 0.9], '#fff1b8', { emissive: '#ffe08a' })
    ], [3, 3])
  },
  {
    id: 'lm_great_arch', name: 'Archway of Small Steps', unlockStars: 120,
    description: 'A great stone arch built from many small stones, just like big goals are.',
    model: model([
      rb(0.9, 0.3, 0.9, [1.4, 0.15, 0], '#c97b5a'),
      rb(0.9, 0.3, 0.9, [-1.4, 0.15, 0], '#c97b5a'),
      ...[0.55, 1.05, 1.55, 2.05, 2.55].flatMap((y, i) => [
        rb(0.7, 0.48, 0.7, [1.4, y, 0], i % 2 ? '#e3b97c' : '#d8a868'),
        rb(0.7, 0.48, 0.7, [-1.4, y, 0], i % 2 ? '#d8a868' : '#e3b97c')
      ]),
      tr(1.4, 0.36, [0, 2.75, 0], '#e3b97c', { scale: [1, 0.9, 1.8] }),
      rb(1.0, 0.5, 0.75, [0, 4.0, 0], '#f3d3a1'),
      rb(3.6, 0.3, 0.9, [0, 4.4, 0], '#c97b5a'),
      ic(0.28, [0, 4.95, 0], '#ffcf3f', { emissive: '#ffb43b' }),
      cn(0.2, 0.4, [1.6, 4.75, 0], '#f28b6b'),
      cn(0.2, 0.4, [-1.6, 4.75, 0], '#f28b6b'),
      cp(0.15, 0.5, [1.95, 0.55, 0.6], '#7fae6a'),
      cp(0.12, 0.35, [-1.95, 0.45, 0.6], '#a6c46b'),
      sp(0.06, [1.95, 0.95, 0.6], '#f7a8c4')
    ], [4, 4])
  },
  {
    id: 'lm_harbor_pagoda', name: 'Lantern Pagoda', unlockStars: 105,
    description: 'Three tiers of curved roofs, each hung with a lantern for a finished milestone.',
    model: model([
      rb(2.6, 0.3, 2.6, [0, 0.15, 0], '#b0a79c'),
      rb(2.2, 0.14, 2.2, [0, 0.36, 0], '#c9c0b3'),
      ...pagodaTier(0.42, 1.7, 1.0),
      ...pagodaTier(2.02, 1.3, 0.85),
      ...pagodaTier(3.42, 0.95, 0.7),
      cy(0.04, 0.04, 0.8, [0, 5.25, 0], '#e8b54a'),
      ...[0.3, 0.5, 0.7].map((r, i) => tr(0.07 + r * 0.05, 0.02, [0, 5.05 + i * 0.15, 0], '#e8b54a', { rot: [PI / 2, 0, 0] })),
      sp(0.07, [0, 5.68, 0], '#ffd166'),
      sp(0.2, [1.22, 1.3, 1.22], '#ffb43b', { emissive: '#ffcf70', scale: [1, 1.2, 1] }),
      sp(0.2, [-1.22, 1.3, 1.22], '#ffb43b', { emissive: '#ffcf70', scale: [1, 1.2, 1] }),
      sp(0.17, [0.98, 2.8, 0.98], '#f7a8c4', { emissive: '#ffc2dc', scale: [1, 1.2, 1] }),
      sp(0.17, [-0.98, 2.8, 0.98], '#f7a8c4', { emissive: '#ffc2dc', scale: [1, 1.2, 1] }),
      sp(0.14, [0.76, 4.1, 0.76], '#ffe08a', { emissive: '#ffe08a', scale: [1, 1.2, 1] }),
      sp(0.14, [-0.76, 4.1, 0.76], '#ffe08a', { emissive: '#ffe08a', scale: [1, 1.2, 1] }),
      rb(0.6, 0.8, 0.08, [0, 0.83, 0.87], '#5a3b2e'),
      rb(0.7, 0.08, 0.1, [0, 1.27, 0.87], '#e8b54a'),
      cy(0.1, 0.1, 0.3, [0.6, 0.45, 1.3], '#e8b54a'),
      cy(0.1, 0.1, 0.3, [-0.6, 0.45, 1.3], '#e8b54a')
    ], [3, 3])
  },
  {
    id: 'lm_star_monument', name: 'Starfall Monument', unlockStars: 150,
    description: 'A crystal spire crowned with a star. It glows brighter with every goal you finish.',
    model: model([
      cy(1.8, 1.9, 0.3, [0, 0.15, 0], '#9a8fd0'),
      cy(1.4, 1.5, 0.3, [0, 0.45, 0], '#b9b4e8'),
      ...ring(6, 1.6, (x, z) => ic(0.16, [x, 0.4, z], '#f7c6e8', { emissive: '#f7a8e0' })),
      cn(0.6, 3.6, [0, 2.4, 0], '#c3b1e1', { emissive: '#7a6ad0', opacity: 0.9 }),
      cn(0.35, 2.0, [0.6, 1.6, 0.2], '#a7d8f0', { rot: [0, 0, -0.3], emissive: '#7fc8ff', opacity: 0.9 }),
      cn(0.32, 1.8, [-0.55, 1.5, -0.2], '#f7c6e8', { rot: [0, 0, 0.3], emissive: '#f7a8e0', opacity: 0.9 }),
      cn(0.28, 1.5, [0.1, 1.35, -0.6], '#a7d8f0', { rot: [-0.3, 0, 0], emissive: '#7fc8ff', opacity: 0.9 }),
      ic(0.45, [0, 4.6, 0], '#ffcf3f', { emissive: '#ffcf3f' }),
      cn(0.18, 0.55, [0.55, 4.6, 0], '#ffe066', { rot: [0, 0, -PI / 2], emissive: '#ffcf3f' }),
      cn(0.18, 0.55, [-0.55, 4.6, 0], '#ffe066', { rot: [0, 0, PI / 2], emissive: '#ffcf3f' }),
      cn(0.18, 0.55, [0, 5.15, 0], '#ffe066', { emissive: '#ffcf3f' }),
      cn(0.18, 0.55, [0, 4.05, 0], '#ffe066', { rot: [PI, 0, 0], emissive: '#ffcf3f' })
    ], [4, 4])
  }
];

/**
 * What makes a finished landmark feel lived in. All positions are in the model's own units (before it is scaled
 * up on the island). Everything here is drawn in a handful of extra draw calls per landmark: one for the turning
 * part, one for all smoke or spray, one for all flags, one for all night lights, one for a beam.
 */
export interface LandmarkLife {
  /** Parts that turn about an axis through `pivot` (their positions are relative to it). `speed` in radians/second. */
  spin?: { parts: Primitive[]; pivot: [number, number, number]; axis: 'x' | 'y' | 'z'; speed: number };
  /** Chimney tops: soft puffs rise from each. */
  smoke?: [number, number, number][];
  /** A fountain jet: droplets arc up and out. */
  spray?: { at: [number, number, number]; height: number; spread: number };
  /** Pennants on a short pole, waving. */
  flags?: { at: [number, number, number]; color: string; size?: number }[];
  /** Soft halos that come on at night. */
  lights?: { at: [number, number, number]; color: string; radius: number }[];
  /** A sweeping light beam at night. */
  beam?: { at: [number, number, number]; length: number; color: string };
}

const sail = (a: number): Primitive[] => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [
    bx(0.36, 1.5, 0.05, [-s * 0.95, c * 0.95, 0], '#fdfbf5', { rot: [0, 0, a] }),
    bx(0.07, 1.75, 0.07, [-s * 0.85, c * 0.85, -0.03], '#8a6247', { rot: [0, 0, a] }),
    bx(0.36, 0.05, 0.07, [-s * 0.5, c * 0.5, 0.01], '#e07a7a', { rot: [0, 0, a] }),
    bx(0.36, 0.05, 0.07, [-s * 1.4, c * 1.4, 0.01], '#e07a7a', { rot: [0, 0, a] })
  ];
};

export const LANDMARK_LIFE: Record<string, LandmarkLife> = {
  lm_lighthouse: {
    beam: { at: [0, 4.12, 0], length: 7, color: '#fff1b8' },
    lights: [{ at: [0, 4.12, 0], color: '#ffe08a', radius: 0.75 }, { at: [0, 2.2, 0.85], color: '#8fd8ea', radius: 0.22 }],
    flags: [{ at: [0, 5.12, 0], color: '#e76f6f', size: 0.5 }]
  },
  lm_windmill: {
    spin: { parts: [...[0, 1, 2, 3].flatMap((i) => sail((i * PI) / 2)), sp(0.2, [0, 0, 0.04], '#ffd166')], pivot: [0, 3.0, 1.15], axis: 'z', speed: 0.9 },
    lights: [{ at: [0, 1.9, 0.98], color: '#ffe9a8', radius: 0.3 }],
    flags: [{ at: [0, 4.1, 0], color: '#ffd166', size: 0.45 }]
  },
  lm_clock_tower: {
    spin: { parts: [bx(0.05, 0.4, 0.03, [0, 0.16, 0], '#3d474d'), sp(0.045, [0, 0, 0.005], '#e8b54a')], pivot: [0, 3.5, 0.725], axis: 'z', speed: -0.35 },
    lights: [{ at: [0, 3.5, 0.75], color: '#fff6d8', radius: 0.62 }, { at: [0.45, 2.1, 0.8], color: '#ffe9a8', radius: 0.26 }, { at: [-0.45, 2.1, 0.8], color: '#ffe9a8', radius: 0.26 }],
    flags: [{ at: [0, 6.0, 0], color: '#6cc3d5', size: 0.5 }]
  },
  lm_bandstand: {
    flags: [0, 1, 2, 3, 4, 5].map((i) => ({ at: [Math.cos((i / 6) * PI * 2 + PI / 6) * 1.95, 2.42, Math.sin((i / 6) * PI * 2 + PI / 6) * 1.95] as [number, number, number], color: ['#f28bb0', '#ffd166', '#8fd3c7'][i % 3], size: 0.34 })),
    lights: [0, 1, 2, 3, 4, 5].map((i) => ({ at: [Math.cos((i / 6) * PI * 2) * 1.9, 2.42, Math.sin((i / 6) * PI * 2) * 1.9] as [number, number, number], color: '#ffcf70', radius: 0.3 }))
  },
  lm_treehouse: {
    smoke: [[-0.45, 4.45, -0.2]],
    lights: [{ at: [0.5, 3.2, 0.7], color: '#ffd66b', radius: 0.42 }],
    flags: [{ at: [0.55, 4.5, 0.2], color: '#ffd166', size: 0.4 }]
  },
  lm_fountain_plaza: {
    spray: { at: [0, 3.0, 0], height: 0.9, spread: 0.75 },
    lights: [{ at: [0, 3.3, 0], color: '#ffcf3f', radius: 0.4 }, { at: [0, 0.7, 0], color: '#9fe3f5', radius: 1.5 }]
  },
  lm_observatory: {
    spin: {
      parts: [ic(0.13, [1.75, 0, 0], '#fff4b8', { emissive: '#ffe066' }), ic(0.1, [-1.2, 0.45, 1.3], '#fff4b8', { emissive: '#ffe066' }), ic(0.09, [-0.7, 0.85, -1.5], '#f7c6e8', { emissive: '#f7a8e0' }), sp(0.05, [1.1, 0.6, -1.4], '#bfeaf5', { emissive: '#8fd0ff' })],
      pivot: [0, 3.45, 0],
      axis: 'y',
      speed: 0.3
    },
    lights: [{ at: [0, 4.15, 1.3], color: '#8fd0ff', radius: 0.42 }, { at: [1.4, 1.35, 0.9], color: '#ffe08a', radius: 0.34 }, { at: [0, 1.6, 1.38], color: '#ffd66b', radius: 0.3 }]
  },
  lm_great_arch: {
    flags: [{ at: [1.6, 4.95, 0], color: '#f28b6b', size: 0.55 }, { at: [-1.6, 4.95, 0], color: '#ffd166', size: 0.55 }],
    lights: [{ at: [0, 4.95, 0], color: '#ffb43b', radius: 0.7 }]
  },
  lm_harbor_pagoda: {
    smoke: [[0.6, 0.62, 1.3], [-0.6, 0.62, 1.3]],
    lights: [
      { at: [1.22, 1.3, 1.22], color: '#ffcf70', radius: 0.5 },
      { at: [-1.22, 1.3, 1.22], color: '#ffcf70', radius: 0.5 },
      { at: [0.98, 2.8, 0.98], color: '#ffc2dc', radius: 0.44 },
      { at: [-0.98, 2.8, 0.98], color: '#ffc2dc', radius: 0.44 },
      { at: [0.76, 4.1, 0.76], color: '#ffe08a', radius: 0.38 },
      { at: [-0.76, 4.1, 0.76], color: '#ffe08a', radius: 0.38 }
    ]
  },
  lm_star_monument: {
    spin: {
      parts: [
        tr(0.7, 0.05, [0, 0.5, 0], '#ffcf3f', { rot: [PI / 2, 0, 0.2] }),
        tr(0.9, 0.04, [0, -0.5, 0], '#ffcf3f', { rot: [PI / 2, 0.15, 0] }),
        ...ring(3, 1.2, (x, z) => sp(0.08, [x, 1.1, z], '#fff4b8', { emissive: '#ffe066' })),
        ...ring(4, 1.5, (x, z) => ic(0.06, [x, -0.2, z], '#f7c6e8', { emissive: '#f7a8e0' }))
      ],
      pivot: [0, 2.5, 0],
      axis: 'y',
      speed: 0.5
    },
    lights: [{ at: [0, 4.6, 0], color: '#ffcf3f', radius: 1.0 }, { at: [0, 2.2, 0], color: '#b9a7ff', radius: 1.1 }]
  }
};

export function landmarkLife(id: string): LandmarkLife | undefined {
  return LANDMARK_LIFE[id];
}
