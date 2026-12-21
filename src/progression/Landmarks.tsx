/** r3f: built landmarks on the current island with plaques; fresh ones rise from the ground with sparkles. */
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { bus } from '../core/events';
import { getSettings } from '../core/settings';
import { OcclusionFader, occludes, type Pillar, type Point3 } from '../core/three/occlusionFade';
import { mergedModel, PrimitiveModel } from '../core/three/PrimitiveModel';
import { toonMaterial } from '../core/three/toon';
import type { BuiltLandmark, ModelSpec } from '../core/types';
import { heightAt, playerRuntime, useWorld } from '../world';
import { landmarkById } from './content-source';
import { freshLandmarks, LANDMARK_SCALE, landmarkPosition, useProgress } from './store';

const FALLBACK_SPEC: ModelSpec = {
  footprint: [2, 2],
  parts: [
    { shape: 'cylinder', size: [0.9, 1.1, 0.4], position: [0, 0.2, 0], color: '#d9cbb3' },
    { shape: 'cylinder', size: [0.35, 0.5, 2.2], position: [0, 1.5, 0], color: '#f3ead8' },
    { shape: 'icosahedron', size: [0.45], position: [0, 2.9, 0], color: '#ffd166', emissive: '#ffcf3f' }
  ]
};

const PLAQUE_SPEC: ModelSpec = {
  footprint: [1, 1],
  parts: [
    { shape: 'box', size: [0.1, 0.55, 0.1], position: [0, 0.27, 0], color: '#a77b52' },
    { shape: 'roundedBox', size: [0.7, 0.4, 0.08], position: [0, 0.68, 0], rotation: [-0.25, 0, 0], color: '#f6e7c8' },
    { shape: 'box', size: [0.46, 0.05, 0.02], position: [0, 0.72, 0.05], rotation: [-0.25, 0, 0], color: '#c49a6c' },
    { shape: 'box', size: [0.34, 0.05, 0.02], position: [0, 0.62, 0.075], rotation: [-0.25, 0, 0], color: '#c49a6c' }
  ]
};

const RISE_SECONDS = 2.6;
const SPARKLE_COUNT = 12;
let sparkleGeo: THREE.OctahedronGeometry | null = null;
function sparkleGeometry(): THREE.OctahedronGeometry {
  if (!sparkleGeo) sparkleGeo = new THREE.OctahedronGeometry(0.12, 0);
  return sparkleGeo;
}

function modelHeight(spec: ModelSpec): number {
  let top = 0.5;
  for (const p of spec.parts) {
    const y = p.position?.[1] ?? 0;
    const s = p.size;
    const half = p.shape === 'box' || p.shape === 'roundedBox' ? (s[1] ?? 1) / 2 : p.shape === 'cylinder' ? (s[2] ?? 1) / 2 : p.shape === 'cone' ? (s[1] ?? 1) / 2 : (s[0] ?? 0.5);
    top = Math.max(top, y + half * (p.scale?.[1] ?? 1));
  }
  return top;
}

/** How far the model reaches sideways from its centre (sails and balconies overhang the footprint). */
function modelReach(spec: ModelSpec): number {
  const g = mergedModel(spec).all;
  if (!g.boundingBox) g.computeBoundingBox();
  const b = g.boundingBox;
  if (!b) return Math.max(spec.footprint[0], spec.footprint[1]) / 2;
  return Math.max(Math.abs(b.min.x), Math.abs(b.max.x), Math.abs(b.min.z) * 0.6, Math.abs(b.max.z) * 0.6);
}

/** The player's chest: the point that must stay visible. Reused every frame. */
const _sight: Point3 = { x: 0, y: 0, z: 0 };

