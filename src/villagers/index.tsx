/**
 * Villagers public API. OWNER: villagers agent.
 * NPC models & behavior, reaction bubbles, dialogue, friendship and villager bonus quests.
 */
import { lazyComponent } from '../core/lazy';
import type { DialogueContext, VillagerId } from '../core/types';
import { findVillager } from './env';
import { lineFor, useVillagers } from './store';

export { useVillagers, claimableQuestCount, selectTrackedQuests, isBestFriend, onFriendshipMilestone, FRIENDSHIP_MAX } from './store';
export type { VillagersState, DialogueChoice, DialogueState, GuestSpeaker, GuestTalk, MilestoneGift } from './store';
// Hook for the seasons module: what villagers say while a festival is on.
export { setFestivalGreeter } from './env';
// Friendship milestones and birthdays (pure helpers, for any surface that shows hearts or dates).
export { bondProgress, bondText, heartsOf, type BondProgress } from './logic/friendship';
export { isBirthdayOn, isBirthdayQuest, nextBirthday, upcomingBirthdays, birthdayLabel, type UpcomingBirthday } from './logic/birthdays';
export { Villagers, TALK_RADIUS } from './Villagers';
export { VillagerModel } from './model/VillagerModel';
export type { VillagerModelProps } from './model/VillagerModel';
export { DialogueBox } from './DialogueBox';
// Code-split panel: loads its chunk on first render (prefetched when idle).
export const VillagerQuestsPanel = lazyComponent(() => import('./VillagerQuestsPanel').then((m) => m.VillagerQuestsPanel));
export { VillagerPortrait, VillagerFace } from './VillagerPortrait';
// Compact "bonus quests in progress" list for other surfaces (quest log, HUD sheets); renders nothing when empty.
export { BonusQuestSummary } from './BonusQuestSummary';
export { labelInk, contrastRatio } from './contrast';
export { initVillagers, villagerSays } from './init';
export { MAX_ACTIVE_QUESTS } from './logic/quests';
export type { VillagerAnim } from './reactions';
import { villagerRuntime } from './reactions';

/** Where each villager on the current island is standing right now (for tests and tooling). */
export function villagerPositions(): { id: VillagerId; x: number; z: number }[] {
  return [...villagerRuntime.entries()].filter(([, r]) => r.present).map(([id, r]) => ({ id, x: r.x, z: r.z }));
}

type GuestTalkHandler = (id: string) => boolean;
let guestTalk: GuestTalkHandler | null = null;

/** The seasons module answers "talk to <id>" for travelers (ids that are not residents). Return true when handled. */
export function setGuestTalkHandler(fn: GuestTalkHandler | null): void {
  guestTalk = fn;
}

export function startTalk(id: VillagerId): void {
  if (!findVillager(id) && guestTalk?.(id)) return;
  useVillagers.getState().startTalk(id);
}

/** A filled line for a villager and context (tokens override the defaults). Empty string if unknown villager. */
export function sayLine(villagerId: VillagerId, context: DialogueContext, tokens?: Record<string, string>): string {
  const def = findVillager(villagerId);
  return def ? lineFor(def, context, tokens) : '';
}
