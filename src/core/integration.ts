/**
 * Cross-module glue that no single module owns. OWNER: lead (src/core).
 * Keeps overlays mutually exclusive: opening a panel ends a conversation; starting a conversation closes panels.
 */
import { useVillagers } from '../villagers';
import { bus } from './events';
import { useUI } from './ui-store';

let wired = false;

export function initIntegration(): void {
  if (wired) return;
  wired = true;
  bus.on('ui:panelOpened', () => {
    if (useVillagers.getState().talkingTo) useVillagers.getState().endTalk();
  });
  useUI.subscribe((s, prev) => {
    if (s.quickAddOpen && !prev.quickAddOpen && useVillagers.getState().talkingTo) useVillagers.getState().endTalk();
  });
  bus.on('villager:talkStart', () => {
    const ui = useUI.getState();
    if (ui.panel || ui.quickAddOpen) ui.closeAll();
  });
}