const LandmarkModel = memo(function LandmarkModel({ lm }: { lm: BuiltLandmark }) {
  const def = landmarkById(lm.landmarkId);
  const spec = def?.model ?? FALLBACK_SPEC;
  const pos = useMemo(() => {
    const p = landmarkPosition(lm);
    return { x: p.x, z: p.z, y: heightAt(lm.islandId, p.x, p.z) };
  }, [lm]);
  const height = useMemo(() => modelHeight(spec) * LANDMARK_SCALE, [spec]);
  const plaqueZ = (Math.max(spec.footprint[0], spec.footprint[1]) * LANDMARK_SCALE) / 2 + 0.45;
  const riseRef = useRef<THREE.Group>(null);
  const sparkRef = useRef<THREE.Group>(null);
  const anim = useRef<{ t: number; active: boolean; reduced: boolean }>({ t: 0, active: freshLandmarks.has(lm.goalId), reduced: getSettings().reducedMotion });
  const sparkleMat = toonMaterial('#fff4b0', { emissive: '#ffd166', emissiveIntensity: 1.2 });

  // A landmark standing between the camera and the player turns see-through instead of hiding them.
  const pillar = useMemo<Pillar>(() => ({ x: pos.x, y: pos.y, z: pos.z, radius: modelReach(spec) * LANDMARK_SCALE, height }), [pos, spec, height]);
  const fader = useMemo(() => new OcclusionFader(), []);
  useEffect(() => () => fader.dispose(), [fader]);

  useFrame((state, dt) => {
    _sight.x = playerRuntime.x;
    _sight.y = playerRuntime.y + 0.7;
    _sight.z = playerRuntime.z;
    fader.update(riseRef.current, occludes(state.camera.position, _sight, pillar), 1 - Math.exp(-Math.min(dt, 0.1) * 9));
    const a = anim.current;
    if (!a.active) return;
    a.t += Math.min(dt, 0.1);
    const k = Math.min(1, a.t / RISE_SECONDS);
    const ease = 1 - Math.pow(1 - k, 3);
    if (riseRef.current) riseRef.current.position.y = a.reduced ? 0 : -(1 - ease) * height;
    if (sparkRef.current) {
      sparkRef.current.visible = k < 1;
      sparkRef.current.rotation.y += dt * (a.reduced ? 0.4 : 2.2);
      const children = sparkRef.current.children;
      for (let i = 0; i < children.length; i++) {
        const c = children[i];
        const ang = (i / children.length) * Math.PI * 2;
        const r = 1.2 + 0.4 * Math.sin(a.t * 3 + i);
        c.position.set(Math.cos(ang) * r, a.reduced ? 1 + (i % 3) * 0.5 : ease * height * ((i % 4) / 4 + 0.3), Math.sin(ang) * r);
        c.scale.setScalar((1 - k) * (0.7 + 0.5 * Math.abs(Math.sin(a.t * 6 + i))));
      }
    }
    if (k >= 1) {
      a.active = false;
      freshLandmarks.delete(lm.goalId);
    }
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    bus.emit('world:landmarkTap', { goalId: lm.goalId });
  };

  return (
    <group position={[pos.x, pos.y, pos.z]}>
      <group ref={riseRef} position={[0, anim.current.active && !anim.current.reduced ? -height : 0, 0]} onClick={onClick}>
        <PrimitiveModel spec={spec} scale={LANDMARK_SCALE} />
      </group>
      <group position={[0, 0, plaqueZ]} onClick={onClick}>
        <PrimitiveModel spec={PLAQUE_SPEC} />
      </group>
      {anim.current.active && (
        <group ref={sparkRef}>
          {Array.from({ length: SPARKLE_COUNT }, (_, i) => (
            <mesh key={i} geometry={sparkleGeometry()} material={sparkleMat} />
          ))}
        </group>
      )}
    </group>
  );
});

export function Landmarks() {
  const island = useWorld((s) => s.currentIsland);
  const indoors = useWorld((s) => s.location === 'home');
  const all = useProgress((s) => s.landmarks);
  const mine = useMemo(() => (indoors ? [] : all.filter((l) => l.islandId === island)), [all, island, indoors]);
  return (
    <group name="landmarks">
      {mine.map((lm) => (
        <LandmarkModel key={lm.goalId} lm={lm} />
      ))}
    </group>
  );
}
