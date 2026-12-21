/**
 * Pure music-theory helpers + the generative composer. No Web Audio here so it is unit-testable.
 *
 * Every island (mood) owns a *signature*: a seeded one-bar hook, a reply and a tail that are fixed for
 * the life of the game. Music is composed section by section (4 bars each) as a pure function of
 * (mood, signature, section index, time-of-day variant): sections state the hook, vary it, answer it,
 * develop it or leave room, following a long form that only repeats in outline. The tune is therefore
 * recognisable per island while the detail keeps changing for hours.
 */
import { hashString, mulberry32, type Rng } from '../../core/rng';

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
  /** Lead instrument per time of day (day defaults to `lead`; see `variantFor` for the other defaults). */
  leads?: Partial<Record<DayPhase, Instrument>>;
  /** Extra salt for the signature seed (lets one island be re-rolled without touching the others). */
  motifSalt?: number;
}

export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';
export const DAY_PHASES: readonly DayPhase[] = ['dawn', 'day', 'dusk', 'night'];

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

export type SectionRole = 'statement' | 'varied' | 'answer' | 'develop' | 'echo' | 'rest';

export interface Phrase {
  bars: number;
  beats: number;
  events: NoteEvent[];
  progression: number[];
  role: SectionRole;
  /** Section index this phrase was composed for. */
  index: number;
  /** Bars (0-based) in which the island hook is played note for note (ignoring octave). */
  hookBars: number[];
}

/* ------------------------------------------------------------------ */
/* Time-of-day variants: same tune, different clothes                  */
/* ------------------------------------------------------------------ */

export interface Variant {
  phase: DayPhase;
  /** Tempo multiplier relative to the mood's bpm. */
  tempoMul: number;
  lead: Instrument;
  /** Register shift of the melody in octaves. */
  leadOctave: -1 | 0;
  /** Note length multiplier of the melody (longer = more legato). */
  leadDurMul: number;
  chordStyle: ChordStyle;
  perc: PercStyle;
  pad: boolean;
  bass: 'full' | 'root' | 'none';
  /** Low-pass cutoff (Hz) for the whole layer; lower is darker. */
  brightness: number;
  /** Loudness trim. */
  level: number;
  /** 0..1 multiplier for ornaments and fills. */
  activity: number;
}

/**
 * Map a mood and a time of day to its arrangement. Only instrumentation, tempo, register and density
 * change; the notes of the island's tune never do.
 */
export function variantFor(spec: MoodSpec, phase: DayPhase): Variant {
  const other = (a: Instrument, b: Instrument): Instrument => (a !== spec.lead ? a : b);
  const bass = spec.bass ? 'full' : 'none';
  switch (phase) {
    case 'dawn':
      return {
        phase,
        tempoMul: 0.93,
        lead: spec.leads?.dawn ?? other('kalimba', 'musicbox'),
        leadOctave: 0,
        leadDurMul: 1.1,
        chordStyle: 'arp',
        perc: 'none',
        pad: true,
        bass: spec.bass ? 'root' : 'none',
        brightness: 9000,
        level: 0.93,
        activity: 0.6
      };
    case 'dusk':
      return {
        phase,
        tempoMul: 0.96,
        lead: spec.leads?.dusk ?? other('epiano', 'flute'),
        leadOctave: 0,
        leadDurMul: 1.05,
        chordStyle: 'block',
        perc: spec.perc === 'softKit' ? 'shaker' : spec.perc === 'shaker' ? 'none' : spec.perc,
        pad: true,
        bass,
        brightness: 6000,
        level: 1.08,
        activity: 0.8
      };
    case 'night':
      return {
        phase,
        tempoMul: 0.86,
        lead: spec.leads?.night ?? other('musicbox', 'bell'),
        leadOctave: spec.root >= 74 ? -1 : 0,
        leadDurMul: 1.25,
        chordStyle: 'block',
        perc: 'none',
        pad: true,
        bass: spec.bass ? 'root' : 'none',
        brightness: 3200,
        level: 0.955,
        activity: 0.45
      };
    default:
      return {
        phase: 'day',
        tempoMul: 1,
        lead: spec.leads?.day ?? spec.lead,
        leadOctave: 0,
        leadDurMul: 0.95,
        chordStyle: spec.chordStyle,
        perc: spec.perc,
        pad: spec.pad,
        bass,
        brightness: 16000,
        level: 1,
        activity: 1
      };
  }
}

