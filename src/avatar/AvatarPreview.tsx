/**
 * Self-contained turntable preview of the avatar (DOM + its own small <Canvas>). OWNER: avatar.
 * Used by the wardrobe and the onboarding character creator. Drag to rotate.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type * as THREE from 'three';
import { bus } from '../core/events';
import type { AvatarAnim, AvatarLook, EquippedOutfit } from '../core/types';
import { Avatar, type AvatarController } from './Avatar';
import { useAvatar } from './store';
import './avatar.css';

let webgl: boolean | null = null;
/** True when the browser can create a WebGL context (false in jsdom and very old devices). */
export function canUseWebGL(): boolean {
  if (webgl !== null) return webgl;
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof WebGLRenderingContext === 'undefined') {
    webgl = false;
    return webgl;
  }
  try {
    const c = document.createElement('canvas');
    const ctx = c.getContext('webgl2') ?? c.getContext('webgl');
    webgl = !!ctx;
    // Release the probe context right away (browsers cap live WebGL contexts).
    ctx?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
}

interface Spin {
  angle: number;
  velocity: number;
  dragging: boolean;
  resumeAt: number;
}

const AUTO_SPEED = 0.45;

function Turntable({ spin, look, equipped, controller }: { spin: Spin; look: AvatarLook; equipped: EquippedOutfit; controller: AvatarController }) {
  const group = useRef<THREE.Group>(null);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.lookAt(0, 0.56, 0);
  }, [camera]);
  useFrame((_state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    if (!spin.dragging) {
      if (Math.abs(spin.velocity) > 0.01) {
        spin.angle += spin.velocity * dt;
        spin.velocity *= Math.exp(-dt * 4);
      } else if (performance.now() >= spin.resumeAt) {
        spin.angle += AUTO_SPEED * dt;
      }
    }
    if (group.current) group.current.rotation.y = spin.angle;
  });
  return (
    <group ref={group}>
      <Avatar look={look} equipped={equipped} anim="idle" controller={controller} />
    </group>
  );
}

/** Flat SVG stand-in when WebGL is unavailable. */
function FlatPortrait({ look, size }: { look: AvatarLook; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <ellipse cx="50" cy="88" rx="20" ry="12" fill="#fdf3e1" />
      <circle cx="50" cy="50" r="27" fill={look.skin} />
      <path d="M23 50a27 27 0 0154 0c-6-10-16-14-27-14S29 40 23 50z" fill={look.hairColor} />
      <ellipse cx="41" cy="54" rx="3" ry="4.2" fill={look.eyeColor} />
      <ellipse cx="59" cy="54" rx="3" ry="4.2" fill={look.eyeColor} />
      <path d="M46 63q4 3.5 8 0" stroke="#7a3b44" strokeWidth="2" fill="none" strokeLinecap="round" />
      {look.blush && (
        <>
          <ellipse cx="34" cy="61" rx="4.5" ry="2.6" fill="#ff9fb4" opacity="0.6" />
          <ellipse cx="66" cy="61" rx="4.5" ry="2.6" fill="#ff9fb4" opacity="0.6" />
        </>
      )}
    </svg>
  );
}

export interface AvatarPreviewProps {
  look?: AvatarLook;
  equipped?: EquippedOutfit;
  /** CSS pixel size of the square preview. */
  size?: number;
  /** Fixed animation; default idle with a greeting wave and a happy hop on outfit changes. */
  anim?: AvatarAnim;
}

export function AvatarPreview({ look: lookProp, equipped: equippedProp, size = 200, anim }: AvatarPreviewProps) {
  const storeLook = useAvatar((s) => s.look);
  const storeEquipped = useAvatar((s) => s.equipped);
  const look = lookProp ?? storeLook;
  const equipped = equippedProp ?? storeEquipped;
  const spin = useRef<Spin>({ angle: 0, velocity: 0, dragging: false, resumeAt: 0 }).current;
  const controller = useRef<AvatarController>({ anim: anim ?? 'wave', intensity: 1, token: 0 }).current;
  const drag = useRef({ x: 0, lastT: 0, id: -1 });

  useEffect(() => {
    if (anim) {
      controller.anim = anim;
      return;
    }
    let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      controller.anim = 'idle';
      timer = null;
    }, 1600);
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

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    drag.current = { x: e.clientX, lastT: performance.now(), id: e.pointerId };
    spin.dragging = true;
    spin.velocity = 0;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!spin.dragging || e.pointerId !== drag.current.id) return;
    const dx = e.clientX - drag.current.x;
    const nowMs = performance.now();
    const dtS = Math.max(0.008, (nowMs - drag.current.lastT) / 1000);
    const delta = dx * 0.014;
    spin.angle += delta;
    spin.velocity = delta / dtS;
    drag.current.x = e.clientX;
    drag.current.lastT = nowMs;
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== drag.current.id) return;
    spin.dragging = false;
    spin.velocity = Math.max(-8, Math.min(8, spin.velocity));
    spin.resumeAt = performance.now() + 2200;
    drag.current.id = -1;
  };

  const gl = canUseWebGL();
  return (
    <div
      className="wd-preview"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${look.name}'s avatar preview. Drag to turn.`}
      onPointerDown={gl ? onDown : undefined}
      onPointerMove={gl ? onMove : undefined}
      onPointerUp={gl ? onUp : undefined}
      onPointerCancel={gl ? onUp : undefined}
    >
      {gl ? (
        <Canvas
          frameloop="always"
          dpr={[1, 1.5]}
          gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
          camera={{ fov: 26, near: 0.1, far: 20, position: [0, 0.78, 3.05] }}
          style={{ background: 'transparent' }}
        >
          <ambientLight intensity={1.15} />
          <hemisphereLight args={['#fff6e6', '#cfe8f0', 0.6]} />
          <directionalLight position={[2.5, 4, 3]} intensity={1.7} />
          <Turntable spin={spin} look={look} equipped={equipped} controller={controller} />
        </Canvas>
      ) : (
        <FlatPortrait look={look} size={size} />
      )}
    </div>
  );
}
