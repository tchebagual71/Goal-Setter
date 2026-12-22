/** On-screen controls: + button, quest-log button, contextual action button, touch joystick, toasts. */
import { useEffect, useRef } from 'react';
import { getVillager } from '../content';
import { bus } from '../core/events';
import { inputState, setJoystick, shapeStick } from '../core/input';
import { onAppPause } from '../core/platform';
import type { SpotKind, Task } from '../core/types';
import { useUI } from '../core/ui-store';
import { isForToday, useQuests } from '../quests';
import { triggerInteract, useWorld, ZOOM_NAMES, type NearbyTarget } from '../world';
import { useComfort } from './comfort';
import { useToday } from './hooks';
import { Icon, type IconName } from './icons';
import { useUILocal } from './store';
import { tick } from './touchFeel';

export function FabAdd() {
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  return (
    <button
      type="button"
      className="ctl-fab"
      data-testid="fab-add"
      aria-label="Add a task"
      title="Add a task (N)"
      onClick={() => {
        bus.emit('ui:sfx', { name: 'pop' });
        setQuickAdd(true);
      }}
    >
      <Icon name="plus" size={34} />
    </button>
  );
}

function countForToday(tasks: readonly Task[], today: string): number {
  let n = 0;
  for (const t of tasks) if (isForToday(t, today)) n++;
  return n;
}

export function QuestLogButton() {
  const today = useToday();
  // A number, so the button only re-renders when the badge itself changes.
  const count = useQuests((s) => countForToday(s.tasks, today));
  return (
    <button
      type="button"
      className="ctl-ql"
      data-testid="btn-questlog"
      title="Quest log (Q)"
      onClick={() => {
        useUI.getState().openPanel('questLog');
      }}
    >
      <Icon name="list" size={26} />
      <span className="ctl-ql__label">Quests</span>
      {count > 0 && (
        <span className="ui-badge ctl-ql__badge">
          <span className="sr-only">, </span>
          {count > 99 ? '99+' : count}
          <span className="sr-only"> for today</span>
        </span>
      )}
    </button>
  );
}

const SPOT_VERB: Record<SpotKind, { label: string; icon: IconName }> = {
  bug: { label: 'Use net', icon: 'net' },
  fish: { label: 'Cast rod', icon: 'boat' },
  dig: { label: 'Dig here', icon: 'sparkle' },
  flower: { label: 'Water', icon: 'flower' }
};

export function actionFor(t: NearbyTarget): { label: string; icon: IconName } {
  switch (t.kind) {
    case 'villager': {
      const v = getVillager(t.id);
      return { label: v ? `Talk to ${v.name}` : 'Talk', icon: 'chat' };
    }
    case 'shop':
      return { label: 'Shop', icon: 'bag' };
    case 'dock':
      return { label: 'Travel', icon: 'boat' };
    case 'spot':
      return SPOT_VERB[t.spotKind];
    case 'landmark':
      return { label: 'Look', icon: 'eye' };
    case 'home':
      return t.action === 'enter' ? { label: 'Go home', icon: 'house' } : t.action === 'exit' ? { label: 'Go outside', icon: 'sun' } : { label: 'Home plot', icon: 'house' };
  }
}

export function ActionButton() {
  const nearby = useWorld((s) => s.nearby);
  if (!nearby) return null;
  const a = actionFor(nearby);
  return (
    <button
      type="button"
      className="ctl-action"
      data-testid="action-btn"
      onClick={() => {
        tick('select');
        triggerInteract();
      }}
      title={`${a.label} (E)`}
    >
      <Icon name={a.icon} size={22} />
      <span>{a.label}</span>
    </button>
  );
}

/** Cycles the three camera zoom levels (close → medium → far). Sits just above the joystick on touch screens. */
export function ZoomButton() {
  const level = useWorld((s) => s.zoomLevel);
  const touchMode = useUILocal((s) => s.touchMode);
  const name = ZOOM_NAMES[level];
  return (
    <button
      type="button"
      className={`ctl-zoom${touchMode ? ' ctl-zoom--touch' : ''}`}
      data-testid="zoom-btn"
      data-zoom={level}
      aria-label={`Zoom: ${name}. Tap to change`}
      title={`Zoom: ${name} (Z)`}
      onClick={() => {
        bus.emit('ui:sfx', { name: 'tap' });
        useWorld.getState().cycleZoom();
      }}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="M15.5 15.5L20.5 20.5" />
      </svg>
      <span className="ctl-zoom__pips" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className={`ctl-zoom__pip${i === level ? ' is-on' : ''}`} />
        ))}
      </span>
    </button>
  );
}

