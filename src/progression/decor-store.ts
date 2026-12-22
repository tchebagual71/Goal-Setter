/** Decorate-mode session state: the ghost being placed or moved (not persisted). */
import { create } from 'zustand';
import { bus } from '../core/events';
import type { ItemId, PlaceId } from '../core/types';
import { useUI } from '../core/ui-store';
import { playerRuntime, useWorld } from '../world';
import { mountIn, type Mount } from './mount';
import { cellKey, clampToArea, footprintCells, snap, type PlacedPiece, type PlacementProblem, type Rot } from './placement';
import { itemById } from './content-source';
import { canPlaceIn, homeProgress, placeKindOf } from './home';
import { decorAreaOf, footprintOf, homeRoomLevel, placementProblemFor, restorePlacements, useProgress } from './store';
import { nearestWall, nudgeOnWall, onWall, wallAnchors, wallSideOf, type WallRow } from './walls';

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
  /** Wall row for pieces that hang (1 = upper). */
  row: WallRow;
  valid: boolean;
  problem: PlacementProblem;
  /** Placement lists before / after the last changes of this session, newest last. */
  past: readonly (readonly PlacedPiece[])[];
  future: readonly (readonly PlacedPiece[])[];
  /** Returns false (with a friendly toast) when the item doesn't belong where the player is standing. */
  startPlacing: (itemId: ItemId) => boolean;
  startMoving: (uid: string) => void;
  /** Move the ghost to a point: the nearest cell, or the nearest wall for pieces that hang. */
  setCursor: (x: number, z: number) => void;
  /** One step with the arrows. */
  nudge: (dx: number, dz: number) => void;
  /** A quarter turn; wall pieces go to the next wall instead. */
  rotate: () => void;
  /** Swap a wall piece between the upper and lower row. */
  toggleRow: () => void;
  undo: () => boolean;
  redo: () => boolean;
  /** Everything placed here goes back to the bag (one undo step). Returns how many pieces. */
  storeAll: () => number;
  confirm: () => boolean;
  storeSelected: () => void;
  cancel: () => void;
  /** Drop the ghost and the undo history (the session ended or the save changed). */
  forget: () => void;
  finish: () => void;
}

const IDLE = { mode: null, itemId: null, uid: null, islandId: null, x: 0, z: 0, rot: 0 as Rot, row: 1 as WallRow, valid: false, problem: null } as const;
const HISTORY_MAX = 30;

