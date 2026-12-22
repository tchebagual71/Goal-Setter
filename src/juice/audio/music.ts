/**
 * Generative music player: a lookahead scheduler (setTimeout + AudioContext time) that plays each
 * island's signature tune section by section (see theory.ts), re-dresses it for the time of day,
 * crossfades between islands and tucks itself behind a warm filter while the player is indoors.
 *
 *   voices ─► layer tone (low-pass: time of day) ─► layer fade ─┐
 *                                                               ├─► room (low-pass + trim: indoors) ─► engine.music
 *   (previous island, fading out) ─────────────────────────────┘
 */
import { onAudioUnlocked, peekEngine, setMusicDuck, type AudioEngine } from './engine';
import { MUSIC_MIX } from './mix';
import { MOODS, type MusicMood } from './moods';
import { fmBell, marimba, noise, pluck, tone } from './synth';
import {
  composeSection,
  FORM_LENGTH,
  makeSignature,
  midiToFreq,
  signatureSeed,
  swingBeat,
  variantFor,
  type DayPhase,
  type Instrument,
  type MoodSpec,
  type NoteEvent,
  type Phrase,
  type Signature,
  type Variant
} from './theory';

export const LOOKAHEAD_S = 0.35;
export const TICK_MS = 90;
const CROSSFADE_S = 2.6;
/** A scheduler that finds itself this far behind (throttled or frozen timers) re-anchors instead of catching up. */
const LATE_S = 0.25;
/** Most notes one layer may schedule in one tick; anything more is a burst and waits for the next tick. */
export const MAX_EVENTS_PER_TICK = 48;
const ROOM_OPEN_HZ = 18000;
const ROOM_HOME_HZ = 1500;

interface Layer {
  mood: MusicMood;
  spec: MoodSpec;
  sig: Signature;
  /** Voices connect here: low-pass that follows the time of day. */
  tone: BiquadFilterNode;
  /** Crossfade gain. */
  gain: GainNode;
  phrase: Phrase;
  variant: Variant;
  sectionIndex: number;
  /** ctx time at which the current phrase started. */
  phraseStart: number;
  secPerBeat: number;
  cursor: number;
  /** Stop scheduling after this ctx time (fading out). */
  stopAt: number | null;
}

interface Room {
  filter: BiquadFilterNode;
  gain: GainNode;
}

let currentMood: MusicMood = 'breezy';
let layers: Layer[] = [];
let room: Room | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let started = false;
let interior = false;
let visibilityBound = false;
let phaseProvider: () => DayPhase = () => 'day';
const duckReasons = new Map<string, number>();
const duckTimers = new Map<string, ReturnType<typeof setTimeout>>();
const signatures = new Map<MusicMood, Signature>();
/** How many times each island's music has started: every visit opens with the tune, one form cycle further on. */
const visits = new Map<MusicMood, number>();

/** Where the music reads the time of day from (dawn/day/dusk/night). */
export function setMusicPhaseProvider(fn: () => DayPhase): void {
  phaseProvider = fn;
}

/** Kept for older callers: night or day only. */
export function setNightProvider(fn: () => boolean): void {
  phaseProvider = () => (fn() ? 'night' : 'day');
}

/** The fixed signature tune of an island mood. */
export function signatureOf(mood: MusicMood): Signature {
  let sig = signatures.get(mood);
  if (!sig) {
    sig = makeSignature(MOODS[mood], signatureSeed(mood, MOODS[mood]));
    signatures.set(mood, sig);
  }
  return sig;
}

function isHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden;
}

function readPhase(): DayPhase {
  try {
    const p = phaseProvider();
    return p === 'dawn' || p === 'dusk' || p === 'night' ? p : 'day';
  } catch {
    return 'day';
  }
}

/**
 * Decaying instruments ring for the length of the note, so a long note carries far more energy than
 * a short one at the same peak. This trims long notes so a held cadence is not louder than the tune.
 */
