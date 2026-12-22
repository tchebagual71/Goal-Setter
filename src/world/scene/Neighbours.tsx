/**
 * The player's other islands, seen across the water: one small merged mesh of miniatures in the directions the
 * chart gives them (archipelago.ts), each in its own palette with a few signature shapes, sinking into the haze.
 * The next island still to chart shows as a pale blank shape. Night lights on them come from the halo mesh.
 */
import { useEffect, useMemo } from 'react';
import type * as THREE from 'three';
import { getIsland } from '../../content';
import { noRaycast } from '../../core/three/decals';
import { ISLAND_IDS, type Biome, type IslandDef, type IslandId } from '../../core/types';
import { isIslandUnlocked, useProgress } from '../../progression';
import { neighbourSpots, type NeighbourSpot } from '../archipelago';
import { GeoBuilder, T } from './bake';
import { vertexColorMat } from './materials';

const BLANK = '#f3efe6';

/** A few shapes that say which island this is, in a ring on the miniature's back (local units ≈ metres × 3). */
function signature(g: GeoBuilder, def: IslandDef, biome: Biome): void {
  const pal = def.palette;
  const spots: [number, number][] = [[-3.2, -1.2], [-1.2, -2.6], [1.4, -2.2], [3.3, -0.6], [0.2, 0.4], [-2.2, 1.6], [2.4, 1.8]];
  spots.forEach(([x, z], i) => {
    const k = 0.85 + (i % 3) * 0.18;
    switch (biome) {
      case 'meadow':
        g.add(T.cyl(5), '#9b6b4a', [x, 3.6, z], [0.4, 1.6, 0.4]);
        g.add(T.ball(), pal.foliage[i % pal.foliage.length], [x, 5.0 * k, z], [2.6 * k, 1.9 * k, 2.6 * k], { ao: 0.25 });
        break;
      case 'orchard':
        g.add(T.cyl(5), '#7d5440', [x, 3.6, z], [0.4, 1.6, 0.4]);
        g.add(T.ball(), i % 3 === 2 ? pal.foliage[2] : pal.foliage[i % 2], [x, 4.9 * k, z], [2.9 * k, 1.5 * k, 2.9 * k], { ao: 0.2 });
        break;
      case 'beach':
        g.add(T.cyl(5), '#b08a5e', [x + 0.3, 4.2, z], [0.34, 3.4, 0.34], { rot: [0, 0, -0.18] });
        g.add(T.cone(6), pal.foliage[i % 3], [x + 0.7, 6.1, z], [3.4 * k, 0.8, 3.4 * k]);
        break;
      case 'forest':
        if (i === 4) {
          g.add(T.cyl(6), '#f6ecd8', [x, 3.9, z], [0.9, 2.4, 0.9]);
          g.add(T.halfBall(), pal.accent, [x, 4.9, z], [4.2, 2.6, 4.2]);
        } else {
          g.add(T.cone(7), pal.foliage[i % 3], [x, 5.0 * k, z], [2.4 * k, 4.6 * k, 2.4 * k], { ao: 0.3 });
        }
        break;
      case 'harbor':
        if (i % 2 === 0) {
          g.add(T.box(), '#fdf0d5', [x, 3.6, z], [2.0, 1.8, 1.8], { ao: 0.15 });
          g.add(T.cone(4), i % 4 === 0 ? '#4f8fc0' : '#e8735a', [x, 5.1, z], [3.0, 1.3, 3.0], { rot: [0, Math.PI / 4, 0] });
        } else {
          g.add(T.cone(7), pal.foliage[0], [x, 5.0, z], [1.2, 4.6, 1.2], { ao: 0.3 });
        }
        break;
      case 'snow':
        g.add(T.cone(7), pal.foliage[i % 2], [x, 4.8 * k, z], [2.4 * k, 4.2 * k, 2.4 * k], { ao: 0.3 });
        g.add(T.cone(7), '#f7fbff', [x, 6.2 * k, z], [1.3 * k, 1.8 * k, 1.3 * k]);
        break;
      case 'mesa':
        if (i < 3) {
          g.add(T.rock(), pal.rock, [x, 4.2, z], [4.2, 3.6 * k, 3.8], { ao: 0.25 });
          g.add(T.rock(), '#efc58a', [x, 5.9 * k + 0.2, z], [4.0, 0.7, 3.6]);
        } else {
          g.add(T.cyl(6), '#6fae6a', [x, 3.9, z], [0.7, 2.4 * k, 0.7]);
        }
        break;
      case 'crystal':
        g.add(T.gem(), pal.foliage[i % 3], [x, 4.6 * k, z], [1.6 * k, 4.4 * k, 1.6 * k], { rot: [0, 0, (i % 3) * 0.2 - 0.2] });
        break;
    }
  });
}

function bake(spots: readonly NeighbourSpot[]): THREE.BufferGeometry {
  const g = new GeoBuilder();
  for (const s of spots) {
    const def = getIsland(s.id);
    g.setFrame(s.x, 0, s.z, (def.seed % 7) * 0.9, s.scale);
    g.add(T.disc(16), '#ffffff', [0, 0.05, 0], [27, 1, 25]);
    if (!s.charted) {
      // Uncharted: a blank on the map, a low pale shape with no detail.
      g.add(T.halfBall(), BLANK, [0, 0, 0], [22, 5.5, 20], { ao: 0.12 });
      continue;
    }
    g.add(T.halfBall(), def.palette.sand, [0, 0, 0], [24, 3.2, 22]);
    g.add(T.halfBall(), def.palette.grass, [0, 0.9, -0.3], [19.5, 5.2, 18], { ao: 0.18 });
    signature(g, def, def.biome);
  }
  return g.build();
}

/** Which islands show: the charted ones and the cheapest island not yet charted. */
export function useNeighbourSpots(current: IslandId): NeighbourSpot[] {
  const claimed = useProgress((s) => s.claimedUnlocks);
  return useMemo(() => {
    const charted = ISLAND_IDS.filter((id) => isIslandUnlocked(id));
    const next = ISLAND_IDS.filter((id) => !charted.includes(id)).sort((a, b) => getIsland(a).starCost - getIsland(b).starCost)[0] ?? null;
    return neighbourSpots(current, charted, next);
    // `claimed` is what `isIslandUnlocked` reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, claimed]);
}

export function Neighbours({ spots }: { spots: readonly NeighbourSpot[] }) {
  const geo = useMemo(() => bake(spots), [spots]);
  useEffect(() => () => geo.dispose(), [geo]);
  if (!spots.length) return null;
  return <mesh geometry={geo} material={vertexColorMat()} name="neighbours" raycast={noRaycast} />;
}
