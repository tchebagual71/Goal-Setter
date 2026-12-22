import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../core/events';

const owned = vi.hoisted(() => new Set<string>());

vi.mock('../content', async () => {
  const f = await import('./test-fixtures');
  const { getWearableModel } = await import('../content/items');
  return {
    getWearableModel,
    getItem: (id: string) => f.FIXTURE_ITEMS[id],
    STARTER_OUTFIT_IDS: { top: 'outfit_top_tee', bottom: 'outfit_bottom_shorts', shoes: 'outfit_shoes_sneakers', hat: 'furniture_chair' }
  };
});
vi.mock('../progression', () => ({ ownsItem: (id: string) => owned.has(id) }));

import { AVATAR_STYLES, LOOK_OPTIONS } from '../core/types';
import { DEFAULT_LOOK, EMPTY_OUTFIT, cleanName, EYE_COLORS, HAIR_COLORS, HAIR_GROUPS, randomLook, sanitizeLook, shade, SKIN_TONES } from './looks';
import { hydrateAvatar, initAvatar, isEquipped, resetAvatar, slotForItemId, starterOutfit, useAvatar } from './store';
import { dyeParts, hidesBottom, MAX_OUTFITS, outfitVisual, sanitizeDyes, sanitizeEquipped, sanitizeOutfits } from './wear';
import { FIXTURE_ITEMS } from './test-fixtures';

describe('avatar store', () => {
  beforeEach(() => {
    owned.clear();
    useAvatar.setState({ look: { ...DEFAULT_LOOK }, equipped: { ...EMPTY_OUTFIT }, dyes: {}, outfits: [], history: [] });
  });

  it('derives the wear slot from an explicit value, else from slot and style', () => {
    expect(slotForItemId('outfit_hat_beanie')).toBe('hat');
    expect(slotForItemId('outfit_acc_scarf')).toBe('neck');
    expect(slotForItemId('outfit_acc_glasses')).toBe('glasses');
    expect(slotForItemId('outfit_acc_pack')).toBe('back');
    expect(slotForItemId('outfit_acc_flower')).toBe('accessory');
    expect(slotForItemId('outfit_dress_sun')).toBe('dress');
    expect(slotForItemId('outfit_held_wand')).toBe('held');
    expect(slotForItemId('furniture_chair')).toBeNull();
    expect(slotForItemId('does_not_exist')).toBeNull();
  });

  it('equips only owned outfit items, into the right slot, and emits outfitChanged', () => {
    const events: { slot: string; itemId: string | null }[] = [];
    const off = bus.on('avatar:outfitChanged', (e) => events.push(e));
    useAvatar.getState().equip('outfit_hat_beanie');
    expect(useAvatar.getState().equipped.hat).toBeNull();
    owned.add('outfit_hat_beanie');
    owned.add('furniture_chair');
    useAvatar.getState().equip('outfit_hat_beanie');
    useAvatar.getState().equip('furniture_chair');
    expect(useAvatar.getState().equipped.hat).toBe('outfit_hat_beanie');
    expect(isEquipped('outfit_hat_beanie')).toBe(true);
    useAvatar.getState().equip('outfit_hat_beanie');
    expect(events).toEqual([{ slot: 'hat', itemId: 'outfit_hat_beanie' }]);
    off();
  });

  it('replaces the item in a slot and unequips', () => {
    owned.add('outfit_hat_beanie');
    owned.add('outfit_hat_cap');
    const st = useAvatar.getState();
    st.equip('outfit_hat_beanie');
    st.equip('outfit_hat_cap');
    expect(useAvatar.getState().equipped.hat).toBe('outfit_hat_cap');
    expect(isEquipped('outfit_hat_beanie')).toBe(false);
    const spy = vi.fn();
    const off = bus.on('avatar:outfitChanged', spy);
    useAvatar.getState().unequip('hat');
    useAvatar.getState().unequip('hat');
    expect(useAvatar.getState().equipped.hat).toBeNull();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({ slot: 'hat', itemId: null });
    off();
  });

  it('setLook trims names, enforces 1..16 chars and ignores invalid values', () => {
    const st = useAvatar.getState();
    st.setLook({ name: '   Juniper   Moss  ' });
    expect(useAvatar.getState().look.name).toBe('Juniper Moss');
    st.setLook({ name: '    ' });
    expect(useAvatar.getState().look.name).toBe('Juniper Moss');
    st.setLook({ name: 'Abcdefghijklmnopqrstuvwxyz' });
    expect(useAvatar.getState().look.name).toBe('Abcdefghijklmnop');
    st.setLook({ skin: 'red', hairStyle: 'mohawk' as 'bob', blush: false });
    expect(useAvatar.getState().look.skin).toBe(DEFAULT_LOOK.skin);
    expect(useAvatar.getState().look.hairStyle).toBe(DEFAULT_LOOK.hairStyle);
    expect(useAvatar.getState().look.blush).toBe(false);
  });

  it('starter outfit keeps only entries that fit their slot', () => {
    expect(starterOutfit()).toEqual({ top: 'outfit_top_tee', bottom: 'outfit_bottom_shorts', shoes: 'outfit_shoes_sneakers' });
    resetAvatar();
    expect(useAvatar.getState().equipped).toEqual({ ...EMPTY_OUTFIT, top: 'outfit_top_tee', bottom: 'outfit_bottom_shorts', shoes: 'outfit_shoes_sneakers' });
  });

  it('equips the starter outfit on a fresh save:loaded only', () => {
    initAvatar();
    bus.emit('save:loaded', { fresh: false });
    expect(useAvatar.getState().equipped.top).toBeNull();
    bus.emit('save:loaded', { fresh: true });
    expect(useAvatar.getState().equipped.top).toBe('outfit_top_tee');
    expect(useAvatar.getState().equipped.shoes).toBe('outfit_shoes_sneakers');
  });

  it('hydrate tolerates missing, malformed and stale data', () => {
    hydrateAvatar(null);
    expect(useAvatar.getState().look).toEqual(DEFAULT_LOOK);
    expect(useAvatar.getState().equipped).toEqual(EMPTY_OUTFIT);
    hydrateAvatar({ look: { name: 'Pip', hairStyle: 'curly', skin: 42 }, equipped: { hat: 'outfit_top_tee', top: 'outfit_top_tee', shoes: 'gone_item', bogus: 'x' } });
    const s = useAvatar.getState();
    expect(s.look.name).toBe('Pip');
    expect(s.look.hairStyle).toBe('curly');
    expect(s.look.skin).toBe(DEFAULT_LOOK.skin);
    expect(s.equipped).toEqual({ ...EMPTY_OUTFIT, top: 'outfit_top_tee' });
    expect(sanitizeEquipped('nope')).toEqual(EMPTY_OUTFIT);
  });
});

