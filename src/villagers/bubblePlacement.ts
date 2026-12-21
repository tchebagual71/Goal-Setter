/**
 * Where a reaction bubble goes on screen. The bubble hangs above its villager; this keeps it inside the
 * viewport and out from under the toast stack (toasts are drawn above the 3D layer, so a bubble behind one
 * cannot be read).
 */

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface BubblePlacementInput {
  /** Projected anchor above the villager's head (CSS px): the bubble's bottom-centre. */
  anchor: { x: number; y: number };
  /** Measured bubble size (CSS px). */
  bubble: { width: number; height: number };
  viewport: { width: number; height: number };
  /** The visible toast stack, or null when no toast is showing. */
  toasts: Box | null;
}

/** Space kept to the screen edge and to the toast stack. */
export const BUBBLE_MARGIN = 8;
/** The name pill sticks out above the bubble, the tail below it. */
export const BUBBLE_NAME_OVERHANG = 12;
export const BUBBLE_TAIL = 12;

/** The bubble's bottom-centre point, moved as little as needed to stay readable while its villager is on screen. */
export function placeBubble({ anchor, bubble, viewport, toasts }: BubblePlacementInput): { x: number; y: number } {
  // A villager who is off screen keeps their bubble off screen too: it is never dragged into view.
  if (anchor.x < 0 || anchor.x > viewport.width || anchor.y < 0 || anchor.y > viewport.height + BUBBLE_TAIL) return { x: anchor.x, y: anchor.y };
  const half = bubble.width / 2;
  const minX = half + BUBBLE_MARGIN;
  const maxX = viewport.width - half - BUBBLE_MARGIN;
  const x = maxX < minX ? viewport.width / 2 : Math.min(maxX, Math.max(minX, anchor.x));
  const above = bubble.height + BUBBLE_NAME_OVERHANG;
  let y = Math.max(anchor.y, above + BUBBLE_MARGIN);
  if (toasts) {
    const overlapsX = x + half > toasts.left && x - half < toasts.right;
    const overlapsY = y + BUBBLE_TAIL > toasts.top && y - above < toasts.bottom;
    // Slide down until the whole bubble (name pill included) sits below the toasts.
    if (overlapsX && overlapsY) y = toasts.bottom + BUBBLE_MARGIN + above;
  }
  return { x, y: Math.min(y, Math.max(above + BUBBLE_MARGIN, viewport.height - BUBBLE_TAIL - BUBBLE_MARGIN)) };
}

let cached: { at: number; box: Box | null } = { at: -Infinity, box: null };

/** The on-screen box of the toast stack (UI module's `.ui-toasts`), measured at most every 120 ms. */
export function toastBox(nowMs: number): Box | null {
  if (nowMs - cached.at < 120) return cached.box;
  let box: Box | null = null;
  if (typeof document !== 'undefined') {
    const el = document.querySelector('.ui-toasts');
    if (el && el.childElementCount > 0) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }
  }
  cached = { at: nowMs, box };
  return box;
}
