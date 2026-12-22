/** Matching sets, for the home and to wear: progress and the one-time thank-you for finding every piece. */
import { WARDROBE_SETS, wardrobeSetOf } from '../content';
import { FURNISH_SETS, furnishMeta, setPieces } from '../content/items/furnish';
import type { ItemDef, ItemId, Season } from '../core/types';
import { itemById } from './content-source';

export type SetGroup = 'home' | 'clothes';

export interface SetInfo {
  id: string;
  name: string;
  blurb: string;
  group: SetGroup;
  /** Sold only in this season. */
  season?: Season;
}

export interface SetProgress {
  set: SetInfo;
  pieces: ItemDef[];
  found: number;
  complete: boolean;
  /** Coins paid once when the last piece is found. Always far less than the pieces cost. */
  reward: number;
}

/** A small slice of what the set cost, so finishing one feels nice without ever paying for itself. */
export function setReward(pieces: readonly Pick<ItemDef, 'price'>[]): number {
  const total = pieces.reduce((n, p) => n + p.price, 0);
  return Math.min(300, Math.max(50, Math.round((total * 0.08) / 10) * 10));
}

const listSets = (): { set: SetInfo; ids: readonly ItemId[] }[] => [
  ...FURNISH_SETS.map(({ id, name, blurb }) => ({ set: { id, name, blurb, group: 'home' as const }, ids: setPieces(id) })),
  ...WARDROBE_SETS.map(({ id, name, blurb, season, itemIds }) => ({ set: { id, name, blurb, season, group: 'clothes' as const }, ids: itemIds }))
];

/** Name of the set an item belongs to, or null. */
export function setNameOf(id: ItemId): string | null {
  const home = furnishMeta(id)?.setId;
  return (home ? FURNISH_SETS.find((s) => s.id === home)?.name : wardrobeSetOf(id)?.name) ?? null;
}

export function setProgressList(discovered: readonly ItemId[]): SetProgress[] {
  const known = new Set(discovered);
  const out: SetProgress[] = [];
  for (const { set, ids } of listSets()) {
    const pieces = ids.map((id) => itemById(id)).filter((i): i is ItemDef => !!i);
    if (pieces.length === 0) continue;
    const found = pieces.filter((i) => known.has(i.id)).length;
    out.push({ set, pieces, found, complete: found === pieces.length, reward: setReward(pieces) });
  }
  return out;
}
