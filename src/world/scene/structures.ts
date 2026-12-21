/** Bakes every static structure of an island (shop, pier, huts, plaza feature…) into merged geometries. */
import * as THREE from 'three';
import type { Vec2 } from '../../core/types';
import type { IslandData, Structure } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import { GeoBuilder, T, type V3 } from './bake';

export interface BakedStructures {
  fixed: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  /** Snow caps on roofs (winter). */
  snow: THREE.BufferGeometry;
  /** World positions of bonfire flames. */
  flames: { x: number; y: number; z: number }[];
}

const WOOD = '#c89b6d';
const WOOD_DARK = '#9b7250';
const STONE = '#c8c0b4';
const SNOW = '#f7fbff';
const WINDOW = '#ffe6a6';

interface Ctx {
  f: GeoBuilder;
  g: GeoBuilder;
  s: GeoBuilder;
  data: IslandData;
}

function frame(ctx: Ctx, st: Structure, y: number): void {
  ctx.f.setFrame(st.x, y, st.z, st.rot);
  ctx.g.setFrame(st.x, y, st.z, st.rot);
  ctx.s.setFrame(st.x, y, st.z, st.rot);
}

function shop(ctx: Ctx): void {
  const { f, g, s, data } = ctx;
  const accent = data.def.palette.accent;
  f.add(T.box(), '#c9a27a', [0, 0.08, 0], [2.9, 0.16, 1.9]);
  f.add(T.box(), WOOD_DARK, [0, 0.95, -0.62], [2.5, 1.7, 0.25], { ao: 0.2 });
  f.add(T.box(), '#e9d3ac', [0, 1.05, -0.47], [2.3, 0.06, 0.25]);
  f.add(T.box(), '#e9d3ac', [0, 1.55, -0.47], [2.3, 0.06, 0.25]);
  const goods = ['#ff8fab', '#8fd3ff', '#ffd166', '#b5e48c', '#c3b1e1'];
  goods.forEach((c, i) => f.add(T.box(), c, [-0.9 + i * 0.45, 1.2, -0.47], [0.28, 0.26, 0.2]));
  goods.forEach((c, i) => f.add(T.smoothBall(), c, [-0.9 + i * 0.45, 1.7, -0.47], [0.22, 0.22, 0.22]));
  f.add(T.box(), '#d9a86c', [0, 0.55, 0.45], [2.5, 0.8, 0.7], { ao: 0.2 });
  f.add(T.box(), '#f3d6a4', [0, 0.98, 0.45], [2.7, 0.08, 0.86]);
  f.add(T.box(), accent, [0, 0.58, 0.81], [2.2, 0.36, 0.03]);
  f.add(T.smoothBall(), '#ffb3c7', [-0.8, 1.1, 0.4], [0.24, 0.2, 0.24]);
  f.add(T.box(), '#9fd8f0', [0.75, 1.1, 0.45], [0.3, 0.18, 0.3]);
  f.add(T.cyl(8), '#ffd166', [0.15, 1.06, 0.5], [0.2, 0.08, 0.2]);
  for (const [x, z] of [[-1.28, 0.78], [1.28, 0.78], [-1.28, -0.72], [1.28, -0.72]]) f.add(T.cyl(6), '#b5835a', [x, 1.25, z], [0.13, 2.5, 0.13]);
  const n = 7;
  const w = 3.0 / n;
  for (let i = 0; i < n; i++) {
    const x = -1.5 + w * (i + 0.5);
    const c = i % 2 === 0 ? accent : '#fffaf0';
    f.add(T.box(), c, [x, 2.52, 0.05], [w, 0.08, 2.0], { rot: [0.22, 0, 0] });
    f.add(T.halfBall(), c, [x, 2.3, 1.03], [w * 0.95, 0.32, 0.28], { rot: [Math.PI, 0, 0] });
  }
  s.add(T.box(), SNOW, [0, 2.6, 0.05], [3.0, 0.07, 1.95], { rot: [0.22, 0, 0] });
  f.add(T.box(), '#8a5a3c', [0, 3.0, -0.72], [1.6, 0.62, 0.06]);
  f.add(T.box(), '#fff4dc', [0, 3.0, -0.68], [1.42, 0.46, 0.05]);
  f.add(T.cyl(10), '#ffd166', [-0.45, 3.0, -0.64], [0.3, 0.04, 0.3], { rot: [Math.PI / 2, 0, 0] });
  f.add(T.box(), accent, [0.2, 3.0, -0.645], [0.7, 0.12, 0.02]);
  g.add(T.box(), WINDOW, [1.12, 2.0, 0.9], [0.18, 0.24, 0.18]);
  f.add(T.cone(4), '#4a3a2e', [1.12, 2.17, 0.9], [0.3, 0.14, 0.3], { rot: [0, Math.PI / 4, 0] });
}

