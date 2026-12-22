/**
 * In-world juice (r3f): celebration sparkles/stars around the player, rising coins, the slow island
 * sparkle of an afterglow, and small dust puffs at the player's feet while running. Three instanced
 * meshes, so at most three draw calls while something is alive and none when nothing is (an instanced
 * mesh with a count of zero is not drawn). All pooled, all updated in useFrame without React state, and
 * the frame callback returns at once when there is nothing to do.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getSettings } from '../../core/settings';
import { toonMaterial } from '../../core/three/toon';
import { playerRuntime } from '../../world';
import { costEnd, costStart } from '../fx/cost';
import { worldFxRuntime } from './fxRuntime';

const SPARKS = 96;
const COINS = 12;
const DUST = 18;
const SPARK_COLORS = ['#ffd166', '#f7a8c4', '#8fd3c7', '#a7d8f0', '#c3b1e1', '#fff1a8', '#ffb38a'];
/** Afterglow motes per second at strength 1. */
const GLOW_RATE = 16;

const KIND_SPARK = 0;
const KIND_COIN = 1;
const KIND_DUST = 2;

interface P {
  life: number;
  max: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  size: number;
  /** Afterglow mote: drifts up slowly, no gravity, no bounce. */
  float: boolean;
}

function makePool(n: number): P[] {
  return Array.from({ length: n }, () => ({ life: 0, max: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, size: 1, float: false }));
}

function free(pool: P[]): P | null {
  for (let i = 0; i < pool.length; i++) if (pool[i].life >= pool[i].max) return pool[i];
  return null;
}

let sparkGeo: THREE.BufferGeometry | null = null;
let coinGeo: THREE.BufferGeometry | null = null;
let dustGeo: THREE.BufferGeometry | null = null;

function geos() {
  if (!sparkGeo) sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
  if (!coinGeo) {
    coinGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14);
    coinGeo.rotateX(Math.PI / 2);
  }
  if (!dustGeo) dustGeo = new THREE.IcosahedronGeometry(0.12, 0);
  return { sparkGeo, coinGeo, dustGeo };
}

const sparkTint: number[] = SPARK_COLORS.flatMap((hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
});

