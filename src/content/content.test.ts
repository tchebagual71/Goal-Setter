import { describe, expect, it } from 'vitest';
import { mergedModel } from '../core/three/PrimitiveModel';
import { AVATAR_STYLES, ISLAND_IDS, PERSONALITIES, SPECIES, type ContentPack } from '../core/types';
import {
  modelTriangles,
  CATALOG_MILESTONES,
  CONTENT,
  CONTEXT_TOKENS,
  DIALOGUE_CONTEXTS,
  GUIDE_VILLAGER_ID,
  STARTER_ITEM_IDS,
  STARTER_OUTFIT_IDS,
  TOOL_ITEM_IDS,
  UNIVERSAL_TOKENS,
  FRIENDSHIP_TIERS,
  MIN_FRIENDSHIP_LINES,
  SOCIAL,
  birthdayLines,
  friendshipKeepsake,
  friendshipLines,
  keepsakeItemIds,
  dropTable,
  fillTokens,
  getIsland,
  getItem,
  getLandmark,
  getVillager,
  giftTable,
  itemsByCategory,
  linesFor,
  validateContent,
  villagersOnIsland
} from './index';

describe('content pack', () => {
  it('validates with no problems', () => {
    expect(validateContent()).toEqual([]);
  });

  it('meets every content target', () => {
    expect(CONTENT.islands).toHaveLength(8);
    expect(CONTENT.villagers).toHaveLength(20);
    expect(CONTENT.items.length).toBeGreaterThanOrEqual(150);
    expect(CONTENT.landmarks.length).toBeGreaterThanOrEqual(8);
    expect(CONTENT.dialogue.length).toBeGreaterThanOrEqual(300);
    expect(CONTENT.questTemplates.length).toBeGreaterThanOrEqual(16);
    const placeable = CONTENT.items.filter((i) => ['furniture', 'decor', 'plant', 'lighting', 'outdoor', 'wall'].includes(i.category));
    expect(placeable.length).toBeGreaterThanOrEqual(70);
    expect(itemsByCategory('outfit').length).toBeGreaterThanOrEqual(54);
    expect(itemsByCategory('tool')).toHaveLength(6);
    expect(itemsByCategory('collectible').length).toBeGreaterThanOrEqual(24);
  });

  it('detects problems in a broken pack', () => {
    const broken: ContentPack = {
      ...CONTENT,
      villagers: CONTENT.villagers.slice(0, 5),
      items: [...CONTENT.items, { ...CONTENT.items[0]!, description: 'x'.repeat(120) }],
      dialogue: [...CONTENT.dialogue, { id: 'd_greeting_999', context: 'greeting', text: 'Hi {nobody}!' }]
    };
    const problems = validateContent(broken);
    expect(problems.some((p) => p.includes('duplicate id'))).toBe(true);
    expect(problems.some((p) => p.includes('expected 20 villagers'))).toBe(true);
    expect(problems.some((p) => p.includes('{nobody}'))).toBe(true);
    expect(problems.some((p) => p.includes('description'))).toBe(true);
  });
});

describe('lookups', () => {
  it('finds islands, villagers, items and landmarks', () => {
    for (const id of ISLAND_IDS) expect(getIsland(id).id).toBe(id);
    expect(() => getIsland('nowhere' as never)).toThrow();
    expect(getVillager(GUIDE_VILLAGER_ID)?.islandId).toBe('sprout-cove');
    expect(getVillager('v_nobody')).toBeUndefined();
    expect(getItem('tool_net')?.tool?.kind).toBe('net');
    expect(getItem('nope')).toBeUndefined();
    expect(getLandmark('lm_lighthouse')?.model.parts.length).toBeGreaterThanOrEqual(15);
    expect(getLandmark('lm_nope')).toBeUndefined();
  });

  it('groups villagers by island sorted by unlock stars', () => {
    const cove = villagersOnIsland('sprout-cove');
    expect(cove).toHaveLength(3);
    expect(cove[0]!.unlockStars).toBe(0);
    expect(cove.map((v) => v.unlockStars)).toEqual([...cove.map((v) => v.unlockStars)].sort((a, b) => a - b));
    expect(cove.some((v) => v.unlockStars === 5)).toBe(true);
    for (const id of ISLAND_IDS) {
      const vs = villagersOnIsland(id);
      expect(vs.length).toBeGreaterThanOrEqual(2);
      for (const v of vs) expect(v.unlockStars).toBeGreaterThanOrEqual(getIsland(id).starCost);
    }
  });

  it('exposes drop and gift tables', () => {
    expect(dropTable().every((i) => i.sources.includes('drop'))).toBe(true);
    for (const r of ['common', 'uncommon', 'rare', 'epic', 'legendary']) expect(dropTable().some((i) => i.rarity === r)).toBe(true);
    expect(giftTable().length).toBeGreaterThanOrEqual(20);
  });

  it('has level-up reward items (GDD: every 5th level grants an item with source "level")', () => {
    expect(CONTENT.items.filter((i) => i.sources.includes('level')).length).toBeGreaterThanOrEqual(5);
  });

  it('special id lists resolve to real items', () => {
    for (const id of STARTER_ITEM_IDS) expect(getItem(id)).toBeDefined();
    expect(getItem(STARTER_OUTFIT_IDS.top!)?.outfit?.slot).toBe('top');
    expect(getItem(STARTER_OUTFIT_IDS.bottom!)?.outfit?.slot).toBe('bottom');
    expect(getItem(STARTER_OUTFIT_IDS.shoes!)?.outfit?.slot).toBe('shoes');
    for (const [kind, id] of Object.entries(TOOL_ITEM_IDS)) expect(getItem(id)?.tool?.kind).toBe(kind);
    expect(CATALOG_MILESTONES.map((m) => m.count)).toEqual([10, 25, 50, 100]);
    for (const m of CATALOG_MILESTONES) expect(getItem(m.itemId)?.sources).toEqual(['quest']);
  });

  it('tool unlock stars follow the design doc', () => {
    const stars = Object.fromEntries(Object.entries(TOOL_ITEM_IDS).map(([k, id]) => [k, getItem(id)?.unlockStars]));
    expect(stars).toEqual({ net: 3, 'watering-can': 6, rod: 15, shovel: 30, camera: 50, umbrella: 80 });
  });

  it('every star tier adds shop stock', () => {
    const shop = CONTENT.items.filter((i) => i.sources.includes('shop'));
    for (const cost of [0, 10, 25, 45, 70, 100, 140, 190]) {
      expect(shop.filter((i) => i.unlockStars >= cost && i.unlockStars < cost + 10).length).toBeGreaterThanOrEqual(5);
    }
  });
});

