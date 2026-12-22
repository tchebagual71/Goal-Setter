/**
 * The player's avatar in the world (r3f). OWNER: avatar.
 * World moves/rotates the parent group; this component only animates: locomotion from `playerRuntime`,
 * cheers on completions/level ups/goals, waves when a conversation starts, sits after a long idle.
 * Tapping the avatar (or pressing F) opens the emote wheel.
 */
import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { bus } from '../core/events';
import { toonMaterial } from '../core/three/toon';
import { inputState } from '../core/input';
import { lazyComponent } from '../core/lazy';
import { useUI } from '../core/ui-store';
import { heightAt, playerRuntime, useWorld } from '../world';
import { animDuration, type AvatarMotion } from './anim';
import { Avatar, type AvatarController } from './Avatar';
import { motionOf, onPlayerEmote, useEmoteWheel } from './emotes';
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

/** Loads on first use (and when idle), like the rest of the avatar's DOM. */
const EmoteWheel = lazyComponent(() => import('./EmoteWheel').then((m) => m.EmoteWheel));

/** Tap target: a slim capsule around the body, so taps on the ground beside the player still walk there. */
const hitGeo = new THREE.CylinderGeometry(0.27, 0.27, 1.2, 8).translate(0, 0.6, 0);

/** The wheel opens only while the world itself is being played. */
const canEmote = (): boolean => !inputState.blocked && !inputState.typing && !useUI.getState().decorating;

/** The world canvas is hidden from assistive technology, so the wheel's buttons live in the interface layer. */
const uiLayer = {
  get current(): HTMLElement {
    return document.querySelector<HTMLElement>('.ui-root') ?? document.body;
  }
};

/** Steps (dock edge, stairs) are not slopes. */
const clampSlope = (g: number): number => (Math.abs(g) > 0.8 ? 0 : g);

interface OneShot {
  anim: AvatarMotion;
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
): AvatarMotion {
  // Only a cheer carries on while walking; any other gesture stops at the first step.
  if (oneShot && t < oneShot.until && !(moving && oneShot.anim !== 'cheer')) return oneShot.anim;
  if (moving) return running ? 'run' : 'walk';
  if (t - idleSince > SIT_AFTER_S) return 'sit';
  return 'idle';
}

export function PlayerAvatar() {
  const look = useAvatar((s) => s.look);
  const equipped = useAvatar((s) => s.equipped);
  const dyes = useAvatar((s) => s.dyes);
  const controller = useRef<AvatarController>({ anim: 'idle', intensity: 1, token: 0, lookYaw: 0, pace: 1 }).current;
  const wheelOpen = useEmoteWheel((s) => s.open);
  const shadow = useRef<THREE.Mesh>(null);
  const st = useRef({
    pending: null as { anim: AvatarMotion; intensity: number } | null,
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
    const request = (anim: AvatarMotion, intensity: number) => {
      const cur = st.current.pending;
      // Several events in one tick (task + level up + goal) merge into the biggest cheer.
      if (cur && cur.anim === 'cheer' && anim !== 'cheer') return;
      st.current.pending = { anim, intensity: cur && cur.anim === anim ? Math.max(cur.intensity, intensity) : intensity };
    };
    const offs = [
      bus.on('task:completed', ({ task }) => request('cheer', task.size === 'L' ? 2 : task.size === 'M' ? 1.3 : 1)),
      bus.on('goal:completed', () => request('cheer', 2.5)),
      bus.on('level:up', () => request('cheer', 2)),
      bus.on('villager:talkStart', () => {
        useEmoteWheel.getState().setOpen(false);
        request('wave', 1);
      }),
      bus.on('celebration:start', () => useEmoteWheel.getState().setOpen(false)),
      bus.on('ui:panelOpened', () => useEmoteWheel.getState().setOpen(false)),
      onPlayerEmote((kind) => request(motionOf(kind), 1))
    ];
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'f' || e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !canEmote()) return;
      e.preventDefault();
      const w = useEmoteWheel.getState();
      w.setOpen(!w.open);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      offs.forEach((off) => off());
      window.removeEventListener('keydown', onKey);
      useEmoteWheel.getState().setOpen(false);
    };
  }, []);

  const onTap = (e: ThreeEvent<MouseEvent>) => {
    if (!canEmote() || e.delta > 10) return;
    e.stopPropagation();
    bus.emit('ui:sfx', { name: 'tap' });
    useEmoteWheel.getState().setOpen(true);
  };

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
    if (moving && wheelOpen) useEmoteWheel.getState().setOpen(false);
    // Walking off ends a gesture for good: a player who sat down stays up after a stroll.
    if (moving && s.oneShot && s.oneShot.anim !== 'cheer') s.oneShot = null;
    if (moving || (s.oneShot && t < s.oneShot.until)) s.idleSince = t;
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
      <mesh geometry={hitGeo} material={toonMaterial('#ffffff', { opacity: 0 })} visible={false} onClick={onTap} />
      {wheelOpen && (
        <Html position={[0, 0.62, 0]} center zIndexRange={[1, 0]} portal={uiLayer} pointerEvents="none">
          <EmoteWheel />
        </Html>
      )}
    </group>
  );
}
