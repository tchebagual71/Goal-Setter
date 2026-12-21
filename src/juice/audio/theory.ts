/**
 * Pure music-theory helpers + the generative phrase composer. No Web Audio here so it is unit-testable.
 */
import type { Rng } from '../../core/rng';

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 8, 10]
} as const;
export type ScaleName = keyof typeof SCALES;

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Scale degree (0-based, may be negative or > 6) to MIDI note, wrapping octaves. */
export function degreeToMidi(rootMidi: number, scale: ScaleName, degree: number): number {
  const steps = SCALES[scale];
  const n = steps.length;
  const oct = Math.floor(degree / n);
  const idx = ((degree % n) + n) % n;
  return rootMidi + oct * 12 + steps[idx];
}

/** Chord built in thirds on a scale degree, as MIDI notes. */
export function chordMidi(rootMidi: number, scale: ScaleName, degree: number, size: 3 | 4 = 3): number[] {
  const out: number[] = [];
  for (let i = 0; i < size; i++) out.push(degreeToMidi(rootMidi, scale, degree + i * 2));
  return out;
}

/** All MIDI notes of a scale between lo and hi (inclusive). */
export function scaleRange(rootMidi: number, scale: ScaleName, lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let d = -21; d <= 35; d++) {
    const m = degreeToMidi(rootMidi, scale, d);
    if (m >= lo && m <= hi) out.push(m);
  }
  return out;
}

export type Instrument = 'epiano' | 'pluck' | 'marimba' | 'bell' | 'kalimba' | 'flute' | 'pad' | 'musicbox';
export type PercStyle = 'none' | 'shaker' | 'softKit' | 'brush';
export type ChordStyle = 'block' | 'arp' | 'strum';

export interface MoodSpec {
  /** Tonic at the melody octave (MIDI). */
  root: number;
  scale: ScaleName;
  bpm: number;
  beatsPerBar: 3 | 4;
  /** 0..0.3: delay of off-beat eighths as a fraction of a beat. */
  swing: number;
  /** Candidate progressions (scale degrees, one chord per bar). Each is 4 bars. */
  progressions: number[][];
  lead: Instrument;
  chord: Instrument;
  chordStyle: ChordStyle;
  sevenths: boolean;
  bass: boolean;
  pad: boolean;
  perc: PercStyle;
  /** 0..1 melody density. */
  density: number;
  /** Melody keeps to the pentatonic subset of the scale (sweeter). */
  pentatonic: boolean;
  /** Overall mood loudness trim. */
  level: number;
}

export type Voice = 'lead' | 'chord' | 'bass' | 'pad' | 'perc';
export type PercHit = 'kick' | 'shaker' | 'rim' | 'brush';

export interface NoteEvent {
  /** Start in beats from the phrase start. */
  beat: number;
  /** Length in beats. */
  dur: number;
  voice: Voice;
  midi: number;
  vel: number;
  perc?: PercHit;
}

export interface Phrase {
  bars: number;
  beats: number;
  events: NoteEvent[];
  progression: number[];
}

/** Cozy one-bar rhythms in eighth-note units (each sums to 8 for 4/4, 6 for 3/4). Negative = rest. */
const RHYTHMS_4: number[][] = [
  [2, 1, 1, 2, 2],
  [1, 1, 2, 1, 1, 2],
  [3, 1, 2, 2],
  [2, 2, 1, 1, 2],
  [1, 1, 1, 1, 4],
  [2, -1, 1, 2, 2],
  [3, 3, 2],
  [2, 1, 1, 1, 1, 2]
];
const RHYTHMS_3: number[][] = [
  [2, 1, 1, 2],
  [2, 2, 2],
  [3, 1, 2],
  [1, 1, 2, 2],
  [4, 2],
  [2, -1, 1, 2]
];

const PENTA_DEGREES = new Set([0, 1, 2, 4, 5]);

function isAllowed(degree: number, spec: MoodSpec): boolean {
  if (!spec.pentatonic) return true;
  return PENTA_DEGREES.has(((degree % 7) + 7) % 7);
}

