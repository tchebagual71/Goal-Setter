/** Shop panel: daily picks, furniture, outfits, tools and seasonal stock. */
import { useEffect, useMemo, useState } from 'react';
import { hashString } from '../core/rng';
import { todayKey } from '../core/time';
import type { ItemDef, ToolKind } from '../core/types';
import { Button, CoinIcon, Panel, StarIcon, Tabs } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { allItems, isPlaceable, isTool, progressionContent, toolKindOfItem } from './content-source';
import { KindChips, matchesSearch, ofKind, ofWear, PinButton, SearchBox, SetLabel, SetList, usePaged, WearChips, WishStrip, type KindFilter, type WearFilter } from './browse';
import { ItemIcon } from './ItemIcon';
import { isShopItem, sellableItems } from './shop-logic';
import { buyBlocker, currentSeason, isToolUnlocked, shopStock, useProgress } from './store';
import { SHOP_TIER_COSTS, TOOL_NAMES, TOOL_UNLOCK_COSTS } from './unlocks';
import { useWorld } from '../world';
import './progression.css';

type ShopTab = 'picks' | 'furniture' | 'sets' | 'outfits' | 'tools' | 'seasonal';
const TABS: { id: ShopTab; label: string }[] = [
  { id: 'picks', label: "Today's Picks" },
  { id: 'furniture', label: 'Furniture' },
  { id: 'sets', label: 'Sets' },
  { id: 'outfits', label: 'Outfits' },
  { id: 'tools', label: 'Tools' },
  { id: 'seasonal', label: 'Seasonal' }
];

const KEEPER_NAME = 'Juniper';
const KEEPER_LINES = [
  "Welcome in! Every coin here was earned by getting real things done. That's my favorite kind of coin.",
  'Fresh stock rolled in with the morning tide. Take your time, browse as long as you like!',
  "Treat yourself! You've been ticking things off like a champ.",
  'Psst, today’s picks change every day. Come back tomorrow for a whole new shelf!',
  'Every finished task makes the isles a little cozier. What will you bring home today?'
];

function KeeperFace() {
  return (
    <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true" className="pg-keeper__face">
      <circle cx="26" cy="28" r="20" fill="#f6d8a8" />
      <ellipse cx="13" cy="12" rx="6" ry="9" fill="#e9b97a" transform="rotate(-18 13 12)" />
      <ellipse cx="39" cy="12" rx="6" ry="9" fill="#e9b97a" transform="rotate(18 39 12)" />
      <circle cx="19" cy="27" r="2.6" fill="#4a3f35" />
      <circle cx="33" cy="27" r="2.6" fill="#4a3f35" />
      <ellipse cx="14" cy="33" rx="3.5" ry="2.2" fill="#f7a8c4" opacity="0.7" />
      <ellipse cx="38" cy="33" rx="3.5" ry="2.2" fill="#f7a8c4" opacity="0.7" />
      <path d="M22 33q4 4 8 0" stroke="#4a3f35" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M10 44q16 10 32 0v8H10z" fill="#8fd3c7" />
    </svg>
  );
}

