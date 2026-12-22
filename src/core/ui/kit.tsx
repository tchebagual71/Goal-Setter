/**
 * Shared UI kit. OWNER: lead (src/core). All panels use these so the game has one consistent look.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { bus, type SfxName } from '../events';
import { inputState } from '../input';
import { useUI } from '../ui-store';

type BtnVariant = 'primary' | 'secondary' | 'peach' | 'lemon' | 'danger' | 'ghost';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant;
  small?: boolean;
  /** Sound to play on click (default 'tap'; null for silent). */
  sfx?: SfxName | null;
  /** Work in progress: the label gives way to three walking stitches and clicks are ignored. */
  busy?: boolean;
}

export function Button({ variant = 'primary', small, sfx = 'tap', busy, className = '', onClick, type = 'button', ...rest }: ButtonProps) {
  const cls = ['ti-btn', variant !== 'primary' ? `ti-btn--${variant}` : '', small ? 'ti-btn--small' : '', className].filter(Boolean).join(' ');
  return (
    <button
      type={type}
      className={cls}
      aria-busy={busy || undefined}
      onClick={(e) => {
        if (busy) return;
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
  /** Make the scrolling body a tab stop. Happens by itself while a panel has no focusable content, so keyboard users can always scroll. */
  bodyFocusable?: boolean;
}

/** Stack of open panels so only the topmost one reacts to Escape/Tab. */
const panelStack: symbol[] = [];

/**
 * The on-screen keyboard. Where the browser does not resize the layout viewport for it (iOS Safari and iOS
 * home-screen apps), bottom sheets have to lift themselves: `--kb-inset` is the keyboard's height and
 * `html[data-kb]` says it is up.
 *
 * iOS reports the new viewport only after the keyboard has finished sliding in, so a sheet that waits for it is
 * first covered and then jumps, and Safari pans the page to rescue the focused field. To open in place, the
 * height the keyboard had last time is applied the moment a text field in a sheet takes focus, and corrected by
 * the real measurement as soon as it arrives (or after KB_SETTLE_MS when none does: hardware keyboard).
 */
const KB_MIN = 80;
const KB_SETTLE_MS = 700;
const KB_FIRST_MS = 60;
const KB_MEMORY_KEY = 'tidy:kb-height';
let kbUsers = 0;
let kbRaf = 0;
let kbTimer: ReturnType<typeof setTimeout> | undefined;
let kbRemembered = -1;

/** Keyboard height from the visual viewport; small differences (toolbars, rounding) are not a keyboard. */
export function keyboardInset(layoutHeight: number, visualHeight: number, visualOffsetTop: number): number {
  const inset = Math.round(layoutHeight - visualHeight - visualOffsetTop);
  return inset >= KB_MIN ? inset : 0;
}

function rememberedKeyboard(): number {
  if (kbRemembered >= 0) return kbRemembered;
  kbRemembered = 0;
  try {
    const n = Number(window.localStorage.getItem(KB_MEMORY_KEY));
    if (Number.isFinite(n) && n >= KB_MIN && n < 900) kbRemembered = n;
  } catch {
    /* storage unavailable: no prediction, the sheet still follows the real measurement */
  }
  return kbRemembered;
}

let kbApplied = 0;
function applyKbInset(px: number): void {
  if (px === kbApplied) return;
  kbApplied = px;
  const root = document.documentElement;
  root.style.setProperty('--kb-inset', `${px}px`);
  if (px > 0) root.dataset.kb = '1';
  else delete root.dataset.kb;
}

function measureKbInset(): void {
  kbRaf = 0;
  const vv = window.visualViewport;
  const inset = vv ? keyboardInset(window.innerHeight, vv.height, vv.offsetTop) : 0;
  applyKbInset(inset);
  if (inset > 0 && inset !== kbRemembered) {
    kbRemembered = inset;
    try {
      window.localStorage.setItem(KB_MEMORY_KEY, String(inset));
    } catch {
      /* see rememberedKeyboard */
    }
  }
}

function scheduleKbMeasure(): void {
  clearTimeout(kbTimer);
  if (!kbRaf) kbRaf = requestAnimationFrame(measureKbInset);
}

/** Only where the keyboard overlays the page instead of resizing it. */
function keyboardOverlaysPage(): boolean {
  const nav = window.navigator;
  return /iP(hone|ad|od)/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
}

function isTextEntry(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return !['checkbox', 'radio', 'range', 'button', 'file', 'color', 'submit'].includes(el.type);
  return el.isContentEditable;
}

/** Apply the remembered height for a text field in a sheet that just took focus. True when a guess was applied. */
function predictKb(el: EventTarget | null): boolean {
  if (!isTextEntry(el) || !(el as HTMLElement).closest('.ti-backdrop')) return false;
  if (!keyboardOverlaysPage() || document.documentElement.dataset.kb) return false;
  const guess = rememberedKeyboard();
  if (guess <= 0) return false;
  applyKbInset(guess);
  clearTimeout(kbTimer);
  kbTimer = setTimeout(measureKbInset, KB_SETTLE_MS);
  return true;
}

function onKbFocusIn(e: FocusEvent): void {
  predictKb(e.target);
}

function onKbFocusOut(e: FocusEvent): void {
  // Only leaving a text field can put the keyboard away.
  if (!isTextEntry(e.target)) return;
  clearTimeout(kbTimer);
  kbTimer = setTimeout(measureKbInset, 350);
}

function watchKeyboard(): () => void {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  if (!vv) return () => undefined;
  if (kbUsers++ === 0) {
    vv.addEventListener('resize', scheduleKbMeasure);
    vv.addEventListener('scroll', scheduleKbMeasure);
    document.addEventListener('focusin', onKbFocusIn);
    document.addEventListener('focusout', onKbFocusOut);
    // Measuring forces a layout of the sheet that is just opening, so it happens only when a text field already
    // has focus (no keyboard otherwise), and after the sheet's first paint, when the layout is there to be read.
    // An auto-focused field took focus before the listeners above existed: predict for it here.
    if (isTextEntry(document.activeElement) && !predictKb(document.activeElement)) {
      clearTimeout(kbTimer);
      kbTimer = setTimeout(measureKbInset, KB_FIRST_MS);
    }
  }
  return () => {
    if (--kbUsers === 0) {
      vv.removeEventListener('resize', scheduleKbMeasure);
      vv.removeEventListener('scroll', scheduleKbMeasure);
      document.removeEventListener('focusin', onKbFocusIn);
      document.removeEventListener('focusout', onKbFocusOut);
      clearTimeout(kbTimer);
      if (kbRaf) cancelAnimationFrame(kbRaf);
      kbRaf = 0;
      applyKbInset(0);
    }
  };
}

/* ---- sheet drag-to-dismiss ---- */

/** A pull has to travel this far (px) before it takes hold of the sheet; less is a tap. */
export const SHEET_DRAG_SLOP = 6;
/** Let go past this share of the sheet's height (or SHEET_DISMISS_MAX_PX, whichever is less) and it closes. */
export const SHEET_DISMISS_RATIO = 0.3;
export const SHEET_DISMISS_MAX_PX = 180;
/** A downward flick at least this fast (px/ms) closes it from SHEET_FLICK_MIN_PX on. */
export const SHEET_FLICK_VELOCITY = 0.6;
export const SHEET_FLICK_MIN_PX = 28;

/** Whether a released pull closes the sheet. `dy` is how far it was pulled down, `velocity` its speed in px/ms (down is positive). */
export function shouldDismissSheet(dy: number, velocity: number, sheetHeight: number): boolean {
  if (dy <= 0) return false;
  // An unmeasured sheet (height 0) falls back to the fixed distance rather than closing on any drag.
  if (dy >= (sheetHeight > 0 ? Math.min(SHEET_DISMISS_MAX_PX, sheetHeight * SHEET_DISMISS_RATIO) : SHEET_DISMISS_MAX_PX)) return true;
  return velocity >= SHEET_FLICK_VELOCITY && dy >= SHEET_FLICK_MIN_PX;
}

function motionReduced(): boolean {
  return document.documentElement.classList.contains('reduced-motion');
}

interface SheetDrag {
  id: number;
  startY: number;
  lastY: number;
  lastT: number;
  velocity: number;
  active: boolean;
}

/**
 * Pull a bottom sheet down by its header to close it (touch and pen; phones only, where it is a sheet).
 * The same thing is always possible with the Close button, Escape, or a tap on the scrim.
 */
function useSheetDrag(panelRef: RefObject<HTMLDivElement | null>, close: () => void) {
  const drag = useRef<SheetDrag | null>(null);
  const closeRef = useRef(close);
  closeRef.current = close;

  const settle = (dismiss: boolean, dy: number) => {
    const el = panelRef.current;
    if (!el) return;
    el.style.transform = '';
    el.style.transition = '';
    if (dismiss) {
      if (motionReduced() || typeof el.animate !== 'function') {
        closeRef.current();
        return;
      }
      el.style.transform = `translateY(${el.offsetHeight}px)`;
      const a = el.animate([{ transform: `translateY(${dy}px)` }, { transform: `translateY(${el.offsetHeight}px)` }], { duration: 170, easing: 'cubic-bezier(0.5, 0, 0.9, 0.4)' });
      a.onfinish = a.oncancel = () => {
        closeRef.current();
        // A panel may decline to close (or show something else in the same sheet): never leave it off screen.
        requestAnimationFrame(() => {
          if (el.isConnected) el.style.transform = '';
        });
      };
    } else if (dy !== 0 && !motionReduced() && typeof el.animate === 'function') {
      el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: 260, easing: 'cubic-bezier(0.2, 1.2, 0.4, 1)' });
    }
  };

  return {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      if (typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 760px)').matches) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, select, textarea')) return;
      drag.current = { id: e.pointerId, startY: e.clientY, lastY: e.clientY, lastT: e.timeStamp, velocity: 0, active: false };
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      const el = panelRef.current;
      if (!d || d.id !== e.pointerId || !el) return;
      const dy = e.clientY - d.startY;
      if (!d.active) {
        if (dy < SHEET_DRAG_SLOP) return;
        d.active = true;
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          /* the pointer is already gone: the gesture just ends without capture */
        }
        el.style.transition = 'none';
      }
      const dt = e.timeStamp - d.lastT;
      if (dt > 0) d.velocity = 0.6 * d.velocity + 0.4 * ((e.clientY - d.lastY) / dt);
      d.lastY = e.clientY;
      d.lastT = e.timeStamp;
      // Pulling up meets resistance; pulling down follows the finger.
      el.style.transform = `translateY(${dy >= 0 ? dy : dy * 0.15}px)`;
    },
    onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      if (!d.active) return;
      const dy = e.clientY - d.startY;
      const shown = dy >= 0 ? dy : dy * 0.15;
      // A finger that stopped before lifting is not a flick.
      const velocity = e.timeStamp - d.lastT > 90 ? 0 : d.velocity;
      settle(shouldDismissSheet(dy, velocity, panelRef.current?.offsetHeight ?? 0), shown);
    },
    onPointerCancel: (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      if (d.active) settle(false, Math.max(0, e.clientY - d.startY));
    }
  };
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** True while `ref`'s content has nothing the keyboard can reach (a page of text, or only disabled buttons). */
function useNothingFocusable(ref: RefObject<HTMLElement | null>): boolean {
  const [none, setNone] = useState(false);
  // Before the first paint: a keyboard is never one frame ahead of its tab stop.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const look = () => setNone(el.querySelector(FOCUSABLE) === null);
    look();
    if (typeof MutationObserver === 'undefined') return;
    const mo = new MutationObserver(look);
    mo.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled'] });
    return () => mo.disconnect();
  }, [ref]);
  return none;
}

