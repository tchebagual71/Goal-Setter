/**
 * UI-module state.
 * - `useUIPrefs`: persisted slice 'ui' (quest-log filters, onboarding progress, dismissed hints).
 * - `useUILocal`: transient state (menu sheet, editor prefill, joystick visibility).
 */
import { create } from 'zustand';
import { inputState } from '../core/input';
import { markDirty, registerSlice } from '../core/save';
import { isValidDayKey } from '../core/time';
import { TASK_CATEGORIES, type TaskCategory, type TaskDraft } from '../core/types';
import { useUI } from '../core/ui-store';
import { TASK_SORTS, type TaskSort } from '../quests';

export const QUESTLOG_TABS = ['today', 'anytime', 'upcoming', 'all', 'goals', 'done'] as const;
export type QuestLogTab = (typeof QUESTLOG_TABS)[number];
export type CategoryFilter = TaskCategory | 'all';
export const QUICK_ADD_DUE = ['none', 'today', 'tomorrow'] as const;
/** The due-date chip selected in quick-add. */
export type QuickAddDue = (typeof QUICK_ADD_DUE)[number];

export interface UIPrefs {
  questLogTab: QuestLogTab;
  categoryFilter: CategoryFilter;
  /** How open tasks are listed in the quest log (smart = each tab's own order). */
  questLogSort: TaskSort;
  /** 0 welcome, 1 look, 2 guide, 3 brain-dump (up to 3 tasks), 4 check one off and undo it, 5 the Star Tree. */
  onboardingStep: number;
  /** Tasks added during onboarding step 3, in order (at most ONBOARDING_MAX_TASKS). */
  onboardingTaskIds: string[];
  /** Quick-add "Due today" / "Tomorrow" chips remember their last state. */
  quickAddDue: QuickAddDue;
  /** Day key on which the "Pick up to 3 for today" card was answered (picked or skipped): it stays away that day. */
  pickTodayHandledDay: string | null;
  dismissedHints: string[];
}

export const ONBOARDING_STEPS = 6;
export const ONBOARDING_MAX_TASKS = 3;

export const DEFAULT_PREFS: UIPrefs = {
  questLogTab: 'today',
  categoryFilter: 'all',
  questLogSort: 'smart',
  onboardingStep: 0,
  onboardingTaskIds: [],
  quickAddDue: 'none',
  pickTodayHandledDay: null,
  dismissedHints: []
};

interface UIPrefsStore extends UIPrefs {
  setPrefs: (patch: Partial<UIPrefs>) => void;
  dismissHint: (id: string) => void;
}

export const useUIPrefs = create<UIPrefsStore>((set) => ({
  ...DEFAULT_PREFS,
  setPrefs: (patch) => set(patch),
  dismissHint: (id) => set((s) => (s.dismissedHints.includes(id) ? s : { dismissedHints: [...s.dismissedHints, id] }))
}));

function pickPrefs(s: UIPrefs): UIPrefs {
  return {
    questLogTab: s.questLogTab,
    categoryFilter: s.categoryFilter,
    questLogSort: s.questLogSort,
    onboardingStep: s.onboardingStep,
    onboardingTaskIds: s.onboardingTaskIds,
    quickAddDue: s.quickAddDue,
    pickTodayHandledDay: s.pickTodayHandledDay,
    dismissedHints: s.dismissedHints
  };
}

