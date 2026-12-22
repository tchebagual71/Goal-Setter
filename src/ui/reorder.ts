/**
 * Drag a quest by its grip to a new place in the manual order. The dragged row follows the finger, the rows it
 * passes step aside (transform only, on the elements themselves: no React commits until it is dropped), and the
 * list scrolls when the finger nears its edge. The arrow keys on the grip and "Move up / Move down" in the row's
 * menu do the same thing without dragging.
 */
import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { animate, D_MOVE, EASE_OUT, motionOff } from './motion';
import { tick } from './touchFeel';

/** Travel (px) before a press on the grip becomes a drag; less is a tap (it opens the row's menu). */
export const DRAG_SLOP = 4;
/** Within this distance (px) of the list's top or bottom edge a drag scrolls it. */
const EDGE = 56;
/** Fastest edge scroll, px per frame. */
const EDGE_SPEED = 12;

/** Where the row that was at `from` lands when its middle is at `centre`, given every row's middle at rest. */
export function dropIndex(mids: readonly number[], from: number, centre: number): number {
  let to = from;
  for (let i = from - 1; i >= 0 && centre < mids[i]; i--) to = i;
  for (let i = from + 1; i < mids.length && centre > mids[i]; i++) to = i;
  return to;
}

/** How far the edge scroll moves this frame for a finger at `y` between `top` and `bottom`. */
export function edgeScroll(y: number, top: number, bottom: number): number {
  if (y < top + EDGE) return -Math.min(1, (top + EDGE - y) / EDGE) * EDGE_SPEED;
  if (y > bottom - EDGE) return Math.min(1, (y - (bottom - EDGE)) / EDGE) * EDGE_SPEED;
  return 0;
}

interface Drag {
  pointer: number;
  row: HTMLElement;
  startY: number;
  y: number;
  active: boolean;
  rows: HTMLElement[];
  mids: number[];
  height: number;
  from: number;
  to: number;
  scroller: HTMLElement | null;
  startScroll: number;
  raf: number;
}

/** Handlers for the grip of the row in `rowRef`. `onDrop` gets how many places the row moved (never 0). */
export function useRowDrag(rowRef: RefObject<HTMLLIElement | null>, onDrop: (by: number) => void) {
  const drag = useRef<Drag | null>(null);
  /** The click that follows a drag must not open the menu. */
  const dragged = useRef(false);

  const clear = (d: Drag) => {
    cancelAnimationFrame(d.raf);
    for (const el of d.rows) {
      el.style.transform = '';
      el.style.transition = '';
    }
    delete d.row.dataset.dragging;
  };

  // The row can go away mid-drag (an undo elsewhere, the panel closing): leave no row out of place.
  useEffect(
    () => () => {
      if (drag.current) clear(drag.current);
      drag.current = null;
    },
    []
  );

  const place = (d: Drag) => {
    const dy = d.y - d.startY + ((d.scroller?.scrollTop ?? 0) - d.startScroll);
    d.row.style.transform = `translateY(${dy}px)`;
    const to = dropIndex(d.mids, d.from, d.mids[d.from] + dy);
    if (to === d.to) return;
    // Only the rows between the old place and the new one change sides.
    for (let i = Math.min(d.to, to, d.from); i <= Math.max(d.to, to, d.from); i++) {
      if (i === d.from) continue;
      const shift = i < d.from && i >= to ? d.height : i > d.from && i <= to ? -d.height : 0;
      d.rows[i].style.transform = shift ? `translateY(${shift}px)` : '';
    }
    d.to = to;
    tick();
  };

  const begin = (d: Drag) => {
    const list = d.row.parentElement;
    d.rows = list ? [...list.querySelectorAll<HTMLElement>(':scope > [data-flip-id]')] : [];
    d.from = d.to = d.rows.indexOf(d.row);
    if (d.from < 0) return false;
    d.scroller = d.row.closest<HTMLElement>('.ti-panel__body');
    d.startScroll = d.scroller?.scrollTop ?? 0;
    const rects = d.rows.map((el) => el.getBoundingClientRect());
    d.mids = rects.map((r) => r.top + r.height / 2);
    d.height = rects[d.from].height;
    d.active = true;
    d.row.dataset.dragging = '';
    if (!motionOff()) for (const el of d.rows) if (el !== d.row) el.style.transition = 'transform var(--d-2) var(--ease-out)';
    const step = () => {
      const view = d.scroller?.getBoundingClientRect();
      const by = view ? edgeScroll(d.y, view.top, view.bottom) : 0;
      if (by && d.scroller) {
        d.scroller.scrollTop += by;
        place(d);
      }
      d.raf = requestAnimationFrame(step);
    };
    d.raf = requestAnimationFrame(step);
    tick('select');
    return true;
  };

  const finish = (e: ReactPointerEvent, drop: boolean) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    drag.current = null;
    if (!d.active) return;
    if (drop && d.to !== d.from) {
      // The store change is announced first: FLIP then reads where the rows are now, transforms and all, and
      // glides only what is still out of place (the dropped row, from under the finger).
      onDrop(d.to - d.from);
      clear(d);
      return;
    }
    const at = d.row.style.transform;
    clear(d);
    if (at) animate(d.row, [{ transform: at }, { transform: 'translateY(0)' }], { duration: D_MOVE, easing: EASE_OUT });
  };

  return {
    dragged,
    handlers: {
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        dragged.current = false;
        if (!e.isPrimary || e.button !== 0 || !rowRef.current) return;
        drag.current = { pointer: e.pointerId, row: rowRef.current, startY: e.clientY, y: e.clientY, active: false, rows: [], mids: [], height: 0, from: 0, to: 0, scroller: null, startScroll: 0, raf: 0 };
      },
      onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
        const d = drag.current;
        if (!d || d.pointer !== e.pointerId) return;
        d.y = e.clientY;
        if (!d.active) {
          if (Math.abs(d.y - d.startY) < DRAG_SLOP) return;
          if (!begin(d)) {
            drag.current = null;
            return;
          }
          dragged.current = true;
          try {
            e.currentTarget.setPointerCapture?.(e.pointerId);
          } catch {
            /* the pointer is already gone: the gesture just ends without capture */
          }
        }
        place(d);
      },
      onPointerUp: (e: ReactPointerEvent<HTMLElement>) => finish(e, true),
      onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => finish(e, false)
    }
  };
}
