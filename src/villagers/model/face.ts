/**
 * Drawn villager faces. OWNER: villagers.
 * One small atlas per face design: a row of eye expressions, a row of mouths and a row of fixed pictures (the soft
 * blob shadow). The rig shows a column per row, so a blink or a smile is one uniform write and never a redraw.
 * Atlases are shared between rigs of the same villager and released when the last one goes.
 */
import * as THREE from 'three';

/** Eye columns. */
export const EYES = { open: 0, half: 1, closed: 2, happy: 3, wide: 4, sparkle: 5, wink: 6, warm: 7 } as const;
/** Mouth columns. */
export const MOUTH = { rest: 0, smile: 1, talk: 2, talkWide: 3, oh: 4, grin: 5, pout: 6, sleep: 7 } as const;
export const FACE_COLS = 8;
export const FACE_ROWS = 3;

/** Metres covered by an eye cell and a mouth cell (both 2:1). */
export const EYE_CELL = 0.42;
export const MOUTH_CELL = 0.21;

export type EyeStyle = 'oval' | 'round' | 'dot' | 'big' | 'almond' | 'sleepy';
export type BrowStyle = 'none' | 'soft' | 'grumpy' | 'worried' | 'arched' | 'thick';
export type MouthStyle = 'smile' | 'cat' | 'flat' | 'wide' | 'tiny' | 'none';

export interface FaceSpec {
  /** Colour under the eye patch and under the mouth patch (clear texels take it, so edges never fringe). */
  fur: string;
  muzzle: string;
  eye: EyeStyle;
  eyeColor: string;
  /** Half distance between the eyes, metres. */
  eyeX: number;
  eyeSize: number;
  lashes?: boolean;
  brows: BrowStyle;
  browColor: string;
  blush: string | null;
  blushX: number;
  blushY: number;
  mask?: { kind: 'band' | 'rings' | 'patch' | 'spots'; color: string };
  mouth: MouthStyle;
  ink: string;
  freckles?: boolean;
}

type Ctx = CanvasRenderingContext2D;

