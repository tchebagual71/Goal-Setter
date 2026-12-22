/**
 * Motion helpers for lists: FLIP (rows glide to their new place when the list changes), rendering a long list a
 * screenful at a time, and the swipe gesture's arithmetic. Everything animates transform / opacity only, runs on
 * the compositor (Web Animations), and stands still when reduced motion is on.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { getSettings } from '../core/settings';

/* Mirrors of the motion tokens in src/core/ui/theme.css (Web Animations cannot read custom properties). */
export const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
export const EASE_IN = 'cubic-bezier(0.5, 0, 0.9, 0.4)';
export const SPRING_SOFT = 'cubic-bezier(0.2, 1.2, 0.4, 1)';
export const D_MOVE = 240;
export const D_ENTER = 320;

export function motionOff(): boolean {
  return getSettings().reducedMotion;
}

/** `el.animate` where it exists (not in jsdom) and motion is on. */
export function animate(el: Element | null | undefined, frames: Keyframe[], options: KeyframeAnimationOptions): Animation | null {
  if (!el || motionOff() || typeof el.animate !== 'function') return null;
  return el.animate(frames, options);
}

/* ---------------- FLIP ---------------- */

/** Rows that moved less than this are left alone. */
const FLIP_MIN_PX = 1;
/** More new rows than this at once is a new page of the list, not something coming back: no entrance. */
const FLIP_MAX_ENTER = 3;

type Tops = Map<string, number>;

/** How far each row has to travel from where it was (`before`) to where it is now (`after`), in px. */
export function flipDeltas(before: ReadonlyMap<string, number>, after: ReadonlyMap<string, number>): { moved: Map<string, number>; entered: string[] } {
  const moved = new Map<string, number>();
  const entered: string[] = [];
  for (const [id, top] of after) {
    const was = before.get(id);
    if (was === undefined) entered.push(id);
    else if (Math.abs(was - top) >= FLIP_MIN_PX) moved.set(id, was - top);
  }
  return { moved, entered };
}

function scrollerOf(root: HTMLElement): HTMLElement {
  return root.closest<HTMLElement>('.ti-panel__body') ?? root;
}

function measure(root: HTMLElement, selector: string): Tops {
  const tops: Tops = new Map();
  const scroller = scrollerOf(root);
  const base = scroller.getBoundingClientRect().top - scroller.scrollTop;
  for (const el of root.querySelectorAll<HTMLElement>(selector)) {
    const id = el.dataset.flipId;
    if (id) tops.set(id, el.getBoundingClientRect().top - base);
  }
  return tops;
}

/**
 * FLIP for the rows under `rootRef` (elements with `data-flip-id`).
 *
 * - First: positions are read just before the list changes. `subscribe` is called with a function to run at
 *   that moment (pass a store's `subscribe`: its listeners run before React commits the new list).
 * - Last / Invert / Play: after the commit, every row that moved slides from where it was; a row that was not
 *   there before (an undo bringing a task back) settles in with a small spring.
 *
 * `resetKey` names the list being shown: when it changes (another tab, another search) nothing animates.
 * `dep` is whatever changes when the rows may have moved (the array they are rendered from).
 */
export function useFlip(rootRef: RefObject<HTMLElement | null>, subscribe: (onBeforeChange: () => void) => () => void, dep: unknown, resetKey: string): void {
  const before = useRef<Tops | null>(null);
  const lastKey = useRef(resetKey);

  useEffect(
    () =>
      subscribe(() => {
        const root = rootRef.current;
        // Only the first change of a batch is the "before" picture.
        if (!root || before.current || motionOff()) return;
        const snap = measure(root, '[data-flip-id]');
        before.current = snap;
        // A change that does not re-render this list must not leave a stale picture behind.
        setTimeout(() => {
          if (before.current === snap) before.current = null;
        }, 80);
      }),
    [rootRef, subscribe]
  );

  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    const keyChanged = lastKey.current !== resetKey;
    lastKey.current = resetKey;
    const root = rootRef.current;
    if (!root || !was || keyChanged || motionOff() || was.size === 0) return;
    const now = measure(root, '[data-flip-id]');
    const { moved, entered } = flipDeltas(was, now);
    if (moved.size === 0 && entered.length === 0) return;
    const scroller = scrollerOf(root);
    const view = scroller.getBoundingClientRect();
    const base = view.top - scroller.scrollTop;
    const visible = (top: number) => top + base > view.top - 160 && top + base < view.bottom + 160;
    for (const el of root.querySelectorAll<HTMLElement>('[data-flip-id]')) {
      const id = el.dataset.flipId ?? '';
      const dy = moved.get(id);
      const top = now.get(id) ?? 0;
      if (dy !== undefined) {
        // Off-screen before and after: nothing to see, nothing to animate.
        if (!visible(top) && !visible(top + dy)) continue;
        animate(el, [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: D_MOVE, easing: EASE_OUT });
      } else if (entered.length <= FLIP_MAX_ENTER && entered.includes(id) && visible(top)) {
        animate(el, [{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'scale(1)' }], { duration: D_ENTER, easing: SPRING_SOFT });
      }
    }
  }, [dep, resetKey, rootRef]);
}

