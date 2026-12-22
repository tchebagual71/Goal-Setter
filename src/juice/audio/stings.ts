/**
 * Reward stings: the sounds of the reward ladder. Unlike the fixed effects in sfx.ts these are composed at
 * play time in the key of the island's music (ladder/phrase.ts), so a completion never clashes with the tune
 * underneath it and a chain of completions plays a melody.
 *
 * Variety: every sting rotates through timbre variants and adds a little velocity and pan drift, so the
 * twentieth completion of a day is not a recording of the first. Everything goes to the sfx bus and through
 * the master compressor, limiter and soft clipper (engine.ts); levels are set by STING_TRIM in mix.ts.
 */
import { getEngine } from './engine';
import { STING_TRIM } from './mix';
import { MOODS } from './moods';
import { getMusicMood } from './music';
import { fmBell, marimba, noise, pluck, tone } from './synth';
import { midiToFreq } from './theory';
import type { Rung } from '../ladder/ladder';
import { comboFigure, pentatonicMidi, type Key } from '../ladder/phrase';

export const STING_NAMES = ['check', 'combo', 'coinTick', 'starTick', 'xpTick', 'firstToday', 'dayClear', 'streak', 'suspense'] as const;
export type StingName = (typeof STING_NAMES)[number];

export interface StingOpts {
  /** combo: which task of the day this is (0-based). coinTick / starTick / xpTick: which arrival. streak: how grand (1..8). */
  step?: number;
  /** combo: how richly the note is dressed. */
  rung?: Rung;
  volume?: number;
  delay?: number;
  /** Override the key (tests, the measurement harness). Defaults to the current island's. */
  key?: Key;
}

interface Voice {
  ctx: BaseAudioContext;
  out: AudioNode;
  noiseBuf: AudioBuffer;
  t: number;
  v: number;
  key: Key;
  step: number;
  rung: Rung;
  /** Counts up on every play of this sting: picks the timbre variant. */
  turn: number;
}

interface Recipe {
  dur: number;
  limit: number;
  play: (c: Voice) => void;
}

/** The key the island's music is in right now. */
export function currentKey(): Key {
  const m = MOODS[getMusicMood()] ?? MOODS.breezy;
  return { root: m.root, scale: m.scale };
}

const hz = midiToFreq;
/** Small drift so repeats are never sample-identical. */
const drift = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/** The ladder's own voice: a mallet (or a pluck, by turn) with a glassy bell on top. */
function glass(c: Voice, t: number, midi: number, vel: number, dur: number, pan: number): void {
  const f = hz(midi);
  const g = vel * c.v * drift(0.06);
  if (c.turn % 3 === 1) pluck(c.ctx, c.out, t, f, 0.15 * g, Math.max(0.3, dur * 0.9), pan);
  else marimba(c.ctx, c.out, t, f, 0.19 * g, Math.max(0.25, dur * 0.8), pan);
  fmBell(c.ctx, c.out, t, { freq: f, dur: Math.max(0.3, dur), gain: 0.07 * g, ratio: c.turn % 2 ? 4 : 3, index: 1, pan });
}

