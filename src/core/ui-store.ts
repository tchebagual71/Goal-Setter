/**
 * Global UI state: which panel is open, panel params, toasts, celebration lock.
 * OWNER: lead (src/core). Any module may call these actions.
 */
import { create } from 'zustand';
import { bus } from './events';
import { uid } from './ids';
import { inputState } from './input';
import type { PanelId, Toast } from './types';

export interface PanelParams {
  /** taskEditor: edit an existing task (absent = new task). */
  taskId?: string;
  /** taskEditor: prefill goal. */
  goalId?: string;
  /** shop/catalog/inventory: initial tab. */
  tab?: string;
  /** villagerQuests: filter to one villager. */
  villagerId?: string;
}

interface UIStore {
  panel: PanelId | null;
  params: PanelParams;
  /** Panel stack so closing a sub-panel returns to the previous (e.g. taskEditor -> questLog). */
  stack: { panel: PanelId; params: PanelParams }[];
  quickAddOpen: boolean;
  /** Decorate mode: world taps place items; HUD shows decorate toolbar. */
  decorating: boolean;
  toasts: Toast[];
  /** Notices waiting for a better moment (see `setToastGate`), oldest first. */
  heldToasts: Toast[];
  openPanel: (panel: PanelId, params?: PanelParams) => void;
  /** Close the current panel, returning to the one below it in the stack if any. */
  closePanel: () => void;
  closeAll: () => void;
  setQuickAdd: (open: boolean) => void;
  setDecorating: (on: boolean) => void;
  toast: (t: Omit<Toast, 'id' | 'ttlMs'> & { ttlMs?: number }) => string;
  /** Remove a toast, shown or held. */
  dismissToast: (id: string) => void;
  /** Change a toast in place, shown or held (a shown one gets its full time again). False when it is gone. */
  updateToast: (id: string, patch: Partial<Pick<Toast, 'text' | 'action'>>) => boolean;
  /** Take a shown toast off the screen until `showToast`. */
  holdToast: (id: string) => void;
  /** Put a held toast on screen; its time starts now. */
  showToast: (id: string) => void;
}

function syncBlocked(s: Pick<UIStore, 'panel' | 'quickAddOpen'>): void {
  inputState.blocked = s.panel !== null || s.quickAddOpen;
}

type ToastGate = (t: Toast) => boolean;
let toastGate: ToastGate | null = null;
/** The ui decides which new toasts wait in `heldToasts`; it must release them itself. No gate: all show at once. */
export function setToastGate(gate: ToastGate | null): void {
  toastGate = gate;
}

const toastTimers = new Map<string, ReturnType<typeof setTimeout>>();
function stopToastTimer(id: string): void {
  clearTimeout(toastTimers.get(id));
  toastTimers.delete(id);
}
function startToastTimer(t: Toast): void {
  stopToastTimer(t.id);
  toastTimers.set(
    t.id,
    setTimeout(() => useUI.getState().dismissToast(t.id), t.ttlMs)
  );
}

export const useUI = create<UIStore>((set, get) => ({
  panel: null,
  params: {},
  stack: [],
  quickAddOpen: false,
  decorating: false,
  toasts: [],
  heldToasts: [],
  openPanel: (panel, params = {}) => {
    const cur = get();
    const stack = cur.panel && cur.panel !== panel ? [...cur.stack, { panel: cur.panel, params: cur.params }] : cur.stack;
    set({ panel, params, stack, quickAddOpen: false });
    syncBlocked(get());
    bus.emit('ui:panelOpened', { panel });
  },
  closePanel: () => {
    const cur = get();
    if (!cur.panel) return;
    const closed = cur.panel;
    const prev = cur.stack[cur.stack.length - 1];
    if (prev) set({ panel: prev.panel, params: prev.params, stack: cur.stack.slice(0, -1) });
    else set({ panel: null, params: {}, stack: [] });
    syncBlocked(get());
    bus.emit('ui:panelClosed', { panel: closed });
  },
  closeAll: () => {
    const closed = get().panel;
    set({ panel: null, params: {}, stack: [], quickAddOpen: false });
    syncBlocked(get());
    if (closed) bus.emit('ui:panelClosed', { panel: closed });
  },
  setQuickAdd: (open) => {
    set({ quickAddOpen: open });
    syncBlocked(get());
  },
  setDecorating: (on) => set({ decorating: on }),
  toast: (t) => {
    const id = uid('toast');
    const toast: Toast = { ttlMs: 3500, ...t, id };
    if (toastGate?.(toast)) {
      set((s) => ({ heldToasts: [...s.heldToasts, toast] }));
      return id;
    }
    set((s) => ({ toasts: [...s.toasts.slice(-3), toast] }));
    startToastTimer(toast);
    return id;
  },
  dismissToast: (id) => {
    stopToastTimer(id);
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id), heldToasts: s.heldToasts.filter((t) => t.id !== id) }));
  },
  updateToast: (id, patch) => {
    const change = (list: Toast[]) => list.map((t) => (t.id === id ? { ...t, ...patch } : t));
    set((s) => ({ toasts: change(s.toasts), heldToasts: change(s.heldToasts) }));
    const shown = get().toasts.find((t) => t.id === id);
    if (shown) startToastTimer(shown);
    return shown !== undefined || get().heldToasts.some((t) => t.id === id);
  },
  holdToast: (id) => {
    const toast = get().toasts.find((t) => t.id === id);
    if (!toast) return;
    stopToastTimer(id);
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id), heldToasts: [...s.heldToasts, toast] }));
  },
  showToast: (id) => {
    const toast = get().heldToasts.find((t) => t.id === id);
    if (!toast) return;
    set((s) => ({ toasts: [...s.toasts.slice(-3), toast], heldToasts: s.heldToasts.filter((t) => t.id !== id) }));
    startToastTimer(toast);
  }
}));
