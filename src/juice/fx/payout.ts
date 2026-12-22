/**
 * Payout: coins, stars and XP physically fly from where the reward was earned to their HUD counters, which
 * bump as each piece lands and count up in step with the arrivals.
 *
 * The HUD belongs to the ui module. Juice reaches it in two ways, and works with either:
 *  - always: the counters are found by their contracted test ids (`hud-coins`, `hud-stars`, `hud-level`),
 *    read once per payout, and bumped with the Web Animations API (transform only, nothing is written to
 *    the element's classes or styles);
 *  - when the HUD adopts `useHudCounter` (fx/hudCounter.ts): juice also writes the number, so it stays at
 *    the old value while the pieces are in the air and climbs as they land.
 *
 * Where a piece lands is always somewhere the player can see. On a phone with a panel open, the Undo toast and
 * the celebration card lie over the HUD; the pieces then land on the totals of the card instead (which count
 * up at the same time), and the hidden HUD counter still ends on the exact number.
 *
 * Undo: `reversePayout` stops a payout in flight, lets the counters fall back and sends a few faint pieces
 * drifting back out of the HUD. No sound of its own, no confetti: quiet, exact, never a punishment.
 */
import { getSettings } from '../../core/settings';
import { playSting } from '../audio/stings';
import { flyerCount } from '../ladder/ladder';
import { cancelTag, flyerTo, ghostsFrom, glowAt, moveWaitingFlyers, openCardWindow, retargetFlyers, setArrivalHandler, sparkleAt, SLOT_COINS, SLOT_STARS, SLOT_XP, type Slot } from './stage';

const SELECTORS = ['[data-testid="hud-coins"]', '[data-testid="hud-stars"]', '[data-testid="hud-level"]'] as const;
/** The same three amounts on the celebration card. */
const CARD_SELECTORS = ['.cel-root .cel-total--coin svg', '.cel-root .cel-total--star svg', '.cel-root .cel-total--xp .cel-xp-badge'] as const;
/** When a payout checks what lies over the HUD: once the card and toast are up, and again once they have settled. */
const COVER_CHECKS_MS = [130, 430] as const;
/** Pieces that have not landed after this long never will (no canvas, a stalled tab): the counters stop waiting. */
export const PAYOUT_GIVE_UP_MS = 4000;
const SLOT_NAMES = ['coins', 'stars', 'xp'] as const;
export type CounterKind = 'coins' | 'stars';

interface Payout {
  tag: number;
  amounts: [number, number, number];
  flyers: [number, number, number];
  arrived: [number, number, number];
  /** The card's icon each slot lands on while the HUD is covered (null: it lands on the HUD). */
  onCard: [HTMLElement | null, HTMLElement | null, HTMLElement | null];
  from: PayoutRequest['from'];
}

interface Counter {
  el: HTMLElement;
  value: number;
  shown: number;
  format: (n: number) => string;
  raf: number;
  from: number;
  start: number;
  dur: number;
}

const payouts = new Map<number, Payout>();
const tagByRecord = new Map<string, number>();
const counters: (Counter | null)[] = [null, null, null];
const targets: (HTMLElement | null)[] = [null, null, null];
const icons: (HTMLElement | null)[] = [null, null, null];
const targetX = [0, 0, 0];
const targetY = [0, 0, 0];
const targetOk = [false, false, false];
const bumpAnim: (Animation | null)[] = [null, null, null];
const bumpEl: (HTMLElement | null)[] = [null, null, null];
const bumpDip = [false, false, false];
const lastBump = [-Infinity, -Infinity, -Infinity];
const lastTick = [-Infinity, -Infinity, -Infinity];
const scratch: [number, number, number] = [0, 0, 0];
let nextTag = 1;

const BUMP: Keyframe[] = [{ transform: 'scale(1)' }, { transform: 'scale(1.17)', offset: 0.28 }, { transform: 'scale(0.97)', offset: 0.62 }, { transform: 'scale(1)' }];
const DIP: Keyframe[] = [{ transform: 'scale(1)' }, { transform: 'scale(0.93)', offset: 0.35 }, { transform: 'scale(1)' }];

function clock(): number {
  return typeof performance !== 'undefined' ? performance.now() : 0;
}

/** The tag that owns every effect of one completion (confetti, flyers), so undo can take them back. */
export function tagForRecord(recordId: string): number {
  let t = tagByRecord.get(recordId);
  if (t === undefined) {
    t = nextTag++;
    tagByRecord.set(recordId, t);
    // completions are undone soon or never: keep the map small
    if (tagByRecord.size > 64) {
      const oldest = tagByRecord.keys().next().value;
      if (oldest !== undefined) tagByRecord.delete(oldest);
    }
  }
  return t;
}

