/**
 * Side effects for the celebration queue: sounds, confetti, screen pop, haptics, world bursts,
 * music ducking, celebration:start/end events and auto-advance timers. Lives outside React.
 */
import { bus } from '../../core/events';
import { getSettings } from '../../core/settings';
import { duckMusic } from '../audio/music';
import { playSfx } from '../audio/sfx';
import { semi } from '../audio/synth';
import { confettiAt, confettiRain, sparkleAt } from '../fx/confetti';
import { haptic } from '../fx/haptics';
import { screenPop } from '../fx/screenPop';
import { triggerWorldBurst } from '../world/fxRuntime';
import { startBlossomWatch } from './blossomWatch';
import { cardDuration, type Card, type TaskCard } from './queue';
import { dismissCelebration, useCelebration } from './store';

let timer: ReturnType<typeof setTimeout> | null = null;
let unsub: (() => void) | null = null;
let lastOrigin: { x: number; y: number } | null = null;

/** Remember where the player tapped (checkbox / buy button) so confetti bursts from there. */
export function captureOrigin(): void {
  lastOrigin = null;
  if (typeof document === 'undefined') return;
  const el = document.activeElement;
  if (!(el instanceof HTMLElement) || el === document.body) return;
  if (el.closest('[data-testid="celebration"]')) return;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return;
  if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return;
  lastOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function screenCenter(): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 0, y: 0 };
  return { x: window.innerWidth / 2, y: window.innerHeight * 0.42 };
}

function takeOrigin(): { x: number; y: number } {
  const o = lastOrigin ?? screenCenter();
  lastOrigin = null;
  return o;
}

/** Complete sting pitch: one whole step higher per task today, capped at an octave. */
export function comboPitch(tasksToday: number): number {
  return semi(Math.min(Math.max(0, tasksToday - 1), 6) * 2);
}

function taskFeedback(card: TaskCard, merged: boolean): void {
  const last = card.records[card.records.length - 1];
  if (!last) return;
  const big = card.kind === 'bigTask' && (!merged || last.size === 'L');
  const reduced = getSettings().reducedMotion;
  const o = takeOrigin();
  playSfx('complete', { pitch: comboPitch(last.reward.tasksToday) });
  if (big) playSfx('star', { delay: 0.35 });
  haptic(big ? 'big' : 'success');
  screenPop(big ? 1.25 : 0.8);
  if (reduced) {
    sparkleAt(o.x, o.y, big ? 12 : 8);
  } else {
    confettiAt(o.x, o.y, big ? 110 : 60, { power: big ? 1100 : 850 });
    const c = screenCenter();
    if (big) {
      confettiRain(90);
      confettiAt(c.x * 0.4, c.y * 1.6, 40, { angle: -Math.PI / 2 + 0.5, spread: 0.8, power: 1200 });
      confettiAt(c.x * 1.6, c.y * 1.6, 40, { angle: -Math.PI / 2 - 0.5, spread: 0.8, power: 1200 });
    }
  }
  triggerWorldBurst(big ? 1.4 : 1, true);
}

function cardFeedback(card: Card): void {
  const reduced = getSettings().reducedMotion;
  const c = screenCenter();
  switch (card.kind) {
    case 'task':
    case 'bigTask':
      taskFeedback(card, false);
      return;
    case 'goal':
      playSfx('levelUp');
      playSfx('unlock', { delay: 0.5, volume: 0.8 });
      haptic('big');
      screenPop(1.4);
      if (reduced) sparkleAt(c.x, c.y, 14);
      else {
        confettiRain(160);
        confettiAt(c.x, c.y, 80, { power: 1200, treasure: 0.3 });
      }
      triggerWorldBurst(1.5, true);
      return;
    case 'levelUp':
      playSfx('levelUp');
      haptic('success');
      screenPop(1);
      if (reduced) sparkleAt(c.x, c.y, 10);
      else confettiAt(c.x, c.y, 80, { treasure: 0.35 });
      triggerWorldBurst(1.1, false);
      return;
    case 'unlock':
      playSfx('unlock');
      haptic('success');
      screenPop(0.9);
      if (reduced) sparkleAt(c.x, c.y, 10);
      else confettiAt(c.x, c.y, 70, { treasure: 0.25, power: 950 });
      triggerWorldBurst(1, false);
      return;
    case 'home':
      playSfx('place');
      playSfx('unlock', { delay: 0.25, volume: card.stage === 3 ? 1 : 0.8 });
      haptic(card.stage === 3 ? 'big' : 'success');
      screenPop(card.stage === 3 ? 1.3 : 0.9);
      if (reduced) sparkleAt(c.x, c.y, 10);
      else {
        confettiAt(c.x, c.y, card.stage === 3 ? 90 : 55, { treasure: 0.2, power: 950 });
        if (card.stage === 3) confettiRain(120);
      }
      triggerWorldBurst(card.stage === 3 ? 1.3 : 0.9, false);
      return;
    case 'questClaim':
      playSfx('questComplete');
      haptic('success');
      screenPop(0.6);
      if (reduced) sparkleAt(c.x, c.y, 8);
      else confettiAt(c.x, c.y, 45, { treasure: 0.3 });
      return;
    case 'gift':
      playSfx('gift');
      haptic('success');
      screenPop(0.6);
      if (reduced) sparkleAt(c.x, c.y, 8);
      else confettiAt(c.x, c.y, 45, { treasure: 0.2 });
      triggerWorldBurst(0.7, false);
      return;
  }
}

function armTimer(card: Card, backlog: number): void {
  if (timer) clearTimeout(timer);
  const key = card.key;
  timer = setTimeout(() => {
    timer = null;
    if (useCelebration.getState().current?.key === key) dismissCelebration();
  }, cardDuration(card, backlog));
}

/** Subscribe the controller to the queue store (idempotent). */
export function startCelebrationController(): void {
  startBlossomWatch();
  if (unsub) return;
  unsub = useCelebration.subscribe((state, prev) => {
    const cur = state.current;
    const old = prev.current;
    if (cur === old) return;
    if (cur && old && cur.key === old.key) {
      // merged: another task finished while this card is showing → fast-forward + fresh sting
      if (cur.kind === 'task' || cur.kind === 'bigTask') {
        const prevMerges = old.kind === 'task' || old.kind === 'bigTask' ? old.merges : 0;
        if (cur.merges !== prevMerges) taskFeedback(cur, true);
      }
      armTimer(cur, state.queue.length);
      return;
    }
    if (old) bus.emit('celebration:end', { kind: old.kind });
    if (cur) {
      if (!old) duckMusic(true, 'celebration');
      bus.emit('celebration:start', { kind: cur.kind });
      cardFeedback(cur);
      armTimer(cur, state.queue.length);
    } else {
      if (timer) clearTimeout(timer);
      timer = null;
      duckMusic(false, 'celebration');
    }
  });
}

/** Small non-modal purchase pop: sound + a little confetti from the buy button. */
export function purchaseFeedback(): void {
  const o = takeOrigin();
  playSfx('purchase');
  haptic('tick');
  if (getSettings().reducedMotion) sparkleAt(o.x, o.y, 5);
  else confettiAt(o.x, o.y, 24, { power: 600, treasure: 0.5 });
}