const STINGS: Record<StingName, Recipe> = {
  /** Anticipation: a soft wooden "tok" the instant a checkbox is pressed. */
  check: {
    dur: 0.12,
    limit: 3,
    play: (c) => {
      const f = hz(pentatonicMidi(c.key, 5 + [0, 2, 1, 3][c.turn % 4]));
      tone(c.ctx, c.out, c.t, { type: 'sine', freq: f * 0.55, freqEnd: f, glide: 0.035, dur: 0.09, gain: 0.2 * c.v, attack: 0.002 });
      marimba(c.ctx, c.out, c.t + 0.012, f, 0.1 * c.v * drift(0.08), 0.14, c.turn % 2 ? 0.15 : -0.15);
    }
  },
  /** Impact: this completion's note of the day's tune. */
  combo: {
    dur: 1.2,
    limit: 3,
    play: (raw) => {
      const grand = raw.rung === 'big' || raw.rung === 'milestone' || raw.rung === 'spectacle';
      // the full figure has many voices at once: trimmed so its peak sits with the other fanfares
      const c = grand ? { ...raw, v: raw.v * 0.8 } : raw;
      const notes = comboFigure(c.key, c.step, c.rung);
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        const t = c.t + n.at;
        const pan = Math.sin((i + c.turn) * 1.9) * 0.35;
        switch (n.role) {
          case 'main':
            glass(c, t, n.midi, n.vel, n.dur, 0);
            break;
          case 'grace':
          case 'echo':
            glass(c, t, n.midi, n.vel * 0.8, n.dur, pan);
            break;
          case 'harmony':
            tone(c.ctx, c.out, t, { type: 'triangle', freq: hz(n.midi), dur: n.dur, gain: 0.07 * n.vel * c.v, attack: 0.006, filter: { type: 'lowpass', freq: 1800, q: 0.6 } });
            break;
          case 'shimmer':
            tone(c.ctx, c.out, t, { type: 'sine', freq: hz(n.midi), dur: n.dur, gain: 0.055 * n.vel * c.v, attack: 0.012, sustain: 0.5, release: 0.6, pan });
            break;
          case 'bass':
            tone(c.ctx, c.out, t, { type: 'sine', freq: hz(n.midi), dur: n.dur, gain: 0.16 * n.vel * c.v, attack: 0.006 });
            break;
        }
      }
      if (c.rung !== 'tick') {
        // the felt part of the hit: a short soft thump under the first note
        const deep = grand ? 1 : c.rung === 'burst' ? 0.75 : 0.5;
        tone(c.ctx, c.out, c.t, { type: 'sine', freq: 170, freqEnd: 68, glide: 0.07, dur: 0.11, gain: 0.2 * deep * c.v, attack: 0.002 });
      }
      if (c.rung === 'burst' || grand) {
        noise(c.ctx, c.noiseBuf, c.out, c.t + (grand ? 0.16 : 0.07), { filter: 'highpass', freq: 7000, dur: grand ? 0.7 : 0.35, gain: (grand ? 0.045 : 0.03) * c.v, attack: 0.02 });
      }
    }
  },
  /** Payout: one coin landing in the HUD. Climbs the scale as the pieces arrive. */
  coinTick: {
    dur: 0.14,
    limit: 6,
    play: (c) => {
      const s = 10 + (c.step % 6);
      const pan = c.turn % 2 ? 0.2 : -0.2;
      tone(c.ctx, c.out, c.t, { type: 'sine', freq: hz(pentatonicMidi(c.key, s)), dur: 0.05, gain: 0.1 * c.v, attack: 0.001, pan });
      tone(c.ctx, c.out, c.t + 0.032, { type: 'sine', freq: hz(pentatonicMidi(c.key, s + 2)), dur: 0.11, gain: 0.1 * c.v * drift(0.08), attack: 0.001, pan });
    }
  },
  /** Payout: one star landing in the HUD. */
  starTick: {
    dur: 0.45,
    limit: 4,
    play: (c) => {
      const s = 10 + ((c.step * 2) % 6);
      fmBell(c.ctx, c.out, c.t, { freq: hz(pentatonicMidi(c.key, s)), dur: 0.4, gain: 0.085 * c.v, ratio: 4, index: 0.9, pan: -0.25 });
      fmBell(c.ctx, c.out, c.t + 0.05, { freq: hz(pentatonicMidi(c.key, s + 3)), dur: 0.42, gain: 0.07 * c.v * drift(0.08), ratio: 4, index: 0.8, pan: 0.25 });
    }
  },
  /** Payout: XP reaching the level ring. */
  xpTick: {
    dur: 0.1,
    limit: 3,
    play: (c) => {
      tone(c.ctx, c.out, c.t, { type: 'triangle', freq: hz(pentatonicMidi(c.key, 5 + (c.step % 5))), dur: 0.09, gain: 0.09 * c.v, attack: 0.002, filter: { type: 'lowpass', freq: 2400, q: 0.6 } });
    }
  },
  /** First task of the day: a small sunrise. */
  firstToday: {
    dur: 1.5,
    limit: 1,
    play: (c) => {
      for (const s of [0, 3]) tone(c.ctx, c.out, c.t, { type: 'sine', freq: hz(pentatonicMidi(c.key, s)), dur: 1.4, gain: 0.05 * c.v, attack: 0.3, sustain: 0.8, release: 0.7 });
      [0, 2, 4, 5].forEach((s, i) => fmBell(c.ctx, c.out, c.t + 0.1 + i * 0.15, { freq: hz(pentatonicMidi(c.key, s + 5)), dur: 0.8, gain: (0.06 + i * 0.012) * c.v, ratio: 2, index: 0.8, pan: -0.4 + i * 0.27 }));
    }
  },
  /** The Today list is empty: a resolved, settled cadence. */
  dayClear: {
    dur: 2.4,
    limit: 1,
    play: (c) => {
      for (const s of [1, 3, 6]) fmBell(c.ctx, c.out, c.t, { freq: hz(pentatonicMidi(c.key, s)), dur: 0.7, gain: 0.06 * c.v, ratio: 2, index: 0.7 });
      [0, 2, 5, 7].forEach((s, i) => {
        const t = c.t + 0.4 + i * 0.05;
        fmBell(c.ctx, c.out, t, { freq: hz(pentatonicMidi(c.key, s)), dur: 1.8, gain: 0.065 * c.v, ratio: 3.5, index: 0.7, pan: (i - 1.5) * 0.3 });
        tone(c.ctx, c.out, t, { type: 'sine', freq: hz(pentatonicMidi(c.key, s)), dur: 1.7, gain: 0.03 * c.v, attack: 0.02, sustain: 0.6, release: 1 });
      });
      tone(c.ctx, c.out, c.t + 0.4, { type: 'sine', freq: hz(c.key.root - 24), dur: 1.2, gain: 0.14 * c.v, attack: 0.01 });
      fmBell(c.ctx, c.out, c.t + 1.0, { freq: hz(pentatonicMidi(c.key, 10)), dur: 1.2, gain: 0.04 * c.v, ratio: 4, index: 0.6 });
    }
  },
  /** Streak milestone: a quick climb with a bright landing. */
  streak: {
    dur: 1.2,
    limit: 1,
    play: (c) => {
      const n = Math.min(8, 3 + Math.max(1, c.step));
      for (let i = 0; i < n; i++) {
        const last = i === n - 1;
        fmBell(c.ctx, c.out, c.t + i * 0.05, { freq: hz(pentatonicMidi(c.key, 3 + i)), dur: last ? 0.9 : 0.3, gain: (last ? 0.1 : 0.06) * c.v, ratio: 3.5, index: 1.1, pan: (i / Math.max(1, n - 1)) * 0.8 - 0.4 });
      }
      noise(c.ctx, c.noiseBuf, c.out, c.t + n * 0.05, { filter: 'highpass', freq: 6500, dur: 0.6, gain: 0.04 * c.v, attack: 0.02 });
    }
  },
  /** Variable reward: the held breath before a drop, gift or blossom opens. Ends just before the reveal. */
  suspense: {
    dur: 0.95,
    limit: 1,
    play: (c) => {
      let at = 0;
      for (let i = 0; i < 10; i++) {
        const k = i / 9;
        fmBell(c.ctx, c.out, c.t + at, { freq: hz(pentatonicMidi(c.key, 5 + (i % 2) + (i > 6 ? 1 : 0))), dur: 0.16, gain: (0.03 + 0.045 * k) * c.v, ratio: 3.5, index: 0.8, pan: i % 2 ? 0.3 : -0.3 });
        at += 0.13 - 0.085 * k;
      }
      noise(c.ctx, c.noiseBuf, c.out, c.t, { filter: 'bandpass', freq: 800, freqEnd: 5200, q: 1.6, dur: 0.9, gain: 0.045 * c.v, attack: 0.78 });
    }
  }
};

