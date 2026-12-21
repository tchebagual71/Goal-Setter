/** Boot sequence. OWNER: lead (src/core). */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/theme.css';
import { attachKeyboard } from './input';
import { bus } from './events';
import { startDayWatcher } from './time';
import { loadGame, SaveLoadError, setExternalSyncListener } from './save';
import { CrashScreen, ErrorBoundary } from './ErrorBoundary';
import { useUI } from './ui-store';
import './settings';
import { initQuests } from '../quests';
import { initProgression } from '../progression';
import { initAvatar } from '../avatar';
import { initVillagers } from '../villagers';
import { initWorld } from '../world';
import { initJuice } from '../juice';
import { initUI } from '../ui';
import { App } from './App';
import { registerServiceWorker } from './pwa';
import { installTestHooks } from './test-hooks';
import { initIntegration } from './integration';

const rootEl = document.getElementById('root')!;
let root: ReturnType<typeof createRoot> | null = null;
const getRoot = () => (root ??= createRoot(rootEl));

function initModules() {
  // Init order matters: listeners must be attached before the save loads and events fire.
  initQuests();
  initProgression();
  initAvatar();
  initVillagers();
  initWorld();
  initJuice();
  initUI();
  initIntegration();
  attachKeyboard();
  installTestHooks();
}

async function start() {
  try {
    await loadGame();
  } catch (err) {
    // Nothing has been written: the save on this device is untouched. Never start a fresh game over it.
    const newer = err instanceof SaveLoadError && err.reason === 'newer-version';
    getRoot().render(
      <CrashScreen
        title={newer ? 'This save is from a newer Tidy Isles' : 'Your island could not be loaded just now'}
        message={
          newer
            ? 'Your progress is safe. Close every Tidy Isles tab and open it again to get the latest version.'
            : 'Your progress is safe and nothing was changed. This is usually temporary: close other Tidy Isles tabs and try again.'
        }
        onRetry={() => void start()}
      />
    );
    return;
  }
  startDayWatcher((dayKey) => bus.emit('day:changed', { dayKey }));
  setExternalSyncListener(() => useUI.getState().toast({ text: 'Caught up with changes from another tab.', tone: 'info' }));
  getRoot().render(
    <StrictMode>
      <ErrorBoundary
        fallback={(reset) => (
          <CrashScreen
            title="Something went wrong"
            message="Your progress is saved. Try again, and if it keeps happening you can export your data to keep it safe."
            onRetry={reset}
          />
        )}
      >
        <App />
      </ErrorBoundary>
    </StrictMode>
  );
  registerServiceWorker();
}

window.addEventListener('unhandledrejection', (e) => console.error('[tidy-isles] unhandled rejection', e.reason));

initModules();
void start();