const hexA = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
function luma(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

function ell(c: Ctx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

function star(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const k = i % 2 === 0 ? r : r * 0.34;
    c.lineTo(x + Math.sin(a) * k, y + Math.cos(a) * k);
  }
  c.closePath();
}

interface EyeForm {
  rx: number;
  ry: number;
  tilt: number;
  lid: number;
  sclera: boolean;
}
const FORMS: Record<EyeStyle, EyeForm> = {
  oval: { rx: 0.03, ry: 0.041, tilt: 0, lid: 0, sclera: false },
  round: { rx: 0.034, ry: 0.036, tilt: 0, lid: 0, sclera: false },
  dot: { rx: 0.019, ry: 0.022, tilt: 0, lid: 0, sclera: false },
  big: { rx: 0.046, ry: 0.048, tilt: 0, lid: 0, sclera: true },
  almond: { rx: 0.039, ry: 0.031, tilt: 0.24, lid: 0.1, sclera: true },
  sleepy: { rx: 0.032, ry: 0.036, tilt: -0.12, lid: 0.4, sclera: false }
};

/** One eye at the origin, +y up, for side `s` (+1 = the model's left, drawn on the right of the picture). */
function drawEye(c: Ctx, f: FaceSpec, s: number, col: number): void {
  const form = FORMS[f.eye];
  const k = f.eyeSize;
  const ink = f.ink;
  const closedLike = col === EYES.closed || col === EYES.happy || (col === EYES.wink && s > 0);
  c.save();
  c.scale(s, 1);
  c.rotate(form.tilt);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (closedLike) {
    const up = col === EYES.closed ? -1 : 1;
    const w = Math.max(0.024, form.rx * 0.98) * k;
    c.strokeStyle = ink;
    c.lineWidth = 0.0105 * Math.max(0.85, k);
    c.beginPath();
    c.moveTo(-w, up > 0 ? -0.008 * k : 0.004 * k);
    c.quadraticCurveTo(0, up > 0 ? 0.03 * k : -0.02 * k, w, up > 0 ? -0.008 * k : 0.004 * k);
    c.stroke();
    if (f.lashes) {
      c.lineWidth = 0.006;
      c.beginPath();
      c.moveTo(w, up > 0 ? -0.008 * k : 0.004 * k);
      c.lineTo(w + 0.012, (up > 0 ? -0.008 : 0.004) * k - 0.008 * up);
      c.stroke();
    }
    c.restore();
    return;
  }
  const wide = col === EYES.wide;
  const grow = wide ? 1.14 : col === EYES.sparkle ? 1.08 : 1;
  const rx = form.rx * k * grow;
  const ry = form.ry * k * grow;
  let lid = form.lid;
  if (col === EYES.half) lid = Math.max(0.52, lid + 0.2);
  if (wide || col === EYES.sparkle) lid = 0;
  const lidY = ry * (1 - 2 * lid);
  const dark = mix(f.eyeColor, '#120c12', 0.5);
  c.save();
  c.beginPath();
  c.rect(-0.09, -0.09, 0.18, 0.09 + lidY);
  c.clip();
  if (form.sclera || wide) {
    ell(c, 0, 0, rx, ry);
    c.fillStyle = '#fffdf8';
    c.fill();
    c.lineWidth = 0.0045;
    c.strokeStyle = hexA(ink, 0.85);
    c.stroke();
  }
  const ik = form.sclera ? 0.7 : wide ? 0.66 : 1;
  const irx = rx * ik;
  const iry = ry * (form.sclera ? 0.74 : wide ? 0.66 : 1);
  ell(c, 0, wide ? 0 : form.sclera ? -ry * 0.04 : 0, irx, iry);
  c.fillStyle = dark;
  c.fill();
  if (f.eye !== 'dot') {
    // Colour pools in the lower half of the eye.
    c.save();
    ell(c, 0, 0, irx * 0.88, iry * 0.9);
    c.clip();
    const g = c.createLinearGradient(0, -iry, 0, iry);
    g.addColorStop(0, mix(f.eyeColor, '#ffffff', 0.32));
    g.addColorStop(0.42, f.eyeColor);
    g.addColorStop(0.75, dark);
    c.fillStyle = g;
    c.fillRect(-0.09, -0.09, 0.18, 0.18);
    ell(c, 0, iry * 0.08, irx * 0.46, iry * 0.48);
    c.fillStyle = mix(dark, '#000000', 0.4);
    c.fill();
    c.restore();
  }
  // Highlights sit on the same side of both eyes.
  c.scale(s, 1);
  c.fillStyle = '#ffffff';
  if (col === EYES.sparkle) {
    star(c, -irx * 0.3, iry * 0.34, irx * 0.62);
    c.fill();
    star(c, irx * 0.42, -iry * 0.4, irx * 0.34);
    c.fill();
  } else {
    ell(c, -irx * 0.34, iry * 0.4, irx * 0.34, iry * 0.3, -0.4);
    c.fill();
    ell(c, irx * 0.36, -iry * 0.36, irx * 0.15, iry * 0.13);
    c.globalAlpha = 0.85;
    c.fill();
    c.globalAlpha = 1;
  }
  c.restore();
  // Upper lid line where the lid cuts the eye, and lashes.
  if (lid > 0.02) {
    const hw = rx * Math.sqrt(Math.max(0, 1 - Math.pow(1 - 2 * lid, 2)));
    c.strokeStyle = ink;
    c.lineWidth = 0.0085;
    c.beginPath();
    c.moveTo(-hw - 0.004, lidY);
    c.lineTo(hw + 0.004, lidY);
    c.stroke();
  }
  if (col === EYES.warm) {
    // Smiling eyes: the cheek pushes the lower lid up.
    c.fillStyle = f.fur;
    ell(c, 0, -ry * 1.5, rx * 1.5, ry * 0.92);
    c.fill();
  }
  if (f.lashes) {
    c.strokeStyle = ink;
    c.lineWidth = 0.0062;
    const top = Math.min(lidY, ry);
    for (const [dx, dy] of [[0.012, 0.012], [0.016, 0.004]] as const) {
      c.beginPath();
      c.moveTo(rx * 0.86, top * 0.55 - dy * 0.2);
      c.lineTo(rx * 0.86 + dx, top * 0.55 + dy);
      c.stroke();
    }
  }
  c.restore();
}

function drawBrow(c: Ctx, f: FaceSpec, s: number, col: number): void {
  if (f.brows === 'none' && col !== EYES.wide) return;
  const k = f.eyeSize;
  const form = FORMS[f.eye];
  let lift = col === EYES.wide ? 0.016 : col === EYES.happy || col === EYES.sparkle ? 0.008 : col === EYES.closed ? -0.004 : 0;
  let slant = 0;
  let width = 0.026;
  let weight = 0.0085;
  switch (f.brows) {
    case 'grumpy':
      slant = col === EYES.happy || col === EYES.warm || col === EYES.sparkle ? 0.06 : 0.42;
      weight = 0.0125;
      width = 0.03;
      lift -= 0.006;
      break;
    case 'worried':
      slant = -0.3;
      break;
    case 'arched':
      slant = 0.12;
      weight = 0.007;
      lift += 0.006;
      break;
    case 'thick':
      weight = 0.014;
      width = 0.03;
      break;
    case 'none':
      weight = 0.007;
      width = 0.02;
      break;
    default:
  }
  const y = form.ry * k + 0.026 + lift;
  c.save();
  c.translate(s * f.eyeX, y);
  c.scale(s, 1);
  c.rotate(slant);
  c.strokeStyle = f.browColor;
  c.lineWidth = weight;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-width, -0.003);
  c.quadraticCurveTo(0, 0.008, width, -0.002);
  c.stroke();
  c.restore();
}