function nearestChordTone(degree: number, chordRoot: number): number {
  let best = degree;
  let bestDist = Infinity;
  for (let d = degree - 3; d <= degree + 3; d++) {
    const rel = (((d - chordRoot) % 7) + 7) % 7;
    if (rel === 0 || rel === 2 || rel === 4) {
      const dist = Math.abs(d - degree);
      if (dist < bestDist) {
        best = d;
        bestDist = dist;
      }
    }
  }
  return best;
}

interface Motif {
  rhythm: number[];
  /** Melodic step per note (scale degrees). */
  steps: number[];
}

function makeMotif(rng: Rng, beatsPerBar: 3 | 4): Motif {
  const pool = beatsPerBar === 3 ? RHYTHMS_3 : RHYTHMS_4;
  const rhythm = pool[Math.floor(rng() * pool.length)];
  const steps = rhythm.map(() => {
    const r = rng();
    if (r < 0.35) return 1;
    if (r < 0.7) return -1;
    if (r < 0.82) return 2;
    if (r < 0.94) return -2;
    return 0;
  });
  return { rhythm, steps };
}

function varyMotif(m: Motif, rng: Rng): Motif {
  const steps = m.steps.map((s) => (rng() < 0.3 ? -s : s));
  const rhythm = rng() < 0.35 ? m.rhythm.map((r) => r) : m.rhythm;
  if (rhythm !== m.rhythm && rhythm.length > 2) {
    // swap two neighbouring durations for a lightly displaced variant
    const i = Math.floor(rng() * (rhythm.length - 1));
    const a = rhythm[i];
    rhythm[i] = rhythm[i + 1];
    rhythm[i + 1] = a;
  }
  return { rhythm, steps };
}

export interface ComposeOpts {
  bars?: 4 | 8;
  night?: boolean;
  /** Phrase counter: shapes the A/A'/B form and the progression choice. */
  index?: number;
}

