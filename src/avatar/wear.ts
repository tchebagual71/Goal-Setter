/**
 * What is worn where, and in which colours. OWNER: avatar. Pure data logic (no React, no three).
 *
 * `ItemDef.outfit.slot` is the shop's category; the avatar has finer WEAR slots so that glasses, a scarf, a backpack
 * and something in the hand can be worn together. A `dress` (any one-piece) takes the place of a top.
 */
import { WEAR_SLOTS, type EquippedOutfit, type ItemDef, type ItemDye, type ItemId, type OutfitPattern, type WearSlot } from '../core/types';
import { getItem } from '../content';
import { getWearableModel } from '../content/items';
import { EMPTY_OUTFIT, isHexColor, isWearSlot } from './looks';

export type Dyes = Record<ItemId, ItemDye>;
export type DyePart = 'main' | 'accent';

const GLASSES = ['glasses', 'sunglasses'];
const NECK = ['scarf', 'bowtie', 'necklace'];
const BACK = ['backpack', 'wings', 'cape'];
const ONE_PIECE = ['dress', 'overalls'];

/** The wear slot of an item, or null when it is not wearable. Explicit `outfit.wear` wins. */
export function wearSlotOf(item: ItemDef | undefined): WearSlot | null {
  const o = item?.outfit;
  if (!o) return null;
  if (isWearSlot(o.wear)) return o.wear;
  switch (o.slot) {
    case 'top':
      return ONE_PIECE.includes(o.style) ? 'dress' : 'top';
    case 'accessory':
      if (GLASSES.includes(o.style)) return 'glasses';
      if (NECK.includes(o.style)) return 'neck';
      if (BACK.includes(o.style)) return 'back';
      return 'accessory';
    case 'hat':
    case 'bottom':
    case 'shoes':
      return o.slot;
    default:
      return null;
  }
}

/** One-pieces that bring their own legs hide the bottom underneath. */
export function hidesBottom(item: ItemDef | undefined): boolean {
  const o = item?.outfit;
  if (!o || wearSlotOf(item) !== 'dress') return false;
  return o.legs ? o.legs === 'hide' : o.style === 'overalls';
}

/** Labels of an item's dyeable parts, in order. Items that declare nothing can be dyed in both colours. */
export function dyeParts(item: ItemDef | undefined): { part: DyePart; label: string }[] {
  if (!item?.outfit) return [];
  const d = item.outfit.dye ?? getWearableModel(item.id)?.dye ?? { main: 'Main colour', accent: 'Trim' };
  const out: { part: DyePart; label: string }[] = [];
  if (d.main) out.push({ part: 'main', label: d.main });
  if (d.accent) out.push({ part: 'accent', label: d.accent });
  return out;
}

/** Keep only valid colours for parts the item lets the player dye, dropping ones equal to its own colour. */
export function sanitizeDye(item: ItemDef | undefined, raw: unknown): ItemDye | null {
  if (!item?.outfit || !raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const out: ItemDye = {};
  for (const { part } of dyeParts(item)) {
    const v = r[part];
    const own = part === 'main' ? item.outfit.color : item.outfit.accent;
    if (isHexColor(v) && v.toLowerCase() !== own.toLowerCase()) out[part] = v.toLowerCase();
  }
  return out.main || out.accent ? out : null;
}

export function sanitizeDyes(raw: unknown): Dyes {
  const out: Dyes = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, d] of Object.entries(raw as Record<string, unknown>)) {
    const clean = sanitizeDye(getItem(id), d);
    if (clean) out[id] = clean;
  }
  return out;
}

export interface OutfitVisual {
  itemId: ItemId;
  style: string;
  color: string;
  accent: string;
  pattern: OutfitPattern;
}

/** Colours and style of the item worn in `slot`, dyes applied; null when empty, unknown or in the wrong slot. */
export function outfitVisual(slot: WearSlot, itemId: ItemId | null, dyes?: Dyes): OutfitVisual | null {
  if (!itemId) return null;
  const item = getItem(itemId);
  const o = item?.outfit;
  if (!item || !o || wearSlotOf(item) !== slot) return null;
  const d = dyes?.[itemId];
  return { itemId, style: o.style, color: d?.main ?? o.color, accent: d?.accent ?? o.accent, pattern: o.pattern };
}

/**
 * Validate untrusted equipped data. Every entry goes to the slot its item is worn in NOW, whatever key it was saved
 * under, so saves with the old five slots (a dress as `top`, a backpack as `accessory`) load dressed the same.
 */
export function sanitizeEquipped(raw: unknown): EquippedOutfit {
  const out: EquippedOutfit = { ...EMPTY_OUTFIT };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  for (const key of WEAR_SLOTS) {
    const v = r[key];
    if (typeof v !== 'string') continue;
    const item = getItem(v);
    const slot = wearSlotOf(item);
    if (!slot || out[slot]) continue;
    // Only accept an entry under its own slot or under the item's shop category (the old slot names).
    if (key === slot || key === item?.outfit?.slot) out[slot] = v;
  }
  if (out.dress) out.top = null;
  return out;
}

/** The outfit after putting `itemId` on: one-pieces and tops replace each other. */
export function putOn(eq: EquippedOutfit, slot: WearSlot, itemId: ItemId | null): EquippedOutfit {
  const next = { ...eq, [slot]: itemId };
  if (itemId) {
    if (slot === 'dress') next.top = null;
    else if (slot === 'top') next.dress = null;
  }
  return next;
}

export const sameOutfit = (a: EquippedOutfit, b: EquippedOutfit): boolean => WEAR_SLOTS.every((s) => a[s] === b[s]);

/* ---------------- saved outfits ---------------- */

export const MAX_OUTFITS = 8;
export const OUTFIT_NAME_MAX = 18;

export interface SavedOutfit {
  id: string;
  name: string;
  equipped: EquippedOutfit;
  /** Dyes of the pieces in this outfit at the time it was saved. */
  dyes: Dyes;
}

export function cleanOutfitName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const t = [...raw.replace(/\s+/g, ' ').trim()].slice(0, OUTFIT_NAME_MAX).join('').trim();
  return t || fallback;
}

/** Dyes of just the items being worn. */
export function dyesFor(eq: EquippedOutfit, dyes: Dyes): Dyes {
  const out: Dyes = {};
  for (const s of WEAR_SLOTS) {
    const id = eq[s];
    if (id && dyes[id]) out[id] = { ...dyes[id] };
  }
  return out;
}

export function sanitizeOutfits(raw: unknown): SavedOutfit[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: SavedOutfit[] = [];
  for (const o of raw as unknown[]) {
    if (out.length >= MAX_OUTFITS) break;
    if (!o || typeof o !== 'object') continue;
    const r = o as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id || seen.has(r.id)) continue;
    seen.add(r.id);
    const equipped = sanitizeEquipped(r.equipped);
    out.push({ id: r.id, name: cleanOutfitName(r.name, `Outfit ${out.length + 1}`), equipped, dyes: dyesFor(equipped, sanitizeDyes(r.dyes)) });
  }
  return out;
}