function drawMask(c: Ctx, f: FaceSpec): void {
  const m = f.mask;
  if (!m) return;
  if (m.kind === 'band') {
    // Two dark patches that sweep out and down from the eyes.
    for (const s of [-1, 1]) {
      c.save();
      c.translate(s * (f.eyeX + 0.012), -0.006);
      c.rotate(s * -0.28);
      ell(c, 0, 0, 0.078, 0.058);
      c.fillStyle = m.color;
      c.fill();
      c.restore();
    }
    ell(c, 0, 0.012, 0.05, 0.03);
    c.fillStyle = m.color;
    c.fill();
  } else if (m.kind === 'rings') {
    for (const s of [-1, 1]) {
      ell(c, s * f.eyeX, 0, 0.086 * f.eyeSize, 0.088 * f.eyeSize);
      c.fillStyle = m.color;
      c.fill();
      // Feather strokes fanning out from the eye.
      c.strokeStyle = hexA(mix(m.color, f.fur, 0.6), 0.9);
      c.lineWidth = 0.004;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        c.beginPath();
        c.moveTo(s * f.eyeX + Math.cos(a) * 0.058 * f.eyeSize, Math.sin(a) * 0.06 * f.eyeSize);
        c.lineTo(s * f.eyeX + Math.cos(a) * 0.08 * f.eyeSize, Math.sin(a) * 0.082 * f.eyeSize);
        c.stroke();
      }
    }
  } else if (m.kind === 'patch') {
    c.save();
    c.translate(f.eyeX + 0.008, 0.004);
    c.rotate(-0.3);
    ell(c, 0, 0, 0.074, 0.066);
    c.fillStyle = m.color;
    c.fill();
    c.restore();
  } else {
    // Soft spots high on the cheeks (fawns).
    c.fillStyle = hexA(m.color, 0.9);
    for (const s of [-1, 1])
      for (const [x, y, r] of [[0.165, 0.05, 0.011], [0.185, 0.02, 0.009], [0.15, 0.078, 0.008]] as const) {
        ell(c, s * x, y, r, r);
        c.fill();
      }
  }
}