function ringTrim(seconds: number): number {
  return Math.min(1, Math.pow(0.65 / Math.max(0.1, seconds), 0.4));
}

export function playInstrument(e: AudioEngine, out: AudioNode, inst: Instrument, t: number, freq: number, dur: number, vel: number): void {
  const { ctx } = e;
  const g = vel * MUSIC_MIX.instrument[inst];
  switch (inst) {
    case 'epiano': {
      const len = Math.min(2.4, Math.max(0.6, dur * 1.3));
      const k = g * ringTrim(len);
      fmBell(ctx, out, t, { freq, dur: len, gain: 0.07 * k, ratio: 1, index: 0.6 });
      tone(ctx, out, t, { type: 'sine', freq, dur: len, gain: 0.05 * k, attack: 0.006 });
      break;
    }
    case 'pluck':
      pluck(ctx, out, t, freq, 0.085 * g, Math.min(1.6, Math.max(0.55, dur * 1.6)));
      break;
    case 'marimba':
      marimba(ctx, out, t, freq, 0.12 * g, Math.min(1, Math.max(0.45, dur * 1.4)));
      break;
    case 'bell': {
      const len = Math.min(3, Math.max(1, dur * 1.6));
      fmBell(ctx, out, t, { freq, dur: len, gain: 0.06 * g * ringTrim(len / 1.6), ratio: 3.5, index: 0.9 });
      break;
    }
    case 'musicbox':
      fmBell(ctx, out, t, { freq: freq * 2, dur: 0.9, gain: 0.05 * g, ratio: 5, index: 0.6 });
      tone(ctx, out, t, { type: 'sine', freq, dur: 0.7, gain: 0.04 * g, attack: 0.003 });
      break;
    case 'kalimba':
      fmBell(ctx, out, t, { freq, dur: 0.7, gain: 0.08 * g, ratio: 2.8, index: 0.5 });
      break;
    case 'flute':
      tone(ctx, out, t, {
        type: 'triangle',
        freq,
        dur: Math.max(0.25, dur),
        gain: 0.07 * g,
        attack: 0.04,
        sustain: 0.8,
        release: 0.12,
        filter: { type: 'lowpass', freq: freq * 4, q: 0.6 }
      });
      break;
    case 'pad':
      for (const det of [-7, 7]) {
        tone(ctx, out, t, {
          type: 'sawtooth',
          freq,
          detune: det,
          dur: Math.max(1, dur),
          gain: 0.018 * g,
          attack: Math.min(0.8, dur * 0.3),
          sustain: 0.85,
          release: Math.min(0.8, dur * 0.3),
          filter: { type: 'lowpass', freq: 1100, q: 0.5 }
        });
      }
      break;
  }
}

/** Indoors the band thins out: no percussion, and the chord instrument only marks each bar. */
function keptIndoors(ev: NoteEvent, spec: MoodSpec): boolean {
  if (ev.voice === 'perc') return false;
  if (ev.voice === 'chord') return ev.beat % spec.beatsPerBar < 0.2;
  return true;
}

