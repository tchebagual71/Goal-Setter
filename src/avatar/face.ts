/**
 * The drawn face: eyes, lashes, brows, mouth, cheeks, freckles, marks and stubble, painted on a small canvas atlas.
 * OWNER: avatar. Four columns hold four expressions; the rig picks a column for the eye half and one for the mouth
 * half of the face patch (see facePatchGeo), so blinking and talking are a uniform write, never a redraw.
 */
import * as THREE from 'three';
import type { AvatarLook } from '../core/types';
import { FACE_HALF } from './body';
import { mixHex, shade } from './looks';

/** Eye columns. */
export const EYES = { open: 0, half: 1, closed: 2, happy: 3 } as const;
/** Mouth columns. */
export const MOUTH = { rest: 0, talk: 1, wide: 2, hold: 3 } as const;
export const FACE_COLS = 4;

export type FaceCtx = CanvasRenderingContext2D;

export const EYE_X = 0.084;
export const EYE_Y = -0.026;
const MOUTH_Y = -0.113;

/** Luminance 0..1 of a hex colour. */
export function luma(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** Hair-derived brow colour: a shade darker than the hair, never lost against the skin. */
export function browColorOf(look: Pick<AvatarLook, 'browColor' | 'hairColor' | 'hairStyle' | 'skin'>): string {
  if (look.browColor) return look.browColor;
  const covered = look.hairStyle === 'hijab' || look.hairStyle === 'turban' || look.hairStyle === 'headwrap';
  const base = shade(covered ? mixHex(look.hairColor, '#2f2622', 0.35) : look.hairColor, 0.26);
  // Too close to the skin tone to read: go darker, down to near black on deep skin.
  return Math.abs(luma(base) - luma(look.skin)) < 0.14 ? (luma(look.skin) > 0.35 ? shade(base, 0.42) : '#170e0c') : base;
}

/** Line colour of lashes and closed eyes. */
const INK = '#2c2028';

function ellipse(c: FaceCtx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

interface EyeForm {
  rx: number;
  ry: number;
  /** Outer-corner tilt (radians, + = up). */
  tilt: number;
  /** Upper lid cut, 0 = fully open .. 1 = closed. */
  lid: number;
  /** Show the white of the eye around the iris. */
  sclera: number;
  /** Size of the iris relative to the eye. */
  iris: number;
}

const EYE_FORMS: Record<AvatarLook['eyeShape'], EyeForm> = {
  oval: { rx: 0.0275, ry: 0.0395, tilt: 0, lid: 0, sclera: 0, iris: 1 },
  round: { rx: 0.0315, ry: 0.034, tilt: 0, lid: 0, sclera: 0, iris: 1 },
  bright: { rx: 0.035, ry: 0.041, tilt: 0, lid: 0, sclera: 1, iris: 0.8 },
  almond: { rx: 0.037, ry: 0.028, tilt: 0.1, lid: 0.06, sclera: 1, iris: 0.92 },
  cat: { rx: 0.036, ry: 0.031, tilt: 0.3, lid: 0.12, sclera: 1, iris: 0.94 },
  sleepy: { rx: 0.032, ry: 0.036, tilt: -0.1, lid: 0.34, sclera: 0, iris: 1 },
  dot: { rx: 0.0165, ry: 0.0205, tilt: 0, lid: 0, sclera: 0, iris: 1 },
  smiley: { rx: 0.029, ry: 0.03, tilt: 0, lid: 0, sclera: 0, iris: 1 }
};

/** One eye centred at the origin, y up, drawn for the side `s` (+1 = model's left). `col` is an EYES column. */
function drawEye(c: FaceCtx, look: AvatarLook, s: number, col: number): void {
  const f = EYE_FORMS[look.eyeShape] ?? EYE_FORMS.oval;
  const dark = mixHex(shade(look.eyeColor, 0.62), INK, 0.45);
  c.save();
  c.scale(s, 1);
  c.rotate(f.tilt);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const smiley = look.eyeShape === 'smiley';
  if (col === EYES.closed || col === EYES.happy || (smiley && col !== EYES.half)) {
    // Closed: a soft downward arc. Happy: an upward one.
    const up = col === EYES.happy || smiley ? 1 : -1;
    const w = Math.max(0.021, f.rx * 0.95);
    c.strokeStyle = INK;
    c.lineWidth = 0.0088;
    c.beginPath();
    c.moveTo(-w, up > 0 ? -0.007 : 0.002);
    c.quadraticCurveTo(0, up > 0 ? 0.025 : -0.0165, w, up > 0 ? -0.007 : 0.002);
    c.stroke();
    if (look.lashes !== 'none') lashes(c, look, w, up > 0 ? -0.007 : 0.002, up > 0 ? 0.6 : -0.45);
    c.restore();
    return;
  }
  if (luma(look.skin) < 0.3) {
    // A soft lighter rim keeps dark eyes readable on deep skin.
    ellipse(c, 0, 0, f.rx + 0.005, f.ry + 0.005);
    c.fillStyle = shade(look.skin, -0.2);
    c.fill();
  }
  const lid = col === EYES.half ? Math.max(0.55, f.lid) : f.lid;
  const lidY = f.ry * (1 - 2 * lid);
  c.save();
  // Clip to the eye opening (below the upper lid).
  c.beginPath();
  c.rect(-0.06, -0.06, 0.12, 0.06 + lidY);
  c.clip();
  if (f.sclera) {
    ellipse(c, 0, 0, f.rx, f.ry);
    c.fillStyle = '#fffdf8';
    c.fill();
    c.clip();
    // Shadow the lid casts on the white.
    c.fillStyle = 'rgba(90,60,90,0.16)';
    c.fillRect(-0.06, lidY - 0.011, 0.12, 0.02);
  }
  const irx = f.sclera ? Math.min(f.rx * 0.74, f.ry * 0.86) * f.iris : f.rx;
  const iry = f.sclera ? f.ry * 0.98 * f.iris : f.ry;
  const ix = f.sclera ? -0.002 : 0;
  ellipse(c, ix, 0, irx, iry);
  c.fillStyle = dark;
  c.fill();
  c.save();
  ellipse(c, ix, 0, irx * 0.86, iry * 0.88);
  c.clip();
  if (look.eyeShape !== 'dot') {
    // Colour pools in the lower half; the pupil and the lid's shadow stay dark on top.
    const g = c.createLinearGradient(0, iry, 0, -iry);
    g.addColorStop(0.18, dark);
    g.addColorStop(0.6, look.eyeColor);
    g.addColorStop(1, shade(look.eyeColor, -0.45));
    c.fillStyle = g;
    c.fillRect(-0.06, -0.06, 0.12, 0.12);
    ellipse(c, ix, iry * 0.02, irx * 0.4, iry * 0.42);
    c.fillStyle = dark;
    c.fill();
  }
  c.restore();
  // Highlights are on the same side of both eyes (light from the upper left of the face).
  c.scale(s, 1);
  const d = look.eyeShape === 'dot' ? 0.55 : 1;
  c.fillStyle = '#ffffff';
  ellipse(c, -irx * 0.3 + ix * s, iry * 0.4 - (lid > 0.3 ? iry * 0.45 : 0), 0.0098 * d, 0.0118 * d, 0.3);
  c.fill();
  if (look.eyeShape !== 'dot') {
    c.fillStyle = 'rgba(255,255,255,0.8)';
    ellipse(c, irx * 0.36 + ix * s, -iry * 0.42, 0.0052, 0.006);
    c.fill();
    if (look.eyeShape === 'bright') {
      ellipse(c, -irx * 0.42, -iry * 0.2, 0.0034, 0.0038);
      c.fill();
    }
  }
  c.restore();
  // Upper lash line follows the lid.
  if (look.eyeShape !== 'dot') {
    c.strokeStyle = INK;
    c.lineWidth = look.lashes === 'none' ? 0.0062 : 0.0082;
    c.beginPath();
    if (lid > 0.03) {
      const hw = f.rx * Math.sqrt(Math.max(0.05, 1 - Math.pow(lidY / f.ry, 2)));
      c.moveTo(-hw * 1.04, lidY - 0.003);
      c.quadraticCurveTo(0, lidY + 0.0075, hw * 1.08, lidY - 0.002);
    } else c.ellipse(0, 0, f.rx, f.ry, 0, Math.PI * 0.12, Math.PI * 0.88);
    c.stroke();
    if (look.lashes !== 'none') lashes(c, look, f.rx * (lid > 0.03 ? 0.96 : 0.86), lid > 0.03 ? lidY : f.ry * 0.46, 0.75);
  } else if (look.lashes !== 'none') lashes(c, look, f.rx * 0.8, f.ry * 0.5, 0.75);
  c.restore();
}

/** Two or three flicks at the outer corner. */
function lashes(c: FaceCtx, look: AvatarLook, x: number, y: number, up: number): void {
  const long = look.lashes === 'long';
  c.strokeStyle = INK;
  c.lineWidth = long ? 0.0062 : 0.0054;
  const n = long ? 3 : 2;
  const L = long ? 0.0175 : 0.0105;
  for (let i = 0; i < n; i++) {
    const px = x - i * 0.0088;
    const py = y + (up > 0 ? i * 0.0075 : -i * 0.003);
    const a = up * (0.55 + i * 0.32);
    c.beginPath();
    c.moveTo(px, py);
    c.quadraticCurveTo(px + Math.cos(a) * L * 0.6, py + Math.sin(a) * L * 0.4, px + Math.cos(a) * L, py + Math.sin(a) * L);
    c.stroke();
  }
}

function drawBrow(c: FaceCtx, look: AvatarLook, s: number, lift: number): void {
  if (look.brows === 'none') return;
  // [inner y, middle y, outer y, thickness, half length]
  const B: Record<Exclude<AvatarLook['brows'], 'none'>, [number, number, number, number, number]> = {
    soft: [0.004, 0.0085, -0.0015, 0.0082, 0.022],
    straight: [0.003, 0.0045, 0.002, 0.0088, 0.023],
    arched: [-0.002, 0.0145, 0, 0.0076, 0.025],
    thick: [0.001, 0.0085, 0, 0.0135, 0.0245],
    thin: [0.001, 0.0095, 0.001, 0.0046, 0.024],
    bold: [-0.004, 0.0065, 0.0065, 0.0118, 0.0245],
    worried: [0.0095, 0.008, -0.005, 0.0082, 0.022]
  };
  const [a, m, b, t, w] = B[look.brows] ?? B.soft;
  c.save();
  c.translate(s * (EYE_X + 0.002), EYE_Y + 0.062 + lift);
  c.scale(s, 1);
  c.strokeStyle = browColorOf(look);
  c.lineCap = 'round';
  c.lineWidth = t;
  c.beginPath();
  c.moveTo(-w, a);
  c.quadraticCurveTo(0.002, m * 2 - (a + b) / 2, w, b);
  c.stroke();
  c.restore();
}

function drawMouth(c: FaceCtx, look: AvatarLook, col: number): void {
  const lip = luma(look.skin) < 0.3 ? mixHex(look.skin, '#dc8078', 0.5) : luma(look.skin) > 0.42 ? mixHex(shade(look.skin, 0.55), '#a2383f', 0.55) : mixHex(shade(look.skin, 0.55), '#5a1c25', 0.4);
  const inside = '#8a2f3c';
  const tongue = '#f08a8f';
  c.save();
  c.translate(0, MOUTH_Y);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = lip;
  c.lineWidth = 0.0072;
  const open = (w: number, h: number, teeth: boolean) => {
    // Happy "D" mouth.
    c.beginPath();
    c.moveTo(-w, h * 0.42);
    c.quadraticCurveTo(0, h * 0.18, w, h * 0.42);
    c.bezierCurveTo(w * 0.95, -h * 0.75, -w * 0.95, -h * 0.75, -w, h * 0.42);
    c.closePath();
    c.fillStyle = inside;
    c.fill();
    c.save();
    c.clip();
    ellipse(c, 0, -h * 0.52, w * 0.62, h * 0.42);
    c.fillStyle = tongue;
    c.fill();
    if (teeth) {
      c.fillStyle = '#fffaf2';
      c.beginPath();
      c.moveTo(-w, h * 0.6);
      c.lineTo(w, h * 0.6);
      c.lineTo(w * 0.8, h * 0.02);
      c.quadraticCurveTo(0, -h * 0.12, -w * 0.8, h * 0.02);
      c.closePath();
      c.fill();
    }
    c.restore();
    c.lineWidth = 0.0048;
    c.stroke();
  };
  const arc = (w: number, d: number, dy = 0) => {
    c.beginPath();
    c.moveTo(-w, dy + d * 0.45);
    c.quadraticCurveTo(0, dy - d, w, dy + d * 0.45);
    c.stroke();
  };
  if (col === MOUTH.talk) {
    ellipse(c, 0, -0.001, 0.0135, 0.0125);
    c.fillStyle = inside;
    c.fill();
    c.save();
    c.clip();
    ellipse(c, 0, -0.012, 0.0105, 0.0085);
    c.fillStyle = tongue;
    c.fill();
    c.restore();
    c.lineWidth = 0.0046;
    ellipse(c, 0, -0.001, 0.0135, 0.0125);
    c.stroke();
  } else if (col === MOUTH.wide) open(0.031, 0.036, look.mouth === 'grin' || look.mouth === 'open');
  else
    switch (look.mouth) {
      case 'small':
        arc(0.0115, 0.0065);
        break;
      case 'grin':
        open(0.029, 0.026, true);
        break;
      case 'open':
        open(0.0225, 0.027, false);
        break;
      case 'cat':
        c.beginPath();
        c.moveTo(-0.025, 0.005);
        c.bezierCurveTo(-0.022, -0.0095, -0.004, -0.0095, 0, 0.004);
        c.bezierCurveTo(0.004, -0.0095, 0.022, -0.0095, 0.025, 0.005);
        c.stroke();
        break;
      case 'smirk':
        c.beginPath();
        c.moveTo(-0.0165, -0.002);
        c.quadraticCurveTo(0.008, -0.0085, 0.0225, 0.0085);
        c.stroke();
        break;
      case 'calm':
        c.beginPath();
        c.moveTo(-0.0145, 0);
        c.quadraticCurveTo(0, -0.0025, 0.0145, 0);
        c.stroke();
        break;
      case 'tongue': {
        c.fillStyle = tongue;
        c.beginPath();
        c.moveTo(0.0005, -0.004);
        c.bezierCurveTo(-0.001, -0.026, 0.0175, -0.026, 0.0165, -0.002);
        c.closePath();
        c.fill();
        c.lineWidth = 0.003;
        c.stroke();
        c.lineWidth = 0.0072;
        arc(0.0235, 0.0125);
        break;
      }
      case 'smile':
      default:
        arc(0.0245, 0.0145);
    }
  c.restore();
}

function star(c: FaceCtx, x: number, y: number, r: number, rot: number): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.5 : r;
    if (i === 0) c.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    else c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
}
function heart(c: FaceCtx, x: number, y: number, r: number): void {
  c.beginPath();
  c.moveTo(x, y - r);
  c.bezierCurveTo(x - r * 1.7, y + r * 0.25, x - r * 0.8, y + r * 1.3, x, y + r * 0.45);
  c.bezierCurveTo(x + r * 0.8, y + r * 1.3, x + r * 1.7, y + r * 0.25, x, y - r);
  c.closePath();
}

function drawSkinDetails(c: FaceCtx, look: AvatarLook): void {
  const deep = luma(look.skin) < 0.4;
  if (look.mark === 'patches') {
    // Lighter skin patches (vitiligo), soft-edged and asymmetric.
    c.fillStyle = mixHex(look.skin, '#ffe9d8', 0.62);
    for (const [x, y, rx, ry, r] of [[0.088, -0.02, 0.05, 0.042, 0.3], [0.118, -0.05, 0.03, 0.028, 0.8], [-0.022, -0.132, 0.045, 0.024, -0.2], [0.014, -0.12, 0.03, 0.026, 0.4], [-0.14, 0.03, 0.026, 0.036, 0.2]]) {
      ellipse(c, x, y, rx, ry, r);
      c.fill();
    }
  }
  if (look.facialHair === 'stubble') {
    c.save();
    c.beginPath();
    c.moveTo(-0.19, -0.05);
    c.bezierCurveTo(-0.13, -0.07, -0.08, -0.08, -0.045, -0.081);
    c.lineTo(0.045, -0.081);
    c.bezierCurveTo(0.08, -0.08, 0.13, -0.07, 0.19, -0.05);
    c.lineTo(0.19, -0.2);
    c.lineTo(-0.19, -0.2);
    c.closePath();
    c.fillStyle = browColorOf(look);
    c.globalAlpha = deep ? 0.26 : 0.2;
    c.fill();
    c.restore();
  }
  if (look.blush) {
    for (const s of [-1, 1]) {
      const x = s * 0.132;
      const y = -0.072;
      const g = c.createRadialGradient(0, 0, 0.002, 0, 0, 0.033);
      g.addColorStop(0, hexA(look.blushColor, deep ? 0.62 : 0.72));
      g.addColorStop(0.6, hexA(look.blushColor, deep ? 0.42 : 0.5));
      g.addColorStop(1, hexA(look.blushColor, 0));
      c.save();
      c.translate(x, y);
      c.scale(1, 0.72);
      c.fillStyle = g;
      ellipse(c, 0, 0, 0.034, 0.034);
      c.fill();
      c.restore();
    }
  }
  if (look.freckles) {
    c.fillStyle = hexA(shade(look.skin, deep ? 0.5 : 0.36), 0.75);
    for (const s of [-1, 1])
      for (const [x, y, r] of [[0.058, -0.068, 0.0034], [0.075, -0.078, 0.0038], [0.093, -0.07, 0.0033], [0.108, -0.081, 0.0037], [0.121, -0.069, 0.0031], [0.086, -0.089, 0.003], [0.042, -0.076, 0.0028]]) {
        ellipse(c, s * x + (s > 0 ? 0.002 : 0), y + (s > 0 ? 0.002 : 0), r, r);
        c.fill();
      }
  }
}

function drawMark(c: FaceCtx, look: AvatarLook): void {
  c.lineCap = 'round';
  switch (look.mark) {
    case 'beautyMark':
      c.fillStyle = INK;
      ellipse(c, 0.05, -0.098, 0.0042, 0.0042);
      c.fill();
      break;
    case 'bandage':
      c.save();
      c.translate(-0.112, -0.075);
      c.rotate(0.42);
      c.fillStyle = '#f3cfa4';
      c.strokeStyle = '#c99a69';
      c.lineWidth = 0.0024;
      c.beginPath();
      c.roundRect(-0.027, -0.0095, 0.054, 0.019, 0.0095);
      c.fill();
      c.stroke();
      c.fillStyle = '#e3b380';
      c.fillRect(-0.0095, -0.0085, 0.019, 0.017);
      c.restore();
      break;
    case 'stars':
      for (const [x, y, r, k, col] of [[0.128, -0.058, 0.0145, 0.2, '#ffd34d'], [0.104, -0.084, 0.0095, -0.3, '#ffe48f'], [-0.13, -0.066, 0.0115, -0.2, '#ffd34d']] as const) {
        star(c, x, y, r, k);
        c.fillStyle = col;
        c.fill();
        c.strokeStyle = 'rgba(160,100,20,0.55)';
        c.lineWidth = 0.002;
        c.stroke();
      }
      break;
    case 'hearts':
      for (const s of [-1, 1]) {
        heart(c, s * 0.126, -0.068, 0.0125);
        c.fillStyle = '#f2607f';
        c.fill();
      }
      break;
    case 'stripes':
      for (const s of [-1, 1])
        for (const [y, col] of [[-0.06, '#ffffff'], [-0.078, '#5cc6c6']] as const) {
          c.strokeStyle = col;
          c.lineWidth = 0.0085;
          c.beginPath();
          c.moveTo(s * 0.095, y);
          c.lineTo(s * 0.15, y + 0.009);
          c.stroke();
        }
      break;
    case 'scar':
      c.strokeStyle = mixHex(look.skin, luma(look.skin) < 0.4 ? '#f3c4b0' : '#c25f56', 0.55);
      c.lineWidth = 0.0058;
      c.beginPath();
      c.moveTo(-0.112, 0.045);
      c.lineTo(-0.1, 0.015);
      c.moveTo(-0.09, -0.066);
      c.lineTo(-0.078, -0.09);
      c.stroke();
      break;
    default:
  }
}

const hexA = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** Paint one expression into a square whose centre is the head centre. `size` px cover 2 × FACE_HALF metres. */
export function drawFace(c: FaceCtx, look: AvatarLook, eyes: number, mouth: number, size: number, x0 = 0, yUp = false): void {
  c.save();
  c.beginPath();
  c.rect(x0, 0, size, size);
  c.clip();
  c.translate(x0 + size / 2, size / 2);
  const k = size / (2 * FACE_HALF);
  // Textures are read bottom row first; DOM canvases (yUp) want the picture the right way up.
  c.scale(k, yUp ? -k : k);
  drawSkinDetails(c, look);
  drawMouth(c, look, mouth);
  for (const s of [1, -1]) {
    c.save();
    c.translate(s * EYE_X, EYE_Y);
    drawEye(c, look, s, eyes);
    c.restore();
    drawBrow(c, look, s, eyes === EYES.happy ? 0.007 : eyes === EYES.closed ? -0.004 : eyes === EYES.half ? -0.002 : 0);
  }
  drawMark(c, look);
  c.restore();
}

/** Look fields the face texture depends on. */
export function faceKey(l: AvatarLook): string {
  return [l.skin, l.eyeShape, l.eyeColor, l.lashes, l.brows, browColorOf(l), l.mouth, l.blush ? l.blushColor : '-', l.freckles ? 1 : 0, l.mark, l.facialHair === 'stubble' ? 1 : 0].join('|');
}

let scratch: { canvas: HTMLCanvasElement; ctx: FaceCtx } | null | undefined;
function scratchCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: FaceCtx } | null {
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

/** Atlas texture for one avatar; repaint it when `faceKey` changes. */
export function createFaceTexture(res: number): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(res * FACE_COLS * res * 4), res * FACE_COLS, res, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Paint every expression. Without a 2D canvas (tests) the texture stays transparent. */
export function paintFace(tex: THREE.DataTexture, look: AvatarLook): void {
  const { width, height, data } = tex.image as { width: number; height: number; data: Uint8Array };
  const s = scratchCanvas(width, height);
  if (!s) return;
  s.ctx.clearRect(0, 0, width, height);
  for (let i = 0; i < FACE_COLS; i++) drawFace(s.ctx, look, i, i, height, i * height);
  const src = s.ctx.getImageData(0, 0, width, height).data;
  // Clear texels take the skin colour (alpha stays 0), so filtering never drags a dark fringe around the features.
  const n = parseInt(look.skin.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3];
    data[i] = a ? src[i] : r;
    data[i + 1] = a ? src[i + 1] : g;
    data[i + 2] = a ? src[i + 2] : b;
    data[i + 3] = a;
  }
  tex.needsUpdate = true;
}
