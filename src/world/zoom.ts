/**
 * Camera zoom levels and touch/wheel gesture logic (pure: no DOM, no three.js).
 * The camera has exactly three distances; every input (HUD button, Z key, wheel, pinch) steps between them.
 */

export type ZoomLevel = 0 | 1 | 2;

export const ZOOM_LEVELS: readonly ZoomLevel[] = [0, 1, 2];
/** New saves (and saves from before zoom levels existed) start close to the character. */
export const DEFAULT_ZOOM_LEVEL: ZoomLevel = 0;
export const ZOOM_NAMES: Record<ZoomLevel, 'close' | 'medium' | 'far'> = { 0: 'close', 1: 'medium', 2: 'far' };
/** Camera distance (meters, landscape) per level. Medium is the pre-zoom-level default. */
export const ZOOM_DISTANCES: Record<ZoomLevel, number> = { 0: 11.5, 1: 26, 2: 34 };
/**
 * Portrait screens see less sideways, so the camera pulls back by (1/aspect)^pull.
 * Close pulls back far less than the others so the character still reads large on a phone.
 */
const PORTRAIT_PULL: Record<ZoomLevel, number> = { 0: 0.14, 1: 0.4, 2: 0.4 };

/** Tolerant parse for saves: anything that is not 0, 1 or 2 becomes the default level. */
export function normalizeZoomLevel(x: unknown): ZoomLevel {
  return x === 0 || x === 1 || x === 2 ? x : DEFAULT_ZOOM_LEVEL;
}

/** Button / Z key: close → medium → far → close. */
export function nextZoomLevel(level: ZoomLevel): ZoomLevel {
  return normalizeZoomLevel((level + 1) % 3);
}

/** Wheel / pinch: one level closer (-1) or farther (+1), stopping at the ends. */
export function stepZoomLevel(level: ZoomLevel, dir: -1 | 1): ZoomLevel {
  return normalizeZoomLevel(Math.min(2, Math.max(0, level + dir)));
}

/** Final camera distance for a level on a screen with the given aspect ratio (width / height). */
export function zoomDistance(level: ZoomLevel, aspect: number): number {
  const d = ZOOM_DISTANCES[level];
  return aspect >= 1 ? d : d * Math.pow(1 / Math.max(0.35, aspect), PORTRAIT_PULL[level]);
}

/**
 * How far above the player's feet the camera looks. Close looks at the chest, so the character sits just
 * below the middle of the screen (clear of the bottom controls); far looks nearer the ground.
 */
export function lookHeight(distance: number): number {
  const t = Math.min(1, Math.max(0, (distance - ZOOM_DISTANCES[0]) / (ZOOM_DISTANCES[2] - ZOOM_DISTANCES[0])));
  return 0.95 - 0.6 * t;
}

/* ---------------- pinch ---------------- */

/** Fingers must spread/close by this factor (and at least PINCH_MIN_TRAVEL px) before the level changes. */
export const PINCH_RATIO = 1.22;
export const PINCH_MIN_TRAVEL = 28;

/**
 * Tracks the touches that started on the canvas and turns a two-finger pinch into at most ONE level step
 * per gesture (so the camera always lands on a level and never sits between two).
 *
 * A gesture begins when a second finger lands and ends only when every finger has lifted; until then the
 * touches are "tainted" so the tap-to-walk handler can ignore the click each finger produces on release.
 */
export class PinchTracker {
  private readonly touches = new Map<number, { x: number; y: number }>();
  private startSpread = 0;
  private stepped = false;
  private tainted = false;

  /** Touches currently down. */
  get count(): number {
    return this.touches.size;
  }

  /** True from the second finger landing until all fingers are up. */
  get gesture(): boolean {
    return this.tainted;
  }

  private spread(): number {
    const [a, b] = [...this.touches.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  /**
   * A finger landed. `primary` is PointerEvent.isPrimary: a primary touch means no other touch is on the
   * screen, so anything still tracked is stale (its pointerup never reached us) and is dropped first.
   */
  down(id: number, x: number, y: number, primary = false): void {
    if (primary) this.reset();
    this.touches.set(id, { x, y });
    if (this.touches.size >= 2) {
      this.tainted = true;
      if (this.touches.size === 2) {
        this.startSpread = this.spread();
        this.stepped = false;
      }
    }
  }

  /** A tracked finger moved. Returns -1 (one level closer), 1 (one level farther) or 0. */
  move(id: number, x: number, y: number): -1 | 0 | 1 {
    const t = this.touches.get(id);
    if (!t) return 0;
    t.x = x;
    t.y = y;
    if (this.touches.size !== 2 || this.stepped || this.startSpread <= 0) return 0;
    const now = this.spread();
    if (Math.abs(now - this.startSpread) < PINCH_MIN_TRAVEL) return 0;
    const ratio = now / this.startSpread;
    if (ratio >= PINCH_RATIO) {
      this.stepped = true;
      return -1;
    }
    if (ratio <= 1 / PINCH_RATIO) {
      this.stepped = true;
      return 1;
    }
    return 0;
  }

  /** A finger lifted or was cancelled. Returns true when it was part of a pinch gesture (suppress its tap). */
  up(id: number): boolean {
    const had = this.touches.delete(id);
    const wasGesture = this.tainted && had;
    if (this.touches.size < 2) this.startSpread = 0;
    if (this.touches.size === 0) {
      this.tainted = false;
      this.stepped = false;
    }
    return wasGesture;
  }

  /** Forget everything (window blur, tab hidden, lost touches). */
  reset(): void {
    this.touches.clear();
    this.startSpread = 0;
    this.stepped = false;
    this.tainted = false;
  }
}

/* ---------------- wheel ---------------- */

export const WHEEL_STEP = 40;
export const WHEEL_COOLDOWN_MS = 220;

/**
 * Turns a stream of wheel deltas (a notched mouse wheel or a smooth trackpad) into single level steps:
 * one step per WHEEL_STEP px of travel, at most one every WHEEL_COOLDOWN_MS.
 */
export class WheelStepper {
  private acc = 0;
  private lastStep = -Infinity;
  private lastEvent = -Infinity;

  /** Returns -1 (closer: wheel up), 1 (farther: wheel down) or 0. */
  push(deltaY: number, now: number): -1 | 0 | 1 {
    if (now - this.lastEvent > 400 || Math.sign(deltaY) !== Math.sign(this.acc)) this.acc = 0;
    this.lastEvent = now;
    if (now - this.lastStep < WHEEL_COOLDOWN_MS) return 0;
    this.acc += deltaY;
    if (Math.abs(this.acc) < WHEEL_STEP) return 0;
    const dir = this.acc > 0 ? 1 : -1;
    this.acc = 0;
    this.lastStep = now;
    return dir;
  }
}
