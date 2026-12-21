/**
 * Readable text on a villager's accent colour. Accents range from near-white to charcoal, so the label
 * colour is chosen per accent by WCAG contrast instead of assuming white.
 */

/** Contrast every name label must reach against its accent (WCAG AA for normal text). */
export const MIN_LABEL_CONTRAST = 4.5;

/** Label colours in order of preference: theme ink, white, then black: one of white or black always reaches 4.5:1. */
export const LABEL_INKS = ['#4a3f35', '#ffffff', '#000000'] as const;

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Parse #rgb / #rrggbb (anything else reads as white, the palest and so the safest assumption for dark ink). */
export function parseHex(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [255, 255, 255];
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export interface LabelInk {
  /** Text colour to use on the background. */
  color: string;
  /** True when the text is dark (pale background): callers drop light-on-dark effects such as text shadows. */
  dark: boolean;
  contrast: number;
}

/** The first preferred ink that reaches the minimum contrast on `background`, else the highest-contrast one. */
export function labelInk(background: string): LabelInk {
  let best: LabelInk | null = null;
  for (const color of LABEL_INKS) {
    const contrast = contrastRatio(color, background);
    const ink: LabelInk = { color, dark: relativeLuminance(color) < 0.5, contrast };
    if (contrast >= MIN_LABEL_CONTRAST) return ink;
    if (!best || contrast > best.contrast) best = ink;
  }
  return best as LabelInk;
}