function drawEyes(c: Ctx, f: FaceSpec, col: number): void {
  drawMask(c, f);
  if (f.blush) {
    const strong = col === EYES.happy || col === EYES.sparkle || col === EYES.warm;
    for (const s of [-1, 1]) {
      const g = c.createRadialGradient(s * f.blushX, f.blushY, 0, s * f.blushX, f.blushY, 0.036);
      g.addColorStop(0, hexA(f.blush, strong ? 0.85 : 0.6));
      g.addColorStop(0.55, hexA(f.blush, strong ? 0.5 : 0.32));
      g.addColorStop(1, hexA(f.blush, 0));
      c.fillStyle = g;
      c.save();
      c.translate(s * f.blushX, f.blushY);
      c.scale(1.25, 0.8);
      c.translate(-s * f.blushX, -f.blushY);
      c.fillRect(s * f.blushX - 0.05, f.blushY - 0.05, 0.1, 0.1);
      c.restore();
    }
  }
  if (f.freckles) {
    c.fillStyle = hexA(mix(f.fur, '#6b3f2a', 0.55), 0.8);
    for (const s of [-1, 1])
      for (const [x, y] of [[-0.012, 0.008], [0.006, -0.004], [0.02, 0.01]] as const) {
        ell(c, s * (f.blushX + x), f.blushY + 0.012 + y, 0.0042, 0.0042);
        c.fill();
      }
  }
  for (const s of [1, -1]) {
    c.save();
    c.translate(s * f.eyeX, 0);
    drawEye(c, f, s, col);
    c.restore();
    drawBrow(c, f, s, col);
  }
}

/** A mouth at the origin of its cell, +y up. */
function drawMouth(c: Ctx, f: FaceSpec, col: number): void {
  if (f.mouth === 'none') return;
  const ink = f.ink;
  const inside = '#7a2f3c';
  const tongue = '#f08fa0';
  const w0 = f.mouth === 'wide' ? 0.07 : f.mouth === 'tiny' ? 0.014 : 0.026;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = ink;
  c.lineWidth = f.mouth === 'tiny' ? 0.0055 : 0.0075;
  const line = (w: number, dip: number, y = 0) => {
    c.beginPath();
    c.moveTo(-w, y + dip * 0.3);
    c.quadraticCurveTo(0, y - dip, w, y + dip * 0.3);
    c.stroke();
  };
  const cat = (w: number, y = 0) => {
    // The little "w": two soft curves hanging from the middle.
    c.beginPath();
    c.moveTo(-w, y + 0.004);
    c.quadraticCurveTo(-w * 0.55, y - 0.014, 0, y + 0.003);
    c.quadraticCurveTo(w * 0.55, y - 0.014, w, y + 0.004);
    c.stroke();
    c.beginPath();
    c.moveTo(0, y + 0.003);
    c.lineTo(0, y + 0.016);
    c.stroke();
  };
  const open = (w: number, h: number, y: number, round = false) => {
    c.beginPath();
    if (round) c.ellipse(0, y, w, h, 0, 0, Math.PI * 2);
    else {
      // A "D" on its back: flat on top, round below.
      c.moveTo(-w, y + h * 0.5);
      c.quadraticCurveTo(0, y + h * 0.72, w, y + h * 0.5);
      c.bezierCurveTo(w * 0.95, y - h * 0.9, -w * 0.95, y - h * 0.9, -w, y + h * 0.5);
    }
    c.closePath();
    c.fillStyle = inside;
    c.fill();
    c.save();
    c.clip();
    ell(c, 0, y - h * 0.62, w * 0.62, h * 0.5);
    c.fillStyle = tongue;
    c.fill();
    c.restore();
    c.stroke();
  };
  switch (col) {
    case MOUTH.rest:
      if (f.mouth === 'cat') cat(0.022);
      else if (f.mouth === 'flat') line(0.02, -0.003);
      else line(w0, f.mouth === 'wide' ? 0.012 : 0.009);
      break;
    case MOUTH.smile:
      if (f.mouth === 'cat') cat(0.028, 0.002);
      else line(w0 * (f.mouth === 'flat' ? 0.95 : 1.25), f.mouth === 'flat' ? 0.007 : 0.016, 0.002);
      break;
    case MOUTH.talk:
      open(w0 * 0.7, 0.012, -0.002);
      break;
    case MOUTH.talkWide:
      open(w0 * 0.85, 0.022, -0.004);
      break;
    case MOUTH.oh:
      open(Math.min(0.016, w0 * 0.6), 0.019, -0.004, true);
      break;
    case MOUTH.grin:
      open(w0 * 1.25, 0.026, -0.002);
      break;
    case MOUTH.pout:
      line(w0 * 0.8, -0.008, -0.002);
      break;
    case MOUTH.sleep:
    default:
      open(0.007, 0.006, -0.002, true);
  }
}

