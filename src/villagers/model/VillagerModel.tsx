/**
 * Procedural chibi animal villager (~1 m tall) with toon materials and simple animations.
 * Animation is driven in useFrame from either the `anim` prop or a mutable `controller` (no re-renders).
 */
import { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { VillagerDef } from '../../core/types';
import { toonMaterial } from '../../core/three/toon';
import { hashString } from '../../core/rng';
import { unitGeo } from './geometry';
import { FIXED_COLORS, SPECIES_SPECS, hatParts, type ColorSlot, type Part } from './parts';
import type { VillagerAnim } from '../reactions';

export interface VillagerModelProps {
  def: VillagerDef;
  anim?: VillagerAnim;
  /** Mutable animation source read each frame (overrides `anim`). `hop` counts down seconds of a hop. */
  controller?: { anim: VillagerAnim; hop: number };
  /** Draw a soft blob shadow under the feet. */
  shadow?: boolean;
  /** Birthday: a striped party hat replaces the usual hat for the day. */
  party?: boolean;
}

/** Party hat in head space (same convention as `hatParts`). */
export function partyHatParts(headY: number): Part[] {
  return [
    { g: 'cone', c: '#f28bb0', p: [0.02, headY + 0.13, 0], s: [0.13, 0.34, 0.13], r: [0, 0, -0.1] },
    { g: 'torus', c: 'white', p: [0, headY - 0.03, 0], s: [0.12, 0.12, 0.1], r: [Math.PI / 2, 0, 0] },
    { g: 'torus', c: 'gold', p: [0.012, headY + 0.1, 0], s: [0.066, 0.066, 0.06], r: [Math.PI / 2, 0, -0.1] },
    { g: 'sphere', c: 'gold', p: [0.037, headY + 0.31, 0], s: [0.04, 0.04, 0.04] }
  ];
}

function resolveColor(c: Part['c'], def: VillagerDef): string {
  switch (c as ColorSlot) {
    case 'body':
      return def.colors.body;
    case 'accent':
      return def.colors.accent;
    case 'eyes':
      return def.colors.eyes;
    case 'top':
      return def.outfit.top;
    case 'hat':
      return def.outfit.hatColor;
    case 'dark':
    case 'white':
    case 'pink':
    case 'beak':
    case 'antler':
    case 'gold':
    case 'straw':
    case 'leaf':
      return FIXED_COLORS[c as keyof typeof FIXED_COLORS];
    default:
      return c;
  }
}

function PartMesh({ part, def }: { part: Part; def: VillagerDef }) {
  const mat = toonMaterial(resolveColor(part.c, def), part.double ? { side: THREE.DoubleSide } : {});
  return <mesh geometry={unitGeo(part.g)} material={mat} position={part.p} scale={part.s} rotation={part.r ?? [0, 0, 0]} />;
}

function PartList({ parts, def }: { parts: Part[]; def: VillagerDef }) {
  return (
    <>
      {parts.map((p, i) => (
        <PartMesh key={i} part={p} def={def} />
      ))}
    </>
  );
}

/** A "Z" glyph made of three thin boxes. */
function ZGlyph({ mat }: { mat: THREE.Material }) {
  const box = unitGeo('box');
  return (
    <group>
      <mesh geometry={box} material={mat} position={[0, 0.05, 0]} scale={[0.1, 0.02, 0.02]} />
      <mesh geometry={box} material={mat} position={[0, 0, 0]} scale={[0.13, 0.02, 0.02]} rotation={[0, 0, Math.PI / 4]} />
      <mesh geometry={box} material={mat} position={[0, -0.05, 0]} scale={[0.1, 0.02, 0.02]} />
    </group>
  );
}

const HEAD_Y = 0.68;

export const VillagerModel = memo(function VillagerModel({ def, anim = 'idle', controller, shadow = true, party = false }: VillagerModelProps) {
  const spec = SPECIES_SPECS[def.species] ?? SPECIES_SPECS.cat;
  const phase = useMemo(() => (hashString(def.id) % 1000) / 160, [def.id]);
  const hat = useMemo(() => {
    const y = spec.hatY ?? spec.head[1];
    return party ? partyHatParts(y) : hatParts(def.outfit.hat, y);
  }, [def.outfit.hat, spec, party]);

  const root = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const eyes = useRef<THREE.Group>(null);
  const mouth = useRef<THREE.Mesh>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  const zzz = useRef<THREE.Group>(null);
  const localHop = useRef(0);
  const blink = useRef({ next: 2 + phase, until: 0 });

  const zMat = toonMaterial('#d9ccff');
  const shadowMat = toonMaterial('#3d3328', { opacity: 0.22 });

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime + phase;
    const mode: VillagerAnim = controller ? controller.anim : anim;
    const dt = Math.min(delta, 0.1);

    // Hop: controller counts down externally; prop-only 'hop' loops.
    let hopP = 0;
    if (controller && controller.hop > 0) {
      hopP = 1 - controller.hop / 0.6;
    } else if (!controller && mode === 'hop') {
      localHop.current = (localHop.current + dt) % 0.9;
      hopP = Math.min(1, localHop.current / 0.6);
    }
    const hopY = hopP > 0 && hopP < 1 ? Math.sin(hopP * Math.PI) * 0.28 : 0;

    const walking = mode === 'walk';
    const sleeping = mode === 'sleep';
    const talking = mode === 'talk';
    const stride = walking ? Math.sin(t * 11) : 0;

    if (root.current) {
      const bob = walking ? Math.abs(Math.sin(t * 11)) * 0.035 : sleeping ? Math.sin(t * 1.4) * 0.008 : Math.sin(t * 2.2) * 0.008;
      root.current.position.y = bob + hopY;
      root.current.rotation.z = walking ? Math.sin(t * 11) * 0.04 : 0;
      const squash = hopP > 0 && hopP < 0.12 ? 1 - (0.12 - hopP) * 1.2 : 1;
      root.current.scale.set(2 - squash, squash, 2 - squash);
    }
    if (torso.current) {
      const breathe = 1 + Math.sin(t * (sleeping ? 1.4 : 2.2)) * 0.015;
      torso.current.scale.set(breathe, 1, breathe);
    }
    if (legL.current && legR.current) {
      legL.current.rotation.x = stride * 0.6;
      legR.current.rotation.x = -stride * 0.6;
    }
    if (armL.current && armR.current) {
      const cheer = hopY > 0 ? -2.4 : 0;
      armL.current.rotation.x = walking ? -stride * 0.7 : 0;
      armR.current.rotation.x = walking ? stride * 0.7 : 0;
      armL.current.rotation.z = cheer ? -cheer * 0.5 + 0.3 : 0.35 + Math.sin(t * 2.2) * 0.04;
      armR.current.rotation.z = cheer ? cheer * 0.5 - 0.3 : -0.35 - Math.sin(t * 2.2) * 0.04;
    }
    if (head.current) {
      head.current.rotation.x = talking ? Math.sin(t * 7) * 0.09 : sleeping ? 0.32 : Math.sin(t * 1.3) * 0.03;
      head.current.rotation.z = sleeping ? 0.22 : talking ? Math.sin(t * 3.5) * 0.05 : Math.sin(t * 0.9) * 0.04;
    }
    if (tail.current) tail.current.rotation.y = Math.sin(t * (walking ? 9 : 3)) * 0.3;

    // Blink (closed while sleeping).
    if (eyes.current) {
      const b = blink.current;
      if (t > b.next) {
        b.until = t + 0.13;
        b.next = t + 2.5 + ((Math.sin(t * 12.9898) * 43758.5453) % 1 + 1) * 1.8;
      }
      const closed = sleeping || t < b.until;
      eyes.current.scale.y = THREE.MathUtils.lerp(eyes.current.scale.y, closed ? 0.12 : 1, closed ? 0.6 : 0.35);
    }
    if (mouth.current) {
      const open = talking ? 0.6 + Math.abs(Math.sin(t * 14)) * 1.6 : hopY > 0 ? 1.8 : 1;
      mouth.current.scale.y = 0.014 * open;
    }
    if (zzz.current) {
      zzz.current.visible = sleeping;
      if (sleeping) {
        zzz.current.children.forEach((c, i) => {
          const k = ((t * 0.45 + i / 3) % 1 + 1) % 1;
          c.position.set(0.12 + k * 0.18, 0.1 + k * 0.45, 0);
          const s = Math.sin(k * Math.PI) * (0.7 + i * 0.15);
          c.scale.setScalar(Math.max(0.001, s));
        });
      }
    }
  });

  const e = spec.eye;
  const eyeR = 0.042 * e.size;

  return (
    <group>
      {shadow && <mesh geometry={unitGeo('disc')} material={shadowMat} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} scale={[0.32, 0.32, 0.32]} />}
      <group ref={root}>
        {/* legs */}
        <group ref={legL} position={[-0.09, 0.17, 0]}>
          <mesh geometry={unitGeo('sphere')} material={toonMaterial(resolveColor(spec.legs, def))} position={[0, -0.09, 0.01]} scale={[0.075, 0.1, 0.085]} />
        </group>
        <group ref={legR} position={[0.09, 0.17, 0]}>
          <mesh geometry={unitGeo('sphere')} material={toonMaterial(resolveColor(spec.legs, def))} position={[0, -0.09, 0.01]} scale={[0.075, 0.1, 0.085]} />
        </group>
        {/* torso */}
        <group ref={torso} position={[0, 0.3, 0]}>
          <mesh geometry={unitGeo('sphere')} material={toonMaterial(def.outfit.top)} scale={[0.19, 0.2, 0.17]} />
          <mesh geometry={unitGeo('torus')} material={toonMaterial(def.outfit.top)} position={[0, 0.13, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.13, 0.13, 0.13]} />
          {spec.belly && <mesh geometry={unitGeo('sphere')} material={toonMaterial(resolveColor(spec.belly, def))} position={[0, -0.1, 0.09]} scale={[0.12, 0.08, 0.08]} />}
          <mesh geometry={unitGeo('sphere')} material={toonMaterial(FIXED_COLORS.white)} position={[0, 0.02, 0.165]} scale={[0.018, 0.018, 0.01]} />
          <mesh geometry={unitGeo('sphere')} material={toonMaterial(FIXED_COLORS.white)} position={[0, -0.06, 0.16]} scale={[0.018, 0.018, 0.01]} />
        </group>
        {/* arms */}
        <group ref={armL} position={[-0.17, 0.42, 0]}>
          <mesh geometry={unitGeo('sphere')} material={toonMaterial(def.outfit.top)} position={[0, -0.07, 0]} scale={[0.055, 0.09, 0.055]} />
          <mesh geometry={unitGeo('sphere')} material={toonMaterial(def.colors.body)} position={[0, -0.15, 0]} scale={[0.05, 0.05, 0.05]} />
        </group>
        <group ref={armR} position={[0.17, 0.42, 0]}>
          <mesh geometry={unitGeo('sphere')} material={toonMaterial(def.outfit.top)} position={[0, -0.07, 0]} scale={[0.055, 0.09, 0.055]} />
          <mesh geometry={unitGeo('sphere')} material={toonMaterial(def.colors.body)} position={[0, -0.15, 0]} scale={[0.05, 0.05, 0.05]} />
        </group>
        {/* tail */}
        <group ref={tail}>
          <PartList parts={spec.tail} def={def} />
        </group>
        {/* head */}
        <group ref={head} position={[0, HEAD_Y, 0]}>
          <mesh geometry={unitGeo('sphere')} material={toonMaterial(def.colors.body)} scale={spec.head} />
          <PartList parts={spec.features} def={def} />
          <group ref={eyes} position={[0, e.y, e.z]}>
            {[-1, 1].map((side) => (
              <group key={side} position={[side * e.x, 0, 0]}>
                <mesh geometry={unitGeo('sphere')} material={toonMaterial(def.colors.eyes)} scale={[eyeR, eyeR * 1.3, eyeR * 0.7]} />
                <mesh geometry={unitGeo('sphere')} material={toonMaterial('#ffffff')} position={[side * 0.01 + 0.008, eyeR * 0.55, eyeR * 0.6]} scale={[eyeR * 0.36, eyeR * 0.36, eyeR * 0.2]} />
              </group>
            ))}
          </group>
          <mesh ref={mouth} geometry={unitGeo('sphere')} material={toonMaterial('#6b3b3b')} position={[0, -0.12, spec.head[2] - 0.01]} scale={[0.028, 0.014, 0.01]} />
          {spec.blush && (
            <>
              <mesh geometry={unitGeo('sphere')} material={toonMaterial('#f7a1b5')} position={[-0.17, -0.06, 0.2]} rotation={[0, -0.6, 0]} scale={[0.045, 0.024, 0.01]} />
              <mesh geometry={unitGeo('sphere')} material={toonMaterial('#f7a1b5')} position={[0.17, -0.06, 0.2]} rotation={[0, 0.6, 0]} scale={[0.045, 0.024, 0.01]} />
            </>
          )}
          <PartList parts={hat} def={def} />
          <group ref={zzz} position={[0.1, 0.25, 0]} visible={false}>
            <ZGlyph mat={zMat} />
            <ZGlyph mat={zMat} />
            <ZGlyph mat={zMat} />
          </group>
        </group>
      </group>
    </group>
  );
});
