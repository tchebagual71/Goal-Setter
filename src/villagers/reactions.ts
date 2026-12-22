/**
 * Villager runtime registry (mutable, per-frame) and reaction speech bubbles (reactive, rare updates).
 */
import { create } from 'zustand';
import type { DialogueContext, VillagerId } from '../core/types';
import { getSettings } from '../core/settings';

import type { VillagerAnim } from './model/anim';
export type { VillagerAnim };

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
  /** Ground speed this frame (m/s): the walk cycle follows it. */
  speed?: number;
  /** Where the head looks, relative to the body. */
  lookYaw?: number;
  lookPitch?: number;
  /** Friendship tier 0..3. */
  warmth?: number;
  /** Metres from the player (far villagers animate at a reduced rate). */
  distance?: number;
  /** A one-shot reaction to play, and the clock time (seconds) it ends. */
  reaction?: VillagerAnim | null;
  reactionUntil?: number;
  /** True while busy with a scene another villager should not interrupt. */
  busy?: boolean;
  /** A neighbour who came over for a chat, and until when. */
  chatWith?: VillagerId;
  chatUntil?: number;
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

/* ---------------- emotes: a small glyph above a villager who cheers without saying anything ---------------- */

export type EmoteKind = 'star' | 'heart' | 'note';

export interface Emote {
  kind: EmoteKind;
  key: number;
}

interface EmoteStore {
  emotes: Record<VillagerId, Emote>;
  show: (id: VillagerId, kind: EmoteKind, ttlMs?: number) => void;
}

let emoteKey = 0;

export const useEmotes = create<EmoteStore>((set, get) => ({
  emotes: {},
  show: (id, kind, ttlMs = 2600) => {
    const key = ++emoteKey;
    set({ emotes: { ...get().emotes, [id]: { kind, key } } });
    setTimeout(() => {
      if (get().emotes[id]?.key !== key) return;
      const next = { ...get().emotes };
      delete next[id];
      set({ emotes: next });
    }, ttlMs);
  }
}));

/** Hop, throw the arms up, look at the player and show an emote. */
export function cheer(id: VillagerId, kind: EmoteKind = 'star'): void {
  excite(id);
  react(id, 'cheer');
  useEmotes.getState().show(id, kind);
}

/* ---------------- reactions: a short piece of body language ---------------- */

/** What a villager can be asked to act out. Each plays once and they go back to what they were doing. */
export type ReactionKind = 'cheer' | 'wave' | 'surprise' | 'laugh' | 'gift' | 'nod' | 'admire';

const REACTION_SECONDS: Record<ReactionKind, number> = { cheer: 1.3, wave: 1.6, surprise: 0.9, laugh: 1.6, gift: 2.4, nod: 1.1, admire: 3 };

function reactOne(r: VillagerRuntime, kind: ReactionKind): void {
  const t = clockSeconds();
  r.reaction = kind;
  r.reactionUntil = t + REACTION_SECONDS[kind];
  r.attentionUntil = Math.max(r.attentionUntil, t + REACTION_SECONDS[kind] + 1.2);
}

/**
 * Stable hook for other modules (celebrations, quests, seasons): make villagers on the current island act out a
 * reaction. `who` is a villager id, `'nearest'` (to the point given, or the last one that was near), or `'all'`
 * (everyone present within `radius` of the point; everyone when no point is given). Returns the ids that reacted.
 * Safe to call at any time: villagers who are away or asleep are skipped, and nothing happens off-island.
 */
export function react(who: VillagerId | 'nearest' | 'all', kind: ReactionKind, at?: { x: number; z: number; radius?: number }): VillagerId[] {
  const out: VillagerId[] = [];
  if (who === 'all') {
    for (const r of villagerRuntime.values()) {
      if (!r.present || r.appear < 0.5 || r.anim === 'sleep') continue;
      if (at && Math.hypot(r.x - at.x, r.z - at.z) > (at.radius ?? 14)) continue;
      reactOne(r, kind);
      out.push(r.id);
    }
    return out;
  }
  const id = who === 'nearest' ? nearestVillager(at?.x ?? 0, at?.z ?? 0, at?.radius)?.id : who;
  const r = id ? villagerRuntime.get(id) : undefined;
  if (!r || !r.present || r.anim === 'sleep') return out;
  reactOne(r, kind);
  out.push(r.id);
  return out;
}

/** Present villagers within `radius` of a point, nearest first. */
export function villagersNear(x: number, z: number, radius: number): VillagerId[] {
  const out: { id: VillagerId; dist: number }[] = [];
  for (const r of villagerRuntime.values()) {
    if (!r.present || r.appear < 0.5) continue;
    const d = Math.hypot(r.x - x, r.z - z);
    if (d <= radius) out.push({ id: r.id, dist: d });
  }
  return out.sort((a, b) => a.dist - b.dist || (a.id < b.id ? -1 : 1)).map((o) => o.id);
}

/** A birthday party: everyone on the island keeps hopping until this clock time (seconds). */
export const partyRuntime = { until: 0 };
export const PARTY_SECONDS = 7;

export function startPartyHops(seconds = PARTY_SECONDS): void {
  partyRuntime.until = clockSeconds() + seconds;
}
