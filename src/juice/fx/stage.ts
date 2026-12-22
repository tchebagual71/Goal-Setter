/**
 * The screen-space effects stage: one canvas (pointer-events none, z 85), one requestAnimationFrame loop and
 * one fixed pool for every 2D effect in the game: confetti, sparkles, impact rings, local glows, the soft
 * screen bloom, payout flyers on their way to the HUD, the motes that gather under a pressed checkbox and
 * the ghosts of an undone payout.
 *
 * Budget rules this file keeps:
 *  - nothing is allocated per frame or per particle (typed arrays + IndexPool, sprites from a pre-drawn atlas);
 *  - the loop only runs while something is alive and costs nothing when idle;
 *  - everything is time-based (seconds), delays are negative lifetimes, so there are no timers to leak;
 *  - every particle carries a tag, so the effects of one completion can be taken back when it is undone.
 */
import { getSettings } from '../../core/settings';
import { costEnd, costStart } from './cost';
import { clampLocalGlow, clampScreenFlash, flashGuard, LOCAL_GLOW_MAX_SHARE } from './flashGuard';
import { IndexPool } from './pool';

export const CONFETTI_COLORS = ['#ffb38a', '#f7a8c4', '#ffd166', '#8fd3c7', '#a7d8f0', '#c3b1e1', '#8cc97a', '#fff1a8'];
/** Hard cap on live 2D particles. Requests beyond it are dropped, oldest effects are never evicted. */
export const STAGE_CAPACITY = 360;
/** Largest single confetti request. */
export const BURST_MAX = 160;

/**
 * Longest step of one frame. Effects keep real time down to 4 fps (a payout that ran in slow motion would still be
 * landing when its Undo toast leaves); only a longer stall, such as a hidden tab, is skipped over.
 */
const MAX_STEP_S = 0.25;

const RECT = 0;
const CIRCLE = 1;
const STAR = 2;
const COIN = 3;
const SPARKLE = 4;
const RING = 5;
const GLOW = 6;
const FLYER = 7;
const MOTE = 8;
const GHOST = 9;

/** What a flyer carries (also its sprite and the HUD counter it flies to). */
export const SLOT_COINS = 0;
export const SLOT_STARS = 1;
export const SLOT_XP = 2;
export type Slot = typeof SLOT_COINS | typeof SLOT_STARS | typeof SLOT_XP;

const N = STAGE_CAPACITY;
const pool = new IndexPool(N);
const kind = new Uint8Array(N);
const color = new Uint8Array(N);
const tag = new Int32Array(N);
const x = new Float32Array(N);
const y = new Float32Array(N);
const vx = new Float32Array(N);
const vy = new Float32Array(N);
const rot = new Float32Array(N);
const vr = new Float32Array(N);
const size = new Float32Array(N);
const life = new Float32Array(N);
const maxLife = new Float32Array(N);
const phase = new Float32Array(N);
const flutter = new Float32Array(N);
const grav = new Float32Array(N);
// flyers / motes: start, control and target points, and the previous position for the trail
const ax = new Float32Array(N);
const ay = new Float32Array(N);
const bx = new Float32Array(N);
const by = new Float32Array(N);
const tx = new Float32Array(N);
const ty = new Float32Array(N);
const px = new Float32Array(N);
const py = new Float32Array(N);

let canvas: HTMLCanvasElement | null = null;
let ctx2d: CanvasRenderingContext2D | null = null;
let atlas: HTMLCanvasElement | null = null;
let glowSprite: HTMLCanvasElement | null = null;
let canvasUnavailable = false;
let raf = 0;
let last = 0;
let dpr = 1;
let viewW = 0;
let viewH = 0;

/**
 * The window over the card: while payout pieces land on a celebration card (fx/payout.ts, `redirect`), a second
 * small canvas the size of that card, above it, draws those pieces and nothing else. Confetti stays behind.
 */
let overCanvas: HTMLCanvasElement | null = null;
let over2d: CanvasRenderingContext2D | null = null;
let overOn = false;
let overX = 0;
let overY = 0;
let overW = 0;
let overH = 0;

