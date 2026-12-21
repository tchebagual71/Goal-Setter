/**
 * Villagers public API. OWNER: villagers agent.
 * NPC models & behavior, reaction bubbles, dialogue, friendship and villager bonus quests.
 */
import type { DialogueContext, VillagerId } from '../core/types';
import { findVillager } from './env';
import { lineFor, useVillagers } from './store';

export { useVillagers, claimableQuestCount, FRIENDSHIP_MAX } from './store';
export type { VillagersState, DialogueChoice, DialogueState } from './store';
export { Villagers, TALK_RADIUS } from './Villagers';
export { VillagerModel } from './model/VillagerModel';
export type { VillagerModelProps } from './model/VillagerModel';
export { DialogueBox } from './DialogueBox';
export { VillagerQuestsPanel } from './VillagerQuestsPanel';
export { VillagerPortrait, VillagerFace } from './VillagerPortrait';
export { initVillagers, villagerSays } from './init';
export { MAX_ACTIVE_QUESTS } from './logic/quests';
export type { VillagerAnim } from './reactions';

export function startTalk(id: VillagerId): void {
  useVillagers.getState().startTalk(id);
}

/** A filled line for a villager and context (tokens override the defaults). Empty string if unknown villager. */
export function sayLine(villagerId: VillagerId, context: DialogueContext, tokens?: Record<string, string>): string {
  const def = findVillager(villagerId);
  return def ? lineFor(def, context, tokens) : '';
}