describe('look helpers', () => {
  it('cleanName collapses whitespace and rejects empty', () => {
    expect(cleanName('  a   b ')).toBe('a b');
    expect(cleanName('')).toBeNull();
    expect(cleanName(5)).toBeNull();
  });
  it('sanitizeLook keeps base values for junk', () => {
    expect(sanitizeLook('junk')).toEqual(DEFAULT_LOOK);
    expect(sanitizeLook({ hairColor: '#ABCDEF' }).hairColor).toBe('#ABCDEF');
  });
  it('shade darkens and lightens', () => {
    expect(shade('#ffffff', 0.5)).toBe('#808080');
    expect(shade('#000000', -1)).toBe('#ffffff');
    expect(shade('nothex', 0.2)).toBe('nothex');
  });
});

describe('saves from version 1', () => {
  it('keep the look they had and get defaults for everything new', () => {
    const old = { name: 'Pip', skin: '#7f4d31', hairStyle: 'pigtails', hairColor: '#86cfc1', eyeColor: '#5b4a90', blush: false };
    hydrateAvatar({ look: old, equipped: {} });
    expect(useAvatar.getState().look).toEqual({ ...DEFAULT_LOOK, ...old });
  });
  it('stay dressed the same, with each piece in its new slot', () => {
    expect(sanitizeEquipped({ hat: 'outfit_hat_cap', top: 'outfit_dress_sun', bottom: 'outfit_bottom_shorts', shoes: 'outfit_shoes_sneakers', accessory: 'outfit_acc_pack' })).toEqual({
      ...EMPTY_OUTFIT, hat: 'outfit_hat_cap', dress: 'outfit_dress_sun', bottom: 'outfit_bottom_shorts', shoes: 'outfit_shoes_sneakers', back: 'outfit_acc_pack'
    });
    // A new save round-trips, and a dress never shares the body with a top.
    expect(sanitizeEquipped({ top: 'outfit_top_tee', dress: 'outfit_dress_sun', neck: 'outfit_acc_scarf', hat: 'outfit_acc_scarf' })).toEqual({ ...EMPTY_OUTFIT, dress: 'outfit_dress_sun', neck: 'outfit_acc_scarf' });
  });
  it('every colour the old pickers offered is still in the palettes', () => {
    const has = (list: readonly { color: string }[], cs: string[]) => cs.every((c) => list.some((x) => x.color === c));
    expect(has(SKIN_TONES, ['#ffe3cc', '#f6d0b1', '#eab48f', '#d89c74', '#c0835a', '#a36843', '#7f4d31', '#5a3522'])).toBe(true);
    expect(has(HAIR_COLORS, ['#2f2622', '#6b4a3a', '#a3673f', '#e2b86c', '#f3e2b0', '#c9503f', '#f39cc0', '#86cfc1', '#86a3e6', '#b9a0e2'])).toBe(true);
    expect(has(EYE_COLORS, ['#3b2f2a', '#25324f', '#3a6a46', '#7a5a32', '#5b4a90', '#1f1f22'])).toBe(true);
  });
});

