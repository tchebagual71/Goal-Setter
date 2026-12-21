/**
 * The eight island music moods. Each is a small recipe the generative composer plays forever with variation.
 */
import type { IslandDef } from '../../core/types';
import type { MoodSpec } from './theory';

export type MusicMood = IslandDef['musicMood'];

export const MOODS: Record<MusicMood, MoodSpec> = {
  /** Sprout Cove: light, airy, plucky — a first sunny morning. */
  breezy: {
    root: 77, // F5
    scale: 'major',
    bpm: 92,
    beatsPerBar: 4,
    swing: 0.14,
    progressions: [
      [0, 4, 5, 3],
      [0, 3, 4, 0],
      [3, 4, 2, 5]
    ],
    lead: 'pluck',
    chord: 'epiano',
    chordStyle: 'arp',
    sevenths: false,
    bass: true,
    pad: false,
    perc: 'shaker',
    density: 0.7,
    pentatonic: true,
    level: 1.08
  },
  /** Blossom Key: bouncy marimba orchard. */
  sunny: {
    root: 79, // G5
    scale: 'major',
    bpm: 104,
    beatsPerBar: 4,
    swing: 0.08,
    progressions: [
      [0, 3, 4, 3],
      [0, 5, 3, 4],
      [3, 0, 4, 0]
    ],
    lead: 'marimba',
    chord: 'pluck',
    chordStyle: 'strum',
    sevenths: false,
    bass: true,
    pad: false,
    perc: 'softKit',
    density: 0.8,
    pentatonic: true,
    level: 1.07
  },
  /** Pebble Shoals: laid-back e-piano by the tide pools. */
  mellow: {
    root: 74, // D5
    scale: 'mixolydian',
    bpm: 80,
    beatsPerBar: 4,
    swing: 0.22,
    progressions: [
      [0, 3, 0, 6],
      [0, 6, 3, 3],
      [5, 3, 0, 0]
    ],
    lead: 'epiano',
    chord: 'pad',
    chordStyle: 'block',
    sevenths: true,
    bass: true,
    pad: false,
    perc: 'brush',
    density: 0.55,
    pentatonic: true,
    level: 1.24,
    leads: { dawn: 'musicbox', dusk: 'kalimba' }
  },
  /** Mossy Hollow: hushed kalimba in dorian, no drums. */
  mysterious: {
    root: 69, // A4
    scale: 'dorian',
    bpm: 72,
    beatsPerBar: 4,
    swing: 0,
    progressions: [
      [0, 3, 0, 6],
      [0, 2, 3, 6],
      [5, 3, 0, 0]
    ],
    lead: 'kalimba',
    chord: 'pad',
    chordStyle: 'block',
    sevenths: true,
    bass: true,
    pad: true,
    perc: 'none',
    density: 0.45,
    pentatonic: false,
    level: 1.23
  },
  /** Lantern Bay: cheerful harbor festival with a flute-ish lead. */
  festive: {
    root: 72, // C5
    scale: 'major',
    bpm: 116,
    beatsPerBar: 4,
    swing: 0.1,
    progressions: [
      [0, 3, 4, 0],
      [0, 5, 1, 4],
      [3, 4, 0, 5]
    ],
    lead: 'flute',
    chord: 'pluck',
    chordStyle: 'strum',
    sevenths: false,
    bass: true,
    pad: false,
    perc: 'softKit',
    density: 0.85,
    pentatonic: false,
    level: 1.1
  },
  /** Frostberry Isle: a slow music-box waltz. */
  snowy: {
    root: 75, // Eb5
    scale: 'major',
    bpm: 72,
    beatsPerBar: 3,
    swing: 0,
    progressions: [
      [0, 3, 4, 0],
      [0, 5, 3, 4],
      [5, 3, 1, 4]
    ],
    lead: 'musicbox',
    chord: 'epiano',
    chordStyle: 'arp',
    sevenths: false,
    bass: true,
    pad: true,
    perc: 'none',
    density: 0.6,
    pentatonic: true,
    level: 1.22
  },
  /** Ember Mesa: warm, swung guitar-like plucks under a desert sun. */
  warm: {
    root: 76, // E5
    scale: 'mixolydian',
    bpm: 88,
    beatsPerBar: 4,
    swing: 0.26,
    progressions: [
      [0, 6, 3, 0],
      [0, 3, 6, 3],
      [4, 3, 0, 6]
    ],
    lead: 'pluck',
    chord: 'pluck',
    chordStyle: 'strum',
    sevenths: false,
    bass: true,
    pad: false,
    perc: 'shaker',
    density: 0.65,
    pentatonic: true,
    level: 1.05,
    motifSalt: 1
  },
  /** Starfall Atoll: floating lydian bells and pads. */
  dreamy: {
    root: 70, // Bb4
    scale: 'lydian',
    bpm: 66,
    beatsPerBar: 4,
    swing: 0,
    progressions: [
      [0, 1, 0, 4],
      [0, 1, 5, 4],
      [3, 1, 0, 0]
    ],
    lead: 'bell',
    chord: 'epiano',
    chordStyle: 'arp',
    sevenths: true,
    bass: false,
    pad: true,
    perc: 'none',
    density: 0.45,
    pentatonic: false,
    level: 1.32
  }
};

export const MOOD_NAMES = Object.keys(MOODS) as MusicMood[];
