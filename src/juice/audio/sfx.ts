/**
 * Synthesized sound effects. Every name in SFX_NAMES has a recipe here.
 * Recipes are tiny graphs (oscillators, FM bells, filtered noise) built at play time.
 */
import { SFX_NAMES, type SfxName } from '../../core/events';
import { getEngine } from './engine';
import { SFX_TRIM } from './mix';
import { fmBell, marimba, noise, pluck, semi, tone } from './synth';

export interface SfxCtx {
  ctx: BaseAudioContext;
  out: AudioNode;
  noiseBuf: AudioBuffer;
  /** Start time. */
  t: number;
  /** Pitch multiplier (1 = default). */
  p: number;
  /** Volume multiplier. */
  v: number;
}

export interface SfxRecipe {
  /** Approximate length in seconds (for voice limiting). */
  dur: number;
  /** Max simultaneous instances. */
  limit: number;
  /** Random detune spread in semitones for variety. */
  spread: number;
  play: (c: SfxCtx) => void;
}

const C5 = 523.25;
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export const SFX: Record<SfxName, SfxRecipe> = {
  tap: {
    dur: 0.08,
    limit: 4,
    spread: 0.6,
    play: ({ ctx, out, t, p, v }) => {
      tone(ctx, out, t, { type: 'sine', freq: 900 * p, freqEnd: 640 * p, dur: 0.07, gain: 0.22 * v, attack: 0.002 });
    }
  },
  open: {
    dur: 0.3,
    limit: 2,
    spread: 0.3,
    play: ({ ctx, out, noiseBuf, t, p, v }) => {
      pluck(ctx, out, t, 784 * p, 0.18 * v, 0.25);
      pluck(ctx, out, t + 0.06, 1046.5 * p, 0.18 * v, 0.3);
      noise(ctx, noiseBuf, out, t, { filter: 'bandpass', freq: 900, freqEnd: 3000, q: 1.4, dur: 0.18, gain: 0.05 * v, attack: 0.05 });
    }
  },
  close: {
    dur: 0.3,
    limit: 2,
    spread: 0.3,
    play: ({ ctx, out, noiseBuf, t, p, v }) => {
      pluck(ctx, out, t, 1046.5 * p, 0.15 * v, 0.2);
      pluck(ctx, out, t + 0.06, 784 * p, 0.15 * v, 0.28);
      noise(ctx, noiseBuf, out, t, { filter: 'bandpass', freq: 2600, freqEnd: 800, q: 1.4, dur: 0.16, gain: 0.04 * v, attack: 0.04 });
    }
  },
  toggle: {
    dur: 0.1,
    limit: 3,
    spread: 0.4,
    play: ({ ctx, out, t, p, v }) => {
      tone(ctx, out, t, { type: 'triangle', freq: 1320 * p, dur: 0.05, gain: 0.16 * v, attack: 0.001 });
      tone(ctx, out, t + 0.035, { type: 'triangle', freq: 1760 * p, dur: 0.06, gain: 0.12 * v, attack: 0.001 });
    }
  },
  add: {
    dur: 0.35,
    limit: 2,
    spread: 0.4,
    play: ({ ctx, out, t, p, v }) => {
      tone(ctx, out, t, { type: 'sine', freq: 380 * p, freqEnd: 940 * p, glide: 0.11, dur: 0.16, gain: 0.26 * v, attack: 0.004 });
      fmBell(ctx, out, t + 0.1, { freq: 1568 * p, dur: 0.35, gain: 0.09 * v, ratio: 3.5, index: 1 });
    }
  },
  complete: {
    dur: 1.4,
    limit: 2,
    spread: 0,
    play: ({ ctx, out, noiseBuf, t, p, v }) => {
      // Bright rising arpeggio (major pentatonic) ending in a shimmering chord.
      const root = C5 * p;
      const steps = [0, 4, 7, 12, 16];
      steps.forEach((s, i) => {
        const tt = t + i * 0.065;
        fmBell(ctx, out, tt, { freq: root * semi(s), dur: 0.45 + i * 0.08, gain: (0.13 + i * 0.012) * v, ratio: 3, index: 1.2, pan: -0.3 + i * 0.15 });
        tone(ctx, out, tt, { type: 'triangle', freq: root * semi(s) * 0.5, dur: 0.22, gain: 0.08 * v, attack: 0.003 });
      });
      const ct = t + steps.length * 0.065 + 0.02;
      for (const s of [12, 16, 19, 24]) {
        tone(ctx, out, ct, { type: 'sine', freq: root * semi(s), dur: 0.9, gain: 0.06 * v, attack: 0.01, sustain: 0.5, release: 0.6 });
      }
      noise(ctx, noiseBuf, out, ct, { filter: 'highpass', freq: 7000, dur: 0.7, gain: 0.05 * v, attack: 0.02 });
    }
  },
  undo: {
    dur: 0.35,
    limit: 2,
    spread: 0.2,
    play: ({ ctx, out, t, p, v }) => {
      const f = { type: 'lowpass' as BiquadFilterType, freq: 1800, q: 0.5 };
      tone(ctx, out, t, { type: 'triangle', freq: 659 * p, dur: 0.16, gain: 0.16 * v, filter: f });
      tone(ctx, out, t + 0.11, { type: 'triangle', freq: 523 * p, dur: 0.24, gain: 0.14 * v, filter: f });
    }
  },
  coin: {
    dur: 0.14,
    limit: 8,
    spread: 0.25,
    play: ({ ctx, out, t, p, v }) => {
      tone(ctx, out, t, { type: 'sine', freq: 1975.5 * p, dur: 0.05, gain: 0.1 * v, attack: 0.001 });
      tone(ctx, out, t + 0.035, { type: 'sine', freq: 2637 * p, dur: 0.11, gain: 0.1 * v, attack: 0.001 });
    }
  },
  star: {
    dur: 0.5,
    limit: 3,
    spread: 0.2,
    play: ({ ctx, out, t, p, v }) => {
      [19, 24, 28].forEach((s, i) => fmBell(ctx, out, t + i * 0.055, { freq: C5 * p * semi(s), dur: 0.4, gain: 0.08 * v, ratio: 4, index: 0.9, pan: (i - 1) * 0.4 }));
    }
  },
  drop: {
    dur: 0.6,
    limit: 2,
    spread: 0.2,
    play: ({ ctx, out, t, p, v }) => {
      tone(ctx, out, t, { type: 'sine', freq: 300 * p, freqEnd: 620 * p, glide: 0.14, dur: 0.2, gain: 0.22 * v });
      fmBell(ctx, out, t + 0.14, { freq: 1046.5 * p, dur: 0.5, gain: 0.12 * v, ratio: 2.5, index: 1.4 });
      fmBell(ctx, out, t + 0.2, { freq: 1568 * p, dur: 0.5, gain: 0.08 * v, ratio: 2.5, index: 1.2 });
    }
  },
  rareDrop: {
    dur: 1.6,
    limit: 1,
    spread: 0,
    play: ({ ctx, out, noiseBuf, t, p, v }) => {
      for (let i = 0; i < 9; i++) {
        fmBell(ctx, out, t + i * 0.055, { freq: C5 * p * semi(PENTA[i]), dur: 0.6, gain: 0.08 * v, ratio: 3.5 + (i % 3) * 0.5, index: 1.4, pan: Math.sin(i * 1.7) * 0.6 });
      }
      noise(ctx, noiseBuf, out, t + 0.1, { filter: 'highpass', freq: 6500, freqEnd: 9500, dur: 1.2, gain: 0.06 * v, attack: 0.3 });
      for (const s of [0, 7, 16, 24]) tone(ctx, out, t + 0.5, { type: 'sine', freq: C5 * p * semi(s), dur: 1.1, gain: 0.05 * v, attack: 0.08, sustain: 0.7, release: 0.6 });
    }
  },
  levelUp: {
    dur: 1.8,
    limit: 1,
    spread: 0,
    play: ({ ctx, out, t, p, v }) => {
      // Soft brass-like fanfare: G4 C5 E5 | G5 held over a C major chord.
      const brass = (freq: number, at: number, dur: number, gain: number) =>
        tone(ctx, out, at, { type: 'sawtooth', freq, dur, gain, attack: 0.03, sustain: 0.7, release: Math.min(0.4, dur * 0.5), filter: { type: 'lowpass', freq: freq * 3, q: 0.8 } });
      const r = p;
      brass(392 * r, t, 0.16, 0.12 * v);
      brass(523.25 * r, t + 0.14, 0.16, 0.12 * v);
      brass(659.25 * r, t + 0.28, 0.16, 0.12 * v);
      brass(783.99 * r, t + 0.42, 1.2, 0.14 * v);
      for (const f of [261.63, 329.63, 392]) brass(f * r, t + 0.42, 1.2, 0.06 * v);
      fmBell(ctx, out, t + 0.42, { freq: 1568 * r, dur: 1.1, gain: 0.07 * v, ratio: 3.5, index: 1 });
      [0, 0.25].forEach((d) => tone(ctx, out, t + 0.42 + d, { type: 'sine', freq: 130.8 * r, dur: 0.3, gain: 0.18 * v, attack: 0.004 }));
    }
  },
  unlock: {
    dur: 2.0,
    limit: 1,
    spread: 0,
    play: ({ ctx, out, noiseBuf, t, p, v }) => {
      // Magical swell: pad chord with an opening filter, then a glittering glissando.
      for (const s of [0, 4, 7, 11, 14]) {
        tone(ctx, out, t, {
          type: 'sawtooth',
          freq: 261.63 * p * semi(s),
          dur: 1.8,
          gain: 0.045 * v,
          attack: 0.6,
          sustain: 0.8,
          release: 0.7,
          detune: (s % 2 ? 6 : -6),
          filter: { type: 'lowpass', freq: 300, freqEnd: 3200, q: 1.5 }
        });
      }
      for (let i = 0; i < 8; i++) fmBell(ctx, out, t + 0.55 + i * 0.06, { freq: C5 * p * semi(PENTA[i + 2]), dur: 0.7, gain: 0.07 * v, ratio: 3.5, index: 1.1, pan: (i / 7) * 1.2 - 0.6 });
      noise(ctx, noiseBuf, out, t, { filter: 'bandpass', freq: 1500, freqEnd: 8000, q: 2, dur: 1.4, gain: 0.04 * v, attack: 0.7 });
    }
  },
  purchase: {
    dur: 0.6,
    limit: 2,
    spread: 0.2,
    play: ({ ctx, out, noiseBuf, t, p, v }) => {
      noise(ctx, noiseBuf, out, t, { filter: 'bandpass', freq: 3200, q: 2, dur: 0.08, gain: 0.12 * v, attack: 0.002 });
      tone(ctx, out, t, { type: 'sine', freq: 180 * p, freqEnd: 90 * p, dur: 0.12, gain: 0.18 * v });
      fmBell(ctx, out, t + 0.07, { freq: 1318.5 * p, dur: 0.4, gain: 0.11 * v, ratio: 3.5, index: 1.3 });
      fmBell(ctx, out, t + 0.15, { freq: 1975.5 * p, dur: 0.5, gain: 0.1 * v, ratio: 3.5, index: 1.3 });
    }
  },
  error: {
    dur: 0.35,
    limit: 2,
    spread: 0,
    play: ({ ctx, out, t, p, v }) => {
      const f = { type: 'lowpass' as BiquadFilterType, freq: 900, q: 0.6 };
      tone(ctx, out, t, { type: 'square', freq: 311 * p, dur: 0.12, gain: 0.07 * v, filter: f });
      tone(ctx, out, t + 0.12, { type: 'square', freq: 262 * p, dur: 0.2, gain: 0.07 * v, filter: f });
    }
  },
  footstep: {
    dur: 0.08,
    limit: 3,
    spread: 2,
    play: ({ ctx, out, noiseBuf, t, p, v }) => {
      noise(ctx, noiseBuf, out, t, { filter: 'lowpass', freq: 700 * p, q: 0.8, dur: 0.06, gain: 0.09 * v, attack: 0.003 });
      tone(ctx, out, t, { type: 'sine', freq: 110 * p, freqEnd: 70 * p, dur: 0.05, gain: 0.06 * v });
    }
  },
  splash: {
    dur: 0.7,
    limit: 2,
    spread: 0.5,
    play: ({ ctx, out, noiseBuf, t, p, v }) => {
      noise(ctx, noiseBuf, out, t, { filter: 'bandpass', freq: 2400 * p, freqEnd: 500, q: 0.9, dur: 0.45, gain: 0.16 * v, attack: 0.005 });
      for (let i = 0; i < 4; i++) {
        const f = (500 + Math.random() * 600) * p;
        tone(ctx, out, t + 0.12 + i * 0.07 + Math.random() * 0.03, { type: 'sine', freq: f, freqEnd: f * 1.8, dur: 0.05, gain: 0.07 * v });
      }
    }
  },
  gift: {
    dur: 0.9,
    limit: 1,
    spread: 0.1,
    play: ({ ctx, out, t, p, v }) => {
      tone(ctx, out, t, { type: 'sine', freq: 320 * p, freqEnd: 1100 * p, glide: 0.06, dur: 0.08, gain: 0.18 * v });
      [7, 12, 16, 19].forEach((s, i) => fmBell(ctx, out, t + 0.08 + i * 0.08, { freq: C5 * p * semi(s), dur: 0.55, gain: 0.09 * v, ratio: 2, index: 1.2, pan: (i - 1.5) * 0.3 }));
    }
  },
  questOffer: {
    dur: 0.5,
    limit: 1,
    spread: 0.1,
    play: ({ ctx, out, t, p, v }) => {
      marimba(ctx, out, t, 587.3 * p, 0.2 * v, 0.35);
      marimba(ctx, out, t + 0.13, 784 * p, 0.2 * v, 0.45);
    }
  },
  questComplete: {
    dur: 0.9,
    limit: 1,
    spread: 0,
    play: ({ ctx, out, t, p, v }) => {
      [0, 4, 7, 12].forEach((s, i) => marimba(ctx, out, t + i * 0.09, C5 * p * semi(s), 0.2 * v, 0.4, (i - 1.5) * 0.25));
      fmBell(ctx, out, t + 0.36, { freq: C5 * 2 * p * semi(4), dur: 0.6, gain: 0.09 * v, ratio: 3.5, index: 1 });
    }
  },
  equip: {
    dur: 0.3,
    limit: 2,
    spread: 0.3,
    play: ({ ctx, out, noiseBuf, t, p, v }) => {
      noise(ctx, noiseBuf, out, t, { filter: 'bandpass', freq: 1200 * p, freqEnd: 4200 * p, q: 1.8, dur: 0.16, gain: 0.1 * v, attack: 0.04 });
      tone(ctx, out, t + 0.14, { type: 'triangle', freq: 1568 * p, dur: 0.08, gain: 0.1 * v, attack: 0.001 });
    }
  },
  place: {
    dur: 0.25,
    limit: 2,
    spread: 0.4,
    play: ({ ctx, out, noiseBuf, t, p, v }) => {
      tone(ctx, out, t, { type: 'sine', freq: 200 * p, freqEnd: 95 * p, dur: 0.16, gain: 0.3 * v, attack: 0.002 });
      noise(ctx, noiseBuf, out, t, { filter: 'lowpass', freq: 1400, q: 0.7, dur: 0.06, gain: 0.1 * v, attack: 0.001 });
      marimba(ctx, out, t + 0.02, 440 * p, 0.08 * v, 0.2);
    }
  },
  pickup: {
    dur: 0.25,
    limit: 3,
    spread: 0.4,
    play: ({ ctx, out, t, p, v }) => {
      tone(ctx, out, t, { type: 'sine', freq: 520 * p, freqEnd: 1040 * p, glide: 0.09, dur: 0.12, gain: 0.2 * v });
      tone(ctx, out, t + 0.09, { type: 'triangle', freq: 1560 * p, dur: 0.1, gain: 0.08 * v, attack: 0.001 });
    }
  },
  travel: {
    dur: 1.6,
    limit: 1,
    spread: 0,
    play: ({ ctx, out, noiseBuf, t, p, v }) => {
      noise(ctx, noiseBuf, out, t, { filter: 'bandpass', freq: 400, freqEnd: 1800, q: 0.8, dur: 1.2, gain: 0.1 * v, attack: 0.5 });
      noise(ctx, noiseBuf, out, t + 0.4, { filter: 'lowpass', freq: 700, freqEnd: 300, q: 0.5, dur: 1.1, gain: 0.08 * v, attack: 0.3 });
      [24, 19, 16, 12, 7].forEach((s, i) => fmBell(ctx, out, t + 0.25 + i * 0.1, { freq: C5 * p * semi(s - 12), dur: 0.7, gain: 0.07 * v, ratio: 2, index: 0.9, pan: 0.5 - i * 0.25 }));
    }
  },
  chime: {
    dur: 1.0,
    limit: 2,
    spread: 0,
    play: ({ ctx, out, t, p, v }) => {
      const start = Math.floor(Math.random() * 4);
      for (let i = 0; i < 3; i++) {
        fmBell(ctx, out, t + i * 0.11 + Math.random() * 0.03, { freq: C5 * 2 * p * semi(PENTA[start + i * 2]), dur: 0.8, gain: 0.07 * v, ratio: 3.5, index: 0.8, pan: (Math.random() - 0.5) * 0.8 });
      }
    }
  },
  pop: {
    dur: 0.1,
    limit: 4,
    spread: 1,
    play: ({ ctx, out, t, p, v }) => {
      tone(ctx, out, t, { type: 'sine', freq: 320 * p, freqEnd: 1300 * p, glide: 0.05, dur: 0.07, gain: 0.22 * v, attack: 0.001 });
    }
  },
  whoosh: {
    dur: 0.4,
    limit: 2,
    spread: 0.5,
    play: ({ ctx, out, noiseBuf, t, p, v }) => {
      noise(ctx, noiseBuf, out, t, { filter: 'bandpass', freq: 500 * p, freqEnd: 3500 * p, q: 1.2, dur: 0.32, gain: 0.13 * v, attack: 0.12 });
    }
  }
};

