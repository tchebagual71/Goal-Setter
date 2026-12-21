/**
 * Deterministic island generator: IslandDef (seed, biome, palette) → shape, layout, structures, props, obstacles.
 * Pure (no three.js) so it can be unit tested and cached.
 */
import { getIsland } from '../../content';
import { hashString, mulberry32, type Rng } from '../../core/rng';
import type { IslandDef, IslandId, IslandLayout, Vec2 } from '../../core/types';
import { BIOMES, PROP_RADIUS, type BiomeRules, type PropType } from './biomes';
import { makeHarmonics, valueNoise2D } from './noise';
import { placeProps } from './props';
import {
  innerAt,
  radiusAt,
  rectDist,
  segDist,
  waterlineAt,
  type Circle,
  type IslandShape,
  type Plateau,
  type Rect,
  type Segment
} from './shape';

export type StructureKind = 'shop' | 'pier' | 'boat' | 'hut' | 'house' | 'plaza' | 'lanternPost' | 'lanternString' | 'crates';

export interface Structure {
  kind: StructureKind;
  x: number;
  z: number;
  /** Yaw in radians; models face +Z at rot 0. */
  rot: number;
  /** For lantern strings: the other end. */
  to?: Vec2;
  /** Variation index (colors etc.). */
  variant: number;
}

export interface PropInstance {
  type: PropType;
  x: number;
  z: number;
  rot: number;
  scale: number;
  /** Random 0..1 used for color variation. */
  tint: number;
}

export interface StaticObstacle {
  x: number;
  z: number;
  r: number;
}

export interface IslandData extends IslandShape {
  id: IslandId;
  def: IslandDef;
  rules: BiomeRules;
  layout: IslandLayout;
  /** Decor area as a world-space rect (cell edges). */
  decorRect: Rect;
  shopFront: Vec2;
  shopRot: number;
  /** Where the player stands to board at the dock. */
  dockFront: Vec2;
  paths: Segment[];
  structures: Structure[];
  props: PropInstance[];
  obstacles: StaticObstacle[];
  /** Largest island radius (for terrain extents). */
  maxR: number;
  /** Clumps used by flowers and bug spots. */
  flowerPatches: Vec2[];
}

const add = (a: Vec2, b: Vec2, k = 1): Vec2 => ({ x: a.x + b.x * k, z: a.z + b.z * k });
const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

function rectFromCenter(c: Vec2): IslandLayout['decorArea'] {
  const minX = Math.round(c.x) - 6;
  const minZ = Math.round(c.z) - 5;
  return { minX, maxX: minX + 11, minZ, maxZ: minZ + 9 };
}
export function decorWorldRect(a: IslandLayout['decorArea']): Rect {
  return { minX: a.minX - 0.5, maxX: a.maxX + 0.5, minZ: a.minZ - 0.5, maxZ: a.maxZ + 0.5 };
}

interface Reserved extends Circle {
  tag: string;
}

