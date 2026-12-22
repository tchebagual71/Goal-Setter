/**
 * Island life (pure, unit tested): what a villager does when left alone at a given hour, how warmly they greet
 * the player, and which friends from other islands drop by today. Visits grow with the stars earned from real
 * tasks; nothing here is random at call time, so a day always looks the same when it is reopened.
 */
import type { DayKey, IslandId, Personality, VillagerDef } from '../../core/types';
import { hashString, mulberry32 } from '../../core/rng';
import type { VillagerAnim } from '../model/anim';

export type SceneKind = Extract<VillagerAnim, 'sit' | 'garden' | 'fish' | 'read' | 'chat' | 'stretch' | 'admire'>;

export type DayPart = 'dawn' | 'morning' | 'midday' | 'afternoon' | 'evening' | 'night';

export function dayPart(hour: number): DayPart {
  if (hour < 5 || hour >= 21) return 'night';
  if (hour < 8) return 'dawn';
  if (hour < 11) return 'morning';
  if (hour < 14) return 'midday';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

/** How much each part of the day favours a scene (0 = never then). */
const BY_PART: Record<DayPart, Partial<Record<SceneKind, number>>> = {
  dawn: { stretch: 3, garden: 2, fish: 2, admire: 1 },
  morning: { garden: 3, chat: 2, stretch: 1, fish: 1, read: 1 },
  midday: { chat: 3, sit: 2, read: 2, admire: 1 },
  afternoon: { fish: 3, garden: 2, chat: 2, admire: 2, read: 1 },
  evening: { sit: 3, read: 2, chat: 2, admire: 2, fish: 1 },
  night: { sit: 3, admire: 2, read: 1 }
};

const BY_PERSONALITY: Record<Personality, Partial<Record<SceneKind, number>>> = {
  cheerful: { chat: 2, garden: 1.5 },
  sleepy: { sit: 2.5, fish: 1.5 },
  sporty: { stretch: 3, chat: 1.2 },
  bookish: { read: 3, sit: 1.2 },
  grumpy: { garden: 1.6, sit: 1.6, chat: 0.5 },
  dreamy: { admire: 2.5, read: 1.3 },
  fancy: { admire: 1.8, chat: 1.6 },
  shy: { garden: 1.5, read: 1.5, chat: 0.6 }
};

/**
 * Pick the next little scene. `can` lists what this villager is able to do (they need the prop for some);
 * `roll` and `pick` are 0..1 randoms. Returns null for "just wander".
 */
export function pickScene(personality: Personality, hour: number, can: readonly SceneKind[], roll: number, pick: number): SceneKind | null {
  // Roughly every other pause becomes a scene; the rest is wandering.
  if (roll > 0.55 || can.length === 0) return null;
  const part = BY_PART[dayPart(hour)];
  const own = BY_PERSONALITY[personality];
  let total = 0;
  for (const k of can) total += (part[k] ?? 0) * (own[k] ?? 1);
  if (total <= 0) return null;
  let at = pick * total;
  for (const k of can) {
    at -= (part[k] ?? 0) * (own[k] ?? 1);
    if (at <= 0) return k;
  }
  return can[can.length - 1];
}

/** Seconds a scene lasts before the villager moves on. */
export function sceneSeconds(kind: SceneKind, r: number): number {
  const base: Record<SceneKind, number> = { sit: 14, garden: 9, fish: 16, read: 13, chat: 8, stretch: 3.2, admire: 6 };
  return kind === 'stretch' ? base.stretch : base[kind] * (0.75 + 0.5 * r);
}

/** Friendship (0..100) as a greeting tier: 0 polite, 1 friendly, 2 close, 3 best friends. */
export function warmthOf(friendship: number): 0 | 1 | 2 | 3 {
  return friendship >= 80 ? 3 : friendship >= 50 ? 2 : friendship >= 20 ? 1 : 0;
}

/** How a villager greets the player walking up, by warmth. */
export function greetingFor(warmth: number): { anim: 'cheer' | 'wave' | 'nod'; hop: boolean; emote: 'heart' | null } {
  if (warmth >= 3) return { anim: 'cheer', hop: true, emote: 'heart' };
  if (warmth >= 2) return { anim: 'wave', hop: true, emote: null };
  if (warmth >= 1) return { anim: 'wave', hop: false, emote: null };
  return { anim: 'nod', hop: false, emote: null };
}

/** Star totals at which one more friend from another island may drop by on the same day. */
export const VISIT_STARS = [15, 60, 150] as const;

/** How many friends can be visiting at once with this many lifetime stars. */
export function visitSlots(lifetimeStars: number): number {
  let n = 0;
  for (const s of VISIT_STARS) if (lifetimeStars >= s) n++;
  return n;
}

/**
 * Friends from other islands who drop by `island` today. Only villagers who already moved in somewhere
 * (`unlocked`) travel, each to one island a day, and more of them as lifetime stars grow.
 */
export function visitingFriends(all: readonly VillagerDef[], unlocked: (id: string) => boolean, island: IslandId, day: DayKey, lifetimeStars: number, islandOpen: (id: IslandId) => boolean = () => true): VillagerDef[] {
  const slots = visitSlots(lifetimeStars);
  if (slots === 0) return [];
  const out: VillagerDef[] = [];
  const candidates = all.filter((v) => v.islandId !== island && unlocked(v.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const v of candidates) {
    const rng = mulberry32(hashString(`${day}|visit|${v.id}`));
    // About one day in three a friend goes travelling; the island they choose is fixed for the day.
    if (rng() > 0.34) continue;
    const places = [...new Set(all.map((x) => x.islandId))].filter((i) => i !== v.islandId && islandOpen(i)).sort();
    if (places.length === 0) continue;
    if (places[Math.floor(rng() * places.length) % places.length] === island) out.push(v);
  }
  // With few slots the same friends keep their place when more stars open another.
  return out.sort((a, b) => hashString(`${day}|order|${a.id}`) - hashString(`${day}|order|${b.id}`)).slice(0, slots);
}
