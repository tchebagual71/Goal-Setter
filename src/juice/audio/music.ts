/**
 * Generative music player: a lookahead scheduler (setTimeout + AudioContext time) that composes
 * 4–8 bar phrases on the fly from the active mood and crossfades between moods.
 */
import { hashString, mulberry32, type Rng } from '../../core/rng';
import { onAudioUnlocked, peekEngine, setMusicDuck, type AudioEngine } from './engine';
import { MOODS, type MusicMood } from './moods';
import { fmBell, marimba, noise, pluck, tone } from './synth';
import { composePhrase, midiToFreq, swingBeat, type Instrument, type MoodSpec, type NoteEvent, type Phrase } from './theory';

const LOOKAHEAD_S = 0.35;
const TICK_MS = 90;
const CROSSFADE_S = 2.2;

interface Layer {
  mood: MusicMood;
  spec: MoodSpec;
  gain: GainNode;
  rng: Rng;
  phrase: Phrase;
  phraseIndex: number;
  /** ctx time at which the current phrase started. */
  phraseStart: number;
  secPerBeat: number;
  cursor: number;
  /** Stop scheduling after this ctx time (fading out). */
  stopAt: number | null;
  night: boolean;
}

let currentMood: MusicMood = 'breezy';
let layers: Layer[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let started = false;
let nightProvider: () => boolean = () => false;
const duckReasons = new Set<string>();

export function setNightProvider(fn: () => boolean): void {
  nightProvider = fn;
}

function playInstrument(e: AudioEngine, out: AudioNode, inst: Instrument, t: number, freq: number, dur: number, vel: number, night: boolean): void {
  const { ctx } = e;
  const g = vel * (night ? 0.75 : 1);
  switch (inst) {
    case 'epiano':
      fmBell(ctx, out, t, { freq, dur: Math.max(0.6, dur * 1.3), gain: 0.07 * g, ratio: 1, index: night ? 0.35 : 0.7 });
      tone(ctx, out, t, { type: 'sine', freq, dur: Math.max(0.6, dur * 1.3), gain: 0.05 * g, attack: 0.006 });
      break;
    case 'pluck':
      pluck(ctx, out, t, freq, 0.085 * g, Math.min(1.4, Math.max(0.35, dur)));
      break;
    case 'marimba':
      marimba(ctx, out, t, freq, 0.12 * g, Math.min(0.9, Math.max(0.3, dur)));
      break;
    case 'bell':
      fmBell(ctx, out, t, { freq, dur: Math.max(1, dur * 1.6), gain: 0.06 * g, ratio: 3.5, index: 0.9 });
      break;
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
          filter: { type: 'lowpass', freq: night ? 700 : 1100, q: 0.5 }
        });
      }
      break;
  }
}

function playEvent(e: AudioEngine, layer: Layer, ev: NoteEvent, t: number): void {
  const { ctx } = e;
  const out = layer.gain;
  const dur = ev.dur * layer.secPerBeat;
  const freq = midiToFreq(ev.midi);
  const night = layer.night;
  switch (ev.voice) {
    case 'lead':
      playInstrument(e, out, layer.spec.lead, t, freq, dur, ev.vel, night);
      break;
    case 'chord':
      playInstrument(e, out, layer.spec.chord, t, freq, dur, ev.vel * 0.7, night);
      break;
    case 'pad':
      playInstrument(e, out, 'pad', t, freq, dur, ev.vel, night);
      break;
    case 'bass':
      tone(ctx, out, t, { type: 'triangle', freq, dur: Math.max(0.3, dur), gain: 0.11 * ev.vel, attack: 0.01, filter: { type: 'lowpass', freq: 420, q: 0.6 } });
      break;
    case 'perc':
      if (ev.perc === 'shaker') noise(ctx, e.noise, out, t, { filter: 'highpass', freq: 6500, dur: 0.05, gain: 0.025 * ev.vel, attack: 0.008 });
      else if (ev.perc === 'kick') tone(ctx, out, t, { type: 'sine', freq: 110, freqEnd: 48, glide: 0.12, dur: 0.2, gain: 0.16 * ev.vel, attack: 0.003 });
      else if (ev.perc === 'rim') noise(ctx, e.noise, out, t, { filter: 'bandpass', freq: 1900, q: 3, dur: 0.06, gain: 0.05 * ev.vel, attack: 0.002 });
      else if (ev.perc === 'brush') noise(ctx, e.noise, out, t, { filter: 'bandpass', freq: 3500, q: 0.7, dur: dur, gain: 0.025 * ev.vel, attack: dur * 0.5 });
      break;
  }
}

