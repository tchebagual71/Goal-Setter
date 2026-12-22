import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../world', () => import('./test-fixtures').then((m) => m.worldMock));
vi.mock('../avatar', () => import('./test-fixtures').then((m) => m.avatarMock));
vi.mock('../villagers', () => import('./test-fixtures').then((m) => m.villagersMock));
vi.mock('../content', async () => {
  const [{ contentMockWithFurnishings }, { WARDROBE_SETS, wardrobeSetOf }, { eventItemHint }] = await Promise.all([import('./test-fixtures'), import('../content/items'), import('../content/seasons')]);
  return { ...(await contentMockWithFurnishings()), WARDROBE_SETS, wardrobeSetOf, eventItemHint };
});

import { setFrozenTime } from '../core/time';
import { useUI } from '../core/ui-store';
import { CatalogPanel, sourceHint } from './CatalogPanel';
import { setProgressionContent } from './content-source';
import { useDecor } from './decor-store';
import { DecorateToolbar } from './DecorateToolbar';
import { InventoryPanel } from './InventoryPanel';
import { ITEMS, WARDROBE, WARDROBE_SETS } from '../content/items';
import { eventItemIds } from '../content/seasons';
import { FURNISHINGS, setPieces } from '../content/items/furnish';
import { ItemIcon, projectModel } from './ItemIcon';
import { ShopPanel } from './ShopPanel';
import { StarTreePanel } from './StarTreePanel';
import { sellableItems } from './shop-logic';
import { buyBlocker, canWish, grant, resetProgress, setupFreshSave, shopStock, useProgress } from './store';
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
    useProgress.setState({ inventory: { outdoor_mailbox: 2, outfit_top_tee: 1, tool_net: 1 } });
    useUI.setState({ panel: 'inventory' });
    render(
      <>
        <InventoryPanel />
        <DecorateToolbar />
      </>
    );
    expect(screen.queryByTestId('inventory-item-outfit_top_tee')).toBeNull();
    act(() => {
      fireEvent.click(screen.getByTestId('inventory-item-outdoor_mailbox'));
    });
    expect(useUI.getState().decorating).toBe(true);
    expect(useUI.getState().panel).toBeNull();
    expect(useDecor.getState().mode).toBe('placing');
    act(() => {
      fireEvent.click(screen.getByTestId('decorate-rotate'));
      fireEvent.click(screen.getByTestId('decorate-place'));
    });
    expect(useProgress.getState().placed).toHaveLength(1);
    expect(useProgress.getState().inventory.outdoor_mailbox).toBe(1);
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

describe('browsing furnishings', () => {
  beforeEach(() => setProgressionContent({ ...FIXTURE_CONTENT, pack: { ...FIXTURE_CONTENT.pack, items: [...FIXTURE_ITEMS, ...FURNISHINGS] } }));

  it('searches the shop and narrows it by kind', () => {
    useProgress.setState({ coins: 500, stars: 200 });
    render(<ShopPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Furniture' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search furniture' }), { target: { value: 'clawfoot' } });
    expect(screen.getByTestId('shop-buy-furniture_clawfoot_tub')).toBeTruthy();
    expect(screen.queryByTestId('shop-buy-furniture_chair')).toBeNull();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search furniture' }), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Beds' }));
    expect(screen.getByTestId('shop-buy-furniture_patchwork_bed')).toBeTruthy();
    expect(screen.queryByTestId('shop-buy-furniture_chair')).toBeNull();
  });

  it('pins an item and shows what is still needed', () => {
    useProgress.setState({ coins: 10, stars: 200 });
    render(<ShopPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Furniture' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search furniture' }), { target: { value: 'clawfoot' } });
    expect(screen.queryByTestId('wish-strip')).toBeNull();
    fireEvent.click(screen.getByTestId('wish-furniture_clawfoot_tub'));
    const price = FURNISHINGS.find((i) => i.id === 'furniture_clawfoot_tub')!.price;
    expect(screen.getByTestId('wish-strip').textContent).toContain(`${price - 10} coins to go`);
    fireEvent.click(screen.getByTestId('wish-furniture_clawfoot_tub'));
    expect(screen.queryByTestId('wish-strip')).toBeNull();
  });

  it('shows set progress in the shop and the catalog', () => {
    const pieces = setPieces('tea');
    useProgress.setState({ stars: 200, discovered: pieces.slice(0, 2) });
    const shop = render(<ShopPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Sets' }));
    expect(screen.getByTestId('set-tea').textContent).toContain(`2/${pieces.length}`);
    shop.unmount();
    render(<CatalogPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Sets' }));
    expect(screen.getByTestId('set-tea').textContent).toContain(`2/${pieces.length}`);
  });
});