function pier(ctx: Ctx): void {
  const { f, data } = ctx;
  const p = data.pier;
  const top = p.deckY;
  for (let z = 0.2, i = 0; z < p.length; z += 0.42, i++) {
    f.add(T.box(), i % 2 ? '#c89b6d' : '#b98c5e', [0, top - 0.04, z], [1.75, 0.08, 0.36]);
  }
  for (const x of [-0.6, 0.6]) f.add(T.box(), WOOD_DARK, [x, top - 0.15, p.length / 2], [0.12, 0.14, p.length]);
  for (let z = 0.6; z < p.length; z += 2.1) {
    for (const x of [-0.88, 0.88]) {
      const h = top + 0.3 + 1.8;
      f.add(T.cyl(7), '#8b6a4a', [x, top + 0.3 - h / 2, z], [0.18, h, 0.18]);
      f.add(T.smoothBall(), '#7a5c3e', [x, top + 0.32, z], [0.2, 0.12, 0.2]);
    }
  }
  f.add(T.torus(), '#e9d8b0', [0.88, top + 0.2, p.length - 0.9], [0.32, 0.32, 0.6], { rot: [Math.PI / 2, 0, 0] });
}

function boat(ctx: Ctx): void {
  const { f, data } = ctx;
  f.add(T.smoothBall(), data.def.palette.accent, [0, 0.05, 0], [1.15, 0.55, 2.5]);
  f.add(T.smoothBall(), '#a8734f', [0, 0.17, 0], [0.92, 0.34, 2.15]);
  f.add(T.box(), WOOD, [0, 0.28, 0.2], [0.95, 0.06, 0.3]);
  f.add(T.box(), WOOD, [0, 0.28, -0.6], [0.85, 0.06, 0.26]);
  f.add(T.cyl(5), '#7a5c3e', [0, 0.95, -0.25], [0.06, 1.4, 0.06]);
  f.add(T.box(), '#fffaf0', [0.22, 1.35, -0.25], [0.4, 0.3, 0.02]);
  f.add(T.box(), WOOD_DARK, [0.4, 0.3, 0.5], [0.06, 0.06, 1.0], { rot: [0.3, 0, 0.5] });
}