function locate(slot: number): boolean {
  let el = targets[slot];
  if (!el || !el.isConnected) {
    const pill = typeof document !== 'undefined' ? document.querySelector<HTMLElement>(SELECTORS[slot]) : null;
    // the HUD marks the glyph a piece should land on (ui/hudFx.ts); without the mark, aim at the pill
    icons[slot] = pill?.querySelector<HTMLElement>('[data-fx-icon]') ?? null;
    el = pill;
    targets[slot] = el;
  }
  if (!el) return (targetOk[slot] = false);
  const icon = icons[slot];
  const r = (icon && icon.isConnected ? icon : el).getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return (targetOk[slot] = false);
  targetX[slot] = icon || slot === SLOT_XP ? r.left + r.width / 2 : r.left + Math.min(r.width / 2, 20);
  targetY[slot] = r.top + r.height / 2;
  return (targetOk[slot] = true);
}

function inside(el: Element | null, px: number, py: number): boolean {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
}

/** True when the toast stack or a celebration card lies over the (located) HUD counter. */
function covered(slot: number): boolean {
  const stack = document.querySelector('.ui-toasts');
  if (stack && stack.childElementCount > 0 && inside(stack, targetX[slot], targetY[slot])) return true;
  return inside(document.querySelector('.cel-root .cel-card'), targetX[slot], targetY[slot]);
}

/** Point the scratch target of a slot at the card's own total when the HUD is covered. Returns that element. */
function redirect(slot: number): HTMLElement | null {
  if (!targetOk[slot] || !covered(slot)) return null;
  const el = document.querySelector<HTMLElement>(CARD_SELECTORS[slot]);
  const r = el?.getBoundingClientRect();
  if (!el || !r || r.width === 0) return null;
  targetX[slot] = r.left + r.width / 2;
  targetY[slot] = r.top + r.height / 2;
  return el;
}

/** Look again at what a running payout flies to. */
function checkCover(tagId: number): void {
  const p = payouts.get(tagId);
  if (!p) return;
  const from = p.from?.();
  if (from) moveWaitingFlyers(tagId, from.x, from.y);
  let onCard = false;
  for (let slot = 0; slot < 3; slot++) {
    if (p.flyers[slot] === 0 || p.arrived[slot] >= p.flyers[slot] || !locate(slot)) continue;
    p.onCard[slot] = redirect(slot);
    retargetFlyers(tagId, slot as Slot, targetX[slot], targetY[slot]);
    if (p.onCard[slot]) onCard = true;
  }
  if (!onCard) return;
  const r = document.querySelector('.cel-root .cel-card')?.getBoundingClientRect();
  if (r && r.width > 0) openCardWindow(r.left, r.top, r.width, r.height);
}

function bump(slot: number, dip: boolean, onCard: HTMLElement | null = null): void {
  // the glyph hops when the HUD marks one; otherwise the whole pill does
  const el = onCard ?? icons[slot] ?? targets[slot];
  if (!el || !el.isConnected || typeof el.animate !== 'function') return;
  if (getSettings().reducedMotion) return;
  const now = clock();
  if (now - lastBump[slot] < 70) return;
  lastBump[slot] = now;
  try {
    let a = bumpAnim[slot];
    if (!a || bumpEl[slot] !== el || bumpDip[slot] !== dip) {
      a?.cancel();
      a = el.animate(dip ? DIP : BUMP, { duration: dip ? 240 : 260, easing: 'ease-out' });
      bumpAnim[slot] = a;
      bumpEl[slot] = el;
      bumpDip[slot] = dip;
    } else {
      a.cancel();
      a.play();
    }
  } catch {
    bumpAnim[slot] = null;
  }
}

/* ------------------------------------------------------------------ */
/* Counters the HUD handed over                                        */
/* ------------------------------------------------------------------ */

/** Amount of a slot that is still in the air. */
function pending(slot: number): number {
  let sum = 0;
  for (const p of payouts.values()) {
    const n = p.flyers[slot];
    if (n === 0) continue;
    sum += p.amounts[slot] - Math.round((p.amounts[slot] * p.arrived[slot]) / n);
  }
  return sum;
}

function write(c: Counter, v: number): void {
  if (v === c.shown) return;
  c.shown = v;
  c.el.textContent = c.format(v);
}

