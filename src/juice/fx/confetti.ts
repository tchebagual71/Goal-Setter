/**
 * Full-screen DOM confetti: a single canvas (pointer-events none, z 85) with a pooled particle system.
 * The RAF loop only runs while particles are alive. Reduced motion → a few gentle fading sparkles.
 */
import { getSettings } from '../../core/settings';

type Shape = 'rect' | 'circle' | 'star' | 'coin' | 'sparkle';

interface Particle {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  color: string;
  shape: Shape;
  life: number;
  maxLife: number;
  phase: number;
  flutter: number;
  gravity: number;
}

export const CONFETTI_COLORS = ['#ffb38a', '#f7a8c4', '#ffd166', '#8fd3c7', '#a7d8f0', '#c3b1e1', '#8cc97a', '#fff1a8'];
const MAX = 420;

const pool: Particle[] = [];
let canvas: HTMLCanvasElement | null = null;
let ctx2d: CanvasRenderingContext2D | null = null;
let raf = 0;
let last = 0;
let dpr = 1;
let aliveCount = 0;
let canvasUnavailable = false;

function makeParticle(): Particle {
  return { alive: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, size: 8, color: '#fff', shape: 'rect', life: 0, maxLife: 1, phase: 0, flutter: 0, gravity: 0 };
}

function ensureCanvas(): boolean {
  if (canvas && ctx2d) return true;
  if (canvasUnavailable || typeof document === 'undefined' || !document.body) return false;
  const c = document.createElement('canvas');
  let g: CanvasRenderingContext2D | null = null;
  try {
    g = c.getContext('2d');
  } catch {
    g = null;
  }
  if (!g) {
    canvasUnavailable = true;
    return false;
  }
  c.className = 'cel-confetti';
  c.setAttribute('aria-hidden', 'true');
  Object.assign(c.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '85' });
  document.body.appendChild(c);
  canvas = c;
  ctx2d = g;
  resize();
  window.addEventListener('resize', resize);
  return true;
}

function resize(): void {
  if (!canvas) return;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}

function acquire(): Particle | null {
  for (let i = 0; i < pool.length; i++) if (!pool[i].alive) return pool[i];
  if (pool.length < MAX) {
    const p = makeParticle();
    pool.push(p);
    return p;
  }
  return null;
}

function starPath(g: CanvasRenderingContext2D, r: number, points = 5, inner = 0.45): void {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 === 0 ? r : r * inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
}

