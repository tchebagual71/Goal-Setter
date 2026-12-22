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
 * Counting, bumping and aiming belong to the celebrations module (src/juice/fx/payout.ts). The two finders below
 * are the same hooks for code that may import from src/ui.
 */
export type HudCounter = 'coins' | 'stars' | 'level' | 'streak';

/** The HUD element of a counter, or null while the HUD is not on screen (decorate mode). */
export function hudCounterEl(kind: HudCounter): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.querySelector<HTMLElement>(`[data-fx="${kind}"]`);
}

/** The check-off control of a task that is on screen (a quest-log row or the Next-up card), if any. */
export function taskCheckEl(taskId: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return document.querySelector<HTMLElement>(`[data-fx="task-check"][data-task-id="${CSS.escape(taskId)}"]`);
}
