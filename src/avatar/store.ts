/**
 * Avatar store: look + equipped outfit, persisted as the 'avatar' save slice. OWNER: avatar.
 */
import { create } from 'zustand';
import { bus } from '../core/events';
import { persistStore, registerSlice } from '../core/save';
import type { AvatarLook, EquippedOutfit, ItemDef, ItemId, OutfitSlot } from '../core/types';
import { getItem, STARTER_OUTFIT_IDS } from '../content';
import { ownsItem } from '../progression';
import { DEFAULT_LOOK, EMPTY_OUTFIT, isOutfitSlot, OUTFIT_SLOTS, sanitizeLook } from './looks';

export interface AvatarState {
  look: AvatarLook;
  equipped: EquippedOutfit;
  setLook: (patch: Partial<AvatarLook>) => void;
  /** Equip an owned outfit item into the slot named by its ItemDef. No-op if unknown, not an outfit or not owned. */
  equip: (itemId: ItemId) => void;
  unequip: (slot: OutfitSlot) => void;
}

/** The outfit slot an item goes into, or null if it is not a (valid) outfit item. */
export function slotOfItem(item: ItemDef | undefined): OutfitSlot | null {
  if (!item?.outfit) return null;
  return isOutfitSlot(item.outfit.slot) ? item.outfit.slot : null;
}

export function slotForItemId(itemId: ItemId): OutfitSlot | null {
  return slotOfItem(getItem(itemId));
}

/** Starter outfit, derived from content's STARTER_OUTFIT_IDS (only entries whose item really fits the slot). */
export function starterOutfit(): Partial<EquippedOutfit> {
  const out: Partial<EquippedOutfit> = {};
  for (const slot of OUTFIT_SLOTS) {
    const id = STARTER_OUTFIT_IDS[slot];
    if (id && slotForItemId(id) === slot) out[slot] = id;
  }
  return out;
}

export const STARTER_OUTFIT: Partial<EquippedOutfit> = { ...STARTER_OUTFIT_IDS };

function freshOutfit(): EquippedOutfit {
  return { ...EMPTY_OUTFIT, ...starterOutfit() };
}

/** Validate untrusted equipped data: each slot must hold an existing outfit item of that slot, else null. */
export function sanitizeEquipped(raw: unknown): EquippedOutfit {
  const out: EquippedOutfit = { ...EMPTY_OUTFIT };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  for (const slot of OUTFIT_SLOTS) {
    const v = r[slot];
    if (typeof v === 'string' && slotForItemId(v) === slot) out[slot] = v;
  }
  return out;
}

export const useAvatar = create<AvatarState>((set, get) => ({
  look: { ...DEFAULT_LOOK },
  equipped: { ...EMPTY_OUTFIT },
  setLook: (patch) => {
    const next = sanitizeLook(patch, get().look);
    const cur = get().look;
    const changed = (Object.keys(next) as (keyof AvatarLook)[]).some((k) => next[k] !== cur[k]);
    if (changed) set({ look: next });
  },
  equip: (itemId) => {
    const slot = slotForItemId(itemId);
    if (!slot) return;
    if (get().equipped[slot] === itemId) return;
    if (!ownsItem(itemId)) return;
    set({ equipped: { ...get().equipped, [slot]: itemId } });
    bus.emit('avatar:outfitChanged', { slot, itemId });
  },
  unequip: (slot) => {
    if (!isOutfitSlot(slot) || get().equipped[slot] === null) return;
    set({ equipped: { ...get().equipped, [slot]: null } });
    bus.emit('avatar:outfitChanged', { slot, itemId: null });
  }
}));

export function isEquipped(itemId: ItemId): boolean {
  const eq = useAvatar.getState().equipped;
  return OUTFIT_SLOTS.some((s) => eq[s] === itemId);
}

interface AvatarSave {
  look: AvatarLook;
  equipped: EquippedOutfit;
}

export function hydrateAvatar(data: unknown): void {
  const d = data && typeof data === 'object' ? (data as Partial<Record<keyof AvatarSave, unknown>>) : {};
  useAvatar.setState({ look: sanitizeLook(d.look, DEFAULT_LOOK), equipped: sanitizeEquipped(d.equipped) });
}

export function resetAvatar(): void {
  useAvatar.setState({ look: { ...DEFAULT_LOOK }, equipped: freshOutfit() });
}

registerSlice<AvatarSave>({
  key: 'avatar',
  version: 1,
  serialize: () => {
    const s = useAvatar.getState();
    return { look: s.look, equipped: s.equipped };
  },
  hydrate: (data) => hydrateAvatar(data),
  reset: resetAvatar,
  validate: (d) => !!d && typeof d === 'object'
});
persistStore(useAvatar, (s) => s.look);
persistStore(useAvatar, (s) => s.equipped);

let initialized = false;
/** Attach bus listeners (idempotent). */
export function initAvatar(): void {
  if (initialized) return;
  initialized = true;
  bus.on('save:loaded', ({ fresh }) => {
    if (!fresh) return;
    // Starter pieces are granted by progression on a fresh save; equip them without the ownership gate.
    const eq = { ...useAvatar.getState().equipped, ...starterOutfit() };
    useAvatar.setState({ equipped: eq });
  });
}
