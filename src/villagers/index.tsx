/** Villagers public API. OWNER: villagers agent. (Phase-0 stub; replaced in Phase 1.) */
import { create } from 'zustand';
import type { DayKey, DialogueContext, VillagerDef, VillagerId, VillagerQuest } from '../core/types';

export interface DialogueChoice {
  label: string;
  action: 'acceptQuest' | 'declineQuest' | 'claimQuest' | 'close' | 'more';
  questId?: string;
}
export interface VillagersState {
  quests: VillagerQuest[];
  friendship: Record<VillagerId, number>;
  lastTalkDay: Record<VillagerId, DayKey>;
  talkingTo: VillagerId | null;
  dialogue: { villagerId: VillagerId; lines: string[]; index: number; choices?: DialogueChoice[] } | null;
  acceptQuest: (id: string) => void;
  claimQuest: (id: string) => void;
  startTalk: (id: VillagerId) => void;
  advanceDialogue: () => void;
  endTalk: () => void;
}
export const useVillagers = create<VillagersState>(() => ({
  quests: [],
  friendship: {},
  lastTalkDay: {},
  talkingTo: null,
  dialogue: null,
  acceptQuest: () => undefined,
  claimQuest: () => undefined,
  startTalk: () => undefined,
  advanceDialogue: () => undefined,
  endTalk: () => undefined
}));
export function Villagers() {
  return null;
}
export function VillagerModel(_p: { def: VillagerDef; anim?: 'idle' | 'walk' | 'hop' | 'talk' | 'sleep' }) {
  return null;
}
export function DialogueBox() {
  return null;
}
export function VillagerQuestsPanel() {
  return null;
}
export function VillagerPortrait(_p: { villagerId: VillagerId; size?: number }) {
  return null;
}
export function startTalk(id: VillagerId): void {
  useVillagers.getState().startTalk(id);
}
export function claimableQuestCount(): number {
  return 0;
}
export function sayLine(_v: VillagerId, _c: DialogueContext, _t?: Record<string, string>): string {
  return '';
}
export function initVillagers(): void {}
