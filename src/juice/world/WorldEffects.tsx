/**
 * In-world juice (r3f): celebration sparkles/stars around the player, rising coins, and small dust
 * puffs at the player's feet while running. Three instanced meshes → three draw calls, all pooled,
 * all updated in useFrame without React state.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getSettings } from '../../core/settings';
import { toonMaterial } from '../../core/three/toon';
import { playerRuntime } from '../../world';
import { worldFxRuntime } from './fxRuntime';

const SPARKS = 64;
const COINS = 12;
const DUST = 18;
const SPARK_COLORS = ['#ffd166', '#f7a8c4', '#8fd3c7', '#a7d8f0', '#c3b1e1', '#fff1a8', '#ffb38a'];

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
}

function makePool(n: number): P[] {
  return Array.from({ length: n }, () => ({ life: 0, max: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, size: 1 }));
}

function free(pool: P[]): P | null {
  for (const p of pool) if (p.life >= p.max) return p;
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

export function WorldEffects() {
  const sparkRef = useRef<THREE.InstancedMesh>(null);
  const coinRef = useRef<THREE.InstancedMesh>(null);
  const dustRef = useRef<THREE.InstancedMesh>(null);
  const sparks = useMemo(() => makePool(SPARKS), []);
  const coins = useMemo(() => makePool(COINS), []);
  const dust = useMemo(() => makePool(DUST), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const dustTimer = useRef(0);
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
    const dt = Math.min(0.05, rawDt);
    const reduced = getSettings().reducedMotion;
    const low = getSettings().quality === 'low';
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
        p.life = 0;
        p.max = 1.1 + Math.random() * 0.9;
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
          p.life = -i * 0.06;
          p.max = 1.3;
        }
      }
    }

    // dust puffs while running
    if (playerRuntime.moving && playerRuntime.running && !low) {
      dustTimer.current -= dt;
      if (dustTimer.current <= 0) {
        dustTimer.current = 0.11;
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
        }
      }
    }

    // update + write instances
    const write = (mesh: THREE.InstancedMesh | null, pool: P[], kind: 'spark' | 'coin' | 'dust') => {
      if (!mesh) return;
      let count = 0;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        if (p.life >= p.max) continue;
        p.life += dt;
        if (p.life < 0) continue; // staggered start
        const k = p.life / p.max;
        if (kind === 'spark') {
          p.vy -= (reduced ? 0 : 7.5) * dt;
          const drag = 1 - 1.6 * dt;
          p.vx *= drag;
          p.vz *= drag;
        } else if (kind === 'coin') {
          p.vy -= 1.2 * dt;
        } else {
          p.vx *= 1 - 3 * dt;
          p.vz *= 1 - 3 * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (kind === 'spark' && p.y < py + 0.05) {
          p.y = py + 0.05;
          p.vy *= -0.35;
        }
        let s: number;
        if (kind === 'dust') s = p.size * (0.6 + k * 0.9) * (1 - k);
        else if (kind === 'coin') s = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1;
        else s = p.size * (k < 0.1 ? k / 0.1 : 1 - Math.pow(k, 3));
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(kind === 'spark' ? p.life * p.spin : 0, p.life * p.spin, 0);
        dummy.scale.setScalar(Math.max(0.001, s));
        dummy.updateMatrix();
        mesh.setMatrixAt(count, dummy.matrix);
        if (kind === 'spark' && mesh.instanceColor) {
          // keep each particle's colour stable as slots compact
          mesh.instanceColor.setXYZ(count, ...colorTriplet(i));
        }
        count++;
      }
      if (count > 0 || mesh.count > 0) {
        mesh.count = count;
        mesh.instanceMatrix.needsUpdate = true;
        if (kind === 'spark' && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    };
    write(sparkRef.current, sparks, 'spark');
    write(coinRef.current, coins, 'coin');
    write(dustRef.current, dust, 'dust');
  });

  return (
    <group name="world-fx">
      <instancedMesh ref={sparkRef} count={0} args={[g.sparkGeo, mats.spark, SPARKS]} />
      <instancedMesh ref={coinRef} count={0} args={[g.coinGeo, mats.coin, COINS]} />
      <instancedMesh ref={dustRef} count={0} args={[g.dustGeo, mats.dust, DUST]} />
    </group>
  );
}

const tripletCache: [number, number, number][] = SPARK_COLORS.map((hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
});
function colorTriplet(i: number): [number, number, number] {
  return tripletCache[i % tripletCache.length];
}
