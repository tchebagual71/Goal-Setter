/** Goal landmarks: permanent monuments built when a big goal is finished. OWNER: content agent. */
import type { LandmarkDef, Primitive } from '../core/types';
import { GLOW } from './craft';
import { LANDMARK_MODELS } from './landmarkModels';
import { bx, cy, ic, sp, tr } from './models';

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

export const LANDMARKS: LandmarkDef[] = [
  {
    id: 'lm_lighthouse', name: 'Tidekeeper Lighthouse', unlockStars: 0,
    description: 'A candy-striped lighthouse whose beam says "you made it" to every boat that passes.',
    model: LANDMARK_MODELS.lm_lighthouse
  },
  {
    id: 'lm_windmill', name: 'Sunny Petal Windmill', unlockStars: 0,
    description: 'A plump windmill whose sails spin a little faster on productive days.',
    model: LANDMARK_MODELS.lm_windmill
  },
  {
    id: 'lm_clock_tower', name: 'Kindly Clock Tower', unlockStars: 20,
    description: 'A tall clock that only ever chimes to celebrate. It has never once said "late".',
    model: LANDMARK_MODELS.lm_clock_tower
  },
  {
    id: 'lm_bandstand', name: 'Gazebo Bandstand', unlockStars: 30,
    description: 'An open gazebo where the villagers play little concerts in your honor.',
    model: LANDMARK_MODELS.lm_bandstand
  },
  {
    id: 'lm_treehouse', name: 'Mossy Treehouse', unlockStars: 40,
    description: 'A snug house in a great old tree, with a rope ladder and a reading nook.',
    model: LANDMARK_MODELS.lm_treehouse
  },
  {
    id: 'lm_fountain_plaza', name: 'Wishbloom Fountain Plaza', unlockStars: 60,
    description: 'A grand three-tier fountain ringed with flower beds and benches for resting.',
    model: LANDMARK_MODELS.lm_fountain_plaza
  },
  {
    id: 'lm_observatory', name: 'Dreamdome Observatory', unlockStars: 90,
    description: 'A domed observatory with a brass telescope peeking out at the stars you have earned.',
    model: LANDMARK_MODELS.lm_observatory
  },
  {
    id: 'lm_great_arch', name: 'Archway of Small Steps', unlockStars: 120,
    description: 'A great stone arch built from many small stones, just like big goals are.',
    model: LANDMARK_MODELS.lm_great_arch
  },
  {
    id: 'lm_harbor_pagoda', name: 'Lantern Pagoda', unlockStars: 105,
    description: 'Three tiers of curved roofs, each hung with a lantern for a finished milestone.',
    model: LANDMARK_MODELS.lm_harbor_pagoda
  },
  {
    id: 'lm_star_monument', name: 'Starfall Monument', unlockStars: 150,
    description: 'A crystal spire crowned with a star. It glows brighter with every goal you finish.',
    model: LANDMARK_MODELS.lm_star_monument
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

type At = [number, number, number];

/** One windmill sail: a spar, a lattice of slats and a canvas with rolled hems. */
const sail = (a: number): Primitive[] => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  // (along the spar, to its trailing side, forward)
  const at = (u: number, v: number, z: number): At => [-s * u + c * v, c * u + s * v, z];
  const rot: At = [0, 0, a];
  return [
    bx(0.08, 1.85, 0.08, at(0.92, 0, 0), '#8a6247', { rot }),
    bx(0.38, 1.32, 0.025, at(1.12, 0.22, 0.02), '#fffaf0', { rot }),
    bx(0.035, 1.36, 0.05, at(1.12, 0.41, 0.025), '#b98b5e', { rot }),
    ...[0.48, 0.8, 1.12, 1.44, 1.76].map((u, i) => bx(0.44, 0.045, 0.05, at(u, 0.21, 0.035), i % 4 === 0 ? '#e07a7a' : '#d9b892', { rot }))
  ];
};

const lit = (at: At, radius = 0.3, color = '#ffd98a') => ({ at, color, radius });
/** Where a window facing `a` on a round wall of radius `r` glows. */
const pane = (r: number, y: number, a: number, radius = 0.32) => lit([Math.sin(a) * (r + 0.04), y, Math.cos(a) * (r + 0.04)], radius);

export const LANDMARK_LIFE: Record<string, LandmarkLife> = {
  lm_lighthouse: {
    beam: { at: [0, 4.2, 0], length: 7, color: '#fff1b8' },
    smoke: [[1.28, 1.74, -0.34]],
    lights: [lit([0, 4.2, 0], 0.72, '#ffe08a'), pane(0.8, 2.05, 0.35), pane(0.65, 3.2, -0.35), lit([1.06, 0.68, 0.4], 0.36)],
    flags: [{ at: [0, 5.12, 0], color: '#5b7fa6', size: 0.5 }]
  },
  lm_windmill: {
    spin: { parts: [...[0, 1, 2, 3].flatMap((i) => sail((i * PI) / 2)), sp(0.17, [0, 0, 0.06], '#ffd166'), cy(0.2, 0.2, 0.12, [0, 0, 0], '#8a6247', { rot: [PI / 2, 0, 0] })], pivot: [0, 3.0, 1.42], axis: 'z', speed: 0.8 },
    lights: [pane(0.82, 2.12, 0), pane(0.82, 2.1, PI / 2), pane(0.82, 2.1, -PI / 2)],
    flags: [{ at: [0, 4.1, 0], color: '#6fa287', size: 0.45 }]
  },
  lm_clock_tower: {
    spin: { parts: [bx(0.035, 0.36, 0.025, [0, 0.15, 0], '#3d474d'), sp(0.045, [0, 0, 0.005], '#e8b54a')], pivot: [0, 3.42, 0.74], axis: 'z', speed: -0.35 },
    lights: [lit([0, 3.42, 0.76], 0.6, '#fff6d8'), lit([0.76, 3.42, 0], 0.6, '#fff6d8'), lit([0.42, 2.14, 0.78], 0.28), lit([-0.42, 2.14, 0.78], 0.28), lit([0.56, 1.12, 1.1], 0.3), lit([-0.56, 1.12, 1.1], 0.3)],
    flags: [{ at: [0, 6.3, 0], color: '#f28b6b', size: 0.5 }]
  },
  lm_bandstand: {
    flags: [{ at: [0, 4.38, 0], color: '#ffd166', size: 0.42 }],
    // A string of lights under the canopy, and a warm pool on the stage.
    lights: [lit([0, 1.5, 0], 1.25, '#ffcf8a'), ...Array.from({ length: 8 }, (_, i) => lit([Math.sin((i / 8) * PI * 2) * 2.0, 2.44, Math.cos((i / 8) * PI * 2) * 2.0], 0.3, i % 2 ? '#ffc2dc' : '#ffe08a'))]
  },
  lm_treehouse: {
    smoke: [[0.62, 4.58, -0.25]],
    lights: [lit([0.45, 3.04, 0.76], 0.4), lit([0.88, 3.02, 0.08], 0.36), lit([-0.5, 3.12, 0.82], 0.3)],
    flags: [{ at: [-1.06, 2.9, 1.12], color: '#ffd166', size: 0.36 }]
  },
  lm_fountain_plaza: {
    spray: { at: [0, 3.05, 0], height: 0.8, spread: 0.7 },
    lights: [lit([0, 3.1, 0], 0.45, '#ffc2dc'), lit([0, 0.7, 0], 1.5, '#8fdcf0'), lit([1.2, 1.31, -1.42], 0.34), lit([-1.2, 1.31, -1.42], 0.34)]
  },
  lm_observatory: {
    spin: {
      parts: [ic(0.11, [1.7, 0, 0], '#fff4b8', { emissive: GLOW }), ic(0.08, [-1.2, 0.45, 1.3], '#fff4b8', { emissive: GLOW }), ic(0.08, [-0.7, 0.85, -1.5], '#f7c6e8', { emissive: GLOW }), ic(0.05, [1.1, 0.6, -1.4], '#fff4b8', { emissive: GLOW })],
      pivot: [0, 3.35, 0],
      axis: 'y',
      speed: 0.3
    },
    lights: [lit([0, 3.82, 1.46], 0.42, '#8fd0ff'), ...[1, 2, 8, 9].map((i) => pane(1.24, 1.16, (i / 10) * PI * 2, 0.36)), lit([-1.12, 1.15, 1.1], 0.32)]
  },
  lm_great_arch: {
    flags: [{ at: [1.4, 2.84, -0.42], color: '#f28b6b', size: 0.6 }, { at: [-1.4, 2.84, -0.42], color: '#ffd166', size: 0.6 }],
    lights: [lit([0, 5.32, 0], 0.75, '#ffcf3f'), lit([0, 4.32, 0.56], 0.42, '#ffcf3f'), lit([1.0, 2.42, 0.56], 0.42), lit([-1.0, 2.42, 0.56], 0.42)]
  },
  lm_harbor_pagoda: {
    smoke: [[0.72, 0.8, 1.14], [-0.72, 0.8, 1.14]],
    lights: [
      ...[1, -1].flatMap((s) => [lit([s * 1.16, 1.2, 1.16], 0.46, '#ffcf70'), lit([s * 0.96, 2.66, 0.96], 0.4, '#ffc2dc'), lit([s * 0.79, 3.92, 0.79], 0.34, '#ffe08a')]),
      lit([0, 2.44, 0.7], 0.42),
      lit([0, 3.78, 0.52], 0.36)
    ]
  },
  lm_star_monument: {
    spin: {
      parts: [
        tr(0.86, 0.035, [0, 0.35, 0], '#ffcf3f', { rot: [PI / 2, 0.18, 0] }),
        tr(1.08, 0.03, [0, -0.35, 0], '#ffcf3f', { rot: [PI / 2, -0.14, 0] }),
        ...ring(3, 0.86, (x, z) => ic(0.085, [x, 0.35, z], '#fff4b8', { emissive: GLOW })),
        ...ring(5, 1.35, (x, z) => ic(0.055, [x, 0.1 + 0.4 * x, z], '#fff4b8', { emissive: GLOW }))
      ],
      pivot: [0, 2.7, 0],
      axis: 'y',
      speed: 0.45
    },
    lights: [lit([0, 4.66, 0], 0.95, '#ffcf3f'), lit([0, 2.3, 0], 1.1, '#b9a7ff'), lit([0, 0.9, 0], 1.5, '#e3a8e8')]
  }
};

export function landmarkLife(id: string): LandmarkLife | undefined {
  return LANDMARK_LIFE[id];
}