function draw(g: CanvasRenderingContext2D, p: Particle): void {
  const fadeIn = Math.min(1, p.life / 0.12);
  const fadeOut = Math.min(1, (p.maxLife - p.life) / 0.5);
  g.globalAlpha = Math.max(0, Math.min(fadeIn, fadeOut));
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.rot);
  const s = p.size;
  switch (p.shape) {
    case 'rect': {
      const flip = Math.cos(p.phase * 1.7);
      g.scale(1, Math.abs(flip) < 0.15 ? 0.15 : flip);
      g.fillStyle = p.color;
      g.fillRect(-s / 2, -s * 0.3, s, s * 0.6);
      break;
    }
    case 'circle':
      g.fillStyle = p.color;
      g.beginPath();
      g.arc(0, 0, s * 0.4, 0, Math.PI * 2);
      g.fill();
      break;
    case 'star':
      g.fillStyle = p.color;
      starPath(g, s * 0.6);
      g.fill();
      break;
    case 'coin': {
      const w = Math.max(0.2, Math.abs(Math.cos(p.phase * 2)));
      g.scale(w, 1);
      g.fillStyle = '#f2b632';
      g.beginPath();
      g.arc(0, 0, s * 0.55, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffd166';
      g.beginPath();
      g.arc(0, 0, s * 0.38, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'sparkle': {
      const tw = 0.6 + 0.4 * Math.sin(p.phase * 6);
      g.fillStyle = p.color;
      starPath(g, s * 0.7 * tw, 4, 0.28);
      g.fill();
      break;
    }
  }
  g.restore();
}

function frame(t: number): void {
  raf = 0;
  if (!ctx2d || !canvas) return;
  const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016);
  last = t;
  const g = ctx2d;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const h = window.innerHeight;
  aliveCount = 0;
  for (const p of pool) {
    if (!p.alive) continue;
    p.life += dt;
    if (p.life >= p.maxLife || p.y > h + 40) {
      p.alive = false;
      continue;
    }
    aliveCount++;
    const drag = p.shape === 'rect' || p.shape === 'circle' ? 2.1 : 1.4;
    p.vx -= p.vx * drag * dt;
    p.vy -= p.vy * drag * dt;
    p.vy += p.gravity * dt;
    p.phase += dt * 5;
    p.x += (p.vx + Math.sin(p.phase) * p.flutter) * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    draw(g, p);
  }
  g.globalAlpha = 1;
  if (aliveCount > 0) {
    raf = requestAnimationFrame(frame);
  } else {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    last = 0;
  }
}

function kick(): void {
  if (!raf && typeof requestAnimationFrame === 'function') {
    last = 0;
    raf = requestAnimationFrame(frame);
  }
}

export interface ConfettiOpts {
  /** Spread angle in radians around `angle` (default wide fountain). */
  spread?: number;
  /** Launch direction (radians, 0 = right, -PI/2 = up). */
  angle?: number;
  /** Initial speed in px/s. */
  power?: number;
  /** Share of coin/star pieces (0..1). */
  treasure?: number;
}

/** Burst of confetti at a DOM-space point. */
export function confettiAt(x: number, y: number, amount = 60, opts: ConfettiOpts = {}): void {
  if (!ensureCanvas()) return;
  const reduced = getSettings().reducedMotion;
  if (reduced) {
    sparkleAt(x, y, Math.min(14, Math.max(4, Math.round(amount / 5))));
    return;
  }
  const n = Math.min(220, Math.max(1, Math.round(amount)));
  const spread = opts.spread ?? Math.PI * 0.9;
  const angle = opts.angle ?? -Math.PI / 2;
  const power = opts.power ?? 900;
  const treasure = opts.treasure ?? 0.12;
  for (let i = 0; i < n; i++) {
    const p = acquire();
    if (!p) break;
    const a = angle + (Math.random() - 0.5) * spread;
    const sp = power * (0.35 + Math.random() * 0.75);
    const r = Math.random();
    p.alive = true;
    p.x = x + (Math.random() - 0.5) * 16;
    p.y = y + (Math.random() - 0.5) * 16;
    p.vx = Math.cos(a) * sp;
    p.vy = Math.sin(a) * sp;
    p.rot = Math.random() * Math.PI * 2;
    p.vr = (Math.random() - 0.5) * 12;
    p.shape = r < treasure * 0.5 ? 'coin' : r < treasure ? 'star' : r < 0.6 ? 'rect' : r < 0.85 ? 'circle' : 'star';
    p.size = p.shape === 'coin' ? 14 : p.shape === 'star' ? 12 + Math.random() * 6 : 8 + Math.random() * 7;
    p.color = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
    p.life = 0;
    p.maxLife = 2.2 + Math.random() * 1.4;
    p.phase = Math.random() * 10;
    p.flutter = p.shape === 'rect' ? 40 + Math.random() * 50 : 15;
    p.gravity = p.shape === 'coin' ? 900 : 520;
  }
  kick();
}

/** Confetti falling from the top edge across the screen. */
export function confettiRain(amount = 80): void {
  if (typeof window === 'undefined') return;
  const w = window.innerWidth;
  const per = Math.max(1, Math.round(amount / 5));
  for (let i = 0; i < 5; i++) confettiAt(((i + 0.5) / 5) * w, -10, per, { angle: Math.PI / 2, spread: Math.PI * 0.6, power: 260, treasure: 0.1 });
}

/** Gentle sparkles that fade in place (the reduced-motion celebration). */
export function sparkleAt(x: number, y: number, count = 8): void {
  if (!ensureCanvas()) return;
  for (let i = 0; i < count; i++) {
    const p = acquire();
    if (!p) break;
    const a = Math.random() * Math.PI * 2;
    const d = 20 + Math.random() * 90;
    p.alive = true;
    p.x = x + Math.cos(a) * d;
    p.y = y + Math.sin(a) * d * 0.6;
    p.vx = 0;
    p.vy = -8;
    p.rot = 0;
    p.vr = 0;
    p.shape = 'sparkle';
    p.size = 10 + Math.random() * 10;
    p.color = i % 3 === 0 ? '#ffd166' : i % 3 === 1 ? '#ffffff' : '#f7a8c4';
    p.life = 0;
    p.maxLife = 1 + Math.random() * 0.6;
    p.phase = Math.random() * 6;
    p.flutter = 0;
    p.gravity = 0;
  }
  kick();
}

/** Live particle count (debug/tests). */
export function confettiAlive(): number {
  return pool.reduce((n, p) => n + (p.alive ? 1 : 0), 0);
}
