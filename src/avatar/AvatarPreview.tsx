/**
 * Live preview of the avatar (DOM + its own small <Canvas>). OWNER: avatar.
 * Drag to turn, pinch / wheel / button to move in on the face. Colours match the island: same light, no tone mapping.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type * as THREE from 'three';
import { bus } from '../core/events';
import { getSettings } from '../core/settings';
import type { AvatarAnim, AvatarLook, EquippedOutfit } from '../core/types';
import { Avatar, type AvatarController } from './Avatar';
import { headHeight } from './bodySpace';
import { useAvatar } from './store';
import { STUDIO, STUDIO_SUN } from './studio';
import { canUseWebGL } from './webgl';
import type { Dyes } from './wear';
import './avatar.css';

interface Spin {
  angle: number;
  velocity: number;
  dragging: boolean;
  resumeAt: number;
  /** Where the view should be, 0 = whole body .. 1 = face, and where it is now. */
  zoomTo: number;
  zoom: number;
}

const FOV = 24;
const TAN = Math.tan((FOV * Math.PI) / 360);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function Turntable({ spin, look, equipped, dyes, controller, rest }: { spin: Spin; look: AvatarLook; equipped: EquippedOutfit; dyes: Dyes; controller: AvatarController; rest: number }) {
  const group = useRef<THREE.Group>(null);
  const camera = useThree((s) => s.camera);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const head = headHeight(look);
  // Room for whatever is on the head.
  const hat = equipped.hat ? 1 : 0;
  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    if (!spin.dragging) {
      if (Math.abs(spin.velocity) > 0.05) {
        spin.angle += spin.velocity * dt;
        spin.velocity *= Math.exp(-dt * 4);
      } else if (performance.now() >= spin.resumeAt) {
        // Drift back to face the player, turning gently from side to side.
        const sway = getSettings().reducedMotion ? 0 : 0.28 * Math.sin(state.clock.elapsedTime * 0.55);
        const target = rest + sway;
        const d = Math.atan2(Math.sin(target - spin.angle), Math.cos(target - spin.angle));
        spin.angle += d * (1 - Math.exp(-dt * 2.2));
      }
    }
    if (group.current) group.current.rotation.y = spin.angle;
    spin.zoom += (spin.zoomTo - spin.zoom) * (getSettings().reducedMotion ? 1 : 1 - Math.exp(-dt * 7));
    const z = spin.zoom;
    // Half-heights that must fit: hats and raised arms for the body, hair for the face.
    const tall = head + 0.36 + 0.14 * hat;
    const y = mix(tall / 2 - 0.02, head - 0.005 + 0.075 * hat, z);
    const half = mix(tall / 2 + 0.05, 0.33 + 0.085 * hat, z);
    const wide = mix(0.46, 0.36, z);
    const dist = Math.max(half, wide / aspect) / TAN;
    camera.position.set(0, y + dist * mix(0.1, 0.05, z), dist);
    camera.lookAt(0, y, 0);
  });
  return (
    <group ref={group}>
      <Avatar look={look} equipped={equipped} dyes={dyes} anim="idle" controller={controller} stage="studio" faceRes={512} />
    </group>
  );
}

/** Flat SVG stand-in when WebGL is unavailable. */
function FlatPortrait({ look }: { look: AvatarLook }) {
  return (
    <svg className="wd-flat" viewBox="0 0 100 100" aria-hidden="true">
      <ellipse cx="50" cy="88" rx="20" ry="12" fill="#fdf3e1" />
      <circle cx="50" cy="50" r="27" fill={look.skin} />
      <path d="M23 50a27 27 0 0154 0c-6-10-16-14-27-14S29 40 23 50z" fill={look.hairColor} />
      <ellipse cx="41" cy="54" rx="3" ry="4.2" fill={look.eyeColor} />
      <ellipse cx="59" cy="54" rx="3" ry="4.2" fill={look.eyeColor} />
      <path d="M46 63q4 3.5 8 0" stroke="#7a3b44" strokeWidth="2" fill="none" strokeLinecap="round" />
      {look.blush && (
        <>
          <ellipse cx="34" cy="61" rx="4.5" ry="2.6" fill={look.blushColor} opacity="0.6" />
          <ellipse cx="66" cy="61" rx="4.5" ry="2.6" fill={look.blushColor} opacity="0.6" />
        </>
      )}
    </svg>
  );
}

export interface AvatarPreviewProps {
  look?: AvatarLook;
  equipped?: EquippedOutfit;
  dyes?: Dyes;
  /** CSS pixel size of a square preview. Omit to fill the parent. */
  size?: number;
  /** Fixed animation; default idle with a greeting wave and a happy hop on outfit changes. */
  anim?: AvatarAnim;
  /** Move in on the face. Changing it glides there; pinching or scrolling can still adjust. */
  face?: boolean;
  /** Called when a gesture crosses between whole body and face. */
  onFaceChange?: (face: boolean) => void;
  /** Turn the model shows at rest, radians (e.g. Math.PI for backpacks). */
  turn?: number;
  /** Overlay controls. */
  children?: ReactNode;
}

