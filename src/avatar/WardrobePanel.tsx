/**
 * Wardrobe: live preview on top; below it everything wearable by section (yours first, then what is still out there and
 * how to get it), dye pots for what is worn, the look editor and saved outfits. OWNER: avatar.
 */
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { inputState } from '../core/input';
import { Button, Panel, Tabs } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { WEAR_SLOTS, type EquippedOutfit, type ItemDef, type ItemId, type Rarity, type WearSlot } from '../core/types';
import { CONTENT, getItem } from '../content';
import { useProgress } from '../progression';
import { ColorPicker, isFaceTab, LookEditor, type LookTab } from './LookControls';
import { FABRIC_COLORS } from './looks';
import { OutfitIcon } from './OutfitIcon';
import { PreviewStage } from './PreviewStage';
import { useAvatar } from './store';
import { BodyThumb, ItemThumb } from './thumbs';
import { dyeParts, MAX_OUTFITS, OUTFIT_NAME_MAX, putOn, sameOutfit, wearSlotOf, type DyePart, type SavedOutfit } from './wear';
import './avatar.css';

type Section = 'hat' | 'top' | 'dress' | 'bottom' | 'shoes' | 'accessory';
type Tab = Section | 'look' | 'saved';

const SECTIONS: { id: Section; label: string; slots: readonly WearSlot[] }[] = [
  { id: 'hat', label: 'Hats', slots: ['hat'] },
  { id: 'top', label: 'Tops', slots: ['top'] },
  { id: 'dress', label: 'One-pieces', slots: ['dress'] },
  { id: 'bottom', label: 'Bottoms', slots: ['bottom'] },
  { id: 'shoes', label: 'Shoes', slots: ['shoes'] },
  { id: 'accessory', label: 'Accessories', slots: ['glasses', 'neck', 'back', 'held', 'accessory'] }
];
const TABS: { id: Tab; label: string }[] = [...SECTIONS, { id: 'look', label: 'Look' }, { id: 'saved', label: 'Outfits' }];

const SLOT_HEADING: Partial<Record<WearSlot, string>> = { glasses: 'Glasses', neck: 'Neck', back: 'Back', held: 'In hand', accessory: 'Trinkets' };
const RARITY_ORDER: Record<Rarity, number> = { legendary: 0, epic: 1, rare: 2, uncommon: 3, common: 4 };
const RARITY_LABEL: Record<Rarity, string> = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };
const FACE_SLOTS: readonly WearSlot[] = ['hat', 'glasses'];

const emptyGroups = (): Record<WearSlot, ItemDef[]> => Object.fromEntries(WEAR_SLOTS.map((s) => [s, []])) as unknown as Record<WearSlot, ItemDef[]>;

/** Owned wearables (inventory count > 0 or currently worn), grouped by wear slot and sorted rarest first. */
export function ownedOutfitsBySlot(inventory: Record<ItemId, number>, equipped: EquippedOutfit): Record<WearSlot, ItemDef[]> {
  const ids = new Set<ItemId>();
  for (const [id, n] of Object.entries(inventory)) if (n > 0) ids.add(id);
  for (const s of WEAR_SLOTS) {
    const id = equipped[s];
    if (id) ids.add(id);
  }
  const out = emptyGroups();
  for (const id of ids) {
    const item = getItem(id);
    const slot = wearSlotOf(item);
    if (item && slot) out[slot].push(item);
  }
  for (const s of WEAR_SLOTS) out[s].sort((a, b) => RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity] || a.name.localeCompare(b.name));
  return out;
}

/** Everything wearable that is not owned yet, easiest to get first. */
export function lockedOutfitsBySlot(all: readonly ItemDef[], owned: Record<WearSlot, ItemDef[]>): Record<WearSlot, ItemDef[]> {
  const have = new Set(WEAR_SLOTS.flatMap((s) => owned[s].map((i) => i.id)));
  const out = emptyGroups();
  for (const item of all) {
    const slot = wearSlotOf(item);
    if (slot && !have.has(item.id) && item.outfit?.style !== 'none') out[slot].push(item);
  }
  const rank = (i: ItemDef) => (i.sources.includes('shop') && i.price > 0 ? i.unlockStars * 1000 + i.price : 1e9);
  for (const s of WEAR_SLOTS) out[s].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  return out;
}

