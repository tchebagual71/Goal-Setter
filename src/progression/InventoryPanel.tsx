/** Inventory: placeable items you own. Tap one to enter decorate mode with it. */
import { useMemo } from 'react';
import { Button, Panel } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { useWorld } from '../world';
import { isPlaceable, isTool, itemById } from './content-source';
import { useDecor } from './decor-store';
import { ItemIcon } from './ItemIcon';
import { useProgress } from './store';
import './progression.css';

export function InventoryPanel() {
  const inventory = useProgress((s) => s.inventory);
  const placed = useProgress((s) => s.placed);
  const island = useWorld((s) => s.currentIsland);
  const closeAll = useUI((s) => s.closeAll);
  const setDecorating = useUI((s) => s.setDecorating);
  const startPlacing = useDecor((s) => s.startPlacing);

  const { placeables, tools, outfits } = useMemo(() => {
    const entries = Object.entries(inventory)
      .filter(([, n]) => n > 0)
      .map(([id, n]) => ({ item: itemById(id), count: n }))
      .filter((e): e is { item: NonNullable<typeof e.item>; count: number } => !!e.item);
    const byName = (a: { item: { name: string } }, b: { item: { name: string } }) => a.item.name.localeCompare(b.item.name);
    return {
      placeables: entries.filter((e) => isPlaceable(e.item)).sort(byName),
      tools: entries.filter((e) => isTool(e.item)).sort(byName),
      outfits: entries.filter((e) => !!e.item.outfit).length
    };
  }, [inventory]);
  const placedHere = placed.filter((p) => p.islandId === island).length;

  return (
    <Panel
      title="Your Bag"
      testId="inventory-panel"
      footer={
        <Button
          variant="secondary"
          disabled={placedHere === 0}
          onClick={() => {
            closeAll();
            setDecorating(true);
          }}
        >
          Rearrange placed items ({placedHere})
        </Button>
      }
    >
      {placeables.length === 0 ? (
        <p className="ti-empty">Nothing to place right now. Finish tasks for coins and pick something cozy at the shop!</p>
      ) : (
        <>
          <p className="pg-section-title" style={{ marginTop: 0 }}>
            Tap an item to place it on the island
          </p>
          <ul className="pg-inv-grid">
            {placeables.map(({ item, count }) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="pg-inv-btn"
                  data-testid={`inventory-item-${item.id}`}
                  onClick={() => {
                    closeAll();
                    startPlacing(item.id);
                  }}
                >
                  <span className="pg-inv-count" aria-hidden="true">
                    ×{count}
                  </span>
                  <ItemIcon itemId={item.id} size={56} />
                  <span>
                    <span className="sr-only">Place </span>
                    {item.name}
                    <span className="sr-only"> ({count} in bag)</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {tools.length > 0 && (
        <>
          <h3 className="pg-section-title">Tools</h3>
          <ul className="pg-chip-row" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {tools.map(({ item }) => (
              <li key={item.id} className="ti-chip">
                <ItemIcon itemId={item.id} size={26} />
                {item.name}
              </li>
            ))}
          </ul>
        </>
      )}
      {outfits > 0 && (
        <p className="pg-section-title">
          Plus {outfits} outfit piece{outfits === 1 ? '' : 's'} in your wardrobe.
        </p>
      )}
    </Panel>
  );
}
