import { describe, expect, it } from 'vitest';
import { CONTENT } from '../content';
import type { Biome, Season } from '../core/types';
import { ATMOSPHERES, gradeFor, hexToLinear, inkMultiplier, landLayers, LAYER_EDGES, luminance, moodFor, twilight } from './atmosphere';
import { lightingAt } from './lighting';

const BIOMES = Object.keys(ATMOSPHERES) as Biome[];
const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];

describe('island atmospheres', () => {
  it('gives every island its own ink, haze and mood', () => {
    expect(new Set(CONTENT.islands.map((i) => i.biome)).size).toBe(BIOMES.length);
    expect(new Set(BIOMES.map((b) => ATMOSPHERES[b].ink)).size).toBe(BIOMES.length);
    expect(new Set(BIOMES.map((b) => ATMOSPHERES[b].haze)).size).toBe(BIOMES.length);
    expect(new Set(BIOMES.map((b) => ATMOSPHERES[b].mood)).size).toBe(BIOMES.length);
  });

  it('never uses a grey or black ink: every ink has a clear hue', () => {
    for (const b of BIOMES) {
      const c = hexToLinear(ATMOSPHERES[b].ink);
      expect(Math.max(...c) - Math.min(...c), b).toBeGreaterThan(0.12);
    }
  });
});

describe('paper layers', () => {
  const dist = (a: string, b: string) => {
    const x = hexToLinear(a);
    const y = hexToLinear(b);
    return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  };

  it('gets lighter from the shore to the crown, except where sand is the shore', () => {
    for (const b of BIOMES) {
      const l = landLayers(b, false).map((c) => luminance(hexToLinear(c)));
      for (let i = 1; i < 4; i++) if (b !== 'beach' && b !== 'orchard') expect(l[i], `${b} ${i}`).toBeGreaterThan(l[i - 1]);
    }
    expect([...LAYER_EDGES].sort((a, b) => a - b)).toEqual([...LAYER_EDGES]);
  });

  it('gives no two islands the same land, and every step can be seen, in snow too', () => {
    for (const b of BIOMES) {
      for (const o of BIOMES) {
        if (o === b) continue;
        const a = landLayers(b, false);
        const c = landLayers(o, false);
        expect(Math.max(...a.map((v, i) => dist(v, c[i]))), `${b} vs ${o}`).toBeGreaterThan(0.12);
      }
      for (const snowy of [false, true]) {
        const l = landLayers(b, snowy);
        for (let i = 1; i < 4; i++) expect(dist(l[i], l[i - 1]), `${b} ${snowy} ${i}`).toBeGreaterThan(0.03);
      }
    }
  });
});

describe('ink multiplier', () => {
  it('tints shade without crushing it: fixed brightness, every channel in range', () => {
    for (const b of BIOMES) {
      const m = inkMultiplier(ATMOSPHERES[b].ink);
      for (const v of m) {
        expect(v, b).toBeGreaterThanOrEqual(0.45);
        expect(v, b).toBeLessThanOrEqual(1.12);
      }
      expect(luminance(m), b).toBeGreaterThan(0.6);
      expect(luminance(m), b).toBeLessThan(0.85);
      // It is a tint, not a grey filter.
      expect(Math.max(...m) - Math.min(...m), b).toBeGreaterThan(0.08);
    }
  });
});

