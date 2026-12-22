/** What the seasons module reads from and does to other modules, in one place (overridable in tests). OWNER: seasons. */
import { CONTENT, FESTIVALS, VISITORS, VISITOR_QUESTS, getIsland, getItem, getVillager, type FestivalDef, type VisitorDef, type VisitorQuestDef } from '../content';
import { bus } from '../core/events';
import { getSettings } from '../core/settings';
import type { CompletionRecord, Goal, ItemDef, ItemId, Task, VillagerDef } from '../core/types';
import { grant, isVillagerUnlocked, useProgress } from '../progression';
import { useQuests } from '../quests';
import type { Hemisphere } from './logic/festivals';

/**
 * Pay with coins. Progression only has `buyItem` for shop stock, so this mirrors how the shop pays
 * (coins down, coinsSpent up). Returns false without touching anything when the wallet is short.
 */
function spendCoins(amount: number, itemId: ItemId): boolean {
  const p = useProgress.getState();
  if (!(amount >= 0) || p.coins < amount) return false;
  useProgress.setState({ coins: p.coins - amount, coinsSpent: p.coinsSpent + amount });
  bus.emit('shop:purchased', { itemId, price: amount });
  return true;
}

/** Take one unplaced copy of an item out of the bag. */
function takeItem(itemId: ItemId): boolean {
  const { inventory } = useProgress.getState();
  const have = inventory[itemId] ?? 0;
  if (have < 1) return false;
  const next = { ...inventory, [itemId]: have - 1 };
  if (next[itemId] === 0) delete next[itemId];
  useProgress.setState({ inventory: next });
  return true;
}

export interface SeasonsEnv {
  festivals: () => readonly FestivalDef[];
  visitors: () => readonly VisitorDef[];
  visitorQuests: () => readonly VisitorQuestDef[];
  hemisphere: () => Hemisphere;
  onboarded: () => boolean;
  completions: () => readonly CompletionRecord[];
  goals: () => readonly Goal[];
  tasks: () => readonly Task[];
  streak: () => number;
  item: (id: ItemId) => ItemDef | undefined;
  /** The player has found this item before (it stays "owned" even when traded away). */
  owns: (id: ItemId) => boolean;
  coins: () => number;
  /** Unplaced collectibles in the bag, for trades. */
  tradeables: () => { item: ItemDef; count: number }[];
  give: (items: ItemId[], coins: number, source: 'quest' | 'shop') => void;
  spendCoins: (amount: number, itemId: ItemId) => boolean;
  takeItem: (id: ItemId) => boolean;
  /** Villagers who have moved in. */
  neighbors: () => VillagerDef[];
  villagerName: (id: string) => string;
  islandName: (id: string) => string;
}

const defaults: SeasonsEnv = {
  festivals: () => FESTIVALS,
  visitors: () => VISITORS,
  visitorQuests: () => VISITOR_QUESTS,
  hemisphere: () => getSettings().hemisphere,
  onboarded: () => getSettings().onboarded,
  completions: () => useQuests.getState().completions,
  goals: () => useQuests.getState().goals,
  tasks: () => useQuests.getState().tasks,
  streak: () => useQuests.getState().streak.current,
  item: (id) => getItem(id),
  owns: (id) => useProgress.getState().discovered.includes(id),
  coins: () => useProgress.getState().coins,
  tradeables: () =>
    Object.entries(useProgress.getState().inventory).flatMap(([id, count]) => {
      const item = getItem(id);
      return item?.category === 'collectible' && count > 0 ? [{ item, count }] : [];
    }),
  give: (items, coins, source) => void grant({ coins, stars: 0, xp: 0, items }, source),
  spendCoins,
  takeItem,
  neighbors: () => CONTENT.villagers.filter((v) => isVillagerUnlocked(v.id)),
  villagerName: (id) => getVillager(id)?.name ?? 'A neighbor',
  islandName: (id) => getIsland(id as Parameters<typeof getIsland>[0])?.name ?? 'A new island'
};

export const env: SeasonsEnv = { ...defaults };

export function setSeasonsEnv(patch: Partial<SeasonsEnv> | null): void {
  Object.assign(env, defaults, patch ?? {});
}
