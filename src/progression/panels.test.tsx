import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../world', () => import('./test-fixtures').then((m) => m.worldMock));
vi.mock('../avatar', () => import('./test-fixtures').then((m) => m.avatarMock));
vi.mock('../villagers', () => import('./test-fixtures').then((m) => m.villagersMock));
vi.mock('../content', () => import('./test-fixtures').then((m) => m.contentMock));

import { setFrozenTime } from '../core/time';
import { useUI } from '../core/ui-store';
import { CatalogPanel } from './CatalogPanel';
import { setProgressionContent } from './content-source';
import { useDecor } from './decor-store';
import { DecorateToolbar } from './DecorateToolbar';
import { InventoryPanel } from './InventoryPanel';
import { ItemIcon, projectModel } from './ItemIcon';
import { ShopPanel } from './ShopPanel';
import { StarTreePanel } from './StarTreePanel';
import { resetProgress, setupFreshSave, useProgress } from './store';
import { FIXTURE_CONTENT, FIXTURE_ITEMS } from './test-fixtures';

beforeEach(() => {
  setProgressionContent(FIXTURE_CONTENT);
  resetProgress();
  setFrozenTime(new Date(2026, 11, 21, 12).getTime());
  useUI.setState({ panel: null, params: {}, stack: [], decorating: false });
});
afterEach(() => {
  cleanup();
  setFrozenTime(null);
  useDecor.setState({ mode: null, itemId: null, uid: null });
});

describe('ShopPanel', () => {
  it('shows coins, picks and buys an affordable item', () => {
    useProgress.setState({ coins: 60 });
    render(<ShopPanel />);
    expect(screen.getByTestId('shop-panel')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Furniture' }));
    const chair = screen.getByTestId('shop-buy-furniture_chair') as HTMLButtonElement;
    const bench = screen.getByTestId('shop-buy-furniture_bench') as HTMLButtonElement;
    expect(chair.disabled).toBe(false);
    expect(bench.disabled).toBe(true);
    expect(screen.getByText('Need 30 more')).toBeTruthy();
    fireEvent.click(chair);
    expect(useProgress.getState().coins).toBe(10);
    expect(useProgress.getState().inventory.furniture_chair).toBe(1);
    expect(screen.getByTestId('shop-teaser').textContent).toContain('15');
  });

  it('lists tools once claimed, teases locked ones', () => {
    useProgress.setState({ coins: 500, stars: 3, claimedUnlocks: ['tool:net'] });
    render(<ShopPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Tools' }));
    fireEvent.click(screen.getByTestId('shop-buy-tool_net'));
    expect((screen.getByTestId('shop-buy-tool_net') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Fishing Rod')).toBeTruthy();
  });
});

describe('StarTreePanel', () => {
  it('claims an available node', () => {
    setupFreshSave();
    useProgress.setState({ stars: 11 });
    render(<StarTreePanel />);
    expect(screen.getByTestId('startree-panel')).toBeTruthy();
    fireEvent.click(screen.getByTestId('startree-claim-island:blossom-key'));
    expect(useProgress.getState().claimedUnlocks).toContain('island:blossom-key');
    expect(screen.queryByTestId('startree-claim-island:blossom-key')).toBeNull();
    expect(screen.queryByTestId('startree-claim-island:pebble-shoals')).toBeNull();
  });
});

describe('Inventory → decorate', () => {
  it('picks an item, enters decorate mode and places it', () => {
    useProgress.setState({ inventory: { furniture_chair: 2, outfit_top_tee: 1, tool_net: 1 } });
    useUI.setState({ panel: 'inventory' });
    render(
      <>
        <InventoryPanel />
        <DecorateToolbar />
      </>
    );
    expect(screen.queryByTestId('inventory-item-outfit_top_tee')).toBeNull();
    act(() => {
      fireEvent.click(screen.getByTestId('inventory-item-furniture_chair'));
    });
    expect(useUI.getState().decorating).toBe(true);
    expect(useUI.getState().panel).toBeNull();
    expect(useDecor.getState().mode).toBe('placing');
    act(() => {
      fireEvent.click(screen.getByTestId('decorate-rotate'));
      fireEvent.click(screen.getByTestId('decorate-place'));
    });
    expect(useProgress.getState().placed).toHaveLength(1);
    expect(useProgress.getState().inventory.furniture_chair).toBe(1);
    act(() => {
      fireEvent.click(screen.getByTestId('decorate-done'));
    });
    expect(useUI.getState().decorating).toBe(false);
  });
});

describe('CatalogPanel & icons', () => {
  it('shows progress and silhouettes', () => {
    useProgress.setState({ discovered: ['furniture_chair'] });
    render(<CatalogPanel />);
    expect(screen.getByTestId('catalog-panel').textContent).toContain(`1 of ${FIXTURE_ITEMS.length} discovered`);
    expect(screen.getAllByText('???').length).toBe(FIXTURE_ITEMS.length - 1);
  });

  it('projects models into a fitted viewBox and renders all icon kinds', () => {
    const proj = projectModel(FIXTURE_ITEMS[0].model!);
    expect(proj.parts).toHaveLength(2);
    expect(proj.viewBox.split(' ').map(Number).every(Number.isFinite)).toBe(true);
    const { container } = render(
      <>
        <ItemIcon itemId="furniture_chair" />
        <ItemIcon itemId="outfit_top_tee" />
        <ItemIcon itemId="tool_net" />
        <ItemIcon itemId="unknown_thing" />
      </>
    );
    expect(container.querySelectorAll('svg').length).toBe(3);
  });
});
