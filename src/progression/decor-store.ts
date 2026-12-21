/** Decorate-mode session state: the ghost being placed or moved (not persisted). */
import { create } from 'zustand';
import { bus } from '../core/events';
import type { ItemId, PlaceId } from '../core/types';
import { useUI } from '../core/ui-store';
import { playerRuntime, useWorld } from '../world';
import { cellKey, clampToArea, footprintCells, snap, type PlacementProblem, type Rot } from './placement';
import { itemById } from './content-source';
import { canPlaceIn, homeProgress, placeKindOf } from './home';
import { decorAreaOf, footprintOf, placementProblemFor, useProgress } from './store';

export type DecorMode = 'placing' | 'moving' | null;

export interface DecorState {
  mode: DecorMode;
  itemId: ItemId | null;
  uid: string | null;
  /** Where this session is decorating: an island's garden, or 'home'. */
  islandId: PlaceId | null;
  x: number;
  z: number;
  rot: Rot;
  valid: boolean;
  problem: PlacementProblem;
  /** Returns false (with a friendly toast) when the item doesn't belong where the player is standing. */
  startPlacing: (itemId: ItemId) => boolean;
  startMoving: (uid: string) => void;
  setCursor: (x: number, z: number) => void;
  rotate: () => void;
  confirm: () => boolean;
  storeSelected: () => void;
  cancel: () => void;
  finish: () => void;
}

const IDLE = { mode: null, itemId: null, uid: null, islandId: null, x: 0, z: 0, rot: 0 as Rot, valid: false, problem: null } as const;

function evaluate(s: Pick<DecorState, 'mode' | 'itemId' | 'uid' | 'islandId' | 'x' | 'z' | 'rot'>): { valid: boolean; problem: PlacementProblem } {
  if (!s.mode || !s.itemId || !s.islandId) return { valid: false, problem: null };
  const problem = placementProblemFor(s.itemId, s.islandId, s.x, s.z, s.rot, s.mode === 'moving' ? (s.uid ?? undefined) : undefined);
  return { valid: problem === null, problem };
}

/** The place the player is standing in: the current island's garden, or the inside of their home. */
export function currentPlace(): PlaceId {
  const w = useWorld.getState();
  return w.location === 'home' ? 'home' : w.currentIsland;
}

/** Why an item can't be placed where the player is right now (a kind sentence), or null when it can. */
export function wrongPlaceHint(itemId: ItemId, place: PlaceId = currentPlace()): string | null {
  const item = itemById(itemId);
  if (canPlaceIn(item, place)) return null;
  if (placeKindOf(item) === 'garden') return 'That one belongs outdoors — step outside to place it in the garden.';
  const p = homeProgress(useProgress.getState().home.tasksBest);
  if (p.finished) return 'That one belongs indoors — head home to place it.';
  return `That one belongs indoors — your home needs ${p.toFinish} more ${p.toFinish === 1 ? 'task' : 'tasks'} before you can move in.`;
}

export const useDecor = create<DecorState>((set, get) => ({
  ...IDLE,
  startPlacing: (itemId) => {
    const islandId = currentPlace();
    const hint = wrongPlaceHint(itemId, islandId);
    if (hint) {
      useUI.getState().toast({ text: hint, tone: 'info', ttlMs: 4500 });
      bus.emit('ui:sfx', { name: 'tap' });
      return false;
    }
    const area = decorAreaOf(islandId);
    const ahead = 1.6;
    const start = clampToArea(playerRuntime.x + Math.sin(playerRuntime.facing) * ahead, playerRuntime.z + Math.cos(playerRuntime.facing) * ahead, area);
    const next = { mode: 'placing' as const, itemId, uid: null, islandId, x: start.x, z: start.z, rot: 0 as Rot };
    set({ ...next, ...evaluate(next) });
    useUI.getState().setDecorating(true);
    bus.emit('ui:sfx', { name: 'pickup' });
    return true;
  },
  startMoving: (uid) => {
    const p = useProgress.getState().placed.find((q) => q.uid === uid);
    if (!p || p.islandId !== currentPlace()) return;
    const next = { mode: 'moving' as const, itemId: p.itemId, uid, islandId: p.islandId, x: p.x, z: p.z, rot: p.rot };
    set({ ...next, ...evaluate(next) });
    bus.emit('ui:sfx', { name: 'pickup' });
  },
  setCursor: (x, z) => {
    const cur = get();
    if (!cur.mode) return;
    const next = { ...cur, x: snap(x), z: snap(z) };
    if (next.x === cur.x && next.z === cur.z) return;
    set({ x: next.x, z: next.z, ...evaluate(next) });
  },
  rotate: () => {
    const cur = get();
    if (!cur.mode) return;
    const next = { ...cur, rot: ((cur.rot + 1) % 4) as Rot };
    set({ rot: next.rot, ...evaluate(next) });
    bus.emit('ui:sfx', { name: 'toggle' });
  },
  confirm: () => {
    const cur = get();
    if (!cur.mode || !cur.itemId || !cur.islandId) return false;
    if (cur.mode === 'placing') {
      const placed = useProgress.getState().placeItem(cur.itemId, cur.islandId, cur.x, cur.z, cur.rot);
      if (!placed) {
        bus.emit('ui:sfx', { name: 'error' });
        return false;
      }
      set({ ...IDLE });
      return true;
    }
    if (cur.uid && useProgress.getState().moveItem(cur.uid, cur.x, cur.z, cur.rot)) {
      set({ ...IDLE });
      return true;
    }
    bus.emit('ui:sfx', { name: 'error' });
    return false;
  },
  storeSelected: () => {
    const cur = get();
    if (cur.mode === 'moving' && cur.uid) useProgress.getState().storeItem(cur.uid);
    set({ ...IDLE });
  },
  cancel: () => {
    if (get().mode) set({ ...IDLE });
  },
  finish: () => {
    set({ ...IDLE });
    useUI.getState().setDecorating(false);
  }
}));

/** Placed item (on the current island) whose footprint covers cell (x, z). */
export function placedAtCell(islandId: PlaceId, x: number, z: number): string | null {
  const cx = snap(x);
  const cz = snap(z);
  const key = cellKey(cx, cz);
  for (const p of useProgress.getState().placed) {
    if (p.islandId !== islandId) continue;
    if (footprintCells(footprintOf(p.itemId) ?? [1, 1], p.x, p.z, p.rot).some((c) => cellKey(c.x, c.z) === key)) return p.uid;
  }
  return null;
}

/** Ground tap while decorating: move the ghost, or pick up a placed item to move. */
export function handleDecorGroundTap(x: number, z: number): void {
  if (!useUI.getState().decorating) return;
  const d = useDecor.getState();
  if (d.mode) {
    d.setCursor(x, z);
    return;
  }
  const hit = placedAtCell(currentPlace(), x, z);
  if (hit) d.startMoving(hit);
}