// the screen bloom is a single shared value, not a particle
let bloomPeak = 0;
let bloomLife = 0;
let bloomDur = 0;

let arrivalHandler: ((slot: Slot, tagId: number, atX: number, atY: number) => void) | null = null;

/** Called when a payout flyer reaches its target (set once by fx/payout.ts). */
export function setArrivalHandler(fn: ((slot: Slot, tagId: number, atX: number, atY: number) => void) | null): void {
  arrivalHandler = fn;
}

/* ------------------------------------------------------------------ */
/* Canvas + sprite atlas                                               */
/* ------------------------------------------------------------------ */

const CELL = 64;
const SPARKLE_TINTS = ['#ffd166', '#ffffff', '#f7a8c4'];

function starPath(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, points: number, inner: number): void {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 === 0 ? r : r * inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    if (i === 0) g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    else g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
}

/** Row 0: circles, row 1: stars (both in the eight confetti colours); row 2: coin, gold star, XP orb, three sparkles, mote. */
function buildAtlas(): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = CELL * 8;
  c.height = CELL * 3;
  const g = c.getContext('2d');
  if (!g) return null;
  const h = CELL / 2;
  CONFETTI_COLORS.forEach((col, i) => {
    g.fillStyle = col;
    g.beginPath();
    g.arc(i * CELL + h, h, h * 0.8, 0, Math.PI * 2);
    g.fill();
    starPath(g, i * CELL + h, CELL + h, h * 0.92, 5, 0.45);
    g.fill();
  });
  const cy = CELL * 2 + h;
  // coin
  g.fillStyle = '#e9a920';
  g.beginPath();
  g.arc(h, cy, h * 0.92, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffd166';
  g.beginPath();
  g.arc(h, cy - 1.5, h * 0.72, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff1a8';
  g.beginPath();
  g.ellipse(h - h * 0.24, cy - h * 0.3, h * 0.2, h * 0.34, -0.6, 0, Math.PI * 2);
  g.fill();
  // gold star
  g.fillStyle = '#f2b632';
  starPath(g, CELL + h, cy, h * 0.96, 5, 0.48);
  g.fill();
  g.fillStyle = '#ffe08a';
  starPath(g, CELL + h, cy - 1, h * 0.66, 5, 0.48);
  g.fill();
  // XP orb
  g.fillStyle = '#a995d8';
  g.beginPath();
  g.arc(CELL * 2 + h, cy, h * 0.7, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#e4dcf7';
  g.beginPath();
  g.arc(CELL * 2 + h - 4, cy - 5, h * 0.3, 0, Math.PI * 2);
  g.fill();
  // sparkles
  SPARKLE_TINTS.forEach((col, i) => {
    g.fillStyle = col;
    starPath(g, CELL * (3 + i) + h, cy, h * 0.96, 4, 0.26);
    g.fill();
  });
  // mote
  g.fillStyle = '#fff6d6';
  g.beginPath();
  g.arc(CELL * 6 + h, cy, h * 0.5, 0, Math.PI * 2);
  g.fill();
  return c;
}

function buildGlow(): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255, 244, 205, 1)');
  grad.addColorStop(0.35, 'rgba(255, 226, 150, 0.55)');
  grad.addColorStop(1, 'rgba(255, 214, 120, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return c;
}

/**
 * The effects live beside the game's own layers, inside #root: the screen pop animates a transform on it, which
 * makes it a stacking context of its own, and a canvas outside would jump in front of the card while it runs.
 */
function layerHost(): HTMLElement {
  return document.getElementById('root') ?? document.body;
}

function ensureCanvas(): boolean {
  if (canvas && ctx2d) return true;
  if (canvasUnavailable || typeof document === 'undefined' || !document.body) return false;
  const c = document.createElement('canvas');
  let g: CanvasRenderingContext2D | null;
  try {
    g = c.getContext('2d');
  } catch {
    g = null;
  }
  if (!g) {
    canvasUnavailable = true;
    return false;
  }
  atlas = buildAtlas();
  glowSprite = buildGlow();
  c.className = 'cel-confetti';
  c.setAttribute('aria-hidden', 'true');
  Object.assign(c.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '85' });
  layerHost().appendChild(c);
  canvas = c;
  ctx2d = g;
  resize();
  window.addEventListener('resize', resize);
  return true;
}