describe('look options', () => {
  it('accept every listed value and refuse anything else', () => {
    for (const [key, values] of Object.entries(LOOK_OPTIONS)) {
      for (const v of values) expect(sanitizeLook({ [key]: v })[key as keyof typeof LOOK_OPTIONS]).toBe(v);
      expect(sanitizeLook({ [key]: 'nope' })).toEqual(DEFAULT_LOOK);
      expect(sanitizeLook({ [key]: 3 })).toEqual(DEFAULT_LOOK);
    }
    expect(sanitizeLook({ browColor: '#abcdef' }).browColor).toBe('#abcdef');
    expect(sanitizeLook({ browColor: null }, { ...DEFAULT_LOOK, browColor: '#abcdef' }).browColor).toBeNull();
    expect(sanitizeLook({ browColor: 'red' }, { ...DEFAULT_LOOK, browColor: '#abcdef' }).browColor).toBe('#abcdef');
  });
  it('the hair picker offers every style once', () => {
    expect(HAIR_GROUPS.flatMap((g) => g.styles).sort()).toEqual([...AVATAR_STYLES.hair].sort());
  });
  it('random looks are valid and keep the name', () => {
    for (let i = 0; i < 60; i++) {
      const l = randomLook({ ...DEFAULT_LOOK, name: 'Fern' });
      expect(l.name).toBe('Fern');
      expect(sanitizeLook(l)).toEqual(l);
    }
    expect(sanitizeLook(randomLook(DEFAULT_LOOK, () => 0.999999)).name).toBe(DEFAULT_LOOK.name);
  });
});