const STICK_RADIUS = 46;
/** A touch on the world becomes the stick only after moving this far; until then it is still a tap-to-walk. */
export const STICK_SLOP = 10;

/**
 * The floating stick's region: the lower part of the screen on the joystick's side (left, or right when the
 * controls are mirrored for left-handed play). A thumb landing anywhere in here can start the stick.
 */
export function inStickZone(x: number, y: number, width: number, height: number, leftHanded = false): boolean {
  if (width <= 0 || height <= 0) return false;
  if (y < height * 0.45 || y > height) return false;
  return leftHanded ? x >= width * 0.5 && x <= width : x >= 0 && x <= width * 0.5;
}

/** True for a touch that landed on the 3D world itself (not on a button, chip, toast or sheet above it). */
function onWorldCanvas(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('#game-canvas') !== null;
}

/**
 * Touch joystick.
 *
 * - The resting ring in the corner is a hint that it exists (and still works when grabbed directly).
 * - It floats: a thumb that lands anywhere in the lower corner region of the world and starts to slide gets
 *   the stick centred under where it landed. A touch that does not slide stays what it was: a tap-to-walk.
 * - ~11 % radial dead zone and an eased curve (`shapeStick`), full tilt runs.
 *
 * Working with the world's pinch zoom (src/world CameraRig tracks touches that start on the canvas):
 * a second finger landing before the stick has engaged means a pinch, so the stick stands down. Once the
 * stick engages, its finger is handed back to us by sending the world a `pointercancel` for that pointer, so
 * the camera stops counting it and other fingers can still tap-to-walk or pinch on their own.
 */
