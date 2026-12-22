/**
 * Content public API. OWNER: content agent.
 * Typed game data (islands, villagers, items, landmarks, dialogue, quest templates) plus fast lookups and a validator.
 */
import {
  AVATAR_STYLES,
  ISLAND_IDS,
  PERSONALITIES,
  SPECIES,
  type ContentPack,
  type DialogueContext,
  type DialogueLine,
  type IslandDef,
  type IslandId,
  type ItemCategory,
  type ItemDef,
  type ItemId,
  type LandmarkDef,
  type ModelSpec,
  type OutfitSlot,
  type Personality,
  type Primitive,
  type PrimitiveShape,
  type Rarity,
  type ToolKind,
  type VillagerDef,
  type VillagerId,
  type VillagerQuestKind
} from '../core/types';
import { CONTEXT_TOKENS, DIALOGUE, DIALOGUE_CONTEXTS, UNIVERSAL_TOKENS } from './dialogue';
import { ISLANDS } from './islands';
import { ITEMS, STARTER_OUTFIT } from './items';
import { LANDMARKS } from './landmarks';
import { QUEST_TEMPLATES } from './questTemplates';
import { GUIDE_ID, VILLAGERS } from './villagers';
import { SOCIAL, keepsakeItemIds, validateSocial, type SocialContent } from './friendship';
import { eventItemIds, validateSeasons } from './seasons';

export { CONTEXT_TOKENS, DIALOGUE_CONTEXTS, UNIVERSAL_TOKENS };
// Friendship milestones and birthdays (tiers, keepsakes, lines).
export { FRIENDSHIP_TIERS, MIN_FRIENDSHIP_LINES, SOCIAL, birthdayLines, friendshipKeepsake, friendshipLines, keepsakeItemIds } from './friendship';
export type { BirthdayLines, FriendshipLines, FriendshipTier, SocialContent } from './friendship';
// Festivals, traveling visitors and the weekly gazette (data and copy; the runtime is src/seasons).
export {
  FESTIVALS,
  GAZETTE_HEADLINES,
  GAZETTE_MOMENTS,
  GAZETTE_SIGNOFFS,
  SEASONS_CONTENT,
  VISITORS,
  VISITOR_QUESTS,
  VISITOR_QUEST_COINS,
  eventItemHint,
  eventItemIds,
  festivalOfItem,
  validateSeasons
} from './seasons';
export type {
  FestivalDef,
  FestivalStallItem,
  FestivalStepDef,
  FestivalStepKind,
  GazetteMomentKind,
  SeasonsContent,
  VisitorDef,
  VisitorOfferKind,
  VisitorQuestDef
} from './seasons';

export const CONTENT: ContentPack = {
  islands: ISLANDS,
  villagers: VILLAGERS,
  items: ITEMS,
  landmarks: LANDMARKS,
  dialogue: DIALOGUE,
  questTemplates: QUEST_TEMPLATES
};

/* ------------------------------------------------------------------ */
/* Lookups (Map-backed)                                                */
/* ------------------------------------------------------------------ */

const islandMap = new Map<IslandId, IslandDef>(CONTENT.islands.map((x) => [x.id, x]));
const villagerMap = new Map<VillagerId, VillagerDef>(CONTENT.villagers.map((x) => [x.id, x]));
const itemMap = new Map<ItemId, ItemDef>(CONTENT.items.map((x) => [x.id, x]));
const landmarkMap = new Map<string, LandmarkDef>(CONTENT.landmarks.map((x) => [x.id, x]));
const villagersByIsland = new Map<IslandId, VillagerDef[]>();
for (const v of CONTENT.villagers) {
  const list = villagersByIsland.get(v.islandId) ?? [];
  list.push(v);
  villagersByIsland.set(v.islandId, list);
}
for (const list of villagersByIsland.values()) list.sort((a, b) => a.unlockStars - b.unlockStars);
const itemsByCat = new Map<ItemCategory, ItemDef[]>();
for (const it of CONTENT.items) {
  const list = itemsByCat.get(it.category) ?? [];
  list.push(it);
  itemsByCat.set(it.category, list);
}
const linesByContext = new Map<DialogueContext, DialogueLine[]>();
for (const l of CONTENT.dialogue) {
  const list = linesByContext.get(l.context) ?? [];
  list.push(l);
  linesByContext.set(l.context, list);
}
const DROP_TABLE: ItemDef[] = CONTENT.items.filter((i) => i.sources.includes('drop'));
const GIFT_TABLE: ItemDef[] = CONTENT.items.filter((i) => i.sources.includes('gift'));