/** Advance one pool and write its visible particles into the mesh. Returns how many are alive (visible or still waiting). */
function writePool(mesh: THREE.InstancedMesh | null, pool: P[], kind: number, dt: number, floorY: number, reduced: boolean, dummy: THREE.Object3D): number {
  if (!mesh) return 0;
  let count = 0;
  let alive = 0;
  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    if (p.life >= p.max) continue;
    p.life += dt;
    if (p.life >= p.max) continue;
    alive++;
    if (p.life < 0) continue; // staggered start: alive, not drawn yet
    const k = p.life / p.max;
    if (kind === KIND_SPARK) {
      if (!p.float) p.vy -= (reduced ? 0 : 7.5) * dt;
      const drag = 1 - 1.6 * dt;
      p.vx *= drag;
      p.vz *= drag;
    } else if (kind === KIND_COIN) {
      p.vy -= 1.2 * dt;
    } else {
      p.vx *= 1 - 3 * dt;
      p.vz *= 1 - 3 * dt;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    if (kind === KIND_SPARK && !p.float && p.y < floorY + 0.05) {
      p.y = floorY + 0.05;
      p.vy *= -0.35;
    }
    let s: number;
    if (kind === KIND_DUST) s = p.size * (0.6 + k * 0.9) * (1 - k);
    else if (kind === KIND_COIN) s = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1;
    else if (p.float) s = p.size * Math.sin(k * Math.PI);
    else s = p.size * (k < 0.1 ? k / 0.1 : 1 - k * k * k);
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(kind === KIND_SPARK ? p.life * p.spin : 0, p.life * p.spin, 0);
    dummy.scale.setScalar(Math.max(0.001, s));
    dummy.updateMatrix();
    mesh.setMatrixAt(count, dummy.matrix);
    if (kind === KIND_SPARK && mesh.instanceColor) {
      // keep each particle's colour stable as slots compact
      const c = (i % SPARK_COLORS.length) * 3;
      mesh.instanceColor.setXYZ(count, sparkTint[c], sparkTint[c + 1], sparkTint[c + 2]);
    }
    count++;
  }
  if (count > 0 || mesh.count > 0) {
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (kind === KIND_SPARK && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  return alive;
}

export function WorldEffects() {
  const sparkRef = useRef<THREE.InstancedMesh>(null);
  const coinRef = useRef<THREE.InstancedMesh>(null);
  const dustRef = useRef<THREE.InstancedMesh>(null);
  const sparks = useMemo(() => makePool(SPARKS), []);
  const coins = useMemo(() => makePool(COINS), []);
  const dust = useMemo(() => makePool(DUST), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const state = useRef({ dustTimer: 0, alive: 0, glowLeft: 0, glowStrength: 0, glowCarry: 0 });
  const g = geos();
  const mats = useMemo(
    () => ({
      spark: toonMaterial('#ffffff', { emissive: '#fff3c4', emissiveIntensity: 0.55 }),
      coin: toonMaterial('#f2b632', { emissive: '#ffd166', emissiveIntensity: 0.3 }),
      dust: toonMaterial('#efe3cf')
    }),
    []
  );

  useEffect(() => {
    const m = sparkRef.current;
    if (!m) return;
    const c = new THREE.Color();
    for (let i = 0; i < SPARKS; i++) {
      c.set(SPARK_COLORS[i % SPARK_COLORS.length]);
      m.setColorAt(i, c);
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    for (const mesh of [sparkRef.current, coinRef.current, dustRef.current]) {
      if (!mesh) continue;
      mesh.count = 0;
      mesh.frustumCulled = false;
    }
  }, []);

  useFrame((_, rawDt) => {
    const st = state.current;
    const running = playerRuntime.moving && playerRuntime.running;
    // Idle: nothing alive, nothing waiting, nobody running. This is every frame of ordinary play.
    if (st.alive === 0 && st.glowLeft <= 0 && worldFxRuntime.pending.length === 0 && !running) {
      worldFxRuntime.settle = false;
      return;
    }
    const began = costStart();
    if (worldFxRuntime.settle) {
      // a completion was undone: its celebration leaves quietly
      worldFxRuntime.settle = false;
      st.glowLeft = 0;
      for (const list of [sparks, coins]) {
        for (const p of list) {
          if (p.life >= p.max) continue;
          if (p.life < 0) p.life = p.max;
          else p.max = Math.min(p.max, p.life + 0.3);
        }
      }
    }

    // real time down to 4 fps, like the 2D stage (fx/stage.ts); only a longer stall is skipped
    const dt = Math.min(0.25, rawDt);
    const settings = getSettings();
    const reduced = settings.reducedMotion;
    const low = settings.quality === 'low';
    const px = playerRuntime.x;
    const py = playerRuntime.y;
    const pz = playerRuntime.z;

    // spawn celebration bursts
    while (worldFxRuntime.pending.length) {
      const b = worldFxRuntime.pending.shift();
      if (!b) break;
      const n = Math.round((reduced ? 14 : 44) * b.strength * (low ? 0.6 : 1));
      for (let i = 0; i < n; i++) {
        const p = free(sparks);
        if (!p) break;
        const a = Math.random() * Math.PI * 2;
        const sp = reduced ? 0.3 : 1.6 + Math.random() * 2.4 * b.strength;
        p.x = px + Math.cos(a) * 0.3;
        p.z = pz + Math.sin(a) * 0.3;
        p.y = py + 1 + Math.random() * 0.5;
        p.vx = Math.cos(a) * sp;
        p.vz = Math.sin(a) * sp;
        p.vy = reduced ? 0.6 + Math.random() * 0.4 : 3 + Math.random() * 3.5;
        p.spin = (Math.random() - 0.5) * 12;
        p.size = 0.7 + Math.random() * 0.8;
        p.life = -b.delay;
        p.max = 1.1 + Math.random() * 0.9;
        p.float = false;
      }
      if (b.coins && !reduced) {
        const cn = Math.round(6 * b.strength);
        for (let i = 0; i < cn; i++) {
          const p = free(coins);
          if (!p) break;
          const a = (i / cn) * Math.PI * 2;
          p.x = px + Math.cos(a) * 0.6;
          p.z = pz + Math.sin(a) * 0.6;
          p.y = py + 0.6;
          p.vx = Math.cos(a) * 0.3;
          p.vz = Math.sin(a) * 0.3;
          p.vy = 2.2 + Math.random() * 0.8;
          p.spin = 8 + Math.random() * 4;
          p.size = 1;
          p.life = -b.delay - i * 0.06;
          p.max = 1.3;
          p.float = false;
        }
      }
      if (b.afterglow > 0) {
        st.glowLeft = Math.max(st.glowLeft, b.afterglow + b.delay);
        st.glowStrength = Math.max(st.glowStrength, b.strength);
      }
    }

    // afterglow: slow motes rising over a wide circle around the player, as if the island itself were pleased
    if (st.glowLeft > 0) {
      st.glowLeft -= dt;
      st.glowCarry += GLOW_RATE * st.glowStrength * (low ? 0.5 : 1) * (reduced ? 0.5 : 1) * dt;
      while (st.glowCarry >= 1) {
        st.glowCarry -= 1;
        const p = free(sparks);
        if (!p) break;
        const a = Math.random() * Math.PI * 2;
        const d = 0.8 + Math.random() * (2.6 + 2.4 * st.glowStrength);
        p.x = px + Math.cos(a) * d;
        p.z = pz + Math.sin(a) * d;
        p.y = py + 0.1 + Math.random() * 0.5;
        p.vx = 0;
        p.vz = 0;
        p.vy = 0.5 + Math.random() * 0.6;
        p.spin = (Math.random() - 0.5) * 4;
        p.size = 0.5 + Math.random() * 0.6;
        p.life = 0;
        p.max = 1.2 + Math.random() * 0.8;
        p.float = true;
      }
      if (st.glowLeft <= 0) st.glowStrength = 0;
    }

    // dust puffs while running
    if (running && !low) {
      st.dustTimer -= dt;
      if (st.dustTimer <= 0) {
        st.dustTimer = 0.11;
        const p = free(dust);
        if (p) {
          const back = playerRuntime.facing + Math.PI;
          p.x = px + Math.sin(back) * 0.25 + (Math.random() - 0.5) * 0.2;
          p.z = pz + Math.cos(back) * 0.25 + (Math.random() - 0.5) * 0.2;
          p.y = py + 0.06;
          p.vx = Math.sin(back) * 0.4;
          p.vz = Math.cos(back) * 0.4;
          p.vy = 0.5;
          p.spin = 0;
          p.size = 0.6 + Math.random() * 0.5;
          p.life = 0;
          p.max = 0.45;
          p.float = false;
        }
      }
    }

    st.alive =
      writePool(sparkRef.current, sparks, KIND_SPARK, dt, py, reduced, dummy) +
      writePool(coinRef.current, coins, KIND_COIN, dt, py, reduced, dummy) +
      writePool(dustRef.current, dust, KIND_DUST, dt, py, reduced, dummy);
    costEnd('world', began);
  });

  return (
    <group name="world-fx">
      <instancedMesh ref={sparkRef} count={0} args={[g.sparkGeo, mats.spark, SPARKS]} />
      <instancedMesh ref={coinRef} count={0} args={[g.coinGeo, mats.coin, COINS]} />
      <instancedMesh ref={dustRef} count={0} args={[g.dustGeo, mats.dust, DUST]} />
    </group>
  );
}
