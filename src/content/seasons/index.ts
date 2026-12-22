/** Calendar-driven content: festivals, travelers, gazette copy and their validator. OWNER: seasons. */
import { PERSONALITIES, SPECIES, AVATAR_STYLES, ISLAND_IDS, TASK_CATEGORIES, type ItemDef, type ItemId } from '../../core/types';
import { UNIVERSAL_TOKENS } from '../dialogue';
import { EVENT_ITEMS, TRAVELER_ITEMS } from '../items/festival';
import { FESTIVALS } from './festivals';
import { GAZETTE_HEADLINES, GAZETTE_MOMENTS, GAZETTE_SIGNOFFS } from './gazette';
import type { FestivalDef, VisitorDef, VisitorQuestDef } from './types';
import { VISITORS, VISITOR_QUESTS, VISITOR_QUEST_COINS } from './visitors';

export * from './types';
export { FESTIVALS, GAZETTE_HEADLINES, GAZETTE_MOMENTS, GAZETTE_SIGNOFFS, VISITORS, VISITOR_QUESTS, VISITOR_QUEST_COINS };

const LINE_MAX = 140;
const eventIds = new Set<ItemId>(EVENT_ITEMS.map((i) => i.id));

/** Ids of every festival and traveler item (source 'quest', no price, never random). */
export function eventItemIds(): ReadonlySet<ItemId> {
  return eventIds;
}

/** The festival whose stall offers an item, if any. */
export function festivalOfItem(id: ItemId): FestivalDef | undefined {
  return FESTIVALS.find((f) => f.stall.some((s) => s.itemId === id));
}

/** Where an event item comes from, in one friendly line (null for every other item). */
export function eventItemHint(id: ItemId): string | null {
  const f = festivalOfItem(id);
  if (f) return `At the ${f.name} stall, every year`;
  return eventIds.has(id) ? 'From a traveling visitor' : null;
}

export interface SeasonsContent {
  festivals: FestivalDef[];
  visitors: VisitorDef[];
  visitorQuests: VisitorQuestDef[];
}
export const SEASONS_CONTENT: SeasonsContent = { festivals: FESTIVALS, visitors: VISITORS, visitorQuests: VISITOR_QUESTS };

function line(where: string, text: string, tokens: readonly string[], problems: string[]): void {
  if (!text?.trim()) problems.push(`${where}: missing text`);
  else if (text.length > LINE_MAX) problems.push(`${where}: text must be 1-${LINE_MAX} chars (${text.length})`);
  for (const m of (text ?? '').matchAll(/\{([^}]*)\}/g)) if (!tokens.includes(m[1] ?? '')) problems.push(`${where}: token {${m[1] ?? ''}} not available here`);
}

