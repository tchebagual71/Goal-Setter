/**
 * Villager runtime registry (mutable, per-frame) and reaction speech bubbles (reactive, rare updates).
 */
import { create } from 'zustand';
import type { DialogueContext, VillagerId } from '../core/types';
import { getSettings } from '../core/settings';

export type VillagerAnim = 'idle' | 'walk' | 'hop' | 'talk' | 'sleep';

/** Mutable per-villager runtime, written by the agent each frame and read by reactions/proximity. */
export interface VillagerRuntime {
  id: VillagerId;
  x: number;
  z: number;
  facing: number;
  /** False while the villager is home for the night. */
  present: boolean;
  /** Animation the model should play this frame. */
  anim: VillagerAnim;
  /** Seconds remaining of a hop. */
  hop: number;
  /** Performance-clock seconds until which the villager stays still facing the player. */
  attentionUntil: number;
  /** 0..1 visibility (shrinks when going home). */
  appear: number;
}

export const villagerRuntime = new Map<VillagerId, VillagerRuntime>();

export function clockSeconds(): number {
  return (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
}

/** Nearest present villager to a point, optionally limited to a radius. */
export function nearestVillager(x: number, z: number, maxDist = Infinity): { id: VillagerId; dist: number } | null {
  let best: { id: VillagerId; dist: number } | null = null;
  for (const r of villagerRuntime.values()) {
    if (!r.present || r.appear < 0.5) continue;
    const d = Math.hypot(r.x - x, r.z - z);
    if (d <= maxDist && (!best || d < best.dist)) best = { id: r.id, dist: d };
  }
  return best;
}

/** Make a villager hop and pay attention to the player for a few seconds. */
export function excite(id: VillagerId, seconds = 3.2): void {
  const r = villagerRuntime.get(id);
  if (!r) return;
  if (!getSettings().reducedMotion) r.hop = 0.6;
  r.attentionUntil = clockSeconds() + seconds;
}

export interface Bubble {
  text: string;
  context: DialogueContext;
  /** Unique per bubble so the same text retriggers the typewriter. */
  key: number;
  ttlMs: number;
}

interface BubbleStore {
  bubbles: Record<VillagerId, Bubble>;
  /** Villagers who just moved in and should greet the player on arrival. */
  pendingWelcome: VillagerId[];
  show: (id: VillagerId, text: string, context: DialogueContext, ttlMs?: number) => void;
  clear: (id: VillagerId, key?: number) => void;
}

let bubbleKey = 0;

export const useBubbles = create<BubbleStore>((set, get) => ({
  bubbles: {},
  pendingWelcome: [],
  show: (id, text, context, ttlMs = 3400) => {
    const key = ++bubbleKey;
    set({ bubbles: { ...get().bubbles, [id]: { text, context, key, ttlMs } } });
    setTimeout(() => get().clear(id, key), ttlMs + text.length * 25);
  },
  clear: (id, key) => {
    const cur = get().bubbles[id];
    if (!cur || (key !== undefined && cur.key !== key)) return;
    const next = { ...get().bubbles };
    delete next[id];
    set({ bubbles: next });
  }
}));