function hut(ctx: Ctx, st: Structure): void {
  const { f, g, s, data } = ctx;
  const h = data.rules.hut;
  f.add(T.box(), h.trim, [0, 0.06, 0], [2.15, 0.12, 1.95]);
  f.add(T.box(), h.wall, [0, 0.72, 0], [2.0, 1.32, 1.8], { ao: 0.18 });
  f.add(T.box(), h.door, [0, 0.52, 0.91], [0.56, 0.96, 0.06]);
  f.add(T.smoothBall(), '#ffd166', [0.17, 0.52, 0.95], [0.07, 0.07, 0.07]);
  f.add(T.box(), '#cfc6b6', [0, 0.05, 1.18], [0.82, 0.1, 0.42]);
  f.add(T.box(), h.trim, [0.62, 0.88, 0.905], [0.52, 0.52, 0.03]);
  g.add(T.box(), WINDOW, [0.62, 0.88, 0.92], [0.4, 0.4, 0.03]);
  f.add(T.box(), h.trim, [-1.005, 0.88, 0], [0.03, 0.52, 0.52]);
  g.add(T.box(), WINDOW, [-1.02, 0.88, 0], [0.03, 0.4, 0.4]);
  f.add(T.box(), WOOD_DARK, [0.62, 0.56, 1.0], [0.55, 0.12, 0.16]);
  ['#ff8fab', '#ffd166', '#ffffff'].forEach((c, i) => f.add(T.smoothBall(), c, [0.44 + i * 0.18, 0.66, 1.0], [0.12, 0.1, 0.12]));
  switch (h.style) {
    case 'pyramid':
      f.add(T.cone(4), h.roof, [0, 1.95, 0], [3.1, 1.25, 2.85], { rot: [0, Math.PI / 4, 0], ao: 0.15 });
      f.add(T.box(), '#b0a79c', [0.55, 2.05, -0.35], [0.3, 0.7, 0.3]);
      s.add(T.cone(4), SNOW, [0, 2.3, 0], [2.05, 0.62, 1.9], { rot: [0, Math.PI / 4, 0] });
      break;
    case 'mushroom':
      f.add(T.halfBall(), h.roof, [0, 1.3, 0], [3.0, 1.7, 2.8], { ao: 0.12 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + st.variant;
        f.add(T.smoothBall(), '#fffaf0', [Math.cos(a) * 0.95, 1.85, Math.sin(a) * 0.85], [0.34, 0.14, 0.34]);
      }
      f.add(T.smoothBall(), '#fffaf0', [0, 2.15, 0], [0.4, 0.14, 0.4]);
      s.add(T.halfBall(), SNOW, [0, 1.92, 0], [2.0, 0.6, 1.85]);
      break;
    case 'flat':
      f.add(T.box(), h.roof, [0, 1.46, 0], [2.25, 0.18, 2.05]);
      for (const [x, z, sx, sz] of [[0, 1.0, 2.25, 0.12], [0, -1.0, 2.25, 0.12], [1.08, 0, 0.12, 2.05], [-1.08, 0, 0.12, 2.05]] as const)
        f.add(T.box(), h.trim, [x, 1.62, z], [sx, 0.18, sz]);
      for (let i = 0; i < 3; i++) f.add(T.cyl(5), WOOD_DARK, [-0.6 + i * 0.6, 1.25, 0.98], [0.08, 0.08, 0.35], { rot: [Math.PI / 2, 0, 0] });
      f.add(T.box(), '#d98a5a', [0.6, 1.8, -0.5], [0.34, 0.5, 0.34]);
      s.add(T.box(), SNOW, [0, 1.57, 0], [2.0, 0.06, 1.8]);
      break;
    case 'dome':
      f.add(T.halfBall(), h.roof, [0, 1.38, 0], [2.35, 1.55, 2.15], { ao: 0.1 });
      f.add(T.cyl(6), h.trim, [0, 2.2, 0], [0.06, 0.3, 0.06]);
      g.add(T.gem(), '#ffe9a6', [0, 2.45, 0], [0.26, 0.34, 0.26]);
      s.add(T.halfBall(), SNOW, [0, 1.95, 0], [1.6, 0.5, 1.45]);
      break;
  }
}

const HOUSE_WALLS = ['#fdf0d5', '#d6eef5', '#ffe0e6', '#e6f4d9'];
const HOUSE_ROOFS = ['#4f8fc0', '#e8735a', '#f4a259', '#6fbf9f'];

function house(ctx: Ctx, st: Structure): void {
  const { f, g, s } = ctx;
  const wall = HOUSE_WALLS[st.variant % 4];
  const roof = HOUSE_ROOFS[st.variant % 4];
  f.add(T.box(), '#b0a79c', [0, 0.08, 0], [3.0, 0.16, 2.6]);
  f.add(T.box(), wall, [0, 1.15, 0], [2.8, 2.1, 2.4], { ao: 0.15 });
  f.add(T.box(), '#fffaf0', [0, 1.15, 0], [2.86, 0.08, 2.46]);
  f.add(T.box(), '#7a4e36', [0, 0.62, 1.21], [0.62, 1.1, 0.06]);
  f.add(T.box(), roof, [0, 1.3, 1.45], [0.9, 0.06, 0.5]);
  for (const [x, y] of [[0.85, 0.75], [-0.85, 0.75], [0.6, 1.7], [-0.6, 1.7]]) {
    f.add(T.box(), '#fffaf0', [x, y, 1.205], [0.5, 0.5, 0.03]);
    g.add(T.box(), WINDOW, [x, y, 1.22], [0.38, 0.38, 0.03]);
  }
  f.add(T.cone(4), roof, [0, 2.85, 0], [3.7, 1.4, 3.3], { rot: [0, Math.PI / 4, 0], ao: 0.12 });
  f.add(T.box(), '#b0a79c', [-0.75, 3.1, -0.4], [0.34, 0.9, 0.34]);
  s.add(T.cone(4), SNOW, [0, 3.2, 0], [2.4, 0.7, 2.15], { rot: [0, Math.PI / 4, 0] });
}

function plaza(ctx: Ctx): { y: number } | null {
  const { f, g, data } = ctx;
  const water = data.def.palette.water;
  switch (data.rules.plaza) {
    case 'well':
      f.add(T.cyl(10), STONE, [0, 0.42, 0], [1.9, 0.84, 1.9], { ao: 0.25 });
      f.add(T.torus(), '#b5ada0', [0, 0.84, 0], [1.75, 1.75, 1.2], { rot: [Math.PI / 2, 0, 0] });
      f.add(T.disc(14), '#4d8fb0', [0, 0.72, 0], [1.5, 1, 1.5]);
      for (const x of [-0.8, 0.8]) f.add(T.box(), WOOD_DARK, [x, 1.4, 0], [0.13, 1.6, 0.13]);
      f.add(T.cone(4), data.def.palette.accent, [0, 2.45, 0], [2.3, 0.75, 1.5], { rot: [0, Math.PI / 4, 0] });
      f.add(T.cyl(6), WOOD, [0, 1.75, 0], [0.1, 1.6, 0.1], { rot: [0, 0, Math.PI / 2] });
      f.add(T.taper(1.2, 8), '#9b7250', [0.3, 1.25, 0], [0.32, 0.32, 0.32]);
      return null;
    case 'fountain':
      f.add(T.cyl(14), '#ebe5d8', [0, 0.3, 0], [2.7, 0.6, 2.7], { ao: 0.2 });
      f.add(T.disc(16), water, [0, 0.58, 0], [2.4, 1, 2.4]);
      f.add(T.cyl(10), '#ebe5d8', [0, 0.95, 0], [0.32, 1.2, 0.32]);
      f.add(T.taper(1.6, 12), '#ebe5d8', [0, 1.55, 0], [0.75, 0.22, 0.75]);
      f.add(T.disc(12), water, [0, 1.665, 0], [1.05, 1, 1.05]);
      f.add(T.smoothBall(), '#bff3ff', [0, 1.85, 0], [0.22, 0.34, 0.22]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        f.add(T.smoothBall(), '#ff8fab', [Math.cos(a) * 1.38, 0.62, Math.sin(a) * 1.38], [0.18, 0.12, 0.18]);
      }
      return null;
    case 'bonfire': {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        f.add(T.rock(), '#9a948a', [Math.cos(a) * 0.78, 0.13, Math.sin(a) * 0.78], [0.38, 0.28, 0.34], { rot: [0, a, 0] });
      }
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        f.add(T.cyl(6), '#8b5e3c', [Math.cos(a) * 0.18, 0.3, Math.sin(a) * 0.18], [0.14, 0.8, 0.14], { rot: [0, -a, 0.75], order: 'YXZ' });
      }
      g.add(T.smoothBall(), '#ffb347', [0, 0.18, 0], [0.55, 0.16, 0.55]);
      return { y: 0.2 };
    }
    case 'crystal':
      f.add(T.rock(), data.def.palette.rock, [0, 0.25, 0], [1.9, 0.6, 1.7], { ao: 0.2 });
      f.add(T.gem(), '#c3b1e1', [0, 1.3, 0], [0.8, 2.1, 0.8]);
      f.add(T.gem(), '#9fd8f0', [0.55, 0.85, 0.2], [0.45, 1.2, 0.45], { rot: [0, 0, -0.4] });
      f.add(T.gem(), '#f7c6e8', [-0.5, 0.8, -0.25], [0.5, 1.1, 0.5], { rot: [0.15, 0, 0.45] });
      g.add(T.gem(), '#fff1b0', [0, 2.55, 0], [0.3, 0.4, 0.3]);
      return null;
  }
}

