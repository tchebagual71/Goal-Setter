/** Small scene helpers: blob shadow, tap target ring, adaptive quality, shader warm-up. */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { getSettings, useSettings } from '../../core/settings';
import { frameGovernor } from '../../core/three/FrameGovernor';
import { toonMaterial } from '../../core/three/toon';
import { getIslandData } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import { useWorld, worldRuntime } from '../store';

const blobGeo = new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2);

/** Soft round contact shadow (no shadow maps). Place at the feet of a character/object. */
export function BlobShadow({ radius = 0.45, opacity = 0.22, y = 0.03 }: { radius?: number; opacity?: number; y?: number }) {
  const mat = toonMaterial('#24323f', { opacity: Math.round(opacity * 100) / 100 });
  return <mesh geometry={blobGeo} material={mat} position={[0, y, 0]} scale={[radius * 2, 1, radius * 2]} renderOrder={2} />;
}

const ringGeo = new THREE.RingGeometry(0.32, 0.45, 24).rotateX(-Math.PI / 2);

/** Pulsing ring at the tap-to-walk target. */
export function TapMarker() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    const mt = worldRuntime.moveTarget;
    m.visible = !!mt && worldRuntime.showMarker;
    if (!mt || !m.visible) return;
    const w = useWorld.getState();
    const pulse = getSettings().reducedMotion ? 1 : 1 + Math.sin(state.clock.elapsedTime * 7) * 0.12;
    m.position.set(mt.x, (w.location === 'home' ? 0 : terrainHeight(getIslandData(w.currentIsland), mt.x, mt.z)) + 0.06, mt.z);
    m.scale.setScalar(pulse);
  });
  return <mesh ref={ref} geometry={ringGeo} material={toonMaterial('#ffffff', { opacity: 0.85 })} visible={false} renderOrder={3} />;
}

/**
 * Adaptive quality: with quality 'auto', lowers DPR (toward 1) and particle counts when frames are slow (> 20 ms),
 * and raises them back when comfortable.
 */
export function AdaptiveQuality() {
  const setDpr = useThree((s) => s.setDpr);
  const quality = useSettings((s) => s.settings.quality);
  const st = useRef({ acc: 0, frames: 0, dpr: 1, max: 1.75, good: 0 });

  useEffect(() => {
    const device = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const s = st.current;
    if (quality === 'low') {
      s.dpr = Math.min(device, 0.85);
      worldRuntime.particleScale = 0.45;
    } else if (quality === 'high') {
      s.dpr = Math.min(device, 2);
      worldRuntime.particleScale = 1;
    } else {
      s.max = Math.min(device, 1.75);
      s.dpr = s.max;
      worldRuntime.particleScale = 1;
    }
    s.acc = 0;
    s.frames = 0;
    s.good = 0;
    setDpr(s.dpr);
  }, [quality, setDpr]);

  useFrame((_, dt) => {
    if (quality !== 'auto') return;
    const s = st.current;
    if (frameGovernor.throttled) {
      // Deliberately reduced frame rate behind a panel: not a performance signal.
      s.acc = 0;
      s.frames = 0;
      return;
    }
    s.acc += dt;
    s.frames++;
    if (s.acc < 2) return;
    const avg = s.acc / s.frames;
    s.acc = 0;
    s.frames = 0;
    if (avg > 0.1) return; // tab was hidden or paused
    if (avg > 0.02) {
      s.good = 0;
      worldRuntime.particleScale = Math.max(0.4, worldRuntime.particleScale - 0.2);
      if (s.dpr > 1) {
        s.dpr = Math.max(1, s.dpr - 0.25);
        setDpr(s.dpr);
      }
    } else if (avg < 0.0145) {
      s.good++;
      if (s.good >= 3) {
        s.good = 0;
        worldRuntime.particleScale = Math.min(1, worldRuntime.particleScale + 0.2);
        if (s.dpr < s.max) {
          s.dpr = Math.min(s.max, s.dpr + 0.25);
          setDpr(s.dpr);
        }
      }
    }
  });
  return null;
}

/**
 * Compiles every shader the current place uses as soon as it is mounted, including the ones on objects that
 * are still hidden (night-only light pools, halos, fireflies). Island travel and the home door mount their
 * scene while the transition covers the screen, so the compile lands there instead of as a hitch on the first
 * frame something new becomes visible.
 */
export function ShaderWarmup({ place }: { place: string }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    gl.compile(scene, camera);
  }, [gl, scene, camera, place]);
  return null;
}
