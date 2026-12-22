/**
 * Avatar store: look, worn items, dyes and saved outfits, persisted as the 'avatar' save slice (v2). OWNER: avatar.
 * Undo history lives in memory only.
 */
import { create } from 'zustand';
import { bus } from '../core/events';
import { persistStore, registerSlice } from '../core/save';
import { WEAR_SLOTS, type AvatarLook, type EquippedOutfit, type ItemDef, type ItemDye, type ItemId, type WearSlot } from '../core/types';
import { getItem, STARTER_OUTFIT_IDS } from '../content';
import { ownsItem } from '../progression';
import { DEFAULT_LOOK, EMPTY_OUTFIT, isWearSlot, randomLook, sanitizeLook } from './looks';
import { cleanOutfitName, dyesFor, MAX_OUTFITS, putOn, sameOutfit, sanitizeDye, sanitizeDyes, sanitizeEquipped, sanitizeOutfits, wearSlotOf, type Dyes, type SavedOutfit } from './wear';

/** What one undo step restores. */
export interface AvatarSnapshot {
  look: AvatarLook;
  equipped: EquippedOutfit;
  dyes: Dyes;
}

export interface AvatarState extends AvatarSnapshot {
  outfits: SavedOutfit[];
  /** Earlier states, newest last (session only). */
  history: AvatarSnapshot[];
  setLook: (patch: Partial<AvatarLook>) => void;
  /** Wear an owned item in its slot. No-op if unknown, not wearable or not owned. */
  equip: (itemId: ItemId) => void;
  unequip: (slot: WearSlot) => void;
  /** Recolour an owned item; null (or its original colours) goes back to how it came. */
  dye: (itemId: ItemId, dye: ItemDye | null) => void;
  /** A surprise look, plus an outfit when given the items to pick from (owned ones). One undo step. */
  randomize: (wardrobe?: readonly ItemId[]) => void;
  undo: () => void;
  /** Keep the current clothes (and dyes) under a name; returns false when every slot is taken. */
  saveOutfit: (name?: string) => boolean;
  /** Put the current clothes into an existing saved outfit. */
  overwriteOutfit: (id: string) => void;
  renameOutfit: (id: string, name: string) => void;
  /** Put a saved outfit on; pieces that are no longer owned are left out. */
  wearOutfit: (id: string) => void;
  deleteOutfit: (id: string) => void;
}

const HISTORY = 30;
/** Changes to the same thing within this time are one undo step (dragging a colour picker, typing). */
const COALESCE_MS = 700;

/** The slot an item is worn in, or null if it is not wearable. */
export function slotOfItem(item: ItemDef | undefined): WearSlot | null {
  return wearSlotOf(item);
}

export function slotForItemId(itemId: ItemId): WearSlot | null {
  return wearSlotOf(getItem(itemId));
}

/** Starter outfit from content's STARTER_OUTFIT_IDS (only entries that are really wearable). */
export function starterOutfit(): Partial<EquippedOutfit> {
  const out: Partial<EquippedOutfit> = {};
  for (const [key, id] of Object.entries(STARTER_OUTFIT_IDS)) {
    const item = id ? getItem(id) : undefined;
    const slot = wearSlotOf(item);
    if (id && slot && (key === slot || key === item?.outfit?.slot)) out[slot] = id;
  }
  return out;
}

export const STARTER_OUTFIT: Partial<Record<string, ItemId | null>> = { ...STARTER_OUTFIT_IDS };

const freshOutfit = (): EquippedOutfit => ({ ...EMPTY_OUTFIT, ...starterOutfit() });

let lastKey = '';
let lastAt = 0;