function resize(): void {
  if (typeof window === 'undefined') return;
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  if (!canvas) return;
  // 1.5 is plenty for soft shapes and keeps the fill cost of a full-screen layer down on dense phones.
  dpr = Math.min(getSettings().quality === 'low' ? 1 : 1.5, window.devicePixelRatio || 1);
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
}

function measureView(): void {
  if (viewW === 0 && typeof window !== 'undefined') {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
  }
}

/* ------------------------------------------------------------------ */
/* Simulation + drawing                                                */
/* ------------------------------------------------------------------ */

function sprite(g: CanvasRenderingContext2D, col: number, row: number, cx: number, cy: number, s: number, angle: number, squash: number): void {
  if (!atlas) return;
  if (angle === 0 && squash === 1) {
    g.setTransform(dpr, 0, 0, dpr, cx * dpr, cy * dpr);
  } else {
    const c = Math.cos(angle) * dpr;
    const sn = Math.sin(angle) * dpr;
    g.setTransform(c * squash, sn * squash, -sn, c, cx * dpr, cy * dpr);
  }
  g.drawImage(atlas, col * CELL, row * CELL, CELL, CELL, -s / 2, -s / 2, s, s);
}

/** Let payout pieces show on top of a card that covers this rectangle (viewport px), until none are flying. */
export function openCardWindow(left: number, top: number, width: number, height: number): void {
  if (!ctx2d || typeof document === 'undefined') return;
  if (!overCanvas) {
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    if (!g) return;
    c.className = 'cel-over';
    c.setAttribute('aria-hidden', 'true');
    // above the card (86), below onboarding (90)
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', pointerEvents: 'none', zIndex: '87' });
    layerHost().appendChild(c);
    overCanvas = c;
    over2d = g;
  }
  const w = Math.ceil(width);
  const h = Math.ceil(height);
  if (overOn && overX === left && overY === top && overW === w && overH === h) return;
  overX = left;
  overY = top;
  overW = w;
  overH = h;
  overCanvas.width = Math.round(w * dpr);
  overCanvas.height = Math.round(h * dpr);
  overCanvas.style.width = `${w}px`;
  overCanvas.style.height = `${h}px`;
  overCanvas.style.transform = `translate(${left}px, ${top}px)`;
  overCanvas.style.display = 'block';
  overOn = true;
}

function closeCardWindow(): void {
  if (!overOn) return;
  overOn = false;
  if (overCanvas) overCanvas.style.display = 'none';
}

/** Position of a flyer at progress k: a short pop outwards, a breath, then an accelerating swoop to the target. */
function flyerAt(i: number, k: number): void {
  const out = k < 0.28 ? k / 0.28 : 1;
  const eo = 1 - (1 - out) * (1 - out);
  const hx = ax[i] + (bx[i] - ax[i]) * eo;
  const hy = ay[i] + (by[i] - ay[i]) * eo;
  if (k < 0.36) {
    x[i] = hx;
    y[i] = hy;
    return;
  }
  const t = (k - 0.36) / 0.64;
  const e = t * t * (0.6 + 0.4 * t);
  // bow the path sideways a little so a group of flyers fans out before converging
  const bow = Math.sin(t * Math.PI) * flutter[i];
  x[i] = hx + (tx[i] - hx) * e + bow;
  y[i] = hy + (ty[i] - hy) * e - Math.abs(bow) * 0.35;
}

/** Flyers drawn in the current frame (the card window closes when there are none left). */
let flying = 0;

