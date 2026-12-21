/** Number formatting for the HUD wallet pills (kept tiny so the top row fits a 360 px phone). */

const UNITS: readonly [number, string][] = [
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'k']
];

/**
 * Abbreviate a non-negative count to at most 4 characters: 999, 1k, 1.2k, 12.5k → 12k, 100k, 1.2M, 12M.
 * Always rounds DOWN, so the HUD never shows more than the player really has; the exact value belongs in the
 * element's aria-label / title (see `formatExact`).
 */
export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const n = Math.max(0, Math.floor(value));
  for (const [size, suffix] of UNITS) {
    if (n < size) continue;
    const whole = Math.floor(n / size);
    if (whole >= 1000) return `999${suffix}+`;
    if (whole >= 10) return `${whole}${suffix}`;
    const tenths = Math.floor((n % size) / (size / 10));
    return tenths === 0 ? `${whole}${suffix}` : `${whole}.${tenths}${suffix}`;
  }
  return String(n);
}

/** Exact value with thousands separators, for labels and tooltips: 100,044. */
export function formatExact(value: number): string {
  const n = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