export function getIsland(id: IslandId): IslandDef {
  const i = islandMap.get(id);
  if (!i) throw new Error(`Unknown island ${id}`);
  return i;
}
export function getVillager(id: VillagerId): VillagerDef | undefined {
  return villagerMap.get(id);
}
export function getItem(id: ItemId): ItemDef | undefined {
  return itemMap.get(id);
}
export function getLandmark(id: string): LandmarkDef | undefined {
  return landmarkMap.get(id);
}
/** Villagers living on an island, ordered by unlockStars. */
export function villagersOnIsland(id: IslandId): VillagerDef[] {
  return villagersByIsland.get(id) ?? [];
}
/**
 * Candidate lines for a context, most specific first: the villager's own lines, then lines for their
 * personality, then generic lines. Lines written for other villagers/personalities are excluded.
 */
export function linesFor(context: DialogueContext, personality?: Personality, villagerId?: VillagerId): DialogueLine[] {
  const all = linesByContext.get(context) ?? [];
  const own: DialogueLine[] = [];
  const pers: DialogueLine[] = [];
  const gen: DialogueLine[] = [];
  for (const l of all) {
    if (l.villagerId) {
      if (villagerId && l.villagerId === villagerId) own.push(l);
    } else if (l.personality) {
      if (personality && l.personality === personality) pers.push(l);
    } else {
      gen.push(l);
    }
  }
  return [...own, ...pers, ...gen];
}
export function itemsByCategory(cat: ItemCategory): ItemDef[] {
  return itemsByCat.get(cat) ?? [];
}
/** Items that can drop from completing tasks. */
export function dropTable(): ItemDef[] {
  return DROP_TABLE;
}
/** Items villagers can send as surprise gifts. */
export function giftTable(): ItemDef[] {
  return GIFT_TABLE;
}
/** Replace `{token}` placeholders; unknown tokens are left untouched. */
export function fillTokens(text: string, tokens: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (Object.prototype.hasOwnProperty.call(tokens, k) ? (tokens[k] ?? m) : m));
}

/* ------------------------------------------------------------------ */
/* Special ids                                                         */
/* ------------------------------------------------------------------ */

export const STARTER_OUTFIT_IDS: Partial<Record<OutfitSlot, ItemId>> = { ...STARTER_OUTFIT };
export const STARTER_ITEM_IDS: ItemId[] = [
  STARTER_OUTFIT.top,
  STARTER_OUTFIT.bottom,
  STARTER_OUTFIT.shoes,
  'furniture_sprout_stool',
  'furniture_sprout_table',
  'furniture_meadow_cot',
  'plant_pocket_shrub'
];
export const GUIDE_VILLAGER_ID: VillagerId = GUIDE_ID;
export const TOOL_ITEM_IDS: Record<ToolKind, ItemId> = {
  net: 'tool_net',
  rod: 'tool_rod',
  'watering-can': 'tool_watering_can',
  shovel: 'tool_shovel',
  camera: 'tool_camera',
  umbrella: 'tool_umbrella'
};
export const CATALOG_MILESTONES: { count: number; itemId: ItemId }[] = [
  { count: 10, itemId: 'furniture_collector_cabinet' },
  { count: 25, itemId: 'furniture_curio_display' },
  { count: 50, itemId: 'furniture_grand_globe' },
  { count: 100, itemId: 'furniture_archivist_desk' }
];

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

