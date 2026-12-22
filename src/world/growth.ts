/**
 * Island growth: the landscape's own record of the player's real work. Every island blooms a little more with
 * each star earned after it was charted: star blooms open along its paths, lanterns line the way, more wings
 * and fireflies come out. Nothing is stored: the level is derived from the lifetime star high-water mark
 * (`blossoms.starsBest`, which never goes down, so undoing a task never takes a flower away), and the places
 * come from the island's seed. Pure, cached and unit-tested.
 */
import { hashString, mulberry32 } from '../core/rng';
import type { Vec2 } from '../core/types';
import type { IslandData, PropInstance } from './gen/island';
import { baseHeight, innerAt, rectDist, segDist } from './gen/shape';

export type GrowthLevel = 0 | 1 | 2 | 3 | 4 | 5;

/** Stars earned since the island was charted that open each level. */
export const GROWTH_STEPS: readonly number[] = [0, 6, 16, 32, 56, 90];
export const GROWTH_NAMES: readonly string[] = ['Quiet', 'Sprouting', 'Budding', 'Blooming', 'Flourishing', 'Radiant'];
export const GROWTH_MAX: GrowthLevel = 5;

/** Star blooms open, path lanterns lit, and how much extra life is about, per level. */
const BLOOMS: readonly number[] = [0, 16, 34, 54, 76, 100];
const LANTERNS: readonly number[] = [0, 0, 2, 4, 6, 8];
const LIFE: readonly number[] = [0.45, 0.55, 0.7, 0.8, 0.9, 1];
/** Golden blooms around the plaza: two for every Star Blossom claimed, up to this many blossoms. */
export const RING_BLOSSOMS = 12;

export function growthLevel(starsBest: number, starCost: number): GrowthLevel {
  const earned = Math.max(0, Math.floor(starsBest) - starCost);
  let level = 0;
  for (let i = 1; i < GROWTH_STEPS.length; i++) if (earned >= GROWTH_STEPS[i]) level = i;
  return level as GrowthLevel;
}

export interface GrowthProgress {
  level: GrowthLevel;
  name: string;
  /** Stars earned toward the next level and how many it takes; both 0 at the last level. */
  into: number;
  needed: number;
}

export function growthProgress(starsBest: number, starCost: number): GrowthProgress {
  const level = growthLevel(starsBest, starCost);
  const name = GROWTH_NAMES[level];
  if (level === GROWTH_MAX) return { level, name, into: 0, needed: 0 };
  const earned = Math.max(0, Math.floor(starsBest) - starCost);
  return { level, name, into: earned - GROWTH_STEPS[level], needed: GROWTH_STEPS[level + 1] - GROWTH_STEPS[level] };
}

export const bloomCount = (level: GrowthLevel): number => BLOOMS[level];
export const lanternCount = (level: GrowthLevel): number => LANTERNS[level];
/** 0..1 share of the island's butterflies and fireflies that are out. */
export const lifeShare = (level: GrowthLevel): number => LIFE[level];
export const ringCount = (blossomsClaimed: number): number => Math.min(RING_BLOSSOMS, Math.max(0, Math.floor(blossomsClaimed))) * 2;

/** Tint value that marks a golden ring bloom (ordinary tints are 0..1). */
export const GOLD_TINT = 2;

export interface GrowthPlan {
  /** Star blooms in the order they open: level n shows the first `bloomCount(n)`. */
  blooms: PropInstance[];
  /** Path lanterns in the order they are lit. */
  lanterns: PropInstance[];
  /** Golden blooms around the plaza, in the order Star Blossoms plant them. */
  ring: PropInstance[];
}

const plans = new Map<string, GrowthPlan>();

/** Where an island's growth appears. Deterministic for the island; a prefix of each list is shown. */
export function growthPlan(data: IslandData): GrowthPlan {
  let plan = plans.get(data.id);
  if (!plan) {
    plan = buildPlan(data);
    plans.set(data.id, plan);
  }
  return plan;
}

