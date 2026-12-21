import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prog = vi.hoisted(() => ({ owned: new Set<string>() }));

vi.mock('../content', async () => {
  const f = await import('./test-fixtures');
  return { getItem: (id: string) => f.FIXTURE_ITEMS[id], STARTER_OUTFIT_IDS: {} };
});
vi.mock('../progression', async () => {
  const { create } = await import('zustand');
  const useProgress = create<{ inventory: Record<string, number> }>(() => ({ inventory: {} }));
  return { useProgress, ownsItem: (id: string) => (useProgress.getState().inventory[id] ?? 0) > 0 || prog.owned.has(id) };
});

import { useProgress } from '../progression';
import { inputState } from '../core/input';
import { useSettings } from '../core/settings';
import { CharacterCreator } from './CharacterCreator';
import { DEFAULT_LOOK, EMPTY_OUTFIT } from './looks';
import { useAvatar } from './store';
import { ownedOutfitsBySlot, WardrobePanel } from './WardrobePanel';

describe('wardrobe', () => {
  beforeEach(() => {
    useAvatar.setState({ look: { ...DEFAULT_LOOK }, equipped: { ...EMPTY_OUTFIT } });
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
    expect(screen.getAllByRole('radiogroup').length).toBe(4);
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

    fireEvent.click(screen.getByTestId('creator-hair-curly'));
    expect(useAvatar.getState().look.hairStyle).toBe('curly');
    const curly = screen.getByTestId('creator-hair-curly');
    act(() => {
      curly.focus();
    });
    fireEvent.keyDown(curly, { key: 'ArrowRight' });
    expect(useAvatar.getState().look.hairStyle).toBe('short');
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