/** Advance everything by dt seconds and, when a context is given, draw it. */
function advance(dt: number, g: CanvasRenderingContext2D | null): void {
  for (let n = pool.count - 1; n >= 0; n--) {
    const i = pool.active[n];
    life[i] += dt;
    const l = life[i];
    if (l < 0) continue;
    const k = kind[i];
    const m = maxLife[i];
    if (l >= m || (k <= COIN && y[i] > viewH + 40)) {
      const slot = color[i] as Slot;
      const tagId = tag[i];
      const atX = tx[i];
      const atY = ty[i];
      pool.release(i);
      if (k === FLYER && arrivalHandler) arrivalHandler(slot, tagId, atX, atY);
      continue;
    }
    const u = l / m;
    switch (k) {
      case RECT:
      case CIRCLE:
      case STAR:
      case COIN: {
        const drag = k === RECT || k === CIRCLE ? 2.1 : 1.4;
        vx[i] -= vx[i] * drag * dt;
        vy[i] -= vy[i] * drag * dt;
        vy[i] += grav[i] * dt;
        phase[i] += dt * 5;
        x[i] += (vx[i] + Math.sin(phase[i]) * flutter[i]) * dt;
        y[i] += vy[i] * dt;
        rot[i] += vr[i] * dt;
        if (!g) break;
        g.globalAlpha = Math.min(1, l / 0.1, (m - l) / 0.5);
        if (k === RECT) {
          const flip = Math.cos(phase[i] * 1.7);
          const sy = Math.abs(flip) < 0.15 ? 0.15 : flip;
          const c = Math.cos(rot[i]) * dpr;
          const sn = Math.sin(rot[i]) * dpr;
          g.setTransform(c, sn, -sn * sy, c * sy, x[i] * dpr, y[i] * dpr);
          g.fillStyle = CONFETTI_COLORS[color[i]];
          const s = size[i];
          g.fillRect(-s / 2, -s * 0.3, s, s * 0.6);
        } else if (k === CIRCLE) sprite(g, color[i], 0, x[i], y[i], size[i] * 0.9, 0, 1);
        else if (k === STAR) sprite(g, color[i], 1, x[i], y[i], size[i] * 1.25, rot[i], 1);
        else sprite(g, 0, 2, x[i], y[i], size[i] * 1.15, 0, Math.max(0.2, Math.abs(Math.cos(phase[i] * 2))));
        break;
      }
      case SPARKLE: {
        phase[i] += dt * 5;
        y[i] += vy[i] * dt;
        if (!g) break;
        g.globalAlpha = Math.min(1, l / 0.18, (m - l) / 0.5);
        sprite(g, 3 + color[i], 2, x[i], y[i], size[i] * (1.1 + 0.45 * Math.sin(phase[i] * 1.2)), 0, 1);
        break;
      }
      case RING: {
        if (!g) break;
        const e = 1 - (1 - u) * (1 - u) * (1 - u);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.globalAlpha = (1 - u) * 0.85;
        g.lineWidth = Math.max(0.5, vx[i] * (1 - u));
        g.strokeStyle = CONFETTI_COLORS[color[i]];
        g.beginPath();
        g.arc(x[i], y[i], Math.max(1, vy[i] + (size[i] - vy[i]) * e), 0, Math.PI * 2);
        g.stroke();
        break;
      }
      case GLOW: {
        if (!g || !glowSprite) break;
        // quick but not instant rise, long soft tail
        const rise = Math.min(1, l / 0.07);
        g.globalAlpha = vx[i] * rise * (1 - u) * (1 - u);
        const r = size[i] * (0.7 + 0.3 * u);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.drawImage(glowSprite, x[i] - r, y[i] - r, r * 2, r * 2);
        break;
      }
      case FLYER: {
        px[i] = x[i];
        py[i] = y[i];
        flyerAt(i, u);
        if (!g) break;
        const s = size[i] * (u < 0.12 ? 0.5 + u / 0.24 : 1 - 0.3 * Math.max(0, (u - 0.6) / 0.4));
        const col = color[i] === SLOT_COINS ? 0 : color[i] === SLOT_STARS ? 1 : 2;
        if (u > 0.4) {
          g.globalAlpha = 0.35;
          sprite(g, col, 2, px[i] + (px[i] - x[i]) * 1.4, py[i] + (py[i] - y[i]) * 1.4, s * 0.8, 0, 1);
        }
        g.globalAlpha = 1;
        const angle = color[i] === SLOT_STARS ? rot[i] + u * 5 : 0;
        const squash = color[i] === SLOT_COINS ? Math.max(0.35, Math.abs(Math.cos(phase[i] + u * 9))) : 1;
        sprite(g, col, 2, x[i], y[i], s, angle, squash);
        flying++;
        if (overOn && over2d && x[i] > overX - s && x[i] < overX + overW + s && y[i] > overY - s && y[i] < overY + overH + s) sprite(over2d, col, 2, x[i] - overX, y[i] - overY, s, angle, squash);
        break;
      }
      case MOTE: {
        const e = u * u;
        x[i] = ax[i] + (tx[i] - ax[i]) * e;
        y[i] = ay[i] + (ty[i] - ay[i]) * e;
        if (!g) break;
        g.globalAlpha = Math.min(1, u / 0.25) * 0.9;
        sprite(g, 6, 2, x[i], y[i], size[i] * (1 - 0.5 * u), 0, 1);
        break;
      }
      case GHOST: {
        x[i] += vx[i] * dt;
        y[i] += vy[i] * dt;
        if (!g) break;
        g.globalAlpha = 0.5 * (1 - u);
        sprite(g, color[i] === SLOT_COINS ? 0 : color[i] === SLOT_STARS ? 1 : 2, 2, x[i], y[i], size[i] * (1 - 0.3 * u), 0, 1);
        break;
      }
    }
  }
  if (bloomDur > 0) {
    bloomLife += dt;
    if (bloomLife >= bloomDur) {
      bloomDur = 0;
    } else if (g && bloomLife >= 0) {
      const u = bloomLife / bloomDur;
      const rise = Math.min(1, bloomLife / 0.09);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = bloomPeak * rise * (1 - u) * (1 - u);
      g.fillStyle = '#fff3cf';
      g.fillRect(0, 0, viewW * dpr, viewH * dpr);
    }
  }
}