export function Joystick() {
  const touchMode = useUILocal((s) => s.touchMode);
  const leftHanded = useComfort((s) => s.leftHanded);
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const active = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const pending = useRef<{ id: number; x: number; y: number } | null>(null);
  const handRef = useRef(leftHanded);
  handRef.current = leftHanded;

  useEffect(() => {
    const st = useUILocal.getState();
    if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) st.setTouchMode(true);
    const onTouch = () => useUILocal.getState().setTouchMode(true);
    window.addEventListener('touchstart', onTouch, { once: true, passive: true });
    return () => window.removeEventListener('touchstart', onTouch);
  }, []);

  useEffect(() => {
    if (!touchMode) return;
    let synthetic = false;
    let swallowClickUntil = 0;

    const moveKnob = (dx: number, dy: number) => {
      if (knobRef.current) knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    /** Slide the whole stick so its centre sits at (cx, cy); null puts it back in its resting corner. */
    const floatTo = (at: { cx: number; cy: number } | null) => {
      const el = baseRef.current;
      if (!el) return;
      if (!at) {
        el.style.transform = '';
        el.classList.remove('is-floating');
        return;
      }
      el.style.transform = '';
      const r = el.getBoundingClientRect();
      const dx = at.cx - (r.left + r.width / 2);
      const dy = at.cy - (r.top + r.height / 2);
      if (Math.abs(dx) + Math.abs(dy) < 0.5) return;
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      el.classList.add('is-floating');
    };
    const engage = (id: number, cx: number, cy: number) => {
      active.current = { id, cx, cy };
      pending.current = null;
      floatTo({ cx, cy });
      baseRef.current?.classList.add('is-active');
    };
    const drive = (x: number, y: number) => {
      const a = active.current;
      if (!a) return;
      let dx = x - a.cx;
      let dy = y - a.cy;
      const len = Math.hypot(dx, dy);
      if (len > STICK_RADIUS) {
        dx = (dx / len) * STICK_RADIUS;
        dy = (dy / len) * STICK_RADIUS;
      }
      moveKnob(dx, dy);
      const m = shapeStick(dx / STICK_RADIUS, -dy / STICK_RADIUS);
      setJoystick(m.x, m.y, m.run);
    };
    // The stick must never stay "held" when its finger can no longer report in (app switch, tab hidden).
    const reset = () => {
      active.current = null;
      pending.current = null;
      moveKnob(0, 0);
      floatTo(null);
      baseRef.current?.classList.remove('is-active');
      setJoystick(0, 0);
    };

    const onDown = (e: PointerEvent) => {
      const base = baseRef.current;
      if (base && e.target instanceof Node && base.contains(e.target)) {
        // Grabbed the resting stick itself (any pointer). A second finger on it is ignored while the first holds it.
        if (active.current) return;
        pending.current = null;
        base.setPointerCapture?.(e.pointerId);
        engage(e.pointerId, e.clientX, e.clientY);
        e.preventDefault();
        return;
      }
      if (e.pointerType !== 'touch' || !onWorldCanvas(e.target)) return;
      if (pending.current) {
        // A second finger on the world before the first started sliding: that is a pinch, not the stick.
        pending.current = null;
        return;
      }
      if (active.current || inputState.blocked) return;
      if (!inStickZone(e.clientX, e.clientY, window.innerWidth, window.innerHeight, handRef.current)) return;
      pending.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    };
    const onMove = (e: PointerEvent) => {
      const p = pending.current;
      if (p && p.id === e.pointerId) {
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < STICK_SLOP) return;
        if (inputState.blocked) {
          pending.current = null;
          return;
        }
        engage(p.id, p.x, p.y);
        // Hand the finger back from the world's pinch tracker (it listens for pointercancel on window).
        synthetic = true;
        try {
          window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: p.id, pointerType: 'touch', bubbles: false }));
        } catch {
          /* very old engines without a PointerEvent constructor: the stick still works */
        } finally {
          synthetic = false;
        }
      }
      const a = active.current;
      if (a && a.id === e.pointerId) drive(e.clientX, e.clientY);
    };
    /** Only the finger that owns the stick can let go of it (a second finger lifting nearby must not). */
    const onUp = (e: PointerEvent) => {
      if (synthetic) return;
      if (pending.current?.id === e.pointerId) pending.current = null;
      const a = active.current;
      if (!a || a.id !== e.pointerId) return;
      // Sliding back to where the thumb landed must not count as a tap-to-walk on release.
      if (baseRef.current?.classList.contains('is-floating')) swallowClickUntil = performance.now() + 350;
      reset();
    };
    const onClick = (e: MouseEvent) => {
      if (performance.now() > swallowClickUntil || !onWorldCanvas(e.target)) return;
      swallowClickUntil = 0;
      e.stopPropagation();
      e.preventDefault();
    };

    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('click', onClick, true);
    window.addEventListener('blur', reset);
    const offPause = onAppPause(reset);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('blur', reset);
      offPause();
      active.current = null;
      pending.current = null;
      setJoystick(0, 0);
    };
  }, [touchMode]);

  if (!touchMode) return null;

  return (
    <div ref={baseRef} className="ctl-stick" data-testid="joystick" role="presentation" aria-hidden="true">
      <div className="ctl-stick__ring" />
      <div ref={knobRef} className="ctl-stick__knob" />
    </div>
  );
}

/**
 * The one toast shown while a sheet leaves room for only one: the newest, except that a plain message never
 * hides a way back (Undo, Put back) that is still on offer. A warning always comes first.
 */
export function frontToastId(toasts: readonly { id: string; tone: string; action?: unknown }[]): string | undefined {
  const last = toasts[toasts.length - 1];
  if (!last || last.action || last.tone === 'warn') return last?.id;
  return ([...toasts].reverse().find((t) => t.action) ?? last).id;
}

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismissToast);
  const front = frontToastId(toasts);
  return (
    <div className="ui-toasts" aria-live="polite" aria-atomic="false" role="status">
      {toasts.map((t) => (
        <div key={t.id} className={`ui-toast ui-toast--${t.tone}`} data-front={t.id === front ? '' : undefined}>
          <span className="ui-toast__icon" aria-hidden="true">
            <Icon name={t.tone === 'reward' ? 'sparkle' : t.tone === 'success' ? 'check' : t.tone === 'warn' ? 'heart' : 'chat'} size={18} />
          </span>
          <span className="ui-toast__text">{t.text}</span>
          {t.action && (
            <button
              type="button"
              className="ui-toast__action"
              data-testid={t.action.label === 'Undo' ? 'toast-undo' : 'toast-action'}
              onClick={() => {
                t.action?.run();
                dismiss(t.id);
              }}
            >
              {t.action.label === 'Undo' && <Icon name="undo" size={16} />}
              {t.action.label}
            </button>
          )}
          <button type="button" className="ui-toast__close" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
            <Icon name="close" size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
