/**
 * Plays the reward ladder (ladder/ladder.ts, GDD §11.1): for every event it picks the rung, asks for the
 * layers that fit the player's settings and fires them: impact (sting, haptic, pop, ring, glow, confetti),
 * payout (pieces flying to the HUD), afterglow (the in-world burst and island sparkle) and music ducking.
 * Also runs the card queue: celebration:start/end events and auto-advance timers. Lives outside React.
 *
 * A task's impact and payout fire the instant the completion is committed (`taskImpact`, called straight
 * from the bus), not when its card comes up: the sound must answer the tap, and the payout must be known
 * before the HUD re-renders. The card is only the readable summary and never blocks anything.
 */
import { bus } from '../../core/events';
import { getSettings } from '../../core/settings';
import type { CompletionRecord, RewardBundle } from '../../core/types';
import { duckMusic, duckMusicFor } from '../audio/music';
import { playSfx } from '../audio/sfx';
import { currentKey, playSting } from '../audio/stings';
import { semi } from '../audio/synth';
import { confettiAt, confettiRain, sparkleAt } from '../fx/confetti';
import { haptic } from '../fx/haptics';
import { startPayout, tagForRecord } from '../fx/payout';
import { pressOrigin } from '../fx/press';
import { screenPop } from '../fx/screenPop';
import { glowAt, ringAt, screenBloom } from '../fx/stage';
import { cardRung, layersFor, taskRung, type Layers, type Rung } from '../ladder/ladder';
import { hasMoment, type Moment } from '../ladder/moments';
import { keyShift } from '../ladder/phrase';
import { celebrationIntensity } from '../prefs';
import { triggerWorldBurst } from '../world/fxRuntime';
import { startBlossomWatch } from './blossomWatch';
import { cardDuration, type Card } from './queue';
import { dismissCelebration, useCelebration } from './store';

let timer: ReturnType<typeof setTimeout> | null = null;
let unsub: (() => void) | null = null;
let lastOrigin: { x: number; y: number } | null = null;
/** When the last few task impacts fired: several in one breath share one burst instead of stacking it. */
const recentImpacts: number[] = [];
const PILE_WINDOW_MS = 260;

function clock(): number {
  return typeof performance !== 'undefined' ? performance.now() : 0;
}

function centerOf(el: Element): { x: number; y: number } | null {
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/**
 * Remember where the player acted (checkbox / buy button) so effects burst from there: the spot that was
 * just pressed, else the check-off control of that task if one is on screen (the ui marks them with
 * `data-fx="task-check"`), else whatever has focus.
 */
export function captureOrigin(taskId?: string): void {
  lastOrigin = null;
  if (typeof document === 'undefined') return;
  const pressed = pressOrigin(taskId);
  if (pressed) {
    lastOrigin = pressed;
    return;
  }
  if (taskId && typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    const check = document.querySelector(`[data-fx="task-check"][data-task-id="${CSS.escape(taskId)}"]`);
    const c = check ? centerOf(check) : null;
    if (c) {
      lastOrigin = c;
      return;
    }
  }
  const el = document.activeElement;
  if (!(el instanceof HTMLElement) || el === document.body) return;
  if (el.closest('[data-testid="celebration"]')) return;
  lastOrigin = centerOf(el);
}

function screenCenter(): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 0, y: 0 };
  return { x: window.innerWidth / 2, y: window.innerHeight * 0.42 };
}

/** Where the totals of the card on screen are (payouts of level-ups, goals and claims start there). */
function cardCenter(): { x: number; y: number } {
  if (typeof document !== 'undefined') {
    const el = document.querySelector('.cel-totals') ?? document.querySelector('.cel-card');
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
  }
  return screenCenter();
}

function takeOrigin(): { x: number; y: number } {
  const o = lastOrigin ?? screenCenter();
  lastOrigin = null;
  return o;
}

function layers(rung: Rung): Layers {
  const s = getSettings();
  return layersFor(rung, { intensity: celebrationIntensity(), reducedMotion: s.reducedMotion, lowQuality: s.quality === 'low' });
}