export function generateIsland(def: IslandDef): IslandData {
  const rules = BIOMES[def.biome];
  const rng = mulberry32(def.seed);
  const baseR = 21 + rng() * 3;
  const shapeH = makeHarmonics(rng, [2, 3, 4, 6], [0.06, 0.045, 0.025, 0.012]);
  const beachH = makeHarmonics(rng, [1, 2, 3, 5], [0.32, 0.22, 0.14, 0.08]);
  const dockAngle = Math.PI / 2 + (rng() - 0.5) * 1.1;
  const u: Vec2 = { x: Math.cos(dockAngle), z: Math.sin(dockAngle) };
  const w: Vec2 = { x: -u.z, z: u.x };

  const shape: IslandShape = {
    baseR,
    shapeH,
    beachH,
    beachBias: rules.beachBias,
    dockAngle,
    pond: null,
    plateaus: [],
    flats: [],
    flatRects: [],
    pier: { x: 0, z: 0, dirX: u.x, dirZ: u.z, length: 8, halfWidth: 0.8, deckY: 0.52 },
    noise: valueNoise2D(def.seed ^ 0x5bd1e995)
  };

  // Dock, pier and spawn on the camera-facing beach.
  const wl = waterlineAt(shape, dockAngle);
  const dock: Vec2 = { x: u.x * (wl - 2.0), z: u.z * (wl - 2.0) };
  shape.pier.x = u.x * (wl - 2.6);
  shape.pier.z = u.z * (wl - 2.6);
  const playerSpawn: Vec2 = { x: u.x * (wl - 5.2), z: u.z * (wl - 5.2) };
  const dockFront: Vec2 = { x: u.x * (wl - 3.2), z: u.z * (wl - 3.2) };

  // Plaza near the middle, shop beside it.
  const plaza: Vec2 = { x: u.x * wl * 0.2 + (rng() - 0.5) * 2, z: u.z * wl * 0.2 + (rng() - 0.5) * 2 };
  const side = rng() < 0.5 ? 1 : -1;
  const v: Vec2 = { x: w.x * side, z: w.z * side };
  const shop = add(add(plaza, v, 7), u, -1);
  const toPlaza = { x: plaza.x - shop.x, z: plaza.z - shop.z };
  const tl = Math.hypot(toPlaza.x, toPlaza.z) || 1;
  const shopDir = { x: toPlaza.x / tl, z: toPlaza.z / tl };
  const shopFront = add(shop, shopDir, 2.1);
  const shopRot = Math.atan2(shopDir.x, shopDir.z);

  const pierSeg: Segment = {
    ax: shape.pier.x,
    az: shape.pier.z,
    bx: shape.pier.x + u.x * shape.pier.length,
    bz: shape.pier.z + u.z * shape.pier.length
  };

  const insideInner = (p: Vec2, margin: number): boolean => {
    const th = Math.atan2(p.z, p.x);
    return Math.hypot(p.x, p.z) < innerAt(shape, th) - margin;
  };

  // Decor area: a 12×10 cell rectangle opposite the shop.
  const rectOk = (a: IslandLayout['decorArea']): boolean => {
    const r = decorWorldRect(a);
    const pts: Vec2[] = [];
    for (const fx of [0, 0.5, 1]) for (const fz of [0, 0.5, 1]) pts.push({ x: r.minX + (r.maxX - r.minX) * fx, z: r.minZ + (r.maxZ - r.minZ) * fz });
    if (!pts.every((p) => insideInner(p, 1.2))) return false;
    if (rectDist(r, plaza.x, plaza.z) < 5) return false;
    if (rectDist(r, shop.x, shop.z) < 3.4) return false;
    if (rectDist(r, shopFront.x, shopFront.z) < 1.6) return false;
    if (rectDist(r, playerSpawn.x, playerSpawn.z) < 3) return false;
    if (rectDist(r, dock.x, dock.z) < 3) return false;
    return true;
  };
  let decorArea: IslandLayout['decorArea'] | null = null;
  const decorCandidates: Vec2[] = [];
  for (const k1 of [10, 11, 9.5, 12, 13]) for (const k2 of [0, -2, -4, 2, -6]) decorCandidates.push(add(add(plaza, v, -k1), u, k2));
  for (const k of [9, 10, 11, 12, 13]) for (const k2 of [0, -3, 3]) decorCandidates.push(add(add(plaza, u, -k), v, k2));
  for (const c of decorCandidates) {
    const a = rectFromCenter(c);
    if (rectOk(a)) {
      decorArea = a;
      break;
    }
  }
  if (!decorArea) decorArea = rectFromCenter(add(plaza, u, -9));
  const decorRect = decorWorldRect(decorArea);

  const reserved: Reserved[] = [
    { tag: 'plaza', x: plaza.x, z: plaza.z, r: 4.6 },
    { tag: 'shop', x: shop.x, z: shop.z, r: 2.6 },
    { tag: 'shopFront', x: shopFront.x, z: shopFront.z, r: 1.3 },
    { tag: 'spawn', x: playerSpawn.x, z: playerSpawn.z, r: 2.0 },
    { tag: 'dock', x: dock.x, z: dock.z, r: 2.2 }
  ];

  // Pond.
  if (rules.pond) {
    for (let i = 0; i < 60 && !shape.pond; i++) {
      const th = dockAngle + Math.PI + (rng() - 0.5) * 2.6;
      const pr = 2.6 + rng() * 0.9;
      const rr = radiusAt(shape, th) * (0.38 + rng() * 0.26);
      const c = { x: Math.cos(th) * rr, z: Math.sin(th) * rr };
      if (rr + pr + 2.5 > innerAt(shape, th)) continue;
      if (reserved.some((q) => dist(q, c) < q.r + pr + 2.5)) continue;
      if (rectDist(decorRect, c.x, c.z) < pr + 2.5) continue;
      shape.pond = { x: c.x, z: c.z, r: pr };
    }
  }

  // Plateaus.
  for (let n = 0; n < rules.plateaus; n++) {
    for (let i = 0; i < 80; i++) {
      const th = rng() * Math.PI * 2;
      const pr = 3.6 + rng() * 2.2;
      const rr = radiusAt(shape, th) * (0.2 + rng() * 0.5);
      const c = { x: Math.cos(th) * rr, z: Math.sin(th) * rr };
      const reach = pr + 3;
      if (rr + pr + 1.5 > innerAt(shape, th)) continue;
      if (reserved.some((q) => dist(q, c) < q.r + pr + 2)) continue;
      if (rectDist(decorRect, c.x, c.z) < pr + 2.2) continue;
      if (shape.pond && dist(shape.pond, c) < shape.pond.r + reach + 1) continue;
      if (segDist(pierSeg, c.x, c.z) < reach + 2) continue;
      if (shape.plateaus.some((p) => dist(p, c) < p.r + pr + 5)) continue;
      const h = rules.plateauHeight[0] + rng() * (rules.plateauHeight[1] - rules.plateauHeight[0]);
      const pl: Plateau = { x: c.x, z: c.z, r: pr, h };
      shape.plateaus.push(pl);
      break;
    }
  }

  const spotOk = (c: Vec2, rad: number, innerMargin: number): boolean => {
    if (!insideInner(c, rad + innerMargin)) return false;
    if (reserved.some((q) => dist(q, c) < q.r + rad)) return false;
    if (rectDist(decorRect, c.x, c.z) < rad + 1.2) return false;
    if (shape.pond && dist(shape.pond, c) < shape.pond.r + rad + 1.5) return false;
    for (const p of shape.plateaus) {
      const pd = dist(p, c);
      const onTop = pd < p.r - rad - 0.3;
      if (!onTop && pd < p.r + 3 + rad) return false;
    }
    if (segDist(pierSeg, c.x, c.z) < rad + 2) return false;
    return true;
  };
  const sample = (frac: number): Vec2 => {
    const th = rng() * Math.PI * 2;
    const rr = Math.sqrt(rng()) * radiusAt(shape, th) * frac;
    return { x: Math.cos(th) * rr, z: Math.sin(th) * rr };
  };

  const structures: Structure[] = [];
  const obstacles: StaticObstacle[] = [];

  // Harbor town houses near the shore.
  if (rules.town) {
    let placed = 0;
    for (let i = 0; i < 800 && placed < 4; i++) {
      const th = rng() * Math.PI * 2;
      const rr = innerAt(shape, th) - 3.2;
      const c = { x: Math.cos(th) * rr, z: Math.sin(th) * rr };
      if (!spotOk(c, 2.3, -0.5)) continue;
      structures.push({ kind: 'house', x: c.x, z: c.z, rot: Math.atan2(-c.x, -c.z), variant: placed });
      reserved.push({ tag: 'house', x: c.x, z: c.z, r: 2.6 });
      obstacles.push({ x: c.x, z: c.z, r: 1.9 });
      placed++;
    }
    // Strung lanterns around the plaza.
    const posts: Vec2[] = [];
    for (let k = 0; k < 4; k++) {
      const a = dockAngle + Math.PI / 4 + (k * Math.PI) / 2;
      posts.push({ x: plaza.x + Math.cos(a) * 4.1, z: plaza.z + Math.sin(a) * 4.1 });
    }
    posts.forEach((p, k) => {
      structures.push({ kind: 'lanternPost', x: p.x, z: p.z, rot: 0, variant: 1 });
      obstacles.push({ x: p.x, z: p.z, r: 0.22 });
      const q = posts[(k + 1) % posts.length];
      structures.push({ kind: 'lanternString', x: p.x, z: p.z, rot: 0, to: q, variant: k });
    });
    structures.push({ kind: 'lanternString', x: posts[0].x, z: posts[0].z, rot: 0, to: posts[2], variant: 4 });
    // Crates by the dock.
    const cr = add(add(dock, w, 2.2), u, -0.8);
    structures.push({ kind: 'crates', x: cr.x, z: cr.z, rot: dockAngle, variant: 0 });
    obstacles.push({ x: cr.x, z: cr.z, r: 0.8 });
  }

  // Landmark slots: big, flat, well spaced.
  const landmarkSlots: Vec2[] = [];
  for (const relax of [1, 0.85, 0.72, 0.6]) {
    for (let i = 0; i < 900 && landmarkSlots.length < 7; i++) {
      const c = sample(0.85);
      if (!spotOk(c, 2.8 * relax, 0.6)) continue;
      landmarkSlots.push(c);
      reserved.push({ tag: 'slot', x: c.x, z: c.z, r: 3.6 * relax });
    }
    if (landmarkSlots.length >= 6) break;
  }

  // Villager spots; the first three get a little hut behind them.
  const villagerSpots: Vec2[] = [];
  const huts: Structure[] = [];
  for (const relax of [1, 0.85, 0.7, 0.55]) {
    for (let i = 0; i < 900 && villagerSpots.length < 6; i++) {
      const c = sample(0.85);
      if (!spotOk(c, 1.6 * relax, 0.3)) continue;
      if (huts.length < 3) {
        const dl = Math.hypot(c.x, c.z) || 1;
        const out = { x: c.x / dl, z: c.z / dl };
        const hp = add(c, out, 2.5);
        if (!spotOk(hp, 1.5, 0.2)) continue;
        if (dist(hp, c) < 2) continue;
        huts.push({ kind: 'hut', x: hp.x, z: hp.z, rot: Math.atan2(-out.x, -out.z), variant: huts.length });
        reserved.push({ tag: 'hut', x: hp.x, z: hp.z, r: 1.7 });
      }
      villagerSpots.push(c);
      reserved.push({ tag: 'vspot', x: c.x, z: c.z, r: 2.6 * relax });
    }
    if (villagerSpots.length >= 6) break;
  }

  // The player's home plot (Sprout Cove only). It takes over the spare 7th landmark slot — already big, flat,
  // clear and well spaced — without drawing from the rng, so no other slot, villager spot or hut moved when
  // the home was added (a 7th landmark from an old save simply uses the overflow ring).
  let home: Vec2 | null = null;
  if (def.id === HOME_ISLAND) {
    const spare = landmarkSlots.length > 6 ? landmarkSlots.pop() : undefined;
    home = spare ?? pickHomePlot(decorRect, plaza, [dock, shopFront, ...villagerSpots.slice(0, 3)], (c, rad, margin) => spotOk(c, rad, margin));
    if (!spare) reserved.push({ tag: 'home', x: home.x, z: home.z, r: 3.1 });
    reserved.push({ tag: 'homeDoor', x: home.x, z: home.z + HOME_DOOR_OFFSET, r: 1.5 });
  }

  // Keep landmarks off the shop stall. A slot that crowds it (or stands in front of it, on the camera's side,
  // where a tower would cover the stall) slides to the nearest clear spot a few metres away. This runs after
  // every rng-driven choice above and draws nothing from the rng, so all other slots, villager spots, huts and
  // the home stay exactly where they were.
  landmarkSlots.forEach((slot, i) => {
    if (!crowdsShop(slot, shop)) return;
    const own = reserved.findIndex((q) => q.tag === 'slot' && q.x === slot.x && q.z === slot.z);
    const saved = own >= 0 ? reserved.splice(own, 1)[0] : null;
    let best = null as Vec2 | null;
    for (const rad of [2.8, 2.4, 2.0]) {
      let bestD = Infinity;
      for (let gx = -8; gx <= 8; gx++) {
        for (let gz = -8; gz <= 8; gz++) {
          const c = { x: slot.x + gx * 0.5, z: slot.z + gz * 0.5 };
          const d = Math.hypot(gx, gz) * 0.5;
          if (d >= bestD || d > 4 || crowdsShop(c, shop) || !spotOk(c, rad, 0.6)) continue;
          if (landmarkSlots.some((o, j) => j !== i && dist(o, c) < 4.4)) continue;
          bestD = d;
          best = c;
        }
      }
      if (best) break;
    }
    if (best) landmarkSlots[i] = best;
    if (saved) reserved.splice(own, 0, best ? { ...saved, x: best.x, z: best.z } : saved);
  });

  // Shop, plaza feature, dock pier, boat, dock lanterns, huts.
  structures.push({ kind: 'shop', x: shop.x, z: shop.z, rot: shopRot, variant: 0 });
  obstacles.push({ x: shop.x, z: shop.z, r: 1.45 });
  structures.push({ kind: 'plaza', x: plaza.x, z: plaza.z, rot: dockAngle - Math.PI / 2, variant: 0 });
  obstacles.push({ x: plaza.x, z: plaza.z, r: 1.15 });
  structures.push({ kind: 'pier', x: shape.pier.x, z: shape.pier.z, rot: Math.atan2(u.x, u.z), variant: 0 });
  const boat = add(add({ x: pierSeg.bx, z: pierSeg.bz }, u, -1.6), w, 1.55);
  structures.push({ kind: 'boat', x: boat.x, z: boat.z, rot: Math.atan2(u.x, u.z), variant: 0 });
  for (const sgn of [1, -1]) {
    const lp = add(add(dock, w, 1.35 * sgn), u, -0.4);
    structures.push({ kind: 'lanternPost', x: lp.x, z: lp.z, rot: 0, variant: 0 });
    obstacles.push({ x: lp.x, z: lp.z, r: 0.22 });
  }
  for (const h of huts) {
    structures.push(h);
    obstacles.push({ x: h.x, z: h.z, r: 1.3 });
  }

  // Flattened areas.
  shape.flats = [
    { x: plaza.x, z: plaza.z, r: 4.6 },
    { x: shop.x, z: shop.z, r: 2.6 },
    { x: shopFront.x, z: shopFront.z, r: 1.4 },
    { x: playerSpawn.x, z: playerSpawn.z, r: 1.6 },
    ...landmarkSlots.map((s) => ({ x: s.x, z: s.z, r: 2.8 })),
    ...villagerSpots.map((s) => ({ x: s.x, z: s.z, r: 1.4 })),
    ...huts.map((s) => ({ x: s.x, z: s.z, r: 1.8 })),
    ...structures.filter((s) => s.kind === 'house').map((s) => ({ x: s.x, z: s.z, r: 2.3 })),
    ...(home ? [{ x: home.x, z: home.z, r: 3.0 }, { x: home.x, z: home.z + HOME_DOOR_OFFSET, r: 1.6 }] : [])
  ];
  shape.flatRects = [decorRect];

  // Dirt paths connecting the main spots to the plaza.
  const paths: Segment[] = [];
  const toPlazaSeg = (p: Vec2): Segment => {
    const dx = plaza.x - p.x;
    const dz = plaza.z - p.z;
    const l = Math.hypot(dx, dz) || 1;
    const end = { x: plaza.x - (dx / l) * 3.6, z: plaza.z - (dz / l) * 3.6 };
    return { ax: p.x, az: p.z, bx: end.x, bz: end.z };
  };
  paths.push(toPlazaSeg(dock));
  paths.push(toPlazaSeg(shopFront));
  villagerSpots.slice(0, 3).forEach((s) => paths.push(toPlazaSeg(s)));
  if (home) paths.push(toPlazaSeg({ x: home.x, z: home.z + HOME_DOOR_OFFSET }));

  let maxR = 0;
  for (let i = 0; i < 64; i++) maxR = Math.max(maxR, radiusAt(shape, (i / 64) * Math.PI * 2));

  const layout: IslandLayout = {
    islandId: def.id,
    radius: Math.round(baseR * 10) / 10,
    playerSpawn,
    dock,
    shop,
    plaza,
    villagerSpots,
    landmarkSlots,
    decorArea
  };
  if (home) layout.home = home;

  const data: IslandData = {
    ...shape,
    id: def.id,
    def,
    rules,
    layout,
    decorRect,
    shopFront,
    shopRot,
    dockFront,
    paths,
    structures,
    props: [],
    obstacles,
    maxR,
    flowerPatches: []
  };

  const propRng: Rng = mulberry32(hashString(`${def.id}:props:${def.seed}`));
  const { props, patches } = placeProps(data, reserved, propRng);
  data.props = props;
  data.flowerPatches = patches;
  for (const p of props) {
    const r = PROP_RADIUS[p.type] * p.scale;
    if (r > 0) obstacles.push({ x: p.x, z: p.z, r });
  }
  return data;
}

