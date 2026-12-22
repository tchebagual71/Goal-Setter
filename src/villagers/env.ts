/**
 * Everything the villagers module reads from other modules, behind one overridable object so that
 * store logic can be unit-tested with fixtures (tests call `setVillagerEnv`).
 */
import type { CompletionRecord, DayKey, DialogueLine, ItemDef, ItemId, Season, Task, VillagerDef, VillagerId, VillagerQuestTemplate, IslandId } from '../core/types';
import {
  CONTENT,
  FRIENDSHIP_TIERS,
  SOCIAL,
  birthdayLines,
  friendshipKeepsake,
  friendshipLines,
  getIsland,
  keepsakeItemIds,
  getItem,
  giftTable,
  type BirthdayLines,
  type FriendshipLines,
  type FriendshipTier
} from '../content';
import { isVillagerUnlocked } from '../progression';
import { selectOpenTasks, tasksCompletedOn, useQuests } from '../quests';
import { useAvatar } from '../avatar';
import { getClock, useWorld } from '../world';
import { todayKey } from '../core/time';

export interface VillagerEnv {
  villagers: () => readonly VillagerDef[];
  lines: () => readonly DialogueLine[];
  templates: () => readonly VillagerQuestTemplate[];
  giftTable: () => readonly ItemDef[];
  /** Friendship milestones, lowest first. */
  tiers: () => readonly FriendshipTier[];
  /** Lines a villager only says to friends, and when handing over a milestone keepsake. */
  friendshipLines: (id: VillagerId) => FriendshipLines | undefined;
  /** The keepsake a villager gives at a tier (0-based). */
  friendshipKeepsake: (def: VillagerDef, tier: number) => ItemId | undefined;
  birthdayLines: (id: VillagerId) => BirthdayLines | undefined;
  /** The villager's greeting for a festival that is on today (template, not filled), or null. */
  festivalGreeting: (def: VillagerDef) => string | null;
  /** Keepsakes handed out after a birthday party. */
  birthdayKeepsakes: () => readonly ItemId[];
  /** Friendship and birthday keepsakes (never random gifts). */
  isKeepsake: (id: ItemId) => boolean;
  /** Outfit pieces land in the wardrobe, everything else in the bag. */
  isOutfit: (id: ItemId) => boolean;
  itemName: (id: ItemId) => string;
  islandName: (id: IslandId) => string;
  isUnlocked: (id: VillagerId) => boolean;
  openTasks: () => readonly Task[];
  tasksToday: () => number;
  /** Every completion recorded on that day (what quests are credited from). */
  completionsOn: (day: DayKey) => readonly CompletionRecord[];
  /** The task behind a completion, if it still exists. */
  taskById: (id: string) => Task | null;
  streak: () => number;
  playerName: () => string;
  hour: () => number;
  season: () => Season;
  currentIsland: () => IslandId;
  random: () => number;
}

let festivalGreeter: ((def: VillagerDef) => string | null) | null = null;

/** The seasons module tells villagers what to say during a festival (villagers never import it). */
export function setFestivalGreeter(fn: ((def: VillagerDef) => string | null) | null): void {
  festivalGreeter = fn;
}

let keepsakeCache: Set<ItemId> | null = null;

const defaultEnv: VillagerEnv = {
  villagers: () => CONTENT.villagers,
  lines: () => CONTENT.dialogue,
  templates: () => CONTENT.questTemplates,
  giftTable: () => giftTable(),
  tiers: () => FRIENDSHIP_TIERS,
  friendshipLines: (id) => friendshipLines(id),
  friendshipKeepsake: (def, tier) => friendshipKeepsake(def, tier),
  birthdayLines: (id) => birthdayLines(id),
  festivalGreeting: (def) => festivalGreeter?.(def) ?? null,
  birthdayKeepsakes: () => SOCIAL.birthdayKeepsakes,
  isKeepsake: (id) => (keepsakeCache ??= keepsakeItemIds()).has(id),
  isOutfit: (id) => getItem(id)?.category === 'outfit',
  itemName: (id) => getItem(id)?.name ?? 'a little something',
  islandName: (id) => {
    try {
      return getIsland(id).name;
    } catch {
      return 'the island';
    }
  },
  isUnlocked: (id) => isVillagerUnlocked(id),
  openTasks: () => selectOpenTasks(useQuests.getState()),
  tasksToday: () => tasksCompletedOn(useQuests.getState(), todayKey()),
  completionsOn: (day) => useQuests.getState().completions.filter((c) => c.dayKey === day),
  taskById: (id) => useQuests.getState().tasks.find((t) => t.id === id) ?? null,
  streak: () => useQuests.getState().streak.current,
  playerName: () => useAvatar.getState().look.name || 'friend',
  hour: () => getClock().hour,
  season: () => getClock().season,
  currentIsland: () => useWorld.getState().currentIsland,
  random: () => Math.random()
};

export const env: VillagerEnv = { ...defaultEnv };

/** Override parts of the environment (tests). Pass nothing to restore defaults. */
export function setVillagerEnv(patch?: Partial<VillagerEnv>): void {
  Object.assign(env, defaultEnv, patch ?? {});
}

export function findVillager(id: VillagerId): VillagerDef | undefined {
  return env.villagers().find((v) => v.id === id);
}
