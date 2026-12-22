/**
 * The "Living Chart" grade (docs/GDD.md §8.1), as pure data and math: each island's ink, haze, mist and weather
 * mood, and how they combine with the hour's light into the numbers the shaders read. No three.js here, so all
 * of it is unit-tested.
 */
import type { Biome, Season } from '../core/types';
import { lerpHex, type LightingState } from './lighting';

export type MoodKind = 'seeds' | 'petals' | 'spray' | 'spores' | 'lanterns' | 'snow' | 'embers' | 'stardust' | 'leaves';

export interface Atmosphere {
  /** The island's ink: every shadow, rim and edge on the island leans toward this hue. Never grey, never black. */
  ink: string;
  /** Daytime haze tint (aerial perspective toward the top of the frame). */
  haze: string;
  /** 0..1 low-lying mist: how much the far ground sinks into the haze while treetops stay clear. */
  mist: number;
  /** 0..1 strength of drifting cloud shadows. */
  cloud: number;
  /** What drifts in the air here in the mild seasons. */
  mood: MoodKind;
  /** Colour of the island's night lights (lanterns, windows), so each island glows in its own key. */
  glow: string;
  /**
   * The land itself: four sheets of cut paper stacked from the shore inward (contour layers, like the height
   * tints of a chart). The most visible thing that says which island this is.
   */
  layers: readonly [string, string, string, string];
}

export const ATMOSPHERES: Record<Biome, Atmosphere> = {
  meadow: { ink: '#2f5f8f', haze: '#dff3ee', mist: 0.06, cloud: 0.55, mood: 'seeds', glow: '#ffcf7a', layers: ['#5cb868', '#77c862', '#94d463', '#b3dd6c'] },
  orchard: { ink: '#8a3f7c', haze: '#ffe9ef', mist: 0.05, cloud: 0.45, mood: 'petals', glow: '#ffc48f', layers: ['#86cc7a', '#b4d88a', '#f2c6cf', '#f7b0c6'] },
  beach: { ink: '#1f6f86', haze: '#e6f8fb', mist: 0.02, cloud: 0.35, mood: 'spray', glow: '#ffd08a', layers: ['#f1dba2', '#dcdc98', '#b6d98b', '#94cf88'] },
  forest: { ink: '#23506b', haze: '#d2ead8', mist: 0.42, cloud: 0.7, mood: 'spores', glow: '#ffb86b', layers: ['#2f7d5f', '#3d905b', '#54a15a', '#76b05c'] },
  harbor: { ink: '#2b3f8c', haze: '#e3eefb', mist: 0.08, cloud: 0.45, mood: 'lanterns', glow: '#ffb45c', layers: ['#559f94', '#6cb291', '#8cc28c', '#b7cf90'] },
  snow: { ink: '#4a64b8', haze: '#eef4ff', mist: 0.22, cloud: 0.4, mood: 'snow', glow: '#ffd9a0', layers: ['#c3d7f4', '#d6e5fa', '#e8f1fd', '#fbfdff'] },
  mesa: { ink: '#8c3a5a', haze: '#ffe3c9', mist: 0.03, cloud: 0.3, mood: 'embers', glow: '#ff9f5a', layers: ['#c25d42', '#d97a49', '#e99855', '#f2b768'] },
  crystal: { ink: '#4b3aa8', haze: '#e9e1ff', mist: 0.16, cloud: 0.35, mood: 'stardust', glow: '#bfa8ff', layers: ['#786bcb', '#9282dc', '#ad98e8', '#cbb0f0'] }
};

/** Inland distance (metres from the sand line) where the second, third and fourth paper layer begin. */
export const LAYER_EDGES: readonly [number, number, number] = [2.6, 6, 10.5];

/** Winter's own sheets, blue in the hollows and white on top. */
const SNOW_PAPER = ['#c9d9ef', '#dbe7f6', '#eaf2fb', '#fafcff'];

/** The island's four land layers; under winter snow they pale but keep their steps, so the contours still read. */
export function landLayers(biome: Biome, snowy: boolean): string[] {
  const winter = snowy && biome !== 'snow';
  return ATMOSPHERES[biome].layers.map((c, i) => (winter ? lerpHex(c, SNOW_PAPER[i], 0.72) : c));
}

/* ---------------- colour helpers (sRGB hex → linear) ---------------- */

export type Rgb = [number, number, number];

export function hexToLinear(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }) as Rgb;
}

