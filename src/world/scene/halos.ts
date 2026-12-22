/**
 * Bakes an island's light halos: one merged mesh of small glow shells around every lantern, the plaza fire or
 * crystal, glowing crystals, and the lights of the other islands across the water. Drawn additively at night
 * (decals.ts `haloMaterial`): the cheap stand-in for bloom.
 */
import * as THREE from 'three';
import type { NeighbourSpot } from '../archipelago';
import { ATMOSPHERES } from '../atmosphere';
import type { IslandData, PropInstance } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import { GeoBuilder } from './bake';

const FIRE = '#ff9a45';
const COOL = '#a99cff';

let shell: THREE.BufferGeometry | null = null;
/** Unit glow shell (radius 0.5). Its normals drive the falloff, so it stays smooth. */
function shellGeometry(): THREE.BufferGeometry {
  shell ??= new THREE.IcosahedronGeometry(0.5, 1);
  return shell;
}

export function bakeHalos(data: IslandData, grown: readonly PropInstance[], neighbours: readonly NeighbourSpot[]): THREE.BufferGeometry | null {
  const g = new GeoBuilder();
  const warm = ATMOSPHERES[data.def.biome].glow;
  const orb = (x: number, y: number, z: number, size: number, color: string) => g.add(shellGeometry(), color, [x, y, z], [size, size, size]);
  const ground = (x: number, z: number) => Math.max(0, terrainHeight(data, x, z));

  for (const p of [...data.props, ...grown]) {
    if (p.type === 'lantern') orb(p.x, ground(p.x, p.z) + 1.7 * p.scale, p.z, 1.5, warm);
    else if (p.type === 'crystal') orb(p.x, ground(p.x, p.z) + 0.95 * p.scale, p.z, 1.7 * p.scale, COOL);
    else if (p.type === 'willow') orb(p.x, ground(p.x, p.z) + 1.6 * p.scale, p.z, 2.6 * p.scale, '#8f86d8');
    else if (p.type === 'mushroom' && data.def.biome === 'forest') orb(p.x, ground(p.x, p.z) + 1.5 * p.scale, p.z, 2.2 * p.scale, '#7a5a8a');
  }
  for (const st of data.structures) {
    const y = ground(st.x, st.z);
    if (st.kind === 'lanternPost') orb(st.x, y + (st.variant === 1 ? 2.4 : 1.7), st.z, 1.7, warm);
    else if (st.kind === 'shop') orb(st.x + Math.sin(st.rot) * 0.9 + Math.cos(st.rot) * 1.12, y + 2.0, st.z + Math.cos(st.rot) * 0.9 - Math.sin(st.rot) * 1.12, 1.3, warm);
    else if (st.kind === 'plaza') {
      if (data.rules.plaza === 'bonfire') orb(st.x, y + 0.75, st.z, 3.4, FIRE);
      else if (data.rules.plaza === 'crystal') orb(st.x, y + 1.6, st.z, 4.2, COOL);
    }
  }
  // Lights of the player's other islands, far across the water.
  for (const n of neighbours) {
    if (!n.charted) continue;
    orb(n.x - 1.2, 2.2, n.z + 0.6, 2.4, warm);
    orb(n.x + 1.6, 1.9, n.z - 0.4, 1.9, warm);
  }
  return g.empty ? null : g.build();
}