/** Short "how to get it" line for something not owned yet. */
export function howToGet(item: ItemDef, stars: number): string {
  if (item.sources.includes('shop') && item.price > 0) {
    if (stars < item.unlockStars) return `Shop at ${item.unlockStars}★`;
    const season = item.seasons?.length ? ` in ${item.seasons.join(' or ')}` : '';
    return `${item.price} coins${season}`;
  }
  if (item.sources.includes('blossom')) return 'Star Blossom reward';
  if (item.sources.includes('gift')) return 'A gift from a friend';
  if (item.sources.includes('level')) return 'Level-up reward';
  if (item.sources.includes('quest')) return 'Neighbor request';
  return 'Surprise reward';
}

function Picture({ item, dyes }: { item: ItemDef; dyes: Parameters<typeof ItemThumb>[0]['dyes'] }) {
  const o = item.outfit;
  if (!o) return null;
  return (
    <span className="wd-item__icon">
      <ItemThumb itemId={item.id} dyes={dyes} size={72} fallback={<OutfitIcon slot={o.slot} style={o.style} color={dyes?.[item.id]?.main ?? o.color} accent={dyes?.[item.id]?.accent ?? o.accent} pattern={o.pattern} size={48} />} />
    </span>
  );
}

function OwnedCard({ item, worn, onToggle }: { item: ItemDef; worn: boolean; onToggle: () => void }) {
  const dyes = useAvatar((s) => s.dyes);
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
      <Picture item={item} dyes={dyes} />
      <span className="wd-item__name">{item.name}</span>
      {worn && (
        <span className="wd-item__worn">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.5 6.5l2.2 2.2 4.8-5.2" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          On
        </span>
      )}
    </button>
  );
}

function LockedCard({ item, how, trying, onTry }: { item: ItemDef; how: string; trying: boolean; onTry: () => void }) {
  return (
    <button type="button" className={`wd-item wd-item--locked${trying ? ' is-trying' : ''}`} data-testid={`wardrobe-locked-${item.id}`} aria-pressed={trying} aria-label={`Try on ${item.name}. Not yours yet: ${how}`} title={item.description} onClick={onTry}>
      <Picture item={item} dyes={undefined} />
      <span className="wd-item__name">{item.name}</span>
      <span className="wd-item__how">{how}</span>
      <span className="wd-item__lock" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 14 14">
          <path d="M4.2 6V4.6a2.8 2.8 0 015.6 0V6" stroke="currentColor" strokeWidth="1.7" fill="none" />
          <rect x="2.6" y="6" width="8.8" height="6.2" rx="1.8" fill="currentColor" />
        </svg>
      </span>
    </button>
  );
}

/** Dye pots for the pieces worn in this section. */
function DyeBar({ items }: { items: ItemDef[] }) {
  const dyes = useAvatar((s) => s.dyes);
  const [pick, setPick] = useState<{ id: ItemId; part: DyePart } | null>(null);
  const parts = items.flatMap((item) => dyeParts(item).map((p) => ({ item, ...p })));
  if (parts.length === 0) return null;
  const cur = parts.find((p) => p.item.id === pick?.id && p.part === pick?.part) ?? parts[0];
  const own = cur.part === 'main' ? cur.item.outfit?.color : cur.item.outfit?.accent;
  const value = dyes[cur.item.id]?.[cur.part] ?? null;
  return (
    <section className="wd-dye" aria-label="Dye your clothes" data-testid="wardrobe-dye">
      <div className="wd-dye__parts" role="group" aria-label="What to dye">
        {parts.map((p) => {
          const on = p === cur;
          const color = dyes[p.item.id]?.[p.part] ?? (p.part === 'main' ? p.item.outfit?.color : p.item.outfit?.accent);
          return (
            <button key={`${p.item.id}-${p.part}`} type="button" className={`wd-chip${on ? ' is-on' : ''}`} aria-pressed={on} data-testid={`wardrobe-dye-part-${p.part}`} onClick={() => setPick({ id: p.item.id, part: p.part })}>
              <span className="wd-chip__dot" style={{ background: color }} aria-hidden="true" />
              {items.length > 1 ? `${p.item.name}: ${p.label}` : p.label}
            </button>
          );
        })}
      </div>
      <ColorPicker
        label={`Dye ${cur.item.name}: ${cur.label}`}
        palette={FABRIC_COLORS}
        value={value}
        none={{ label: 'As it came', color: own ?? '#ffffff' }}
        onChange={(c) => useAvatar.getState().dye(cur.item.id, { ...dyes[cur.item.id], [cur.part]: c ?? undefined })}
        testIdPrefix="wardrobe-dye"
        row
      />
    </section>
  );
}