export const luminance = (c: Rgb): number => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;

/**
 * An ink colour as a multiplier for shaded surfaces: the ink's hue at a fixed brightness (`value`), so a dark
 * ink does not crush the shade and a pale one still tints it. Each channel stays within [0.45, 1.12]: shade
 * can lean a little brighter in the ink's own channel, never to black in the others.
 */
export function inkMultiplier(hex: string, value = 0.76): Rgb {
  const c = hexToLinear(hex);
  // Work on a softened colour so strongly saturated inks do not zero a channel.
  const soft: Rgb = [c[0] * 0.75 + 0.06, c[1] * 0.75 + 0.06, c[2] * 0.75 + 0.06];
  const k = value / luminance(soft);
  return soft.map((v) => Math.min(1.12, Math.max(0.45, v * k))) as Rgb;
}

/* ---------------- the grade for one moment ---------------- */

export interface Grade {
  /** Shade multiplier (linear rgb). */
  ink: Rgb;
  /** Relative light level where ink is full / gone, its strength, and the soft world rim strength. */
  inkLo: number;
  inkHi: number;
  inkAmount: number;
  rim: number;
  hazeColor: string;
  /** Most haze at the far end of the view (0..1) and extra low mist. */
  haze: number;
  mist: number;
  cloud: number;
  vignette: number;
  /** Engraver's hatching inside the shade (0 on the low tier and indoors). */
  hatch: number;
}

/** Inks of the hour: what the island's own ink is pulled toward at dawn, dusk and night. */
const DAWN_INK = '#7a5fb4';
const DUSK_INK = '#6b3a8f';
const NIGHT_INK = '#2a2c8a';

/** 0..1 "how much dawn/dusk": peaks where night is about 0.4, zero at noon and deep night. */
export function twilight(night: number): number {
  const t = 1 - Math.abs(night - 0.4) / 0.4;
  return Math.max(0, Math.min(1, t));
}

/**
 * Combine an island's atmosphere with the light of the hour. `dusk` says which twilight it is (dawn leans
 * lilac, dusk plum). Deterministic and continuous in `night`, so the grade never pops.
 */
export function gradeFor(atmo: Atmosphere, light: LightingState, opts: { dusk?: boolean; indoors?: boolean; detail?: number } = {}): Grade {
  const n = light.night;
  const tw = twilight(n);
  const deep = Math.max(0, (n - 0.45) / 0.55);
  let inkHex = lerpHex(atmo.ink, opts.dusk ? DUSK_INK : DAWN_INK, tw * 0.55);
  inkHex = lerpHex(inkHex, NIGHT_INK, deep * 0.7);

  // Light levels relative to albedo: a face turned to the sun, and one in the darkest toon band.
  const sun = luminance(hexToLinear(light.sunColor)) * (light.sunIntensity / Math.PI);
  const sky = luminance(hexToLinear(light.hemiSky)) * (light.hemiIntensity / Math.PI);
  const ground = luminance(hexToLinear(light.hemiGround)) * (light.hemiIntensity / Math.PI);
  const lit = sun + sky;
  const shade = sun * 0.47 + (sky + ground) * 0.5;
  const span = Math.max(0.02, lit - shade);
  const detail = opts.detail ?? 1;

  if (opts.indoors) {
    return {
      ink: inkMultiplier(lerpHex('#7a4a5a', NIGHT_INK, n * 0.35), 0.8),
      inkLo: shade + span * 0.1,
      inkHi: shade + span * 0.8,
      inkAmount: 0.7,
      rim: 0.3,
      hazeColor: light.sky,
      haze: 0,
      mist: 0,
      cloud: 0,
      vignette: 0.5 * detail,
      hatch: 0
    };
  }
  return {
    ink: inkMultiplier(inkHex, 0.76 - deep * 0.06),
    inkLo: shade + span * 0.12,
    inkHi: shade + span * 0.82,
    inkAmount: 0.9,
    rim: 0.42,
    hazeColor: lerpHex(lerpHex(atmo.haze, light.sky, 0.25 + tw * 0.55), light.sky, deep * 0.85),
    haze: (0.3 + tw * 0.2 + deep * 0.12) * (0.4 + 0.6 * detail),
    mist: (atmo.mist + tw * 0.2 + deep * 0.06) * detail,
    cloud: atmo.cloud * (1 - deep * 0.55) * detail,
    vignette: (0.34 + deep * 0.22) * detail,
    hatch: (0.2 - deep * 0.06) * detail
  };
}

