/**
 * r3f: built landmarks on the current island with plaques. A fresh one builds itself from the ground up along a
 * glowing seam, settles with a flourish, and then comes alive (see ./landmarkFx.tsx for sails, smoke, flags, lights).
 */
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { landmarkLife } from '../content';
import { bus } from '../core/events';
import { getSettings } from '../core/settings';
import { OcclusionFader, occludes, type Pillar, type Point3 } from '../core/three/occlusionFade';
import { mergedModel, PrimitiveModel } from '../core/three/PrimitiveModel';
import { toonMaterial } from '../core/three/toon';
import type { BuiltLandmark, ModelSpec } from '../core/types';
import { heightAt, playerRuntime, useWorld } from '../world';
import { landmarkById } from './content-source';
import { buildMaterial, LandmarkLifeFx, type BuildUniform } from './landmarkFx';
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

/** The build-up: the structure draws itself from the ground up along a glowing seam, then settles with a flourish. */
const RISE_SECONDS = 2.6;
const SETTLE_SECONDS = 0.7;
const SPARKLE_COUNT = 14;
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

/** The model while it is being built: its own materials, cut off at the height reached so far. */
function BuildingModel({ spec, uniform }: { spec: ModelSpec; uniform: BuildUniform }) {
  const batches = useMemo(() => mergedModel(spec).batches.map((b) => ({ geo: b.geo, mat: buildMaterial(b.mat, uniform) })), [spec, uniform]);
  useEffect(() => () => batches.forEach((b) => b.mat.dispose()), [batches]);
  return (
    <group scale={LANDMARK_SCALE}>
      {batches.map((b, i) => (
        <mesh key={i} geometry={b.geo} material={b.mat} />
      ))}
    </group>
  );
}

const LandmarkModel = memo(function LandmarkModel({ lm }: { lm: BuiltLandmark }) {
  const def = landmarkById(lm.landmarkId);
  const spec = def?.model ?? FALLBACK_SPEC;
  const life = def ? landmarkLife(def.id) : undefined;
  const pos = useMemo(() => {
    const p = landmarkPosition(lm);
    return { x: p.x, z: p.z, y: heightAt(lm.islandId, p.x, p.z) };
  }, [lm]);
  const height = useMemo(() => modelHeight(spec) * LANDMARK_SCALE, [spec]);
  const plaqueZ = (Math.max(spec.footprint[0], spec.footprint[1]) * LANDMARK_SCALE) / 2 + 0.45;
  const riseRef = useRef<THREE.Group>(null);
  const sparkRef = useRef<THREE.Group>(null);
  const plaqueRef = useRef<THREE.Group>(null);
  // One commit when the build ends: the cut-off materials are swapped for the shared ones.
  const [building, setBuilding] = useState(() => freshLandmarks.has(lm.goalId) && !getSettings().reducedMotion);
  const anim = useRef<{ t: number; active: boolean; reduced: boolean }>({ t: 0, active: freshLandmarks.has(lm.goalId), reduced: getSettings().reducedMotion });
  const uniform = useMemo<BuildUniform>(() => ({ value: new THREE.Vector2(pos.y - 0.05, 0.5) }), [pos.y]);
  const appear = useRef(anim.current.active ? 0 : 1);
  const sparkleMat = toonMaterial('#fff4b0', { emissive: '#ffd166', emissiveIntensity: 1.2 });

  // A landmark standing between the camera and the player turns see-through instead of hiding them.
  const pillar = useMemo<Pillar>(() => ({ x: pos.x, y: pos.y, z: pos.z, radius: modelReach(spec) * LANDMARK_SCALE, height }), [pos, spec, height]);
  const fader = useMemo(() => new OcclusionFader(), []);
  useEffect(() => () => fader.dispose(), [fader]);

  useFrame((state, dt) => {
    const a = anim.current;
    if (!a.active) {
      _sight.x = playerRuntime.x;
      _sight.y = playerRuntime.y + 0.7;
      _sight.z = playerRuntime.z;
      fader.update(riseRef.current, occludes(state.camera.position, _sight, pillar), 1 - Math.exp(-Math.min(dt, 0.1) * 9));
      return;
    }
    a.t += Math.min(dt, 0.1);
    const total = RISE_SECONDS + SETTLE_SECONDS;
    const k = Math.min(1, a.t / RISE_SECONDS);
    // Quick off the ground, slowing toward the top.
    const rise = 1 - Math.pow(1 - k, 2.2);
    const settle = Math.max(0, Math.min(1, (a.t - RISE_SECONDS) / SETTLE_SECONDS));
    const reach = a.reduced ? height : rise * (height + 0.6);
    uniform.value.x = pos.y - 0.05 + reach + (k >= 1 ? 50 : 0);
    // The finished building takes a breath: a small overshoot that settles.
    const pop = a.reduced || k < 1 ? 1 : 1 + 0.07 * Math.sin(settle * Math.PI) * (1 - settle * 0.5);
    if (riseRef.current) riseRef.current.scale.set(1 / Math.sqrt(pop), pop, 1 / Math.sqrt(pop));
    // Flags unfurl and sails start once the roof is on.
    appear.current = a.reduced ? 1 : settle;
    if (plaqueRef.current) plaqueRef.current.scale.setScalar(a.reduced ? 1 : Math.max(0.001, Math.min(1, settle * 1.6)));
    if (sparkRef.current) {
      sparkRef.current.visible = a.t < total;
      sparkRef.current.rotation.y += dt * (a.reduced ? 0.4 : 2.6);
      const children = sparkRef.current.children;
      const base = Math.max(1.0, pillar.radius * 0.8);
      for (let i = 0; i < children.length; i++) {
        const c = children[i];
        const ang = (i / children.length) * Math.PI * 2;
        // They ride the seam on the way up, then burst outward and fall away.
        const r = base + 0.3 * Math.sin(a.t * 3 + i) + settle * (1.6 + (i % 3) * 0.6);
        const y = a.reduced ? 1 + (i % 3) * 0.5 : reach + 0.15 * Math.sin(a.t * 7 + i * 1.7) + settle * (0.9 - 2.2 * settle) * (1 + (i % 4) * 0.3);
        c.position.set(Math.cos(ang) * r, Math.max(0.1, y), Math.sin(ang) * r);
        c.rotation.y = a.t * 4 + i;
        c.scale.setScalar((1 - settle) * (0.7 + 0.6 * Math.abs(Math.sin(a.t * 6 + i))));
      }
    }
    if (a.t >= total) {
      a.active = false;
      appear.current = 1;
      if (riseRef.current) riseRef.current.scale.set(1, 1, 1);
      freshLandmarks.delete(lm.goalId);
      setBuilding(false);
    }
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    bus.emit('world:landmarkTap', { goalId: lm.goalId });
  };

  return (
    <group position={[pos.x, pos.y, pos.z]}>
      <group ref={riseRef} onClick={onClick}>
        {building ? <BuildingModel spec={spec} uniform={uniform} /> : <PrimitiveModel spec={spec} scale={LANDMARK_SCALE} />}
        {life && (
          <group scale={LANDMARK_SCALE}>
            <LandmarkLifeFx life={life} appear={appear} />
          </group>
        )}
      </group>
      <group ref={plaqueRef} position={[0, 0, plaqueZ]} onClick={onClick} scale={anim.current.active && !anim.current.reduced ? 0.001 : 1}>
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
