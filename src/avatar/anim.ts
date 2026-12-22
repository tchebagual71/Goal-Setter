/**
 * Procedural avatar animation: pure pose math (unit tested) + blending. OWNER: avatar.
 * The Avatar component evaluates `targetPose` every frame and eases its live pose toward it.
 */
import type { AvatarAnim } from '../core/types';

export interface Pose {
  rootY: number;
  rootYaw: number;
  /** Forward lean of the upper body around the hips (radians, + = forward). */
  lean: number;
  bob: number;
  squash: number;
  headPitch: number;
  headRoll: number;
  headYaw: number;
  armLX: number;
  armLZ: number;
  armRX: number;
  armRZ: number;
  legLX: number;
  legRX: number;
  /** 0 closed .. 1 open. */
  mouth: number;
  /** 0 normal eyes .. 1 happy squint. */
  squint: number;
  /** Cape/wing flutter amount 0..1. */
  flutter: number;
  /** Knee and elbow bends (knees +, elbows -) and how far forearms angle inwards. */
  kneeL: number;
  kneeR: number;
  elbowL: number;
  elbowR: number;
  elbowIn: number;
  /** Extra upward bend of the waving forearm. */
  wave: number;
  /** Sideways weight shift of the hips in metres (feet stay planted) and the matching hip tilt. */
  sway: number;
  hipRoll: number;
  /** Shoulders turning against the hips. */
  twist: number;
  toeOut: number;
  legSpread: number;
  /** 1 = sitting on the ground (the rig lowers the hips to match its leg length). */
  sit: number;
}

export const REST_POSE: Pose = {
  rootY: 0,
  rootYaw: 0,
  lean: 0,
  bob: 0,
  squash: 1,
  headPitch: 0,
  headRoll: 0,
  headYaw: 0,
  armLX: 0,
  armLZ: 0.16,
  armRX: 0,
  armRZ: -0.16,
  legLX: 0,
  legRX: 0,
  mouth: 0,
  squint: 0,
  flutter: 0.1,
  kneeL: 0,
  kneeR: 0,
  elbowL: -0.16,
  elbowR: -0.16,
  elbowIn: 0.06,
  wave: 0,
  sway: 0,
  hipRoll: 0,
  twist: 0,
  toeOut: 0.12,
  legSpread: 0.02,
  sit: 0
};

export const POSE_KEYS = Object.keys(REST_POSE) as (keyof Pose)[];

/** Everything the avatar can act out: the shared anims plus the player's own emotes. */
export type AvatarMotion = AvatarAnim | 'dance' | 'clap' | 'bow';

export interface AnimContext {
  /** Global time in seconds (for idle cycles). */
  time: number;
  /** Seconds since the current anim started. */
  animTime: number;
  /** Accumulated locomotion phase (radians). */
  phase: number;
  /** Strength: 1 normal; >= 2 big celebration. */
  intensity: number;
  reduced: boolean;
}

/** How long one-shot animations last; looping ones return Infinity. */
export function animDuration(anim: AvatarMotion, intensity = 1): number {
  if (anim === 'cheer') return intensity >= 2 ? 1.7 : 1.2;
  if (anim === 'wave') return 1.6;
  if (anim === 'dance') return 4.8;
  if (anim === 'clap') return 2;
  if (anim === 'bow') return 1.7;
  return Infinity;
}

