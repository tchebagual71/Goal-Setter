/**
 * Shared, mutable (non-reactive) input state. OWNER: lead (src/core).
 * The UI touch joystick and keyboard handler WRITE here; the world player controller READS every frame.
 * Kept outside React/zustand so 60fps reads cost nothing.
 */
export const inputState = {
  /** Movement vector from joystick or keys, each axis -1..1 (x = screen right, y = screen up/forward). */
  move: { x: 0, y: 0 },
  /** Run modifier (shift or full-tilt joystick). */
  run: false,
  /** Set by UI when a text field has focus so keyboard movement is ignored. */
  typing: false,
  /** Set by UI while any modal panel is open: the world should ignore movement & taps. */
  blocked: false,
  /** Interact pressed this frame (E / Space / Talk button). Consumers reset to false after handling. */
  interact: false
};

const keys = new Set<string>();

function recomputeFromKeys(): void {
  const x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const y = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  const len = Math.hypot(x, y) || 1;
  inputState.move.x = x / len;
  inputState.move.y = y / len;
  inputState.run = keys.has('shift');
}

let keyboardAttached = false;
/** Attach keyboard listeners (idempotent). Called once from main. */
export function attachKeyboard(): void {
  if (keyboardAttached || typeof window === 'undefined') return;
  keyboardAttached = true;
  window.addEventListener('keydown', (e) => {
    if (inputState.typing) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      keys.add(k);
      recomputeFromKeys();
      if (k.startsWith('arrow')) e.preventDefault();
    }
    if ((k === 'e' || k === ' ') && !e.repeat && !inputState.blocked) inputState.interact = true;
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.key.toLowerCase());
    recomputeFromKeys();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    recomputeFromKeys();
  });
}

/** Fraction of the stick's travel around the centre that does nothing (a resting thumb never drifts). */
export const STICK_DEAD_ZONE = 0.11;
/** Response curve exponent past the dead zone: > 1 gives fine control near the centre, full speed at the rim. */
export const STICK_CURVE = 1.5;
/** Raw deflection (0..1) from which the character runs. */
export const STICK_RUN_AT = 0.9;

/**
 * Shape a raw stick deflection (each axis -1..1, any length) into the movement vector:
 * a radial dead zone, then an eased curve, direction unchanged. Length of the result is 0..1.
 */
export function shapeStick(x: number, y: number, deadZone = STICK_DEAD_ZONE, curve = STICK_CURVE): { x: number; y: number; run: boolean } {
  const len = Math.hypot(x, y);
  if (!Number.isFinite(len) || len <= deadZone) return { x: 0, y: 0, run: false };
  const raw = Math.min(1, len);
  const out = Math.pow((raw - deadZone) / (1 - deadZone), curve);
  return { x: (x / len) * out, y: (y / len) * out, run: raw >= STICK_RUN_AT };
}

/** Joystick writes (UI module). Pass 0,0 on release. `run` defaults to a near-full tilt. */
export function setJoystick(x: number, y: number, run: boolean = Math.hypot(x, y) > 0.92): void {
  if (keys.size > 0) return; // keyboard wins while held
  inputState.move.x = x;
  inputState.move.y = y;
  inputState.run = run;
}
