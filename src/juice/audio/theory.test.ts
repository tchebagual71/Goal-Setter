import { describe, expect, it } from 'vitest';
import { MOOD_NAMES, MOODS } from './moods';
import {
  barKey,
  chordMidi,
  composeSection,
  DAY_PHASES,
  degreeToMidi,
  FORM_LENGTH,
  leadBars,
  makeSignature,
  midiToFreq,
  scaleRange,
  sectionRole,
  signatureSeed,
  swingBeat,
  variantFor,
  type Phrase
} from './theory';

const sigOf = (m: (typeof MOOD_NAMES)[number]) => makeSignature(MOODS[m], signatureSeed(m, MOODS[m]));
const leadOf = (p: Phrase) => p.events.filter((e) => e.voice === 'lead');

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

});

describe('island signatures', () => {
  it('are deterministic per island seed', () => {
    for (const m of MOOD_NAMES) {
      expect(sigOf(m)).toEqual(sigOf(m));
      expect(signatureSeed(m, MOODS[m])).toBe(signatureSeed(m, MOODS[m]));
    }
    // a different seed gives a different tune for the same mood
    const a = makeSignature(MOODS.breezy, 1);
    const tunes = new Set([1, 2, 3, 4, 5, 6].map((seed) => makeSignature(MOODS.breezy, seed).statement.map(barKey).join('|')));
    expect(makeSignature(MOODS.breezy, 1)).toEqual(a);
    expect(tunes.size).toBeGreaterThan(3);
  });

  it('give all eight islands a different hook and a different full statement', () => {
    const hooks = new Set(MOOD_NAMES.map((m) => barKey(sigOf(m).hook)));
    const statements = new Set(MOOD_NAMES.map((m) => sigOf(m).statement.map(barKey).join('|')));
    expect(hooks.size).toBe(MOOD_NAMES.length);
    expect(statements.size).toBe(MOOD_NAMES.length);
  });

  it('build a shaped, singable hook: fills the bar, has a leap, ends on a long open chord tone', () => {
    for (const m of MOOD_NAMES) {
      const spec = MOODS[m];
      const { hook, statement, cadence } = sigOf(m);
      const eighths = spec.beatsPerBar * 2;
      expect(hook.length, m).toBeGreaterThanOrEqual(3);
      expect(hook.reduce((s, n) => s + n.len, 0), m).toBe(eighths);
      const degs = hook.map((n) => n.deg);
      expect(new Set(degs).size, m).toBeGreaterThan(1);
      expect(Math.max(...degs) - Math.min(...degs), m).toBeGreaterThanOrEqual(2);
      const last = hook[hook.length - 1];
      expect(last.len, m).toBeGreaterThanOrEqual(2);
      // the hook stays open (not the tonic); the statement closes on a long note
      expect(((last.deg % 7) + 7) % 7, m).not.toBe(0);
      expect(statement).toHaveLength(4);
      expect(statement[0]).toEqual(hook);
      expect(statement[3][0].len, m).toBeGreaterThanOrEqual(eighths - 2);
      expect([0, 7]).toContain(cadence);
      // melody register stays between an octave below and two octaves above the tonic octave
      for (const bar of statement) for (const n of bar) {
        expect(n.deg, m).toBeGreaterThanOrEqual(-3);
        expect(n.deg, m).toBeLessThanOrEqual(7);
      }
    }
  });
});

