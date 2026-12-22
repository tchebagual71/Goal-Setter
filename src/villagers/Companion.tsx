/**
 * r3f: the earned companion following the player. Two draw calls (body + blob shadow); all motion is in the frame
 * loop through refs. It hops (or drifts) after the player, rests beside them, and does a happy spin whenever a
 * real task is finished. Nothing about it can be lost: see the rules in progression/companion.ts.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { onPlayerEmote } from '../avatar';
import { bus } from '../core/events';
import { getSettings } from '../core/settings';
import { blobGeometry, noRaycast, shadowMaterial } from '../core/three/decals';
import { companionDef, followingCompanion, progressOf, useProgress } from '../progression';
import { heightAt, isWalkable, playerRuntime, useWorld } from '../world';
import { companionGeometry, floats } from './model/companion';
import { bodyMaterial } from './model/rig';

/** Where the companion likes to be: a step behind the player's left shoulder, then other spots around them. */
const PLACES: readonly (readonly [back: number, side: number])[] = [[0.75, 0.5], [0.75, -0.5], [0, 0.8], [0, -0.8], [-0.7, 0.45], [-0.7, -0.45]];
const SNAP_DISTANCE = 9;
/** Drawn a little larger than modelled, so it reads at the far zoom. */
const SIZE = 1.2;

/** Position of the companion right now (for tests and tooling); null when nobody follows. */
export const companionRuntime: { id: string | null; x: number; z: number } = { id: null, x: 0, z: 0 };

export function Companion() {
  const id = useProgress((s) => followingCompanion(s.companion, progressOf(s.home.tasksBest, s.companion)));
  const island = useWorld((s) => s.currentIsland);
  const indoors = useWorld((s) => s.location === 'home');
  const def = id ? companionDef(id) : null;
  const geo = useMemo(() => (def ? companionGeometry(def) : null), [def]);
  const body = useRef<THREE.Mesh>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const live = useRef({ x: 0, z: 0, placed: false, facing: 0, phase: 0, joy: 0, t: 0, speed: 0 });

  // A finished task: a spin and a big hop. It also joins in when the player cheers or dances.
  useEffect(() => {
    const joy = () => {
      live.current.joy = 1;
    };
    const offs = [
      bus.on('task:completed', joy),
      onPlayerEmote((kind) => {
        if (kind === 'cheer' || kind === 'dance') joy();
      })
    ];
    return () => offs.forEach((off) => off());
  }, []);
  useEffect(() => {
    live.current.placed = false;
    companionRuntime.id = id;
    return () => {
      companionRuntime.id = null;
    };
  }, [id, island, indoors]);

  useFrame((_, delta) => {
    const m = body.current;
    const sh = shadow.current;
    if (!m || !sh || !id) return;
    const l = live.current;
    const dt = Math.min(delta, 0.1);
    l.t += dt;
    const reduced = getSettings().reducedMotion;
    const f = playerRuntime.facing;
    // The first free place around the player, so it never ends up standing inside them.
    let tx = playerRuntime.x;
    let tz = playerRuntime.z;
    for (const [back, side] of PLACES) {
      const px = playerRuntime.x - Math.sin(f) * back - Math.cos(f) * side;
      const pz = playerRuntime.z - Math.cos(f) * back + Math.sin(f) * side;
      if (!indoors && !isWalkable(island, px, pz)) continue;
      tx = px;
      tz = pz;
      break;
    }
    const dx = tx - l.x;
    const dz = tz - l.z;
    const d = Math.hypot(dx, dz);
    if (!l.placed || d > SNAP_DISTANCE) {
      l.x = tx;
      l.z = tz;
      l.placed = true;
      l.facing = f;
    } else if (d > 0.3 || (l.speed > 0.05 && d > 0.06)) {
      // Catch up faster the further behind it is, never faster than a short dash.
      const speed = Math.min(5.5, 0.6 + d * 2.6);
      const step = Math.min(d, speed * dt);
      l.x += (dx / d) * step;
      l.z += (dz / d) * step;
      l.speed = step / Math.max(dt, 1e-4);
      const want = Math.atan2(dx, dz);
      l.facing += Math.atan2(Math.sin(want - l.facing), Math.cos(want - l.facing)) * Math.min(1, dt * 10);
      l.phase += dt * (6 + l.speed * 2.2);
    } else {
      l.speed = 0;
      // At rest it turns to look at the player.
      const want = Math.atan2(playerRuntime.x - l.x, playerRuntime.z - l.z);
      l.facing += Math.atan2(Math.sin(want - l.facing), Math.cos(want - l.facing)) * Math.min(1, dt * 3);
    }
    companionRuntime.x = l.x;
    companionRuntime.z = l.z;

    const ground = indoors ? 0 : heightAt(island, l.x, l.z);
    const moving = l.speed > 0.05;
    const air = floats(id);
    let y = 0;
    let squash: number;
    if (air) {
      y = 0.32 + (reduced ? 0 : 0.045 * Math.sin(l.t * 2.2));
      squash = 1 + (reduced ? 0 : 0.03 * Math.sin(l.t * 2.2 + 1));
    } else if (moving && !reduced) {
      const hop = Math.abs(Math.sin(l.phase));
      y = hop * 0.11;
      squash = 0.88 + 0.2 * hop;
    } else {
      squash = 1 + (reduced ? 0 : 0.035 * Math.sin(l.t * 2.6));
    }
    let spin = 0;
    if (l.joy > 0) {
      l.joy = Math.max(0, l.joy - dt / 0.9);
      const k = 1 - l.joy;
      if (!reduced) {
        y += Math.sin(Math.PI * k) * 0.34;
        spin = k * Math.PI * 2;
        squash *= 1 + 0.16 * Math.sin(Math.PI * k);
      }
    }
    const wide = 1 / Math.sqrt(squash);
    m.position.set(l.x, ground + y, l.z);
    m.rotation.set(0, l.facing + spin, air || !moving || reduced ? 0 : 0.08 * Math.sin(l.phase));
    m.scale.set(wide * SIZE, squash * SIZE, wide * SIZE);
    const s = 0.17 * (1 - Math.min(0.5, y * 0.9));
    sh.position.set(l.x, ground + 0.012, l.z);
    sh.scale.set(s, 1, s);
  });

  if (!geo || !def) return null;
  return (
    <group name="companion">
      <mesh ref={body} geometry={geo} material={bodyMaterial('world')} raycast={noRaycast} />
      <mesh ref={shadow} geometry={blobGeometry()} material={shadowMaterial()} raycast={noRaycast} renderOrder={1} />
    </group>
  );
}
