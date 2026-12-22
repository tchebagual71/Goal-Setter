import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prog = vi.hoisted(() => ({ owned: new Set<string>() }));

vi.mock('../world', () => vi.importActual('../world/lighting'));
vi.mock('../content', async () => {
  const f = await import('./test-fixtures');
  return { CONTENT: { items: Object.values(f.FIXTURE_ITEMS) }, getItem: (id: string) => f.FIXTURE_ITEMS[id], STARTER_OUTFIT_IDS: {}, getWearableModel: () => undefined };
});
vi.mock('../content/items', async () => {
  const f = await import('./test-fixtures');
  return { ITEMS: Object.values(f.FIXTURE_ITEMS), getWearableModel: () => undefined };
});
vi.mock('../progression', async () => {
  const { create } = await import('zustand');
  const useProgress = create<{ inventory: Record<string, number>; stars: number }>(() => ({ inventory: {}, stars: 0 }));
  return { useProgress, ownsItem: (id: string) => (useProgress.getState().inventory[id] ?? 0) > 0 || prog.owned.has(id) };
});

import { useProgress } from '../progression';
import { inputState } from '../core/input';
import { useSettings } from '../core/settings';
import { CharacterCreator } from './CharacterCreator';
import { DEFAULT_LOOK, EMPTY_OUTFIT } from './looks';
import { useAvatar } from './store';
import { FIXTURE_ITEMS } from './test-fixtures';
import { howToGet, lockedOutfitsBySlot, ownedOutfitsBySlot, WardrobePanel } from './WardrobePanel';