describe('grade of the hour', () => {
  it('twilight peaks at dawn and dusk and is zero at noon and deep night', () => {
    expect(twilight(0)).toBe(0);
    expect(twilight(1)).toBe(0);
    expect(twilight(0.4)).toBe(1);
    expect(twilight(lightingAt(6.2).night)).toBeGreaterThan(0.8);
    expect(twilight(lightingAt(18.6).night)).toBeGreaterThan(0.8);
  });

  it('places the ink between the shade band and full light at every hour, on every island', () => {
    for (const b of BIOMES) {
      for (let h = 0; h < 24; h += 0.5) {
        const g = gradeFor(ATMOSPHERES[b], lightingAt(h), { dusk: h >= 12 });
        expect(g.inkLo, `${b} ${h}`).toBeGreaterThan(0);
        expect(g.inkHi, `${b} ${h}`).toBeGreaterThan(g.inkLo);
        expect(g.inkAmount).toBeGreaterThan(0.5);
        for (const v of [g.haze, g.mist, g.cloud, g.vignette, g.rim, g.hatch]) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('changes smoothly through the day (no pops between consecutive minutes)', () => {
    const atmo = ATMOSPHERES.meadow;
    let prev = gradeFor(atmo, lightingAt(0), {});
    for (let h = 1 / 30; h < 12; h += 1 / 30) {
      const g = gradeFor(atmo, lightingAt(h), {});
      for (let i = 0; i < 3; i++) expect(Math.abs(g.ink[i] - prev.ink[i])).toBeLessThan(0.03);
      expect(Math.abs(g.haze - prev.haze)).toBeLessThan(0.03);
      expect(Math.abs(g.vignette - prev.vignette)).toBeLessThan(0.03);
      prev = g;
    }
  });

  it('is mistier in the forest, and hazier at dawn than at noon', () => {
    const noon = lightingAt(12);
    expect(gradeFor(ATMOSPHERES.forest, noon).mist).toBeGreaterThan(gradeFor(ATMOSPHERES.beach, noon).mist * 3);
    expect(gradeFor(ATMOSPHERES.meadow, lightingAt(6.2)).haze).toBeGreaterThan(gradeFor(ATMOSPHERES.meadow, noon).haze);
  });

  it('drops the extras on the low tier but keeps the ink', () => {
    const g = gradeFor(ATMOSPHERES.forest, lightingAt(12), { detail: 0 });
    expect(g.cloud).toBe(0);
    expect(g.vignette).toBe(0);
    expect(g.mist).toBe(0);
    expect(g.inkAmount).toBeGreaterThan(0.5);
    expect(g.haze).toBeGreaterThan(0);
    expect(g.haze).toBeLessThan(gradeFor(ATMOSPHERES.forest, lightingAt(12)).haze);
  });

  it('indoors has no haze, mist or cloud shadows', () => {
    const g = gradeFor(ATMOSPHERES.meadow, lightingAt(22), { indoors: true });
    expect([g.haze, g.mist, g.cloud]).toEqual([0, 0, 0]);
    expect(g.vignette).toBeGreaterThan(0);
  });
});

describe('weather moods', () => {
  it('always has something in the air, with sane numbers', () => {
    for (const b of BIOMES) {
      for (const s of SEASONS) {
        const m = moodFor(b, s);
        expect(m.colors.length, `${b} ${s}`).toBeGreaterThan(0);
        expect(m.density).toBeGreaterThan(0);
        expect(m.density).toBeLessThanOrEqual(1);
        expect(Math.abs(m.fall)).toBeLessThan(1.2);
      }
    }
  });

  it('gives each island its own mood in summer', () => {
    expect(new Set(BIOMES.map((b) => moodFor(b, 'summer').kind)).size).toBe(BIOMES.length);
  });

  it('lets the season have its say: snow in winter, leaves in autumn on the leafy islands', () => {
    expect(moodFor('meadow', 'winter').kind).toBe('snow');
    expect(moodFor('harbor', 'winter').kind).toBe('snow');
    expect(moodFor('forest', 'autumn').kind).toBe('leaves');
    expect(moodFor('beach', 'autumn').kind).toBe('spray');
    expect(moodFor('meadow', 'spring').kind).toBe('petals');
  });

  it('keeps the snow island snowing and the mesa and atoll in their own weather all year', () => {
    for (const s of SEASONS) {
      expect(moodFor('snow', s).kind).toBe('snow');
      expect(moodFor('mesa', s).kind).toBe('embers');
      expect(moodFor('crystal', s).kind).toBe('stardust');
    }
  });

  it('embers and stardust rise, snow and petals fall', () => {
    expect(moodFor('mesa', 'summer').fall).toBeLessThan(0);
    expect(moodFor('crystal', 'summer').fall).toBeLessThan(0);
    expect(moodFor('snow', 'summer').fall).toBeGreaterThan(0);
    expect(moodFor('orchard', 'summer').fall).toBeGreaterThan(0);
  });
});