/* ------------------------------------------------------------------ */
/* Signature motifs                                                    */
/* ------------------------------------------------------------------ */

/** One melody note inside a bar. `at`/`len` are in eighth notes, `deg` is a scale degree (0 = tonic). */
export interface MotifNote {
  at: number;
  len: number;
  deg: number;
}

export interface Signature {
  seed: number;
  /** The island's one-bar hook, exactly as it is stated. */
  hook: MotifNote[];
  /** A contrasting one-bar reply. */
  reply: MotifNote[];
  /** A one-bar line that walks home to the tonic. */
  tail: MotifNote[];
  /** Tonic degree the tune comes to rest on (0 or 7). */
  cadence: number;
  /** The four bars of the plain statement: hook, hook in sequence, tail, cadence. */
  statement: MotifNote[][];
}

/** One-bar hook rhythms in eighths; each ends on a longer note so the hook has a clear shape. */
const HOOK_RHYTHMS_4: number[][] = [
  [2, 1, 1, 4],
  [1, 1, 2, 4],
  [3, 1, 4],
  [2, 2, 1, 3],
  [1, 1, 1, 1, 4],
  [3, 1, 2, 2],
  [2, 1, 3, 2],
  [1, 2, 1, 4]
];
const HOOK_RHYTHMS_3: number[][] = [
  [2, 1, 3],
  [1, 1, 1, 3],
  [2, 2, 2],
  [3, 1, 2],
  [1, 1, 4],
  [2, 1, 1, 2]
];
const TAIL_RHYTHMS_4: number[][] = [
  [2, 2, 2, 2],
  [1, 1, 2, 2, 2],
  [2, 1, 1, 2, 2],
  [3, 1, 2, 2]
];
const TAIL_RHYTHMS_3: number[][] = [
  [2, 2, 2],
  [1, 1, 2, 2],
  [2, 1, 1, 2]
];
/** Melodic contours as steps on the mood's note ladder. Every one contains a leap to make the hook stick. */
const CONTOURS: number[][] = [
  [1, 1, 1, -2],
  [2, -1, -1, 2],
  [-1, -1, 2, 1],
  [3, -1, -1, -1],
  [-2, 1, 2, -1],
  [0, 2, -1, -1],
  [1, -2, 3, -1],
  [2, 1, -1, -2],
  [-1, 3, -1, -1],
  [0, -1, 2, 2]
];

const PENTA_DEGREES = new Set([0, 1, 2, 4, 5]);
const DEG_LO = -3;
const DEG_HI = 7;

function mod7(d: number): number {
  return ((d % 7) + 7) % 7;
}

function isAllowed(degree: number, spec: MoodSpec): boolean {
  if (!spec.pentatonic) return true;
  return PENTA_DEGREES.has(mod7(degree));
}

/** The degrees a mood's melody may use, low to high (its "ladder"). */
function ladderOf(spec: MoodSpec): number[] {
  const out: number[] = [];
  for (let d = DEG_LO; d <= DEG_HI; d++) if (isAllowed(d, spec)) out.push(d);
  return out;
}

function ladderIndex(ladder: number[], deg: number): number {
  let best = 0;
  for (let i = 1; i < ladder.length; i++) if (Math.abs(ladder[i] - deg) < Math.abs(ladder[best] - deg)) best = i;
  return best;
}

/** Move a degree by `steps` rungs on the ladder, reflecting at the edges of the melody range. */
function ladderMove(ladder: number[], deg: number, steps: number): number {
  let i = ladderIndex(ladder, deg) + steps;
  if (i < 0) i = -i;
  if (i > ladder.length - 1) i = 2 * (ladder.length - 1) - i;
  if (i < 0) i = -i;
  return ladder[Math.min(ladder.length - 1, Math.max(0, i))];
}

function isChordTone(deg: number, chordRoot: number): boolean {
  const rel = mod7(deg - chordRoot);
  return rel === 0 || rel === 2 || rel === 4;
}

/** Nearest degree that is both a chord tone and allowed for the mood (falls back to nearest allowed). */
function snapToChord(deg: number, chordRoot: number, spec: MoodSpec): number {
  for (const off of [0, 1, -1, 2, -2, 3, -3]) {
    const d = deg + off;
    if (d >= DEG_LO && d <= DEG_HI && isChordTone(d, chordRoot) && isAllowed(d, spec)) return d;
  }
  for (const off of [0, 1, -1, 2, -2]) if (isAllowed(deg + off, spec)) return deg + off;
  return deg;
}

