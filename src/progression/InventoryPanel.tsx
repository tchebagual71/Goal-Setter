/** Inventory: placeable items you own. Tap one to enter decorate mode with it. */
import { useEffect, useMemo, useState } from 'react';
import { Button, Panel } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { useWorld } from '../world';
import { isPlaceable, isTool, itemById } from './content-source';
import { useDecor } from './decor-store';
import { canPlaceIn, homeProgress, homeProgressText, PLACE_KIND_LABEL, placeKindOf } from './home';
import { KindChips, matchesSearch, ofKind, SearchBox, type KindFilter } from './browse';
import { ItemIcon } from './ItemIcon';
import { useProgress } from './store';
import './progression.css';

export function InventoryPanel() {
  const inventory = useProgress((s) => s.inventory);
  const placed = useProgress((s) => s.placed);
  const island = useWorld((s) => (s.location === 'home' ? 'home' : s.currentIsland));
  const homeTasks = useProgress((s) => s.home.tasksBest);
  const home = homeProgress(homeTasks);
  const inside = island === 'home';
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
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<KindFilter>('all');
  // Kept from when the bag opened, so the markers don't vanish while looking.
  const [fresh] = useState(() => new Set(useProgress.getState().bagNew ?? []));
  useEffect(() => useProgress.getState().markBagSeen(), []);
  const shown = placeables.filter((e) => ofKind(e.item, kind) && matchesSearch(e.item, query));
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
            {inside ? 'Tap an item to place it in your home' : 'Tap an item to place it in the garden'}
          </p>
          {!inside && (
            <p className="pg-home-note" data-testid="inventory-home-note">
              {home.finished ? (
                <>Indoor pieces go inside your home on Sprout Cove. Garden pieces go in the soft grid outside.</>
              ) : (
                <>
                  Indoor pieces are waiting for your home. <strong>{homeProgressText(homeTasks)}</strong>. Finish real tasks to build it!
                </>
              )}
            </p>
          )}
          {placeables.length > 8 && (
            <>
              <SearchBox value={query} onChange={setQuery} label="Search your bag" />
              <KindChips items={placeables.map((e) => e.item)} value={kind} onChange={setKind} />
            </>
          )}
          {shown.length === 0 && <p className="ti-empty">Nothing in the bag matches that.</p>}
          <ul className="pg-inv-grid">
            {shown.map(({ item, count }) => {
              const kind = placeKindOf(item);
              const fits = canPlaceIn(item, island);
              return (
              <li key={item.id}>
                <button
                  type="button"
                  className={`pg-inv-btn${fits ? '' : ' pg-inv-btn--away'}`}
                  data-testid={`inventory-item-${item.id}`}
                  data-place={kind}
                  onClick={() => {
                    // Stays open (with a friendly toast) when the piece belongs somewhere else.
                    if (startPlacing(item.id)) closeAll();
                  }}
                >
                  <span className="pg-inv-count" aria-hidden="true">
                    ×{count}
                  </span>
                  {fresh.has(item.id) && <span className="pg-new pg-new--corner">New</span>}
                  <ItemIcon itemId={item.id} size={56} />
                  <span>
                    <span className="sr-only">Place </span>
                    {item.name}
                    <span className="sr-only"> ({count} in bag)</span>
                  </span>
                  <span className={`pg-place-tag pg-place-tag--${kind}`}>{PLACE_KIND_LABEL[kind]}</span>
                </button>
              </li>
              );
            })}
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
