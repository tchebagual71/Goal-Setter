/** Daily tool spots with cute idle animations: fluttering bugs, circling fish, dig cracks, thirsty flowers. */
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { getSettings } from '../../core/settings';
import { toonMaterial } from '../../core/three/toon';
import type { IslandId } from '../../core/types';
import { getIslandData } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import type { DailySpot } from '../spots';
import { useWorld } from '../store';

const wingGeo = new THREE.CircleGeometry(0.16, 8).scale(1, 1.3, 1);
const bodyGeo = new THREE.CapsuleGeometry(0.03, 0.12, 2, 6).rotateX(Math.PI / 2);
const fishGeo = new THREE.CircleGeometry(0.5, 14).rotateX(-Math.PI / 2).scale(0.45, 1, 0.9);
const rippleGeo = new THREE.RingGeometry(0.42, 0.5, 20).rotateX(-Math.PI / 2);
const crackGeo = new THREE.BoxGeometry(0.75, 0.03, 0.12);
const pebbleGeo = new THREE.DodecahedronGeometry(0.09, 0);
const sparkleGeo = new THREE.OctahedronGeometry(0.1, 0);
const stemGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.42, 5);
const headGeo = new THREE.IcosahedronGeometry(0.13, 0);
const dropGeo = new THREE.ConeGeometry(0.09, 0.2, 7);

function useAnim(cb: (t: number) => void) {
  useFrame((state) => {
    const slow = getSettings().reducedMotion ? 0.35 : 1;
    cb(state.clock.elapsedTime * slow);
  });
}

function Bug({ spot, y, accent }: { spot: DailySpot; y: number; accent: string }) {
  const g = useRef<THREE.Group>(null);
  const l = useRef<THREE.Mesh>(null);
  const r = useRef<THREE.Mesh>(null);
  const seed = spot.x * 3.1 + spot.z;
  useAnim((t) => {
    const tt = t + seed;
    if (g.current) {
      g.current.position.set(spot.x + Math.sin(tt * 0.9) * 0.6, y + 0.75 + Math.sin(tt * 2.3) * 0.15, spot.z + Math.cos(tt * 0.7) * 0.6);
      g.current.rotation.y = tt * 0.9 + Math.PI / 2;
    }
    const flap = Math.sin(tt * 18) * 0.9;
    if (l.current) l.current.rotation.z = 0.2 + flap;
    if (r.current) r.current.rotation.z = -0.2 - flap;
  });
  const wing = toonMaterial(accent, { side: THREE.DoubleSide });
  return (
    <group ref={g}>
      <mesh geometry={bodyGeo} material={toonMaterial('#3b3347')} />
      <group ref={l}>
        <mesh geometry={wingGeo} material={wing} position={[0.15, 0, 0]} rotation={[Math.PI / 2, 0, 0]} />
      </group>
      <group ref={r}>
        <mesh geometry={wingGeo} material={wing} position={[-0.15, 0, 0]} rotation={[Math.PI / 2, 0, 0]} />
      </group>
    </group>
  );
}

function Fish({ spot }: { spot: DailySpot }) {
  const f = useRef<THREE.Mesh>(null);
  const ripple = useRef<THREE.Mesh>(null);
  const seed = spot.x + spot.z * 1.7;
  useAnim((t) => {
    const tt = t * 0.8 + seed;
    if (f.current) {
      f.current.position.set(spot.x + Math.cos(tt) * 0.55, 0.03, spot.z + Math.sin(tt) * 0.55);
      f.current.rotation.y = -tt;
    }
    if (ripple.current) {
      const p = (t * 0.6 + seed) % 1;
      ripple.current.scale.setScalar(0.6 + p * 1.6);
      ripple.current.visible = p < 0.85;
    }
  });
  return (
    <>
      <mesh ref={f} geometry={fishGeo} material={toonMaterial('#24435a', { opacity: 0.45 })} renderOrder={4} />
      <mesh ref={ripple} geometry={rippleGeo} material={toonMaterial('#ffffff', { opacity: 0.7 })} position={[spot.x, 0.07, spot.z]} renderOrder={4} />
    </>
  );
}

function Dig({ spot, y }: { spot: DailySpot; y: number }) {
  const s = useRef<THREE.Mesh>(null);
  useAnim((t) => {
    if (!s.current) return;
    s.current.position.y = y + 0.55 + Math.sin(t * 3 + spot.x) * 0.08;
    s.current.rotation.y = t * 2;
  });
  const dark = toonMaterial('#6b4f3a');
  return (
    <group>
      <mesh geometry={crackGeo} material={dark} position={[spot.x, y + 0.02, spot.z]} rotation={[0, Math.PI / 4, 0]} />
      <mesh geometry={crackGeo} material={dark} position={[spot.x, y + 0.02, spot.z]} rotation={[0, -Math.PI / 4, 0]} />
      <mesh geometry={pebbleGeo} material={toonMaterial('#a89c8c')} position={[spot.x + 0.35, y + 0.05, spot.z + 0.1]} />
      <mesh ref={s} geometry={sparkleGeo} material={toonMaterial('#fff3b0', { emissive: '#ffd84a', emissiveIntensity: 0.9 })} position={[spot.x, y + 0.55, spot.z]} />
    </group>
  );
}

function Flower({ spot, y }: { spot: DailySpot; y: number }) {
  const head = useRef<THREE.Group>(null);
  const drop = useRef<THREE.Mesh>(null);
  useAnim((t) => {
    if (head.current) head.current.rotation.z = 0.9 + Math.sin(t * 1.5 + spot.z) * 0.12;
    if (drop.current) drop.current.position.y = y + 0.85 + Math.sin(t * 2.6) * 0.07;
  });
  return (
    <group>
      <group ref={head} position={[spot.x, y, spot.z]}>
        <mesh geometry={stemGeo} material={toonMaterial('#9aa86a')} position={[0, 0.21, 0]} />
        <mesh geometry={headGeo} material={toonMaterial('#c9a0a8')} position={[0, 0.44, 0]} />
      </group>
      <mesh ref={drop} geometry={dropGeo} material={toonMaterial('#8fd3ff', { emissive: '#5fb8ff', emissiveIntensity: 0.4 })} position={[spot.x, y + 0.85, spot.z]} rotation={[Math.PI, 0, 0]} />
    </group>
  );
}

export function Spots({ islandId }: { islandId: IslandId }) {
  const spots = useWorld((s) => s.spots[islandId]);
  const data = getIslandData(islandId);
  if (!spots || spots.length === 0) return null;
  return (
    <group>
      {spots.map((s) => {
        const y = terrainHeight(data, s.x, s.z);
        switch (s.kind) {
          case 'bug':
            return <Bug key={s.id} spot={s} y={y} accent={data.def.palette.accent} />;
          case 'fish':
            return <Fish key={s.id} spot={s} />;
          case 'dig':
            return <Dig key={s.id} spot={s} y={y} />;
          case 'flower':
            return <Flower key={s.id} spot={s} y={y} />;
        }
      })}
    </group>
  );
}