function lanternPost(ctx: Ctx, tall: boolean): void {
  const { f, g, s } = ctx;
  const h = tall ? 2.3 : 1.6;
  f.add(T.box(), '#5c4535', [0, 0.06, 0], [0.34, 0.12, 0.34]);
  f.add(T.cyl(6), '#6b4f3a', [0, h / 2, 0], [0.12, h, 0.12]);
  f.add(T.cone(4), '#4a3a2e', [0, h + 0.36, 0], [0.46, 0.26, 0.46], { rot: [0, Math.PI / 4, 0] });
  g.add(T.box(), WINDOW, [0, h + 0.1, 0], [0.26, 0.32, 0.26]);
  s.add(T.cone(4), SNOW, [0, h + 0.44, 0], [0.4, 0.14, 0.4], { rot: [0, Math.PI / 4, 0] });
}

const LANTERN_COLORS = ['#ffb43b', '#ff7b6b', '#ffe066', '#ff9fc4', '#9fd8f0'];
const _qa = new THREE.Quaternion();
const _ea = new THREE.Euler();
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();

function lanternString(ctx: Ctx, a: Vec2, b: Vec2, ya: number, yb: number, variant: number): void {
  const { f, g } = ctx;
  f.setFrame(0, 0, 0, 0);
  g.setFrame(0, 0, 0, 0);
  const n = 9;
  const pts: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = ya + (yb - ya) * t + 2.35 - Math.sin(Math.PI * t) * 0.45;
    pts.push([a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t]);
  }
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[i + 1];
    _dir.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const len = _dir.length();
    _qa.setFromUnitVectors(_up, _dir.normalize());
    _ea.setFromQuaternion(_qa, 'XYZ');
    f.add(T.cyl(4), '#5c4535', [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], [0.03, len, 0.03], { rot: [_ea.x, _ea.y, _ea.z] });
    if (i > 0) g.add(T.smoothBall(), LANTERN_COLORS[(i + variant) % LANTERN_COLORS.length], [p[0], p[1] - 0.16, p[2]], [0.24, 0.28, 0.24]);
  }
}

