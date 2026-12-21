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
  flutter: 0.1
};

export const POSE_KEYS = Object.keys(REST_POSE) as (keyof Pose)[];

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
export function animDuration(anim: AvatarAnim, intensity = 1): number {
  if (anim === 'cheer') return intensity >= 2 ? 1.7 : 1.2;
  if (anim === 'wave') return 1.6;
  return Infinity;
}

/** Locomotion phase speed in radians per second. */
export function phaseSpeed(anim: AvatarAnim): number {
  return anim === 'run' ? 15 : anim === 'walk' ? 9.5 : 0;
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeInOut = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

function idleInto(p: Pose, t: number): void {
  const breath = Math.sin(t * 2.2);
  p.bob = 0.006 * breath;
  p.squash = 1 + 0.014 * breath;
  p.armLZ = 0.16 + 0.03 * breath;
  p.armRZ = -0.16 - 0.03 * breath;
  p.headRoll = 0.045 * Math.sin(t * 0.7);
  p.headYaw = 0.08 * Math.sin(t * 0.31);
}

/** Hop curve: 0 → 1 → 0 over [start, start+len] with a gentle landing. */
function hop(t: number, start: number, len: number): number {
  const u = (t - start) / len;
  if (u <= 0 || u >= 1) return 0;
  return Math.sin(Math.PI * u);
}

/** Write the target pose for `anim` into `out` (reuses the object to avoid per-frame allocation). */
export function targetPose(anim: AvatarAnim, ctx: AnimContext, out: Pose): Pose {
  Object.assign(out, REST_POSE);
  const { time: t, animTime: a, phase } = ctx;
  switch (anim) {
    case 'idle':
      idleInto(out, t);
      break;
    case 'walk': {
      const s = Math.sin(phase);
      out.legLX = 0.6 * s;
      out.legRX = -0.6 * s;
      out.armLX = -0.5 * s;
      out.armRX = 0.5 * s;
      out.armLZ = 0.2;
      out.armRZ = -0.2;
      out.bob = 0.024 * Math.abs(Math.cos(phase));
      out.lean = 0.07;
      out.headPitch = -0.03;
      out.headRoll = 0.04 * s;
      out.flutter = 0.45;
      break;
    }
    case 'run': {
      const s = Math.sin(phase);
      out.legLX = 0.95 * s;
      out.legRX = -0.95 * s;
      out.armLX = -0.85 * s - 0.25;
      out.armRX = 0.85 * s - 0.25;
      out.armLZ = 0.32;
      out.armRZ = -0.32;
      out.bob = 0.045 * Math.abs(Math.cos(phase));
      out.squash = 1 - 0.03 * Math.abs(Math.sin(phase));
      out.lean = 0.24;
      out.headPitch = -0.14;
      out.mouth = 0.3;
      out.flutter = 1;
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
      out.legLX = -0.25 * jump;
      out.legRX = 0.15 * jump;
      out.headPitch = -0.22 * raise;
      out.mouth = raise;
      out.squint = raise;
      out.flutter = 1;
      if (big && !ctx.reduced) out.rootYaw = Math.PI * 2 * easeInOut(clamp01((a - 0.1) / (dur - 0.3)));
      break;
    }
    case 'wave': {
      idleInto(out, t);
      const dur = animDuration('wave');
      const raise = clamp01(a / 0.2) * (1 - clamp01((a - (dur - 0.3)) / 0.3));
      out.armRZ = -0.16 - (2.35 + 0.35 * Math.sin(a * 11) - 0.16) * raise;
      out.armRX = -0.25 * raise;
      out.headRoll = 0.14 * raise;
      out.mouth = 0.65 * raise;
      out.squint = 0.4 * raise;
      break;
    }
    case 'sit': {
      const breath = Math.sin(t * 1.8);
      out.rootY = -0.215;
      out.legLX = -1.45;
      out.legRX = -1.4;
      out.armLX = -0.45;
      out.armRX = -0.45;
      out.armLZ = 0.28;
      out.armRZ = -0.28;
      out.lean = -0.06;
      out.bob = 0.005 * breath;
      out.squash = 1 + 0.012 * breath;
      out.headRoll = 0.08 * Math.sin(t * 0.5);
      out.headPitch = 0.05;
      break;
    }
    case 'talk': {
      idleInto(out, t);
      out.headPitch = 0.07 * Math.sin(a * 6.5);
      out.mouth = 0.5 + 0.5 * Math.sin(a * 15);
      out.armRX = -0.3 + 0.15 * Math.sin(a * 3);
      out.armRZ = -0.3;
      break;
    }
    default:
      idleInto(out, t);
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
    const fast = k === 'legLX' || k === 'legRX' || k === 'armLX' || k === 'armRX' || k === 'armLZ' || k === 'armRZ' || k === 'rootY' || k === 'rootYaw' || k === 'mouth';
    cur[k] += (target[k] - cur[k]) * (fast ? kFast : kSlow);
  }
}

/** Blink amount (0 open .. 1 closed) for a blink that started `since` seconds ago. */
export function blinkAmount(since: number): number {
  const d = 0.13;
  if (since < 0 || since > d) return 0;
  return Math.sin((since / d) * Math.PI);
}