function SavedOutfits() {
  const outfits = useAvatar((s) => s.outfits);
  const equipped = useAvatar((s) => s.equipped);
  const look = useAvatar((s) => s.look);
  const act = useAvatar.getState();
  const [confirm, setConfirm] = useState<string | null>(null);
  const full = outfits.length >= MAX_OUTFITS;
  return (
    <div role="tabpanel" aria-label="Outfits" className="wd-saved">
      <div className="wd-saved__head">
        <p>{outfits.length === 0 ? 'Save what you are wearing now and switch back to it with one tap.' : `${outfits.length} of ${MAX_OUTFITS} saved`}</p>
        <Button data-testid="outfit-save" disabled={full} onClick={() => act.saveOutfit()}>
          Save this outfit
        </Button>
      </div>
      <ul className="wd-saved__list">
        {outfits.map((o) => (
          <li key={o.id} className={`wd-outfit${sameOutfit(o.equipped, equipped) ? ' wd-outfit--on' : ''}`} data-testid="outfit-card">
            <button type="button" className="wd-outfit__pic" aria-label={`Wear ${o.name}`} data-testid="outfit-wear" onClick={() => act.wearOutfit(o.id)}>
              <BodyThumb look={look} equipped={o.equipped} dyes={o.dyes} size={104} />
            </button>
            <div className="wd-outfit__info">
              <OutfitName outfit={o} />
              <div className="wd-outfit__acts">
                <Button small onClick={() => act.wearOutfit(o.id)}>
                  Wear
                </Button>
                <Button small variant="secondary" aria-label={`Replace ${o.name} with what you are wearing`} onClick={() => act.overwriteOutfit(o.id)}>
                  Update
                </Button>
                <Button
                  small
                  variant={confirm === o.id ? 'danger' : 'ghost'}
                  aria-label={confirm === o.id ? `Really delete ${o.name}` : `Delete ${o.name}`}
                  data-testid="outfit-delete"
                  onClick={() => {
                    if (confirm === o.id) act.deleteOutfit(o.id);
                    setConfirm(confirm === o.id ? null : o.id);
                  }}
                  onBlur={() => setConfirm(null)}
                >
                  {confirm === o.id ? 'Sure?' : 'Delete'}
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function OutfitName({ outfit }: { outfit: SavedOutfit }) {
  const [draft, setDraft] = useState<string | null>(null);
  const done = () => {
    inputState.typing = false;
    if (draft !== null) useAvatar.getState().renameOutfit(outfit.id, draft);
    setDraft(null);
  };
  return (
    <input
      className="ti-input wd-outfit__name"
      aria-label="Outfit name"
      data-testid="outfit-name"
      maxLength={OUTFIT_NAME_MAX}
      value={draft ?? outfit.name}
      onFocus={() => {
        inputState.typing = true;
        setDraft(outfit.name);
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={done}
      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

export function WardrobePanel() {
  const [tab, setTab] = useState<Tab>('hat');
  const [lookTab, setLookTab] = useState<LookTab>('body');
  const [face, setFace] = useState(false);
  const [turn, setTurn] = useState(0);
  const [trying, setTrying] = useState<ItemId | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const inventory = useProgress((s) => s.inventory);
  const stars = useProgress((s) => s.stars);
  const equipped = useAvatar((s) => s.equipped);
  const owned = useMemo(() => ownedOutfitsBySlot(inventory, equipped), [inventory, equipped]);
  const locked = useMemo(() => lockedOutfitsBySlot(CONTENT.items, owned), [owned]);
  const wardrobe = useMemo(() => WEAR_SLOTS.flatMap((s) => owned[s].map((i) => i.id)), [owned]);

  const tryItem = trying ? getItem(trying) : undefined;
  const trySlot = wearSlotOf(tryItem);
  const shown = trying && trySlot ? putOn(equipped, trySlot, trying) : undefined;

  /** Point the camera at what is being changed. */
  const aim = (slot: WearSlot) => {
    setFace(FACE_SLOTS.includes(slot));
    setTurn(slot === 'back' ? Math.PI : 0);
  };
  const toggle = (item: ItemDef, slot: WearSlot) => {
    setTrying(null);
    aim(slot);
    const st = useAvatar.getState();
    if (st.equipped[slot] === item.id) st.unequip(slot);
    else st.equip(item.id);
    // Juice plays the 'equip' sound on avatar:outfitChanged; no extra ui:sfx here.
  };
  const go = (t: Tab) => {
    setTab(t);
    setTrying(null);
    setTurn(0);
    setFace(t === 'hat' || (t === 'look' && isFaceTab(lookTab)));
    list.current?.scrollTo?.({ top: 0 });
  };

  const section = SECTIONS.find((s) => s.id === tab);
  const worn = section ? section.slots.flatMap((s) => (equipped[s] ? [getItem(equipped[s] as ItemId)] : [])).filter((i): i is ItemDef => !!i) : [];
  const ownedCount = section ? section.slots.reduce((n, s) => n + owned[s].length, 0) : 0;
  const lockedCount = section ? section.slots.reduce((n, s) => n + locked[s].length, 0) : 0;

  return (
    <Panel title="Wardrobe" testId="wardrobe-panel" className="wd-panel">
      <div className="wd-stage">
        <PreviewStage face={face} onFace={setFace} wardrobe={wardrobe} equipped={shown} turn={turn} />
      </div>
      <Tabs label="Wardrobe sections" tabs={TABS} value={tab} onChange={go} />
      <div className="wd-scroll" ref={list}>
        {tab === 'look' && (
          <div role="tabpanel" aria-label="Look">
            <LookEditor
              withName
              tab={lookTab}
              onTab={(t) => {
                setLookTab(t);
                setFace(isFaceTab(t));
              }}
            />
          </div>
        )}
        {tab === 'saved' && <SavedOutfits />}
        {section && (
          <div role="tabpanel" aria-label={section.label}>
            <DyeBar items={worn} />
            {ownedCount === 0 ? (
              <p className="wd-empty">
                No {section.label.toLowerCase()} yet. Finish your real tasks to earn coins for the shop; surprises can drop when you check things off, too.
              </p>
            ) : (
              section.slots.map((slot) =>
                owned[slot].length === 0 ? null : (
                  <div key={slot}>
                    {section.slots.length > 1 && <h3 className="wd-h">{SLOT_HEADING[slot]}</h3>}
                    <ul className="wd-grid" aria-label={`Your ${(SLOT_HEADING[slot] ?? section.label).toLowerCase()}`}>
                      {owned[slot].map((item) => (
                        <li key={item.id}>
                          <OwnedCard item={item} worn={equipped[slot] === item.id} onToggle={() => toggle(item, slot)} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              )
            )}
            {lockedCount > 0 && (
              <>
                <h3 className="wd-h wd-h--locked">
                  Not yours yet <span>{lockedCount} to find. Tap to try on.</span>
                </h3>
                {section.slots.map((slot) =>
                  locked[slot].length === 0 ? null : (
                    <div key={slot}>
                      {section.slots.length > 1 && <h4 className="wd-h wd-h--sub">{SLOT_HEADING[slot]}</h4>}
                      <ul className="wd-grid" aria-label={`${SLOT_HEADING[slot] ?? section.label} to find`}>
                        {locked[slot].map((item) => (
                          <li key={item.id}>
                            <LockedCard
                              item={item}
                              how={howToGet(item, stars)}
                              trying={trying === item.id}
                              onTry={() => {
                                aim(slot);
                                setTrying(trying === item.id ? null : item.id);
                              }}
                            />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                )}
              </>
            )}
          </div>
        )}
      </div>
      {tryItem && (
        <div className="wd-try" role="status" data-testid="wardrobe-trying">
          <span>
            Trying on <strong>{tryItem.name}</strong>
            <br />
            {howToGet(tryItem, stars)}
          </span>
          {tryItem.sources.includes('shop') && tryItem.price > 0 && stars >= tryItem.unlockStars && (
            <Button small variant="lemon" onClick={() => useUI.getState().openPanel('shop')}>
              Shop
            </Button>
          )}
          <Button small variant="secondary" onClick={() => setTrying(null)}>
            Stop
          </Button>
        </div>
      )}
    </Panel>
  );
}