const turns = new Map<StingName, number>();
const active = new Map<StingName, number[]>();

function reserve(name: StingName, t: number, limit: number, dur: number): boolean {
  const ends = (active.get(name) ?? []).filter((e) => e > t);
  if (ends.length >= limit) {
    active.set(name, ends);
    return false;
  }
  ends.push(t + dur);
  active.set(name, ends);
  return true;
}

/** Play a reward sting. Silently ignored before audio is unlocked or without Web Audio. Returns whether it was scheduled. */
export function playSting(name: StingName, opts: StingOpts = {}): boolean {
  const recipe = STINGS[name];
  if (!recipe) return false;
  const e = getEngine();
  if (!e) return false;
  const t = e.ctx.currentTime + 0.005 + Math.max(0, opts.delay ?? 0);
  if (!reserve(name, t, recipe.limit, recipe.dur)) return false;
  const v = Math.min(1.5, Math.max(0, opts.volume ?? 1));
  if (v === 0) return false;
  const turn = turns.get(name) ?? 0;
  turns.set(name, turn + 1);
  try {
    recipe.play({ ctx: e.ctx, out: e.sfx, noiseBuf: e.noise, t, v: v * STING_TRIM[name], key: opts.key ?? currentKey(), step: Math.max(0, Math.floor(opts.step ?? 0)), rung: opts.rung ?? 'pop', turn });
  } catch {
    /* a failed sound must never break gameplay */
    return false;
  }
  return true;
}

/** Test helper: forget voice reservations and variant turns. */
export function __resetStingsForTests(): void {
  turns.clear();
  active.clear();
}
