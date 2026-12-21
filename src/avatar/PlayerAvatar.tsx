/**
 * The player's avatar in the world (r3f). OWNER: avatar.
 * World moves/rotates the parent group; this component only animates: locomotion from `playerRuntime`,
 * cheers on completions/level ups/goals, waves when a conversation starts, sits after a long idle.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type * as THREE from 'three';
import { bus } from '../core/events';
import { toonMaterial } from '../core/three/toon';
import type { AvatarAnim } from '../core/types';
import { playerRuntime } from '../world';
import { animDuration } from './anim';
import { Avatar, type AvatarController } from './Avatar';
import { G } from './geo';
import { useAvatar } from './store';

/** Seconds of standing still before the player sits down for a rest. */
export const SIT_AFTER_S = 25;

interface OneShot {
  anim: AvatarAnim;
  intensity: number;
  until: number;
}

/** Decide the player's animation from runtime state. Pure (unit tested). */
export function choosePlayerAnim(
  t: number,
  moving: boolean,
  running: boolean,
  oneShot: OneShot | null,
  idleSince: number
): AvatarAnim {
  if (oneShot && t < oneShot.until && !(moving && oneShot.anim === 'wave')) return oneShot.anim;
  if (moving) return running ? 'run' : 'walk';
  if (t - idleSince > SIT_AFTER_S) return 'sit';
  return 'idle';
}

export function PlayerAvatar() {
  const look = useAvatar((s) => s.look);
  const equipped = useAvatar((s) => s.equipped);
  const controller = useRef<AvatarController>({ anim: 'idle', intensity: 1, token: 0 }).current;
  const shadow = useRef<THREE.Mesh>(null);
  const st = useRef({
    pending: null as { anim: AvatarAnim; intensity: number } | null,
    oneShot: null as OneShot | null,
    idleSince: 0
  });

  useEffect(() => {
    const request = (anim: AvatarAnim, intensity: number) => {
      const cur = st.current.pending;
      // Several events in one tick (task + level up + goal) merge into the biggest cheer.
      if (cur && cur.anim === 'cheer' && anim !== 'cheer') return;
      st.current.pending = { anim, intensity: cur && cur.anim === anim ? Math.max(cur.intensity, intensity) : intensity };
    };
    const offs = [
      bus.on('task:completed', ({ task }) => request('cheer', task.size === 'L' ? 2 : task.size === 'M' ? 1.3 : 1)),
      bus.on('goal:completed', () => request('cheer', 2.5)),
      bus.on('level:up', () => request('cheer', 2)),
      bus.on('villager:talkStart', () => request('wave', 1))
    ];
    return () => offs.forEach((off) => off());
  }, []);

  useFrame((state) => {
    const s = st.current;
    const t = state.clock.elapsedTime;
    if (s.pending) {
      const { anim, intensity } = s.pending;
      s.pending = null;
      const active = s.oneShot && t < s.oneShot.until && s.oneShot.anim === anim;
      const strength = active && s.oneShot ? Math.max(s.oneShot.intensity, intensity) : intensity;
      s.oneShot = { anim, intensity: strength, until: t + animDuration(anim, strength) };
      controller.intensity = strength;
      controller.token += 1;
    }
    const moving = playerRuntime.moving;
    if (moving || controller.anim === 'cheer' || controller.anim === 'wave') s.idleSince = t;
    const next = choosePlayerAnim(t, moving, playerRuntime.running, s.oneShot, s.idleSince);
    if (next !== controller.anim) controller.anim = next;
    if (shadow.current) {
      // Blob shadow shrinks while the avatar is airborne during a cheer.
      const air = controller.anim === 'cheer' && s.oneShot ? Math.max(0, Math.sin(Math.PI * Math.min(1, (t - (s.oneShot.until - animDuration('cheer', s.oneShot.intensity))) / 0.7))) : 0;
      const k = 1 - air * 0.3;
      shadow.current.scale.set(k, 1, k);
    }
  });

  return (
    <group>
      <mesh ref={shadow} geometry={G.cyl(0.26, 0.26, 0.004, 20)} material={toonMaterial('#3a3046', { opacity: 0.2 })} position={[0, 0.012, 0]} renderOrder={1} />
      <Avatar look={look} equipped={equipped} anim="idle" controller={controller} />
    </group>
  );
}
