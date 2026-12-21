import { describe, expect, it } from 'vitest';
import { CONTENT } from '../content';
import { LABEL_INKS, MIN_LABEL_CONTRAST, contrastRatio, labelInk, parseHex, relativeLuminance } from './contrast';
import { BUBBLE_MARGIN, BUBBLE_NAME_OVERHANG, placeBubble } from './bubblePlacement';

describe('name label contrast', () => {
  it('measures WCAG contrast', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(21, 5);
    expect(relativeLuminance('#808080')).toBeCloseTo(0.2159, 3);
    expect(parseHex('not a colour')).toEqual([255, 255, 255]);
  });

  it('every villager name is readable on their accent (>= 4.5:1), which white alone is not', () => {
    expect(CONTENT.villagers.length).toBeGreaterThanOrEqual(20);
    let whiteFails = 0;
    for (const v of CONTENT.villagers) {
      const ink = labelInk(v.colors.accent);
      expect(contrastRatio(ink.color, v.colors.accent), `${v.name} (${v.colors.accent}) with ${ink.color}`).toBeGreaterThanOrEqual(MIN_LABEL_CONTRAST);
      expect(ink.contrast).toBeCloseTo(contrastRatio(ink.color, v.colors.accent), 6);
      if (contrastRatio('#ffffff', v.colors.accent) < MIN_LABEL_CONTRAST) whiteFails++;
    }
    // The bug this guards: white text was used on every accent.
    expect(whiteFails).toBeGreaterThan(10);
  });

  it('picks dark ink on pale accents, white on dark ones, and always reaches the minimum', () => {
    expect(labelInk('#ffffff')).toMatchObject({ color: LABEL_INKS[0], dark: true });
    expect(labelInk('#fdf6e9').dark).toBe(true);
    expect(labelInk('#4a4f55')).toMatchObject({ color: '#ffffff', dark: false });
    expect(labelInk('#000000').color).toBe('#ffffff');
    // Sweep greys and saturated colours: some ink always passes.
    for (let g = 0; g <= 255; g += 5) {
      const hex = `#${g.toString(16).padStart(2, '0').repeat(3)}`;
      expect(labelInk(hex).contrast, hex).toBeGreaterThanOrEqual(MIN_LABEL_CONTRAST);
    }
    for (const hex of ['#ff0000', '#00ff00', '#0000ff', '#ff00ff', '#00ffff', '#ffff00', '#e76f6f', '#2f8a7b', '#7f7f00', '#777777']) {
      expect(labelInk(hex).contrast, hex).toBeGreaterThanOrEqual(MIN_LABEL_CONTRAST);
    }
  });
});

describe('speech bubble placement', () => {
  const viewport = { width: 390, height: 844 };
  const bubble = { width: 240, height: 70 };
  const toasts = { left: 12, top: 142, right: 378, bottom: 194 };

  it('stays at the anchor when nothing is in the way', () => {
    expect(placeBubble({ anchor: { x: 195, y: 500 }, bubble, viewport, toasts: null })).toEqual({ x: 195, y: 500 });
    expect(placeBubble({ anchor: { x: 195, y: 500 }, bubble, viewport, toasts })).toEqual({ x: 195, y: 500 });
  });

  it('keeps the whole bubble on screen', () => {
    expect(placeBubble({ anchor: { x: 10, y: 500 }, bubble, viewport, toasts: null }).x).toBe(120 + BUBBLE_MARGIN);
    expect(placeBubble({ anchor: { x: 385, y: 500 }, bubble, viewport, toasts: null }).x).toBe(390 - 120 - BUBBLE_MARGIN);
    expect(placeBubble({ anchor: { x: 195, y: 20 }, bubble, viewport, toasts: null }).y).toBe(70 + BUBBLE_NAME_OVERHANG + BUBBLE_MARGIN);
    expect(placeBubble({ anchor: { x: 195, y: 850 }, bubble, viewport, toasts: null }).y).toBeLessThan(844);
  });

  it('never drags the bubble of an off-screen villager into view', () => {
    for (const anchor of [{ x: -40, y: 300 }, { x: 430, y: 300 }, { x: 195, y: -30 }, { x: 195, y: 2000 }]) {
      expect(placeBubble({ anchor, bubble, viewport, toasts })).toEqual(anchor);
    }
  });

  it('slides below the toast stack instead of sitting under it', () => {
    for (const y of [150, 200, 230, 270]) {
      const p = placeBubble({ anchor: { x: 195, y }, bubble, viewport, toasts });
      const top = p.y - bubble.height - BUBBLE_NAME_OVERHANG;
      expect(top, `anchor ${y}`).toBeGreaterThanOrEqual(toasts.bottom + BUBBLE_MARGIN);
    }
    // Entirely above the toasts: left where it is.
    expect(placeBubble({ anchor: { x: 195, y: 120 }, bubble, viewport, toasts }).y).toBe(120);
  });

  it('ignores toasts that are beside the bubble (wide screens)', () => {
    const wide = { width: 1280, height: 720 };
    const side = { left: 430, top: 24, right: 850, bottom: 76 };
    expect(placeBubble({ anchor: { x: 1000, y: 100 }, bubble, viewport: wide, toasts: side })).toEqual({ x: 1000, y: 100 });
  });
});