function crates(ctx: Ctx): void {
  const { f } = ctx;
  f.add(T.box(), WOOD, [0, 0.3, 0], [0.6, 0.6, 0.6], { ao: 0.2 });
  f.add(T.box(), '#b98c5e', [0.65, 0.28, 0.1], [0.56, 0.56, 0.56], { rot: [0, 0.4, 0], ao: 0.2 });
  f.add(T.box(), '#d8ae7e', [0.25, 0.85, 0.05], [0.5, 0.5, 0.5], { rot: [0, -0.3, 0], ao: 0.2 });
  f.add(T.cyl(10), '#8b6a4a', [-0.6, 0.38, 0.2], [0.5, 0.76, 0.5]);
  f.add(T.torus(), '#5c4535', [-0.6, 0.6, 0.2], [0.5, 0.5, 0.5], { rot: [Math.PI / 2, 0, 0] });
}

export function bakeStructures(data: IslandData): BakedStructures {
  const ctx: Ctx = { f: new GeoBuilder(), g: new GeoBuilder(), s: new GeoBuilder(), data };
  const flames: BakedStructures['flames'] = [];
  const posts = data.structures.filter((s) => s.kind === 'lanternPost');
  for (const st of data.structures) {
    const y = st.kind === 'pier' || st.kind === 'boat' ? 0 : terrainHeight(data, st.x, st.z);
    if (st.kind !== 'lanternString') frame(ctx, st, y);
    switch (st.kind) {
      case 'shop':
        shop(ctx);
        break;
      case 'pier':
        pier(ctx);
        break;
      case 'boat':
        boat(ctx);
        break;
      case 'hut':
        hut(ctx, st);
        break;
      case 'house':
        house(ctx, st);
        break;
      case 'plaza': {
        const fl = plaza(ctx);
        if (fl) flames.push({ x: st.x, y: y + fl.y, z: st.z });
        break;
      }
      case 'lanternPost':
        lanternPost(ctx, st.variant === 1);
        break;
      case 'lanternString': {
        if (!st.to) break;
        const to = st.to;
        const pa = posts.find((p) => Math.abs(p.x - st.x) < 1e-6 && Math.abs(p.z - st.z) < 1e-6);
        const pb = posts.find((p) => Math.abs(p.x - to.x) < 1e-6 && Math.abs(p.z - to.z) < 1e-6);
        const ya = terrainHeight(data, st.x, st.z) + (pa?.variant === 1 ? 0.1 : -0.6);
        const yb = terrainHeight(data, to.x, to.z) + (pb?.variant === 1 ? 0.1 : -0.6);
        lanternString(ctx, { x: st.x, z: st.z }, to, ya, yb, st.variant);
        break;
      }
      case 'crates':
        crates(ctx);
        break;
    }
  }
  return { fixed: ctx.f.build(), glow: ctx.g.build(), snow: ctx.s.build(), flames };
}
