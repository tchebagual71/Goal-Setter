/**
 * Procedural outfit patterns: tiny canvas textures cached per pattern+colors, wrapped in toon materials.
 * OWNER: avatar. Falls back to a plain toon material when no 2D canvas is available (tests, old browsers).
 */
import * as THREE from 'three';
import { toonGradient, toonMaterial } from '../core/three/toon';
import type { OutfitPattern } from '../core/types';

export const OUTFIT_PATTERNS: readonly OutfitPattern[] = ['plain', 'stripes', 'dots', 'checker', 'stars', 'hearts', 'flowers'];

const TEX_SIZE = 64;

export function patternKey(pattern: OutfitPattern, color: string, accent: string, doubleSided = false): string {
  return `${pattern}|${color.toLowerCase()}|${accent.toLowerCase()}|${doubleSided ? 2 : 1}`;
}

/** Minimal subset of the 2D context we draw with (lets tests supply a fake). */
export type PatternCtx = Pick<
  CanvasRenderingContext2D,
  'fillStyle' | 'fillRect' | 'beginPath' | 'arc' | 'fill' | 'moveTo' | 'lineTo' | 'closePath' | 'bezierCurveTo' | 'save' | 'restore' | 'translate' | 'rotate'
>;

function star(ctx: PatternCtx, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function heart(ctx: PatternCtx, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.9);
  ctx.bezierCurveTo(cx - s * 1.3, cy, cx - s * 0.7, cy - s * 1.0, cx, cy - s * 0.35);
  ctx.bezierCurveTo(cx + s * 0.7, cy - s * 1.0, cx + s * 1.3, cy, cx, cy + s * 0.9);
  ctx.closePath();
  ctx.fill();
}

function flower(ctx: PatternCtx, cx: number, cy: number, r: number, accent: string, center: string): void {
  ctx.fillStyle = accent;
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.48, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = center;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.36, 0, Math.PI * 2);
  ctx.fill();
}

/** Draw one tileable pattern cell of `size` px. Pure drawing; exported for tests. */
export function drawPattern(ctx: PatternCtx, pattern: OutfitPattern, color: string, accent: string, size = TEX_SIZE): void {
  const s = size;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = accent;
  switch (pattern) {
    case 'stripes':
      ctx.fillRect(0, 0, s, s * 0.25);
      ctx.fillRect(0, s * 0.5, s, s * 0.25);
      break;
    case 'dots':
      for (const [x, y] of [
        [0.25, 0.25],
        [0.75, 0.75],
        [0.75, 0.25],
        [0.25, 0.75]
      ] as const) {
        ctx.beginPath();
        ctx.arc(x * s, y * s, s * (x === y ? 0.11 : 0.07), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'checker':
      ctx.fillRect(0, 0, s / 2, s / 2);
      ctx.fillRect(s / 2, s / 2, s / 2, s / 2);
      break;
    case 'stars':
      star(ctx, s * 0.27, s * 0.3, s * 0.17);
      star(ctx, s * 0.75, s * 0.74, s * 0.15);
      break;
    case 'hearts':
      heart(ctx, s * 0.27, s * 0.3, s * 0.14);
      heart(ctx, s * 0.76, s * 0.75, s * 0.12);
      break;
    case 'flowers':
      flower(ctx, s * 0.28, s * 0.3, s * 0.2, accent, '#fff6c9');
      flower(ctx, s * 0.76, s * 0.76, s * 0.16, accent, '#fff6c9');
      break;
    case 'plain':
    default:
      break;
  }
}

let canvasSupport: boolean | null = null;
function make2dCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (canvasSupport === false || typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = TEX_SIZE;
    canvas.height = TEX_SIZE;
    const ctx = canvas.getContext('2d');
    canvasSupport = !!ctx;
    return ctx ? { canvas, ctx } : null;
  } catch {
    canvasSupport = false;
    return null;
  }
}

const textureCache = new Map<string, THREE.Texture | null>();
const materialCache = new Map<string, THREE.MeshToonMaterial>();

/** Cached repeating texture for a pattern, or null for 'plain' / when canvas 2D is unavailable. */
export function patternTexture(pattern: OutfitPattern, color: string, accent: string): THREE.Texture | null {
  if (pattern === 'plain') return null;
  const key = patternKey(pattern, color, accent);
  if (textureCache.has(key)) return textureCache.get(key) ?? null;
  const c = make2dCanvas();
  let tex: THREE.Texture | null = null;
  if (c) {
    drawPattern(c.ctx, pattern, color, accent, TEX_SIZE);
    tex = new THREE.CanvasTexture(c.canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    tex.needsUpdate = true;
  }
  textureCache.set(key, tex);
  return tex;
}

/**
 * Cached toon material showing `pattern` in `accent` over `color`. 'plain' (or no canvas) returns the shared
 * core toon material for `color`. Do not mutate the returned material.
 */
export function patternMaterial(pattern: OutfitPattern, color: string, accent: string, doubleSided = false): THREE.MeshToonMaterial {
  const side = doubleSided ? THREE.DoubleSide : THREE.FrontSide;
  const tex = patternTexture(pattern, color, accent);
  if (!tex) return toonMaterial(color, doubleSided ? { side } : {});
  const key = patternKey(pattern, color, accent, doubleSided);
  let m = materialCache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color: 0xffffff, map: tex, gradientMap: toonGradient(), side });
    materialCache.set(key, m);
  }
  return m;
}

/** Test helper: drop cached textures/materials and forget canvas support detection. */
export function __resetPatternCacheForTests(): void {
  textureCache.clear();
  materialCache.clear();
  canvasSupport = null;
}