function playEvent(e: AudioEngine, layer: Layer, ev: NoteEvent, t: number): void {
  const { ctx } = e;
  const out = layer.tone;
  const dur = ev.dur * layer.secPerBeat;
  const freq = midiToFreq(ev.midi);
  const v = layer.variant;
  switch (ev.voice) {
    case 'lead':
      playInstrument(e, out, v.lead, t, freq, dur, ev.vel * MUSIC_MIX.voice.lead);
      break;
    case 'chord':
      // evening arrangements hold soft e-piano chords where the day has picked or strummed ones
      if (v.chordStyle === 'block' && layer.spec.chord !== 'pad') playInstrument(e, out, 'epiano', t, freq, dur, ev.vel * MUSIC_MIX.voice.chord * MUSIC_MIX.heldChord);
      else playInstrument(e, out, layer.spec.chord, t, freq, dur, ev.vel * MUSIC_MIX.voice.chord * (v.chordStyle === 'strum' ? MUSIC_MIX.strumChord : 1));
      break;
    case 'pad':
      playInstrument(e, out, 'pad', t, freq, dur, ev.vel * MUSIC_MIX.voice.pad);
      break;
    case 'bass':
      // triangle with enough harmonics left in to read on small speakers
      tone(ctx, out, t, { type: 'triangle', freq, dur: Math.max(0.3, dur), gain: 0.11 * ev.vel * MUSIC_MIX.voice.bass, attack: 0.01, filter: { type: 'lowpass', freq: 700, q: 0.6 } });
      break;
    case 'perc': {
      const p = MUSIC_MIX.voice.perc;
      if (ev.perc === 'shaker') noise(ctx, e.noise, out, t, { filter: 'highpass', freq: 6500, dur: 0.05, gain: 0.025 * ev.vel * p, attack: 0.008 });
      else if (ev.perc === 'kick') tone(ctx, out, t, { type: 'sine', freq: 130, freqEnd: 55, glide: 0.12, dur: 0.2, gain: 0.11 * ev.vel * p, attack: 0.003 });
      else if (ev.perc === 'rim') noise(ctx, e.noise, out, t, { filter: 'bandpass', freq: 1900, q: 3, dur: 0.06, gain: 0.05 * ev.vel * p, attack: 0.002 });
      else if (ev.perc === 'brush') noise(ctx, e.noise, out, t, { filter: 'bandpass', freq: 3500, q: 0.7, dur: dur, gain: 0.025 * ev.vel * p, attack: dur * 0.5 });
      break;
    }
  }
}

/** Compose the layer's current section for the current time of day and retune its tone filter. */
function loadSection(layer: Layer, at: number): void {
  const variant = variantFor(layer.spec, readPhase());
  const changed = variant.phase !== layer.variant.phase;
  layer.variant = variant;
  layer.phrase = composeSection(layer.spec, layer.sig, layer.sectionIndex, variant);
  layer.secPerBeat = 60 / (layer.spec.bpm * variant.tempoMul);
  layer.cursor = 0;
  if (changed) {
    // glide the colour over the first bars of the new section rather than switching it
    const f = layer.tone.frequency;
    f.cancelScheduledValues(at);
    f.setTargetAtTime(variant.brightness, at, 1.5);
    if (layer.stopAt === null) {
      const g = layer.gain.gain;
      g.cancelScheduledValues(at);
      g.setTargetAtTime(layer.spec.level * variant.level, at, 1.5);
    }
  }
}

function ensureRoom(e: AudioEngine): Room {
  if (room) return room;
  const filter = e.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.5;
  filter.frequency.value = interior ? ROOM_HOME_HZ : ROOM_OPEN_HZ;
  const gain = e.ctx.createGain();
  gain.gain.value = interior ? MUSIC_MIX.interiorLevel : 1;
  filter.connect(gain);
  gain.connect(e.music);
  room = { filter, gain };
  return room;
}

function makeLayer(e: AudioEngine, mood: MusicMood): Layer {
  const spec = MOODS[mood];
  const sig = signatureOf(mood);
  const variant = variantFor(spec, readPhase());
  const t = e.ctx.currentTime;
  const toneFilter = e.ctx.createBiquadFilter();
  toneFilter.type = 'lowpass';
  toneFilter.Q.value = 0.4;
  toneFilter.frequency.value = variant.brightness;
  const gain = e.ctx.createGain();
  toneFilter.connect(gain);
  gain.connect(ensureRoom(e).filter);
  gain.gain.value = 0;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(spec.level * variant.level, t + CROSSFADE_S);
  const visit = visits.get(mood) ?? 0;
  visits.set(mood, visit + 1);
  const layer: Layer = {
    mood,
    spec,
    sig,
    tone: toneFilter,
    gain,
    phrase: { bars: 0, beats: 0, events: [], progression: [], role: 'rest', index: 0, hookBars: [] },
    variant,
    sectionIndex: visit * FORM_LENGTH,
    phraseStart: t + 0.12,
    secPerBeat: 60 / spec.bpm,
    cursor: 0,
    stopAt: null
  };
  loadSection(layer, t);
  return layer;
}