export function AvatarPreview({ look: lookProp, equipped: equippedProp, dyes: dyesProp, size, anim, face = false, onFaceChange, turn = 0, children }: AvatarPreviewProps) {
  const storeLook = useAvatar((s) => s.look);
  const storeEquipped = useAvatar((s) => s.equipped);
  const storeDyes = useAvatar((s) => s.dyes);
  const look = lookProp ?? storeLook;
  const equipped = equippedProp ?? storeEquipped;
  const dyes = dyesProp ?? storeDyes;
  const spin = useRef<Spin>({ angle: 0, velocity: 0, dragging: false, resumeAt: 0, zoomTo: face ? 1 : 0, zoom: face ? 1 : 0 }).current;
  const controller = useRef<AvatarController>({ anim: anim ?? 'wave', intensity: 1, token: 0 }).current;
  const pointers = useRef(new Map<number, { x: number; y: number }>()).current;
  const gesture = useRef({ lastT: 0, pinch: 0 });
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    spin.zoomTo = face ? 1 : 0;
  }, [face, spin]);
  useEffect(() => {
    // Show the side that matters right away.
    spin.velocity = 0;
    spin.resumeAt = 0;
  }, [turn, spin]);

  const zoomBy = useRef<(d: number) => void>(() => undefined);
  zoomBy.current = (d) => {
    spin.zoomTo = Math.max(0, Math.min(1, spin.zoomTo + d));
    const now = spin.zoomTo > 0.5;
    if (now !== face) onFaceChange?.(now);
  };
  useEffect(() => {
    const el = stage.current;
    if (!el || !onFaceChange) return;
    // Not passive: the page must not scroll while zooming the preview.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomBy.current(-Math.sign(e.deltaY) * 0.34);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onFaceChange]);

  useEffect(() => {
    if (anim) {
      controller.anim = anim;
      return;
    }
    let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      controller.anim = 'idle';
      timer = null;
    }, 1700);
    const off = bus.on('avatar:outfitChanged', () => {
      controller.anim = 'cheer';
      controller.intensity = 0.6;
      controller.token += 1;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        controller.anim = 'idle';
        timer = null;
      }, 1100);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [anim, controller]);

  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gesture.current.lastT = performance.now();
    if (pointers.size === 2) gesture.current.pinch = spread();
    spin.dragging = true;
    spin.velocity = 0;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.size >= 2) {
      const d = spread();
      if (onFaceChange) zoomBy.current((d - gesture.current.pinch) / 110);
      gesture.current.pinch = d;
      return;
    }
    const nowMs = performance.now();
    const dtS = Math.max(0.008, (nowMs - gesture.current.lastT) / 1000);
    const delta = dx * 0.012;
    spin.angle += delta;
    spin.velocity = delta / dtS;
    gesture.current.lastT = nowMs;
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.delete(e.pointerId) || pointers.size) return;
    spin.dragging = false;
    // A finger that rested before lifting should not fling the model.
    spin.velocity = performance.now() - gesture.current.lastT > 90 ? 0 : Math.max(-8, Math.min(8, spin.velocity));
    spin.resumeAt = performance.now() + 6000;
  };

  const gl = canUseWebGL();
  return (
    <div
      ref={stage}
      className={`wd-preview${size === undefined ? ' wd-preview--fill' : ''}`}
      style={size === undefined ? undefined : { width: size, height: size }}
      onPointerDown={gl ? onDown : undefined}
      onPointerMove={gl ? onMove : undefined}
      onPointerUp={gl ? onUp : undefined}
      onPointerCancel={gl ? onUp : undefined}
    >
      <div className="wd-preview__pic" role="img" aria-label={`${look.name}'s avatar preview. Drag to turn.`}>
        {gl ? (
          <Canvas flat frameloop="always" dpr={[1, 2]} gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }} camera={{ fov: FOV, near: 0.1, far: 30 }} style={{ background: 'transparent' }}>
            <hemisphereLight args={[STUDIO.hemiSky, STUDIO.hemiGround, STUDIO.hemiIntensity]} />
            <directionalLight position={STUDIO_SUN} color={STUDIO.sunColor} intensity={STUDIO.sunIntensity} />
            <Turntable spin={spin} look={look} equipped={equipped} dyes={dyes} controller={controller} rest={turn} />
          </Canvas>
        ) : (
          <FlatPortrait look={look} />
        )}
      </div>
      {children}
    </div>
  );
}