describe('clothes and festival pieces', () => {
  beforeEach(() => setProgressionContent({ ...FIXTURE_CONTENT, pack: { ...FIXTURE_CONTENT.pack, items: ITEMS } }));

  it('filters outfits by where they are worn and names their set', () => {
    useProgress.setState({ coins: 500, stars: 300 });
    render(<ShopPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Outfits' }));
    const cards = () => [...document.querySelectorAll('[data-testid^="shop-buy-"]')].map((e) => e.getAttribute('data-testid')!.replace('shop-buy-', ''));
    for (const label of ['Headwear', 'Tops', 'One-pieces', 'Bottoms', 'Shoes', 'Glasses', 'Neck', 'Back', 'Held', 'Trinkets']) {
      fireEvent.click(screen.getByRole('button', { name: label }));
      expect(cards().length, label).toBeGreaterThan(0);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Headwear' }));
    for (const id of cards()) expect(id).toMatch(/^outfit_hat_/);
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search outfits' }), { target: { value: 'mossy ramble' } });
    expect(cards().sort()).toEqual([...WARDROBE_SETS.find((s) => s.name === 'Mossy Ramble')!.itemIds].sort());
    expect(screen.getAllByText('Mossy Ramble set').length).toBeGreaterThan(0);
  });

  it('tracks and rewards wardrobe sets like furnishing sets', () => {
    const set = WARDROBE_SETS[0];
    useProgress.setState({ coins: 0, discovered: set.itemIds.slice(1) });
    render(<ShopPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Sets' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clothes' }));
    expect(screen.getByTestId(`set-${set.id}`).textContent).toContain(`${set.itemIds.length - 1}/${set.itemIds.length}`);
    act(() => void grant({ coins: 0, stars: 0, xp: 0, items: [set.itemIds[0]] }, 'gift'));
    expect(useProgress.getState().setsClaimed).toEqual([set.id]);
    const paid = useProgress.getState().coins;
    expect(paid).toBeGreaterThanOrEqual(50);
    act(() => void grant({ coins: 0, stars: 0, xp: 0, items: [...set.itemIds] }, 'gift'));
    expect(useProgress.getState().coins).toBe(paid);
    expect(WARDROBE.length).toBeGreaterThan(100);
  });

  it('never sells, shelves or pins a festival piece, and says where it comes from', () => {
    const ids = [...eventItemIds()];
    expect(ids).toHaveLength(60);
    useProgress.setState({ coins: 99999, stars: 9999 });
    for (const id of ids) {
      expect(buyBlocker(id), id).toBe('Not for sale');
      expect(useProgress.getState().buy(id), id).toBe(false);
      expect(canWish(id), id).toBe(false);
      expect(sourceHint(ITEMS.find((i) => i.id === id)!), id).toMatch(/stall, every year$|traveling visitor$/);
    }
    const never = new Set(ids);
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      expect(sellableItems(ITEMS, 9999, season).some((i) => never.has(i.id))).toBe(false);
    }
    for (let d = 1; d <= 28; d++) expect(shopStock(`2026-12-${String(d).padStart(2, '0')}`).some((i) => never.has(i.id))).toBe(false);
  });
});