export const CONTENT_TARGETS = {
  villagers: 20,
  items: 150,
  placeables: 70,
  outfits: 54,
  collectiblesPerSpot: 6,
  landmarks: 8,
  dialogue: 300,
  templates: 16,
  genericLinesPerContext: 4,
  giftTable: 20
} as const;

const EXPECTED_ISLAND_COSTS: Record<IslandId, number> = {
  'sprout-cove': 0,
  'blossom-key': 10,
  'pebble-shoals': 25,
  'mossy-hollow': 45,
  'lantern-bay': 70,
  'frostberry-isle': 100,
  'ember-mesa': 140,
  'starfall-atoll': 190
};
const PLACEABLE: ItemCategory[] = ['furniture', 'decor', 'plant', 'lighting', 'outdoor', 'wall'];
const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const PRICE_BANDS: Record<Rarity, [number, number]> = {
  common: [40, 200],
  uncommon: [100, 400],
  rare: [250, 650],
  epic: [500, 950],
  legendary: [850, 1200]
};
const SHAPE_ARITY: Record<PrimitiveShape, number> = {
  box: 3, roundedBox: 3, sphere: 1, icosahedron: 1, dodecahedron: 1, cylinder: 3, cone: 2, torus: 2, capsule: 2
};
const TOKEN_WHITELIST = new Set(['player', 'villager', 'task', 'streak', 'count', 'island', 'catchphrase', 'item', 'stage']);
const QUEST_KINDS: VillagerQuestKind[] = [
  'completeCount', 'completeCategory', 'completeSize', 'clearOverdue', 'completeBeforeHour', 'completeWithSubtasks', 'goalStep', 'comboReach'
];
const KEY_CONTEXTS: DialogueContext[] = [
  'greeting', 'idle', 'taskCompleted', 'bigTaskCompleted', 'encourage', 'questOffer', 'questComplete', 'farewell',
  'morning', 'afternoon', 'evening', 'night'
];
const HEX = /^#[0-9a-f]{6}$/i;

/** Triangles per primitive shape, as the renderer builds them (see core/three/PrimitiveModel). */
const SHAPE_TRIANGLES: Record<PrimitiveShape, number> = { box: 12, roundedBox: 300, sphere: 252, cylinder: 56, cone: 28, torus: 320, capsule: 180, icosahedron: 20, dodecahedron: 36 };
/** Every part merges into one mesh per light/transparency group, so a model costs triangles and groups, not parts. */
const MAX_ITEM_TRIANGLES = 10_500;
const MAX_LANDMARK_TRIANGLES = 11_000;
const MAX_MODEL_GROUPS = 5;
export const modelTriangles = (m: ModelSpec): number => m.parts.reduce((n, p) => n + (SHAPE_TRIANGLES[p.shape] ?? 0), 0);

function checkModel(where: string, m: ModelSpec | undefined, minParts: number, maxTriangles: number, problems: string[]): void {
  if (!m) {
    problems.push(`${where}: missing model`);
    return;
  }
  const [fx, fz] = m.footprint;
  if (!Number.isInteger(fx) || !Number.isInteger(fz) || fx < 1 || fz < 1 || fx > 4 || fz > 4) problems.push(`${where}: bad footprint ${fx}x${fz}`);
  if (m.parts.length < minParts) problems.push(`${where}: has ${m.parts.length} parts (expected at least ${minParts})`);
  const triangles = modelTriangles(m);
  if (triangles > maxTriangles) problems.push(`${where}: has ${triangles} triangles (budget ${maxTriangles})`);
  const groups = new Set(m.parts.map((p) => `${p.emissive ?? ''}|${p.opacity ?? 1}`)).size;
  if (groups > MAX_MODEL_GROUPS) problems.push(`${where}: needs ${groups} draw calls (budget ${MAX_MODEL_GROUPS}); share its glow colors`);
  m.parts.forEach((p: Primitive, i) => {
    const arity = SHAPE_ARITY[p.shape];
    if (arity === undefined) problems.push(`${where} part ${i}: unknown shape ${String(p.shape)}`);
    else if (p.size.length !== arity) problems.push(`${where} part ${i}: ${p.shape} needs ${arity} size values, got ${p.size.length}`);
    if (p.size.some((s) => !(s > 0) || !Number.isFinite(s))) problems.push(`${where} part ${i}: sizes must be positive`);
    if (!HEX.test(p.color)) problems.push(`${where} part ${i}: bad color ${p.color}`);
    if (p.emissive !== undefined && !HEX.test(p.emissive)) problems.push(`${where} part ${i}: bad emissive ${p.emissive}`);
    if (p.opacity !== undefined && (p.opacity < 0 || p.opacity > 1)) problems.push(`${where} part ${i}: opacity out of range`);
    for (const v of [p.position, p.rotation, p.scale]) {
      if (v && (v.length !== 3 || v.some((n) => !Number.isFinite(n)))) problems.push(`${where} part ${i}: bad vector`);
    }
  });
}

