/**
 * Every loudness decision in one place. Values were set by offline rendering (see measure/README.md):
 * at the default volume settings music sits near -19 LUFS, everyday sounds peak clearly above it,
 * celebration fanfares are the loudest thing in the game, and the limiter only catches rare pile-ups.
 */
import type { SfxName } from '../../core/events';
import type { Instrument, Voice } from './theory';

/** Bus gains at a volume setting of 1. The volume sliders stay plain linear multipliers of these. */
export const MIX = { master: 0.9, music: 1, sfx: 1, voice: 0.9 } as const;

/** Bus compressor: gentle glue that only moves when a fanfare lands on top of the music. */
export const BUS_COMPRESSOR = { threshold: -10, knee: 6, ratio: 2.5, attack: 0.008, release: 0.2 } as const;
/** Safety limiter. */
export const LIMITER = { threshold: -3, knee: 0, ratio: 20, attack: 0.001, release: 0.08 } as const;
/**
 * Final soft clipper: linear below `knee`, never above `ceiling`. The ceiling is -1.5 dBFS on samples,
 * which leaves half a dB for inter-sample overshoot so true peaks stay under -1 dBFS.
 */
export const CEILING = { knee: 0.66, ceiling: 0.841 } as const;
/** High-pass corner of the DC blocker in front of the dynamics. */
export const DC_BLOCK_HZ = 24;

/** Transfer curve of the final soft clipper for inputs in [-1, 1]. */
export function softClip(x: number): number {
  const a = Math.abs(x);
  if (a <= CEILING.knee) return x;
  const room = CEILING.ceiling - CEILING.knee;
  return Math.sign(x) * (CEILING.knee + room * Math.tanh((a - CEILING.knee) / room));
}

export function softClipCurve(points = 2049): Float32Array {
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i++) curve[i] = softClip((i / (points - 1)) * 2 - 1);
  return curve;
}

export const MUSIC_MIX: {
  voice: Record<Voice, number>;
  instrument: Record<Instrument, number>;
  /** Trim for sustained block chords played on the e-piano (several long notes at once). */
  heldChord: number;
  /** Trim for strummed chords (three or four plucks landing almost together). */
  strumChord: number;
  /** Music level while a dialogue or celebration ducks it. */
  duck: number;
  /** Music level indoors. */
  interiorLevel: number;
} = {
  voice: { lead: 6.2, chord: 7, pad: 4.5, bass: 3.4, perc: 3.6 },
  instrument: { epiano: 0.8, pluck: 1.12, marimba: 0.72, bell: 1.12, kalimba: 1.05, flute: 0.63, pad: 1, musicbox: 1.05 },
  heldChord: 0.4,
  strumChord: 0.7,
  duck: 0.35,
  interiorLevel: 0.8
};

export type SfxTier = 'ambient' | 'ui' | 'world' | 'reward' | 'fanfare';

/** Which loudness tier each sound belongs to (quietest to loudest). */
export const SFX_TIER: Record<SfxName, SfxTier> = {
  footstep: 'ambient',
  whoosh: 'ambient',
  tap: 'ui',
  toggle: 'ui',
  pop: 'ui',
  open: 'ui',
  close: 'ui',
  undo: 'ui',
  error: 'ui',
  coin: 'ui',
  equip: 'ui',
  add: 'world',
  pickup: 'world',
  place: 'world',
  splash: 'world',
  chime: 'world',
  travel: 'world',
  questOffer: 'world',
  star: 'reward',
  drop: 'reward',
  purchase: 'reward',
  gift: 'reward',
  questComplete: 'reward',
  complete: 'fanfare',
  rareDrop: 'fanfare',
  levelUp: 'fanfare',
  unlock: 'fanfare'
};

/** Per-sound gain trims that bring each recipe to its tier's level. */
export const SFX_TRIM: Record<SfxName, number> = {
  tap: 1.36,
  open: 1.47,
  close: 1.74,
  toggle: 2.04,
  add: 1.82,
  complete: 2.43,
  undo: 1.91,
  coin: 2.63,
  star: 4.37,
  drop: 2.69,
  rareDrop: 3.35,
  levelUp: 2.35,
  unlock: 3.13,
  purchase: 2.95,
  error: 3.24,
  footstep: 3.02,
  splash: 4.78,
  gift: 3.24,
  questOffer: 1.43,
  questComplete: 2,
  equip: 2.72,
  place: 1.8,
  pickup: 2.34,
  travel: 3.59,
  chime: 3.43,
  pop: 1.53,
  whoosh: 4.27
};

/**
 * Gain trims for the reward stings (audio/stings.ts). Same tiers as the effects above: the press tick and the
 * payout ticks sit with the ui sounds, flourishes with the rewards, and the combo sting is a fanfare whose
 * own rung decides how much of it there is.
 */
export const STING_TRIM = {
  check: 1.5,
  combo: 2.2,
  coinTick: 2.75,
  starTick: 3.2,
  xpTick: 2.8,
  firstToday: 2.6,
  dayClear: 2.6,
  streak: 2.6,
  suspense: 2.4
} as const;

/** Gain trim for villager babble. */
export const BABBLE_TRIM = 1;