function frame(t: number): void {
  raf = 0;
  if (!ctx2d || !canvas) return;
  const began = costStart();
  const dt = Math.min(MAX_STEP_S, last ? (t - last) / 1000 : 0.016);
  last = t;
  const g = ctx2d;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.clearRect(0, 0, canvas.width, canvas.height);
  if (overOn && over2d && overCanvas) {
    over2d.setTransform(1, 0, 0, 1, 0, 0);
    over2d.clearRect(0, 0, overCanvas.width, overCanvas.height);
  }
  flying = 0;
  advance(dt, g);
  if (flying === 0) closeCardWindow();
  g.globalAlpha = 1;
  if (pool.count > 0 || bloomDur > 0) {
    raf = requestAnimationFrame(frame);
  } else {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    last = 0;
  }
  costEnd('stage', began);
}

function kick(): void {
  if (!raf && typeof requestAnimationFrame === 'function' && ensureCanvas()) {
    last = 0;
    raf = requestAnimationFrame(frame);
  }
}

function spawn(k: number): number {
  const i = pool.acquire();
  if (i < 0) return -1;
  kind[i] = k;
  color[i] = 0;
  tag[i] = 0;
  vx[i] = 0;
  vy[i] = 0;
  rot[i] = 0;
  vr[i] = 0;
  life[i] = 0;
  phase[i] = 0;
  flutter[i] = 0;
  grav[i] = 0;
  return i;
}

/* ------------------------------------------------------------------ */
/* Emitters                                                            */
/* ------------------------------------------------------------------ */

export interface BurstOpts {
  /** Spread angle in radians around `angle` (default wide fountain). */
  spread?: number;
  /** Launch direction (radians, 0 = right, -PI/2 = up). */
  angle?: number;
  /** Initial speed in px/s. */
  power?: number;
  /** Share of coin/star pieces (0..1). */
  treasure?: number;
  /** Seconds before the pieces appear (the beat of an impact). */
  delay?: number;
  /** Owner of the pieces, for `cancelTag`. */
  tag?: number;
}
export type ConfettiOpts = BurstOpts;

