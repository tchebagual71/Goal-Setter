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
import { heightAt, playerRuntime, useWorld } from '../world';
import { animDuration } from './anim';
import { Avatar, type AvatarController } from './Avatar';
import { G } from './geo';
import { useAvatar } from './store';

/** Seconds of standing still before the player sits down for a rest. */
export const SIT_AFTER_S = 25;

/** Ground speed (m/s) at which the authored walk and run cycles keep the feet from sliding. */
const WALK_CYCLE_SPEED = 4;
const RUN_CYCLE_SPEED = 7;

/** Blob shadow radius and its height off the ground. */
const SHADOW_R = 0.26;
const SHADOW_Y = 0.018;

/** Steps (dock edge, stairs) are not slopes. */
const clampSlope = (g: number): number => (Math.abs(g) > 0.8 ? 0 : g);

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
  const dyes = useAvatar((s) => s.dyes);
  const controller = useRef<AvatarController>({ anim: 'idle', intensity: 1, token: 0, lookYaw: 0, pace: 1 }).current;
  const shadow = useRef<THREE.Mesh>(null);
  const st = useRef({
    pending: null as { anim: AvatarAnim; intensity: number } | null,
    oneShot: null as OneShot | null,
    idleSince: 0,
    facing: playerRuntime.facing,
    x: playerRuntime.x,
    z: playerRuntime.z,
    speed: 0,
    turn: 0,
    tiltFor: NaN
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

  useFrame((state, rawDt) => {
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
    // The head leads a turn: it looks where the body is about to face, then settles.
    const dt = Math.max(1 / 240, Math.min(0.1, rawDt));
    const d = playerRuntime.facing - s.facing;
    s.facing = playerRuntime.facing;
    s.turn += (Math.atan2(Math.sin(d), Math.cos(d)) / dt - s.turn) * Math.min(1, dt * 10);
    controller.lookYaw = Math.max(-0.6, Math.min(0.6, s.turn * 0.09));
    // Steps match the ground actually covered (an analog stick can walk slowly).
    const step = Math.hypot(playerRuntime.x - s.x, playerRuntime.z - s.z) / dt;
    s.x = playerRuntime.x;
    s.z = playerRuntime.z;
    s.speed += (Math.min(step, RUN_CYCLE_SPEED * 1.2) - s.speed) * Math.min(1, dt * 8);
    controller.pace = moving ? Math.max(0.45, Math.min(1.15, s.speed / (next === 'run' ? RUN_CYCLE_SPEED : WALK_CYCLE_SPEED))) : 1;
    if (shadow.current) {
      // Blob shadow shrinks while the avatar is airborne during a cheer.
      const air = controller.anim === 'cheer' && s.oneShot ? Math.max(0, Math.sin(Math.PI * Math.min(1, (t - (s.oneShot.until - animDuration('cheer', s.oneShot.intensity))) / 0.7))) : 0;
      const k = 1 - air * 0.3;
      shadow.current.scale.set(k, 1, k);
      // Lie flat on slopes: tilt by the ground's gradient, turned into the player's own frame.
      if (step > 0 || s.tiltFor !== playerRuntime.facing) {
        s.tiltFor = playerRuntime.facing;
        const w = useWorld.getState();
        let gx = 0;
        let gz = 0;
        let bump = 0;
        if (w.location !== 'home') {
          const { x, z } = playerRuntime;
          const r = SHADOW_R;
          const at = heightAt(w.currentIsland, x, z);
          const e = heightAt(w.currentIsland, x + r, z);
          const o = heightAt(w.currentIsland, x - r, z);
          const f = heightAt(w.currentIsland, x, z + r);
          const b = heightAt(w.currentIsland, x, z - r);
          gx = clampSlope((e - o) / (2 * r));
          gz = clampSlope((f - b) / (2 * r));
          // In a dip the rim of the ground is higher than its middle: ride above it.
          bump = Math.max(0, Math.min(0.05, Math.max((e + o) / 2, (f + b) / 2) - at));
        }
        shadow.current.position.y = SHADOW_Y + bump;
        const c = Math.cos(playerRuntime.facing);
        const n = Math.sin(playerRuntime.facing);
        shadow.current.rotation.set(-Math.atan(gx * n + gz * c), 0, Math.atan(gx * c - gz * n));
      }
    }
  });

  return (
    <group>
      <mesh ref={shadow} geometry={G.cyl(SHADOW_R, SHADOW_R, 0.004, 20)} material={toonMaterial('#3a3046', { opacity: 0.2 })} position={[0, SHADOW_Y, 0]} renderOrder={1} />
      <Avatar look={look} equipped={equipped} dyes={dyes} anim="idle" controller={controller} />
    </group>
  );
}
