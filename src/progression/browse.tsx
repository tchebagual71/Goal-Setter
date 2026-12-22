/** Shared browsing pieces for the shop, catalog and bag: search, kind filters, set cards, wishlist pins. */
import { useMemo, useState, type ReactNode } from 'react';
import { FURNISH_KINDS, type FurnishKind } from '../content/items/furnish';
import { wearSlotOf } from '../avatar';
import { WEAR_SLOTS, type ItemDef, type ItemId, type WearSlot } from '../core/types';
import { Button, CoinIcon } from '../core/ui/kit';
import { isPlaceable, itemById } from './content-source';
import { ItemIcon } from './ItemIcon';
import { pieceInfo } from './mount';
import { setNameOf, setProgressList, type SetGroup, type SetProgress } from './sets';
import { canWish, useProgress } from './store';

export const KIND_LABELS: Record<FurnishKind, string> = {
  seating: 'Seating',
  tables: 'Tables',
  beds: 'Beds',
  storage: 'Storage',
  rugs: 'Rugs',
  plants: 'Plants',
  lamps: 'Lamps',
  kitchen: 'Kitchen',
  bath: 'Bath',
  hobby: 'Hobbies',
  wall: 'Wall',
  garden: 'Garden',
  decor: 'Decor'
};
export type KindFilter = FurnishKind | 'all';

export const WEAR_LABELS: Record<WearSlot, string> = {
  hat: 'Headwear',
  top: 'Tops',
  dress: 'One-pieces',
  bottom: 'Bottoms',
  shoes: 'Shoes',
  glasses: 'Glasses',
  neck: 'Neck',
  back: 'Back',
  held: 'Held',
  accessory: 'Trinkets'
};
export type WearFilter = WearSlot | 'all';
export const ofWear = (item: ItemDef, wear: WearFilter): boolean => wear === 'all' || wearSlotOf(item) === wear;

export function matchesSearch(item: Pick<ItemDef, 'id' | 'name' | 'description' | 'category'>, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const text = `${item.name} ${item.description} ${item.category} ${setNameOf(item.id) ?? ''}`.toLowerCase();
  return words.every((w) => text.includes(w));
}

export const ofKind = (item: ItemDef, kind: KindFilter): boolean => kind === 'all' || (isPlaceable(item) && pieceInfo(item).kind === kind);

export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="pg-search">
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="7.5" cy="7.5" r="5" fill="none" stroke="currentColor" strokeWidth="2.2" />
        <path d="M11.5 11.5L16 16" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      <input type="search" value={value} placeholder={label} aria-label={label} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Chips<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div className="pg-kinds" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" className="pg-kind" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function KindChips({ items, value, onChange }: { items: readonly ItemDef[]; value: KindFilter; onChange: (k: KindFilter) => void }) {
  const kinds = useMemo(() => {
    const present = new Set(items.filter(isPlaceable).map((i) => pieceInfo(i).kind));
    return FURNISH_KINDS.filter((k) => present.has(k));
  }, [items]);
  if (kinds.length < 2) return <></>;
  return <Chips<KindFilter> label="Kind of piece" options={[{ id: 'all', label: 'All' }, ...kinds.map((id) => ({ id, label: KIND_LABELS[id] }))]} value={value} onChange={onChange} />;
}

/** Where clothes are worn, like the wardrobe's own shelves. */
export function WearChips({ items, value, onChange }: { items: readonly ItemDef[]; value: WearFilter; onChange: (k: WearFilter) => void }) {
  const slots = useMemo(() => {
    const present = new Set(items.map((i) => wearSlotOf(i)));
    return WEAR_SLOTS.filter((s) => present.has(s));
  }, [items]);
  if (slots.length < 2) return <></>;
  return <Chips<WearFilter> label="Where it is worn" options={[{ id: 'all', label: 'All' }, ...slots.map((id) => ({ id, label: WEAR_LABELS[id] }))]} value={value} onChange={onChange} />;
}

/** Which matching set a piece belongs to. */
export function SetLabel({ itemId }: { itemId: ItemId }) {
  const name = setNameOf(itemId);
  return name ? <div className="pg-setname">{name} set</div> : <></>;
}

const PAGE = 48;
/** Long lists load in pages so opening a shelf stays quick on a phone. */
export function usePaged<T>(list: readonly T[], resetKey: string): { shown: readonly T[]; more: ReactNode } {
  const [state, setState] = useState({ key: resetKey, count: PAGE });
  const count = state.key === resetKey ? state.count : PAGE;
  const left = list.length - count;
  return {
    shown: left > 0 ? list.slice(0, count) : list,
    more:
      left > 0 ? (
        <div className="pg-more">
          <Button variant="secondary" onClick={() => setState({ key: resetKey, count: count + PAGE })}>
            Show {Math.min(PAGE, left)} more
          </Button>
        </div>
      ) : null
  };
}

