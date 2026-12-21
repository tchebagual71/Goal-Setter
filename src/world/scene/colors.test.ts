import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../content';
import type { Season } from '../../core/types';
import { blossoms, propTint } from './colors';

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const hslOf = (c: THREE.Color) => c.getHSL({ h: 0, s: 0, l: 0 });
/** Pink / rose hues wrap around red: 300°..360° and 0°..25°. */
const isPinkHue = (h: number) => h > 300 / 360 || h < 25 / 360;

describe('blossom trees', () => {
  const key = CONTENT.islands.find((i) => i.id === 'blossom-key');
  if (!key) throw new Error('blossom-key missing');

  it('stay pink in every season on Blossom Key', () => {
    for (const season of SEASONS) {
      for (const t of [0.05, 0.3, 0.55, 0.8, 0.97]) {
        const c = propTint('blossom', key, [], season, false, t);
        const { h, s, l } = hslOf(c);
        expect(isPinkHue(h), `${season} t=${t} hue ${Math.round(h * 360)}`).toBe(true);
        // Not grey (summer used to be lerped 55% into green → saturation ~0.1) and not washed to white.
        expect(s, `${season} t=${t} saturation`).toBeGreaterThan(0.45);
        expect(l, `${season} t=${t} lightness`).toBeGreaterThan(0.58);
        expect(l, `${season} t=${t} lightness`).toBeLessThan(0.95);
        expect(c.r).toBeGreaterThan(c.g);
        expect(c.r).toBeGreaterThan(c.b);
      }
    }
  });

  it('shift only slightly from the authored pink between seasons', () => {
    for (const t of [0.1, 0.6, 0.9]) {
      const authored = new THREE.Color(blossoms(key)[Math.min(blossoms(key).length - 1, Math.floor(t * blossoms(key).length))]);
      for (const season of SEASONS) {
        const c = propTint('blossom', key, [], season, false, t);
        const d = Math.hypot(c.r - authored.r, c.g - authored.g, c.b - authored.b);
        expect(d, `${season} t=${t}`).toBeLessThan(0.2);
      }
    }
  });
});