const active = new Map<SfxName, number[]>();

/** Returns true if another instance of `name` may start at ctx time `t` (and reserves the slot). */
export function reserveVoice(name: SfxName, t: number, limit: number, dur: number, table: Map<SfxName, number[]> = active): boolean {
  const ends = (table.get(name) ?? []).filter((e) => e > t);
  if (ends.length >= limit) {
    table.set(name, ends);
    return false;
  }
  ends.push(t + dur);
  table.set(name, ends);
  return true;
}

/** Play a sound effect. Silently ignored before audio is unlocked or without Web Audio. */
export function playSfx(name: SfxName, opts: { pitch?: number; volume?: number; delay?: number } = {}): void {
  const recipe = SFX[name];
  if (!recipe) return;
  const e = getEngine();
  if (!e) return;
  const t = e.ctx.currentTime + 0.005 + Math.max(0, opts.delay ?? 0);
  if (!reserveVoice(name, t, recipe.limit, recipe.dur)) return;
  const jitter = recipe.spread > 0 ? semi((Math.random() * 2 - 1) * recipe.spread) : 1;
  const p = Math.min(4, Math.max(0.25, (opts.pitch ?? 1) * jitter));
  const v = Math.min(1.5, Math.max(0, opts.volume ?? 1));
  if (v === 0) return;
  try {
    recipe.play({ ctx: e.ctx, out: e.sfx, noiseBuf: e.noise, t, p, v: v * SFX_TRIM[name] });
  } catch {
    /* a failed sound must never break gameplay */
  }
}

export const SFX_LIST: readonly SfxName[] = SFX_NAMES;
