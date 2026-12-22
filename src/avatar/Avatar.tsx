/**
 * The avatar in a scene (r3f). OWNER: avatar. A thin wrapper around AvatarRig: React only re-renders when the look or
 * outfit changes; everything that moves is written straight to bones in one useFrame.
 */
import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { getSettings } from '../core/settings';
import type { AvatarAnim, AvatarLook, EquippedOutfit } from '../core/types';
import { animDuration, blendPose, blinkAmount, phaseSpeed, REST_POSE, targetPose, type AvatarMotion, type Pose } from './anim';
import { EYES, MOUTH } from './face';
import { AvatarRig, type Stage } from './rig';
import type { Dyes } from './wear';

/** Mutable animation driver (read every frame; never put this in React state). */
export interface AvatarController {
  anim: AvatarMotion;
  /** 1 = normal; >= 2 = big celebration. */
  intensity: number;
  /** Bump to restart the current one-shot animation. */
  token: number;
  /** Where the head looks relative to the body, radians (turning towards movement). */
  lookYaw?: number;
  /** Actual ground speed over the gait's nominal speed, so feet do not skate. Default 1. */
  pace?: number;
}

export interface AvatarProps {
  look: AvatarLook;
  equipped: EquippedOutfit;
  /** Dye colours by item id. */
  dyes?: Dyes;
  anim: AvatarAnim;
  scale?: number;
  /** Optional per-frame driver; overrides `anim` when given. */
  controller?: AvatarController;
  castShadow?: boolean;
  /** 'studio' for previews (always daytime shading). Default 'world'. */
  stage?: Stage;
  /** Pixels per expression in the face texture. */
  faceRes?: number;
}

/** Drawn eyes for a pose. Pure (unit tested). */
export function eyesFor(p: Pick<Pose, 'squint'>, blink: number): number {
  return p.squint > 0.5 ? EYES.happy : blink > 0.7 ? EYES.closed : blink > 0.2 ? EYES.half : EYES.open;
}
/** Drawn mouth for a pose. Pure (unit tested). */
export function mouthFor(p: Pick<Pose, 'mouth'>, talking: boolean): number {
  if (talking) return p.mouth > 0.68 ? MOUTH.wide : p.mouth > 0.34 ? MOUTH.talk : MOUTH.rest;
  return p.mouth > 0.5 ? MOUTH.wide : MOUTH.rest;
}

export const Avatar = memo(function Avatar({ look, equipped, dyes, anim, scale = 1, controller, castShadow = false, stage = 'world', faceRes }: AvatarProps) {
  const rig = useMemo(() => new AvatarRig({ stage, castShadow, faceRes }), [stage, castShadow, faceRes]);
  useLayoutEffect(() => {
    rig.dress(look, equipped, dyes);
  }, [rig, look, equipped, dyes]);
  useEffect(() => () => rig.dispose(), [rig]);

  const st = useRef({
    pose: { ...REST_POSE } as Pose,
    target: { ...REST_POSE } as Pose,
    anim: anim as AvatarMotion,
    token: -1,
    startedAt: 0,
    phase: 0,
    lookYaw: 0,
    ctx: { time: 0, animTime: 0, phase: 0, intensity: 1, reduced: false },
    nextBlink: 1.5 + Math.random() * 2,
    blinkAt: -10
  });

  useFrame((state, rawDt) => {
    const s = st.current;
    const dt = Math.min(rawDt, 0.1);
    const t = state.clock.elapsedTime;
    const wanted = controller ? controller.anim : anim;
    const token = controller ? controller.token : 0;
    const intensity = controller ? controller.intensity : 1;
    if (wanted !== s.anim || token !== s.token) {
      s.anim = wanted;
      s.token = token;
      s.startedAt = t;
    }
    const animTime = t - s.startedAt;
    s.phase += phaseSpeed(s.anim) * (controller?.pace ?? 1) * dt;
    s.ctx.time = t;
    s.ctx.animTime = animTime;
    s.ctx.phase = s.phase;
    s.ctx.intensity = intensity;
    s.ctx.reduced = getSettings().reducedMotion;
    targetPose(s.anim, s.ctx, s.target);
    s.lookYaw += ((controller?.lookYaw ?? 0) - s.lookYaw) * (1 - Math.exp(-dt * 9));
    s.target.headYaw += s.lookYaw;
    blendPose(s.pose, s.target, dt, s.anim === 'cheer' && animTime < animDuration('cheer', intensity));
    rig.applyPose(s.pose, t, dt);

    if (t >= s.nextBlink) {
      s.blinkAt = t;
      // Now and then a quick double blink.
      s.nextBlink = t + (Math.random() < 0.18 ? 0.28 : 2.2 + Math.random() * 3.3);
    }
    const p = s.pose;
    const blink = blinkAmount(t - s.blinkAt);
    const talking = s.anim === 'talk';
    rig.setFace(eyesFor(p, blink), mouthFor(p, talking));
  });

  return (
    <group scale={scale}>
      <primitive object={rig.root} />
    </group>
  );
});
