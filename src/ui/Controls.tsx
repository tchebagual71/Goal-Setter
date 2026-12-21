/** On-screen controls: + button, quest-log button, contextual action button, touch joystick, toasts. */
import { useEffect, useMemo, useRef } from 'react';
import { getVillager } from '../content';
import { bus } from '../core/events';
import { setJoystick } from '../core/input';
import type { SpotKind } from '../core/types';
import { useUI } from '../core/ui-store';
import { selectTodayTasks, useQuests } from '../quests';
import { triggerInteract, useWorld, type NearbyTarget } from '../world';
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
      aria-label={count > 0 ? `Quest log, ${count} for today` : 'Quest log'}
      title="Quest log (Q)"
      onClick={() => {
        useUI.getState().openPanel('questLog');
      }}
    >
      <Icon name="list" size={26} />
      <span className="ctl-ql__label" aria-hidden="true">
        Quests
      </span>
      {count > 0 && (
        <span className="ui-badge ctl-ql__badge" aria-hidden="true">
          {count > 99 ? '99+' : count}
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

  useEffect(
    () => () => {
      setJoystick(0, 0);
    },
    []
  );

  if (!touchMode) return null;

  const moveKnob = (dx: number, dy: number) => {
    if (knobRef.current) knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  const release = () => {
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
