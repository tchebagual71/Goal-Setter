/** UI bus listeners and keyboard shortcuts. */
import { bus } from '../core/events';
import { inputState } from '../core/input';
import { getSettings } from '../core/settings';
import { useUI } from '../core/ui-store';
import { useQuests } from '../quests';
import { useUILocal } from './store';

const UNDO_TOAST_MS = 6000;
let initialized = false;
const offs: (() => void)[] = [];

function isEditable(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable;
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  if (inputState.typing || isEditable(document.activeElement)) return;
  const ui = useUI.getState();
  const local = useUILocal.getState();
  const free = !ui.panel && !ui.quickAddOpen && !local.menuOpen && !ui.decorating && getSettings().onboarded;
  if (!free) return;
  if (e.key === 'n' || e.key === 'N' || e.key === '+') {
    e.preventDefault();
    bus.emit('ui:sfx', { name: 'pop' });
    ui.setQuickAdd(true);
  } else if (e.key === 'q' || e.key === 'Q') {
    e.preventDefault();
    ui.openPanel('questLog');
  } else if (e.key === 'm' || e.key === 'M') {
    e.preventDefault();
    local.setMenu(true);
  }
}

/** Attach UI listeners (idempotent). */
export function initUI(): void {
  if (initialized) return;
  initialized = true;
  const toast = (...args: Parameters<ReturnType<typeof useUI.getState>['toast']>) => useUI.getState().toast(...args);

  offs.push(
    bus.on('task:completed', ({ task, record }) => {
      const coins = record.reward.coins;
      const stars = record.reward.stars;
      const parts = [`+${coins} coins`];
      if (stars > 0) parts.push(`+${stars} ${stars === 1 ? 'star' : 'stars'}`);
      toast({
        text: `Nice! ${parts.join(', ')}`,
        tone: 'reward',
        ttlMs: UNDO_TOAST_MS,
        action: { label: 'Undo', run: () => useQuests.getState().uncompleteTask(task.id) }
      });
    }),
    bus.on('task:uncompleted', ({ task }) => {
      toast({ text: `Undone. “${task.title}” is back in your quest log.`, tone: 'info', ttlMs: 2500 });
    }),
    bus.on('unlock:available', ({ node }) => {
      toast({
        text: `New unlock ready in the Star Tree: ${node.label}!`,
        tone: 'success',
        ttlMs: 5000,
        action: { label: 'Open', run: () => useUI.getState().openPanel('starTree') }
      });
    }),
    bus.on('save:imported', () => {
      toast({ text: 'Save loaded. Your island is just as you left it!', tone: 'success' });
    }),
    bus.on('save:reset', () => {
      useUILocal.getState().setMenu(false);
      useUI.getState().closeAll();
      toast({ text: 'A fresh start! Your old island is kept as a backup.', tone: 'info' });
    })
  );

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown);
    offs.push(() => window.removeEventListener('keydown', onKeyDown));
  }
}

/** Test helper: detach listeners so initUI can run again. */
export function __resetUIForTests(): void {
  for (const off of offs.splice(0)) off();
  initialized = false;
}