export function PinButton({ item }: { item: ItemDef }) {
  const pinned = useProgress((s) => !!s.wishlist?.includes(item.id));
  const toggleWish = useProgress((s) => s.toggleWish);
  if (!pinned && !canWish(item.id)) return <></>;
  return (
    <button
      type="button"
      className="pg-pin"
      data-testid={`wish-${item.id}`}
      aria-pressed={pinned}
      aria-label={pinned ? `Stop saving for ${item.name}` : `Save up for ${item.name}`}
      title={pinned ? 'Saving for this' : 'Save up for this'}
      onClick={() => toggleWish(item.id)}
    >
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <path d="M11 18.5S3 13.6 3 8.2A4.2 4.2 0 0111 6.3a4.2 4.2 0 018 1.9c0 5.4-8 10.3-8 10.3z" fill={pinned ? '#f28ba8' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

/** "Saving for": the pinned pieces with how many coins each still needs. */
export function WishStrip() {
  const wishlist = useProgress((s) => s.wishlist);
  const coins = useProgress((s) => s.coins);
  const stars = useProgress((s) => s.stars);
  const focusWish = useProgress((s) => s.focusWish);
  const items = useProgress((s) => s.wishlist?.length ?? 0) > 0 ? wishItems(wishlist ?? []) : [];
  if (items.length === 0) return <></>;
  return (
    <div className="pg-wish" data-testid="wish-strip">
      <p className="pg-wish__title">Saving for</p>
      <ul className="pg-wish__list" aria-label="Things you are saving for">
        {items.map((item, i) => {
          const need = item.price - coins;
          const locked = item.unlockStars - stars;
          const text = locked > 0 ? `${locked} ★ to go` : need > 0 ? `${need} coins to go` : 'You can get this now!';
          return (
            <li key={item.id}>
              <button type="button" className="pg-wish__item" aria-pressed={i === 0} aria-label={`${item.name}: ${text}${i === 0 ? '. Your current goal' : '. Make it your current goal'}`} onClick={() => focusWish(item.id)}>
                <ItemIcon itemId={item.id} size={40} />
                <span>
                  <strong>{item.name}</strong>
                  <span className="pg-wish__need">{text}</span>
                  <span className="pg-bar pg-bar--thin">
                    <span className="pg-bar__fill" style={{ width: `${Math.round(Math.min(1, coins / Math.max(1, item.price)) * 100)}%` }} />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function wishItems(ids: readonly ItemId[]): ItemDef[] {
  return ids.map((id) => itemById(id)).filter((i): i is ItemDef => !!i);
}

const GROUPS: readonly { id: SetGroup; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'clothes', label: 'Clothes' }
];

/** Every matching set with its progress; open one to see its pieces. */
export function SetList({ renderPieces }: { renderPieces: (p: SetProgress) => ReactNode }) {
  const discovered = useProgress((s) => s.discovered);
  const claimed = useProgress((s) => s.setsClaimed);
  const [open, setOpen] = useState<string | null>(null);
  const [group, setGroup] = useState<SetGroup>('home');
  const all = useMemo(() => setProgressList(discovered), [discovered]);
  if (all.length === 0) return <p className="ti-empty">New sets are still on the boat. Check back soon!</p>;
  const groups = GROUPS.filter((g) => all.some((p) => p.set.group === g.id));
  const current = groups.some((g) => g.id === group) ? group : groups[0].id;
  const sets = all.filter((p) => p.set.group === current);
  return (
    <>
    {groups.length > 1 && <Chips<SetGroup> label="Kind of set" options={groups} value={current} onChange={setGroup} />}
    <ul className="pg-sets">
      {sets.map((p) => {
        const isOpen = open === p.set.id;
        const pct = Math.round((p.found / p.pieces.length) * 100);
        const done = p.complete || !!claimed?.includes(p.set.id);
        return (
          <li key={p.set.id} className={`pg-set${done ? ' pg-set--done' : ''}`} data-testid={`set-${p.set.id}`}>
            <button type="button" className="pg-set__head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.set.id)}>
              <span className="pg-set__icons" aria-hidden="true">
                {p.pieces.slice(0, 3).map((i) => (
                  <ItemIcon key={i.id} itemId={i.id} size={40} />
                ))}
              </span>
              <span className="pg-set__text">
                <strong>{p.set.name}</strong>
                <span>{p.set.blurb}</span>
                {p.set.season && <span>Sold in {p.set.season} only.</span>}
              </span>
              <span className="pg-set__count">
                {p.found}/{p.pieces.length}
              </span>
            </button>
            <div className="pg-bar" role="progressbar" aria-label={`${p.set.name} set`} aria-valuemin={0} aria-valuemax={p.pieces.length} aria-valuenow={p.found}>
              <div className="pg-bar__fill" style={{ width: `${pct}%` }} />
            </div>
            <p className="pg-set__reward">
              {done ? (
                'Complete! Thank you gift received.'
              ) : (
                <>
                  Find every piece for a <CoinIcon size={16} /> {p.reward} thank-you.
                </>
              )}
            </p>
            {isOpen && renderPieces(p)}
          </li>
        );
      })}
    </ul>
    </>
  );
}