/** Pitch that moves the fixed fanfares (written in C) into the key of the island's music. */
function inKey(): number {
  return semi(keyShift(currentKey()));
}

/** The visible part of an impact at a point: ring, glow, bloom, confetti, cannons, rain, sparkles. */
function impactVisuals(L: Layers, x: number, y: number, tag: number): void {
  if (L.ring > 0) ringAt(x, y, { radius: L.ring, tag, width: 5 + L.ring * 0.04 });
  if (L.glow > 0) glowAt(x, y, { radius: Math.max(40, L.ring * 0.95), alpha: L.glow, life: getSettings().reducedMotion ? 1.1 : 0.5, tag });
  if (L.bloom > 0) screenBloom(L.bloom, { delay: L.hitStop });
  if (L.confetti > 0) confettiAt(x, y, L.confetti, { power: 760 + L.ring * 3.6, treasure: L.treasure, delay: L.hitStop, tag });
  if (L.cannons > 0 && typeof window !== 'undefined') {
    const w = window.innerWidth;
    const h = window.innerHeight;
    confettiAt(w * 0.14, h * 0.92, L.cannons, { angle: -Math.PI / 2 + 0.42, spread: 0.7, power: 1250, delay: L.hitStop + 0.08, tag });
    confettiAt(w * 0.86, h * 0.92, L.cannons, { angle: -Math.PI / 2 - 0.42, spread: 0.7, power: 1250, delay: L.hitStop + 0.08, tag });
  }
  if (L.rain > 0) confettiRain(L.rain, { delay: L.hitStop + 0.2, tag });
  if (L.sparkles > 0) sparkleAt(x, y, L.sparkles, tag);
}

/**
 * A task was completed: impact, payout and afterglow, right now. Safe to call many times in one tick: the
 * first completions get the full burst, the rest of a pile share it (they still pay out and play their note).
 */
export function taskImpact(record: CompletionRecord, moments: readonly Moment[]): void {
  const rung = taskRung(record);
  const L = layers(rung);
  const o = takeOrigin();
  const tag = tagForRecord(record.id);
  const now = clock();
  while (recentImpacts.length > 0 && now - recentImpacts[0] > PILE_WINDOW_MS) recentImpacts.shift();
  const piled = recentImpacts.length >= 2;
  recentImpacts.push(now);

  // sound first: it is what answers the tap
  playSting('combo', { step: record.reward.tasksToday - 1, rung, volume: piled ? 0.7 : 1 });
  haptic(L.haptic);
  if (piled) {
    ringAt(o.x, o.y, { radius: L.ring * 0.7, tag });
  } else {
    screenPop(L.pop);
    impactVisuals(L, o.x, o.y, tag);
    triggerWorldBurst(L.world, record.reward.coins > 0, L.afterglow, L.hitStop);
    duckMusicFor(L.duck, L.duckFor, 'impact');
  }
  startPayout({ recordId: record.id, x: o.x, y: o.y, coins: record.reward.coins, stars: record.reward.stars, xp: record.reward.xp, maxFlyers: L.flyers, flight: L.flight, delay: L.hitStop + 0.1 });

  // rhythm moments ride on top of the rung
  const reduced = getSettings().reducedMotion;
  const calm = celebrationIntensity() === 'calm';
  if (hasMoment(moments, 'firstToday')) playSting('firstToday', { delay: 0.42 });
  const streak = moments.find((m) => m.kind === 'streak');
  if (streak) {
    playSting('streak', { step: Math.min(8, Math.round(Math.log2(streak.value)) - 1), delay: 0.6 });
    if (!reduced && !calm && !piled) confettiAt(o.x, o.y, 26, { power: 900, treasure: 0.7, delay: 0.5, tag });
  }
  if (hasMoment(moments, 'dayClear')) {
    playSting('dayClear', { delay: 0.75 });
    duckMusicFor(0.45, 3, 'impact');
    triggerWorldBurst(0.9, false, 3.2, 0.5);
    if (!reduced && !calm) confettiRain(celebrationIntensity() === 'party' ? 70 : 40, { delay: 0.7, tag });
    else if (typeof window !== 'undefined') sparkleAt(window.innerWidth / 2, window.innerHeight * 0.3, 8, tag);
  }
}