function stopCount(c: Counter): void {
  if (c.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(c.raf);
  c.raf = 0;
}

function countTo(c: Counter, to: number, ms: number): void {
  stopCount(c);
  if (typeof requestAnimationFrame !== 'function' || ms <= 0 || to === c.shown) {
    write(c, to);
    return;
  }
  c.from = c.shown;
  c.start = clock();
  c.dur = ms;
  const step = (t: number) => {
    const k = Math.min(1, Math.max(0, (t - c.start) / c.dur));
    const eased = 1 - Math.pow(1 - k, 3);
    write(c, Math.round(c.from + (c.value - c.from) * eased));
    c.raf = k < 1 ? requestAnimationFrame(step) : 0;
  };
  c.raf = requestAnimationFrame(step);
}

/** Show what the counter should show right now: its value minus whatever is still flying towards it. */
function render(slot: number): void {
  const c = counters[slot];
  if (!c) return;
  const held = pending(slot);
  if (held > 0) {
    // Already counting past what these pieces hold back (their card waited behind another one, and the reward was
    // counted meanwhile): let it finish rather than freeze just short of the total.
    if (c.raf && c.shown > c.value - held) return;
    stopCount(c);
    // never count backwards while pieces are landing
    write(c, Math.max(Math.min(c.shown, c.value), c.value - held));
  } else if (c.value !== c.shown && !c.raf) {
    write(c, c.value);
  }
}

/** The HUD gives juice the element that shows a number. Returns the release function. */
export function registerHudCounter(kind: CounterKind, el: HTMLElement, value: number, format: (n: number) => string = String): () => void {
  const slot = kind === 'coins' ? SLOT_COINS : SLOT_STARS;
  const c: Counter = { el, value, shown: value, format, raf: 0, from: value, start: 0, dur: 0 };
  counters[slot] = c;
  el.textContent = format(value);
  return () => {
    stopCount(c);
    if (counters[slot] === c) counters[slot] = null;
  };
}

/** The HUD reports the real value of a counter whenever it changes. */
export function setHudCounterValue(kind: CounterKind, value: number): void {
  const slot = kind === 'coins' ? SLOT_COINS : SLOT_STARS;
  const c = counters[slot];
  if (!c || c.value === value) return;
  const before = c.value;
  c.value = value;
  if (pending(slot) > 0) {
    render(slot);
    return;
  }
  // No pieces in the air (a purchase, a refund, a reduced-motion payout): a gentle count on its own.
  if (value > before) countTo(c, value, getSettings().reducedMotion ? 700 : 450);
  else {
    stopCount(c);
    write(c, value);
  }
}

/** What a handed-over counter currently shows (tests). */
export function hudCounterShown(kind: CounterKind): number | null {
  return counters[kind === 'coins' ? SLOT_COINS : SLOT_STARS]?.shown ?? null;
}

/* ------------------------------------------------------------------ */
/* Payouts                                                             */
/* ------------------------------------------------------------------ */

function onArrive(slot: Slot, tagId: number, atX: number, atY: number): void {
  const p = payouts.get(tagId);
  if (!p) return;
  const index = p.arrived[slot]++;
  const now = clock();
  // ticks closer together than this blur into a buzz: let the pieces land silently instead
  if (now - lastTick[slot] >= (slot === SLOT_COINS ? 42 : 80)) {
    lastTick[slot] = now;
    playSting(slot === SLOT_COINS ? 'coinTick' : slot === SLOT_STARS ? 'starTick' : 'xpTick', { step: index, volume: slot === SLOT_COINS ? 0.7 : 0.75 });
  }
  bump(slot, false, p.onCard[slot]);
  render(slot);
  if (p.arrived[slot] >= p.flyers[slot] && slot !== SLOT_XP) sparkleAt(atX, atY - 4, 2);
  if (p.arrived[0] >= p.flyers[0] && p.arrived[1] >= p.flyers[1] && p.arrived[2] >= p.flyers[2]) {
    payouts.delete(tagId);
    render(SLOT_COINS);
    render(SLOT_STARS);
  }
}

export interface PayoutRequest {
  /** Completion this payout belongs to (null for level-ups, goals, claims: those are never undone). */
  recordId: string | null;
  x: number;
  y: number;
  coins: number;
  stars: number;
  xp: number;
  /** Most pieces per counter (Layers.flyers). 0 = nothing flies; the counters tick up gently instead. */
  maxFlyers: number;
  /** Where the pieces leave from, asked again once the card they come out of is on screen. */
  from?: () => { x: number; y: number };
  /** Seconds in the air (Layers.flight). */
  flight: number;
  /** Seconds before the first piece leaves (after the impact beat). */
  delay?: number;
}

/** Start a payout. Returns its tag (0 when nothing flies). */
export function startPayout(req: PayoutRequest): number {
  if (typeof document === 'undefined') return 0;
  setArrivalHandler(onArrive);
  const tagId = req.recordId ? tagForRecord(req.recordId) : nextTag++;
  const amounts: [number, number, number] = [Math.max(0, req.coins), Math.max(0, req.stars), Math.max(0, req.xp)];
  const flyers: [number, number, number] = [0, 0, 0];
  const delay = Math.max(0, req.delay ?? 0);
  if (req.maxFlyers > 0 && !getSettings().reducedMotion) {
    for (let slot = 0; slot < 3; slot++) {
      if (amounts[slot] <= 0 || !locate(slot)) continue;
      const n = flyerCount(amounts[slot], SLOT_NAMES[slot], req.maxFlyers);
      // coins lead, stars follow a beat later, XP slips in between
      const lead = delay + (slot === SLOT_STARS ? 0.14 : slot === SLOT_XP ? 0.08 : 0);
      const gap = slot === SLOT_STARS ? 0.075 : 0.042;
      let sent = 0;
      for (let i = 0; i < n; i++) if (flyerTo(slot as Slot, req.x, req.y, targetX[slot], targetY[slot], { delay: lead + i * gap, dur: req.flight * (0.92 + Math.random() * 0.16), tag: tagId })) sent++;
      flyers[slot] = sent;
    }
  } else {
    // Calm version: no flight. A slow glow where the reward lands, one soft tick each, and the count-up.
    for (let slot = 0; slot < 2; slot++) {
      if (amounts[slot] <= 0 || !locate(slot)) continue;
      playSting(slot === SLOT_COINS ? 'coinTick' : 'starTick', { step: 0, volume: 0.6, delay: 0.12 + slot * 0.2 });
    }
    // (the glows wait for the impact's own glow to pass the flash guard, and for the card to be up)
    for (let slot = 0; slot < 2; slot++) {
      if (amounts[slot] <= 0) continue;
      setTimeout(() => {
        if (typeof document === 'undefined' || (req.recordId && tagByRecord.get(req.recordId) !== tagId) || !locate(slot)) return;
        redirect(slot);
        glowAt(targetX[slot], targetY[slot], { radius: 34, alpha: 0.3, life: 1.1, tag: tagId });
      }, 380 + slot * 380);
    }
  }
  if (flyers[0] + flyers[1] + flyers[2] > 0) {
    payouts.set(tagId, { tag: tagId, amounts, flyers, arrived: [0, 0, 0], onCard: [null, null, null], from: req.from });
    for (const ms of COVER_CHECKS_MS) setTimeout(checkCover, ms, tagId);
    setTimeout(() => {
      if (!payouts.delete(tagId)) return;
      render(SLOT_COINS);
      render(SLOT_STARS);
    }, PAYOUT_GIVE_UP_MS + (delay + req.flight) * 1000);
    render(SLOT_COINS);
    render(SLOT_STARS);
  }
  return tagId;
}

/** Undo: take the payout of a completion back, quietly. */
export function reversePayout(recordId: string, reward: { coins: number; stars: number }): void {
  const tagId = tagByRecord.get(recordId);
  if (tagId !== undefined) {
    cancelTag(tagId, scratch);
    payouts.delete(tagId);
    tagByRecord.delete(recordId);
  }
  if (typeof document === 'undefined') return;
  const reduced = getSettings().reducedMotion;
  for (let slot = 0; slot < 2; slot++) {
    const c = counters[slot];
    if (c) {
      stopCount(c);
      write(c, c.value - pending(slot));
    }
    const amount = slot === SLOT_COINS ? reward.coins : reward.stars;
    if (amount <= 0 || !locate(slot)) continue;
    bump(slot, true);
    if (!reduced && !covered(slot)) ghostsFrom(slot as Slot, targetX[slot], targetY[slot] + 8, Math.min(3, amount), targetX[slot] + 10, targetY[slot] + 90);
  }
}

/** Payouts still in the air (tests). */
export function activePayouts(): number {
  return payouts.size;
}

/** Test helper. */
export function __resetPayoutForTests(): void {
  payouts.clear();
  tagByRecord.clear();
  for (let i = 0; i < 3; i++) {
    const c = counters[i];
    if (c) stopCount(c);
    counters[i] = null;
    targets[i] = null;
    icons[i] = null;
    bumpAnim[i] = null;
    bumpEl[i] = null;
    lastBump[i] = -Infinity;
    lastTick[i] = -Infinity;
  }
  nextTag = 1;
}
