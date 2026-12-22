/**
 * The combo tune. Every task finished today plays the next note of one melody, in the key of the island's
 * music, so chaining tasks literally plays a tune and the next note is always worth hearing.
 *
 * The melody is a ladder over the key's pentatonic scale (every note sits well over whatever the island
 * music is doing): up two steps, back one, up again, a leap to finish, then a short riff that repeats for
 * very long days. The step is the day's task count, which comes from the completion record, so an undone
 * task gives its note back and doing it again plays the same note.
 */
import { SCALES, type ScaleName } from '../audio/theory';
import type { Rung } from './ladder';

export interface Key {
  /** Tonic at the melody octave (MIDI), as in MoodSpec.root. */
  root: number;
  scale: ScaleName;
}

/** Scale degrees of the pentatonic subset: major pentatonic for the bright scales, minor for the dark ones. */
const PENTATONIC: Record<ScaleName, readonly number[]> = {
  major: [0, 1, 2, 4, 5],
  lydian: [0, 1, 2, 4, 5],
  mixolydian: [0, 1, 2, 4, 5],
  dorian: [0, 2, 3, 4, 6],
  minor: [0, 2, 3, 4, 6]
};

/** Pentatonic steps of the tune, one per task of the day. */
export const COMBO_CONTOUR = [0, 1, 2, 1, 2, 3, 4, 3, 4, 5, 6, 5, 7, 6, 8, 10] as const;
/** Steps past the end of the tune repeat its last bar. */
const RIFF_FROM = 12;

/** Pentatonic step (may be negative) to MIDI. Step 0 is the tonic one octave below the melody octave. */
export function pentatonicMidi(key: Key, step: number): number {
  const set = PENTATONIC[key.scale];
  const n = set.length;
  const oct = Math.floor(step / n);
  const idx = ((step % n) + n) % n;
  return key.root - 12 + oct * 12 + SCALES[key.scale][set[idx]];
}

/** Pitch classes (0..11) of the key's pentatonic scale. */
export function pentatonicClasses(key: Key): number[] {
  return PENTATONIC[key.scale].map((d) => (((key.root + SCALES[key.scale][d]) % 12) + 12) % 12);
}

/** Which pentatonic step the Nth task of the day lands on (n is 0-based). */
export function comboStep(n: number): number {
  const i = Math.max(0, Math.floor(n));
  if (i < COMBO_CONTOUR.length) return COMBO_CONTOUR[i];
  return COMBO_CONTOUR[RIFF_FROM + ((i - COMBO_CONTOUR.length) % (COMBO_CONTOUR.length - RIFF_FROM))];
}

/** The melody note of the Nth task of the day (0-based). */
export function comboMidi(key: Key, n: number): number {
  return pentatonicMidi(key, comboStep(n));
}

export type FigureRole = 'grace' | 'main' | 'echo' | 'harmony' | 'bass' | 'shimmer';

export interface FigureNote {
  midi: number;
  /** Seconds after the sting starts. */
  at: number;
  dur: number;
  /** 0..1 */
  vel: number;
  role: FigureRole;
}

/**
 * The notes of one completion's sting. Every rung ends on the same melody note (so the tune is the same
 * whatever the task sizes were) and dresses it more richly the higher the rung:
 *   tick  — the note alone, soft
 *   pop   — a pickup from the previous note of the tune, the note, a soft harmony under it
 *   burst — the same, answered by a rising echo
 *   big and above — a run up to the note, then the note held as a shimmering chord over a bass tonic
 */
export function comboFigure(key: Key, n: number, rung: Rung): FigureNote[] {
  const step = comboStep(n);
  const main = pentatonicMidi(key, step);
  const pickup = pentatonicMidi(key, n > 0 ? comboStep(n - 1) : step - 1);
  const notes: FigureNote[] = [];
  if (rung === 'tick') {
    notes.push({ midi: main, at: 0, dur: 0.3, vel: 0.55, role: 'main' });
    return notes;
  }
  const grand = rung === 'big' || rung === 'milestone' || rung === 'spectacle';
  if (grand) {
    const run = [step - 3, step - 2, step - 1];
    run.forEach((s, i) => notes.push({ midi: pentatonicMidi(key, s), at: i * 0.055, dur: 0.22, vel: 0.5 + i * 0.08, role: 'grace' }));
    const at = run.length * 0.055;
    notes.push({ midi: main, at, dur: 0.95, vel: 1, role: 'main' });
    notes.push({ midi: pentatonicMidi(key, step + 2), at: at + 0.02, dur: 1.1, vel: 0.5, role: 'shimmer' });
    notes.push({ midi: pentatonicMidi(key, step + 4), at: at + 0.04, dur: 1.1, vel: 0.42, role: 'shimmer' });
    notes.push({ midi: pentatonicMidi(key, step - 2), at, dur: 0.8, vel: 0.5, role: 'harmony' });
    notes.push({ midi: key.root - 24, at, dur: 0.7, vel: 0.8, role: 'bass' });
    return notes;
  }
  notes.push({ midi: pickup, at: 0, dur: 0.14, vel: 0.5, role: 'grace' });
  notes.push({ midi: main, at: 0.07, dur: 0.6, vel: 1, role: 'main' });
  notes.push({ midi: pentatonicMidi(key, step - 2), at: 0.07, dur: 0.45, vel: 0.4, role: 'harmony' });
  if (rung === 'burst') {
    notes.push({ midi: pentatonicMidi(key, step + 2), at: 0.17, dur: 0.4, vel: 0.6, role: 'echo' });
    notes.push({ midi: pentatonicMidi(key, step + 4), at: 0.26, dur: 0.55, vel: 0.55, role: 'echo' });
  }
  return notes;
}

/**
 * Semitones that move a sound written in C into the key, folded to the nearest octave. Fanfares are in a
 * major key, so a minor island gets its relative major (and a dorian one the major scale it is a mode of).
 */
export function keyShift(key: Key): number {
  const tonic = key.scale === 'minor' ? key.root + 3 : key.scale === 'dorian' ? key.root - 2 : key.root;
  const up = (((tonic - 72) % 12) + 12) % 12;
  return up > 6 ? up - 12 : up;
}
