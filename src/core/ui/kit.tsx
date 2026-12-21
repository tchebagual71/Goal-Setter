/**
 * Shared UI kit. OWNER: lead (src/core). All panels use these so the game has one consistent look.
 */
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { bus, type SfxName } from '../events';
import { inputState } from '../input';
import { useUI } from '../ui-store';

type BtnVariant = 'primary' | 'secondary' | 'peach' | 'lemon' | 'danger' | 'ghost';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant;
  small?: boolean;
  /** Sound to play on click (default 'tap'; null for silent). */
  sfx?: SfxName | null;
}

export function Button({ variant = 'primary', small, sfx = 'tap', className = '', onClick, type = 'button', ...rest }: ButtonProps) {
  const cls = ['ti-btn', variant !== 'primary' ? `ti-btn--${variant}` : '', small ? 'ti-btn--small' : '', className].filter(Boolean).join(' ');
  return (
    <button
      type={type}
      className={cls}
      onClick={(e) => {
        if (sfx) bus.emit('ui:sfx', { name: sfx });
        onClick?.(e);
      }}
      {...rest}
    />
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required accessible label. */
  label: string;
  sfx?: SfxName | null;
}

export function IconButton({ label, sfx = 'tap', className = '', onClick, children, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`ti-icon-btn ${className}`}
      onClick={(e) => {
        if (sfx) bus.emit('ui:sfx', { name: sfx });
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface PanelProps {
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Called on close button, backdrop tap or Escape. Defaults to useUI().closePanel. */
  onClose?: () => void;
  /** Extra header content (right side, before close). */
  headerExtra?: ReactNode;
  className?: string;
  /** Test id for e2e. */
  testId?: string;
  /**
   * Header shortcuts that keep the two-tap rule from inside any panel:
   * 'all' = Add task + Quest log, 'add' = Add task only, 'none' = no shortcuts.
   */
  shortcuts?: 'all' | 'add' | 'none';
  /** Make the scrolling body a tab stop (for panels with no focusable content, so keyboard users can scroll). */
  bodyFocusable?: boolean;
}

/** Stack of open panels so only the topmost one reacts to Escape/Tab. */
const panelStack: symbol[] = [];

/**
 * Track the on-screen keyboard (where the browser doesn't resize the layout viewport, e.g. iOS Safari) and
 * expose its height as `--kb-inset`, so bottom sheets lift above it and inputs like quick-add stay visible.
 */
let kbUsers = 0;
function updateKbInset(): void {
  const vv = window.visualViewport;
  const inset = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
  document.documentElement.style.setProperty('--kb-inset', `${inset}px`);
}
function watchKeyboard(): () => void {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  if (!vv) return () => undefined;
  if (kbUsers++ === 0) {
    vv.addEventListener('resize', updateKbInset);
    vv.addEventListener('scroll', updateKbInset);
    updateKbInset();
  }
  return () => {
    if (--kbUsers === 0) {
      vv.removeEventListener('resize', updateKbInset);
      vv.removeEventListener('scroll', updateKbInset);
      document.documentElement.style.setProperty('--kb-inset', '0px');
    }
  };
}

/** Modal bottom sheet (centered dialog on wide screens) with focus trap and Escape-to-close. */
export function Panel({ title, children, footer, onClose, headerExtra, className = '', testId, shortcuts = 'all', bodyFocusable = false }: PanelProps) {
  const closePanel = useUI((s) => s.closePanel);
  const close = onClose ?? closePanel;
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => watchKeyboard(), []);

  useEffect(() => {
    const token = Symbol('panel');
    panelStack.push(token);
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const focusable = el?.querySelector<HTMLElement>('[data-autofocus]') ?? el?.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    focusable?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (panelStack[panelStack.length - 1] !== token) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      } else if (e.key === 'Tab' && el) {
        const items = [...el.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')];
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      const i = panelStack.indexOf(token);
      if (i >= 0) panelStack.splice(i, 1);
      prev?.focus?.({ preventScroll: true });
      // A text field unmounted while focused never fires blur; don't leave world/keyboard input stuck in "typing".
      const a = document.activeElement as HTMLElement | null;
      inputState.typing = !!a && (a.isContentEditable || a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT');
    };
  }, [close]);

  return (
    <div
      className="ti-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div ref={ref} className={`ti-panel ${className}`} role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid={testId}>
        <div className="ti-panel__head">
          <h2 className="ti-panel__title" id={titleId}>
            {title}
          </h2>
          {headerExtra}
          {shortcuts !== 'none' && (
            <IconButton label="Add a task" className="ti-shortcut" sfx="pop" data-testid="panel-add-task" onClick={() => useUI.getState().setQuickAdd(true)}>
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                <path d="M9 3v12M3 9h12" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
              </svg>
            </IconButton>
          )}
          {shortcuts === 'all' && (
            <IconButton label="Quest log" className="ti-shortcut" data-testid="panel-questlog" onClick={() => useUI.getState().openPanel('questLog')}>
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                <path d="M7 4.5h8M7 9h8M7 13.5h8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                <circle cx="3.4" cy="4.5" r="1.4" fill="currentColor" />
                <circle cx="3.4" cy="9" r="1.4" fill="currentColor" />
                <circle cx="3.4" cy="13.5" r="1.4" fill="currentColor" />
              </svg>
            </IconButton>
          )}
          <IconButton label="Close" sfx="close" onClick={close}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </IconButton>
        </div>
        <div className="ti-panel__body" {...(bodyFocusable ? { tabIndex: 0, role: 'region', 'aria-labelledby': titleId } : {})}>
          {children}
        </div>
        {footer && <div className="ti-panel__foot">{footer}</div>}
      </div>
    </div>
  );
}

export interface TabsProps<T extends string> {
  tabs: { id: T; label: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}

export function Tabs<T extends string>({ tabs, value, onChange, label }: TabsProps<T>) {
  return (
    <div
      className="ti-tabs"
      role="tablist"
      aria-label={label}
      onKeyDown={(e) => {
        // ARIA tabs pattern: arrows / Home / End move between tabs (roving tabindex) and select.
        const i = tabs.findIndex((t) => t.id === value);
        let n = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') n = 0;
        else if (e.key === 'End') n = tabs.length - 1;
        if (n < 0) return;
        e.preventDefault();
        bus.emit('ui:sfx', { name: 'tap' });
        onChange(tabs[n].id);
        const btns = e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]');
        btns[n]?.focus();
        btns[n]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }}
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === value}
          tabIndex={t.id === value ? 0 : -1}
          className="ti-tab"
          onClick={() => {
            bus.emit('ui:sfx', { name: 'tap' });
            onChange(t.id);
          }}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Coin glyph (inline SVG). */
export function CoinIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="9" fill="#f2b632" />
      <circle cx="10" cy="10" r="6.3" fill="#ffd166" />
      <path d="M10 6.2v7.6M8 8h3.2a1.4 1.4 0 010 2.8H8.8a1.4 1.4 0 000 2.8H12" stroke="#c98a12" strokeWidth="1.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** Star glyph (inline SVG). */
export function StarIcon({ size = 18, color = '#ffcf3f' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L10 14.9l-5.2 2.8 1-5.9L1.5 7.7l5.9-.8z" fill={color} stroke="#e0a91c" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}

/** Small colored swatch used as a generic item icon. */
export function Swatch({ color, size = 28, round = false }: { color: string; size?: number; round?: boolean }) {
  return <span aria-hidden="true" style={{ display: 'inline-block', width: size, height: size, borderRadius: round ? '50%' : 8, background: color, boxShadow: 'inset 0 -3px 0 rgba(0,0,0,0.12)' }} />;
}