/** Burst of confetti at a DOM-space point. Under reduced motion it becomes a few still sparkles. */
export function confettiAt(px0: number, py0: number, amount = 60, opts: BurstOpts = {}): void {
  if (getSettings().reducedMotion) {
    sparkleAt(px0, py0, Math.min(14, Math.max(4, Math.round(amount / 5))), opts.tag);
    return;
  }
  measureView();
  const n = Math.min(BURST_MAX, Math.max(1, Math.round(amount)));
  const spread = opts.spread ?? Math.PI * 0.9;
  const angle = opts.angle ?? -Math.PI / 2;
  const power = opts.power ?? 900;
  const treasure = opts.treasure ?? 0.12;
  const delay = Math.max(0, opts.delay ?? 0);
  for (let c = 0; c < n; c++) {
    const r = Math.random();
    const k = r < treasure * 0.5 ? COIN : r < treasure ? STAR : r < 0.6 ? RECT : r < 0.85 ? CIRCLE : STAR;
    const i = spawn(k);
    if (i < 0) break;
    const a = angle + (Math.random() - 0.5) * spread;
    const sp = power * (0.35 + Math.random() * 0.75);
    x[i] = px0 + (Math.random() - 0.5) * 16;
    y[i] = py0 + (Math.random() - 0.5) * 16;
    vx[i] = Math.cos(a) * sp;
    vy[i] = Math.sin(a) * sp;
    rot[i] = Math.random() * Math.PI * 2;
    vr[i] = (Math.random() - 0.5) * 12;
    size[i] = k === COIN ? 14 : k === STAR ? 12 + Math.random() * 6 : 8 + Math.random() * 7;
    color[i] = Math.floor(Math.random() * CONFETTI_COLORS.length);
    life[i] = -delay;
    maxLife[i] = 2.0 + Math.random() * 1.3;
    phase[i] = Math.random() * 10;
    flutter[i] = k === RECT ? 40 + Math.random() * 50 : 15;
    grav[i] = k === COIN ? 900 : 520;
    tag[i] = opts.tag ?? 0;
  }
  kick();
}

/** Confetti falling from the top edge across the screen. */
export function confettiRain(amount = 80, opts: { delay?: number; tag?: number } = {}): void {
  if (typeof window === 'undefined') return;
  measureView();
  const per = Math.max(1, Math.round(amount / 5));
  for (let i = 0; i < 5; i++) confettiAt(((i + 0.5) / 5) * viewW, -10, per, { angle: Math.PI / 2, spread: Math.PI * 0.6, power: 260, treasure: 0.1, delay: opts.delay, tag: opts.tag });
}

/** Gentle sparkles that fade in place (also the reduced-motion celebration). */
export function sparkleAt(px0: number, py0: number, count = 8, tagId = 0): void {
  measureView();
  for (let c = 0; c < count; c++) {
    const i = spawn(SPARKLE);
    if (i < 0) break;
    const a = Math.random() * Math.PI * 2;
    const d = 20 + Math.random() * 90;
    x[i] = px0 + Math.cos(a) * d;
    y[i] = py0 + Math.sin(a) * d * 0.6;
    vy[i] = -8;
    size[i] = 10 + Math.random() * 10;
    color[i] = c % 3;
    maxLife[i] = 1 + Math.random() * 0.6;
    phase[i] = Math.random() * 6;
    life[i] = -c * 0.03;
    tag[i] = tagId;
  }
  kick();
}

