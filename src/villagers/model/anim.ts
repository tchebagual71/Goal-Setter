/**
 * Villager animation: pure pose math (unit tested). OWNER: villagers.
 * `targetPose` writes where the body wants to be for an animation at a moment in time; the model eases its live pose
 * toward it every frame. Nothing here allocates. A villager's `Manner` (from personality) colours every animation:
 * tempo, posture, how the ears and tail carry, the resting face and a small habit that plays now and then.
 */
import type { Personality } from '../../core/types';
import { EYES, MOUTH } from './face';

export type VillagerAnim =
  | 'idle'
  | 'walk'
  | 'hop'
  | 'talk'
  | 'sleep'
  | 'sit'
  | 'wave'
  | 'cheer'
  | 'surprise'
  | 'laugh'
  | 'gift'
  | 'nod'
  | 'garden'
  | 'fish'
  | 'read'
  | 'chat'
  | 'stretch'
  | 'admire';

export interface VPose {
  hop: number;
  bob: number;
  squash: number;
  swayX: number;
  pitch: number;
  roll: number;
  rootYaw: number;
  lean: number;
  twist: number;
  side: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  headLift: number;
  jaw: number;
  earLX: number;
  earRX: number;
  earSplay: number;
  armLX: number;
  armLZ: number;
  armRX: number;
  armRZ: number;
  foreLX: number;
  foreLZ: number;
  foreRX: number;
  foreRZ: number;
  legLX: number;
  legRX: number;
  legSplay: number;
  tailPitch: number;
  tailYaw: number;
  tailCurl: number;
  /** 1 = sitting; `seat` is the height of what they sit on. */
  sit: number;
  seat: number;
  crouch: number;
  /** Scale of the things in the right and left hand (0 = put away). */
  prop: number;
  propB: number;
  /** 1 keeps a held thing upright whatever the arm does; 0 lets it follow the hand. */
  propLevel: number;
  zzz: number;
  zA: number;
  zB: number;
  /** Atlas columns (not blended). */
  eyes: number;
  mouth: number;
}

export const REST: VPose = {
  hop: 0,
  bob: 0,
  squash: 1,
  swayX: 0,
  pitch: 0,
  roll: 0,
  rootYaw: 0,
  lean: 0,
  twist: 0,
  side: 0,
  headPitch: 0,
  headYaw: 0,
  headRoll: 0,
  headLift: 0,
  jaw: 0,
  earLX: 0,
  earRX: 0,
  earSplay: 0,
  armLX: 0,
  armLZ: 0.22,
  armRX: 0,
  armRZ: 0.22,
  foreLX: -0.12,
  foreLZ: 0,
  foreRX: -0.12,
  foreRZ: 0,
  legLX: 0,
  legRX: 0,
  legSplay: 0,
  tailPitch: 0,
  tailYaw: 0,
  tailCurl: 0,
  sit: 0,
  seat: 0,
  crouch: 0,
  prop: 0,
  propB: 0,
  propLevel: 1,
  zzz: 0,
  zA: 0,
  zB: 0,
  eyes: EYES.open,
  mouth: MOUTH.rest
};

const KEYS = Object.keys(REST) as (keyof VPose)[];
const SNAP: ReadonlySet<keyof VPose> = new Set<keyof VPose>(['eyes', 'mouth', 'zA', 'zB', 'seat', 'propLevel']);
const FAST: ReadonlySet<keyof VPose> = new Set<keyof VPose>(['hop', 'bob', 'legLX', 'legRX', 'armLX', 'armRX', 'armLZ', 'armRZ', 'foreLX', 'foreRX', 'foreLZ', 'foreRZ', 'jaw', 'squash', 'tailYaw', 'swayX', 'twist']);

export type Habit = 'bounce' | 'yawn' | 'stretch' | 'adjust' | 'huff' | 'gaze' | 'preen' | 'fidget';

export interface Manner {
  /** Tempo of everything: 0.6 drowsy .. 1.4 can't stand still. */
  energy: number;
  /** Forward lean of the back, radians. */
  slouch: number;
  /** Resting head pitch (+ = chin down). */
  chin: number;
  armOut: number;
  armFwd: number;
  elbow: number;
  bounce: number;
  earDroop: number;
  /** Tail wag amount. */
  wag: number;
  restEyes: number;
  restMouth: number;
  /** Average seconds between blinks. */
  blink: number;
  habit: Habit;
}