/** Modal bottom sheet (centered dialog on wide screens) with focus trap and Escape-to-close. */
export function Panel({ title, children, footer, onClose, headerExtra, className = '', testId, shortcuts = 'all', bodyFocusable = false }: PanelProps) {
  const closePanel = useUI((s) => s.closePanel);
  const close = onClose ?? closePanel;
  const ref = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const bodyIsStop = useNothingFocusable(bodyRef) || bodyFocusable;
  const titleId = useId();
  // Read through a ref: a caller's inline `onClose` must not re-run the focus effect below on every render.
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  const sheetDrag = useSheetDrag(ref, close);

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
        closeRef.current();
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
  }, []);

  return (
    <div
      className="ti-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div ref={ref} className={`ti-panel ${className}`} role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid={testId}>
        <div className="ti-panel__head" {...sheetDrag}>
          <span className="ti-panel__grab" aria-hidden="true" />
          <h2 className="ti-panel__title" id={titleId}>
            {title}
          </h2>
          {headerExtra}
          {shortcuts !== 'none' && (
            <IconButton label="Add a task" className="ti-shortcut" sfx="pop" data-testid="panel-add-task" onClick={() => useUI.getState().setQuickAdd(true)}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
              </svg>
            </IconButton>
          )}
          {shortcuts === 'all' && (
            <IconButton label="Quest log" className="ti-shortcut" data-testid="panel-questlog" onClick={() => useUI.getState().openPanel('questLog')}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3.5" y="4.5" width="5" height="5" rx="1.6" />
                  <path d="M12 7h8.5M12 16.5h8.5M3.6 16.4l1.8 1.8 3.2-3.6" />
                </g>
              </svg>
            </IconButton>
          )}
          <IconButton label="Close" sfx="close" onClick={close}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </IconButton>
        </div>
        <div ref={bodyRef} className="ti-panel__body" {...(bodyIsStop ? { tabIndex: 0, role: 'region', 'aria-labelledby': titleId } : {})}>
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
  const listRef = useRef<HTMLDivElement>(null);
  // A tab picked at the edge of a scrolling row comes fully into view, with a peek at its neighbours.
  useEffect(() => {
    const list = listRef.current;
    const on = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!list || !on || list.scrollWidth <= list.clientWidth) return;
    const l = list.getBoundingClientRect();
    const t = on.getBoundingClientRect();
    list.scrollTo?.({ left: list.scrollLeft + t.left + t.width / 2 - (l.left + l.width / 2), behavior: motionReduced() ? 'auto' : 'smooth' });
  }, [value]);
  return (
    <div
      ref={listRef}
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
        btns[n]?.focus({ preventScroll: true });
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