function eventTime(layer: Layer, ev: NoteEvent): number {
  return layer.phraseStart + swingBeat(ev.beat, layer.spec.swing) * layer.secPerBeat;
}

/**
 * If the layer's next note is already in the past (timers were throttled, the page was frozen, the
 * context kept running while hidden), slide the phrase forward so that note plays just ahead of now.
 * The music picks up where it stopped; nothing is skipped and nothing is stacked.
 */
function realign(layer: Layer, now: number): void {
  const ev = layer.phrase.events[layer.cursor];
  const next = ev ? eventTime(layer, ev) : layer.phraseStart + layer.phrase.beats * layer.secPerBeat;
  if (next < now - LATE_S) layer.phraseStart += now + 0.08 - next;
}

function scheduleLayer(e: AudioEngine, layer: Layer, now: number, horizon: number): void {
  realign(layer, now);
  let budget = MAX_EVENTS_PER_TICK;
  while (budget > 0) {
    if (layer.stopAt !== null && layer.phraseStart > layer.stopAt) break;
    const ev = layer.phrase.events[layer.cursor];
    if (!ev) {
      const next = layer.phraseStart + layer.phrase.beats * layer.secPerBeat;
      if (next > horizon) break;
      layer.phraseStart = next;
      layer.sectionIndex++;
      loadSection(layer, next);
      continue;
    }
    const t = eventTime(layer, ev);
    if (t > horizon) break;
    layer.cursor++;
    if (layer.stopAt !== null && t > layer.stopAt) continue;
    if (interior && !keptIndoors(ev, layer.spec)) continue;
    budget--;
    try {
      playEvent(e, layer, ev, Math.max(t, now + 0.005));
    } catch {
      /* skip a note rather than stop the music */
    }
  }
}

function tick(): void {
  timer = null;
  const e = peekEngine();
  if (!e || isHidden()) return;
  const { ctx } = e;
  if (ctx.state === 'running') {
    const now = ctx.currentTime;
    for (const layer of layers) scheduleLayer(e, layer, now, now + LOOKAHEAD_S);
    // drop faded-out layers
    layers = layers.filter((l) => {
      if (l.stopAt !== null && now > l.stopAt + 0.5) {
        l.tone.disconnect();
        l.gain.disconnect();
        return false;
      }
      return true;
    });
  }
  timer = setTimeout(tick, TICK_MS);
}

function ensureRunning(): void {
  if (timer === null && started && !isHidden()) timer = setTimeout(tick, 0);
}

/** Stop the scheduler tick (document hidden). Nothing is scheduled and no timer stays armed. */
export function pauseMusicScheduler(): void {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
}

/** Restart the scheduler tick; layers re-anchor on their first tick so there is no burst of old notes. */
export function resumeMusicScheduler(): void {
  ensureRunning();
}

/** True while a scheduler tick is armed. */
export function isMusicSchedulerRunning(): boolean {
  return timer !== null;
}

function bindVisibility(): void {
  if (visibilityBound || typeof document === 'undefined') return;
  visibilityBound = true;
  const sync = (): void => {
    if (document.hidden) pauseMusicScheduler();
    else resumeMusicScheduler();
  };
  document.addEventListener('visibilitychange', sync);
  if (typeof window !== 'undefined') window.addEventListener('pageshow', sync);
}

function startMusic(): void {
  const e = peekEngine();
  if (!e || started) return;
  started = true;
  layers = [makeLayer(e, currentMood)];
  ensureRunning();
}

