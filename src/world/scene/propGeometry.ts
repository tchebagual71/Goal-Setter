/**
 * Procedural prop models, one geometry per part kind (cached per prop type):
 * - fixed: baked real colors (trunks, stems, fruit)
 * - tinted: white with soft vertical shading; the instance color sets its hue (foliage, rocks, petals)
 * - glow: emissive at night (lantern glass)
 * - cap: snow cap shown in winter
 */
import type * as THREE from 'three';
import type { PropType } from '../gen/biomes';
import { GeoBuilder, T } from './bake';

export interface PropParts {
  fixed: THREE.BufferGeometry | null;
  tinted: THREE.BufferGeometry | null;
  glow: THREE.BufferGeometry | null;
  cap: THREE.BufferGeometry | null;
  /** Tinted part uses the glowing crystal material. */
  crystal: boolean;
}

const W = '#ffffff';
const TRUNK = '#9b6b4a';
const SNOW = '#f7fbff';

function parts(build: (f: GeoBuilder, t: GeoBuilder, g: GeoBuilder, c: GeoBuilder) => void, crystal = false): PropParts {
  const f = new GeoBuilder();
  const t = new GeoBuilder();
  const g = new GeoBuilder();
  const c = new GeoBuilder();
  build(f, t, g, c);
  return { fixed: f.empty ? null : f.build(), tinted: t.empty ? null : t.build(), glow: g.empty ? null : g.build(), cap: c.empty ? null : c.build(), crystal };
}

function canopyBalls(t: GeoBuilder, c: GeoBuilder, y: number, k: number): void {
  t.add(T.ball(), W, [0, y, 0], [1.7 * k, 1.5 * k, 1.7 * k], { ao: 0.28 });
  t.add(T.ball(), W, [0.5 * k, y - 0.25 * k, 0.2 * k], [1.0 * k, 0.9 * k, 1.0 * k], { ao: 0.28 });
  t.add(T.ball(), W, [-0.4 * k, y - 0.2 * k, -0.3 * k], [1.1 * k, 1.0 * k, 1.1 * k], { ao: 0.28 });
  t.add(T.ball(), W, [0.05 * k, y - 0.3 * k, 0.5 * k], [0.9 * k, 0.8 * k, 0.9 * k], { ao: 0.28 });
  c.add(T.halfBall(), SNOW, [0, y + 0.42 * k, 0], [1.3 * k, 0.55 * k, 1.3 * k]);
}