export const MANNERS: Record<Personality, Manner> = {
  cheerful: { energy: 1.25, slouch: -0.04, chin: -0.05, armOut: 0.3, armFwd: 0, elbow: -0.2, bounce: 1.5, earDroop: -0.05, wag: 1.1, restEyes: EYES.open, restMouth: MOUTH.smile, blink: 3.2, habit: 'bounce' },
  sleepy: { energy: 0.62, slouch: 0.16, chin: 0.16, armOut: 0.14, armFwd: 0, elbow: -0.08, bounce: 0.6, earDroop: 0.5, wag: 0.2, restEyes: EYES.half, restMouth: MOUTH.rest, blink: 2.4, habit: 'yawn' },
  sporty: { energy: 1.4, slouch: -0.08, chin: -0.08, armOut: 0.36, armFwd: -0.1, elbow: -0.45, bounce: 1.2, earDroop: -0.12, wag: 1.4, restEyes: EYES.open, restMouth: MOUTH.smile, blink: 3.6, habit: 'stretch' },
  bookish: { energy: 0.85, slouch: 0.06, chin: 0.06, armOut: 0.16, armFwd: -0.12, elbow: -0.5, bounce: 0.5, earDroop: 0.05, wag: 0.3, restEyes: EYES.open, restMouth: MOUTH.rest, blink: 4.2, habit: 'adjust' },
  grumpy: { energy: 0.8, slouch: 0.1, chin: 0.1, armOut: 0.42, armFwd: 0.06, elbow: -0.75, bounce: 0.4, earDroop: 0.22, wag: 0.1, restEyes: EYES.half, restMouth: MOUTH.pout, blink: 4.6, habit: 'huff' },
  dreamy: { energy: 0.72, slouch: -0.06, chin: -0.16, armOut: 0.2, armFwd: 0.1, elbow: -0.1, bounce: 0.8, earDroop: 0.15, wag: 0.5, restEyes: EYES.open, restMouth: MOUTH.smile, blink: 3.8, habit: 'gaze' },
  fancy: { energy: 0.95, slouch: -0.1, chin: -0.1, armOut: 0.34, armFwd: 0, elbow: -0.6, bounce: 0.5, earDroop: -0.08, wag: 0.6, restEyes: EYES.open, restMouth: MOUTH.rest, blink: 3.4, habit: 'preen' },
  shy: { energy: 0.9, slouch: 0.08, chin: 0.12, armOut: 0.06, armFwd: -0.34, elbow: -0.95, bounce: 0.7, earDroop: 0.3, wag: 0.35, restEyes: EYES.open, restMouth: MOUTH.rest, blink: 2.8, habit: 'fidget' }
};