describe('section composer', () => {
  it('is a pure function of island, section index and time of day', () => {
    for (const m of MOOD_NAMES) {
      const spec = MOODS[m];
      for (const index of [0, 1, 5, 17, 123]) {
        for (const phase of DAY_PHASES) {
          const v = variantFor(spec, phase);
          expect(composeSection(spec, sigOf(m), index, v)).toEqual(composeSection(spec, sigOf(m), index, v));
        }
      }
    }
  });

  it('keeps every event inside the section and in the scale', () => {
    for (const m of MOOD_NAMES) {
      const spec = MOODS[m];
      const allowed = new Set(scaleRange(spec.root, spec.scale, 0, 127).map((x) => x % 12));
      for (let index = 0; index < 40; index++) {
        for (const phase of DAY_PHASES) {
          const p = composeSection(spec, sigOf(m), index, variantFor(spec, phase));
          expect(p.beats).toBe(4 * spec.beatsPerBar);
          expect(p.index).toBe(index);
          expect(p.events.length).toBeGreaterThan(4);
          // One assertion per section, not per note: tens of thousands of expect() calls took seconds on their own.
          const bad = p.events.filter(
            (e) => !(e.beat >= 0 && e.beat < p.beats && e.dur > 0 && e.vel > 0 && (e.voice === 'perc' || allowed.has(e.midi % 12)))
          );
          expect(bad, `${m} ${index} ${phase}`).toEqual([]);
        }
      }
    }
  });

  it('opens every form cycle with the plain statement of the tune', () => {
    for (const m of MOOD_NAMES) {
      const spec = MOODS[m];
      const sig = sigOf(m);
      for (const cycle of [0, 1, 2, 9]) {
        const p = composeSection(spec, sig, cycle * FORM_LENGTH);
        expect(p.role).toBe('statement');
        expect(leadBars(p, spec).map(barKey)).toEqual(sig.statement.map(barKey));
      }
    }
  });

  it('brings the hook back, note for note, in most sections (recurrence)', () => {
    for (const m of MOOD_NAMES) {
      const spec = MOODS[m];
      const sig = sigOf(m);
      const hook = barKey(sig.hook);
      let withHook = 0;
      let longestGap = 0;
      let gap = 0;
      const total = FORM_LENGTH * 6;
      for (let index = 0; index < total; index++) {
        const p = composeSection(spec, sig, index);
        const bars = leadBars(p, spec);
        const found = bars.map((b, i) => (barKey(b) === hook ? i : -1)).filter((i) => i >= 0);
        // the phrase's own bookkeeping matches what is really in the notes
        for (const b of p.hookBars) expect(found, `${m} #${index}`).toContain(b);
        if (p.hookBars.length > 0) {
          withHook++;
          gap = 0;
        } else {
          gap++;
          longestGap = Math.max(longestGap, gap);
        }
      }
      expect(withHook / total, m).toBeGreaterThanOrEqual(0.55);
      // never more than two sections (about half a minute) without hearing the hook
      expect(longestGap, m).toBeLessThanOrEqual(2);
    }
  });

  it('states, varies and answers the tune and leaves room to breathe', () => {
    for (const m of MOOD_NAMES) {
      const seed = sigOf(m).seed;
      for (const cycle of [0, 1, 2, 3]) {
        const roles = Array.from({ length: FORM_LENGTH }, (_, i) => sectionRole(seed, cycle * FORM_LENGTH + i));
        for (const r of ['statement', 'varied', 'answer', 'develop', 'rest'] as const) expect(roles, `${m} c${cycle}`).toContain(r);
        expect(roles.filter((r) => r === 'rest').length).toBeLessThanOrEqual(3);
      }
    }
    const spec = MOODS.breezy;
    const sig = sigOf('breezy');
    const byRole = new Map<string, Phrase>();
    for (let i = 0; i < FORM_LENGTH; i++) {
      const p = composeSection(spec, sig, i);
      if (!byRole.has(p.role)) byRole.set(p.role, p);
    }
    expect(leadOf(byRole.get('rest') as Phrase)).toHaveLength(0);
    // the answer opens with the reply, then the hook returns in bar 3
    const answer = leadBars(byRole.get('answer') as Phrase, spec);
    expect(barKey(answer[0])).not.toBe(barKey(sig.hook));
    expect(barKey(answer[2])).toBe(barKey(sig.hook));
    // a varied section starts as the tune and then departs from the plain statement
    const varied = leadBars(byRole.get('varied') as Phrase, spec);
    expect(barKey(varied[0])).toBe(barKey(sig.hook));
  });

  it('keeps changing over an hour of sections while the outline stays', () => {
    for (const m of MOOD_NAMES) {
      const spec = MOODS[m];
      const sig = sigOf(m);
      // ~300 sections is more than an hour at any island tempo
      const fingerprints = new Set<string>();
      const cycles = new Set<string>();
      for (let c = 0; c < 18; c++) {
        let cycleKey = '';
        for (let i = 0; i < FORM_LENGTH; i++) {
          const p = composeSection(spec, sig, c * FORM_LENGTH + i);
          const key = p.role + '/' + p.progression.join(',') + '/' + leadBars(p, spec).map(barKey).join('|') + '/' + p.events.length;
          fingerprints.add(key);
          cycleKey += key + '\n';
        }
        cycles.add(cycleKey);
      }
      // no two form cycles are the same, and there are many distinct sections
      expect(cycles.size, m).toBe(18);
      expect(fingerprints.size, m).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('time-of-day variants', () => {
  it('maps each phase to its arrangement', () => {
    for (const m of MOOD_NAMES) {
      const spec = MOODS[m];
      const day = variantFor(spec, 'day');
      expect(day).toMatchObject({ phase: 'day', tempoMul: 1, lead: spec.lead, leadOctave: 0, chordStyle: spec.chordStyle, perc: spec.perc, level: 1 });
      const dawn = variantFor(spec, 'dawn');
      const dusk = variantFor(spec, 'dusk');
      const night = variantFor(spec, 'night');
      expect([dawn.phase, dusk.phase, night.phase]).toEqual(['dawn', 'dusk', 'night']);
      // slower away from midday, slowest at night; darker toward night
      expect(night.tempoMul).toBeLessThan(dawn.tempoMul);
      expect(dawn.tempoMul).toBeLessThan(dusk.tempoMul);
      expect(dusk.tempoMul).toBeLessThan(1);
      expect(night.brightness).toBeLessThan(dusk.brightness);
      expect(dusk.brightness).toBeLessThan(dawn.brightness);
      expect(dawn.brightness).toBeLessThan(day.brightness);
      // different lead instrument from the day in every other phase
      for (const v of [dawn, dusk, night]) expect(v.lead, `${m} ${v.phase}`).not.toBe(day.lead);
      expect(dawn.perc).toBe('none');
      expect(night.perc).toBe('none');
      expect(night.pad).toBe(true);
      expect(night.leadOctave).toBe(spec.root >= 74 ? -1 : 0);
    }
    expect(variantFor(MOODS.sunny, 'dusk').perc).toBe('shaker');
    expect(variantFor(MOODS.breezy, 'dusk').perc).toBe('none');
    expect(variantFor(MOODS.mellow, 'dusk').lead).toBe('kalimba');
  });

  it('never changes the tune: same melody at dawn, day, dusk and night (octave aside)', () => {
    for (const m of MOOD_NAMES) {
      const spec = MOODS[m];
      const sig = sigOf(m);
      for (let index = 0; index < FORM_LENGTH * 2; index++) {
        const day = variantFor(spec, 'day');
        const ref = composeSection(spec, sig, index, day);
        const refBars = leadBars(ref, spec, day).map(barKey);
        for (const phase of ['dawn', 'dusk', 'night'] as const) {
          const v = variantFor(spec, phase);
          const p = composeSection(spec, sig, index, v);
          expect(p.role).toBe(ref.role);
          expect(p.progression).toEqual(ref.progression);
          // hook, statement and reply bars are identical; only ornament density may differ elsewhere
          for (const b of ref.hookBars) expect(leadBars(p, spec, v).map(barKey)[b], `${m} #${index} ${phase}`).toBe(refBars[b]);
          if (ref.role === 'statement' || ref.role === 'answer' || ref.role === 'echo') expect(leadBars(p, spec, v).map(barKey), `${m} #${index} ${phase}`).toEqual(refBars);
          const shift = 12 * (v.leadOctave - day.leadOctave);
          if (ref.role === 'statement') expect(leadOf(p).map((e) => e.midi)).toEqual(leadOf(ref).map((e) => e.midi + shift));
        }
      }
    }
  });

  it('thins the band at night', () => {
    for (const m of MOOD_NAMES) {
      const spec = MOODS[m];
      let day = 0;
      let night = 0;
      for (let index = 0; index < FORM_LENGTH; index++) {
        const d = composeSection(spec, sigOf(m), index, variantFor(spec, 'day'));
        const n = composeSection(spec, sigOf(m), index, variantFor(spec, 'night'));
        expect(n.events.some((e) => e.voice === 'perc')).toBe(false);
        day += d.events.filter((e) => e.voice !== 'pad').length;
        night += n.events.filter((e) => e.voice !== 'pad').length;
      }
      expect(night, m).toBeLessThan(day);
    }
  });
});