/** Begin music as soon as audio is unlocked. */
export function initMusic(): void {
  bindVisibility();
  onAudioUnlocked(startMusic);
}

/** Crossfade to a new island mood. */
export function setMusicMood(mood: MusicMood): void {
  if (!MOODS[mood]) return;
  if (mood === currentMood && layers.some((l) => l.stopAt === null)) return;
  currentMood = mood;
  const e = peekEngine();
  if (!e || !started) return;
  const t = e.ctx.currentTime;
  for (const l of layers) {
    if (l.stopAt !== null) continue;
    l.stopAt = t + CROSSFADE_S;
    l.gain.gain.cancelScheduledValues(t);
    l.gain.gain.setValueAtTime(Math.max(0.0001, l.gain.gain.value), t);
    l.gain.gain.linearRampToValueAtTime(0.0001, t + CROSSFADE_S);
  }
  layers.push(makeLayer(e, mood));
  ensureRunning();
}

export function getMusicMood(): MusicMood {
  return currentMood;
}

/**
 * Indoors (the player's home): the music moves "next door" — a warm low-pass, a little quieter, and
 * fewer voices. Glides in and out; safe to call before audio is unlocked.
 */
export function setMusicInterior(on: boolean): void {
  if (interior === on) return;
  interior = on;
  const e = peekEngine();
  if (!e || !room) return;
  const t = e.ctx.currentTime;
  room.filter.frequency.cancelScheduledValues(t);
  room.filter.frequency.setTargetAtTime(on ? ROOM_HOME_HZ : ROOM_OPEN_HZ, t, on ? 0.35 : 0.25);
  room.gain.gain.cancelScheduledValues(t);
  room.gain.gain.setTargetAtTime(on ? MUSIC_MIX.interiorLevel : 1, t, 0.4);
}

export function isMusicInterior(): boolean {
  return interior;
}

const duckEnds = new Map<string, number>();

function applyDuck(): void {
  let level = 1;
  for (const l of duckReasons.values()) if (l < level) level = l;
  setMusicDuck(level);
}

/**
 * Duck the music. Multiple systems may duck at once; the deepest wins and music returns when all release.
 * `level` is the music level while ducked (default: the full duck used under dialogue and big cards).
 */
export function duckMusic(on: boolean, reason = 'default', level: number = MUSIC_MIX.duck): void {
  const t = duckTimers.get(reason);
  if (t) {
    clearTimeout(t);
    duckTimers.delete(reason);
  }
  if (on) duckReasons.set(reason, Math.min(1, Math.max(0, level)));
  else duckReasons.delete(reason);
  applyDuck();
}

/** Duck for a moment that has no end of its own (a quick task pop): down to `level`, back after `seconds`. */
export function duckMusicFor(level: number, seconds: number, reason = 'moment'): void {
  if (level >= 1 || seconds <= 0) return;
  // a deeper duck already running under this reason keeps its depth
  const current = duckReasons.get(reason);
  // ...and a longer one keeps its length
  const now = Date.now();
  const until = Math.max(duckTimers.has(reason) ? (duckEnds.get(reason) ?? 0) : 0, now + seconds * 1000);
  duckMusic(true, reason, current === undefined ? level : Math.min(current, level));
  duckEnds.set(reason, until);
  duckTimers.set(
    reason,
    setTimeout(() => {
      duckTimers.delete(reason);
      duckEnds.delete(reason);
      duckReasons.delete(reason);
      applyDuck();
    }, until - now)
  );
}

/** Test/inspection helper: what each live layer is playing. */
export function __musicState(): { mood: MusicMood; sectionIndex: number; phase: DayPhase; role: string; fading: boolean }[] {
  return layers.map((l) => ({ mood: l.mood, sectionIndex: l.sectionIndex, phase: l.variant.phase, role: l.phrase.role, fading: l.stopAt !== null }));
}
