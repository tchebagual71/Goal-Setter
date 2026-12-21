/** On-screen controls: + button, quest-log button, contextual action button, touch joystick, toasts. */
import { useEffect, useMemo, useRef } from 'react';
import { getVillager } from '../content';
import { bus } from '../core/events';
import { setJoystick } from '../core/input';
import type { SpotKind } from '../core/types';
import { useUI } from '../core/ui-store';
import { selectTodayTasks, useQuests } from '../quests';
import { triggerInteract, useWorld, ZOOM_NAMES, type NearbyTarget } from '../world';
import { useToday } from './hooks';
import { Icon, type IconName } from './icons';
import { useUILocal } from './store';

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

export function QuestLogButton() {
  const qs = useQuests();
  const today = useToday();
  const count = useMemo(() => selectTodayTasks(qs, today).length, [qs, today]);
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
    <button type="button" className="ctl-action" data-testid="action-btn" onClick={() => triggerInteract()} title={`${a.label} (E)`}>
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

export function Joystick() {
  const touchMode = useUILocal((s) => s.touchMode);
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const active = useRef<{ id: number; cx: number; cy: number } | null>(null);

  useEffect(() => {
    const st = useUILocal.getState();
    if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) st.setTouchMode(true);
    const onTouch = () => useUILocal.getState().setTouchMode(true);
    window.addEventListener('touchstart', onTouch, { once: true, passive: true });
    return () => window.removeEventListener('touchstart', onTouch);
  }, []);

  useEffect(() => {
    // The stick must never stay "held" when its finger can no longer report in (app switch, tab hidden).
    const reset = () => {
      active.current = null;
      if (knobRef.current) knobRef.current.style.transform = 'translate(0px, 0px)';
      baseRef.current?.classList.remove('is-active');
      setJoystick(0, 0);
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') reset();
    };
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', onVisibility);
      setJoystick(0, 0);
    };
  }, []);

  if (!touchMode) return null;

  const moveKnob = (dx: number, dy: number) => {
    if (knobRef.current) knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  /** Only the finger that owns the stick can let go of it (a second finger lifting nearby must not). */
  const release = (e: { pointerId: number }) => {
    if (active.current && active.current.id !== e.pointerId) return;
    active.current = null;
    moveKnob(0, 0);
    setJoystick(0, 0);
    baseRef.current?.classList.remove('is-active');
  };

  return (
    <div
      ref={baseRef}
      className="ctl-stick"
      role="presentation"
      aria-hidden="true"
      onPointerDown={(e) => {
        // A second finger on the stick is ignored while the first still holds it.
        if (active.current) return;
        const rect = e.currentTarget.getBoundingClientRect();
        active.current = { id: e.pointerId, cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
        e.currentTarget.setPointerCapture?.(e.pointerId);
        e.currentTarget.classList.add('is-active');
        e.preventDefault();
      }}
      onPointerMove={(e) => {
        const a = active.current;
        if (!a || a.id !== e.pointerId) return;
        let dx = e.clientX - a.cx;
        let dy = e.clientY - a.cy;
        const len = Math.hypot(dx, dy);
        if (len > STICK_RADIUS) {
          dx = (dx / len) * STICK_RADIUS;
          dy = (dy / len) * STICK_RADIUS;
        }
        moveKnob(dx, dy);
        setJoystick(dx / STICK_RADIUS, -dy / STICK_RADIUS);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div className="ctl-stick__ring" />
      <div ref={knobRef} className="ctl-stick__knob" />
    </div>
  );
}

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismissToast);
  return (
    <div className="ui-toasts" aria-live="polite" aria-atomic="false" role="status">
      {toasts.map((t) => (
        <div key={t.id} className={`ui-toast ui-toast--${t.tone}`}>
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