export const useAvatar = create<AvatarState>((set, get) => {
  /** Remember the state before a change. `key` names what is changing, so quick repeats merge. */
  const remember = (key: string): Pick<AvatarState, 'history'> => {
    const { look, equipped, dyes, history } = get();
    const now = Date.now();
    const same = key === lastKey && now - lastAt < COALESCE_MS && history.length > 0;
    lastKey = key;
    lastAt = now;
    return { history: same ? history : [...history.slice(-(HISTORY - 1)), { look, equipped, dyes }] };
  };
  /** Announce every slot that changed (sounds, sparkles). */
  const announce = (before: EquippedOutfit, after: EquippedOutfit, main?: WearSlot): void => {
    const slots = main ? [main] : WEAR_SLOTS.filter((s) => before[s] !== after[s]).slice(0, 1);
    for (const slot of slots) bus.emit('avatar:outfitChanged', { slot, itemId: after[slot] });
  };

  return {
    look: { ...DEFAULT_LOOK },
    equipped: { ...EMPTY_OUTFIT },
    dyes: {},
    outfits: [],
    history: [],

    setLook: (patch) => {
      const cur = get().look;
      const next = sanitizeLook(patch, cur);
      const changed = (Object.keys(next) as (keyof AvatarLook)[]).filter((k) => next[k] !== cur[k]);
      if (changed.length === 0) return;
      // Typing a name is not a look change worth undoing.
      const nameOnly = changed.length === 1 && changed[0] === 'name';
      set({ ...(nameOnly ? null : remember(`look:${changed.join()}`)), look: next });
    },

    equip: (itemId) => {
      const slot = slotForItemId(itemId);
      const { equipped } = get();
      if (!slot || equipped[slot] === itemId || !ownsItem(itemId)) return;
      const next = putOn(equipped, slot, itemId);
      set({ ...remember(`equip:${itemId}`), equipped: next });
      announce(equipped, next, slot);
    },

    unequip: (slot) => {
      const { equipped } = get();
      if (!isWearSlot(slot) || equipped[slot] === null) return;
      const next = putOn(equipped, slot, null);
      set({ ...remember(`unequip:${slot}`), equipped: next });
      announce(equipped, next, slot);
    },

    dye: (itemId, dye) => {
      const item = getItem(itemId);
      if (!item?.outfit || !ownsItem(itemId)) return;
      const { dyes } = get();
      const clean = dye ? sanitizeDye(item, dye) : null;
      const cur = dyes[itemId];
      if ((cur?.main ?? '') === (clean?.main ?? '') && (cur?.accent ?? '') === (clean?.accent ?? '')) return;
      const next = { ...dyes };
      if (clean) next[itemId] = clean;
      else delete next[itemId];
      set({ ...remember(`dye:${itemId}`), dyes: next });
    },

    randomize: (wardrobe) => {
      const s = get();
      let equipped = s.equipped;
      if (wardrobe) {
        const bySlot = new Map<WearSlot, ItemId[]>();
        for (const id of wardrobe) {
          const slot = slotForItemId(id);
          if (slot && ownsItem(id)) bySlot.set(slot, [...(bySlot.get(slot) ?? []), id]);
        }
        const pick = (slot: WearSlot, chance = 1): ItemId | null => {
          const list = bySlot.get(slot) ?? [];
          return list.length && Math.random() < chance ? list[Math.floor(Math.random() * list.length)] : null;
        };
        equipped = { ...EMPTY_OUTFIT };
        for (const slot of WEAR_SLOTS) if (slot !== 'dress') equipped[slot] = pick(slot, slot === 'top' || slot === 'bottom' || slot === 'shoes' ? 1 : 0.4);
        const dress = pick('dress', equipped.top ? 0.35 : 1);
        if (dress) equipped = putOn(equipped, 'dress', dress);
      }
      set({ ...remember(`random:${Math.random()}`), look: randomLook(s.look), equipped });
      announce(s.equipped, equipped);
    },

    undo: () => {
      const { history, look, equipped } = get();
      const prev = history[history.length - 1];
      if (!prev) return;
      lastKey = '';
      // The name is not part of undo.
      set({ look: { ...prev.look, name: look.name }, equipped: prev.equipped, dyes: prev.dyes, history: history.slice(0, -1) });
      announce(equipped, prev.equipped);
    },

    saveOutfit: (name) => {
      const { outfits, equipped, dyes } = get();
      if (outfits.length >= MAX_OUTFITS) return false;
      let n = outfits.length + 1;
      while (outfits.some((o) => o.name === `Outfit ${n}`)) n++;
      let k = 1;
      while (outfits.some((o) => o.id === `o${k}`)) k++;
      const id = `o${k}`;
      set({ outfits: [...outfits, { id, name: cleanOutfitName(name, `Outfit ${n}`), equipped, dyes: dyesFor(equipped, dyes) }] });
      return true;
    },

    overwriteOutfit: (id) => {
      const { outfits, equipped, dyes } = get();
      set({ outfits: outfits.map((o) => (o.id === id ? { ...o, equipped, dyes: dyesFor(equipped, dyes) } : o)) });
    },

    renameOutfit: (id, name) => set({ outfits: get().outfits.map((o) => (o.id === id ? { ...o, name: cleanOutfitName(name, o.name) } : o)) }),

    wearOutfit: (id) => {
      const s = get();
      const o = s.outfits.find((x) => x.id === id);
      if (!o) return;
      const equipped = { ...EMPTY_OUTFIT };
      const dyes = { ...s.dyes };
      for (const slot of WEAR_SLOTS) {
        const item = o.equipped[slot];
        if (!item || !ownsItem(item)) continue;
        equipped[slot] = item;
        if (o.dyes[item]) dyes[item] = o.dyes[item];
        else delete dyes[item];
      }
      set({ ...remember(`outfit:${id}`), equipped, dyes });
      if (!sameOutfit(s.equipped, equipped)) announce(s.equipped, equipped);
    },

    deleteOutfit: (id) => set({ outfits: get().outfits.filter((o) => o.id !== id) })
  };
});

