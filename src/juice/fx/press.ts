/**
 * Anticipation: what a checkbox feels like under the thumb, before the task is even complete.
 *
 * On pointer down (not on click, which comes a finger-lift later) the control sinks a little, a soft "tok"
 * plays, the lightest haptic fires and a few motes are drawn in under the finger. On release it springs
 * back. The completion itself follows from the ui module's own check animation; when it lands, the impact
 * bursts from the same spot.
 *
 * The check-off control belongs to the ui module. It can call `pressFeel` / `releaseFeel` itself; until it
 * does, one delegated listener finds the controls by their contracted test ids. The animations use the Web
 * Animations API on the control (transform only) and never touch its classes or inline styles.
 */
import { E2E_MODE } from '../../core/e2e';
import { getSettings } from '../../core/settings';
import { playSting } from '../audio/stings';
import { haptic } from './haptics';
import { gatherAt } from './stage';

/** Every control that checks a task off (CONTRACTS §7). */
export const CHECK_SELECTOR = '[data-testid="task-check"], [data-testid="next-up-check"], [data-testid="onboarding-check"]';

const PRESS_IN: Keyframe[] = [{ transform: 'scale(1)' }, { transform: 'scale(0.88)' }];
const SPRING_BACK: Keyframe[] = [{ transform: 'scale(0.88)' }, { transform: 'scale(1.1)', offset: 0.55 }, { transform: 'scale(1)' }];

let pressedEl: HTMLElement | null = null;
let pressAnim: Animation | null = null;
let lastX = 0;
let lastY = 0;
let lastAt = -Infinity;
let lastTaskId: string | null = null;
let attached = false;

function clock(): number {
  return typeof performance !== 'undefined' ? performance.now() : 0;
}

/** Start the press feel on a check control. `at` is the event's timestamp, for the tap-to-sound measurement. */
export function pressFeel(el: HTMLElement, at?: number): void {
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return;
  lastX = r.left + r.width / 2;
  lastY = r.top + r.height / 2;
  lastAt = clock();
  lastTaskId = el.getAttribute('data-task-id');
  const played = playSting('check');
  if (played && E2E_MODE && at !== undefined && typeof performance.measure === 'function') {
    try {
      performance.measure('juice:tap-to-sound', { start: at, end: performance.now() });
    } catch {
      /* measurement only */
    }
  }
  haptic('tick');
  if (getSettings().reducedMotion) return;
  gatherAt(lastX, lastY, 6, Math.max(r.width, r.height) * 0.78);
  releaseFeel(false);
  if (typeof el.animate !== 'function') return;
  try {
    pressedEl = el;
    pressAnim = el.animate(PRESS_IN, { duration: 80, easing: 'ease-out', fill: 'forwards' });
  } catch {
    pressedEl = null;
    pressAnim = null;
  }
}

/** Let go: the control springs back (or simply returns when `spring` is false). */
export function releaseFeel(spring = true): void {
  const el = pressedEl;
  const anim = pressAnim;
  pressedEl = null;
  pressAnim = null;
  if (!anim) return;
  try {
    anim.cancel();
    if (spring && el && el.isConnected && !getSettings().reducedMotion) el.animate(SPRING_BACK, { duration: 240, easing: 'ease-out' });
  } catch {
    /* the element went away mid-press */
  }
}

/**
 * Where the last check was pressed, if that press belongs to the completion happening now: recent enough,
 * and, when the control says which task it checks (`data-task-id`), for that task.
 */
export function pressOrigin(taskId?: string, maxAgeMs = 1500): { x: number; y: number } | null {
  if (clock() - lastAt > maxAgeMs) return null;
  if (taskId && lastTaskId && taskId !== lastTaskId) return null;
  return { x: lastX, y: lastY };
}

/** Milliseconds since a check control was last pressed. */
export function sincePress(): number {
  return clock() - lastAt;
}

function onDown(e: PointerEvent): void {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  const t = e.target;
  if (!(t instanceof Element)) return;
  const el = t.closest<HTMLElement>(CHECK_SELECTOR);
  if (!el || el.getAttribute('aria-checked') === 'true' || (el as HTMLButtonElement).disabled) return;
  pressFeel(el, e.timeStamp);
}

function onUp(): void {
  releaseFeel(true);
}

/** Attach the delegated press listeners (idempotent). */
export function attachPressFeel(): void {
  if (attached || typeof window === 'undefined') return;
  attached = true;
  window.addEventListener('pointerdown', onDown, { capture: true, passive: true });
  window.addEventListener('pointerup', onUp, { capture: true, passive: true });
  window.addEventListener('pointercancel', onUp, { capture: true, passive: true });
}

/** Test helper. */
export function __resetPressForTests(): void {
  pressedEl = null;
  pressAnim = null;
  lastAt = -Infinity;
  lastTaskId = null;
}