/* ---------------- long lists ---------------- */

/** Rows rendered at first; enough to fill a tall phone twice. */
export const LIST_FIRST_PAGE = 30;
/** Rows added each time the end of the list comes near. */
export const LIST_PAGE = 60;

/**
 * Render a long list a page at a time: the first rows at once, the next page when the sentinel at the end
 * comes within a screen of the viewport. Opening a list of a thousand tasks then costs the same as one of thirty.
 * Without IntersectionObserver (tests, very old browsers) everything is rendered.
 * Returns how many rows to render and the ref for the sentinel element placed after them.
 */
export function useIncrementalList(total: number, resetKey: string): { count: number; sentinel: RefObject<HTMLLIElement | null> } {
  const canObserve = typeof IntersectionObserver !== 'undefined';
  const [state, setState] = useState({ key: resetKey, count: LIST_FIRST_PAGE });
  const sentinel = useRef<HTMLLIElement | null>(null);
  // A different list starts from its first page again (adjusted during render: no flash of the old count).
  const count = state.key === resetKey ? state.count : LIST_FIRST_PAGE;
  if (state.key !== resetKey) setState({ key: resetKey, count: LIST_FIRST_PAGE });
  const shown = canObserve ? Math.min(total, count) : total;

  useEffect(() => {
    const el = sentinel.current;
    if (!canObserve || !el || shown >= total) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setState((s) => ({ key: resetKey, count: (s.key === resetKey ? s.count : LIST_FIRST_PAGE) + LIST_PAGE }));
      },
      { root: el.closest('.ti-panel__body'), rootMargin: '700px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [canObserve, shown, total, resetKey]);

  return { count: shown, sentinel };
}

/* ---------------- swipe ---------------- */

/** Sideways travel (px) before a touch on a row becomes a swipe (less is a tap, a long-press or a scroll). */
export const SWIPE_SLOP = 12;
/** A swipe must be this much more sideways than vertical to take over from scrolling. */
export const SWIPE_DOMINANCE = 1.5;
/** Released past this share of the row's width (or SWIPE_COMMIT_MAX_PX if that is less), the action happens. */
export const SWIPE_COMMIT_RATIO = 0.34;
export const SWIPE_COMMIT_MAX_PX = 128;

export type SwipeIntent = 'pending' | 'swipe' | 'scroll';

/** What a touch that has moved (dx, dy) from where it landed is doing. */
export function swipeIntent(dx: number, dy: number): SwipeIntent {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax >= SWIPE_SLOP && ax > ay * SWIPE_DOMINANCE) return 'swipe';
  if (ay >= SWIPE_SLOP) return 'scroll';
  return 'pending';
}

export function swipeThreshold(rowWidth: number): number {
  return Math.min(SWIPE_COMMIT_MAX_PX, Math.max(72, rowWidth * SWIPE_COMMIT_RATIO));
}

/** Which action a swipe of `dx` px would trigger on release: right finishes the task, left moves it to tomorrow. */
export function swipeAction(dx: number, rowWidth: number): 'done' | 'later' | null {
  const t = swipeThreshold(rowWidth);
  return dx >= t ? 'done' : dx <= -t ? 'later' : null;
}

/** The row follows the finger up to the threshold and then drags its feet, so it never flies off under the thumb. */
export function swipeOffset(dx: number, rowWidth: number): number {
  const t = swipeThreshold(rowWidth);
  const a = Math.abs(dx);
  const eased = a <= t ? a : t + (a - t) * 0.35;
  return Math.sign(dx) * Math.min(eased, rowWidth * 0.8);
}