export function isEquipped(itemId: ItemId): boolean {
  const eq = useAvatar.getState().equipped;
  return WEAR_SLOTS.some((s) => eq[s] === itemId);
}

interface AvatarSave {
  look: AvatarLook;
  equipped: EquippedOutfit;
  dyes: Dyes;
  outfits: SavedOutfit[];
}

/** Accepts v2 and v1 (look with six fields, five slots, no dyes or outfits): the sanitizers fill in what is new. */
export function hydrateAvatar(data: unknown): void {
  const d = data && typeof data === 'object' ? (data as Partial<Record<keyof AvatarSave, unknown>>) : {};
  lastKey = '';
  useAvatar.setState({ look: sanitizeLook(d.look, DEFAULT_LOOK), equipped: sanitizeEquipped(d.equipped), dyes: sanitizeDyes(d.dyes), outfits: sanitizeOutfits(d.outfits), history: [] });
}

export function resetAvatar(): void {
  lastKey = '';
  useAvatar.setState({ look: { ...DEFAULT_LOOK }, equipped: freshOutfit(), dyes: {}, outfits: [], history: [] });
}

registerSlice<AvatarSave>({
  key: 'avatar',
  version: 2,
  serialize: () => {
    const { look, equipped, dyes, outfits } = useAvatar.getState();
    return { look, equipped, dyes, outfits };
  },
  hydrate: (data) => hydrateAvatar(data),
  reset: resetAvatar,
  validate: (d) => !!d && typeof d === 'object'
});
persistStore(useAvatar, (s) => s.look);
persistStore(useAvatar, (s) => s.equipped);
persistStore(useAvatar, (s) => s.dyes);
persistStore(useAvatar, (s) => s.outfits);

let initialized = false;
/** Attach bus listeners (idempotent). */
export function initAvatar(): void {
  if (initialized) return;
  initialized = true;
  bus.on('save:loaded', ({ fresh }) => {
    if (!fresh) return;
    // Starter pieces are granted by progression on a fresh save; equip them without the ownership gate.
    useAvatar.setState({ equipped: { ...useAvatar.getState().equipped, ...starterOutfit() } });
  });
}
