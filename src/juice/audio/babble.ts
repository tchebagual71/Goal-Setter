/**
 * Villager babble: one short vowel-ish blip per typed letter. A triangle oscillator runs through two
 * band-pass formant filters chosen from the letter's vowel colour; pitch wiggles by letter so each
 * word has a little melody. Voice-limited and throttled so fast text never turns into a buzz.
 */
import { getEngine } from './engine';
import { BABBLE_TRIM } from './mix';

/** Formant pairs (Hz) for a few soft vowels. */
export const FORMANTS = {
  a: [760, 1250],
  e: [450, 1900],
  i: [320, 2250],
  o: [480, 860],
  u: [360, 760]
} as const;
export type Vowel = keyof typeof FORMANTS;

/** Pentatonic-ish semitone offsets so letter pitches always sound consonant. */
const OFFSETS = [0, 2, 4, 7, 9, 12, 4, 7, 2, 9, -3, 0, 5];

export interface BabbleNote {
  freq: number;
  vowel: Vowel;
  dur: number;
  gain: number;
}

/** Pure: how a character should sound for a voice (null = silent: spaces, punctuation). */
export function babbleNote(char: string, voice: { pitch: number; speed: number }): BabbleNote | null {
  const c = char.toLowerCase();
  if (!/[a-z0-9\u00c0-\u024f]/.test(c)) return null;
  const code = c.charCodeAt(0);
  let vowel: Vowel;
  if ('aeiou'.includes(c)) vowel = c as Vowel;
  else vowel = (['a', 'o', 'e', 'u', 'i'] as const)[code % 5];
  const isVowel = 'aeiou'.includes(c);
  const offset = OFFSETS[code % OFFSETS.length] + (isVowel ? 2 : 0);
  const pitch = Math.min(900, Math.max(80, voice.pitch || 220));
  const speed = Math.min(2, Math.max(0.5, voice.speed || 1));
  return {
    freq: pitch * Math.pow(2, offset / 12),
    vowel,
    dur: (isVowel ? 0.075 : 0.055) / speed,
    gain: isVowel ? 0.2 : 0.14
  };
}

let lastAt = -Infinity;
let activeVoices = 0;
const MAX_VOICES = 3;

export function playBabble(char: string, voice: { pitch: number; speed: number }): void {
  const note = babbleNote(char, voice);
  if (!note) return;
  const e = getEngine();
  if (!e) return;
  const { ctx } = e;
  const now = ctx.currentTime;
  const minGap = 0.045 / Math.min(2, Math.max(0.5, voice.speed || 1));
  if (now - lastAt < minGap || activeVoices >= MAX_VOICES) return;
  lastAt = now;
  try {
    const t = now + 0.004;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const wobble = 1 + (Math.random() - 0.5) * 0.04;
    osc.frequency.setValueAtTime(note.freq * wobble * 1.04, t);
    osc.frequency.exponentialRampToValueAtTime(note.freq * wobble * 0.94, t + note.dur);
    const [f1, f2] = FORMANTS[note.vowel];
    const b1 = ctx.createBiquadFilter();
    b1.type = 'bandpass';
    b1.frequency.value = f1;
    b1.Q.value = 5;
    const b2 = ctx.createBiquadFilter();
    b2.type = 'bandpass';
    b2.frequency.value = f2;
    b2.Q.value = 7;
    const dry = ctx.createGain();
    dry.gain.value = 0.25;
    const g = ctx.createGain();
    g.gain.value = 0;
    osc.connect(b1);
    osc.connect(b2);
    osc.connect(dry);
    b1.connect(g);
    b2.connect(g);
    dry.connect(g);
    g.connect(e.voice);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(note.gain * 2.2 * BABBLE_TRIM, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);
    activeVoices++;
    osc.onended = () => {
      activeVoices = Math.max(0, activeVoices - 1);
      for (const n of [osc, b1, b2, dry, g]) n.disconnect();
    };
    osc.start(t);
    osc.stop(t + note.dur + 0.02);
  } catch {
    /* never break dialogue over a sound */
  }
}