export interface AnimCtx {
  /** Seconds, with the villager's own offset so neighbours never move in step. */
  time: number;
  /** Seconds since this animation started. */
  animTime: number;
  /** Walk cycle phase, radians (advanced from the ground actually covered). */
  phase: number;
  manner: Manner;
  reduced: boolean;
  /** Friendship tier 0..3: warmer waves and smiles. */
  warmth: number;
  /** 0..1 progress of a hop (0 = none). */
  hop: number;
  /** Where the head wants to look, relative to the body. */
  lookYaw: number;
  lookPitch: number;
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
/** 0 → 1 → 0 with eased ends, over `len` seconds, holding in the middle. */
const pulse = (a: number, len: number, edge = 0.25): number => ease(a / (len * edge)) * (1 - ease((a - len * (1 - edge)) / (len * edge)));
/** Slow weight shift: rests on one side, then the other. */
const settle = (x: number): number => Math.tanh(2.2 * Math.sin(x)) / 0.976;

/** How long a one-shot lasts; loops return Infinity. */
export function animLength(anim: VillagerAnim, warmth = 0): number {
  switch (anim) {
    case 'wave':
      return 1.5 + 0.25 * warmth;
    case 'cheer':
      return 1.3;
    case 'surprise':
      return 0.9;
    case 'laugh':
      return 1.6;
    case 'gift':
      return 2.4;
    case 'nod':
      return 1.1;
    case 'stretch':
      return 3.2;
    default:
      return Infinity;
  }
}

/** Radians of walk cycle per metre walked, for a leg of this length. */
export function strideRate(legLen: number): number {
  // One full cycle is two steps; a step covers roughly the leg's swing.
  return (Math.PI * 2) / Math.max(0.2, 4 * legLen * Math.sin(0.62) * 1.25);
}

function breathe(p: VPose, c: AnimCtx): number {
  const m = c.manner;
  const k = c.reduced ? 0.4 : 1;
  const b = Math.sin(c.time * 2.1 * (0.7 + 0.3 * m.energy));
  p.squash = 1 + 0.014 * b * k;
  p.bob = 0.003 * b * k;
  return b;
}

function posture(p: VPose, c: AnimCtx): void {
  const m = c.manner;
  p.lean = m.slouch;
  p.headPitch = m.chin;
  p.armLZ = m.armOut;
  p.armRZ = m.armOut;
  p.armLX = m.armFwd;
  p.armRX = m.armFwd;
  p.foreLX = m.elbow;
  p.foreRX = m.elbow;
  // Hands meet in front when the elbows are well bent (crossed arms, clasped paws).
  const inward = clamp01((-m.elbow - 0.4) / 0.5);
  p.foreLZ = -0.5 * inward;
  p.foreRZ = -0.5 * inward;
  p.earLX = -m.earDroop * 0.6;
  p.earRX = -m.earDroop * 0.6;
  p.earSplay = m.earDroop * 0.5;
  p.eyes = m.restEyes;
  p.mouth = m.restMouth;
}

function look(p: VPose, c: AnimCtx, amount = 1): void {
  p.headYaw += c.lookYaw * amount;
  p.headPitch += c.lookPitch * amount;
  // The body follows a big turn of the head a little.
  p.twist += c.lookYaw * 0.18 * amount;
}

function habit(p: VPose, c: AnimCtx): void {
  const m = c.manner;
  if (c.reduced) return;
  // One habit every 9-13 s, pure in time.
  const cycle = 9 + (m.energy < 0.8 ? 4 : 1.5);
  const q = c.time % cycle;
  const len = m.habit === 'yawn' || m.habit === 'stretch' ? 2.6 : 1.9;
  if (q > len) return;
  const u = pulse(q, len, 0.22);
  switch (m.habit) {
    case 'bounce': {
      const hop = Math.abs(Math.sin(q * 7.5)) * u;
      p.hop += 0.035 * hop;
      p.armLZ += 0.5 * u;
      p.armRZ += 0.5 * u;
      p.eyes = EYES.happy;
      break;
    }
    case 'yawn':
      p.headPitch -= 0.32 * u;
      p.mouth = u > 0.35 ? MOUTH.talkWide : m.restMouth;
      p.jaw += 0.5 * u;
      p.eyes = u > 0.25 ? EYES.closed : m.restEyes;
      p.armRZ += 0.9 * u;
      p.armRX -= 0.9 * u;
      p.foreRX = -1.9 * u + p.foreRX * (1 - u);
      p.foreRZ = -0.5 * u;
      p.squash += 0.03 * u;
      break;
    case 'stretch':
      p.armLZ += 2.3 * u;
      p.armRZ += 2.3 * u;
      p.foreLX *= 1 - u;
      p.foreRX *= 1 - u;
      p.side += 0.2 * Math.sin(q * 2.4) * u;
      p.squash += 0.05 * u;
      p.headPitch -= 0.12 * u;
      p.eyes = u > 0.4 ? EYES.closed : m.restEyes;
      break;
    case 'adjust':
      // Push the glasses up (or tidy the hat) with the right paw.
      p.armRX -= 1.15 * u;
      p.armRZ += 0.1 * u;
      p.foreRX = -1.75 * u + p.foreRX * (1 - u);
      p.foreRZ = -0.55 * u + p.foreRZ * (1 - u);
      p.headPitch += 0.08 * u;
      break;
    case 'huff':
      p.squash += 0.05 * Math.sin(q * 3.3) * u;
      p.headPitch += 0.07 * u;
      p.headRoll += 0.1 * u;
      p.headYaw += 0.3 * u;
      p.eyes = EYES.closed;
      break;
    case 'gaze':
      p.headPitch -= 0.3 * u;
      p.headRoll += 0.16 * u;
      p.side += 0.08 * Math.sin(q * 1.6) * u;
      p.armLZ += 0.2 * u;
      p.eyes = u > 0.5 ? EYES.sparkle : m.restEyes;
      break;
    case 'preen':
      p.armLX -= 0.9 * u;
      p.foreLX = -1.9 * u + p.foreLX * (1 - u);
      p.foreLZ = -0.4 * u + p.foreLZ * (1 - u);
      p.headRoll -= 0.18 * u;
      p.eyes = EYES.closed;
      p.tailYaw += 0.5 * Math.sin(q * 5) * u;
      break;
    case 'fidget':
    default:
      p.swayX += 0.012 * Math.sin(q * 6) * u;
      p.headYaw += 0.35 * Math.sin(q * 2.2) * u;
      p.headPitch += 0.08 * u;
      p.legLX -= 0.2 * Math.max(0, Math.sin(q * 6)) * u;
      break;
  }
}

function idle(p: VPose, c: AnimCtx): void {
  const m = c.manner;
  const k = c.reduced ? 0.4 : 1;
  posture(p, c);
  const b = breathe(p, c);
  const shift = settle(c.time * 0.36 * m.energy) * k;
  p.swayX = 0.012 * shift;
  p.side = -0.035 * shift;
  p.headRoll = 0.04 * shift + 0.025 * Math.sin(c.time * 0.7);
  p.armLZ += 0.03 * b * k;
  p.armRZ += 0.03 * b * k;
  // A light bounce in the knees for the lively ones.
  p.bob += 0.004 * m.bounce * Math.abs(Math.sin(c.time * 2.6 * m.energy)) * k;
  p.tailYaw = 0.34 * m.wag * Math.sin(c.time * 5.2 * m.energy) * k;
  p.tailPitch = 0.1 * m.wag + 0.05 * Math.sin(c.time * 1.3);
  p.earLX += 0.05 * Math.sin(c.time * 0.9) * k;
  p.earRX += 0.05 * Math.sin(c.time * 0.9 + 1.7) * k;
  // Ears flick now and then.
  const flick = c.time % 6.3;
  if (flick < 0.3 && !c.reduced) p.earRX -= 0.5 * Math.sin((flick / 0.3) * Math.PI);
  habit(p, c);
  look(p, c);
}

/** Write the target pose for `anim` into `out`. */
export function targetPose(anim: VillagerAnim, c: AnimCtx, out: VPose): VPose {
  for (const k of KEYS) out[k] = REST[k];
  const m = c.manner;
  const a = c.animTime;
  const t = c.time;
  const k = c.reduced ? 0.45 : 1;
  switch (anim) {
    case 'walk': {
      posture(out, c);
      const s = Math.sin(c.phase);
      const co = Math.cos(c.phase);
      out.legLX = -0.62 * s;
      out.legRX = 0.62 * s;
      out.armLX = m.armFwd + 0.55 * s * k;
      out.armRX = m.armFwd - 0.55 * s * k;
      out.bob = 0.022 * Math.abs(co) * k * (0.7 + 0.3 * m.bounce);
      out.roll = 0.05 * co * k;
      out.twist = -0.12 * s * k;
      out.lean = m.slouch + 0.07;
      out.headRoll = -0.035 * co * k;
      out.tailYaw = 0.4 * (0.4 + 0.6 * m.wag) * Math.sin(c.phase * 0.5) * k + 0.2 * co;
      out.tailPitch = 0.12;
      out.earLX = -0.12 - m.earDroop * 0.5 + 0.1 * co * k;
      out.earRX = -0.12 - m.earDroop * 0.5 - 0.1 * co * k;
      look(out, c, 0.6);
      break;
    }
    case 'talk': {
      idle(out, c);
      const beat = Math.sin(a * 6.4 * (0.8 + 0.2 * m.energy));
      out.headPitch += 0.06 * beat * k;
      out.headRoll += 0.05 * Math.sin(a * 2.3);
      const open = 0.5 + 0.5 * Math.sin(a * 13.5);
      out.mouth = open > 0.66 ? MOUTH.talkWide : open > 0.3 ? MOUTH.talk : MOUTH.smile;
      out.jaw = 0.34 * open;
      // Talking with the hands: one paw up, then both, then a little shrug, on a slow loop.
      const g = (a * 0.55 * m.energy) % 3;
      const u = pulse(g % 1, 1, 0.3);
      if (g < 1) {
        out.armRX -= 0.7 * u;
        out.foreRX = out.foreRX * (1 - u) - 1.2 * u;
        out.foreRZ = out.foreRZ * (1 - u) + 0.25 * Math.sin(a * 5) * u;
        out.armRZ += 0.25 * u;
      } else if (g < 2) {
        out.armLX -= 0.6 * u;
        out.armRX -= 0.6 * u;
        out.foreLX = out.foreLX * (1 - u) - 1.0 * u;
        out.foreRX = out.foreRX * (1 - u) - 1.0 * u;
        out.armLZ += 0.5 * u;
        out.armRZ += 0.5 * u;
      } else {
        out.armLZ += 0.35 * u;
        out.armRZ += 0.35 * u;
        out.headRoll += 0.12 * u;
        out.bob += 0.012 * u;
      }
      if (c.warmth >= 2) out.eyes = Math.sin(a * 1.1) > 0.55 ? EYES.happy : EYES.warm;
      else if (c.warmth >= 1 && m.restEyes === EYES.half) out.eyes = EYES.open;
      break;
    }
    case 'chat': {
      // Two villagers passing the time: like talking, calmer, without the hand show.
      idle(out, c);
      const turn = Math.sin(t * 0.5) > 0;
      const open = 0.5 + 0.5 * Math.sin(t * 12);
      if (turn) {
        out.mouth = open > 0.6 ? MOUTH.talkWide : open > 0.25 ? MOUTH.talk : MOUTH.smile;
        out.jaw = 0.3 * open;
        out.armRX -= 0.5;
        out.foreRX = -1.1 + 0.2 * Math.sin(t * 4);
      } else {
        out.headPitch += 0.06 * Math.max(0, Math.sin(t * 3.1));
        out.mouth = MOUTH.smile;
      }
      break;
    }
    case 'sleep': {
      posture(out, c);
      const b = Math.sin(t * 1.3);
      out.sit = 1;
      out.legLX = -1.45;
      out.legRX = -1.45;
      out.legSplay = 0.22;
      out.lean = 0.26 + 0.02 * b;
      out.headPitch = 0.42 + 0.03 * b;
      out.headRoll = 0.2;
      out.squash = 1 + 0.03 * b * k;
      out.armLZ = 0.16;
      out.armRZ = 0.16;
      out.armLX = -0.5;
      out.armRX = -0.5;
      out.foreLX = -0.6;
      out.foreRX = -0.6;
      out.foreLZ = -0.4;
      out.foreRZ = -0.4;
      out.earLX = -m.earDroop - 0.3;
      out.earRX = -m.earDroop - 0.3;
      out.earSplay = 0.4;
      out.tailCurl = 0.4;
      out.eyes = EYES.closed;
      out.mouth = b > 0.2 ? MOUTH.sleep : MOUTH.rest;
      out.zzz = 1;
      out.zA = (t * 0.42) % 1;
      out.zB = (t * 0.42 + 0.5) % 1;
      break;
    }
    case 'sit': {
      idle(out, c);
      out.sit = 1;
      out.legLX = -1.45 + 0.05 * Math.sin(t * 1.4);
      out.legRX = -1.45 - 0.05 * Math.sin(t * 1.4);
      out.legSplay = 0.16;
      out.lean = m.slouch - 0.04;
      out.armLX = -0.25;
      out.armRX = -0.25;
      out.foreLX = -0.5;
      out.foreRX = -0.5;
      out.swayX = 0;
      out.tailPitch = 0.3;
      break;
    }
    case 'wave': {
      idle(out, c);
      const len = animLength('wave', c.warmth);
      const u = pulse(a, len, 0.18);
      const big = c.warmth >= 2;
      const swing = Math.sin(a * (c.reduced ? 6 : 11.5)) * (c.reduced ? 0.15 : 0.34);
      out.armRZ = out.armRZ * (1 - u) + (big ? 2.5 : 2.05) * u;
      out.armRX = out.armRX * (1 - u) - 0.1 * u;
      out.foreRX = out.foreRX * (1 - u);
      out.foreRZ = (0.5 + swing) * u;
      if (c.warmth >= 3) {
        // Best friends get both arms and a bounce.
        out.armLZ = out.armLZ * (1 - u) + 2.4 * u;
        out.foreLZ = (0.5 - swing) * u;
        out.foreLX = out.foreLX * (1 - u);
        out.hop = 0.05 * Math.abs(Math.sin(a * 7)) * u * k;
      }
      out.headRoll += (big ? -0.16 : -0.1) * u;
      out.eyes = c.warmth >= 2 ? EYES.happy : c.warmth >= 1 ? EYES.warm : m.restEyes === EYES.half ? EYES.open : m.restEyes;
      out.mouth = c.warmth >= 1 ? MOUTH.grin : MOUTH.smile;
      out.tailYaw = 0.6 * Math.sin(a * 9) * (0.4 + 0.6 * m.wag) * u;
      out.earLX += 0.15 * u;
      out.earRX += 0.15 * u;
      break;
    }
    case 'cheer': {
      posture(out, c);
      const len = animLength('cheer');
      const u = pulse(a, len, 0.16);
      const j = Math.max(0, Math.sin((a / 0.55) * Math.PI)) * (a < 1.1 ? 1 : 0);
      out.hop = 0.2 * j * k;
      out.squash = 1 + 0.07 * j - 0.08 * (a < 0.1 ? Math.sin((a / 0.1) * Math.PI) : 0);
      const wig = Math.sin(a * 17) * 0.18;
      out.armLZ = 0.22 + (2.45 + wig) * u;
      out.armRZ = 0.22 + (2.45 - wig) * u;
      out.foreLX = -0.1;
      out.foreRX = -0.1;
      out.foreLZ = 0;
      out.foreRZ = 0;
      out.legLX = -0.5 * j;
      out.legRX = -0.2 * j;
      out.legSplay = 0.2 * j;
      out.headPitch = -0.24 * u;
      out.lean = -0.08 * u;
      out.eyes = EYES.happy;
      out.mouth = MOUTH.grin;
      out.jaw = 0.4 * u;
      out.tailYaw = 0.7 * Math.sin(a * 14) * u;
      out.tailPitch = 0.5 * u;
      out.earLX = 0.2 * u - 0.35 * j;
      out.earRX = 0.2 * u - 0.35 * j;
      break;
    }
    case 'surprise': {
      posture(out, c);
      const len = animLength('surprise');
      const u = pulse(a, len, 0.14);
      const jolt = a < 0.22 ? Math.sin((a / 0.22) * Math.PI) : 0;
      out.hop = 0.06 * jolt * k;
      out.squash = 1 + 0.09 * jolt;
      out.lean = -0.14 * u;
      out.headPitch = -0.1 * u;
      out.headLift = 0.012 * u;
      out.armLZ = 0.22 + 0.75 * u;
      out.armRZ = 0.22 + 0.75 * u;
      out.foreLX = -0.5 * u;
      out.foreRX = -0.5 * u;
      out.earLX = 0.3 * u;
      out.earRX = 0.3 * u;
      out.earSplay = -0.1 * u;
      out.tailPitch = 0.8 * u;
      out.eyes = EYES.wide;
      out.mouth = MOUTH.oh;
      out.jaw = 0.3 * u;
      look(out, c);
      break;
    }
    case 'laugh': {
      idle(out, c);
      const len = animLength('laugh');
      const u = pulse(a, len, 0.2);
      const sh = Math.sin(a * 21);
      out.bob += 0.012 * sh * u * k;
      out.squash += 0.035 * sh * u * k;
      out.headPitch = -0.2 * u + 0.05 * sh * u;
      out.lean = -0.1 * u;
      out.armLX = -0.4 * u;
      out.armRX = -0.4 * u;
      out.foreLX = -1.3 * u;
      out.foreRX = -1.3 * u;
      out.foreLZ = -0.5 * u;
      out.foreRZ = -0.5 * u;
      out.eyes = EYES.happy;
      out.mouth = MOUTH.grin;
      out.jaw = 0.4 * u;
      out.tailYaw = 0.5 * sh * u;
      break;
    }
    case 'gift': {
      // Handed something: a gasp, then holding it close with a happy wiggle.
      posture(out, c);
      breathe(out, c);
      const gasp = a < 0.55;
      const u = ease(a / 0.3) * (1 - ease((a - 2.0) / 0.4));
      const hold = ease((a - 0.5) / 0.3) * (1 - ease((a - 2.0) / 0.4));
      const wig = Math.sin(a * 8.5) * hold;
      out.hop = gasp ? 0.05 * Math.sin((a / 0.55) * Math.PI) * k : 0.02 * Math.abs(wig) * k;
      out.armLX = -0.75 * u;
      out.armRX = -0.75 * u;
      out.foreLX = -1.2 * u;
      out.foreRX = -1.2 * u;
      out.foreLZ = -0.55 * hold;
      out.foreRZ = -0.55 * hold;
      out.armLZ = 0.22 + 0.2 * u;
      out.armRZ = 0.22 + 0.2 * u;
      out.side = 0.08 * wig * k;
      out.headRoll = 0.14 * wig;
      out.headPitch = gasp ? -0.12 : 0.1 * hold;
      out.eyes = gasp ? EYES.wide : a < 1.3 ? EYES.sparkle : EYES.happy;
      out.mouth = gasp ? MOUTH.oh : MOUTH.grin;
      out.tailYaw = 0.8 * Math.sin(a * 12) * hold;
      out.earLX = 0.25 * u;
      out.earRX = 0.25 * u;
      look(out, c, 0.5);
      break;
    }
    case 'nod': {
      idle(out, c);
      const len = animLength('nod');
      const u = pulse(a, len, 0.2);
      out.headPitch += 0.2 * Math.max(0, Math.sin(a * 11)) * u;
      out.eyes = c.warmth >= 1 ? EYES.warm : out.eyes;
      out.mouth = MOUTH.smile;
      break;
    }
    case 'stretch': {
      idle(out, c);
      const len = animLength('stretch');
      const u = pulse(a, len, 0.2);
      // Side bends with one arm overhead, then the other.
      const sd = Math.sin((a / len) * Math.PI * 2);
      out.side = 0.3 * sd * u;
      out.armLZ = 0.22 + (sd > 0 ? 2.5 : 0.5) * u;
      out.armRZ = 0.22 + (sd > 0 ? 0.5 : 2.5) * u;
      out.foreLX = -0.1;
      out.foreRX = -0.1;
      out.foreLZ = 0;
      out.foreRZ = 0;
      out.legSplay = 0.16 * u;
      out.eyes = EYES.closed;
      out.mouth = MOUTH.smile;
      break;
    }
    case 'garden': {
      // Watering: leaning over a can held out in the right hand, tipping it now and then.
      posture(out, c);
      breathe(out, c);
      const tip = 0.5 + 0.5 * Math.sin(t * 1.1);
      out.lean = 0.3 + 0.06 * tip;
      out.crouch = 0.35;
      out.legLX = -0.25;
      out.legRX = -0.25;
      out.headPitch = 0.22;
      out.armRX = -0.95 - 0.1 * tip;
      out.armRZ = 0.25;
      out.foreRX = -0.35;
      out.foreRZ = 0;
      out.armLX = 0.3;
      out.armLZ = 0.4;
      out.prop = 1;
      out.propLevel = 0.55 - 0.3 * tip;
      out.eyes = Math.sin(t * 0.37) > 0.8 ? EYES.happy : m.restEyes === EYES.half ? EYES.half : EYES.open;
      out.mouth = MOUTH.smile;
      out.tailYaw = 0.25 * m.wag * Math.sin(t * 3);
      break;
    }
    case 'fish': {
      // Sitting at the water with a rod, giving the line a small twitch.
      posture(out, c);
      breathe(out, c);
      const twitch = t % 5.5 < 0.5 ? Math.sin(((t % 5.5) / 0.5) * Math.PI) : 0;
      out.sit = 1;
      out.legLX = -1.45;
      out.legRX = -1.45 + 0.12 * Math.sin(t * 1.7);
      out.legSplay = 0.14;
      out.lean = 0.05;
      out.armRX = -0.9 - 0.16 * twitch;
      out.armRZ = 0.12;
      out.foreRX = -0.75 - 0.2 * twitch;
      out.foreRZ = -0.1;
      out.armLX = -0.75;
      out.armLZ = 0.1;
      out.foreLX = -1.0;
      out.foreLZ = -0.5;
      out.prop = 1;
      out.propLevel = 0.25;
      out.headPitch = 0.08;
      out.headYaw = 0.12 * Math.sin(t * 0.4);
      out.eyes = m.restEyes;
      out.mouth = MOUTH.smile;
      out.tailYaw = 0.2 * Math.sin(t * 2.2);
      break;
    }
    case 'read': {
      // A book held open in both paws; eyes travel the page, a page turns now and then.
      posture(out, c);
      breathe(out, c);
      const turn = t % 7 < 0.6 ? Math.sin(((t % 7) / 0.6) * Math.PI) : 0;
      out.armLX = -0.72;
      out.armRX = -0.72 - 0.2 * turn;
      out.foreLX = -1.15;
      out.foreRX = -1.15;
      out.foreLZ = -0.42;
      out.foreRZ = -0.42 + 0.35 * turn;
      out.armLZ = 0.2;
      out.armRZ = 0.2;
      out.propB = 1;
      out.propLevel = 0.4;
      out.headPitch = 0.3;
      out.headYaw = 0.1 * Math.sin(t * 0.8);
      out.lean = m.slouch + 0.05;
      out.eyes = EYES.half;
      out.mouth = Math.sin(t * 0.23) > 0.7 ? MOUTH.smile : MOUTH.rest;
      out.tailYaw = 0.15 * Math.sin(t * 1.4);
      break;
    }
    case 'admire': {
      idle(out, c);
      out.headPitch = -0.26 + 0.03 * Math.sin(t * 1.1);
      out.armLX = -0.3;
      out.armRX = -0.3;
      out.foreLX = -1.2;
      out.foreRX = -1.2;
      out.foreLZ = -0.5;
      out.foreRZ = -0.5;
      out.eyes = Math.sin(t * 0.9) > 0.2 ? EYES.sparkle : EYES.open;
      out.mouth = MOUTH.smile;
      break;
    }
    case 'hop':
    case 'idle':
    default:
      idle(out, c);
  }
  // A hop rides on top of anything (reactions, parties): up, arms out, a grin.
  if (c.hop > 0 && c.hop < 1) {
    const h = Math.sin(c.hop * Math.PI);
    out.hop += 0.24 * h * k;
    out.squash += 0.06 * h - (c.hop < 0.12 ? (0.12 - c.hop) * 1.1 : 0);
    out.armLZ = Math.max(out.armLZ, 0.3 + 1.9 * h);
    out.armRZ = Math.max(out.armRZ, 0.3 + 1.9 * h);
    out.legLX -= 0.35 * h;
    out.legRX -= 0.15 * h;
    out.sit *= 1 - h;
    out.eyes = EYES.happy;
    out.mouth = MOUTH.grin;
    out.jaw = Math.max(out.jaw, 0.3 * h);
    out.earLX -= 0.3 * h;
    out.earRX -= 0.3 * h;
    out.tailPitch += 0.4 * h;
  }
  return out;
}

/** Ease `cur` toward `target`, frame-rate independent. Face columns and loop counters are copied. */
export function blendPose(cur: VPose, target: VPose, dt: number): void {
  const slow = 1 - Math.exp(-dt * 9);
  const fast = 1 - Math.exp(-dt * 22);
  for (const k of KEYS) {
    if (SNAP.has(k)) cur[k] = target[k];
    else cur[k] += (target[k] - cur[k]) * (FAST.has(k) ? fast : slow);
  }
}

/** Eyes after a blink is laid over the pose's own eyes. `since` = seconds since the blink began. */
export function blinkEyes(eyes: number, since: number): number {
  if (eyes !== EYES.open && eyes !== EYES.half && eyes !== EYES.warm) return eyes;
  if (since < 0 || since > 0.17) return eyes;
  return since > 0.04 && since < 0.13 ? EYES.closed : EYES.half;
}