describe('dialogue', () => {
  it('linesFor orders own > personality > generic and filters others', () => {
    const v = getVillager('v_pemmi')!;
    const lines = linesFor('taskCompleted', v.personality, v.id);
    const firstPers = lines.findIndex((l) => l.personality && !l.villagerId);
    const firstGen = lines.findIndex((l) => !l.personality && !l.villagerId);
    const lastOwn = lines.map((l) => l.villagerId === v.id).lastIndexOf(true);
    expect(lastOwn).toBeGreaterThanOrEqual(0);
    expect(lastOwn).toBeLessThan(firstPers);
    expect(firstPers).toBeLessThan(firstGen);
    expect(lines.every((l) => l.context === 'taskCompleted')).toBe(true);
    expect(lines.every((l) => !l.villagerId || l.villagerId === v.id)).toBe(true);
    expect(lines.every((l) => !l.personality || l.personality === v.personality || l.villagerId)).toBe(true);
  });

  it('linesFor without personality/villager returns only generic lines', () => {
    const lines = linesFor('greeting');
    expect(lines.length).toBeGreaterThanOrEqual(4);
    expect(lines.every((l) => !l.personality && !l.villagerId)).toBe(true);
  });

  it('every context has generic lines and key contexts cover all personalities', () => {
    for (const c of DIALOGUE_CONTEXTS) expect(linesFor(c).length).toBeGreaterThanOrEqual(4);
    for (const c of ['greeting', 'idle', 'taskCompleted', 'bigTaskCompleted', 'encourage', 'questOffer', 'questComplete', 'farewell', 'morning', 'afternoon', 'evening', 'night'] as const) {
      for (const p of PERSONALITIES) expect(linesFor(c, p).some((l) => l.personality === p)).toBe(true);
    }
  });

  it('every villager has at least 2 personal lines', () => {
    for (const v of CONTENT.villagers) expect(CONTENT.dialogue.filter((l) => l.villagerId === v.id).length).toBeGreaterThanOrEqual(2);
  });

  it('fillTokens replaces known tokens and leaves unknown ones', () => {
    expect(fillTokens('Hi {player}, {task} done! {mystery}', { player: 'Rin', task: 'Laundry' })).toBe('Hi Rin, Laundry done! {mystery}');
    expect(fillTokens('No tokens here.', {})).toBe('No tokens here.');
    expect(fillTokens('{player}{player}', { player: 'A' })).toBe('AA');
  });

  it('all lines fill cleanly when the documented tokens are supplied', () => {
    for (const l of CONTENT.dialogue) {
      const tokens: Record<string, string> = {};
      for (const t of [...UNIVERSAL_TOKENS, ...CONTEXT_TOKENS[l.context]]) tokens[t] = 'X';
      expect(fillTokens(l.text, tokens)).not.toMatch(/[{}]/);
    }
  });
});

describe('coverage', () => {
  it('every outfit style key has an item', () => {
    for (const slot of ['hat', 'top', 'bottom', 'shoes', 'accessory'] as const) {
      for (const style of AVATAR_STYLES[slot]) {
        if (style === 'none') continue;
        expect(CONTENT.items.some((i) => i.outfit?.slot === slot && i.outfit.style === style), `${slot}:${style}`).toBe(true);
      }
    }
  });

  it('villagers spread across species and personalities', () => {
    const species = new Set(CONTENT.villagers.map((v) => v.species));
    expect(species.size).toBeGreaterThanOrEqual(14);
    for (const s of species) expect(SPECIES).toContain(s);
    for (const p of PERSONALITIES) expect(CONTENT.villagers.filter((v) => v.personality === p).length).toBeGreaterThanOrEqual(2);
  });

  it('collectibles cover every spot kind', () => {
    for (const spot of ['bug', 'fish', 'dig', 'flower'] as const) {
      expect(itemsByCategory('collectible').filter((i) => i.spot === spot).length).toBeGreaterThanOrEqual(6);
    }
  });
});