function isStrong(at: number, bpb: 3 | 4): boolean {
  return bpb === 4 ? at % 4 === 0 : at === 0;
}

function fromRhythm(rhythm: number[], degs: number[]): MotifNote[] {
  const out: MotifNote[] = [];
  let at = 0;
  rhythm.forEach((len, i) => {
    out.push({ at, len, deg: degs[i] });
    at += len;
  });
  return out;
}

/** Fit a bar to a chord: notes on strong beats move to the nearest chord tone, the rest stay. */
function realize(notes: MotifNote[], chordRoot: number, spec: MoodSpec): MotifNote[] {
  return notes.map((n) => (isStrong(n.at, spec.beatsPerBar) ? { ...n, deg: snapToChord(n.deg, chordRoot, spec) } : { ...n }));
}

function shiftBar(notes: MotifNote[], rungs: number, ladder: number[]): MotifNote[] {
  return notes.map((n) => ({ ...n, deg: ladderMove(ladder, n.deg, rungs) }));
}

function cadenceBar(tonic: number, chordRoot: number, spec: MoodSpec): MotifNote[] {
  const eighths = spec.beatsPerBar * 2;
  return [{ at: 0, len: eighths - 2, deg: snapToChord(tonic, chordRoot, spec) }];
}

/** Stable seed for a mood's signature. */
export function signatureSeed(mood: string, spec: MoodSpec): number {
  return (hashString(`tidy-isles/tune/${mood}`) ^ Math.imul((spec.motifSalt ?? 0) + 1, 0x9e3779b1)) >>> 0;
}

/** Build the island's signature tune from its seed. Pure and deterministic. */
export function makeSignature(spec: MoodSpec, seed: number): Signature {
  const rng = mulberry32(seed);
  const bpb = spec.beatsPerBar;
  const ladder = ladderOf(spec);
  const hookPool = bpb === 3 ? HOOK_RHYTHMS_3 : HOOK_RHYTHMS_4;
  const tailPool = bpb === 3 ? TAIL_RHYTHMS_3 : TAIL_RHYTHMS_4;
  const home = spec.progressions[0];

  const walk = (rhythm: number[], contour: number[], start: number): MotifNote[] => {
    const degs: number[] = [start];
    for (let i = 1; i < rhythm.length; i++) degs.push(ladderMove(ladder, degs[i - 1], contour[(i - 1) % contour.length]));
    return fromRhythm(rhythm, degs);
  };

  /* hook: seeded rhythm + contour, starting on a tonic-chord tone, ending open (not on the tonic) */
  const hookRhythmIdx = Math.floor(rng() * hookPool.length);
  const contourIdx = Math.floor(rng() * CONTOURS.length);
  const start = [0, 2, 4][Math.floor(rng() * 3)];
  let hook = realize(walk(hookPool[hookRhythmIdx], CONTOURS[contourIdx], start), home[0], spec);
  const lastHook = hook[hook.length - 1];
  const before = hook.length > 1 ? hook[hook.length - 2].deg : NaN;
  let end = lastHook.deg;
  for (const off of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) {
    const d = lastHook.deg + off;
    if (d < DEG_LO || d > DEG_HI || d === before) continue;
    if (!isAllowed(d, spec) || !isChordTone(d, home[0]) || mod7(d - home[0]) === 0) continue;
    end = d;
    break;
  }
  hook = hook.map((n, i) => (i === hook.length - 1 ? { ...n, deg: end } : n));

  /* reply: another rhythm, the contour turned upside down, starting from the top of the hook */
  const replyRhythm = hookPool[(hookRhythmIdx + 1 + Math.floor(rng() * (hookPool.length - 1))) % hookPool.length];
  const top = Math.max(...hook.map((n) => n.deg));
  const inverted = CONTOURS[contourIdx].map((s) => -s);
  const reply = walk(replyRhythm, inverted, ladderMove(ladder, top, 1));

  /* tail: a stepwise line that arrives one rung away from the tonic nearest the hook's register */
  const mean = hook.reduce((s, n) => s + n.deg, 0) / hook.length;
  const cadence = mean >= 4 ? 7 : 0;
  const tailRhythm = tailPool[Math.floor(rng() * tailPool.length)];
  // walk down to a low tonic or up to a high one; the line turns around at the edge of the range
  const fromAbove = cadence === 0 ? rng() < 0.75 : false;
  const tailDegs = tailRhythm.map((_, i) => ladderMove(ladder, cadence, (fromAbove ? 1 : -1) * (tailRhythm.length - i)));
  const tail = fromRhythm(tailRhythm, tailDegs);

  const seqShift = [1, -1, 2][Math.floor(rng() * 3)];
  const statement = [hook, realize(shiftBar(hook, seqShift, ladder), home[1 % home.length], spec), realize(tail, home[2 % home.length], spec), cadenceBar(cadence, home[3 % home.length], spec)];
  return { seed, hook, reply, tail, cadence, statement };
}