/** Locomotion phase speed in radians per second. */
export function phaseSpeed(anim: AvatarMotion): number {
  return anim === 'run' ? 14.5 : anim === 'walk' ? 10.5 : 0;
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeInOut = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

/** Slow square-ish wave: holds near -1 and +1, easing between them (weight resting on one leg, then the other). */
const settle = (x: number): number => Math.tanh(2.4 * Math.sin(x)) / 0.984;

function idleInto(p: Pose, t: number, reduced: boolean): void {
  const k = reduced ? 0.45 : 1;
  const breath = Math.sin(t * 2.1);
  const shift = settle(t * 0.42) * k;
  p.bob = 0.0045 * breath * k;
  p.squash = 1 + 0.011 * breath * k;
  p.armLZ = 0.15 + 0.022 * breath * k + 0.03 * shift;
  p.armRZ = -0.15 - 0.022 * breath * k + 0.03 * shift;
  p.armLX = 0.03 * Math.sin(t * 0.9) * k;
  p.armRX = 0.03 * Math.sin(t * 0.9 + 1.4) * k;
  p.sway = 0.011 * shift;
  p.hipRoll = -0.05 * shift;
  p.kneeL = 0.16 * Math.max(0, -shift);
  p.kneeR = 0.16 * Math.max(0, shift);
  p.legLX = -0.08 * Math.max(0, -shift);
  p.legRX = -0.08 * Math.max(0, shift);
  p.headRoll = (0.035 * Math.sin(t * 0.7) + 0.03 * shift) * k;
  // Glances around now and then.
  p.headYaw = 0.2 * k * settle(t * 0.31) * Math.max(0, Math.sin(t * 0.17));
  p.headPitch = 0.012 * breath * k;
}

/** Hop curve: 0 → 1 → 0 over [start, start+len] with a gentle landing. */
function hop(t: number, start: number, len: number): number {
  const u = (t - start) / len;
  if (u <= 0 || u >= 1) return 0;
  return Math.sin(Math.PI * u);
}

/** Write the target pose for `anim` into `out` (reuses the object to avoid per-frame allocation). */
export function targetPose(anim: AvatarMotion, ctx: AnimContext, out: Pose): Pose {
  Object.assign(out, REST_POSE);
  const { time: t, animTime: a, phase } = ctx;
  switch (anim) {
    case 'idle':
      idleInto(out, t, ctx.reduced);
      break;
    case 'walk': {
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      const k = ctx.reduced ? 0.6 : 1;
      out.legLX = -0.06 - 0.58 * s;
      out.legRX = -0.06 + 0.58 * s;
      // Knees fold while the leg swings forward, and stay nearly straight while it carries weight.
      out.kneeL = 0.1 + 0.75 * Math.max(0, -c);
      out.kneeR = 0.1 + 0.75 * Math.max(0, c);
      out.armLX = 0.5 * s * k;
      out.armRX = -0.5 * s * k;
      out.elbowL = -0.32 - 0.22 * Math.max(0, -s);
      out.elbowR = -0.32 - 0.22 * Math.max(0, s);
      out.armLZ = 0.16;
      out.armRZ = -0.16;
      out.bob = (0.02 * Math.abs(c) - 0.008) * k;
      out.sway = 0.008 * c * k;
      out.hipRoll = 0.045 * c * k;
      out.twist = -0.16 * s * k;
      out.lean = 0.06;
      out.headRoll = -0.02 * c * k;
      out.flutter = 0.45 * k;
      break;
    }
    case 'run': {
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      const k = ctx.reduced ? 0.55 : 1;
      out.legLX = -0.22 - 0.95 * s;
      out.legRX = -0.22 + 0.95 * s;
      out.kneeL = 0.25 + 1.25 * Math.max(0, -c);
      out.kneeR = 0.25 + 1.25 * Math.max(0, c);
      out.armLX = 0.85 * s * k;
      out.armRX = -0.85 * s * k;
      out.elbowL = -1.25;
      out.elbowR = -1.25;
      out.elbowIn = 0.3;
      out.armLZ = 0.24;
      out.armRZ = -0.24;
      // Two little flights per stride.
      out.rootY = 0.045 * Math.abs(c) * k;
      out.squash = 1 - 0.035 * Math.abs(s) * k + 0.015 * Math.abs(c) * k;
      out.hipRoll = 0.05 * c * k;
      out.twist = -0.26 * s * k;
      out.lean = 0.26;
      out.headPitch = -0.05;
      out.mouth = 0.3;
      out.toeOut = 0.04;
      out.flutter = k;
      break;
    }
    case 'cheer': {
      const big = ctx.intensity >= 2;
      const dur = animDuration('cheer', ctx.intensity);
      const scale = ctx.reduced ? 0.4 : 1;
      const h = (0.16 + 0.05 * Math.min(2, Math.max(0, ctx.intensity - 1))) * scale;
      const jump = big ? Math.max(hop(a, 0.12, 0.55), hop(a, 0.8, 0.6) * 1.15) : hop(a, 0.12, 0.6);
      out.rootY = h * jump;
      const crouch = a < 0.12 ? Math.sin((a / 0.12) * Math.PI) : 0;
      const land = big ? Math.max(hop(a, 0.67, 0.13), hop(a, 1.4, 0.16)) : hop(a, 0.72, 0.16);
      out.squash = 1 - 0.1 * crouch - 0.08 * land + 0.05 * jump;
      const raise = clamp01(a / 0.18) * (1 - clamp01((a - (dur - 0.25)) / 0.25));
      const wiggle = Math.sin(a * 18) * 0.16;
      out.armLZ = 0.16 + (2.45 + wiggle - 0.16) * raise;
      out.armRZ = -0.16 - (2.45 - wiggle - 0.16) * raise;
      out.armLX = -0.2 * raise;
      out.armRX = -0.2 * raise;
      out.legLX = -0.55 * jump - 0.25 * (crouch + land);
      out.legRX = -0.12 * jump - 0.25 * (crouch + land);
      out.kneeL = 1.15 * jump + 0.5 * (crouch + land);
      out.kneeR = 0.75 * jump + 0.5 * (crouch + land);
      out.elbowL = -0.16 - 0.3 * raise;
      out.elbowR = -0.16 - 0.3 * raise;
      out.headPitch = -0.22 * raise;
      out.mouth = raise;
      out.squint = raise;
      out.flutter = 1;
      if (big && !ctx.reduced) out.rootYaw = Math.PI * 2 * easeInOut(clamp01((a - 0.1) / (dur - 0.3)));
      break;
    }
    case 'wave': {
      idleInto(out, t, ctx.reduced);
      const dur = animDuration('wave');
      const raise = clamp01(a / 0.2) * (1 - clamp01((a - (dur - 0.3)) / 0.3));
      const swing = Math.sin(a * (ctx.reduced ? 6 : 11)) * (ctx.reduced ? 0.15 : 0.32);
      out.armRZ = -0.16 - (1.75 + swing * 0.35 - 0.16) * raise;
      out.elbowR = -0.16 * (1 - raise);
      out.wave = (0.85 + swing) * raise;
      out.armRX = -0.25 * raise;
      out.headRoll = 0.14 * raise;
      out.mouth = 0.65 * raise;
      out.squint = 0.4 * raise;
      break;
    }
    case 'sit': {
      const breath = Math.sin(t * 1.8);
      out.sit = 1;
      out.legLX = -1.52;
      out.legRX = -1.86;
      out.kneeL = 0.12;
      out.kneeR = 0.95;
      out.legSpread = 0.12;
      out.toeOut = 0.22;
      out.armLX = 0.42;
      out.armRX = -0.75;
      out.elbowL = -0.05;
      out.elbowR = -0.5;
      out.armLZ = 0.3;
      out.armRZ = -0.14;
      out.lean = -0.08;
      out.bob = 0.005 * breath;
      out.squash = 1 + 0.012 * breath;
      out.headRoll = 0.08 * Math.sin(t * 0.5);
      out.headPitch = 0.05;
      break;
    }
    case 'dance': {
      // Side to side on the beat: hips lead, arms roll across, a small hop on every step.
      idleInto(out, t, ctx.reduced);
      const k = ctx.reduced ? 0.45 : 1;
      const env = clamp01(a / 0.25) * (1 - clamp01((a - (animDuration('dance') - 0.35)) / 0.35));
      const beat = a * 6.6;
      const side = Math.sin(beat);
      const step = Math.abs(Math.cos(beat));
      out.sway = out.sway * (1 - env) + 0.03 * side * env;
      out.hipRoll = out.hipRoll * (1 - env) - 0.14 * side * env * k;
      out.twist = 0.3 * side * env * k;
      out.rootY = 0.035 * step * env * k;
      out.squash = 1 - 0.03 * (1 - step) * env * k;
      out.headRoll = out.headRoll * (1 - env) + 0.16 * side * env * k;
      out.armLZ = 0.16 + (0.5 + 0.75 * Math.max(0, side)) * env;
      out.armRZ = -0.16 - (0.5 + 0.75 * Math.max(0, -side)) * env;
      out.armLX = -0.5 * env;
      out.armRX = -0.5 * env;
      out.elbowL = -0.16 - 1.25 * env;
      out.elbowR = -0.16 - 1.25 * env;
      out.kneeL = out.kneeL * (1 - env) + 0.5 * Math.max(0, -side) * env;
      out.kneeR = out.kneeR * (1 - env) + 0.5 * Math.max(0, side) * env;
      out.legLX = out.legLX * (1 - env) - 0.28 * Math.max(0, -side) * env;
      out.legRX = out.legRX * (1 - env) - 0.28 * Math.max(0, side) * env;
      out.mouth = 0.75 * env;
      out.squint = 0.8 * env;
      out.flutter = 0.1 + 0.6 * env;
      break;
    }
    case 'clap': {
      idleInto(out, t, ctx.reduced);
      const env = clamp01(a / 0.2) * (1 - clamp01((a - (animDuration('clap') - 0.3)) / 0.3));
      const open = 0.5 + 0.5 * Math.cos(a * (ctx.reduced ? 10 : 19));
      out.armLX = -0.95 * env;
      out.armRX = -0.95 * env;
      out.armLZ = 0.16 + (0.2 * open - 0.12) * env;
      out.armRZ = -0.16 - (0.2 * open - 0.12) * env;
      out.elbowL = -0.16 - 0.75 * env;
      out.elbowR = -0.16 - 0.75 * env;
      out.elbowIn = 0.06 + (0.75 - 0.45 * open) * env;
      out.headRoll += 0.08 * Math.sin(a * 5) * env;
      out.mouth = 0.8 * env;
      out.squint = 0.7 * env;
      break;
    }
    case 'bow': {
      idleInto(out, t, ctx.reduced);
      const dip = easeInOut(clamp01(a / 0.45)) * (1 - easeInOut(clamp01((a - 1.05) / 0.5)));
      out.lean = 0.62 * dip;
      out.headPitch = 0.3 * dip;
      out.headYaw *= 1 - dip;
      // One arm across the waist, the other held out behind.
      out.armRX = -0.7 * dip;
      out.elbowR = -0.16 - 1.3 * dip;
      out.elbowIn = 0.06 + 0.85 * dip;
      out.armLX = 0.75 * dip;
      out.armLZ = 0.16 + 0.35 * dip;
      out.kneeL = 0.22 * dip;
      out.legLX = -0.12 * dip;
      out.squint = 0.7 * dip;
      out.mouth = 0.2 * dip;
      break;
    }
    case 'talk': {
      idleInto(out, t, ctx.reduced);
      out.headPitch = 0.07 * Math.sin(a * 6.5);
      out.mouth = 0.5 + 0.5 * Math.sin(a * 15);
      out.armRX = -0.35 + 0.18 * Math.sin(a * 3);
      out.armRZ = -0.3;
      out.elbowR = -0.9 - 0.25 * Math.sin(a * 3 + 0.8);
      break;
    }
    default:
      idleInto(out, t, ctx.reduced);
  }
  return out;
}

/**
 * Ease `cur` toward `target` with a frame-rate independent factor. Limb swings use a faster rate so walk
 * cycles keep their amplitude, everything else settles smoothly between animations.
 */
export function blendPose(cur: Pose, target: Pose, dt: number, allowSpin: boolean): void {
  const kSlow = 1 - Math.exp(-dt * 10);
  const kFast = 1 - Math.exp(-dt * 22);
  if (!allowSpin && Math.abs(cur.rootYaw) > Math.PI) {
    cur.rootYaw -= Math.PI * 2 * Math.round(cur.rootYaw / (Math.PI * 2));
  }
  for (const k of POSE_KEYS) {
    const fast = k === 'legLX' || k === 'legRX' || k === 'armLX' || k === 'armRX' || k === 'armLZ' || k === 'armRZ' || k === 'rootY' || k === 'rootYaw' || k === 'mouth' || k === 'kneeL' || k === 'kneeR' || k === 'elbowL' || k === 'elbowR' || k === 'elbowIn' || k === 'wave' || k === 'bob' || k === 'sway' || k === 'twist';
    cur[k] += (target[k] - cur[k]) * (fast ? kFast : kSlow);
  }
}

/** Blink amount (0 open .. 1 closed) for a blink that started `since` seconds ago. */
export function blinkAmount(since: number): number {
  const d = 0.16;
  if (since < 0 || since > d) return 0;
  return Math.sin((since / d) * Math.PI);
}
