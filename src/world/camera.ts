/** Camera & movement math helpers (pure). */

export const CAMERA_PITCH = (50 * Math.PI) / 180;
export const ZOOM_MIN = 17;
export const ZOOM_MAX = 34;
export const ZOOM_DEFAULT = 26;
export const WALK_SPEED = 4;
export const RUN_SPEED = 7;

/** Pitch when zoomed right in: low enough to see faces, not just hair and hats. */
export const CAMERA_PITCH_CLOSE = (33 * Math.PI) / 180;

/** Camera pitch for a distance: lower up close, easing to the classic overhead angle from 26 m out. */
export function pitchForDistance(distance: number): number {
  const t = Math.min(1, Math.max(0, (distance - 11.5) / (26 - 11.5)));
  const e = t * t * (3 - 2 * t);
  return CAMERA_PITCH_CLOSE + (CAMERA_PITCH - CAMERA_PITCH_CLOSE) * e;
}

/** Offset of the camera from its look-at target for a given distance (never rotates: always from +Z). */
export function cameraOffset(distance: number, pitch: number = CAMERA_PITCH): { x: number; y: number; z: number } {
  return { x: 0, y: Math.sin(pitch) * distance, z: Math.cos(pitch) * distance };
}

/** Portrait screens see less sideways: pull the camera back so the island reads well on phones. */
export function aspectDistance(distance: number, aspect: number): number {
  return aspect >= 1 ? distance : distance * Math.pow(1 / Math.max(0.35, aspect), 0.4);
}

export function clampZoom(d: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, d));
}

/** Frame-rate independent exponential smoothing factor. */
export function dampFactor(lambda: number, dt: number): number {
  return 1 - Math.exp(-lambda * dt);
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * dampFactor(lambda, dt);
}

/** Screen-space input (x right, y up/forward) → world direction (camera looks toward −Z). */
export function inputToWorld(mx: number, my: number): { x: number; z: number } {
  return { x: mx, z: -my };
}

/** Yaw that makes a +Z-facing model look along (dx,dz). */
export function facingFor(dx: number, dz: number): number {
  return Math.atan2(dx, dz);
}

/** Rotate `current` toward `target` by at most `maxStep` radians, taking the short way around. */
export function turnToward(current: number, target: number, maxStep: number): number {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

/** Zoom change for a wheel delta (pixels). */
export function zoomFromWheel(distance: number, deltaY: number): number {
  return clampZoom(distance * Math.exp(deltaY * 0.0012));
}

/** Zoom for a pinch: spreading fingers (ratio > 1) zooms in. */
export function zoomFromPinch(startDistance: number, ratio: number): number {
  return clampZoom(startDistance / Math.max(0.2, ratio));
}

/** The world camera's vertical field of view (degrees). */
export const CAMERA_FOV = 32;

/**
 * How far (metres, toward −Z) the camera rig must slide for whatever it frames to move DOWN the screen by
 * `fraction` of the screen height. Used to stage the avatar below a docked celebration card.
 */
export function stageShift(distance: number, pitch: number, fraction: number): number {
  return (fraction * 2 * distance * Math.tan((CAMERA_FOV * Math.PI) / 360)) / Math.max(0.2, Math.sin(pitch));
}

/**
 * Screen fraction to slide the avatar down so it clears a card whose bottom edge is at `cardBottom` px on a
 * screen `height` px tall (the avatar normally stands at mid-screen). 0 when nothing needs to move; capped so
 * the avatar never drops into the bottom controls.
 */
export function stageFraction(cardBottom: number, height: number): number {
  if (!(height > 0) || !(cardBottom > 0)) return 0;
  return Math.min(0.3, Math.max(0, (cardBottom + height * 0.13) / height - 0.5));
}