/* ---------------- atlas ---------------- */

let scratch: { canvas: HTMLCanvasElement; ctx: Ctx } | null | undefined;
function scratchCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: Ctx } | null {
  if (scratch === undefined) {
    scratch = null;
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx && typeof ctx.getImageData === 'function') scratch = { canvas, ctx };
    }
  }
  if (scratch && (scratch.canvas.width !== w || scratch.canvas.height !== h)) {
    scratch.canvas.width = w;
    scratch.canvas.height = h;
  }
  return scratch;
}

function paint(tex: THREE.DataTexture, f: FaceSpec, res: number): void {
  const { width, height, data } = tex.image as { width: number; height: number; data: Uint8Array };
  const s = scratchCanvas(width, height);
  if (!s) return;
  const c = s.ctx;
  const rowH = res / 2;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, width, height);
  // Texture rows are read bottom first, so "up" on the model is down the canvas: no flip needed, +y is up.
  const cell = (col: number, row: number, metres: number, draw: () => void) => {
    c.save();
    c.beginPath();
    c.rect(col * res, row * rowH, res, rowH);
    c.clip();
    c.translate(col * res + res / 2, row * rowH + rowH / 2);
    const k = res / metres;
    c.scale(k, k);
    draw();
    c.restore();
  };
  for (let i = 0; i < FACE_COLS; i++) {
    cell(i, 2, EYE_CELL, () => drawEyes(c, f, i));
    cell(i, 1, MOUTH_CELL, () => drawMouth(c, f, i));
  }
  // Fixed pictures: the blob shadow in the left half of the first cell.
  c.save();
  const g = c.createRadialGradient(rowH / 2, rowH / 2, 0, rowH / 2, rowH / 2, rowH / 2);
  g.addColorStop(0, 'rgba(40,30,52,0.34)');
  g.addColorStop(0.55, 'rgba(40,30,52,0.26)');
  g.addColorStop(1, 'rgba(40,30,52,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, rowH, rowH);
  c.restore();
  const src = c.getImageData(0, 0, width, height).data;
  const under = [
    [40, 30, 52],
    hexRgb(f.muzzle),
    hexRgb(f.fur)
  ];
  const rowPx = rowH * width * 4;
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3];
    const u = under[Math.min(2, Math.floor(i / rowPx))];
    data[i] = a ? src[i] : u[0];
    data[i + 1] = a ? src[i + 1] : u[1];
    data[i + 2] = a ? src[i + 2] : u[2];
    data[i + 3] = a;
  }
  tex.needsUpdate = true;
}

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

interface Entry {
  texture: THREE.DataTexture;
  refs: number;
}
const atlases = new Map<string, Entry>();

/** A shared atlas for this face (painted on first use). Pair every call with `releaseFaceTexture(key)`. */
export function acquireFaceTexture(f: FaceSpec, res: number): { key: string; texture: THREE.DataTexture } {
  const key = `${res}|${JSON.stringify(f)}`;
  let e = atlases.get(key);
  if (!e) {
    const w = res * FACE_COLS;
    const h = (res / 2) * FACE_ROWS;
    const texture = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h, THREE.RGBAFormat);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = true;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.anisotropy = 4;
    paint(texture, f, res);
    e = { texture, refs: 0 };
    atlases.set(key, e);
  }
  e.refs++;
  return { key, texture: e.texture };
}

export function releaseFaceTexture(key: string): void {
  const e = atlases.get(key);
  if (!e) return;
  if (--e.refs <= 0) {
    e.texture.dispose();
    atlases.delete(key);
  }
}

/** Atlases alive right now (tests check nothing leaks). */
export const faceAtlasCount = (): number => atlases.size;

/** Readable ink for lines on a given fur colour. */
export function inkFor(fur: string): string {
  return luma(fur) < 0.32 ? '#f6efe6' : '#3a2b2f';
}
