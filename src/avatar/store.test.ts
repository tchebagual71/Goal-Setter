import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../core/events';

const owned = vi.hoisted(() => new Set<string>());

vi.mock('../content', async () => {
  const f = await import('./test-fixtures');
  return {
    getItem: (id: string) => f.FIXTURE_ITEMS[id],
    STARTER_OUTFIT_IDS: { top: 'outfit_top_tee', bottom: 'outfit_bottom_shorts', shoes: 'outfit_shoes_sneakers', hat: 'furniture_chair' }
  };
});
vi.mock('../progression', () => ({ ownsItem: (id: string) => owned.has(id) }));

import { DEFAULT_LOOK, EMPTY_OUTFIT, cleanName, sanitizeLook, shade } from './looks';
import { hydrateAvatar, initAvatar, isEquipped, resetAvatar, sanitizeEquipped, slotForItemId, starterOutfit, useAvatar } from './store';

describe('avatar store', () => {
  beforeEach(() => {
    owned.clear();
    useAvatar.setState({ look: { ...DEFAULT_LOOK }, equipped: { ...EMPTY_OUTFIT } });
  });

  it('derives the slot from ItemDef.outfit.slot', () => {
    expect(slotForItemId('outfit_hat_beanie')).toBe('hat');
    expect(slotForItemId('outfit_acc_scarf')).toBe('accessory');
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
    expect(useAvatar.getState().equipped).toEqual({ hat: null, top: 'outfit_top_tee', bottom: 'outfit_bottom_shorts', shoes: 'outfit_shoes_sneakers', accessory: null });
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
    expect(s.equipped).toEqual({ hat: null, top: 'outfit_top_tee', bottom: null, shoes: null, accessory: null });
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