function ShopCard({ item, isNew = false }: { item: ItemDef; isNew?: boolean }) {
  const buy = useProgress((s) => s.buy);
  const coins = useProgress((s) => s.coins);
  const stars = useProgress((s) => s.stars);
  const claimed = useProgress((s) => s.claimedUnlocks);
  const count = useProgress((s) => s.inventory[item.id] ?? 0);
  const placedCount = useProgress((s) => s.placed.filter((p) => p.itemId === item.id).length);
  const blocker = useMemo(() => buyBlocker(item.id), [item.id, coins, stars, claimed, count]);
  const owned = count + placedCount;
  const rarityCls = item.rarity === 'rare' || item.rarity === 'epic' || item.rarity === 'legendary' ? ` pg-card--${item.rarity}` : '';
  return (
    <li className={`pg-card${rarityCls}`}>
      <div className="pg-card__top">
        <ItemIcon itemId={item.id} size={56} />
        <div>
          <p className="pg-card__name">{item.name}</p>
          <span className={`pg-rarity pg-rarity--${item.rarity}`}>{item.rarity}</span>
          {isNew && <span className="pg-new">New</span>}
          <SetLabel itemId={item.id} />
          {owned > 0 && isPlaceable(item) && <div className="pg-owned">Owned ×{owned}</div>}
        </div>
      </div>
      <p className="pg-card__desc">{item.description}</p>
      <div className="pg-card__foot">
        <span className="pg-price" aria-label={`${item.price} coins`}>
          <CoinIcon size={16} />
          {item.price}
        </span>
        <PinButton item={item} />
        <Button
          small
          variant={blocker ? 'secondary' : 'primary'}
          sfx={null}
          data-testid={`shop-buy-${item.id}`}
          disabled={blocker !== null}
          aria-label={blocker ? `${item.name}: ${blocker}` : `Buy ${item.name} for ${item.price} coins`}
          onClick={() => buy(item.id)}
        >
          {blocker === 'Owned' ? 'Owned' : 'Buy'}
        </Button>
      </div>
      {blocker && blocker !== 'Owned' && <div className="pg-card__reason">{blocker}</div>}
    </li>
  );
}

function LockedToolCard({ kind, stars }: { kind: ToolKind; stars: number }) {
  const cost = TOOL_UNLOCK_COSTS[kind];
  const openPanel = useUI((s) => s.openPanel);
  const ready = stars >= cost;
  const itemId = progressionContent().toolItemIds[kind];
  return (
    <li className="pg-card">
      <div className="pg-card__top">
        <ItemIcon itemId={itemId} size={56} silhouette={!ready} />
        <div>
          <p className="pg-card__name">{TOOL_NAMES[kind]}</p>
          <span className="pg-node__cost">
            <StarIcon size={14} /> {cost}
          </span>
        </div>
      </div>
      <p className="pg-card__desc">{ready ? 'Ready to claim in the Star Tree!' : `Arrives at ${cost} stars. ${cost - stars} to go!`}</p>
      {ready && (
        <Button small variant="lemon" onClick={() => openPanel('starTree')}>
          Open Star Tree
        </Button>
      )}
    </li>
  );
}