function payFromCard(L: Layers, reward: Pick<RewardBundle, 'coins' | 'stars' | 'xp'> | null): void {
  if (!reward || (reward.coins <= 0 && reward.stars <= 0)) return;
  const c = cardCenter();
  startPayout({ recordId: null, x: c.x, y: c.y, coins: reward.coins, stars: reward.stars, xp: 0, maxFlyers: L.flyers, flight: L.flight, delay: 0.55, from: cardCenter });
}

/** A card that is not a task came up: play its rung. (Task cards were already played by `taskImpact`.) */
function cardFeedback(card: Card): void {
  if (card.kind === 'task' || card.kind === 'bigTask') return;
  const rung = cardRung(card.kind, { unlockKind: card.kind === 'unlock' ? card.node.kind : undefined, homeStage: card.kind === 'home' ? card.stage : undefined });
  const L = layers(rung);
  const c = screenCenter();
  const pitch = inKey();
  switch (card.kind) {
    case 'goal':
      playSfx('levelUp', { pitch });
      playSfx('unlock', { delay: 0.5, volume: 0.8, pitch });
      payFromCard(L, card.reward);
      break;
    case 'levelUp':
      playSfx('levelUp', { pitch });
      payFromCard(L, card.reward);
      break;
    case 'unlock':
      playSfx('unlock', { pitch });
      break;
    case 'home':
      playSfx('place');
      playSfx('unlock', { delay: 0.25, volume: card.stage === 3 ? 1 : 0.8, pitch });
      break;
    case 'questClaim':
      playSfx('questComplete', { pitch });
      payFromCard(L, card.quest.reward);
      break;
    case 'gift':
      // The item is revealed by the card after a held breath (Reveal in the overlay plays its sounds);
      // a coin blossom has nothing to hide, so its coins simply pay out.
      if (card.itemId === null) {
        playSfx('gift', { pitch });
        payFromCard(L, { coins: card.coins ?? 0, stars: 0, xp: 0 });
      }
      break;
  }
  haptic(L.haptic);
  screenPop(L.pop);
  impactVisuals(L, c.x, c.y, 0);
  triggerWorldBurst(L.world, card.kind === 'goal', L.afterglow, L.hitStop);
}

function isTaskKind(kind: string | undefined): boolean {
  return kind === 'task' || kind === 'bigTask';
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
      // the same card changed (another task merged in, or one was undone): give it its time again
      armTimer(cur, state.queue.length);
      return;
    }
    if (old) bus.emit('celebration:end', { kind: old.kind });
    // Big cards hold the music down for as long as they show; a task card's impact ducked it already.
    duckMusic(!!cur && !isTaskKind(cur.kind), 'celebration', cur ? layers(cardRung(cur.kind)).duck : undefined);
    if (cur) {
      bus.emit('celebration:start', { kind: cur.kind });
      cardFeedback(cur);
      armTimer(cur, state.queue.length);
    } else {
      if (timer) clearTimeout(timer);
      timer = null;
    }
  });
}

/** Small non-modal purchase pop: sound + a little confetti from the buy button. */
export function purchaseFeedback(): void {
  const o = takeOrigin();
  playSfx('purchase', { pitch: inKey() });
  haptic('tick');
  if (getSettings().reducedMotion) sparkleAt(o.x, o.y, 5);
  else confettiAt(o.x, o.y, celebrationIntensity() === 'calm' ? 10 : 24, { power: 600, treasure: 0.5 });
}

/** A sample of the current intensity at a point (the settings control plays it when an option is picked). */
export function previewCelebration(x: number, y: number): void {
  const L = layers('burst');
  playSting('combo', { step: 2, rung: 'burst', volume: 0.8 });
  haptic(L.haptic);
  screenPop(L.pop * 0.6);
  impactVisuals(L, x, y, 0);
}

/** Test helper. */
export function __resetControllerForTests(): void {
  recentImpacts.length = 0;
  lastOrigin = null;
}