/** Merge unknown persisted data onto defaults, dropping anything malformed. */
export function sanitizePrefs(data: unknown): UIPrefs {
  const out: UIPrefs = { ...DEFAULT_PREFS, onboardingTaskIds: [], dismissedHints: [] };
  if (!data || typeof data !== 'object') return out;
  const d = data as Record<string, unknown>;
  if (typeof d.questLogTab === 'string' && (QUESTLOG_TABS as readonly string[]).includes(d.questLogTab)) out.questLogTab = d.questLogTab as QuestLogTab;
  if (typeof d.categoryFilter === 'string' && (d.categoryFilter === 'all' || (TASK_CATEGORIES as readonly string[]).includes(d.categoryFilter))) {
    out.categoryFilter = d.categoryFilter as CategoryFilter;
  }
  if (typeof d.questLogSort === 'string' && (TASK_SORTS as readonly string[]).includes(d.questLogSort)) out.questLogSort = d.questLogSort as TaskSort;
  if (typeof d.onboardingStep === 'number' && Number.isFinite(d.onboardingStep)) {
    out.onboardingStep = Math.max(0, Math.min(ONBOARDING_STEPS - 1, Math.floor(d.onboardingStep)));
  }
  if (Array.isArray(d.onboardingTaskIds)) {
    out.onboardingTaskIds = d.onboardingTaskIds.filter((x): x is string => typeof x === 'string').slice(0, ONBOARDING_MAX_TASKS);
  }
  // Saves made mid-onboarding before the brain-dump step held a single task.
  else if (typeof d.onboardingTaskId === 'string') out.onboardingTaskIds = [d.onboardingTaskId];
  if (typeof d.quickAddDue === 'string' && (QUICK_ADD_DUE as readonly string[]).includes(d.quickAddDue)) out.quickAddDue = d.quickAddDue as QuickAddDue;
  // Saves from before the Tomorrow chip stored a boolean "Today" toggle.
  else if (d.quickAddToday === true) out.quickAddDue = 'today';
  if (isValidDayKey(d.pickTodayHandledDay)) out.pickTodayHandledDay = d.pickTodayHandledDay;
  if (Array.isArray(d.dismissedHints)) out.dismissedHints = d.dismissedHints.filter((x): x is string => typeof x === 'string');
  return out;
}

registerSlice<UIPrefs>({
  key: 'ui',
  version: 1,
  serialize: () => pickPrefs(useUIPrefs.getState()),
  hydrate: (data) => useUIPrefs.setState(sanitizePrefs(data)),
  reset: () => useUIPrefs.setState({ ...DEFAULT_PREFS, onboardingTaskIds: [], dismissedHints: [] }),
  validate: (d) => !!d && typeof d === 'object'
});
const PREF_KEYS = Object.keys(DEFAULT_PREFS) as (keyof UIPrefs)[];
useUIPrefs.subscribe((s, prev) => {
  if (PREF_KEYS.some((k) => s[k] !== prev[k])) markDirty();
});

/* ---------------- transient ---------------- */

/** What quick-add starts with when something else fills it in (text shared from another app). */
export type QuickAddDraft = Pick<TaskDraft, 'title' | 'size' | 'category'>;

interface UILocalStore {
  menuOpen: boolean;
  /** Prefill for a *new* task in the editor (from quick-add "More details"). Consumed on open. */
  editorDraft: TaskDraft | null;
  /** Prefill for the quick-add sheet; the sheet takes it as soon as it is open (or right away if it already is). */
  quickAddDraft: QuickAddDraft | null;
  /** Touch joystick shown (coarse pointer or a touch happened). */
  touchMode: boolean;
  setMenu: (open: boolean) => void;
  setEditorDraft: (d: TaskDraft | null) => void;
  setQuickAddDraft: (d: QuickAddDraft | null) => void;
  setTouchMode: (on: boolean) => void;
}

export const useUILocal = create<UILocalStore>((set) => ({
  menuOpen: false,
  editorDraft: null,
  quickAddDraft: null,
  touchMode: false,
  setMenu: (open) => {
    set({ menuOpen: open });
    const ui = useUI.getState();
    inputState.blocked = open || ui.panel !== null || ui.quickAddOpen;
  },
  setEditorDraft: (d) => set({ editorDraft: d }),
  setQuickAddDraft: (d) => set({ quickAddDraft: d }),
  setTouchMode: (on) => set({ touchMode: on })
}));

/** Focus/blur handlers for text fields so keyboard movement is ignored while typing. */
export const typingHandlers = {
  onFocus: () => {
    inputState.typing = true;
  },
  onBlur: () => {
    inputState.typing = false;
  }
};
