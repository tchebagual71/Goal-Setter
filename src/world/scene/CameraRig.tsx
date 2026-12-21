/** Tilted fixed camera following the player, wheel/pinch zoom in a small range. Never rotates. */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { inputState } from '../../core/input';
import { aspectDistance, cameraOffset, clampZoom, dampFactor, ZOOM_DEFAULT, zoomFromPinch, zoomFromWheel } from '../camera';
import { playerRuntime, worldRuntime } from '../store';

export function CameraRig() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const zoom = useRef(ZOOM_DEFAULT);
  const zoomGoal = useRef(ZOOM_DEFAULT);
  const seq = useRef(-1);
  const camY = useRef(0);

  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera && camera.fov !== 32) {
      camera.fov = 32;
      camera.updateProjectionMatrix();
    }
  }, [camera]);

  useEffect(() => {
    const el = gl.domElement;
    const touches = new Map<number, { x: number; y: number }>();
    let pinchStart = 0;
    let zoomStart = ZOOM_DEFAULT;
    const spread = () => {
      const [a, b] = [...touches.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const onWheel = (e: WheelEvent) => {
      if (inputState.blocked) return;
      e.preventDefault();
      zoomGoal.current = zoomFromWheel(zoomGoal.current, e.deltaY);
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        pinchStart = spread();
        zoomStart = zoomGoal.current;
        worldRuntime.lastPinchAt = performance.now();
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2 && pinchStart > 0) {
        zoomGoal.current = zoomFromPinch(zoomStart, spread() / pinchStart);
        worldRuntime.lastPinchAt = performance.now();
      }
    };
    const onUp = (e: PointerEvent) => {
      if (touches.size === 2) worldRuntime.lastPinchAt = performance.now();
      touches.delete(e.pointerId);
      if (touches.size < 2) pinchStart = 0;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [gl]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const tx = playerRuntime.x + worldRuntime.velX * 0.32;
    const tz = playerRuntime.z + worldRuntime.velZ * 0.32;
    const ty = playerRuntime.y * 0.6;
    if (seq.current !== worldRuntime.teleportSeq) {
      seq.current = worldRuntime.teleportSeq;
      worldRuntime.camX = tx;
      worldRuntime.camZ = tz;
      camY.current = ty;
    } else {
      const k = dampFactor(4.2, dt);
      worldRuntime.camX += (tx - worldRuntime.camX) * k;
      worldRuntime.camZ += (tz - worldRuntime.camZ) * k;
      camY.current += (ty - camY.current) * dampFactor(3, dt);
    }
    zoomGoal.current = clampZoom(zoomGoal.current);
    zoom.current += (zoomGoal.current - zoom.current) * dampFactor(8, dt);
    const off = cameraOffset(aspectDistance(zoom.current, size.width / Math.max(1, size.height)));
    camera.position.set(worldRuntime.camX + off.x, camY.current + off.y, worldRuntime.camZ + off.z);
    camera.lookAt(worldRuntime.camX, camY.current, worldRuntime.camZ);
  });

  return null;
}
