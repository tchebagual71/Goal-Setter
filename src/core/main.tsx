/** Boot sequence. OWNER: lead (src/core). */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/theme.css';
import { attachKeyboard } from './input';
import { bus } from './events';
import { startDayWatcher } from './time';
import { loadGame } from './save';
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

async function boot() {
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
  await loadGame();
  startDayWatcher((dayKey) => bus.emit('day:changed', { dayKey }));
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
  registerServiceWorker();
}

void boot();