export function ShopPanel() {
  const initialTab = useUI((s) => s.params.tab);
  const [tab, setTab] = useState<ShopTab>(TABS.some((t) => t.id === initialTab) ? (initialTab as ShopTab) : 'picks');
  const coins = useProgress((s) => s.coins);
  const stars = useProgress((s) => s.stars);
  const claimed = useProgress((s) => s.claimedUnlocks);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<KindFilter>('all');
  const [wear, setWear] = useState<WearFilter>('all');
  // What counted as seen when the shop opened, so "New" stays put while browsing and clears next time.
  const [seenStars] = useState(() => useProgress.getState().shopSeenStars ?? 0);
  useEffect(() => useProgress.getState().markShopSeen(), []);
  const isNew = (i: ItemDef) => i.unlockStars > seenStars && i.unlockStars <= stars;
  const island = useWorld((s) => s.currentIsland);
  const day = todayKey();
  const season = currentSeason();
  const items = allItems();

  const list = useMemo(() => {
    const sellable = sellableItems(items, stars, season);
    const byPrice = (a: ItemDef, b: ItemDef) => a.price - b.price || a.name.localeCompare(b.name);
    switch (tab) {
      case 'picks':
        return shopStock(day, island);
      case 'furniture':
        return sellable.filter((i) => isPlaceable(i) && i.category !== 'collectible' && !i.seasons?.length).sort(byPrice);
      case 'outfits':
        return sellable.filter((i) => !!i.outfit && !i.seasons?.length).sort(byPrice);
      case 'seasonal':
        return sellable.filter((i) => !!i.seasons?.length).sort(byPrice);
      case 'tools':
        return items.filter((i) => isTool(i) && isShopItem(i) && (() => {
          const k = toolKindOfItem(i.id);
          return !!k && claimed.includes(`tool:${k}`);
        })()).sort(byPrice);
      default:
        return [];
    }
    // `claimed` invalidates the tools tab after a Star Tree claim.
  }, [tab, items, stars, season, day, claimed, island]);
  const searchable = tab === 'furniture' || tab === 'outfits';
  const filtered = searchable ? list.filter((i) => matchesSearch(i, query) && (tab === 'furniture' ? ofKind(i, kind) : ofWear(i, wear))) : list;
  const { shown, more } = usePaged(filtered, `${tab}|${query}|${kind}|${wear}`);

  const lockedTools = tab === 'tools' ? (Object.keys(TOOL_UNLOCK_COSTS) as ToolKind[]).filter((k) => !isToolUnlocked(k)).sort((a, b) => TOOL_UNLOCK_COSTS[a] - TOOL_UNLOCK_COSTS[b]) : [];
  const nextTier = SHOP_TIER_COSTS.find((c) => c > stars);
  const upcoming = nextTier !== undefined ? items.filter((i) => isShopItem(i) && !isTool(i) && i.unlockStars > stars && i.unlockStars <= nextTier).length : 0;
  const line = KEEPER_LINES[hashString(day) % KEEPER_LINES.length];

  return (
    <Panel
      title="Shop"
      testId="shop-panel"
      headerExtra={
        <span className="pg-wallet" data-testid="shop-coins" aria-label={`${coins} coins`}>
          <CoinIcon /> {coins}
        </span>
      }
    >
      <div className="pg-keeper">
        <KeeperFace />
        <p className="pg-keeper__text">
          <span className="pg-keeper__name">{KEEPER_NAME}, stall keeper</span>
          {line}
        </p>
      </div>
      <WishStrip />
      <Tabs label="Shop sections" tabs={TABS} value={tab} onChange={setTab} />
      {searchable && <SearchBox value={query} onChange={setQuery} label={tab === 'outfits' ? 'Search outfits' : 'Search furniture'} />}
      {tab === 'furniture' && <KindChips items={list} value={kind} onChange={setKind} />}
      {tab === 'outfits' && <WearChips items={list} value={wear} onChange={setWear} />}
      {tab === 'sets' ? (
        <SetList
          renderPieces={(p) => (
            <ul className="pg-grid" aria-label={`${p.set.name} pieces`}>
              {p.pieces.map((item) => (
                <ShopCard key={item.id} item={item} isNew={isNew(item)} />
              ))}
            </ul>
          )}
        />
      ) : shown.length > 0 || lockedTools.length > 0 ? (
        <>
        <ul className="pg-grid" aria-label={TABS.find((t) => t.id === tab)?.label}>
          {shown.map((item) => (
            <ShopCard key={item.id} item={item} isNew={isNew(item)} />
          ))}
          {lockedTools.map((k) => (
            <LockedToolCard key={k} kind={k} stars={stars} />
          ))}
        </ul>
        {more}
        </>
      ) : searchable && list.length > 0 ? (
        <p className="ti-empty">Nothing on the shelf matches that. Try another word or kind!</p>
      ) : (
        <p className="ti-empty">
          {tab === 'seasonal' ? `Nothing seasonal on the shelf this ${season}. Check back when the weather turns!` : 'The shelves are being restocked. Finish a task and pop back soon!'}
        </p>
      )}
      {nextTier !== undefined && (
        <div className="pg-teaser" data-testid="shop-teaser">
          <StarIcon size={22} />
          <span>
            More at {nextTier} ★{upcoming > 0 ? ` — ${upcoming} new item${upcoming === 1 ? '' : 's'} waiting` : ''}. You have {stars} ★.
          </span>
        </div>
      )}
    </Panel>
  );
}