/** Closest a landmark's centre may stand to the shop: its widest model (sails, ~3.5 m) still leaves walking room. */
export const SHOP_CLEARANCE = 7.5;

/**
 * True when a landmark at `c` would crowd the shop stall: too close, or in the strip in front of it as the
 * (fixed, south-facing) camera sees it, where a tall landmark would stand between the camera and the stall.
 */
export function crowdsShop(c: Vec2, shop: Vec2): boolean {
  const dx = c.x - shop.x;
  const dz = c.z - shop.z;
  if (Math.hypot(dx, dz) < SHOP_CLEARANCE) return true;
  return Math.abs(dx) < 3.2 && dz > 0 && dz < 8.5;
}

/** The island the player's home stands on. */
export const HOME_ISLAND: IslandId = 'sprout-cove';
/** Distance from the plot center to the spot in front of the door (+Z, facing the camera). */
const HOME_DOOR_OFFSET = 2.55;

/**
 * Deterministic home plot: scan spots around the garden (decor area), keep those that are clear and flat
 * with a free doorstep and no path running through, and take the one closest to the plaza.
 */
function pickHomePlot(decorRect: Rect, plaza: Vec2, pathStarts: Vec2[], spotOk: (c: Vec2, rad: number, innerMargin: number) => boolean): Vec2 {
  const cx = (decorRect.minX + decorRect.maxX) / 2;
  const cz = (decorRect.minZ + decorRect.maxZ) / 2;
  const pathSegs: Segment[] = pathStarts.map((p) => ({ ax: p.x, az: p.z, bx: plaza.x, bz: plaza.z }));
  for (const [rad, doorRad, pathGap] of [[2.9, 1.2, 2.6], [2.6, 1.0, 2.2], [2.3, 0.8, 1.4], [2.0, 0.6, 0]] as const) {
    let best: Vec2 | null = null;
    let bestScore = Infinity;
    for (let gx = -18; gx <= 18; gx++) {
      for (let gz = -18; gz <= 18; gz++) {
        const c = { x: Math.round(cx) + gx, z: Math.round(cz) + gz };
        const door = { x: c.x, z: c.z + HOME_DOOR_OFFSET };
        const gardenGap = rectDist(decorRect, c.x, c.z);
        if (gardenGap > 9) continue;
        if (!spotOk(c, rad, 0.4) || !spotOk(door, doorRad, 0)) continue;
        if (pathGap > 0 && pathSegs.some((sg) => segDist(sg, c.x, c.z) < pathGap)) continue;
        const score = dist(c, plaza) + gardenGap * 0.6;
        if (score < bestScore) {
          bestScore = score;
          best = c;
        }
      }
    }
    if (best) return best;
  }
  // Extremely cramped island: sit just behind the garden.
  return { x: Math.round(cx), z: Math.round(decorRect.minZ - 4) };
}

const cache = new Map<IslandId, IslandData>();

/** Cached island data for an island id. */
export function getIslandData(id: IslandId): IslandData {
  let d = cache.get(id);
  if (!d) {
    d = generateIsland(getIsland(id));
    cache.set(id, d);
  }
  return d;
}