describe('wardrobe', () => {
  beforeEach(() => {
    useAvatar.setState({ look: { ...DEFAULT_LOOK }, equipped: { ...EMPTY_OUTFIT }, dyes: {}, outfits: [], history: [] });
    useProgress.setState({ inventory: { outfit_hat_beanie: 1, outfit_hat_cap: 1, outfit_acc_scarf: 1, furniture_chair: 2, outfit_top_tee: 0 } });
  });
  afterEach(cleanup);

  it('groups owned outfit items by slot (inventory + worn), ignoring non-outfits', () => {
    const g = ownedOutfitsBySlot({ outfit_hat_cap: 1, furniture_chair: 1, outfit_top_tee: 0 }, { ...EMPTY_OUTFIT, shoes: 'outfit_shoes_sneakers' });
    expect(g.hat.map((i) => i.id)).toEqual(['outfit_hat_cap']);
    expect(g.top).toEqual([]);
    expect(g.shoes.map((i) => i.id)).toEqual(['outfit_shoes_sneakers']);
  });

  it('shows owned hats and toggles equip on tap', () => {
    render(<WardrobePanel />);
    expect(screen.getByTestId('wardrobe-panel')).toBeTruthy();
    const beanie = screen.getByTestId('wardrobe-item-outfit_hat_beanie');
    expect(beanie.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(beanie);
    expect(useAvatar.getState().equipped.hat).toBe('outfit_hat_beanie');
    expect(screen.getByTestId('wardrobe-item-outfit_hat_beanie').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByTestId('wardrobe-item-outfit_hat_beanie'));
    expect(useAvatar.getState().equipped.hat).toBeNull();
  });

  it('shows an encouraging empty state and the look tab', () => {
    render(<WardrobePanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Tops' }));
    expect(screen.getByText(/Finish your real tasks/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Look' }));
    expect(screen.getByTestId('creator-name')).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'Skin tone' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Hair' }));
    fireEvent.click(screen.getByTestId('creator-hair-locs'));
    expect(useAvatar.getState().look.hairStyle).toBe('locs');
    fireEvent.click(screen.getByTestId('avatar-undo'));
    expect(useAvatar.getState().look.hairStyle).toBe(DEFAULT_LOOK.hairStyle);
  });

  it('lists what is not owned with how to get it, and lets you try it on without wearing it', () => {
    const owned = ownedOutfitsBySlot({ outfit_hat_cap: 1 }, EMPTY_OUTFIT);
    expect(lockedOutfitsBySlot(Object.values(FIXTURE_ITEMS), owned).hat.map((i) => i.id)).toEqual(['outfit_hat_beanie', 'outfit_plain_hat']);
    const item = FIXTURE_ITEMS.outfit_hat_cap;
    expect(howToGet(item, 0)).toBe('10 coins');
    expect(howToGet({ ...item, unlockStars: 40 }, 0)).toBe('Shop at 40★');
    expect(howToGet({ ...item, price: 0, sources: ['gift'] }, 0)).toBe('A gift from a friend');
    render(<WardrobePanel />);
    fireEvent.click(screen.getByTestId('wardrobe-locked-outfit_plain_hat'));
    expect(screen.getByTestId('wardrobe-trying').textContent).toContain('outfit plain hat');
    expect(useAvatar.getState().equipped.hat).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.queryByTestId('wardrobe-trying')).toBeNull();
  });

  it('dyes the worn piece and saves outfits', () => {
    render(<WardrobePanel />);
    expect(screen.queryByTestId('wardrobe-dye')).toBeNull();
    fireEvent.click(screen.getByTestId('wardrobe-item-outfit_hat_cap'));
    fireEvent.click(screen.getByTestId('wardrobe-dye-part-accent'));
    fireEvent.click(screen.getByRole('radio', { name: 'Navy' }));
    expect(useAvatar.getState().dyes.outfit_hat_cap).toEqual({ accent: '#3d5a8c' });
    fireEvent.click(screen.getByRole('radio', { name: 'As it came' }));
    expect(useAvatar.getState().dyes).toEqual({});
    fireEvent.click(screen.getByRole('tab', { name: 'Outfits' }));
    fireEvent.click(screen.getByTestId('outfit-save'));
    expect(useAvatar.getState().outfits).toHaveLength(1);
    const del = screen.getByTestId('outfit-delete');
    fireEvent.click(del);
    expect(useAvatar.getState().outfits).toHaveLength(1);
    fireEvent.click(del);
    expect(useAvatar.getState().outfits).toHaveLength(0);
  });
});

describe('character creator', () => {
  beforeEach(() => useAvatar.setState({ look: { ...DEFAULT_LOOK }, equipped: { ...EMPTY_OUTFIT } }));
  afterEach(cleanup);

  it('edits name and look with keyboard-accessible pickers, then finishes', () => {
    const onDone = vi.fn();
    render(<CharacterCreator onDone={onDone} />);
    const name = screen.getByTestId('creator-name') as HTMLInputElement;
    fireEvent.focus(name);
    expect(inputState.typing).toBe(true);
    fireEvent.change(name, { target: { value: 'Clover ' } });
    expect(name.value).toBe('Clover ');
    expect(useAvatar.getState().look.name).toBe('Clover');
    fireEvent.blur(name);
    expect(inputState.typing).toBe(false);

    fireEvent.click(screen.getByRole('tab', { name: 'Hair' }));
    fireEvent.click(screen.getByTestId('creator-hair-curly'));
    expect(useAvatar.getState().look.hairStyle).toBe('curly');
    const curly = screen.getByTestId('creator-hair-curly');
    act(() => {
      curly.focus();
    });
    fireEvent.keyDown(curly, { key: 'ArrowRight' });
    expect(useAvatar.getState().look.hairStyle).toBe('coils');
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }));
    fireEvent.click(screen.getByTestId('creator-blush'));
    expect(useAvatar.getState().look.blush).toBe(false);

    fireEvent.change(name, { target: { value: '   ' } });
    expect((screen.getByTestId('creator-done') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(name, { target: { value: 'Clover' } });
    fireEvent.click(screen.getByTestId('creator-done'));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(useSettings.getState().settings.playerNameSet).toBe(true);
  });
});
