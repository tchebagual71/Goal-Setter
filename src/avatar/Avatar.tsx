/**
 * The chibi avatar model (r3f). OWNER: avatar.
 * ~1.1 m tall, feet at the origin, facing +Z. Rig groups are animated procedurally in one useFrame.
 */
import { useFrame } from '@react-three/fiber';
import { memo, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { getSettings } from '../core/settings';
import { toonMaterial } from '../core/three/toon';
import type { AvatarAnim, AvatarLook, EquippedOutfit, OutfitPattern, OutfitSlot } from '../core/types';
import { getItem } from '../content';
import { animDuration, blendPose, blinkAmount, phaseSpeed, REST_POSE, targetPose, type Pose } from './anim';
import { G } from './geo';
import { shade } from './looks';
import {
  accessoryParts,
  ANCHORS,
  bottomParts,
  expandParts,
  hairParts,
  hatHairMode,
  hatParts,
  shoeParts,
  topParts,
  type Anchor,
  type MatSlot,
  type Part
} from './parts';
import { patternMaterial } from './patterns';

/** Mutable animation driver (read every frame; never put this in React state). */
export interface AvatarController {
  anim: AvatarAnim;
  /** 1 = normal; >= 2 = big celebration. */
  intensity: number;
  /** Bump to restart the current one-shot animation. */
  token: number;
}

export interface OutfitVisual {
  style: string;
  color: string;
  accent: string;
  pattern: OutfitPattern;
}

const DEFAULT_TOP: OutfitVisual = { style: 'tee', color: '#fdf3e1', accent: '#f2c6a0', pattern: 'plain' };
const DEFAULT_BOTTOM: OutfitVisual = { style: 'shorts', color: '#8fb3d9', accent: '#6f93b9', pattern: 'plain' };

/** Look up the visual for an equipped item id; null when empty, unknown or the wrong slot. */
export function outfitVisual(slot: OutfitSlot, itemId: string | null): OutfitVisual | null {
  if (!itemId) return null;
  const o = getItem(itemId)?.outfit;
  if (!o || o.slot !== slot) return null;
  return { style: o.style, color: o.color, accent: o.accent, pattern: o.pattern };
}

interface Entry {
  anchor: Anchor;
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  pos: [number, number, number];
  rot: [number, number, number];
  scl: [number, number, number];
}

type SlotMats = { main: THREE.Material; mainD: THREE.Material; accent: THREE.Material };

const BODY_PARTS: Part[] = [
  { geo: G.sphere(0.25, 26, 20), mat: 'skin', anchor: 'head' },
  { geo: G.sphere(0.048, 10, 8), mat: 'skin', anchor: 'head', pos: [0.243, -0.03, 0], scl: [0.6, 1, 1], sym: true },
  { geo: G.capsule(0.048, 0.12), mat: 'skin', anchor: 'armL', pos: [0, -0.095, 0], sym: true },
  { geo: G.sphere(0.056, 12, 10), mat: 'skin', anchor: 'armL', pos: [0, -0.2, 0], sym: true },
  { geo: G.capsule(0.058, 0.13), mat: 'skin', anchor: 'legL', pos: [0, -0.12, 0], sym: true }
];

function slotMats(v: OutfitVisual): SlotMats {
  return {
    main: patternMaterial(v.pattern, v.color, v.accent),
    mainD: patternMaterial(v.pattern, v.color, v.accent, true),
    accent: toonMaterial(v.accent)
  };
}

function buildEntries(look: AvatarLook, equipped: EquippedOutfit): Record<Anchor, Entry[]> {
  const hat = outfitVisual('hat', equipped.hat);
  const top = outfitVisual('top', equipped.top) ?? DEFAULT_TOP;
  const bottom = outfitVisual('bottom', equipped.bottom) ?? DEFAULT_BOTTOM;
  const shoes = outfitVisual('shoes', equipped.shoes);
  const acc = outfitVisual('accessory', equipped.accessory);

  const topMats = slotMats(top);
  const shared: Record<Exclude<MatSlot, 'main' | 'mainD' | 'accent'>, THREE.Material> = {
    skin: toonMaterial(look.skin),
    hair: toonMaterial(look.hairColor),
    hairDark: toonMaterial(shade(look.hairColor, 0.16)),
    tie: toonMaterial('#f49ac1'),
    white: toonMaterial('#fbfbf7'),
    dark: toonMaterial('#3d3340'),
    gold: toonMaterial('#f2c14e'),
    glass: toonMaterial('#e6f6ff', { opacity: 0.35 }),
    leaf: toonMaterial('#7cc26b'),
    under: topMats.main
  };

  const out = Object.fromEntries(ANCHORS.map((a) => [a, [] as Entry[]])) as Record<Anchor, Entry[]>;
  const add = (parts: Part[], anchor: Anchor, mats: SlotMats | null, filter?: (top: boolean) => boolean) => {
    for (const p of expandParts(parts, anchor)) {
      if (filter && !filter(p.top)) continue;
      const mat = p.mat === 'main' || p.mat === 'mainD' || p.mat === 'accent' ? (mats ?? topMats)[p.mat] : shared[p.mat];
      out[p.anchor].push({ anchor: p.anchor, geo: p.geo, mat, pos: p.pos, rot: p.rot, scl: p.scl });
    }
  };

  add(BODY_PARTS, 'torso', null);
  const mode = hatHairMode(hat?.style ?? null);
  if (mode !== 'hide') add(hairParts(look.hairStyle), 'head', null, mode === 'flatten' ? (isTop) => !isTop : undefined);
  if (hat) add(hatParts(hat.style), 'head', slotMats(hat));
  add(topParts(top.style), 'torso', topMats);
  add(bottomParts(bottom.style), 'torso', slotMats(bottom));
  add(shoeParts(shoes ? shoes.style : null), 'legL', shoes ? slotMats(shoes) : null);
  if (acc) add(accessoryParts(acc.style), 'torso', slotMats(acc));
  return out;
}

function Parts({ list, castShadow }: { list: Entry[]; castShadow: boolean }) {
  return (
    <>
      {list.map((e, i) => (
        <mesh key={i} geometry={e.geo} material={e.mat} position={e.pos} rotation={e.rot} scale={e.scl} castShadow={castShadow} />
      ))}
    </>
  );
}

const EYE_X = 0.088;
const EYE_Y = -0.02;
const EYE_Z = 0.229;

export interface AvatarProps {
  look: AvatarLook;
  equipped: EquippedOutfit;
  anim: AvatarAnim;
  scale?: number;
  /** Optional per-frame driver; overrides `anim` when given. */
  controller?: AvatarController;
  castShadow?: boolean;
}

export const Avatar = memo(function Avatar({ look, equipped, anim, scale = 1, controller, castShadow = false }: AvatarProps) {
  const entries = useMemo(() => buildEntries(look, equipped), [look, equipped]);
  const face = useMemo(
    () => ({
      eye: toonMaterial(look.eyeColor),
      shine: toonMaterial('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.7 }),
      blush: toonMaterial('#ff9fb4', { opacity: 0.55 }),
      mouth: toonMaterial('#7a3b44')
    }),
    [look.eyeColor]
  );

  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const cape = useRef<THREE.Group>(null);
  const wingL = useRef<THREE.Group>(null);
  const wingR = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  const eyeL = useRef<THREE.Group>(null);
  const eyeR = useRef<THREE.Group>(null);
  const smile = useRef<THREE.Mesh>(null);
  const open = useRef<THREE.Mesh>(null);

  const st = useRef({
    pose: { ...REST_POSE } as Pose,
    target: { ...REST_POSE } as Pose,
    anim: anim as AvatarAnim,
    token: -1,
    startedAt: 0,
    phase: 0,
    nextBlink: 1.5 + Math.random() * 2,
    blinkAt: -10
  });

  useFrame((state, rawDt) => {
    const s = st.current;
    const dt = Math.min(rawDt, 0.1);
    const t = state.clock.elapsedTime;
    const wanted = controller ? controller.anim : anim;
    const token = controller ? controller.token : 0;
    const intensity = controller ? controller.intensity : 1;
    if (wanted !== s.anim || token !== s.token) {
      s.anim = wanted;
      s.token = token;
      s.startedAt = t;
    }
    const animTime = t - s.startedAt;
    s.phase += phaseSpeed(s.anim) * dt;
    const reduced = getSettings().reducedMotion;
    targetPose(s.anim, { time: t, animTime, phase: s.phase, intensity, reduced }, s.target);
    blendPose(s.pose, s.target, dt, s.anim === 'cheer' && animTime < animDuration('cheer', intensity));
    const p = s.pose;

    if (root.current) {
      root.current.position.y = p.rootY;
      root.current.rotation.y = p.rootYaw;
    }
    if (body.current) {
      body.current.position.y = 0.27 + p.bob;
      body.current.rotation.x = p.lean;
      const inv = 1 / Math.sqrt(Math.max(0.5, p.squash));
      body.current.scale.set(inv, p.squash, inv);
    }
    if (head.current) head.current.rotation.set(p.headPitch, p.headYaw, p.headRoll);
    if (armL.current) armL.current.rotation.set(p.armLX, 0, p.armLZ);
    if (armR.current) armR.current.rotation.set(p.armRX, 0, p.armRZ);
    if (legL.current) legL.current.rotation.x = p.legLX;
    if (legR.current) legR.current.rotation.x = p.legRX;

    const flap = Math.sin(t * (3 + 9 * p.flutter));
    if (cape.current) cape.current.rotation.x = 0.06 + p.flutter * 0.38 + flap * 0.04 * p.flutter + p.lean * 0.5;
    if (wingL.current) wingL.current.rotation.y = 0.35 + (0.15 + 0.3 * p.flutter) * flap;
    if (wingR.current) wingR.current.rotation.y = -(0.35 + (0.15 + 0.3 * p.flutter) * flap);
    if (tail.current) {
      tail.current.rotation.x = 0.15 + p.flutter * 0.35 - p.headPitch;
      tail.current.rotation.z = Math.sin(s.phase * 0.5 + t * 1.3) * (0.06 + 0.12 * p.flutter);
    }

    if (t >= s.nextBlink) {
      s.blinkAt = t;
      s.nextBlink = t + 2.2 + Math.random() * 3.3;
    }
    const eyeY = Math.max(0.1, 1 - blinkAmount(t - s.blinkAt)) * (1 - 0.7 * p.squint);
    if (eyeL.current) eyeL.current.scale.y = eyeY;
    if (eyeR.current) eyeR.current.scale.y = eyeY;
    const mouthOpen = p.mouth > 0.35;
    if (smile.current) smile.current.visible = !mouthOpen;
    if (open.current) {
      open.current.visible = mouthOpen;
      open.current.scale.set(1, 0.5 + p.mouth * 0.8, 0.5);
    }
  });

  return (
    <group scale={scale}>
      <group ref={root}>
        <group ref={legL} position={[0.075, 0.27, 0]}>
          <Parts list={entries.legL} castShadow={castShadow} />
        </group>
        <group ref={legR} position={[-0.075, 0.27, 0]}>
          <Parts list={entries.legR} castShadow={castShadow} />
        </group>
        <group ref={body} position={[0, 0.27, 0]}>
          <group position={[0, -0.27, 0]}>
            <Parts list={entries.torso} castShadow={castShadow} />
            <group ref={armL} position={[0.165, 0.53, 0]}>
              <Parts list={entries.armL} castShadow={castShadow} />
            </group>
            <group ref={armR} position={[-0.165, 0.53, 0]}>
              <Parts list={entries.armR} castShadow={castShadow} />
            </group>
            <group ref={cape} position={[0, 0.585, 0]}>
              <Parts list={entries.cape} castShadow={castShadow} />
            </group>
            <group ref={wingL} position={[0.05, 0.46, -0.15]}>
              <Parts list={entries.wingL} castShadow={false} />
            </group>
            <group ref={wingR} position={[-0.05, 0.46, -0.15]}>
              <Parts list={entries.wingR} castShadow={false} />
            </group>
            <group ref={head} position={[0, 0.585, 0]}>
              <group position={[0, 0.245, 0]}>
                <Parts list={entries.head} castShadow={castShadow} />
                <group ref={tail} position={[0, 0.1, -0.25]}>
                  <Parts list={entries.tail} castShadow={castShadow} />
                </group>
                {/* face */}
                <group ref={eyeL} position={[EYE_X, EYE_Y, EYE_Z]} rotation={[0, 0.37, 0]}>
                  <mesh geometry={G.sphere(0.037, 14, 10)} material={face.eye} scale={[0.78, 1.12, 0.42]} />
                  <mesh geometry={G.sphere(0.012, 8, 6)} material={face.shine} position={[0.011, 0.016, 0.013]} />
                </group>
                <group ref={eyeR} position={[-EYE_X, EYE_Y, EYE_Z]} rotation={[0, -0.37, 0]}>
                  <mesh geometry={G.sphere(0.037, 14, 10)} material={face.eye} scale={[0.78, 1.12, 0.42]} />
                  <mesh geometry={G.sphere(0.012, 8, 6)} material={face.shine} position={[0.011, 0.016, 0.013]} />
                </group>
                <mesh ref={smile} geometry={G.torus(0.024, 0.0065, Math.PI)} material={face.mouth} position={[0, -0.093, 0.232]} rotation={[-0.38, 0, Math.PI]} />
                <mesh ref={open} geometry={G.sphere(0.026, 12, 8)} material={face.mouth} position={[0, -0.1, 0.226]} rotation={[-0.38, 0, 0]} visible={false} />
                {look.blush && (
                  <>
                    <mesh geometry={G.sphere(0.042, 12, 8)} material={face.blush} position={[0.148, -0.07, 0.19]} rotation={[0, 0.66, 0]} scale={[1, 0.6, 0.3]} />
                    <mesh geometry={G.sphere(0.042, 12, 8)} material={face.blush} position={[-0.148, -0.07, 0.19]} rotation={[0, -0.66, 0]} scale={[1, 0.6, 0.3]} />
                  </>
                )}
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
});
