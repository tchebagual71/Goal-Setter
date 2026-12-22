/** Small scene helpers: blob shadow, tap target ring, adaptive quality, shader warm-up. */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { onAppPause, onAppResume } from '../../core/platform';
import { getSettings, useSettings } from '../../core/settings';
import { frameGovernor } from '../../core/three/FrameGovernor';
import { toonMaterial } from '../../core/three/toon';
import { getIslandData } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import { qualityState, resetWindow, stepQuality, type QualityState } from '../quality';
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
 * Applies the quality setting: fixed tiers for low and high; 'auto' follows the measured frame rate (quality.ts):
 * resolution (toward DPR 1) and particles first, then the shader extras.
 */
export function AdaptiveQuality() {
  const setDpr = useThree((s) => s.setDpr);
  const quality = useSettings((s) => s.settings.quality);
  const st = useRef<QualityState | null>(null);

  useEffect(() => {
    const device = window.devicePixelRatio || 1;
    worldRuntime.extras = quality !== 'low';
    worldRuntime.particleScale = quality === 'low' ? 0.45 : 1;
    st.current = null;
    if (quality !== 'auto') {
      setDpr(quality === 'low' ? Math.min(device, 0.85) : Math.min(device, 2));
      return;
    }
    const s = qualityState(Math.min(device, 1.75));
    st.current = s;
    setDpr(s.dpr);
    // Time away is not a frame rate.
    const reset = () => resetWindow(s);
    const offPause = onAppPause(reset);
    const offResume = onAppResume(reset);
    return () => {
      offPause();
      offResume();
    };
  }, [quality, setDpr]);

  useFrame((_, dt) => {
    const s = st.current;
    if (!s) return;
    const dpr = s.dpr;
    if (!stepQuality(s, dt, frameGovernor.throttled)) return;
    worldRuntime.particleScale = s.particles;
    worldRuntime.extras = s.extras;
    if (s.dpr !== dpr) setDpr(s.dpr);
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