const builders: Record<PropType, () => PropParts> = {
  puff: () =>
    parts((f, t, _g, c) => {
      f.add(T.taper(0.7), TRUNK, [0, 0.6, 0], [0.32, 1.2, 0.32]);
      canopyBalls(t, c, 1.75, 1);
    }),
  pine: () =>
    parts((f, t, _g, c) => {
      f.add(T.taper(0.7), '#8a5d40', [0, 0.35, 0], [0.28, 0.7, 0.28]);
      t.add(T.cone(7), W, [0, 1.15, 0], [1.7, 1.2, 1.7], { ao: 0.3 });
      t.add(T.cone(7), W, [0, 1.8, 0], [1.3, 1.0, 1.3], { ao: 0.25 });
      t.add(T.cone(7), W, [0, 2.4, 0], [0.9, 0.85, 0.9], { ao: 0.2 });
      c.add(T.cone(7), SNOW, [0, 2.6, 0], [0.62, 0.5, 0.62]);
      c.add(T.cone(7), SNOW, [0, 2.02, 0], [1.02, 0.5, 1.02]);
      c.add(T.cone(7), SNOW, [0, 1.4, 0], [1.38, 0.55, 1.38]);
    }),
  palm: () =>
    parts((f, t) => {
      for (let i = 0; i < 5; i++) {
        f.add(T.taper(0.85), i % 2 ? '#c49b6a' : '#b08a5e', [i * 0.09, 0.32 + i * 0.6, 0], [0.3 - i * 0.025, 0.64, 0.3 - i * 0.025], { rot: [0, 0, -0.1] });
      }
      for (const [x, z] of [[0.55, 0.12], [0.3, -0.12], [0.42, 0.2]]) f.add(T.ball(), '#7a5a3a', [x, 2.9, z], [0.2, 0.2, 0.2]);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        t.add(T.box(), W, [0.42 + Math.sin(a) * 0.7, 3.1, Math.cos(a) * 0.7], [0.38, 0.06, 1.5], { rot: [0.45, a, 0], order: 'YXZ', ao: 0.1 });
      }
    }),
  blossom: () =>
    parts((f, t, _g, c) => {
      f.add(T.taper(0.6), '#7d5440', [0, 0.65, 0], [0.34, 1.3, 0.34]);
      f.add(T.taper(0.5), '#7d5440', [0.3, 1.2, 0], [0.14, 0.7, 0.14], { rot: [0, 0, -0.7] });
      f.add(T.taper(0.5), '#7d5440', [-0.25, 1.25, 0.1], [0.12, 0.6, 0.12], { rot: [0.2, 0, 0.7] });
      t.add(T.ball(), W, [0, 1.95, 0], [1.6, 1.25, 1.6], { ao: 0.22 });
      t.add(T.ball(), W, [0.7, 1.7, 0.1], [1.0, 0.85, 1.0], { ao: 0.22 });
      t.add(T.ball(), W, [-0.6, 1.75, -0.2], [1.05, 0.9, 1.05], { ao: 0.22 });
      t.add(T.ball(), W, [0.1, 1.65, 0.65], [0.95, 0.8, 0.95], { ao: 0.22 });
      c.add(T.halfBall(), SNOW, [0, 2.4, 0], [1.25, 0.45, 1.25]);
    }),
  fruit: () =>
    parts((f, t, _g, c) => {
      f.add(T.taper(0.7), TRUNK, [0, 0.55, 0], [0.3, 1.1, 0.3]);
      canopyBalls(t, c, 1.6, 0.92);
      const fruits: [number, number, number][] = [[0.7, 1.5, 0.35], [-0.55, 1.4, 0.5], [0.2, 1.25, 0.85], [-0.75, 1.65, -0.2], [0.55, 1.9, -0.55], [0.0, 2.1, 0.7]];
      fruits.forEach((p, i) => f.add(T.smoothBall(), i % 2 ? '#ff7b6b' : '#ffb347', p, [0.24, 0.24, 0.24]));
    }),
  mushroom: () =>
    parts((f, t) => {
      f.add(T.taper(0.75), '#f6ecd8', [0, 0.7, 0], [0.5, 1.4, 0.5], { ao: 0.2 });
      t.add(T.halfBall(), W, [0, 1.3, 0], [2.0, 1.25, 2.0], { ao: 0.15 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.4;
        const r = i % 2 ? 0.55 : 0.75;
        const y = 1.3 + Math.sqrt(Math.max(0, 1 - (r / 1.0) ** 2)) * 0.62;
        f.add(T.smoothBall(), '#fffaf0', [Math.cos(a) * r, y, Math.sin(a) * r], [0.26, 0.12, 0.26]);
      }
      f.add(T.smoothBall(), '#fffaf0', [0, 1.92, 0], [0.32, 0.12, 0.32]);
    }),
  cactus: () =>
    parts((f, t) => {
      t.add(T.cyl(8), W, [0, 0.8, 0], [0.55, 1.6, 0.55], { ao: 0.2 });
      t.add(T.smoothBall(), W, [0, 1.6, 0], [0.55, 0.5, 0.55]);
      t.add(T.cyl(8), W, [0.3, 0.75, 0], [0.22, 0.4, 0.22], { rot: [0, 0, Math.PI / 2] });
      t.add(T.cyl(8), W, [0.5, 1.0, 0], [0.24, 0.55, 0.24]);
      t.add(T.smoothBall(), W, [0.5, 1.28, 0], [0.24, 0.24, 0.24]);
      t.add(T.cyl(8), W, [-0.3, 0.55, 0], [0.2, 0.36, 0.2], { rot: [0, 0, Math.PI / 2] });
      t.add(T.cyl(8), W, [-0.47, 0.75, 0], [0.22, 0.45, 0.22]);
      t.add(T.smoothBall(), W, [-0.47, 0.98, 0], [0.22, 0.22, 0.22]);
      f.add(T.smoothBall(), '#ff8fab', [0, 1.86, 0], [0.24, 0.14, 0.24]);
      f.add(T.smoothBall(), '#ffd166', [0.5, 1.42, 0], [0.14, 0.1, 0.14]);
    }),
  crystal: () =>
    parts((f, t) => {
      t.add(T.gem(), W, [0, 0.95, 0], [0.62, 1.9, 0.62]);
      t.add(T.gem(), W, [0.42, 0.55, 0.1], [0.36, 1.1, 0.36], { rot: [0, 0, -0.42] });
      t.add(T.gem(), W, [-0.36, 0.5, -0.15], [0.42, 1.0, 0.42], { rot: [0.1, 0, 0.45] });
      f.add(T.rock(), '#8f86b8', [0, 0.08, 0], [0.9, 0.3, 0.8]);
    }, true),
  lantern: () =>
    parts((f, _t, g) => {
      f.add(T.box(), '#5c4535', [0, 0.06, 0], [0.34, 0.12, 0.34]);
      f.add(T.cyl(6), '#6b4f3a', [0, 0.85, 0], [0.12, 1.6, 0.12]);
      f.add(T.cone(4), '#4a3a2e', [0, 1.96, 0], [0.46, 0.26, 0.46], { rot: [0, Math.PI / 4, 0] });
      f.add(T.box(), '#4a3a2e', [0, 1.52, 0], [0.34, 0.05, 0.34]);
      g.add(T.box(), '#ffe2a0', [0, 1.7, 0], [0.26, 0.32, 0.26]);
    }),
  bush: () =>
    parts((_f, t, _g, c) => {
      t.add(T.ball(), W, [0, 0.45, 0], [1.1, 0.85, 1.1], { ao: 0.3 });
      t.add(T.ball(), W, [0.42, 0.35, 0.15], [0.75, 0.65, 0.75], { ao: 0.3 });
      t.add(T.ball(), W, [-0.36, 0.35, -0.1], [0.8, 0.7, 0.8], { ao: 0.3 });
      c.add(T.halfBall(), SNOW, [0, 0.74, 0], [0.85, 0.32, 0.85]);
    }),
  berrybush: () =>
    parts((f, t, _g, c) => {
      t.add(T.ball(), W, [0, 0.45, 0], [1.1, 0.85, 1.1], { ao: 0.3 });
      t.add(T.ball(), W, [0.42, 0.35, 0.15], [0.75, 0.65, 0.75], { ao: 0.3 });
      t.add(T.ball(), W, [-0.36, 0.35, -0.1], [0.8, 0.7, 0.8], { ao: 0.3 });
      const berries: [number, number, number][] = [[0.3, 0.7, 0.35], [-0.2, 0.75, 0.38], [0.55, 0.5, -0.15], [-0.5, 0.55, 0.2], [0.05, 0.85, -0.3], [0.65, 0.35, 0.3]];
      berries.forEach((p) => f.add(T.smoothBall(), '#e85d75', p, [0.13, 0.13, 0.13]));
      c.add(T.halfBall(), SNOW, [0, 0.76, 0], [0.8, 0.28, 0.8]);
    }),
  rock: () =>
    parts((_f, t, _g, c) => {
      t.add(T.rock(), W, [0, 0.26, 0], [1.2, 0.8, 1.0], { ao: 0.2 });
      t.add(T.rock(), W, [0.5, 0.12, 0.25], [0.5, 0.4, 0.5], { ao: 0.2 });
      c.add(T.halfBall(), SNOW, [0, 0.52, 0], [0.85, 0.22, 0.7]);
    }),
  hoodoo: () =>
    parts((f, t) => {
      t.add(T.rock(), W, [0, 0.5, 0], [1.6, 1.0, 1.5], { ao: 0.25 });
      t.add(T.rock(), W, [0.05, 1.3, 0], [1.2, 0.9, 1.1], { ao: 0.2 });
      t.add(T.rock(), W, [-0.05, 2.0, 0.05], [0.9, 0.7, 0.85], { ao: 0.15 });
      f.add(T.rock(), '#efc58a', [0, 2.45, 0], [1.15, 0.32, 1.05]);
    }),
  haybale: () =>
    parts((f) => {
      f.add(T.cyl(10), '#e9c46a', [0, 0.45, 0], [0.9, 1.2, 0.9], { rot: [0, 0, Math.PI / 2] });
      f.add(T.cyl(10), '#d4a94f', [0.61, 0.45, 0], [0.82, 0.03, 0.82], { rot: [0, 0, Math.PI / 2] });
      f.add(T.cyl(10), '#d4a94f', [-0.61, 0.45, 0], [0.82, 0.03, 0.82], { rot: [0, 0, Math.PI / 2] });
      f.add(T.cyl(10), '#c98f3f', [0.2, 0.45, 0], [0.93, 0.06, 0.93], { rot: [0, 0, Math.PI / 2] });
      f.add(T.cyl(10), '#c98f3f', [-0.2, 0.45, 0], [0.93, 0.06, 0.93], { rot: [0, 0, Math.PI / 2] });
    }),
  snowman: () =>
    parts((f) => {
      f.add(T.smoothBall(), '#ffffff', [0, 0.42, 0], [0.9, 0.85, 0.9]);
      f.add(T.smoothBall(), '#ffffff', [0, 1.05, 0], [0.65, 0.62, 0.65]);
      f.add(T.smoothBall(), '#ffffff', [0, 1.55, 0], [0.46, 0.44, 0.46]);
      f.add(T.cone(6), '#ff9f43', [0, 1.56, 0.3], [0.09, 0.26, 0.09], { rot: [Math.PI / 2, 0, 0] });
      f.add(T.smoothBall(), '#2d2a32', [0.09, 1.63, 0.2], [0.05, 0.05, 0.05]);
      f.add(T.smoothBall(), '#2d2a32', [-0.09, 1.63, 0.2], [0.05, 0.05, 0.05]);
      f.add(T.torus(), '#e85d75', [0, 1.32, 0], [0.62, 0.62, 0.9], { rot: [Math.PI / 2, 0, 0] });
      f.add(T.cyl(10), '#3b3a48', [0, 1.84, 0], [0.34, 0.3, 0.34]);
      f.add(T.cyl(10), '#3b3a48', [0, 1.7, 0], [0.5, 0.04, 0.5]);
    }),
  stump: () =>
    parts((f) => {
      f.add(T.taper(0.85, 9), '#8b5e3c', [0, 0.25, 0], [0.8, 0.5, 0.8], { ao: 0.2 });
      f.add(T.disc(9), '#e6c79c', [0, 0.505, 0], [0.68, 1, 0.68]);
      f.add(T.disc(9), '#c9a77a', [0, 0.51, 0], [0.36, 1, 0.36]);
    }),
  log: () =>
    parts((f) => {
      f.add(T.cyl(9), '#8b5e3c', [0, 0.25, 0], [0.5, 1.7, 0.5], { rot: [0, 0, Math.PI / 2] });
      f.add(T.cyl(9), '#e6c79c', [0.86, 0.25, 0], [0.44, 0.03, 0.44], { rot: [0, 0, Math.PI / 2] });
      f.add(T.cyl(9), '#e6c79c', [-0.86, 0.25, 0], [0.44, 0.03, 0.44], { rot: [0, 0, Math.PI / 2] });
      f.add(T.ball(), '#6fae6a', [0.2, 0.5, 0.05], [0.4, 0.15, 0.3]);
    }),
  flower: () =>
    parts((f, t) => {
      f.add(T.cyl(5), '#5fae6a', [0, 0.16, 0], [0.04, 0.32, 0.04]);
      f.add(T.box(), '#6fbf73', [0.06, 0.1, 0], [0.12, 0.02, 0.06], { rot: [0, 0, 0.4] });
      t.add(T.ball(), W, [0, 0.34, 0], [0.24, 0.13, 0.24]);
      f.add(T.smoothBall(), '#ffe08a', [0, 0.38, 0], [0.09, 0.06, 0.09]);
    }),
  tuft: () =>
    parts((_f, t) => {
      t.add(T.cone(4), W, [0, 0.16, 0], [0.09, 0.32, 0.09], { ao: 0.35 });
      t.add(T.cone(4), W, [0.08, 0.12, 0.03], [0.08, 0.26, 0.08], { rot: [0, 0, -0.45], ao: 0.35 });
      t.add(T.cone(4), W, [-0.07, 0.12, -0.02], [0.08, 0.25, 0.08], { rot: [0.1, 0, 0.45], ao: 0.35 });
      t.add(T.cone(4), W, [0.0, 0.11, 0.08], [0.07, 0.22, 0.07], { rot: [0.45, 0, 0], ao: 0.35 });
    }),
  shell: () =>
    parts((_f, t) => {
      t.add(T.halfBall(), W, [0, 0, 0], [0.28, 0.13, 0.32], { ao: 0.15 });
      t.add(T.cone(4), W, [0, 0.02, -0.16], [0.1, 0.08, 0.1], { rot: [-Math.PI / 2, 0, 0] });
    }),
  reed: () =>
    parts((f) => {
      f.add(T.cyl(4), '#6fa35a', [0, 0.5, 0], [0.04, 1.0, 0.04]);
      f.add(T.cyl(6), '#8b5e3c', [0, 0.92, 0], [0.09, 0.26, 0.09]);
      f.add(T.cyl(4), '#7cb46a', [0.12, 0.38, 0.05], [0.035, 0.76, 0.035], { rot: [0, 0, -0.15] });
      f.add(T.cyl(4), '#7cb46a', [-0.1, 0.32, -0.04], [0.035, 0.64, 0.035], { rot: [0.1, 0, 0.18] });
      f.add(T.cyl(6), '#8b5e3c', [0.17, 0.72, 0.05], [0.08, 0.2, 0.08], { rot: [0, 0, -0.15] });
    }),
  succulent: () =>
    parts((_f, t) => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        t.add(T.cone(5), W, [Math.sin(a) * 0.08, 0.09, Math.cos(a) * 0.08], [0.11, 0.24, 0.11], { rot: [0.6, a, 0], order: 'YXZ', ao: 0.3 });
      }
      t.add(T.cone(5), W, [0, 0.11, 0], [0.1, 0.24, 0.1], { ao: 0.3 });
    }),
  shard: () =>
    parts((_f, t) => {
      t.add(T.gem(), W, [0, 0.22, 0], [0.26, 0.5, 0.26]);
      t.add(T.gem(), W, [0.14, 0.13, 0.05], [0.16, 0.3, 0.16], { rot: [0, 0, -0.5] });
    }, true)
};

const cache = new Map<PropType, PropParts>();
export function propParts(type: PropType): PropParts {
  let p = cache.get(type);
  if (!p) {
    p = builders[type]();
    cache.set(type, p);
  }
  return p;
}
