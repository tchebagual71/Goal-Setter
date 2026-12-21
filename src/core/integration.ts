/**
 * Cross-module glue that no single module owns. OWNER: lead (src/core).
 * Keeps overlays mutually exclusive: opening a panel ends a conversation; starting a conversation closes panels.
 */
import { noteLifetimeTasks } from '../progression';
import { selectStats, useQuests } from '../quests';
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
  // A reset/import replaces the island under the player: leave decorate mode (its ghost was cancelled already).
  const leaveDecorate = () => {
    if (useUI.getState().decorating) useUI.getState().setDecorating(false);
  };
  bus.on('save:reset', leaveDecorate);
  bus.on('save:imported', leaveDecorate);
  // The home is built by real tasks: feed progression the lifetime completed-task count. It keeps the highest
  // count ever seen, so an undo never un-builds anything. Loading a save syncs silently (no ceremony).
  const lifetimeTasks = () => selectStats(useQuests.getState()).allTime;
  bus.on('task:completed', () => noteLifetimeTasks(lifetimeTasks()));
  bus.on('save:loaded', () => noteLifetimeTasks(lifetimeTasks(), { silent: true }));
  bus.on('save:imported', () => noteLifetimeTasks(lifetimeTasks(), { silent: true }));
  bus.on('villager:talkStart', () => {
    const ui = useUI.getState();
    if (ui.panel || ui.quickAddOpen) ui.closeAll();
  });
}