/** Problems with the seasons content against an item list; [] means valid. */
export function validateSeasons(items: readonly ItemDef[], c: SeasonsContent = SEASONS_CONTENT): string[] {
  const problems: string[] = [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const seen = new Set<string>();
  const checkItem = (where: string, id: ItemId): void => {
    const it = byId.get(id);
    if (!it) problems.push(`${where}: unknown item ${id}`);
    else if (it.price !== 0 || it.sources.length !== 1 || it.sources[0] !== 'quest') problems.push(`${where}: ${id} must have sources ['quest'] and no price`);
  };
  const offered = new Set<ItemId>();

  if (c.festivals.length < 8) problems.push(`expected >= 8 festivals, got ${c.festivals.length}`);
  for (const s of ['spring', 'summer', 'autumn', 'winter']) if (c.festivals.filter((f) => f.season === s).length < 2) problems.push(`${s} needs 2 festivals`);
  for (const id of ISLAND_IDS) if (!c.festivals.some((f) => f.islandId === id)) problems.push(`no festival for ${id}`);
  for (const f of c.festivals) {
    const w = `festival ${f.id}`;
    if (seen.has(f.id)) problems.push(`duplicate id ${f.id}`);
    seen.add(f.id);
    if (f.days < 5 || f.days > 10) problems.push(`${w}: should last about a week`);
    // Shortest season is 90 days (Dec to Feb); a festival has to end inside its own season in every year.
    if (f.startOffset < 0 || f.startOffset + f.days > 90) problems.push(`${w}: window leaves its season`);
    line(`${w}.tagline`, f.tagline, [], problems);
    line(`${w}.description`, f.description, [], problems);
    if (f.stall.length < 6) problems.push(`${w}: stall needs 6 items`);
    for (const s of f.stall) {
      checkItem(w, s.itemId);
      if (offered.has(s.itemId)) problems.push(`${w}: ${s.itemId} is offered twice`);
      offered.add(s.itemId);
      if (!Number.isInteger(s.tokens) || s.tokens < 1) problems.push(`${w}: bad token price for ${s.itemId}`);
    }
    for (const id of f.dressing) if (!f.stall.some((s) => s.itemId === id) || !byId.get(id)?.model) problems.push(`${w}: dressing ${id} must be a stall item with a model`);
    if (f.steps.length < 5) problems.push(`${w}: needs at least 5 steps`);
    if (new Set(f.steps.map((s) => s.id)).size !== f.steps.length) problems.push(`${w}: step ids repeat`);
    const total = f.steps.reduce((n, s) => n + s.tokens, 0);
    const top = Math.max(...f.stall.map((s) => s.tokens));
    if (total < top * 2) problems.push(`${w}: a full quest line should cover at least two of the best items`);
    for (const s of f.steps) {
      const sw = `${w} step ${s.id}`;
      if (!Number.isInteger(s.target) || s.target < 1 || s.target > 12) problems.push(`${sw}: bad target`);
      if (!Number.isInteger(s.tokens) || s.tokens < 1) problems.push(`${sw}: bad tokens`);
      if (s.kind === 'category' && !s.categories?.length) problems.push(`${sw}: needs categories`);
      if (s.kind === 'size' && !s.sizes?.length) problems.push(`${sw}: needs sizes`);
      if (s.kind === 'days' && s.target > f.days) problems.push(`${sw}: more days than the festival has`);
      for (const cat of s.categories ?? []) if (!(TASK_CATEGORIES as readonly string[]).includes(cat)) problems.push(`${sw}: unknown category ${cat}`);
      line(`${sw}.title`, s.title, [], problems);
      line(`${sw}.note`, s.note, [], problems);
    }
    for (const p of PERSONALITIES) line(`${w} greeting ${p}`, f.greetings[p], UNIVERSAL_TOKENS, problems);
  }

  if (c.visitors.length < 4) problems.push('need at least 4 visitors');
  for (const v of c.visitors) {
    const w = `visitor ${v.id}`;
    if (!v.id.startsWith('guest_')) problems.push(`${w}: id must start with guest_`);
    if (seen.has(v.id)) problems.push(`duplicate id ${v.id}`);
    seen.add(v.id);
    if (!(SPECIES as readonly string[]).includes(v.species)) problems.push(`${w}: unknown species`);
    if (v.outfit.hat !== null && !(AVATAR_STYLES.hat as readonly string[]).includes(v.outfit.hat)) problems.push(`${w}: bad hat`);
    checkItem(w, v.ware.itemId);
    checkItem(w, v.souvenir);
    offered.add(v.ware.itemId);
    offered.add(v.souvenir);
    if (v.ware.price < 200 || v.ware.price > 950) problems.push(`${w}: ware price out of range`);
    if (v.hello.length < 2) problems.push(`${w}: needs at least 2 hellos`);
    v.hello.forEach((t, i) => line(`${w}.hello[${i}]`, t, ['player'], problems));
    for (const k of ['sale', 'trade'] as const) {
      line(`${w}.${k}`, v[k], ['player', 'item'], problems);
      if (!v[k].includes('{item}')) problems.push(`${w}.${k}: must name the {item}`);
    }
    line(`${w}.quest`, v.quest, ['player'], problems);
    line(`${w}.thanks`, v.thanks, ['player'], problems);
  }
  if (c.visitorQuests.length < 3) problems.push('need at least 3 visitor quests');
  for (const q of c.visitorQuests) if (q.target < 1 || q.target > 2) problems.push(`visitor quest ${q.id}: must stay tiny (1-2 tasks)`);

  for (const it of [...EVENT_ITEMS, ...TRAVELER_ITEMS]) if (!offered.has(it.id)) problems.push(`event item ${it.id} is never offered`);
  return problems;
}
