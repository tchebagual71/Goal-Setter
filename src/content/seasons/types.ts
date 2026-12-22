/** Shapes of the calendar-driven content (festivals, travelers, gazette copy). OWNER: seasons. */
import type { IslandId, ItemId, Personality, Season, TaskCategory, TaskSize, VillagerDef } from '../../core/types';

/**
 * What a festival quest step counts. Every kind counts real completions made on the festival's days:
 *  - count: any task
 *  - category: tasks in one of `categories`
 *  - size: tasks of one of `sizes`
 *  - goalStep: a step of a big goal, or any big (L) task, so it works without goals too
 *  - days: different days with at least one finished task
 *  - variety: different categories
 */
export type FestivalStepKind = 'count' | 'category' | 'size' | 'goalStep' | 'days' | 'variety';

export interface FestivalStepDef {
  /** Unique within the festival. */
  id: string;
  kind: FestivalStepKind;
  target: number;
  title: string;
  note: string;
  tokens: number;
  categories?: TaskCategory[];
  sizes?: TaskSize[];
}

export interface FestivalStallItem {
  itemId: ItemId;
  /** Price in festival tokens. */
  tokens: number;
}

export interface FestivalDef {
  id: string;
  name: string;
  /** The island whose theme the festival celebrates (every island dresses up for it). */
  islandId: IslandId;
  season: Season;
  /** First day, counted from the first day of its season (0-based). */
  startOffset: number;
  /** Length in days. */
  days: number;
  tagline: string;
  description: string;
  /** Bunting and stall colours, and the glow of the lights. */
  palette: { main: string; second: string; third: string; glow: string };
  /** Stall items shown around the plaza as decoration (ids from the stall). */
  dressing: [ItemId, ItemId];
  stall: FestivalStallItem[];
  steps: FestivalStepDef[];
  /** One greeting per personality; tokens {player} {villager} {island} {catchphrase}. */
  greetings: Record<Personality, string>;
}

export type VisitorOfferKind = 'sale' | 'trade' | 'quest';

export interface VisitorDef {
  id: string;
  name: string;
  /** What they do, shown under the name: "Mapmaker". */
  role: string;
  species: VillagerDef['species'];
  colors: VillagerDef['colors'];
  outfit: VillagerDef['outfit'];
  voice: VillagerDef['voice'];
  /** Colour of the travel pack on their back. */
  pack: string;
  bio: string;
  /** The rare piece they sell, and its price in coins. */
  ware: { itemId: ItemId; price: number };
  /** The small thing they trade or give as a thank-you. */
  souvenir: ItemId;
  /** Said first ({player}); a different one each visit. */
  hello: string[];
  /** Said for the offer of the day. {item} = what they bring. */
  sale: string;
  trade: string;
  quest: string;
  /** Said after a deal. */
  thanks: string;
}

export interface VisitorQuestDef {
  id: string;
  title: string;
  note: string;
  target: number;
  /** Empty = any task counts. */
  categories: TaskCategory[];
}

export type GazetteMomentKind = 'goal' | 'friend' | 'island' | 'neighbor' | 'festival' | 'bigTask' | 'waiting' | 'item' | 'steady' | 'quiet';