/** An expanding ring: the visible "hit" of an impact. */
export function ringAt(px0: number, py0: number, opts: { radius?: number; from?: number; width?: number; life?: number; delay?: number; colorIndex?: number; tag?: number } = {}): void {
  const i = spawn(RING);
  if (i < 0) return;
  x[i] = px0;
  y[i] = py0;
  size[i] = opts.radius ?? 70;
  vy[i] = opts.from ?? 12;
  vx[i] = opts.width ?? 7;
  color[i] = opts.colorIndex ?? 2;
  maxLife[i] = opts.life ?? 0.45;
  life[i] = -Math.max(0, opts.delay ?? 0);
  tag[i] = opts.tag ?? 0;
  kick();
}

/**
 * A soft local glow. Returns false when the flash guard refused it (too soon after the last one).
 * `slow` is the reduced-motion version: weaker, and it fades in and out over a second.
 */
export function glowAt(px0: number, py0: number, opts: { radius?: number; alpha?: number; life?: number; delay?: number; tag?: number; nowMs?: number } = {}): boolean {
  measureView();
  const now = opts.nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0);
  if (!flashGuard.allow('local', now)) return false;
  const i = spawn(GLOW);
  if (i < 0) return false;
  x[i] = px0;
  y[i] = py0;
  const cap = Math.min(viewW || 400, viewH || 400) * LOCAL_GLOW_MAX_SHARE;
  size[i] = Math.min(cap, opts.radius ?? 80);
  vx[i] = clampLocalGlow(opts.alpha ?? 0.45);
  maxLife[i] = opts.life ?? 0.5;
  life[i] = -Math.max(0, opts.delay ?? 0);
  tag[i] = opts.tag ?? 0;
  kick();
  return true;
}

/** A soft warm bloom over the whole screen. Capped, rate limited, and never shown under reduced motion. */
export function screenBloom(alpha: number, opts: { life?: number; delay?: number; nowMs?: number } = {}): boolean {
  if (getSettings().reducedMotion) return false;
  const a = clampScreenFlash(alpha);
  if (a <= 0) return false;
  const now = opts.nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0);
  if (!flashGuard.allow('screen', now)) return false;
  measureView();
  bloomPeak = a;
  bloomDur = Math.max(0.35, opts.life ?? 0.55);
  bloomLife = -Math.max(0, opts.delay ?? 0);
  kick();
  return true;
}

/** One payout piece flying from (x0, y0) to the HUD target. */
export function flyerTo(slot: Slot, x0: number, y0: number, targetX: number, targetY: number, opts: { delay?: number; dur?: number; tag?: number; size?: number } = {}): boolean {
  const i = spawn(FLYER);
  if (i < 0) return false;
  color[i] = slot;
  ax[i] = x[i] = px[i] = x0;
  ay[i] = y[i] = py[i] = y0;
  // pop out in a random direction, biased away from the target so the swoop back reads as a pull
  const away = Math.atan2(y0 - targetY, x0 - targetX);
  const a = away + (Math.random() - 0.5) * 2.6;
  const d = 34 + Math.random() * 44;
  bx[i] = x0 + Math.cos(a) * d;
  by[i] = y0 + Math.sin(a) * d;
  tx[i] = targetX;
  ty[i] = targetY;
  flutter[i] = (Math.random() - 0.5) * 70;
  phase[i] = Math.random() * 6;
  rot[i] = Math.random() * 6;
  size[i] = opts.size ?? (slot === SLOT_STARS ? 24 : slot === SLOT_COINS ? 20 : 15);
  maxLife[i] = Math.max(0.2, opts.dur ?? 0.62);
  life[i] = -Math.max(0, opts.delay ?? 0);
  tag[i] = opts.tag ?? 0;
  kick();
  return true;
}

/** Shift where a payout's waiting pieces will leave from (the card they come out of has only just appeared). */
export function moveWaitingFlyers(tagId: number, x0: number, y0: number): void {
  for (let n = 0; n < pool.count; n++) {
    const i = pool.active[n];
    if (kind[i] !== FLYER || tag[i] !== tagId || life[i] >= 0) continue;
    bx[i] += x0 - ax[i];
    by[i] += y0 - ay[i];
    ax[i] = x[i] = px[i] = x0;
    ay[i] = y[i] = py[i] = y0;
  }
}

