/** Tilted fixed camera following the player. Three zoom levels (button / Z / wheel / pinch). Never rotates. */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { bus } from '../../core/events';
import { inputState } from '../../core/input';
import { getSettings } from '../../core/settings';
import { frameActivity } from '../../core/three/FrameGovernor';
import { cameraOffset, CAMERA_PITCH, dampFactor, pitchForDistance, stageFraction, stageShift } from '../camera';
import { homeCameraFit, homeCameraTarget } from '../home';
import { currentHomeArea, playerRuntime, useWorld, worldRuntime } from '../store';
import { lookHeight, PinchTracker, stepZoomLevel, WheelStepper, ZOOM_DISTANCES, zoomDistance } from '../zoom';

/** Wheel / pinch: move one level closer (-1) or farther (1); 0 and moves past either end do nothing. */
function stepZoom(dir: -1 | 0 | 1): void {
  if (dir === 0) return;
  const st = useWorld.getState();
  const next = stepZoomLevel(st.zoomLevel, dir);
  if (next !== st.zoomLevel) st.setZoomLevel(next);
}

export function CameraRig() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  /** Current (animated) camera distance; negative until the first frame snaps it to the saved level. */
  const dist = useRef(-1);
  const seq = useRef(-1);
  const camY = useRef(0);
  /** Celebration staging: cards on screen, the screen fraction the avatar should slide down, and a poll timer. */
  const stage = useRef({ cards: 0, fraction: 0, timer: 0 });

  // While a celebration card is docked to the top of a phone screen, the avatar slides into the space below it.
  useEffect(() => {
    const offStart = bus.on('celebration:start', () => {
      stage.current.cards++;
      stage.current.timer = 0;
    });
    const offEnd = bus.on('celebration:end', () => {
      stage.current.cards = Math.max(0, stage.current.cards - 1);
      stage.current.timer = 0;
    });
    return () => {
      offStart();
      offEnd();
    };
  }, []);

  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera && camera.fov !== 32) {
      camera.fov = 32;
      camera.updateProjectionMatrix();
    }
  }, [camera]);

  useEffect(() => {
    const el = gl.domElement;
    // Without this the browser claims two-finger gestures for its own page zoom: the touches are cancelled,
    // the whole UI is magnified and the joystick ends up off-screen. The game handles pinches itself.
    const prevTouchAction = el.style.touchAction;
    el.style.touchAction = 'none';
    const pinch = new PinchTracker();
    const wheel = new WheelStepper();
    const markPinch = () => {
      worldRuntime.lastPinchAt = performance.now();
    };
    const onWheel = (e: WheelEvent) => {
      if (inputState.blocked) return;
      e.preventDefault();
      stepZoom(wheel.push(e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, performance.now()));
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      pinch.down(e.pointerId, e.clientX, e.clientY, e.isPrimary);
      if (pinch.gesture) markPinch();
    };
    const onMove = (e: PointerEvent) => {
      if (pinch.count === 0) return;
      const dir = pinch.move(e.pointerId, e.clientX, e.clientY);
      if (pinch.gesture) markPinch();
      if (!inputState.blocked) stepZoom(dir);
    };
    const onUp = (e: PointerEvent) => {
      if (pinch.up(e.pointerId)) markPinch();
    };
    const onReset = () => {
      if (pinch.gesture) markPinch();
      pinch.reset();
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') onReset();
    };
    // Safari's own pinch gesture events (page zoom) — never wanted over the world.
    const onGesture = (e: Event) => e.preventDefault();
    // A long-press on the world (holding a tap-to-walk, resting a thumb) must not pop the browser's context
    // menu, image callout or text selection.
    const onContextMenu = (e: Event) => e.preventDefault();
    const prevCallout = el.style.getPropertyValue('-webkit-touch-callout');
    const prevSelect = el.style.userSelect;
    el.style.setProperty('-webkit-touch-callout', 'none');
    el.style.setProperty('-webkit-user-select', 'none');
    el.style.userSelect = 'none';
    el.addEventListener('contextmenu', onContextMenu);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('gesturestart', onGesture);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onReset);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      el.style.touchAction = prevTouchAction;
      el.style.setProperty('-webkit-touch-callout', prevCallout);
      el.style.setProperty('-webkit-user-select', prevSelect);
      el.style.userSelect = prevSelect;
      el.removeEventListener('contextmenu', onContextMenu);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('gesturestart', onGesture);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onReset);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [gl]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const aspect = size.width / Math.max(1, size.height);
    const world = useWorld.getState();
    // Indoors the camera never pulls back past the point where the whole room fits, and stays on the room.
    const room = world.location === 'home' ? currentHomeArea() : null;
    const goal = room ? Math.min(zoomDistance(world.zoomLevel, aspect), homeCameraFit(room, aspect)) : zoomDistance(world.zoomLevel, aspect);
    if (dist.current < 0) dist.current = goal;
    // Lead the player a little in the direction of travel; less when zoomed in so they stay well framed.
    const lead = 0.32 * Math.min(1, dist.current / ZOOM_DISTANCES[1]);
    let tx = playerRuntime.x + worldRuntime.velX * lead;
    let tz = playerRuntime.z + worldRuntime.velZ * lead;
    if (room) {
      const t = homeCameraTarget(room, playerRuntime.x, playerRuntime.z, goal, aspect);
      tx = t.x;
      tz = t.z;
    }
    // Celebration staging (see above). The card is DOM owned by juice; its edge is read a few times a second.
    const sg = stage.current;
    sg.timer -= dt;
    if (sg.timer <= 0) {
      sg.timer = 0.2;
      const card = sg.cards > 0 ? document.querySelector(".cel-root[data-docked='true'] .cel-card") : null;
      sg.fraction = card ? stageFraction(card.getBoundingClientRect().bottom, size.height) : 0;
    }
    if (sg.fraction > 0) tz -= stageShift(dist.current, room ? CAMERA_PITCH : pitchForDistance(dist.current), sg.fraction);
    const ty = playerRuntime.y * 0.6;
    // Tell the frame governor whether anything is in motion (it drops the world to ~30 fps when all is still).
    frameActivity.playerMoving = playerRuntime.moving || worldRuntime.moveTarget !== null || Math.abs(worldRuntime.velX) + Math.abs(worldRuntime.velZ) > 0.01 || Math.hypot(inputState.move.x, inputState.move.y) > 0.08;
    frameActivity.traveling = world.traveling;
    frameActivity.cameraMoving =
      seq.current !== worldRuntime.teleportSeq ||
      Math.abs(tx - worldRuntime.camX) + Math.abs(tz - worldRuntime.camZ) + Math.abs(ty - camY.current) > 0.004 ||
      Math.abs(goal - dist.current) > 0.004;
    if (seq.current !== worldRuntime.teleportSeq) {
      // Teleport (boot, save loaded, island travel): snap instead of sweeping across the world.
      seq.current = worldRuntime.teleportSeq;
      worldRuntime.camX = tx;
      worldRuntime.camZ = tz;
      camY.current = ty;
      dist.current = goal;
    } else {
      const k = dampFactor(4.2, dt);
      worldRuntime.camX += (tx - worldRuntime.camX) * k;
      worldRuntime.camZ += (tz - worldRuntime.camZ) * k;
      camY.current += (ty - camY.current) * dampFactor(3, dt);
      dist.current += (goal - dist.current) * dampFactor(getSettings().reducedMotion ? 40 : 6.5, dt);
      if (Math.abs(goal - dist.current) < 0.01) dist.current = goal;
    }
    // Outdoors the view tilts down toward the horizon as it closes in; the room keeps the overhead angle it was framed for.
    worldRuntime.camDist = dist.current;
    const off = cameraOffset(dist.current, room ? undefined : pitchForDistance(dist.current));
    const lookY = camY.current + lookHeight(dist.current);
    camera.position.set(worldRuntime.camX + off.x, lookY + off.y, worldRuntime.camZ + off.z);
    camera.lookAt(worldRuntime.camX, lookY, worldRuntime.camZ);
  });

  return null;
}