describe('wearing', () => {
  const st = () => useAvatar.getState();
  beforeEach(() => {
    owned.clear();
    for (const id of Object.keys(FIXTURE_ITEMS)) owned.add(id);
    useAvatar.setState({ look: { ...DEFAULT_LOOK }, equipped: { ...EMPTY_OUTFIT }, dyes: {}, outfits: [], history: [] });
  });

  it('accessories of different kinds are worn together', () => {
    for (const id of ['outfit_acc_scarf', 'outfit_acc_glasses', 'outfit_acc_pack', 'outfit_acc_flower', 'outfit_held_wand']) st().equip(id);
    expect(st().equipped).toEqual({ ...EMPTY_OUTFIT, neck: 'outfit_acc_scarf', glasses: 'outfit_acc_glasses', back: 'outfit_acc_pack', accessory: 'outfit_acc_flower', held: 'outfit_held_wand' });
  });
  it('one-pieces and tops replace each other; the bottom stays', () => {
    st().equip('outfit_top_tee');
    st().equip('outfit_bottom_shorts');
    st().equip('outfit_dress_sun');
    expect(st().equipped).toMatchObject({ top: null, dress: 'outfit_dress_sun', bottom: 'outfit_bottom_shorts' });
    st().equip('outfit_top_tee');
    expect(st().equipped).toMatchObject({ top: 'outfit_top_tee', dress: null });
    expect(hidesBottom(FIXTURE_ITEMS.outfit_overalls)).toBe(true);
    expect(hidesBottom(FIXTURE_ITEMS.outfit_dress_sun)).toBe(false);
  });

  it('dyes only declared parts, only with real colours, and drops ones equal to the original', () => {
    expect(dyeParts(FIXTURE_ITEMS.outfit_hat_cap).map((p) => p.part)).toEqual(['main', 'accent']);
    expect(dyeParts(FIXTURE_ITEMS.outfit_held_wand)).toEqual([{ part: 'main', label: 'Star' }]);
    expect(dyeParts(FIXTURE_ITEMS.outfit_plain_hat)).toEqual([]);
    st().dye('outfit_hat_cap', { main: '#ABCDEF' });
    st().dye('outfit_held_wand', { main: 'red', accent: '#00ff00' });
    st().dye('outfit_plain_hat', { main: '#00ff00' });
    expect(st().dyes).toEqual({ outfit_hat_cap: { main: '#abcdef' } });
    expect(outfitVisual('hat', 'outfit_hat_cap', st().dyes)).toMatchObject({ color: '#abcdef', accent: '#ffffff' });
    expect(outfitVisual('top', 'outfit_hat_cap', st().dyes)).toBeNull();
    st().dye('outfit_hat_cap', { main: '#f4a259' });
    expect(st().dyes).toEqual({});
    owned.delete('outfit_hat_cap');
    st().dye('outfit_hat_cap', { main: '#abcdef' });
    expect(st().dyes).toEqual({});
    expect(sanitizeDyes({ gone: { main: '#ffffff' }, outfit_hat_cap: { main: '#010203', accent: 7 }, x: null })).toEqual({ outfit_hat_cap: { main: '#010203' } });
  });

  it('saves outfits with their dyes, wears, renames, updates and deletes them', () => {
    st().equip('outfit_top_tee');
    st().dye('outfit_top_tee', { main: '#112233' });
    st().dye('outfit_hat_cap', { main: '#445566' });
    expect(st().saveOutfit()).toBe(true);
    const id = st().outfits[0].id;
    expect(st().outfits[0]).toMatchObject({ name: 'Outfit 1', dyes: { outfit_top_tee: { main: '#112233' } } });
    expect(st().outfits[0].dyes.outfit_hat_cap).toBeUndefined();
    st().dye('outfit_top_tee', null);
    st().equip('outfit_dress_sun');
    st().renameOutfit(id, '  Garden   day ');
    st().wearOutfit(id);
    expect(st().equipped).toEqual({ ...EMPTY_OUTFIT, top: 'outfit_top_tee' });
    expect(st().dyes.outfit_top_tee).toEqual({ main: '#112233' });
    st().equip('outfit_hat_cap');
    st().overwriteOutfit(id);
    expect(st().outfits[0]).toMatchObject({ name: 'Garden day', equipped: { hat: 'outfit_hat_cap' } });
    // Pieces that were sold or lost are left out.
    owned.delete('outfit_hat_cap');
    st().unequip('hat');
    st().wearOutfit(id);
    expect(st().equipped.hat).toBeNull();
    for (let i = 1; i < MAX_OUTFITS; i++) expect(st().saveOutfit()).toBe(true);
    expect(st().saveOutfit()).toBe(false);
    expect(new Set(st().outfits.map((o) => o.id)).size).toBe(MAX_OUTFITS);
    st().deleteOutfit(id);
    expect(st().outfits).toHaveLength(MAX_OUTFITS - 1);
  });
  it('drops malformed saved outfits', () => {
    expect(sanitizeOutfits('x')).toEqual([]);
    const o = sanitizeOutfits([null, { id: '' }, { id: 'a', name: 4, equipped: { top: 'gone', neck: 'outfit_acc_scarf' } }, { id: 'a' }]);
    expect(o).toEqual([{ id: 'a', name: 'Outfit 1', equipped: { ...EMPTY_OUTFIT, neck: 'outfit_acc_scarf' }, dyes: {} }]);
  });

  it('undoes look, clothes and dye changes; quick repeats of one change are one step', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(1_000_000);
      st().setLook({ hairStyle: 'afro' });
      vi.advanceTimersByTime(2000);
      for (const c of ['#111111', '#222222', '#333333']) {
        st().setLook({ hairColor: c });
        vi.advanceTimersByTime(100);
      }
      expect(st().history).toHaveLength(2);
      st().setLook({ name: 'Moss' });
      st().equip('outfit_hat_cap');
      st().dye('outfit_hat_cap', { main: '#123456' });
      expect(st().history).toHaveLength(4);
      st().undo();
      expect(st().dyes).toEqual({});
      st().undo();
      expect(st().equipped.hat).toBeNull();
      st().undo();
      expect(st().look).toMatchObject({ hairColor: DEFAULT_LOOK.hairColor, hairStyle: 'afro', name: 'Moss' });
      st().undo();
      expect(st().look).toEqual({ ...DEFAULT_LOOK, name: 'Moss' });
      st().undo();
      expect(st().history).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
  it('randomize is one undo step, uses only owned pieces and leaves clothes alone unless given a wardrobe', () => {
    st().equip('outfit_top_tee');
    const before = st().equipped;
    st().randomize();
    expect(st().equipped).toBe(before);
    owned.delete('outfit_dress_sun');
    for (let i = 0; i < 30; i++) st().randomize(Object.keys(FIXTURE_ITEMS));
    expect(st().equipped.dress).not.toBe('outfit_dress_sun');
    const last = st().look;
    st().randomize();
    st().undo();
    expect(st().look).toEqual(last);
  });
});