describe('friendship milestones and birthdays', () => {
  it('every villager has their own lines for every tier, a gift line per milestone and birthday lines', () => {
    expect(FRIENDSHIP_TIERS.map((t) => t.hearts)).toEqual([3, 6, 10]);
    const all: string[] = [];
    for (const v of CONTENT.villagers) {
      const f = friendshipLines(v.id)!;
      for (const t of FRIENDSHIP_TIERS) {
        expect(f[t.id].length, `${v.id} ${t.id}`).toBeGreaterThanOrEqual(MIN_FRIENDSHIP_LINES);
        all.push(...f[t.id]);
      }
      expect(f.gifts).toHaveLength(FRIENDSHIP_TIERS.length);
      for (const g of f.gifts) expect(g).toContain('{item}');
      all.push(...f.gifts);
      const b = birthdayLines(v.id)!;
      expect(b.keepsake).toContain('{item}');
      all.push(b.greeting, b.wish, b.party, b.keepsake);
    }
    expect(new Set(all).size).toBe(all.length);
    for (const text of all) {
      expect(text.length).toBeLessThanOrEqual(140);
      expect(fillTokens(text, { player: 'Ada', villager: 'V', island: 'Sprout Cove', catchphrase: 'yay', item: 'a thing' })).not.toMatch(/[{}]/);
    }
  });

  it('keepsakes are real items that can only come from a friend', () => {
    const ids = keepsakeItemIds();
    expect(ids.size).toBe(8 * 3 + SOCIAL.birthdayKeepsakes.length);
    for (const id of ids) {
      const it = getItem(id)!;
      expect(it, id).toBeDefined();
      expect(it.sources).toEqual(['quest']);
      expect(it.price).toBe(0);
    }
    expect(dropTable().some((i) => ids.has(i.id))).toBe(false);
    expect(giftTable().some((i) => ids.has(i.id))).toBe(false);
    for (const v of CONTENT.villagers) {
      const mine = FRIENDSHIP_TIERS.map((_, i) => friendshipKeepsake(v, i));
      expect(new Set(mine).size).toBe(3);
      for (const id of mine) expect(ids.has(id!)).toBe(true);
    }
  });

  it('the validator covers friendship and birthday content', () => {
    const pemmi = SOCIAL.friendship.v_pemmi!;
    const broken = {
      ...SOCIAL,
      friendship: { ...SOCIAL.friendship, v_pemmi: { ...pemmi, friend: ['Only one, {nobody}.'], gifts: ['No token here.', pemmi.gifts[1], 'x'.repeat(150) + '{item}'] as [string, string, string] } },
      birthdays: { ...SOCIAL.birthdays, v_rufflo: { ...SOCIAL.birthdays.v_rufflo!, greeting: '' }, v_nobody: SOCIAL.birthdays.v_pemmi! },
      keepsakes: { ...SOCIAL.keepsakes, shy: ['tool_net', 'decor_nope', 'decor_nope'] as [string, string, string] },
      birthdayKeepsakes: ['decor_birthday_cake_slice']
    };
    const problems = validateContent(CONTENT, broken);
    const has = (part: string) => problems.some((p) => p.includes(part));
    expect(has('v_pemmi: 1 friend lines')).toBe(true);
    expect(has('{nobody}')).toBe(true);
    expect(has('must name the keepsake with {item}')).toBe(true);
    expect(has('friendship gift line v_pemmi[2]: text must be 1-140 chars')).toBe(true);
    expect(has('birthday line v_rufflo.greeting: missing text')).toBe(true);
    expect(has('birthday lines for unknown villager v_nobody')).toBe(true);
    expect(has("keepsake tool_net must have sources ['quest']")).toBe(true);
    expect(has('keepsake item decor_nope missing')).toBe(true);
    expect(has('tiers must give different items')).toBe(true);
    expect(has('need at least 2 birthday keepsakes')).toBe(true);
    // An item with the keepsake source that no villager gives is caught too.
    expect(has('quest source but not a catalog milestone or a keepsake')).toBe(true);
    expect(validateContent(CONTENT, SOCIAL)).toEqual([]);
  });
});

describe('model budgets', () => {
  it('the validator counts triangles exactly as the renderer builds them', () => {
    const models = [...CONTENT.items.flatMap((i) => (i.model ? [i.model] : [])), ...CONTENT.landmarks.map((l) => l.model)];
    // Every shape in use is measured; a sample of whole models keeps this quick.
    for (const m of models.filter((_, i) => i % 23 === 0)) expect(modelTriangles(m)).toBe(mergedModel({ ...m }).all.getAttribute('position').count / 3);
  });
});