/** Returns a list of human-readable problems with a content pack; [] means valid. */
export function validateContent(pack: ContentPack = CONTENT, social: SocialContent = SOCIAL): string[] {
  const problems: string[] = [];
  const keepsakes = keepsakeItemIds(social);
  const hex = (where: string, c: string): void => {
    if (!HEX.test(c)) problems.push(`${where}: bad hex color "${c}"`);
  };

  /* ---- unique ids across every collection ---- */
  const seen = new Set<string>();
  const allIds = [
    ...pack.islands.map((x) => x.id as string),
    ...pack.villagers.map((x) => x.id),
    ...pack.items.map((x) => x.id),
    ...pack.landmarks.map((x) => x.id),
    ...pack.dialogue.map((x) => x.id),
    ...pack.questTemplates.map((x) => x.id)
  ];
  for (const id of allIds) {
    if (seen.has(id)) problems.push(`duplicate id ${id}`);
    seen.add(id);
  }
  const itemIds = new Set(pack.items.map((i) => i.id));
  const villagerIds = new Set(pack.villagers.map((v) => v.id));

  /* ---- islands ---- */
  if (pack.islands.length !== ISLAND_IDS.length) problems.push(`expected ${ISLAND_IDS.length} islands, got ${pack.islands.length}`);
  const islandById = new Map(pack.islands.map((i) => [i.id, i]));
  for (const id of ISLAND_IDS) {
    const isl = islandById.get(id);
    if (!isl) {
      problems.push(`missing island ${id}`);
      continue;
    }
    if (isl.starCost !== EXPECTED_ISLAND_COSTS[id]) problems.push(`island ${id}: starCost ${isl.starCost} should be ${EXPECTED_ISLAND_COSTS[id]}`);
    const pal = isl.palette;
    for (const [k, c] of Object.entries({ grass: pal.grass, grassAlt: pal.grassAlt, sand: pal.sand, rock: pal.rock, water: pal.water, accent: pal.accent })) hex(`island ${id}.${k}`, c);
    pal.foliage.forEach((c, i) => hex(`island ${id}.foliage[${i}]`, c));
    if (!isl.name || !isl.blurb) problems.push(`island ${id}: missing name/blurb`);
  }

  /* ---- villagers ---- */
  if (pack.villagers.length !== CONTENT_TARGETS.villagers) problems.push(`expected ${CONTENT_TARGETS.villagers} villagers, got ${pack.villagers.length}`);
  const hats: readonly string[] = AVATAR_STYLES.hat;
  const bodyColors = new Set<string>();
  const perIsland = new Map<string, number>();
  const perPersonality = new Map<string, number>();
  const species = new Set<string>();
  for (const v of pack.villagers) {
    const w = `villager ${v.id}`;
    if (!v.id.startsWith('v_')) problems.push(`${w}: id must start with v_`);
    const isl = islandById.get(v.islandId);
    if (!isl) problems.push(`${w}: unknown island ${v.islandId}`);
    else if (v.unlockStars < isl.starCost) problems.push(`${w}: unlockStars ${v.unlockStars} below island cost ${isl.starCost}`);
    if (!(SPECIES as readonly string[]).includes(v.species)) problems.push(`${w}: unknown species ${v.species}`);
    if (!(PERSONALITIES as readonly string[]).includes(v.personality)) problems.push(`${w}: unknown personality ${v.personality}`);
    if (v.outfit.hat !== null && (!hats.includes(v.outfit.hat) || v.outfit.hat === 'none')) problems.push(`${w}: bad hat ${v.outfit.hat}`);
    hex(`${w}.body`, v.colors.body);
    hex(`${w}.accent`, v.colors.accent);
    hex(`${w}.eyes`, v.colors.eyes);
    hex(`${w}.top`, v.outfit.top);
    hex(`${w}.hatColor`, v.outfit.hatColor);
    if (bodyColors.has(v.colors.body.toLowerCase())) problems.push(`${w}: body color ${v.colors.body} not distinct`);
    bodyColors.add(v.colors.body.toLowerCase());
    if (v.voice.pitch < 110 || v.voice.pitch > 520) problems.push(`${w}: voice pitch out of range`);
    if (v.voice.speed < 0.7 || v.voice.speed > 1.4) problems.push(`${w}: voice speed out of range`);
    if (!v.catchphrase || v.catchphrase.length > 24) problems.push(`${w}: catchphrase must be 1-24 chars`);
    if (!v.bio || v.bio.length > 200) problems.push(`${w}: bio must be 1-200 chars`);
    const { month, day } = v.birthday;
    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1 || day > 28 + (month === 2 ? 0 : 2)) {
      problems.push(`${w}: invalid birthday`);
    }
    perIsland.set(v.islandId, (perIsland.get(v.islandId) ?? 0) + 1);
    perPersonality.set(v.personality, (perPersonality.get(v.personality) ?? 0) + 1);
    species.add(v.species);
  }
  for (const id of ISLAND_IDS) if ((perIsland.get(id) ?? 0) < 2) problems.push(`island ${id} has fewer than 2 villagers`);
  for (const p of PERSONALITIES) if ((perPersonality.get(p) ?? 0) < 2) problems.push(`personality ${p} has fewer than 2 villagers`);
  if (species.size < 14) problems.push(`only ${species.size} distinct species (need 14)`);
  const guide = pack.villagers.find((v) => v.id === GUIDE_VILLAGER_ID);
  if (!guide) problems.push(`guide ${GUIDE_VILLAGER_ID} missing`);
  else if (guide.islandId !== 'sprout-cove' || guide.unlockStars !== 0) problems.push('guide must live on sprout-cove with unlockStars 0');

  /* ---- items ---- */
  if (pack.items.length < CONTENT_TARGETS.items) problems.push(`expected >= ${CONTENT_TARGETS.items} items, got ${pack.items.length}`);
  let placeables = 0;
  let outfits = 0;
  const spots = new Map<string, number>();
  const styleSeen = new Set<string>();
  const patternSeen = new Set<string>();
  for (const it of pack.items) {
    const w = `item ${it.id}`;
    if (!it.id.startsWith(`${it.category}_`)) problems.push(`${w}: id must start with ${it.category}_`);
    if (!it.name) problems.push(`${w}: missing name`);
    if (!it.description || it.description.length > 100) problems.push(`${w}: description must be 1-100 chars (${it.description.length})`);
    hex(`${w}.iconColor`, it.iconColor);
    if (!RARITIES.includes(it.rarity)) problems.push(`${w}: bad rarity`);
    if (it.unlockStars < 0 || it.unlockStars > 210) problems.push(`${w}: unlockStars out of range`);
    const sold = it.sources.includes('shop');
    if (sold) {
      const [lo, hi] = PRICE_BANDS[it.rarity];
      if (it.price < lo || it.price > hi) problems.push(`${w}: price ${it.price} outside ${it.rarity} band ${lo}-${hi}`);
    } else if (it.price !== 0) problems.push(`${w}: not sold in shop but has price ${it.price}`);
    if (it.category !== 'collectible' && it.sources.length === 0) problems.push(`${w}: has no sources`);
    if (it.sources.includes('starter') && !STARTER_ITEM_IDS.includes(it.id)) problems.push(`${w}: starter source but not in STARTER_ITEM_IDS`);
    if (it.sources.includes('quest') && !CATALOG_MILESTONES.some((m) => m.itemId === it.id) && !keepsakes.has(it.id) && !eventItemIds().has(it.id)) {
      problems.push(`${w}: quest source but not a catalog milestone or a keepsake`);
    }

    if (PLACEABLE.includes(it.category)) {
      placeables++;
      checkModel(w, it.model, 3, MAX_ITEM_TRIANGLES, problems);
    }
    if (it.category === 'outfit') {
      outfits++;
      if (!it.outfit) problems.push(`${w}: outfit item without outfit data`);
      else {
        const styles: readonly string[] = AVATAR_STYLES[it.outfit.slot] ?? [];
        if (!styles.includes(it.outfit.style) || it.outfit.style === 'none') problems.push(`${w}: style ${it.outfit.style} invalid for slot ${it.outfit.slot}`);
        hex(`${w}.outfit.color`, it.outfit.color);
        hex(`${w}.outfit.accent`, it.outfit.accent);
        styleSeen.add(`${it.outfit.slot}:${it.outfit.style}`);
        patternSeen.add(it.outfit.pattern);
      }
    } else if (it.outfit) problems.push(`${w}: non-outfit item has outfit data`);
    if (it.category === 'tool') {
      if (!it.tool) problems.push(`${w}: tool item without tool data`);
      else if (TOOL_ITEM_IDS[it.tool.kind] !== it.id) problems.push(`${w}: tool kind ${it.tool.kind} does not match TOOL_ITEM_IDS`);
      checkModel(w, it.model, 3, MAX_ITEM_TRIANGLES, problems);
    } else if (it.tool) problems.push(`${w}: non-tool item has tool data`);
    if (it.category === 'collectible') {
      if (!it.spot) problems.push(`${w}: collectible without spot`);
      else spots.set(it.spot, (spots.get(it.spot) ?? 0) + 1);
      checkModel(w, it.model, 3, MAX_ITEM_TRIANGLES, problems);
    } else if (it.spot) problems.push(`${w}: non-collectible has spot`);
  }
  if (placeables < CONTENT_TARGETS.placeables) problems.push(`expected >= ${CONTENT_TARGETS.placeables} placeable items, got ${placeables}`);
  if (outfits < CONTENT_TARGETS.outfits) problems.push(`expected >= ${CONTENT_TARGETS.outfits} outfit items, got ${outfits}`);
  for (const slot of ['hat', 'top', 'bottom', 'shoes', 'accessory'] as const) {
    for (const style of AVATAR_STYLES[slot]) {
      if (style !== 'none' && !styleSeen.has(`${slot}:${style}`)) problems.push(`no outfit item for ${slot} style ${style}`);
    }
  }
  for (const p of ['plain', 'stripes', 'dots', 'checker', 'stars', 'hearts', 'flowers']) if (!patternSeen.has(p)) problems.push(`no outfit uses pattern ${p}`);
  for (const s of ['bug', 'fish', 'dig', 'flower']) {
    if ((spots.get(s) ?? 0) < CONTENT_TARGETS.collectiblesPerSpot) problems.push(`spot ${s} has ${spots.get(s) ?? 0} collectibles (need ${CONTENT_TARGETS.collectiblesPerSpot})`);
  }
  for (const [kind, id] of Object.entries(TOOL_ITEM_IDS)) {
    const t = pack.items.find((i) => i.id === id);
    if (!t) problems.push(`tool item ${id} missing`);
    else if (t.tool?.kind !== kind) problems.push(`tool item ${id} has wrong kind`);
  }
  for (const id of STARTER_ITEM_IDS) if (!itemIds.has(id)) problems.push(`starter item ${id} missing`);
  for (const [slot, id] of Object.entries(STARTER_OUTFIT_IDS)) {
    const it = pack.items.find((i) => i.id === id);
    if (!it || it.outfit?.slot !== slot) problems.push(`starter outfit ${slot} -> ${String(id)} invalid`);
  }
  for (const m of CATALOG_MILESTONES) if (!itemIds.has(m.itemId)) problems.push(`milestone item ${m.itemId} missing`);
  const drops = pack.items.filter((i) => i.sources.includes('drop'));
  for (const r of RARITIES) if (!drops.some((d) => d.rarity === r)) problems.push(`drop table has no ${r} item`);
  const gifts = pack.items.filter((i) => i.sources.includes('gift'));
  if (gifts.length < CONTENT_TARGETS.giftTable) problems.push(`gift table has ${gifts.length} items (need ${CONTENT_TARGETS.giftTable})`);

  /* ---- landmarks ---- */
  if (pack.landmarks.length < CONTENT_TARGETS.landmarks) problems.push(`expected >= ${CONTENT_TARGETS.landmarks} landmarks, got ${pack.landmarks.length}`);
  if (pack.landmarks.filter((l) => l.unlockStars === 0).length < 2) problems.push('need at least 2 landmarks at 0 stars');
  for (const l of pack.landmarks) {
    const w = `landmark ${l.id}`;
    if (!l.id.startsWith('lm_')) problems.push(`${w}: id must start with lm_`);
    if (!l.description || l.description.length > 120) problems.push(`${w}: description must be 1-120 chars`);
    checkModel(w, l.model, 15, MAX_LANDMARK_TRIANGLES, problems);
    const [fx, fz] = l.model.footprint;
    if (fx !== fz || fx < 3 || fx > 4) problems.push(`${w}: footprint must be 3x3 or 4x4`);
  }

  /* ---- dialogue ---- */
  if (pack.dialogue.length < CONTENT_TARGETS.dialogue) problems.push(`expected >= ${CONTENT_TARGETS.dialogue} dialogue lines, got ${pack.dialogue.length}`);
  const genericCount = new Map<DialogueContext, number>();
  const persCoverage = new Set<string>();
  const villagerCount = new Map<string, number>();
  for (const l of pack.dialogue) {
    const w = `line ${l.id}`;
    if (!l.id.startsWith(`d_${l.context}_`)) problems.push(`${w}: id must start with d_${l.context}_`);
    if (!DIALOGUE_CONTEXTS.includes(l.context)) problems.push(`${w}: unknown context`);
    if (!l.text || l.text.length > 140) problems.push(`${w}: text must be 1-140 chars (${l.text.length})`);
    if (l.villagerId && !villagerIds.has(l.villagerId)) problems.push(`${w}: unknown villager ${l.villagerId}`);
    if (l.personality && !(PERSONALITIES as readonly string[]).includes(l.personality)) problems.push(`${w}: unknown personality`);
    const allowed = new Set<string>([...UNIVERSAL_TOKENS, ...(CONTEXT_TOKENS[l.context] ?? [])]);
    for (const m of l.text.matchAll(/\{([^}]*)\}/g)) {
      const tok = m[1] ?? '';
      if (!TOKEN_WHITELIST.has(tok)) problems.push(`${w}: token {${tok}} not whitelisted`);
      else if (!allowed.has(tok)) problems.push(`${w}: token {${tok}} not available in context ${l.context}`);
    }
    if (/[{}]/.test(l.text.replace(/\{\w+\}/g, ''))) problems.push(`${w}: unbalanced braces`);
    if (!l.villagerId && !l.personality) genericCount.set(l.context, (genericCount.get(l.context) ?? 0) + 1);
    if (!l.villagerId && l.personality) persCoverage.add(`${l.context}:${l.personality}`);
    if (l.villagerId) villagerCount.set(l.villagerId, (villagerCount.get(l.villagerId) ?? 0) + 1);
  }
  for (const c of DIALOGUE_CONTEXTS) {
    if ((genericCount.get(c) ?? 0) < CONTENT_TARGETS.genericLinesPerContext) problems.push(`context ${c} has ${genericCount.get(c) ?? 0} generic lines (need ${CONTENT_TARGETS.genericLinesPerContext})`);
  }
  for (const c of KEY_CONTEXTS) for (const p of PERSONALITIES) if (!persCoverage.has(`${c}:${p}`)) problems.push(`no ${p} line for ${c}`);
  for (const v of pack.villagers) if ((villagerCount.get(v.id) ?? 0) < 2) problems.push(`villager ${v.id} has fewer than 2 personal lines`);

  /* ---- quest templates ---- */
  if (pack.questTemplates.length < CONTENT_TARGETS.templates) problems.push(`expected >= ${CONTENT_TARGETS.templates} quest templates, got ${pack.questTemplates.length}`);
  const kinds = new Set<string>();
  for (const q of pack.questTemplates) {
    const w = `template ${q.id}`;
    kinds.add(q.kind);
    if (!q.id.startsWith('q_')) problems.push(`${w}: id must start with q_`);
    if (!QUEST_KINDS.includes(q.kind)) problems.push(`${w}: unknown kind`);
    const [lo, hi] = q.targetRange;
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < 1 || hi > 5 || lo > hi) problems.push(`${w}: bad targetRange`);
    if (q.reward.coins < 20 || q.reward.coins > 120) problems.push(`${w}: coins out of range`);
    if (q.reward.stars < 0 || q.reward.stars > 2) problems.push(`${w}: stars out of range`);
    if (q.reward.itemChance < 0.1 || q.reward.itemChance > 0.5) problems.push(`${w}: itemChance out of range`);
    if (q.kind === 'completeCategory' && !q.params?.category) problems.push(`${w}: completeCategory needs params.category`);
    if (q.kind === 'completeSize' && !q.params?.size) problems.push(`${w}: completeSize needs params.size`);
    if (q.kind === 'completeBeforeHour' && (q.params?.hour === undefined || q.params.hour < 1 || q.params.hour > 23)) problems.push(`${w}: completeBeforeHour needs params.hour`);
    for (const m of `${q.title} ${q.description}`.matchAll(/\{([^}]*)\}/g)) {
      if (!['count', 'category', 'size', 'hour'].includes(m[1] ?? '')) problems.push(`${w}: bad token {${m[1] ?? ''}}`);
    }
    if (q.title.length > 60 || q.description.length > 100) problems.push(`${w}: title/description too long`);
    for (const p of q.personalities) if (!(PERSONALITIES as readonly string[]).includes(p)) problems.push(`${w}: unknown personality ${p}`);
  }
  for (const k of QUEST_KINDS) if (!kinds.has(k)) problems.push(`no quest template of kind ${k}`);

  /* ---- friendship milestones & birthdays ---- */
  validateSocial(pack, social, problems);

  /* ---- festivals & travelers ---- */
  problems.push(...validateSeasons(pack.items));

  return problems;
}

export { getWearableModel, WARDROBE_SETS, wardrobeSetOf, wearableKind, type WardrobeSet, type WearableModel, type WearablePart } from './items';

// Furnishing data (kinds, mounts, sets) for the modules that place and browse it.
export { FURNISH_KINDS, FURNISH_SETS, furnishMeta, hungWithout, isStandingWall, setPieces, surfaceTopOf, type FurnishKind, type FurnishMeta, type FurnishMount, type FurnishSetDef } from './items/furnish';

// What moves and glows on a finished landmark (sails, smoke, flags, night lights).
export { LANDMARK_LIFE, landmarkLife, type LandmarkLife } from './landmarks';
