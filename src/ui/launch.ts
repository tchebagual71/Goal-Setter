/**
 * Launch intents: what the app was opened *for*.
 *
 *   ?add=1                     app-icon shortcut "Add a task"  → quick-add
 *   ?quests=1                  app-icon shortcut "Quest log" (and notification taps with no window left)
 *   ?title=…&text=…&url=…      share target ("Share to Tidy Isles") → quick-add with the text filled in
 *
 * Handled once after the first render; the query is removed afterwards so a reload does not repeat it.
 */
import { useSettings } from '../core/settings';
import { useUI } from '../core/ui-store';
import { useUILocal } from './store';

export type LaunchIntent = { kind: 'add'; text: string } | { kind: 'quests' };

const INTENT_KEYS = ['add', 'quests', 'title', 'text', 'url'] as const;
/** Same limit as the quick-add field. */
const TITLE_MAX = 120;

/** One tidy line out of whatever another app shared: the text if there is any, else the title, else the link. */
export function sharedTextToTitle(title: string | null, text: string | null, url: string | null): string {
  const clean = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
  const t = clean(text);
  const ti = clean(title);
  const u = clean(url);
  let out = t || ti || u;
  // A shared page usually arrives as title + link: keep the title, it is the part a person would type.
  if (t && ti && t !== ti && /^https?:\/\/\S+$/.test(t)) out = ti;
  if (out.length > TITLE_MAX) out = `${out.slice(0, TITLE_MAX - 1).trimEnd()}…`;
  return out;
}

/** Read the intent from a location.search string; null when the launch was an ordinary one. */
export function parseLaunchIntent(search: string): LaunchIntent | null {
  const q = new URLSearchParams(search);
  if (q.has('title') || q.has('text') || q.has('url')) {
    return { kind: 'add', text: sharedTextToTitle(q.get('title'), q.get('text'), q.get('url')) };
  }
  if (q.has('add')) return { kind: 'add', text: '' };
  if (q.has('quests')) return { kind: 'quests' };
  return null;
}

/** The search string without our keys (everything else, e.g. `?e2e`, is kept as it was). */
export function stripLaunchParams(search: string): string {
  const q = new URLSearchParams(search);
  for (const k of INTENT_KEYS) q.delete(k);
  const rest = q.toString().replace(/=(?=&|$)/g, '');
  return rest ? `?${rest}` : '';
}

/**
 * Put text into the open quick-add field as if it had been typed (the field is a controlled input, so the
 * value goes through the native setter and an `input` event). Falls back to the task editor's draft if the
 * field never appears.
 */
function prefillQuickAdd(text: string, triesLeft = 40): void {
  const input = document.querySelector<HTMLInputElement>('[data-testid="quickadd-input"]');
  if (input) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    if (setter) setter.call(input, text);
    else input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus({ preventScroll: true });
    return;
  }
  if (triesLeft <= 0) {
    useUILocal.getState().setEditorDraft({ title: text });
    useUI.getState().openPanel('taskEditor');
    return;
  }
  setTimeout(() => prefillQuickAdd(text, triesLeft - 1), 50);
}

/** Carry out an intent now (the player is past onboarding). */
export function performLaunchIntent(intent: LaunchIntent): void {
  const ui = useUI.getState();
  if (intent.kind === 'quests') {
    ui.openPanel('questLog');
    return;
  }
  useUILocal.getState().setMenu(false);
  ui.setQuickAdd(true);
  if (intent.text) prefillQuickAdd(intent.text);
}

let waiting: (() => void) | null = null;

/**
 * Handle the launch query once: open quick-add / the quest log and strip the query.
 * During onboarding the shortcuts are ignored (the tutorial is about to show both), but shared text is
 * kept and offered as soon as onboarding is done so it is never lost.
 */
export function runLaunchIntent(): LaunchIntent | null {
  if (typeof window === 'undefined') return null;
  const intent = parseLaunchIntent(window.location.search);
  if (!intent) return null;
  try {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${stripLaunchParams(window.location.search)}${window.location.hash}`);
  } catch {
    /* a sandboxed frame may refuse; the intent still runs once per load */
  }
  if (useSettings.getState().settings.onboarded) {
    performLaunchIntent(intent);
    return intent;
  }
  if (intent.kind === 'add' && intent.text) {
    waiting?.();
    const off = useSettings.subscribe((s) => {
      if (!s.settings.onboarded) return;
      off();
      waiting = null;
      // Let the last onboarding card leave first.
      setTimeout(() => performLaunchIntent(intent), 0);
    });
    waiting = off;
  }
  return intent;
}

/** Test helper. */
export function __resetLaunchForTests(): void {
  waiting?.();
  waiting = null;
}