/** Octave-independent fingerprint of a bar (rhythm + scale degrees). */
export function barKey(notes: MotifNote[]): string {
  return notes.map((n) => `${n.at}:${n.len}:${mod7(n.deg)}`).join(' ');
}

/* ------------------------------------------------------------------ */
/* Long form                                                           */
/* ------------------------------------------------------------------ */

/** Sections per form cycle. Position 0 of every cycle is a plain statement of the tune. */
export const FORM_LENGTH = 16;

const FORM: readonly SectionRole[] = [
  'statement', 'varied', 'answer', 'statement',
  'rest', 'develop', 'answer', 'varied',
  'echo', 'statement', 'develop', 'answer',
  'rest', 'varied', 'answer', 'echo'
];

function sectionRng(seed: number, index: number, salt = 0): Rng {
  return mulberry32((seed ^ Math.imul(index + 1, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35)) >>> 0);
}

/**
 * Role of a section. The first cycle follows FORM; later cycles keep the opening statement, rotate the
 * rest of the form by a seeded amount and swap the extra plain statements for looser treatments, so an
 * hour of play keeps hearing the tune without hearing the same order of events.
 */
export function sectionRole(seed: number, index: number): SectionRole {
  const i = Math.max(0, Math.floor(index));
  const pos = i % FORM_LENGTH;
  const cycle = Math.floor(i / FORM_LENGTH);
  if (pos === 0) return 'statement';
  if (cycle === 0) return FORM[pos];
  const rng = sectionRng(seed, cycle, 7);
  const rot = Math.floor(rng() * (FORM_LENGTH - 1));
  const role = FORM[1 + ((pos - 1 + rot) % (FORM_LENGTH - 1))];
  if (role !== 'statement') return role;
  return (['varied', 'echo', 'statement'] as const)[Math.floor(sectionRng(seed, i, 11)() * 3)];
}

/** Add small ornaments to a bar: passing notes into long notes, the odd dropped pick-up. */
function ornament(notes: MotifNote[], rng: Rng, amount: number, spec: MoodSpec, ladder: number[]): MotifNote[] {
  const out: MotifNote[] = [];
  notes.forEach((n, i) => {
    const next = notes[i + 1];
    const r = rng();
    if (n.len >= 2 && r < 0.5 * amount) {
      // split: keep the note, then step toward the next one (or a neighbour) on the last eighth
      const toward = next ? Math.sign(next.deg - n.deg) || 1 : -1;
      out.push({ at: n.at, len: n.len - 1, deg: n.deg });
      out.push({ at: n.at + n.len - 1, len: 1, deg: ladderMove(ladder, n.deg, toward) });
    } else if (n.len === 1 && !isStrong(n.at, spec.beatsPerBar) && out.length > 0 && r > 1 - 0.18 * amount) {
      out[out.length - 1] = { ...out[out.length - 1], len: out[out.length - 1].len + 1 };
    } else {
      out.push({ ...n });
    }
  });
  return out;
}

interface LeadBar {
  notes: MotifNote[];
  vel: number;
  octave: number;
}

/**
 * Compose section `index` of a mood. A pure function of its arguments: the same island, section and
 * time of day always give the same music.
 */
