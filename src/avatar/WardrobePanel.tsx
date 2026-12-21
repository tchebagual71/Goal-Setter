/**
 * Wardrobe panel: owned outfit items by slot with live preview, tap to wear/take off, plus a Look tab.
 * OWNER: avatar.
 */
import { useMemo, useState } from 'react';
import { Panel, Tabs } from '../core/ui/kit';
import type { EquippedOutfit, ItemDef, ItemId, OutfitSlot, Rarity } from '../core/types';
import { getItem } from '../content';
import { useProgress } from '../progression';
import { AvatarPreview } from './AvatarPreview';
import { LookPickers, NameField } from './LookControls';
import { OUTFIT_SLOTS, SLOT_LABELS } from './looks';
import { OutfitIcon } from './OutfitIcon';
import { useAvatar } from './store';
import './avatar.css';

type Tab = OutfitSlot | 'look';

const RARITY_ORDER: Record<Rarity, number> = { legendary: 0, epic: 1, rare: 2, uncommon: 3, common: 4 };
const RARITY_LABEL: Record<Rarity, string> = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };

/** Owned outfit items (inventory count > 0 or currently worn), grouped by slot and sorted rarest first. */
export function ownedOutfitsBySlot(inventory: Record<ItemId, number>, equipped: EquippedOutfit): Record<OutfitSlot, ItemDef[]> {
  const ids = new Set<ItemId>();
  for (const [id, n] of Object.entries(inventory)) if (n > 0) ids.add(id);
  for (const s of OUTFIT_SLOTS) {
    const id = equipped[s];
    if (id) ids.add(id);
  }
  const out: Record<OutfitSlot, ItemDef[]> = { hat: [], top: [], bottom: [], shoes: [], accessory: [] };
  for (const id of ids) {
    const item = getItem(id);
    const slot = item?.outfit?.slot;
    if (item && slot && slot in out) out[slot].push(item);
  }
  for (const s of OUTFIT_SLOTS) out[s].sort((a, b) => RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity] || a.name.localeCompare(b.name));
  return out;
}

function ItemCard({ item, worn, onToggle }: { item: ItemDef; worn: boolean; onToggle: () => void }) {
  const o = item.outfit;
  if (!o) return null;
  return (
    <button
      type="button"
      className={`wd-item${worn ? ' wd-item--worn' : ''}`}
      style={{ borderColor: `var(--rarity-${item.rarity})` }}
      data-testid={`wardrobe-item-${item.id}`}
      aria-pressed={worn}
      aria-label={`${worn ? 'Take off' : 'Wear'} ${item.name}, ${RARITY_LABEL[item.rarity]}`}
      title={item.description}
      onClick={onToggle}
    >
      <span className="wd-item__icon">
        <OutfitIcon slot={o.slot} style={o.style} color={o.color} accent={o.accent} pattern={o.pattern} size={52} />
      </span>
      <span className="wd-item__name">{item.name}</span>
      <span className="wd-item__rarity" style={{ color: `var(--rarity-${item.rarity})` }}>
        {RARITY_LABEL[item.rarity]}
      </span>
      {worn && (
        <span className="wd-item__worn">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.5 6.5l2.2 2.2 4.8-5.2" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Wearing
        </span>
      )}
    </button>
  );
}

export function WardrobePanel() {
  const [tab, setTab] = useState<Tab>('hat');
  const inventory = useProgress((s) => s.inventory);
  const equipped = useAvatar((s) => s.equipped);
  const name = useAvatar((s) => s.look.name);
  const owned = useMemo(() => ownedOutfitsBySlot(inventory, equipped), [inventory, equipped]);

  const toggle = (item: ItemDef) => {
    const slot = item.outfit?.slot;
    if (!slot) return;
    const st = useAvatar.getState();
    if (st.equipped[slot] === item.id) st.unequip(slot);
    else st.equip(item.id);
    // Juice plays the 'equip' sound on avatar:outfitChanged; no extra ui:sfx here.
  };

  const tabs: { id: Tab; label: string }[] = [
    ...OUTFIT_SLOTS.map((s) => ({ id: s as Tab, label: SLOT_LABELS[s].many })),
    { id: 'look', label: 'Look' }
  ];
  const wornCount = OUTFIT_SLOTS.filter((s) => equipped[s]).length;

  return (
    <Panel title="Wardrobe" testId="wardrobe-panel" className="wd-panel">
      <div className="wd-top">
        <AvatarPreview size={150} />
        <div className="wd-top__info">
          <p className="wd-top__name">{name}</p>
          <p className="wd-top__sub">
            {wornCount === 0 ? 'Comfy basics' : `Wearing ${wornCount} ${wornCount === 1 ? 'piece' : 'pieces'}`}
          </p>
          <p className="wd-top__tip">Tap an item to wear it. Tap again to take it off.</p>
        </div>
      </div>
      <Tabs label="Wardrobe sections" tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'look' ? (
        <div className="wd-look" role="tabpanel" aria-label="Look">
          <NameField />
          <LookPickers />
        </div>
      ) : (
        <div role="tabpanel" aria-label={SLOT_LABELS[tab].many}>
          {owned[tab].length === 0 ? (
            <div className="ti-empty wd-empty">
              <OutfitIcon slot={tab} style={tab === 'hat' ? 'strawHat' : tab === 'accessory' ? 'scarf' : tab === 'top' ? 'tee' : tab === 'bottom' ? 'shorts' : 'sneakers'} color="#e7d8bd" accent="#d6c4a3" size={64} />
              <p>No {SLOT_LABELS[tab].many.toLowerCase()} yet!</p>
              <p className="wd-empty__sub">Finish your real tasks to earn coins, then visit the shop. Rare outfits can also drop as surprise rewards when you check things off.</p>
            </div>
          ) : (
            <ul className="wd-grid" aria-label={`Your ${SLOT_LABELS[tab].many.toLowerCase()}`}>
              {owned[tab].map((item) => (
                <li key={item.id}>
                  <ItemCard item={item} worn={equipped[tab] === item.id} onToggle={() => toggle(item)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Panel>
  );
}