/** Compose one phrase. Deterministic for a given rng sequence. */
export function composePhrase(spec: MoodSpec, rng: Rng, opts: ComposeOpts = {}): Phrase {
  const bars = opts.bars ?? 4;
  const night = !!opts.night;
  const bpb = spec.beatsPerBar;
  const index = opts.index ?? 0;
  const prog4 = spec.progressions[(index + Math.floor(rng() * spec.progressions.length)) % spec.progressions.length];
  const progression: number[] = [];
  for (let b = 0; b < bars; b++) progression.push(prog4[b % prog4.length]);

  const events: NoteEvent[] = [];
  const chordRoot = spec.root - 12;
  const bassRoot = spec.root - 24;
  const density = night ? spec.density * 0.55 : spec.density;

  const motifA = makeMotif(rng, bpb);
  const motifB = makeMotif(rng, bpb);
  let degree = [0, 2, 4][Math.floor(rng() * 3)];

  for (let bar = 0; bar < bars; bar++) {
    const barStart = bar * bpb;
    const chordDeg = progression[bar];
    const last = bar === bars - 1;

    /* ---- melody ---- */
    const form = bar % 4;
    const motif = form === 2 ? motifB : form === 3 ? varyMotif(motifA, rng) : bar >= 4 ? varyMotif(motifA, rng) : motifA;
    const restBar = !last && rng() > 0.55 + density * 0.45;
    if (!restBar) {
      let pos = 0;
      motif.rhythm.forEach((len, i) => {
        const eighths = Math.abs(len);
        const beat = barStart + pos / 2;
        pos += eighths;
        if (len < 0) return;
        const strong = (pos - eighths) % 4 === 0;
        if (!strong && rng() > density + 0.15) return;
        if (night && !strong && rng() < 0.5) return;
        degree += motif.steps[i];
        if (degree > 9) degree -= 2;
        if (degree < -2) degree += 2;
        let d = strong ? nearestChordTone(degree, chordDeg) : degree;
        if (!isAllowed(d, spec)) d += rng() < 0.5 ? 1 : -1;
        if (!isAllowed(d, spec)) d = nearestChordTone(d, chordDeg);
        degree = d;
        events.push({ beat, dur: (eighths / 2) * (night ? 1.2 : 0.95), voice: 'lead', midi: degreeToMidi(spec.root, spec.scale, d), vel: strong ? 0.9 : 0.7 });
      });
    }
    if (last) {
      // resolve: land on a chord tone near the tonic on the last strong beat
      const resolve = nearestChordTone(rng() < 0.6 ? 0 : 2, chordDeg);
      events.push({ beat: barStart + (bpb === 4 ? 2 : 1), dur: bpb === 4 ? 2 : 2, voice: 'lead', midi: degreeToMidi(spec.root, spec.scale, resolve), vel: 0.8 });
    }

    /* ---- harmony ---- */
    const chord = chordMidi(chordRoot, spec.scale, chordDeg, spec.sevenths ? 4 : 3);
    if (spec.chordStyle === 'block' || night) {
      for (const m of chord) events.push({ beat: barStart, dur: bpb, voice: 'chord', midi: m, vel: 0.55 });
      if (!night && bpb === 4) for (const m of chord) events.push({ beat: barStart + 2.5, dur: 1.5, voice: 'chord', midi: m, vel: 0.35 });
    } else if (spec.chordStyle === 'arp') {
      const order = [0, 1, 2, chord.length > 3 ? 3 : 1, 2, 1, 0, 2];
      for (let i = 0; i < bpb * 2; i++) {
        events.push({ beat: barStart + i / 2, dur: 1, voice: 'chord', midi: chord[order[i % order.length] % chord.length] + (i === 4 ? 12 : 0), vel: i % 2 === 0 ? 0.55 : 0.4 });
      }
    } else {
      const hits = bpb === 4 ? [0, 1.5, 2, 3.5] : [0, 1, 2];
      for (const h of hits) {
        chord.forEach((m, j) => events.push({ beat: barStart + h + j * 0.03, dur: 0.9, voice: 'chord', midi: m, vel: h === 0 ? 0.55 : 0.38 }));
      }
    }
    if (spec.pad || night) {
      for (const m of chordMidi(chordRoot, spec.scale, chordDeg, 3)) events.push({ beat: barStart, dur: bpb, voice: 'pad', midi: m, vel: 0.5 });
    }
    if (spec.bass) {
      const root = degreeToMidi(bassRoot, spec.scale, chordDeg);
      events.push({ beat: barStart, dur: bpb === 4 ? 1.5 : 2, voice: 'bass', midi: root, vel: 0.8 });
      if (!night && bpb === 4) events.push({ beat: barStart + 2, dur: 1.5, voice: 'bass', midi: degreeToMidi(bassRoot, spec.scale, chordDeg + 4), vel: 0.6 });
    }

    /* ---- percussion ---- */
    if (spec.perc !== 'none' && !night) {
      const steps = bpb * 2;
      for (let i = 0; i < steps; i++) {
        const beat = barStart + i / 2;
        if (spec.perc === 'shaker' || spec.perc === 'softKit') {
          events.push({ beat, dur: 0.25, voice: 'perc', midi: 0, vel: i % 2 === 0 ? 0.5 : 0.8, perc: 'shaker' });
        }
        if (spec.perc === 'softKit') {
          if (i === 0 || (bpb === 4 && i === 5 && rng() < 0.6)) events.push({ beat, dur: 0.5, voice: 'perc', midi: 0, vel: 0.8, perc: 'kick' });
          if (bpb === 4 && (i === 2 || i === 6)) events.push({ beat, dur: 0.25, voice: 'perc', midi: 0, vel: 0.6, perc: 'rim' });
        }
        if (spec.perc === 'brush' && (i === 2 || i === 6)) events.push({ beat, dur: 0.8, voice: 'perc', midi: 0, vel: 0.7, perc: 'brush' });
      }
    }
  }

  events.sort((a, b) => a.beat - b.beat);
  return { bars, beats: bars * bpb, events, progression };
}

/** Swing: delay off-beat eighths. */
export function swingBeat(beat: number, swing: number): number {
  const frac = beat - Math.floor(beat);
  if (Math.abs(frac - 0.5) < 1e-6) return beat + swing * 0.5;
  return beat;
}
