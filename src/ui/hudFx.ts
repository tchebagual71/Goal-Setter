/**
 * Stable hooks on the HUD and the check-off controls for reward effects (coins flying to their counter,
 * bursts from a checkbox). They are plain DOM attributes, so effects can find their targets without importing
 * anything from this module:
 *
 *   [data-fx="coins"|"stars"|"level"|"streak"]   the HUD counters (also `data-testid="hud-…"`), each with
 *                                                `data-value` (the true value, never the number mid-count)
 *   [data-fx-icon]                               inside a counter: the glyph a flying piece should land on
 *   [data-fx-number]                             inside a counter: the element whose text is the number
 *   [data-fx="task-check"][data-task-id]         every control that checks a task off (rows, Next up, onboarding)
 *   [data-fx="next-up"]                          the Next-up card
 *
 * The functions below are the same hooks for code that may import from src/ui.
 */
import { getSettings } from '../core/settings';

export type HudCounter = 'coins' | 'stars' | 'level' | 'streak';

/** The HUD element of a counter, or null while the HUD is not on screen (decorate mode). */
export function hudCounterEl(kind: HudCounter): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.querySelector<HTMLElement>(`[data-fx="${kind}"]`);
}

/** Viewport point (px) a reward piece should fly to: the middle of the counter's glyph. */
export function hudCounterPoint(kind: HudCounter): { x: number; y: number } | null {
  const el = hudCounterEl(kind);
  const r = (el?.querySelector<HTMLElement>('[data-fx-icon]') ?? el)?.getBoundingClientRect();
  return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}

/** The check-off control of a task that is on screen (a quest-log row or the Next-up card), if any. */
export function taskCheckEl(taskId: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return document.querySelector<HTMLElement>(`[data-fx="task-check"][data-task-id="${CSS.escape(taskId)}"]`);
}

/**
 * Make a counter's glyph hop, as when something lands on it. Transform only (Web Animations), nothing is
 * written to classes or styles, and nothing happens with reduced motion. `strength` 1 is one coin.
 */
export function bumpHudCounter(kind: HudCounter, strength = 1): void {
  const icon = hudCounterEl(kind)?.querySelector<HTMLElement>('[data-fx-icon]');
  if (!icon || getSettings().reducedMotion || typeof icon.animate !== 'function') return;
  const peak = 1 + Math.min(0.45, 0.22 * Math.max(0.5, strength));
  icon.animate([{ transform: 'scale(1)' }, { transform: `scale(${peak}) rotate(-8deg)`, offset: 0.3 }, { transform: 'scale(0.96)', offset: 0.65 }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
}