function newPhrase(layer: Layer): void {
  layer.night = nightProvider();
  const bars: 4 | 8 = layer.phraseIndex % 3 === 2 ? 8 : 4;
  layer.phrase = composePhrase(layer.spec, layer.rng, { bars, night: layer.night, index: layer.phraseIndex });
  const bpm = layer.spec.bpm * (layer.night ? 0.88 : 1);
  layer.secPerBeat = 60 / bpm;
  layer.cursor = 0;
}

function makeLayer(e: AudioEngine, mood: MusicMood, fadeIn: boolean): Layer {
  const spec = MOODS[mood];
  const gain = e.ctx.createGain();
  gain.connect(e.music);
  const t = e.ctx.currentTime;
  gain.gain.setValueAtTime(fadeIn ? 0.0001 : spec.level, t);
  if (fadeIn) gain.gain.linearRampToValueAtTime(spec.level, t + CROSSFADE_S);
  const layer: Layer = {
    mood,
    spec,
    gain,
    rng: mulberry32(hashString(mood) ^ Math.floor(Math.random() * 0xffff)),
    phrase: { bars: 0, beats: 0, events: [], progression: [] },
    phraseIndex: 0,
    phraseStart: t + 0.1,
    secPerBeat: 60 / spec.bpm,
    cursor: 0,
    stopAt: null,
    night: false
  };
  newPhrase(layer);
  return layer;
}

function tick(): void {
  timer = null;
  const e = peekEngine();
  if (!e) return;
  const { ctx } = e;
  if (ctx.state === 'running') {
    const horizon = ctx.currentTime + LOOKAHEAD_S;
    for (const layer of layers) {
      // after a suspend (tab hidden) jump forward instead of bursting old notes
      if (layer.phraseStart + layer.phrase.beats * layer.secPerBeat < ctx.currentTime - 1) {
        layer.phraseStart = ctx.currentTime + 0.1;
        layer.phraseIndex++;
        newPhrase(layer);
      }
      let guard = 0;
      while (guard++ < 400) {
        if (layer.stopAt !== null && layer.phraseStart > layer.stopAt) break;
        const ev = layer.phrase.events[layer.cursor];
        if (!ev) {
          const next = layer.phraseStart + layer.phrase.beats * layer.secPerBeat;
          if (next > horizon) break;
          layer.phraseStart = next;
          layer.phraseIndex++;
          newPhrase(layer);
          continue;
        }
        const t = layer.phraseStart + swingBeat(ev.beat, layer.spec.swing) * layer.secPerBeat;
        if (t > horizon) break;
        layer.cursor++;
        if (layer.stopAt !== null && t > layer.stopAt) continue;
        if (t < ctx.currentTime - 0.05) continue;
        try {
          playEvent(e, layer, ev, Math.max(t, ctx.currentTime + 0.005));
        } catch {
          /* skip a note rather than stop the music */
        }
      }
    }
    // drop faded-out layers
    layers = layers.filter((l) => {
      if (l.stopAt !== null && ctx.currentTime > l.stopAt + 0.5) {
        l.gain.disconnect();
        return false;
      }
      return true;
    });
  }
  timer = setTimeout(tick, TICK_MS);
}

function ensureRunning(): void {
  if (timer === null && started) timer = setTimeout(tick, 0);
}

function startMusic(): void {
  const e = peekEngine();
  if (!e || started) return;
  started = true;
  layers = [makeLayer(e, currentMood, true)];
  ensureRunning();
}

/** Begin music as soon as audio is unlocked. */
export function initMusic(): void {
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
  layers.push(makeLayer(e, mood, true));
  ensureRunning();
}

export function getMusicMood(): MusicMood {
  return currentMood;
}

/** Duck the music. Multiple systems may duck at once; music returns when all release. */
export function duckMusic(on: boolean, reason = 'default'): void {
  if (on) duckReasons.add(reason);
  else duckReasons.delete(reason);
  setMusicDuck(duckReasons.size > 0 ? 0.35 : 1);
}