/** Send the flyers of one payout that are still on their way to a new spot (what they were flying to got covered). */
export function retargetFlyers(tagId: number, slot: Slot, targetX: number, targetY: number): void {
  for (let n = 0; n < pool.count; n++) {
    const i = pool.active[n];
    if (kind[i] !== FLYER || tag[i] !== tagId || color[i] !== slot) continue;
    tx[i] = targetX;
    ty[i] = targetY;
  }
}

/** Anticipation: a few motes drawn in towards a pressed control, as if the reward were gathering under the thumb. */
export function gatherAt(px0: number, py0: number, count = 6, radius = 30): void {
  if (getSettings().reducedMotion) return;
  for (let c = 0; c < count; c++) {
    const i = spawn(MOTE);
    if (i < 0) break;
    const a = (c / count) * Math.PI * 2 + Math.random() * 0.5;
    ax[i] = x[i] = px0 + Math.cos(a) * radius;
    ay[i] = y[i] = py0 + Math.sin(a) * radius;
    tx[i] = px0;
    ty[i] = py0;
    size[i] = 7 + Math.random() * 4;
    maxLife[i] = 0.2 + Math.random() * 0.08;
    life[i] = -c * 0.012;
  }
  kick();
}

/** Undo: a few faint pieces drift back out of the HUD and fade. */
export function ghostsFrom(slot: Slot, px0: number, py0: number, count: number, towardX: number, towardY: number): void {
  for (let c = 0; c < count; c++) {
    const i = spawn(GHOST);
    if (i < 0) break;
    color[i] = slot;
    x[i] = px0 + (Math.random() - 0.5) * 10;
    y[i] = py0;
    const dx = towardX - px0;
    const dy = towardY - py0;
    const len = Math.max(1, Math.hypot(dx, dy));
    const sp = 90 + Math.random() * 50;
    vx[i] = (dx / len) * sp + (Math.random() - 0.5) * 30;
    vy[i] = (dy / len) * sp + 20;
    size[i] = slot === SLOT_STARS ? 18 : 15;
    maxLife[i] = 0.36 + Math.random() * 0.1;
    life[i] = -c * 0.035;
  }
  kick();
}

/**
 * Take back the effects of one completion: its flyers stop where they are and fade without arriving, its
 * confetti fades out quickly. Returns how many flyers per slot never arrived.
 */
export function cancelTag(tagId: number, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  out[0] = out[1] = out[2] = 0;
  if (tagId === 0) return out;
  for (let n = pool.count - 1; n >= 0; n--) {
    const i = pool.active[n];
    if (tag[i] !== tagId) continue;
    if (kind[i] === FLYER) {
      out[color[i]]++;
      if (life[i] < 0) {
        pool.release(i);
        continue;
      }
      kind[i] = GHOST;
      vx[i] = 0;
      vy[i] = 30;
      life[i] = 0;
      maxLife[i] = 0.18;
    } else if (life[i] < 0) {
      pool.release(i);
    } else {
      maxLife[i] = Math.min(maxLife[i], life[i] + 0.22);
    }
  }
  kick();
  return out;
}

/** Drop everything at once (save reset). */
export function clearStage(): void {
  pool.clear();
  closeCardWindow();
  bloomDur = 0;
  kick();
}

/** Live particle count (debug/tests). */
export function confettiAlive(): number {
  return pool.count;
}

/** Live particles carrying a tag (tests). */
export function aliveWithTag(tagId: number): number {
  let c = 0;
  for (let n = 0; n < pool.count; n++) if (tag[pool.active[n]] === tagId) c++;
  return c;
}

/** True while the frame loop is scheduled (tests: the stage must be idle when nothing is alive). */
export function stageRunning(): boolean {
  return raf !== 0;
}

/** Test helper: advance the simulation without a canvas. */
export function __stepStageForTests(dt: number): void {
  measureView();
  advance(dt, null);
}

/** Test helper: forget every particle and the flash history. */
export function __resetStageForTests(): void {
  pool.clear();
  bloomDur = 0;
  flashGuard.reset();
}
