/**
 * A villager in the scene: a thin React wrapper around `VillagerRig` (two draw calls: body + drawn face).
 * Everything that moves is driven in the frame loop from a mutable `controller` (or the `anim` prop) through refs:
 * no React commits, no per-frame allocations. Far-away villagers pose at a reduced rate.
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { VillagerDef } from '../../core/types';
import { getSettings } from '../../core/settings';
import { hashString } from '../../core/rng';
import { MANNERS, REST, animLength, blendPose, blinkEyes, strideRate, targetPose, type AnimCtx, type VPose, type VillagerAnim } from './anim';
import { blueprint, type Design } from './blueprint';
import { designFor } from './designs';
import type { Extra } from './extras';
import { VillagerRig } from './rig';

/** Mutable animation source, read every frame. Only `anim` and `hop` are required. */
export interface VillagerController {
  anim: VillagerAnim;
  /** Seconds remaining of a hop (counted down by the owner). */
  hop: number;
  /** Ground speed in m/s; the walk cycle advances with the distance actually covered. */
  speed?: number;
  /** Where the head looks, relative to the body (radians). */
  lookYaw?: number;
  lookPitch?: number;
  /** Friendship tier 0..3: warmer greetings. */
  warmth?: number;
  /** Distance to the camera's subject in metres: far villagers pose less often. */
  distance?: number;
  /** Height of the seat when sitting. */
  seat?: number;
}

export interface VillagerModelProps {
  def: VillagerDef;
  anim?: VillagerAnim;
  controller?: VillagerController;
  /** Draw a soft blob shadow under the feet. */
  shadow?: boolean;
  /** Birthday: a striped party hat replaces the usual hat for the day. */
  party?: boolean;
  /** Extra things worn on top of the villager's own design (a traveler's pack). */
  extras?: readonly Extra[];
}

const HOP_SECONDS = 0.6;
/** Beyond these distances the pose is refreshed every 2nd / 4th frame. */
const LOD_NEAR = 14;
const LOD_FAR = 26;

interface Live {
  pose: VPose;
  target: VPose;
  ctx: AnimCtx;
  anim: VillagerAnim;
  animTime: number;
  phase: number;
  localHop: number;
  blinkAt: number;
  blinkNext: number;
  skip: number;
  owed: number;
  primed: boolean;
}

export const VillagerModel = memo(function VillagerModel({ def, anim = 'idle', controller, shadow = true, party = false, extras }: VillagerModelProps) {
  const rig = useMemo(() => new VillagerRig({ stage: 'world', shadow }), [shadow]);
  const design = useMemo<Design>(() => {
    const d = designFor(def);
    return extras && extras.length > 0 ? { ...d, extras: [...(d.extras ?? []), ...extras] } : d;
  }, [def, extras]);

  const live = useRef<Live | null>(null);
  if (!live.current) {
    const offset = (hashString(def.id) % 1000) / 160;
    live.current = {
      pose: { ...REST },
      target: { ...REST },
      ctx: { time: offset, animTime: 0, phase: offset, manner: MANNERS[def.personality] ?? MANNERS.cheerful, reduced: false, warmth: 0, hop: 0, lookYaw: 0, lookPitch: 0 },
      anim: 'idle',
      animTime: 0,
      phase: offset,
      localHop: 0,
      blinkAt: -1,
      blinkNext: 1.5 + (offset % 3),
      skip: 0,
      owed: 0,
      primed: false
    };
  }

  useEffect(() => {
    rig.build(blueprint(def, design, { party }));
    const l = live.current;
    if (l) {
      l.ctx.manner = MANNERS[def.personality] ?? MANNERS.cheerful;
      l.primed = false;
    }
  }, [rig, def, design, party]);
  useEffect(() => () => rig.dispose(), [rig]);

  useFrame((_, delta) => {
    const l = live.current;
    if (!l || !rig.frame) return;
    const dtRaw = Math.min(delta, 0.1);
    // Far away, pose less often (the time owed is carried so nothing slows down).
    const dist = controller?.distance ?? 0;
    const every = dist > LOD_FAR ? 4 : dist > LOD_NEAR ? 2 : 1;
    l.owed += dtRaw;
    if (l.primed && ++l.skip < every) return;
    l.skip = 0;
    const dt = Math.min(l.owed, 0.25);
    l.owed = 0;

    const c = l.ctx;
    const mode: VillagerAnim = controller ? controller.anim : anim;
    if (mode !== l.anim) {
      l.anim = mode;
      l.animTime = 0;
    }
    l.animTime += dt;
    // A one-shot played from the `anim` prop loops with a breath between.
    if (!controller && l.animTime > animLength(mode, c.warmth) + 0.6) l.animTime = 0;
    c.time += dt;
    c.animTime = l.animTime;
    c.reduced = getSettings().reducedMotion;
    c.warmth = controller?.warmth ?? 0;
    c.lookYaw = controller?.lookYaw ?? 0;
    c.lookPitch = controller?.lookPitch ?? 0;

    // The walk cycle follows the ground covered, so feet never slide.
    if (mode === 'walk') {
      const speed = controller?.speed ?? 1.05;
      l.phase += speed * dt * strideRate(rig.frame.hipY * rig.root.scale.x);
    }
    c.phase = l.phase;

    if (controller) c.hop = controller.hop > 0 ? 1 - controller.hop / HOP_SECONDS : 0;
    else if (mode === 'hop') {
      l.localHop = (l.localHop + dt) % 0.9;
      c.hop = Math.min(1, l.localHop / HOP_SECONDS);
    } else c.hop = 0;
    if (c.reduced) c.hop = 0;

    targetPose(mode, c, l.target);
    if (mode === 'sit' && controller?.seat) l.target.seat = controller.seat;
    if (l.primed) blendPose(l.pose, l.target, dt);
    else {
      Object.assign(l.pose, l.target);
      l.primed = true;
    }
    rig.applyPose(l.pose);

    // Blinks are laid over whatever the eyes are doing.
    if (c.time > l.blinkNext) {
      l.blinkAt = c.time;
      const gap = c.manner.blink;
      l.blinkNext = c.time + gap * (0.6 + ((c.time * 7.31) % 1) * 0.9);
    }
    rig.setFace(blinkEyes(l.pose.eyes, c.time - l.blinkAt), l.pose.mouth);
  });

  return <primitive object={rig.root} />;
});

export type { VillagerAnim };
