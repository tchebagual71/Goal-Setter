/** Catalog: every item in the isles, discovered vs. silhouettes, completion bar and milestones. */
import { useMemo, useState } from 'react';
import { eventItemHint } from '../content';
import type { ItemCategory, ItemDef } from '../core/types';
import { Panel, Tabs } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { allItems, itemById, progressionContent } from './content-source';
import { matchesSearch, SearchBox, SetList, usePaged } from './browse';
import { ItemIcon } from './ItemIcon';
import { useProgress } from './store';
import { TOOL_NAMES } from './unlocks';
import './progression.css';

type CatTab = 'all' | 'sets' | ItemCategory;
const CATEGORY_LABELS: Record<ItemCategory, string> = {
  furniture: 'Furniture',
  decor: 'Decor',
  plant: 'Plants',
  lighting: 'Lighting',
  outdoor: 'Outdoor',
  wall: 'Wall',
  outfit: 'Outfits',
  tool: 'Tools',
  collectible: 'Critters & Finds'
};
const CATEGORY_ORDER: ItemCategory[] = ['furniture', 'decor', 'plant', 'lighting', 'outdoor', 'wall', 'outfit', 'tool', 'collectible'];

const SPOT_TOOL_NAME = { bug: TOOL_NAMES.net, fish: TOOL_NAMES.rod, dig: TOOL_NAMES.shovel, flower: TOOL_NAMES['watering-can'] } as const;

/** A gentle hint about where an undiscovered item comes from. */
export function sourceHint(item: ItemDef): string {
  if (item.spot) return `Found with the ${SPOT_TOOL_NAME[item.spot]}`;
  const event = eventItemHint(item.id);
  if (event) return event;
  const s = item.sources;
  if (s.includes('blossom')) return 'A Star Blossom reward, past the end of the Star Tree';
  if (s.includes('shop')) return item.unlockStars > 0 ? `At the shop from ${item.unlockStars} ★` : 'Sold at the shop';
  if (s.includes('drop')) return 'A rare find from finishing tasks';
  if (s.includes('gift')) return 'A gift from a villager friend';
  if (s.includes('quest')) return 'A villager quest reward';
  if (s.includes('level')) return 'A level-up reward';
  if (s.includes('starter')) return 'A welcome present';
  return 'A catalog milestone prize';
}

export function CatalogPanel() {
  const initial = useUI((s) => s.params.tab);
  const discovered = useProgress((s) => s.discovered);
  const claimedMilestones = useProgress((s) => s.catalogMilestonesClaimed);
  const items = allItems();
  const categories = useMemo(() => CATEGORY_ORDER.filter((c) => items.some((i) => i.category === c)), [items]);
  const [tab, setTab] = useState<CatTab>(initial === 'sets' || categories.includes(initial as ItemCategory) ? (initial as CatTab) : 'all');
  const [query, setQuery] = useState('');
  const known = useMemo(() => new Set(discovered), [discovered]);
  const total = items.length;
  const found = items.filter((i) => known.has(i.id)).length;
  const pct = total ? Math.round((found / total) * 100) : 0;
  const shown = useMemo(() => {
    // Undiscovered pieces keep their secret: searching only finds what is already in the book.
    const list = (tab === 'all' ? items : items.filter((i) => i.category === tab)).filter((i) => !query.trim() || (known.has(i.id) && matchesSearch(i, query)));
    return [...list].sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || a.name.localeCompare(b.name));
  }, [items, tab, query, known]);
  const { shown: page, more } = usePaged(shown, `${tab}|${query}`);
  const milestones = [...progressionContent().catalogMilestones].sort((a, b) => a.count - b.count);
  const tabs: { id: CatTab; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'sets', label: 'Sets' }, ...categories.map((c) => ({ id: c, label: CATEGORY_LABELS[c] }))];
  const tabFound = shown.filter((i) => known.has(i.id)).length;

  const cell = (item: ItemDef) => {
    const isKnown = known.has(item.id);
    return isKnown ? (
      <li key={item.id} className="pg-cat-cell" title={item.description} aria-label={`${item.name}, ${item.rarity}`}>
        <ItemIcon itemId={item.id} size={52} />
        <span className="pg-cat-cell__name">{item.name}</span>
        <span className={`pg-rarity pg-rarity--${item.rarity}`}>{item.rarity}</span>
        {eventItemHint(item.id) && <span className="pg-cat-cell__hint">{eventItemHint(item.id)}</span>}
      </li>
    ) : (
      <li key={item.id} className="pg-cat-cell pg-cat-cell--unknown" aria-label={`Undiscovered. ${sourceHint(item)}`}>
        <ItemIcon itemId={item.id} size={52} silhouette />
        <span className="pg-cat-cell__name" aria-hidden="true">
          ???
        </span>
        <span className="pg-cat-cell__hint" aria-hidden="true">
          {sourceHint(item)}
        </span>
      </li>
    );
  };

  return (
    <Panel title="Catalog" testId="catalog-panel">
      <div className="pg-progress">
        <div className="pg-progress__label">
          <span>
            {found} of {total} discovered
          </span>
          <span>{pct}%</span>
        </div>
        <div className="pg-bar" role="progressbar" aria-label="Catalog completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div className="pg-bar__fill" style={{ width: `${pct}%` }} />
        </div>
      </div>
      {milestones.length > 0 && (
        <ul className="pg-milestones" aria-label="Catalog milestones" tabIndex={0}>
          {milestones.map((m) => {
            const done = claimedMilestones.includes(m.count);
            const prize = itemById(m.itemId);
            return (
              <li key={m.count} className={`pg-milestone${done ? ' pg-milestone--done' : ''}`}>
                <ItemIcon itemId={m.itemId} size={34} silhouette={!done} />
                <span>
                  {m.count} found
                  <br />
                  {done ? `✓ ${prize?.name ?? 'Prize'}` : `${Math.max(0, m.count - found)} to go`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <Tabs label="Catalog categories" tabs={tabs} value={tab} onChange={setTab} />
      {tab !== 'sets' && <SearchBox value={query} onChange={setQuery} label="Search your discoveries" />}
      {tab === 'sets' ? (
        <SetList renderPieces={(p) => <ul className="pg-cat-grid">{p.pieces.map((item) => cell(item))}</ul>} />
      ) : shown.length === 0 && query.trim() ? (
        <p className="ti-empty">No discoveries match that yet.</p>
      ) : shown.length === 0 ? (
        <p className="ti-empty">The catalog pages are still blank. Every item you find will be recorded here!</p>
      ) : (
        <>
          <p className="sr-only" aria-live="polite">
            {tabFound} of {shown.length} discovered in this section
          </p>
          <ul className="pg-cat-grid">
            {page.map((item) => cell(item))}
          </ul>
          {more}
        </>
      )}
    </Panel>
  );
}