/* ---------------- weather moods ---------------- */

export interface Mood {
  kind: MoodKind;
  /** Colours the particles pick from. */
  colors: string[];
  /** Share of the particle budget in use (0..1). */
  density: number;
  /** Metres per second: positive falls, negative rises. */
  fall: number;
  /** Sideways drift (m/s) and wobble radius (m). */
  drift: number;
  wobble: number;
  /** Tumbling speed (flat flakes) — 0 for round motes. */
  spin: number;
  /** Particle size multiplier. */
  size: number;
  /** Emissive glow 0..1 (embers, stardust, lantern lights, snow sparkle). */
  glow: number;
  /** Flat flake (petal, leaf) or round mote. */
  shape: 'flake' | 'mote';
  /** 0 = by day and night alike, 1 = only as night falls (floating lantern lights). */
  nightOnly: number;
}

const MOODS: Record<MoodKind, Mood> = {
  seeds: { kind: 'seeds', colors: ['#ffffff', '#fffbe0', '#f4ffe0'], density: 0.3, fall: 0.1, drift: 0.55, wobble: 0.9, spin: 0, size: 0.75, glow: 0.3, shape: 'mote', nightOnly: 0 },
  petals: { kind: 'petals', colors: ['#ffc2d6', '#ffd6e4', '#ffffff', '#f9a8c8'], density: 0.75, fall: 0.42, drift: 0.5, wobble: 0.8, spin: 1.6, size: 1, glow: 0, shape: 'flake', nightOnly: 0 },
  spray: { kind: 'spray', colors: ['#ffffff', '#e6fbff', '#fff6d8'], density: 0.22, fall: -0.06, drift: 0.8, wobble: 0.5, spin: 0, size: 0.6, glow: 0.45, shape: 'mote', nightOnly: 0 },
  spores: { kind: 'spores', colors: ['#f4ffd0', '#d8ffd8', '#fff2c0'], density: 0.5, fall: -0.07, drift: 0.16, wobble: 1.1, spin: 0, size: 0.8, glow: 0.6, shape: 'mote', nightOnly: 0 },
  lanterns: { kind: 'lanterns', colors: ['#ffd27a', '#ffb45c', '#ff9a6a', '#ffe6a6'], density: 0.3, fall: -0.16, drift: 0.2, wobble: 0.7, spin: 0, size: 1.5, glow: 1, shape: 'mote', nightOnly: 1 },
  snow: { kind: 'snow', colors: ['#ffffff', '#f2f7ff'], density: 1, fall: 0.7, drift: 0.35, wobble: 0.8, spin: 0, size: 1, glow: 0.35, shape: 'mote', nightOnly: 0 },
  embers: { kind: 'embers', colors: ['#ffb45c', '#ff8a4a', '#ffd27a', '#ff6f4a'], density: 0.4, fall: -0.38, drift: 0.3, wobble: 0.6, spin: 0, size: 0.7, glow: 1, shape: 'mote', nightOnly: 0 },
  stardust: { kind: 'stardust', colors: ['#fff3b0', '#d9ccff', '#b8ecff', '#ffffff'], density: 0.55, fall: -0.1, drift: 0.1, wobble: 0.9, spin: 0, size: 0.9, glow: 1, shape: 'mote', nightOnly: 0 },
  leaves: { kind: 'leaves', colors: ['#e9a23b', '#e2703a', '#d9534f', '#f2c14e'], density: 0.6, fall: 0.5, drift: 0.6, wobble: 0.8, spin: 1.9, size: 1.2, glow: 0, shape: 'flake', nightOnly: 0 }
};

/**
 * What drifts in the air: each island has its own mood, and the season still has a say. Winter brings snow to
 * the temperate islands, autumn brings falling leaves to the leafy ones, spring adds petals to the meadow.
 * The snow island always snows; the mesa and the atoll keep their embers and stardust all year.
 */
export function moodFor(biome: Biome, season: Season): Mood {
  if (biome === 'snow') return MOODS.snow;
  if (biome === 'mesa' || biome === 'crystal') return MOODS[ATMOSPHERES[biome].mood];
  if (season === 'winter') return MOODS.snow;
  if (season === 'autumn' && (biome === 'meadow' || biome === 'forest' || biome === 'orchard')) return MOODS.leaves;
  if (season === 'spring' && biome === 'meadow') return MOODS.petals;
  return MOODS[ATMOSPHERES[biome].mood];
}