export function composeSection(spec: MoodSpec, sig: Signature, index: number, variant: Variant = variantFor(spec, 'day')): Phrase {
  const bars = 4;
  const bpb = spec.beatsPerBar;
  const eighths = bpb * 2;
  const role = sectionRole(sig.seed, index);
  const cycle = Math.floor(Math.max(0, index) / FORM_LENGTH);
  const rng = sectionRng(sig.seed, index);
  const ladder = ladderOf(spec);
  const home = spec.progressions[0];
  const amount = Math.min(1, spec.density * variant.activity + 0.15);

  /* ---- harmony for the section ---- */
  const others = spec.progressions.length > 1 ? spec.progressions.slice(1) : spec.progressions;
  const alt = others[(cycle + Math.floor(rng() * others.length)) % others.length];
  const usesHome = role === 'statement' || role === 'varied' || role === 'echo' || (role === 'rest' && rng() < 0.5);
  const progression: number[] = [];
  for (let b = 0; b < bars; b++) progression.push((usesHome ? home : alt)[b % 4]);

  /* ---- melody ---- */
  const lead: (LeadBar | null)[] = [null, null, null, null];
  const hookBars: number[] = [];
  const bar = (notes: MotifNote[], vel = 1, octave = 0): LeadBar => ({ notes, vel, octave });
  switch (role) {
    case 'statement':
      sig.statement.forEach((n, i) => (lead[i] = bar(n)));
      hookBars.push(0);
      break;
    case 'varied': {
      lead[0] = bar(sig.hook);
      hookBars.push(0);
      lead[1] = bar(ornament(sig.statement[1], rng, amount, spec, ladder), 1, rng() < 0.3 && sig.cadence === 0 ? 1 : 0);
      lead[2] = bar(ornament(sig.statement[2], rng, amount, spec, ladder));
      const pickup: MotifNote = { at: eighths - 1, len: 1, deg: ladderMove(ladder, sig.hook[0].deg, rng() < 0.5 ? -1 : 1) };
      lead[3] = bar(rng() < 0.6 * amount ? [...sig.statement[3].map((n) => ({ ...n, len: Math.min(n.len, eighths - 2) })), pickup] : sig.statement[3]);
      break;
    }
    case 'answer':
      lead[0] = bar(realize(sig.reply, progression[0], spec));
      lead[1] = bar(realize(shiftBar(sig.reply, -1, ladder), progression[1], spec));
      // the hook comes back untouched over its own harmony
      progression[2] = home[0];
      lead[2] = bar(sig.hook);
      hookBars.push(2);
      lead[3] = bar(cadenceBar(sig.cadence, progression[3], spec));
      break;
    case 'develop': {
      const half = eighths / 2;
      const frag = sig.hook.filter((n) => n.at < half).map((n) => ({ ...n, len: Math.min(n.len, half - n.at) }));
      const at = (notes: MotifNote[], offset: number): MotifNote[] => notes.map((n) => ({ ...n, at: n.at + offset }));
      const up = rng() < 0.6 ? 1 : -1;
      lead[0] = bar(realize([...frag, ...at(shiftBar(frag, up, ladder), half)], progression[0], spec));
      lead[1] = bar(realize([...shiftBar(frag, up * 2, ladder), ...at(shiftBar(frag, up, ladder), half)], progression[1], spec));
      lead[2] = bar(realize(ornament(sig.tail, rng, amount, spec, ladder), progression[2], spec));
      lead[3] = bar(cadenceBar(sig.cadence, progression[3], spec));
      break;
    }
    case 'echo':
      lead[0] = bar(sig.hook, 0.85);
      progression[2] = home[0];
      lead[2] = bar(sig.hook, 0.6, sig.cadence === 0 && rng() < 0.6 ? 1 : 0);
      hookBars.push(0, 2);
      if (rng() < 0.5) lead[3] = bar(cadenceBar(sig.cadence, progression[3], spec), 0.7);
      break;
    case 'rest':
      break;
  }

  const events: NoteEvent[] = [];
  const leadRoot = spec.root + 12 * variant.leadOctave;
  lead.forEach((lb, b) => {
    if (!lb) return;
    for (const n of lb.notes) {
      const strong = isStrong(n.at, bpb);
      events.push({
        beat: b * bpb + n.at / 2,
        dur: (n.len / 2) * variant.leadDurMul,
        voice: 'lead',
        midi: degreeToMidi(leadRoot + 12 * lb.octave, spec.scale, n.deg),
        vel: (strong ? 0.9 : 0.72) * lb.vel
      });
    }
  });

  /* ---- arrangement ---- */
  const chordRoot = spec.root - 12;
  const bassRoot = spec.root - 24;
  const thin = role !== 'statement' && rng() < 0.18;
  let chordStyle = variant.chordStyle;
  if (cycle % 2 === 1 && (role === 'varied' || role === 'develop')) chordStyle = chordStyle === 'arp' ? 'strum' : chordStyle === 'strum' ? 'arp' : chordStyle;
  const perc: PercStyle = thin || role === 'echo' ? 'none' : variant.perc;
  const sparse = variant.activity < 0.7;

  for (let b = 0; b < bars; b++) {
    const barStart = b * bpb;
    const chordDeg = progression[b];
    const chord = chordMidi(chordRoot, spec.scale, chordDeg, spec.sevenths ? 4 : 3);

    if (chordStyle === 'block') {
      for (const m of chord) events.push({ beat: barStart, dur: bpb, voice: 'chord', midi: m, vel: 0.55 });
      if (!sparse && bpb === 4) for (const m of chord) events.push({ beat: barStart + 2.5, dur: 1.5, voice: 'chord', midi: m, vel: 0.35 });
    } else if (chordStyle === 'arp') {
      const order = [0, 1, 2, chord.length > 3 ? 3 : 1, 2, 1, 0, 2];
      const stride = sparse ? 2 : 1;
      for (let i = 0; i < bpb * 2; i += stride) {
        events.push({ beat: barStart + i / 2, dur: stride, voice: 'chord', midi: chord[order[i % order.length] % chord.length] + (i === 4 ? 12 : 0), vel: i % 2 === 0 ? 0.55 : 0.4 });
      }
    } else {
      const hits = bpb === 4 ? [0, 1.5, 2, 3.5] : [0, 1, 2];
      for (const h of hits) {
        chord.forEach((m, j) => events.push({ beat: barStart + h + j * 0.03, dur: 0.9, voice: 'chord', midi: m, vel: h === 0 ? 0.55 : 0.38 }));
      }
    }
    // a mood whose chords already are held pads does not need the pad layer doubled on top
    if (variant.pad && !(spec.chord === 'pad' && chordStyle === 'block')) {
      for (const m of chordMidi(chordRoot, spec.scale, chordDeg, 3)) events.push({ beat: barStart, dur: bpb, voice: 'pad', midi: m, vel: 0.5 });
    }
    if (variant.bass !== 'none') {
      events.push({ beat: barStart, dur: bpb === 4 ? 1.5 : 2, voice: 'bass', midi: degreeToMidi(bassRoot, spec.scale, chordDeg), vel: 0.8 });
      if (variant.bass === 'full' && bpb === 4) events.push({ beat: barStart + 2, dur: 1.5, voice: 'bass', midi: degreeToMidi(bassRoot, spec.scale, chordDeg + 4), vel: 0.6 });
    }
    if (perc !== 'none') {
      for (let i = 0; i < bpb * 2; i++) {
        const beat = barStart + i / 2;
        if (perc === 'shaker' || perc === 'softKit') events.push({ beat, dur: 0.25, voice: 'perc', midi: 0, vel: i % 2 === 0 ? 0.5 : 0.8, perc: 'shaker' });
        if (perc === 'softKit') {
          if (i === 0 || (bpb === 4 && i === 5 && rng() < 0.6)) events.push({ beat, dur: 0.5, voice: 'perc', midi: 0, vel: 0.8, perc: 'kick' });
          if (bpb === 4 && (i === 2 || i === 6)) events.push({ beat, dur: 0.25, voice: 'perc', midi: 0, vel: 0.6, perc: 'rim' });
        }
        if (perc === 'brush' && (i === 2 || i === 6)) events.push({ beat, dur: 0.8, voice: 'perc', midi: 0, vel: 0.7, perc: 'brush' });
      }
    }
  }

  events.sort((a, b) => a.beat - b.beat);
  return { bars, beats: bars * bpb, events, progression, role, index, hookBars };
}

/** The melody of a phrase as bars of motif notes (inverse of how composeSection lays it out). */
export function leadBars(phrase: Phrase, spec: MoodSpec, variant: Variant = variantFor(spec, 'day')): MotifNote[][] {
  const out: MotifNote[][] = Array.from({ length: phrase.bars }, () => []);
  const pcToDeg = new Map<number, number>();
  SCALES[spec.scale].forEach((semis, d) => pcToDeg.set(semis % 12, d));
  for (const ev of phrase.events) {
    if (ev.voice !== 'lead') continue;
    const b = Math.min(phrase.bars - 1, Math.floor(ev.beat / spec.beatsPerBar + 1e-9));
    const deg = pcToDeg.get((((ev.midi - spec.root) % 12) + 12) % 12) ?? -1;
    out[b].push({ at: Math.round((ev.beat - b * spec.beatsPerBar) * 2), len: Math.round((ev.dur / variant.leadDurMul) * 2), deg });
  }
  return out;
}

/** Swing: delay off-beat eighths. */
export function swingBeat(beat: number, swing: number): number {
  const frac = beat - Math.floor(beat);
  if (Math.abs(frac - 0.5) < 1e-6) return beat + swing * 0.5;
  return beat;
}
