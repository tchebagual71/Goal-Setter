/**
 * Notices: toasts with news nobody asked for. A big celebration card (milestone, spectacle) gets the screen to
 * itself, so notices wait while one is up or queued, step aside if they were already showing, and appear after it.
 *
 * Holding is opt-in (`notice: true`): undo, errors, save notices and answers to a tap are never touched.
 * Nothing is lost: a held notice keeps its place in `heldToasts` across panels, taps and a paused app, shows a couple
 * at a time, and never waits longer than MAX_WAIT_MS on screen time for a card.
 */
import { isAppActive, onAppResume } from '../core/platform';
import type { Toast } from '../core/types';
import { setToastGate, useUI } from '../core/ui-store';
import { isBigCelebrationShowing, useCelebration } from '../juice';

/** After this long a notice shows even over a celebration. */
export const MAX_WAIT_MS = 30_000;
/** Let the card leave before the next thing arrives. */
const AFTER_CARD_MS = 250;
/** Notices join at most this many toasts (a sheet has room for one); the store itself keeps four. */
const ROOM = 2;
const ROOM_UNDER_SHEET = 1;
const ROOM_OVERDUE = 4;

/** Notices from modules that do not set the flag yet, known by the button only they have. */
const NEWS_ACTION = /^(Meet them|Claim|See friends|Look|Collect \d+)$/;

export function isNotice(t: Pick<Toast, 'notice' | 'tone' | 'action'>): boolean {
  if (t.tone === 'warn') return false;
  return t.notice ?? NEWS_ACTION.test(t.action?.label ?? '');
}

/** When each notice first asked for the screen. */
const since = new Map<string, number>();
let timer: ReturnType<typeof setTimeout> | undefined;
let timerAt = Infinity;
let offs: (() => void)[] = [];

function pumpIn(ms: number): void {
  const at = performance.now() + ms;
  if (timer !== undefined && timerAt <= at) return;
  clearTimeout(timer);
  timerAt = at;
  timer = setTimeout(() => {
    timer = undefined;
    timerAt = Infinity;
    pump();
  }, ms);
}

const overdue = (id: string) => performance.now() - (since.get(id) ?? 0) >= MAX_WAIT_MS;

/** Show what may show now, take back what is in the way of a card, and come back when the longest wait is up. */
function pump(): void {
  const ui = useUI.getState();
  const alive = new Set([...ui.toasts, ...ui.heldToasts].map((t) => t.id));
  for (const id of since.keys()) if (!alive.has(id)) since.delete(id);
  // Time on a screen nobody sees would use up the toast: wait for the resume.
  if (!isAppActive()) return;
  const big = isBigCelebrationShowing();
  if (big) {
    for (const t of ui.toasts) if (since.has(t.id) && !overdue(t.id)) ui.holdToast(t.id);
  }
  let nextDue = Infinity;
  for (const t of useUI.getState().heldToasts) {
    const now = useUI.getState();
    const late = overdue(t.id);
    const room = late ? ROOM_OVERDUE : now.panel || now.quickAddOpen ? ROOM_UNDER_SHEET : ROOM;
    if ((late || !big) && now.toasts.length < room) now.showToast(t.id);
    else if (!late) nextDue = Math.min(nextDue, (since.get(t.id) ?? 0) + MAX_WAIT_MS - performance.now());
  }
  if (nextDue < Infinity) pumpIn(Math.max(0, nextDue) + 1);
}

export function startNotices(): void {
  if (offs.length > 0) return;
  setToastGate((t) => {
    if (!isNotice(t)) return false;
    since.set(t.id, performance.now());
    // Decide after this tick: the card that belongs to the same event may not be queued yet.
    pumpIn(0);
    return true;
  });
  let wasBig = isBigCelebrationShowing();
  offs = [
    useCelebration.subscribe(() => {
      const big = isBigCelebrationShowing();
      if (big && !wasBig) pump();
      else if (!big && wasBig) pumpIn(AFTER_CARD_MS);
      wasBig = big;
    }),
    useUI.subscribe((s, prev) => {
      if (s.heldToasts.length > 0 && (s.toasts !== prev.toasts || s.panel !== prev.panel || s.quickAddOpen !== prev.quickAddOpen)) pumpIn(0);
    }),
    onAppResume(() => pumpIn(0))
  ];
}

/** Stop holding; whatever still waits is shown rather than dropped. */
export function stopNotices(): void {
  for (const off of offs) off();
  offs = [];
  setToastGate(null);
  clearTimeout(timer);
  timer = undefined;
  timerAt = Infinity;
  since.clear();
  for (const t of useUI.getState().heldToasts) useUI.getState().showToast(t.id);
}