function buildPlan(data: IslandData): GrowthPlan {
  const rng = mulberry32(hashString(`${data.id}:growth:${data.def.seed}`));
  const plaza = data.layout.plaza;
  const pond = data.pond;
  const keepClear: { p: Vec2; r: number }[] = [
    ...data.layout.villagerSpots.map((p) => ({ p, r: 1.7 })),
    ...data.layout.landmarkSlots.map((p) => ({ p, r: 3.3 })),
    { p: data.shopFront, r: 1.5 },
    { p: data.layout.shop, r: 2.4 },
    { p: data.layout.playerSpawn, r: 1.2 },
    { p: data.dockFront, r: 1.4 },
    ...data.structures.filter((s) => s.kind === 'hut' || s.kind === 'house').map((s) => ({ p: { x: s.x, z: s.z }, r: 2.5 }))
  ];
  if (data.layout.home) keepClear.push({ p: data.layout.home, r: 4.2 });

  /** Open, dry, level ground that nothing else stands on. `margin` widens every clearance (lanterns need more). */
  const free = (x: number, z: number, margin: number): boolean => {
    const d = Math.hypot(x, z);
    if (d > innerAt(data, Math.atan2(z, x)) - 0.8 - margin) return false;
    if (Math.hypot(x - plaza.x, z - plaza.z) < 4.75 + margin) return false;
    if (pond && Math.hypot(x - pond.x, z - pond.z) < pond.r + 1.0 + margin) return false;
    if (rectDist(data.decorRect, x, z) < 0.7 + margin) return false;
    for (const k of keepClear) if (Math.hypot(x - k.p.x, z - k.p.z) < k.r + margin) return false;
    for (const o of data.obstacles) if (Math.hypot(x - o.x, z - o.z) < o.r + 0.35 + margin) return false;
    // Not on a slope (plateau sides): a flower there would float or sink.
    const h = baseHeight(data, x, z);
    if (Math.abs(baseHeight(data, x + 0.5, z) - h) + Math.abs(baseHeight(data, x, z + 0.5) - h) > 0.16) return false;
    return true;
  };
  const offPaths = (x: number, z: number, gap: number): boolean => data.paths.every((p) => segDist(p, x, z) > gap);

  // Star blooms: in drifts beside the paths, so the way you walk every day is the first thing to flower.
  const blooms: PropInstance[] = [];
  const target = BLOOMS[BLOOMS.length - 1];
  for (let i = 0; i < 6000 && blooms.length < target; i++) {
    const seg = data.paths[Math.floor(rng() * data.paths.length)];
    const t = rng();
    const len = Math.hypot(seg.bx - seg.ax, seg.bz - seg.az) || 1;
    const nx = -(seg.bz - seg.az) / len;
    const nz = (seg.bx - seg.ax) / len;
    const off = (rng() < 0.5 ? -1 : 1) * (1.12 + rng() * rng() * 2.4);
    const x = seg.ax + (seg.bx - seg.ax) * t + nx * off;
    const z = seg.az + (seg.bz - seg.az) * t + nz * off;
    const scale = 0.85 + rng() * 0.5;
    const rot = rng() * Math.PI * 2;
    const tint = rng();
    if (!free(x, z, 0) || !offPaths(x, z, 1.02)) continue;
    if (blooms.some((b) => Math.hypot(b.x - x, b.z - z) < 0.42)) continue;
    blooms.push({ type: 'starbloom', x, z, rot, scale, tint });
  }

  // Lanterns: one side of a path, then the other, the dock path first.
  const lanterns: PropInstance[] = [];
  const maxLanterns = LANTERNS[LANTERNS.length - 1];
  const STOPS = [0.5, 0.3, 0.7, 0.4, 0.6, 0.2, 0.8, 0.12, 0.9];
  for (let round = 0; round < STOPS.length * 2 && lanterns.length < maxLanterns; round++) {
    for (let si = 0; si < data.paths.length && lanterns.length < maxLanterns; si++) {
      const seg = data.paths[si];
      const len = Math.hypot(seg.bx - seg.ax, seg.bz - seg.az) || 1;
      if (len < 4) continue;
      const nx = -(seg.bz - seg.az) / len;
      const nz = (seg.bx - seg.ax) / len;
      const side = (si + round) % 2 ? 1 : -1;
      const t = STOPS[(round >> 1) % STOPS.length];
      const x = seg.ax + (seg.bx - seg.ax) * t + nx * side * 1.4;
      const z = seg.az + (seg.bz - seg.az) * t + nz * side * 1.4;
      if (!free(x, z, 0.25) || !offPaths(x, z, 1.25)) continue;
      if (lanterns.some((l) => Math.hypot(l.x - x, l.z - z) < 4)) continue;
      if (data.props.some((p) => p.type === 'lantern' && Math.hypot(p.x - x, p.z - z) < 3)) continue;
      if (data.structures.some((st) => st.kind === 'lanternPost' && Math.hypot(st.x - x, st.z - z) < 3)) continue;
      lanterns.push({ type: 'lantern', x, z, rot: 0, scale: 1, tint: 0 });
    }
  }

  // The plaza ring: evenly spaced just outside the paving, skipping the mouths of the paths.
  const ring: PropInstance[] = [];
  const slots = RING_BLOSSOMS * 2;
  const start = rng() * Math.PI * 2;
  for (let i = 0; i < slots * 3 && ring.length < slots; i++) {
    // Visit the circle in a stride that spreads early blooms around it instead of filling one arc.
    const a = start + ((i * 7) % (slots * 3)) * ((Math.PI * 2) / (slots * 3));
    const r = 4.95 + (i % 2) * 0.42;
    const x = plaza.x + Math.cos(a) * r;
    const z = plaza.z + Math.sin(a) * r;
    if (!offPaths(x, z, 1.05)) continue;
    if (data.obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 0.3)) continue;
    if (rectDist(data.decorRect, x, z) < 0.5) continue;
    ring.push({ type: 'starbloom', x, z, rot: a, scale: 1.25, tint: GOLD_TINT });
  }

  return { blooms, lanterns, ring };
}
