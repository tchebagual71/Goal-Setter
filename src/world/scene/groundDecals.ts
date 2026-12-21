/**
 * Bakes an island's ground decals: one merged geometry of soft contact shadows under every solid prop and
 * structure, and one of warm light pools under lamps, lit windows and the campfire. Pure geometry, cached by
 * the caller; heights are sampled per vertex so both hug the terrain.
 */
import type * as THREE from 'three';
import { DecalBuilder, SHADOW_ALPHA, SHADOW_COLOR } from '../../core/three/decals';
import type { HomeStage } from '../../core/types';
import { PROP_RADIUS, type PropType } from '../gen/biomes';
import type { IslandData } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import { HOME_HALF_D, HOME_HALF_W } from '../home';

/** Shadow radius at scale 1 (x, z). Decorative props (flowers, tufts, shells) cast none. */
const PROP_SHADOW: Partial<Record<PropType, [number, number]>> = {
  puff: [1.0, 1.0], pine: [0.95, 0.95], palm: [0.95, 0.95], blossom: [1.1, 1.05], fruit: [0.95, 0.95], mushroom: [1.1, 1.1],
  cactus: [0.62, 0.5], crystal: [0.62, 0.55], lantern: [0.34, 0.34], bush: [0.78, 0.7], berrybush: [0.78, 0.7], rock: [0.82, 0.68],
  hoodoo: [1.0, 0.95], haybale: [0.82, 0.62], snowman: [0.58, 0.58], stump: [0.55, 0.55], log: [1.05, 0.42]
};

const WARM = '#ffb866';
const FIRE = '#ff9a45';
const COOL = '#9d8cff';

export interface GroundDecalGeo {
  shadows: THREE.BufferGeometry;
  /** null when the island has no light sources. */
  pools: THREE.BufferGeometry | null;
  triangles: number;
}

export function bakeGroundDecals(data: IslandData, homeStage: HomeStage): GroundDecalGeo {
  const h = (x: number, z: number) => Math.max(0.02, terrainHeight(data, x, z));
  const sh = new DecalBuilder();
  const lp = new DecalBuilder();
  const shadow = (x: number, z: number, rx: number, rz: number, rot = 0, strength = 1) => sh.add(x, z, rx, rz, rot, SHADOW_COLOR, SHADOW_ALPHA * strength, h, 0.045, Math.max(rx, rz) > 0.7);
  /** A pool at a point given in a structure's local frame (x right, z front). */
  const pool = (ox: number, oz: number, rot: number, lx: number, lz: number, r: number, color: string, k: number, rz = r) => {
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    lp.add(ox + lx * cs + lz * sn, oz - lx * sn + lz * cs, r, rz, rot, color, k, h, 0.06, true);
  };

  for (const p of data.props) {
    const s = PROP_SHADOW[p.type];
    if (s && PROP_RADIUS[p.type] > 0) shadow(p.x, p.z, s[0] * p.scale, s[1] * p.scale, p.rot);
    if (p.type === 'lantern') pool(p.x, p.z, 0, 0, 0, 2.3 * p.scale, WARM, 0.34);
  }

  const posts = data.structures.filter((s) => s.kind === 'lanternPost');
  for (const st of data.structures) {
    switch (st.kind) {
      case 'shop':
        shadow(st.x, st.z, 2.0, 1.45, st.rot, 1.1);
        pool(st.x, st.z, st.rot, 1.12, 1.25, 1.9, WARM, 0.3);
        break;
      case 'hut':
        shadow(st.x, st.z, 1.75, 1.6, st.rot, 1.1);
        pool(st.x, st.z, st.rot, 0.55, 1.75, 1.35, WARM, 0.3, 1.1);
        pool(st.x, st.z, st.rot, -1.85, 0, 1.1, WARM, 0.24, 1.3);
        break;
      case 'house':
        shadow(st.x, st.z, 2.3, 2.0, st.rot, 1.15);
        pool(st.x, st.z, st.rot, 0, 2.15, 2.0, WARM, 0.32, 1.25);
        break;
      case 'plaza':
        switch (data.rules.plaza) {
          case 'well':
            shadow(st.x, st.z, 1.45, 1.45);
            break;
          case 'fountain':
            shadow(st.x, st.z, 1.75, 1.75);
            break;
          case 'bonfire':
            shadow(st.x, st.z, 1.15, 1.15, 0, 0.8);
            pool(st.x, st.z, 0, 0, 0, 4.2, FIRE, 0.5);
            break;
          case 'crystal':
            shadow(st.x, st.z, 1.35, 1.25, st.rot);
            pool(st.x, st.z, 0, 0, 0, 3.0, COOL, 0.3);
            break;
        }
        break;
      case 'lanternPost':
        shadow(st.x, st.z, 0.34, 0.34);
        pool(st.x, st.z, 0, 0, 0, st.variant === 1 ? 2.9 : 2.5, WARM, 0.36);
        break;
      case 'lanternString': {
        if (!st.to || !posts.length) break;
        pool((st.x + st.to.x) / 2, (st.z + st.to.z) / 2, 0, 0, 0, 2.2, WARM, 0.16);
        break;
      }
      case 'crates':
        shadow(st.x + 0.1, st.z + 0.1, 1.2, 0.95, st.rot);
        break;
      default:
        break;
    }
  }

  const home = data.layout.home;
  if (home && homeStage >= 1) {
    shadow(home.x, home.z, HOME_HALF_W + 0.45, HOME_HALF_D + 0.4, 0, homeStage === 1 ? 0.6 : 1.15);
    if (homeStage === 3) {
      pool(home.x, home.z, 0, 0.45, HOME_HALF_D + 1.0, 2.1, WARM, 0.38, 1.5);
      for (const sx of [-1, 1]) {
        pool(home.x, home.z, 0, sx * 1.25, HOME_HALF_D + 0.65, 1.1, WARM, 0.2);
        pool(home.x, home.z, 0, sx * (HOME_HALF_W + 0.75), 0.1, 1.0, WARM, 0.22, 1.25);
      }
    }
  }

  return { shadows: sh.build(), pools: lp.count > 0 ? lp.build() : null, triangles: sh.count + lp.count };
}
