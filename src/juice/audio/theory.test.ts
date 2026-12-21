import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../core/rng';
import { MOOD_NAMES, MOODS } from './moods';
import { chordMidi, composePhrase, degreeToMidi, midiToFreq, scaleRange, swingBeat } from './theory';

describe('music theory', () => {
  it('maps degrees to midi with octave wrap', () => {
    expect(degreeToMidi(60, 'major', 0)).toBe(60);
    expect(degreeToMidi(60, 'major', 2)).toBe(64);
    expect(degreeToMidi(60, 'major', 7)).toBe(72);
    expect(degreeToMidi(60, 'major', -1)).toBe(59);
    expect(degreeToMidi(57, 'dorian', 2)).toBe(60);
  });

  it('builds chords in thirds', () => {
    expect(chordMidi(60, 'major', 0)).toEqual([60, 64, 67]);
    expect(chordMidi(60, 'major', 5)).toEqual([69, 72, 76]);
    expect(chordMidi(60, 'major', 4, 4)).toEqual([67, 71, 74, 77]);
  });

  it('frequency and ranges', () => {
    expect(midiToFreq(69)).toBeCloseTo(440);
    expect(midiToFreq(81)).toBeCloseTo(880);
    const r = scaleRange(60, 'major', 60, 72);
    expect(r).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
  });

  it('swing delays only off-beat eighths', () => {
    expect(swingBeat(1, 0.2)).toBe(1);
    expect(swingBeat(1.5, 0.2)).toBeCloseTo(1.6);
  });

  it('has 8 moods', () => {
    expect(MOOD_NAMES.sort()).toEqual(['breezy', 'dreamy', 'festive', 'mellow', 'mysterious', 'snowy', 'sunny', 'warm']);
  });

  it('composes deterministically for a seed', () => {
    for (const m of MOOD_NAMES) {
      const a = composePhrase(MOODS[m], mulberry32(42), { bars: 4, index: 1 });
      const b = composePhrase(MOODS[m], mulberry32(42), { bars: 4, index: 1 });
      expect(a).toEqual(b);
    }
  });

  it('keeps every event inside the phrase and in scale', () => {
    for (const m of MOOD_NAMES) {
      const spec = MOODS[m];
      for (const bars of [4, 8] as const) {
        const p = composePhrase(spec, mulberry32(7 + bars), { bars });
        expect(p.beats).toBe(bars * spec.beatsPerBar);
        expect(p.events.length).toBeGreaterThan(bars);
        const allowed = new Set(scaleRange(spec.root, spec.scale, 0, 127).map((x) => x % 12));
        for (const e of p.events) {
          expect(e.beat).toBeGreaterThanOrEqual(0);
          expect(e.beat).toBeLessThan(p.beats);
          expect(e.dur).toBeGreaterThan(0);
          if (e.voice !== 'perc') expect(allowed.has(e.midi % 12)).toBe(true);
        }
        // ends on a lead note in the last bar (resolution)
        expect(p.events.some((e) => e.voice === 'lead' && e.beat >= p.beats - spec.beatsPerBar)).toBe(true);
      }
    }
  });

  it('night phrases are sparser and drum-free', () => {
    let day = 0;
    let night = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const d = composePhrase(MOODS.sunny, mulberry32(seed), { bars: 4 });
      const n = composePhrase(MOODS.sunny, mulberry32(seed), { bars: 4, night: true });
      day += d.events.filter((e) => e.voice === 'lead').length;
      night += n.events.filter((e) => e.voice === 'lead').length;
      expect(n.events.some((e) => e.voice === 'perc')).toBe(false);
    }
    expect(night).toBeLessThan(day);
  });
});
