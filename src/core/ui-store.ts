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
  openPanel: (panel: PanelId, params?: PanelParams) => void;
  /** Close the current panel, returning to the one below it in the stack if any. */
  closePanel: () => void;
  closeAll: () => void;
  setQuickAdd: (open: boolean) => void;
  setDecorating: (on: boolean) => void;
  toast: (t: Omit<Toast, 'id' | 'ttlMs'> & { ttlMs?: number }) => string;
  dismissToast: (id: string) => void;
}

function syncBlocked(s: Pick<UIStore, 'panel' | 'quickAddOpen'>): void {
  inputState.blocked = s.panel !== null || s.quickAddOpen;
}

export const useUI = create<UIStore>((set, get) => ({
  panel: null,
  params: {},
  stack: [],
  quickAddOpen: false,
  decorating: false,
  toasts: [],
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
    set((s) => ({ toasts: [...s.toasts.slice(-3), toast] }));
    setTimeout(() => get().dismissToast(id), toast.ttlMs);
    return id;
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
}));