function evaluate(s: Pick<DecorState, 'mode' | 'itemId' | 'uid' | 'islandId' | 'x' | 'z' | 'rot' | 'row'>): { valid: boolean; problem: PlacementProblem } {
  if (!s.mode || !s.itemId || !s.islandId) return { valid: false, problem: null };
  const problem = placementProblemFor(s.itemId, s.islandId, s.x, s.z, s.rot, s.mode === 'moving' ? (s.uid ?? undefined) : undefined, s.row);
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

/** How the ghost's item sits in the place being decorated. */
export function ghostMount(s: Pick<DecorState, 'itemId' | 'islandId'>): Mount {
  return s.itemId && s.islandId ? mountIn(itemById(s.itemId), s.islandId) : 'floor';
}

/** A free slot near a wall anchor (either row), so a new wall piece starts somewhere it can hang. */
function freeWallStart(itemId: ItemId, islandId: PlaceId, near: { x: number; z: number; rot: Rot }): { x: number; z: number; rot: Rot; row: WallRow } {
  const spots = [near, ...wallAnchors(footprintOf(itemId) ?? [1, 1], homeRoomLevel()).sort((a, b) => Math.hypot(a.x - near.x, a.z - near.z) - Math.hypot(b.x - near.x, b.z - near.z))];
  for (const at of spots) for (const row of [1, 0] as const) if (placementProblemFor(itemId, islandId, at.x, at.z, at.rot, undefined, row) === null) return { ...at, row };
  return { ...near, row: 1 };
}

export const useDecor = create<DecorState>((set, get) => {
  /** Run a change to the placements and remember the list from before it. */
  const remember = <T,>(change: () => T): T => {
    const before = useProgress.getState().placed;
    const out = change();
    if (useProgress.getState().placed !== before) set({ past: [...get().past, before].slice(-HISTORY_MAX), future: [] });
    return out;
  };
  const step = (from: 'past' | 'future', to: 'past' | 'future'): boolean => {
    const target = get()[from].at(-1);
    if (!target) return false;
    const current = useProgress.getState().placed;
    set({ ...IDLE });
    if (!restorePlacements(target)) {
      // The bag changed underneath (for example an undone task took a gift back): the old layouts no longer add up.
      set({ past: [], future: [] });
      bus.emit('ui:sfx', { name: 'error' });
      return false;
    }
    set({ [from]: get()[from].slice(0, -1), [to]: [...get()[to], current].slice(-HISTORY_MAX) });
    bus.emit('ui:sfx', { name: from === 'past' ? 'pickup' : 'place' });
    return true;
  };
  return {
    ...IDLE,
    past: [],
    future: [],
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
      const at =
        mountIn(itemById(itemId), islandId) === 'wall'
          ? freeWallStart(itemId, islandId, nearestWall(start.x, start.z, footprintOf(itemId) ?? [1, 1], homeRoomLevel()))
          : { x: start.x, z: start.z, rot: 0 as Rot, row: 1 as WallRow };
      const next = { mode: 'placing' as const, itemId, uid: null, islandId, ...at };
      set({ ...next, ...evaluate(next) });
      useUI.getState().setDecorating(true);
      bus.emit('ui:sfx', { name: 'pickup' });
      return true;
    },
    startMoving: (uid) => {
      const p = useProgress.getState().placed.find((q) => q.uid === uid);
      if (!p || p.islandId !== currentPlace()) return;
      const next = { mode: 'moving' as const, itemId: p.itemId, uid, islandId: p.islandId, x: p.x, z: p.z, rot: p.rot, row: (p.row ?? 1) as WallRow };
      set({ ...next, ...evaluate(next) });
      bus.emit('ui:sfx', { name: 'pickup' });
    },
    setCursor: (x, z) => {
      const cur = get();
      if (!cur.mode) return;
      const at = ghostMount(cur) === 'wall' ? nearestWall(x, z, footprintOf(cur.itemId ?? '') ?? [1, 1], homeRoomLevel()) : { x: snap(x), z: snap(z), rot: cur.rot };
      if (at.x === cur.x && at.z === cur.z && at.rot === cur.rot) return;
      set({ ...at, ...evaluate({ ...cur, ...at }) });
    },
    nudge: (dx, dz) => {
      const cur = get();
      if (!cur.mode) return;
      if (ghostMount(cur) !== 'wall') return cur.setCursor(cur.x + dx, cur.z + dz);
      const at = nudgeOnWall(cur, dx, dz, footprintOf(cur.itemId ?? '') ?? [1, 1], homeRoomLevel());
      const next = { x: at.x, z: at.z, rot: at.rot, row: at.row };
      set({ ...next, ...evaluate({ ...cur, ...next }) });
    },
    rotate: () => {
      const cur = get();
      if (!cur.mode) return;
      if (ghostMount(cur) === 'wall') {
        const side = wallSideOf(cur.rot);
        const to = side === 'left' ? 'back' : side === 'back' ? 'right' : 'left';
        const area = decorAreaOf('home');
        // Side walls start at the tall end near the back corner; the back wall at the side we came from.
        const at = onWall(to, to === 'back' ? area.minX : area.minZ + 1, footprintOf(cur.itemId ?? '') ?? [1, 1], homeRoomLevel());
        set({ ...at, ...evaluate({ ...cur, ...at }) });
      } else {
        const next = { ...cur, rot: ((cur.rot + 1) % 4) as Rot };
        set({ rot: next.rot, ...evaluate(next) });
      }
      bus.emit('ui:sfx', { name: 'toggle' });
    },
    toggleRow: () => {
      const cur = get();
      if (!cur.mode || ghostMount(cur) !== 'wall') return;
      const next = { ...cur, row: (cur.row === 1 ? 0 : 1) as WallRow };
      set({ row: next.row, ...evaluate(next) });
      bus.emit('ui:sfx', { name: 'toggle' });
    },
    undo: () => step('past', 'future'),
    redo: () => step('future', 'past'),
    storeAll: () => {
      set({ ...IDLE });
      return remember(() => useProgress.getState().storeAll(currentPlace()));
    },
    confirm: () => {
      const cur = get();
      if (!cur.mode || !cur.itemId || !cur.islandId) return false;
      if (cur.mode === 'placing') {
        const { itemId, islandId } = cur;
        const placed = remember(() => useProgress.getState().placeItem(itemId, islandId, cur.x, cur.z, cur.rot, cur.row));
        if (!placed) {
          bus.emit('ui:sfx', { name: 'error' });
          return false;
        }
        set({ ...IDLE });
        return true;
      }
      const { uid } = cur;
      if (uid && remember(() => useProgress.getState().moveItem(uid, cur.x, cur.z, cur.rot, cur.row))) {
        set({ ...IDLE });
        return true;
      }
      bus.emit('ui:sfx', { name: 'error' });
      return false;
    },
    storeSelected: () => {
      const cur = get();
      const { uid } = cur;
      if (cur.mode === 'moving' && uid) remember(() => useProgress.getState().storeItem(uid));
      set({ ...IDLE });
    },
    cancel: () => {
      if (get().mode) set({ ...IDLE });
    },
    forget: () => set({ ...IDLE, past: [], future: [] }),
    finish: () => {
      set({ ...IDLE, past: [], future: [] });
      useUI.getState().setDecorating(false);
    }
  };
});

/** Which layer answers a tap first: a small thing on a table, then furniture, then the wall behind, then the rug. */
const PICK_ORDER: Record<Mount, number> = { small: 0, floor: 1, wall: 2, rug: 3 };

/** The topmost placed item (in this place) whose footprint covers cell (x, z). */
export function placedAtCell(islandId: PlaceId, x: number, z: number): string | null {
  const key = cellKey(snap(x), snap(z));
  let best: { uid: string; order: number } | null = null;
  for (const p of useProgress.getState().placed) {
    if (p.islandId !== islandId) continue;
    if (!footprintCells(footprintOf(p.itemId) ?? [1, 1], p.x, p.z, p.rot).some((c) => cellKey(c.x, c.z) === key)) continue;
    const order = PICK_ORDER[mountIn(itemById(p.itemId), islandId)];
    if (!best || order < best.order) best = { uid: p.uid, order };
  }
  return best?.uid ?? null;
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
