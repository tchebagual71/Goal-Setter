import { describe, expect, it } from 'vitest';
import { lightingAt } from './lighting';

function linear(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
}

/** Light reaching an upward face turned to the sun, per channel, in albedo units (1 = colour as authored). */
function topLight(hour: number): [number, number, number] {
  const l = lightingAt(hour);
  const sun = linear(l.sunColor);
  const sky = linear(l.hemiSky);
  return [0, 1, 2].map((i) => (l.sunIntensity * sun[i] + l.hemiIntensity * sky[i]) / Math.PI) as [number, number, number];
}

describe('lighting without tone mapping', () => {
  it('shows authored colours as authored at noon: close to 1 on every channel, never blown out', () => {
    for (const hour of [9, 12, 15]) {
      for (const v of topLight(hour)) {
        expect(v).toBeGreaterThan(0.9);
        expect(v).toBeLessThanOrEqual(1.03);
      }
    }
  });

  it('never over-exposes at any hour', () => {
    for (let h = 0; h < 24; h += 0.25) for (const v of topLight(h)) expect(v, `hour ${h}`).toBeLessThanOrEqual(1.03);
  });

  it('keeps greens green at dawn and dusk: warm sun, but the red channel does not swamp green', () => {
    for (const hour of [6.2, 18.6]) {
      const [r, g, b] = topLight(hour);
      expect(r, `hour ${hour}`).toBeGreaterThan(g); // still warm
      expect(g / r, `hour ${hour}`).toBeGreaterThan(0.7);
      expect(b / r, `hour ${hour}`).toBeGreaterThan(0.6);
      // The ambient fill on its own is near neutral.
      const l = lightingAt(hour);
      const sky = linear(l.hemiSky);
      expect(Math.max(...sky) - Math.min(...sky)).toBeLessThan(0.12);
    }
  });

  it('is clearly darker and cooler at night, but still readable', () => {
    const [r, g, b] = topLight(0.5);
    expect(b).toBeGreaterThan(r);
    expect(g).toBeGreaterThan(0.2);
    expect(b).toBeLessThan(0.8);
    expect(lightingAt(0.5).night).toBe(1);
  });
});
