/** Palette & season color rules for props and terrain. */
import * as THREE from 'three';
import type { IslandDef, Season } from '../../core/types';
import type { PropType } from '../gen/biomes';

const tmp = new THREE.Color();
const tmp2 = new THREE.Color();
const hsl = { h: 0, s: 0, l: 0 };

function isGreenish(hex: string): boolean {
  tmp.set(hex).getHSL(hsl);
  return hsl.h > 0.17 && hsl.h < 0.5 && hsl.s > 0.15;
}

export function greens(def: IslandDef): string[] {
  const g = def.palette.foliage.filter(isGreenish);
  return g.length ? g : ['#6fbf73', '#5fae6a'];
}
export function blossoms(def: IslandDef): string[] {
  const b = def.palette.foliage.filter((c) => !isGreenish(c));
  return b.length ? b : ['#f7a8c4', '#f9c6d8'];
}

const AUTUMN = ['#e9a23b', '#e2703a', '#d9534f', '#f2c14e', '#d98a3a'];
const pickIn = (arr: readonly string[], t: number) => arr[Math.min(arr.length - 1, Math.floor(t * arr.length))];

/** Adjust a foliage color for the season. `hardy` (evergreens) resist autumn. */
function seasonal(out: THREE.Color, season: Season, t: number, hardy: boolean): THREE.Color {
  switch (season) {
    case 'spring':
      return out.offsetHSL(0.01, 0.04, 0.04);
    case 'summer':
      return out.offsetHSL(0, 0.08, -0.01);
    case 'autumn':
      return out.lerp(tmp2.set(pickIn(AUTUMN, t)), hardy ? 0.18 : 0.75);
    case 'winter':
      out.getHSL(hsl);
      out.setHSL(hsl.h, hsl.s * 0.6, hsl.l);
      return out.lerp(tmp2.set('#e3ece9'), hardy ? 0.12 : 0.3);
  }
}

/** Color for a prop's tinted part. */
export function propTint(type: PropType, def: IslandDef, flowers: readonly string[], season: Season, alwaysSnow: boolean, t: number, out = new THREE.Color()): THREE.Color {
  const s: Season = alwaysSnow ? 'winter' : season;
  const crystalBiome = def.biome === 'crystal';
  const jitter = (t - 0.5) * 0.08;
  switch (type) {
    case 'puff':
    case 'willow':
    case 'bush':
    case 'berrybush':
    case 'fruit': {
      out.set(pickIn(crystalBiome ? def.palette.foliage : greens(def), t));
      return seasonal(out, s, t, false).offsetHSL(0, 0, jitter);
    }
    case 'pine':
    case 'cypress':
      out.set(pickIn(greens(def), t)).offsetHSL(0, 0, -0.06 + jitter);
      return seasonal(out, s, t, true);
    case 'fern':
      out.set(pickIn(greens(def), t)).offsetHSL(0.02, 0.04, -0.03 + jitter);
      return seasonal(out, s, t, true);
    case 'parasol':
      return out.set(pickIn([def.palette.accent, '#ff8fab', '#ffd166', def.palette.accent], t));
    case 'starbloom':
      // Tints above 1 mark the golden blooms Star Blossoms plant around the plaza.
      return t > 1 ? out.set('#ffcf3f') : out.set(pickIn([def.palette.accent, ...flowers, def.palette.accent], t)).offsetHSL(0, 0.08, 0.02);
    case 'palm':
      out.set(pickIn(greens(def), t)).offsetHSL(0, 0.05, jitter);
      return seasonal(out, s, t, true);
    case 'blossom': {
      // Blossom trees are the island's signature: they stay pink all year and only shift a little with the season
      // (lerping toward the foliage green, as summer used to, turns pink into grey).
      out.set(pickIn(blossoms(def), t));
      if (s === 'spring') return out.offsetHSL(0, 0.05, 0.03 + jitter);
      if (s === 'summer') return out.offsetHSL(-0.012, 0.06, -0.02 + jitter);
      if (s === 'autumn') return out.lerp(tmp2.set(pickIn(AUTUMN, t)), 0.16).offsetHSL(0, 0, jitter);
      return out.lerp(tmp2.set('#f6eaf1'), 0.4).offsetHSL(0, 0, jitter);
    }
    case 'tuft': {
      out.set(def.palette.grassAlt).offsetHSL(0, 0.05, -0.08 + jitter);
      if (s === 'autumn') out.lerp(tmp2.set('#d8b45a'), 0.4);
      if (s === 'winter' && !alwaysSnow) out.lerp(tmp2.set('#e6eee9'), 0.35);
      return out;
    }
    case 'flower': {
      const base = pickIn([...flowers, def.palette.accent], t);
      out.set(base);
      if (s === 'winter' && !alwaysSnow) out.lerp(tmp2.set('#eef3ff'), 0.45);
      return out;
    }
    case 'rock':
    case 'hoodoo':
      return out.set(def.palette.rock).offsetHSL(0, 0, jitter * 1.2);
    case 'mushroom':
      return out.set(crystalBiome ? pickIn(def.palette.foliage, t) : t < 0.7 ? '#e76f6f' : def.palette.accent);
    case 'cactus':
      return out.set(t < 0.5 ? '#6fae6a' : '#7fbf75').offsetHSL(0, 0, jitter);
    case 'crystal':
    case 'shard':
      return out.set(pickIn(def.biome === 'snow' ? ['#c3e3ea', '#e0f4ff', '#c3b1e1'] : def.palette.foliage, t));
    case 'shell':
      return out.set(pickIn(['#ffd6e0', '#fff1d6', '#e0f0ff', '#ffe0c2', '#f7c6e8'], t));
    case 'succulent':
      return out.set(t < 0.5 ? '#8fbf8a' : '#a6c46b').offsetHSL(0, 0, jitter);
    default:
      return out.set('#ffffff');
  }
}
