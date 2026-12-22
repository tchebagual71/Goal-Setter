/**
 * Wearable geometry as plain data, plus the small kit the wardrobe files are written with. OWNER: content agent.
 *
 * The content module cannot import three.js or the avatar, so a wearable's design is a list of primitives in the
 * avatar's authoring space (see src/avatar/parts.ts): feet at the origin, facing +Z, meters.
 * - torso: body space (torso spans y 0.245..0.595, radius 0.18 at y 0.33) · head: head center (radius 0.25)
 * - armL/armR: shoulder pivot, hand at y = -0.2 · legL/legR: hip pivot, sole at y = -0.27
 * - handR/handL: palm center, +Y up the arm, +Z forward
 * `shape` + `size` are exactly the avatar geometry helpers `G.<shape>(...size)`.
 */
import type { IslandId, ItemDef, ItemId, OutfitPattern, OutfitSlot, Rarity, Season, WearSlot } from '../../core/types';
import type { Source } from './make';

export type V3 = [number, number, number];
export type WearableShape =
  | 'sphere' | 'hemi' | 'cyl' | 'cone' | 'torus' | 'capsule' | 'rbox' | 'ico' | 'halfCyl' | 'backShell' | 'torso' | 'hips';
export type WearableAnchor =
  | 'torso' | 'head' | 'armL' | 'armR' | 'handL' | 'handR' | 'legL' | 'legR' | 'cape' | 'wingL' | 'wingR' | 'tail';
/** 'main'/'mainD'/'accent' take the item's (dyeable) colors, mainD being double sided; a hex string is a fixed trim color. */
export type WearableMat = 'main' | 'mainD' | 'accent' | 'skin' | 'white' | 'dark' | 'gold' | 'glass' | 'leaf' | `#${string}`;

export interface WearablePart {
  shape: WearableShape;
  size: number[];
  mat: WearableMat;
  /** Defaults by slot: hat = head, shoes = legL, everything else = torso. */
  anchor?: WearableAnchor;
  pos?: V3;
  rot?: V3;
  scl?: V3;
  /** Also emit a mirrored copy (x negated, L/R anchors swapped). */
  sym?: boolean;
}

export interface WearableModel {
  parts: WearablePart[];
  /** Headwear only: how it treats the hair underneath. */
  hair?: 'show' | 'flatten' | 'hide';
  /** Names of the dyeable parts, for the dye UI: `main` recolors outfit.color, `accent` recolors outfit.accent. */
  dye: { main: string; accent?: string };
}

/** What a piece is, finer than the save-compatible outfit slot. */
export type WearableKind =
  | 'top' | 'onepiece' | 'outerwear' | 'bottom' | 'shoes' | 'headwear' | 'glasses' | 'neckwear' | 'bag' | 'held' | 'back' | 'trinket';

export const KIND_SLOT: Record<WearableKind, OutfitSlot> = {
  top: 'top', onepiece: 'top', outerwear: 'top', bottom: 'bottom', shoes: 'shoes', headwear: 'hat',
  glasses: 'accessory', neckwear: 'accessory', bag: 'accessory', held: 'accessory', back: 'accessory', trinket: 'accessory'
};
/** Where the avatar wears each kind, so a scarf, a bag, glasses and a held item can be worn together. */
export const KIND_WEAR = {
  top: 'top', onepiece: 'dress', outerwear: 'top', bottom: 'bottom', shoes: 'shoes', headwear: 'hat',
  glasses: 'glasses', neckwear: 'neck', bag: 'back', held: 'held', back: 'back', trinket: 'accessory'
} as const satisfies Record<WearableKind, WearSlot>;

export interface WardrobeRow {
  kind: WearableKind;
  key: string;
  name: string;
  desc: string;
  /** Nearest built-in style key: drawn where a renderer or icon does not know the custom model. */
  like: string;
  color: string;
  accent: string;
  pattern?: OutfitPattern;
  rarity: Rarity;
  price: number;
  /** Lifetime stars before it is sold. Island sets start at their island's star cost. */
  stars: number;
  /** Defaults to the shop alone. */
  sources?: Source[];
  /** One-pieces that draw their own trouser legs. */
  ownLegs?: boolean;
  model: WearableModel;
}

export interface WardrobeSetDef {
  id: string;
  name: string;
  blurb: string;
  /** The island this set belongs to (its pieces unlock with that island). */
  islandId?: IslandId;
  /** Seasonal sets are sold only in this season. */
  season?: Season;
  rows: WardrobeRow[];
}

const SLOT_WORD: Record<OutfitSlot, string> = { hat: 'hat', top: 'top', bottom: 'bottom', shoes: 'shoes', accessory: 'acc' };

export const wardrobeItemId = (r: Pick<WardrobeRow, 'kind' | 'key'>): ItemId => `outfit_${SLOT_WORD[KIND_SLOT[r.kind]]}_${r.key}`;

export function wardrobeItem(r: WardrobeRow, season?: Season): ItemDef {
  const def: ItemDef = {
    id: wardrobeItemId(r),
    name: r.name,
    category: 'outfit',
    rarity: r.rarity,
    description: r.desc,
    price: r.price,
    unlockStars: r.stars,
    sources: r.sources ?? ['shop'],
    outfit: {
      slot: KIND_SLOT[r.kind], style: r.like, color: r.color, accent: r.accent, pattern: r.pattern ?? 'plain',
      wear: KIND_WEAR[r.kind], dye: { ...r.model.dye }, ...(r.kind === 'onepiece' ? { legs: r.ownLegs ? 'hide' as const : 'show' as const } : {})
    },
    iconColor: r.color
  };
  if (season) def.seasons = [season];
  return def;
}

/* ------------------------------------------------------------------ */
/* Primitive shorthands: (size..., material, position, options)        */
/* ------------------------------------------------------------------ */

export interface Opt {
  r?: V3;
  s?: V3;
  at?: WearableAnchor;
  sym?: boolean;
}
const part = (shape: WearableShape, size: number[], mat: WearableMat, pos: V3, o: Opt = {}): WearablePart => {
  const p: WearablePart = { shape, size, mat, pos };
  if (o.r) p.rot = o.r;
  if (o.s) p.scl = o.s;
  if (o.at) p.anchor = o.at;
  if (o.sym) p.sym = true;
  return p;
};

export const ball = (r: number, mat: WearableMat, pos: V3, o?: Opt) => part('sphere', [r, 10, 8], mat, pos, o);
/** Smoother ball for large surfaces. */
export const orb = (r: number, mat: WearableMat, pos: V3, o?: Opt) => part('sphere', [r, 18, 12], mat, pos, o);
export const dome = (r: number, mat: WearableMat, pos: V3, o?: Opt) => part('hemi', [r], mat, pos, o);
export const tube = (top: number, bottom: number, h: number, mat: WearableMat, pos: V3, o?: Opt, seg = 16) => part('cyl', [top, bottom, h, seg], mat, pos, o);
export const cone = (r: number, h: number, mat: WearableMat, pos: V3, o?: Opt, seg = 10) => part('cone', [r, h, seg], mat, pos, o);
export const ring = (R: number, t: number, mat: WearableMat, pos: V3, o?: Opt, arc?: number) => part('torus', arc === undefined ? [R, t] : [R, t, arc], mat, pos, o);
export const pill = (r: number, len: number, mat: WearableMat, pos: V3, o?: Opt) => part('capsule', [r, len], mat, pos, o);
export const box = (w: number, h: number, d: number, mat: WearableMat, pos: V3, o?: Opt) => part('rbox', [w, h, d], mat, pos, o);
export const gem = (r: number, mat: WearableMat, pos: V3, o?: Opt) => part('ico', [r, 0], mat, pos, o);
export const brim = (r: number, h: number, mat: WearableMat, pos: V3, o?: Opt) => part('halfCyl', [r, h], mat, pos, o);
export const drape = (top: number, bottom: number, h: number, mat: WearableMat, pos: V3, o?: Opt) => part('backShell', [top, bottom, h], mat, pos, o);
/** A flat leaf or petal pointing up along its own Y. */
export const leaf = (r: number, mat: WearableMat, pos: V3, r3: V3 = [0, 0, 0], o: Opt = {}) => part('sphere', [r, 8, 6], mat, pos, { ...o, r: r3, s: o.s ?? [0.55, 1, 0.2] });

const Q = Math.PI / 2;
/** Lay a ring flat (torus normal along Y), or turn a tube to face +Z. */
export const FLAT: V3 = [Q, 0, 0];

/** `tilt` followed by a spin about the part's own Y axis, as XYZ Euler angles; also returns that Y axis. */
function spun([x, y, z]: V3, spin: number): { rot: V3; axis: V3 } {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  const [c, s] = [Math.cos(spin), Math.sin(spin)];
  const m11 = c * cy * cz - s * sy;
  const m12 = -cy * sz;
  const m13 = s * cy * cz + c * sy;
  const m23 = s * (cx * sz + sx * cz * sy) - c * sx * cy;
  const m33 = s * (sx * sz - cx * cz * sy) + c * cx * cy;
  return {
    rot: [Math.atan2(-m23, m33), Math.asin(Math.max(-1, Math.min(1, m13))), Math.atan2(-m12, m11)],
    axis: [m12, cx * cz - sx * sz * sy, sx * cz + cx * sz * sy]
  };
}
/** Rotation for a part placed around the body: face outward along `yaw`, then tip its top outward (+) or inward (-). */
export const facing = (yaw: number, pitch = 0): V3 => [
  Math.atan2(Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)),
  Math.asin(Math.max(-1, Math.min(1, Math.sin(yaw) * Math.cos(pitch)))),
  Math.atan2(-Math.sin(yaw) * Math.sin(pitch), Math.cos(yaw))
];
/** A blossom facing +Z, or along the +Y axis of `tilt`: two five-sided petal discs and a center (3 parts). */
export const bloom = (r: number, petal: WearableMat, center: WearableMat, [x, y, z]: V3, at?: WearableAnchor, tilt: V3 = FLAT): WearablePart[] => {
  const { rot, axis } = spun(tilt, Math.PI / 5);
  const k = r * 0.18;
  return [
    part('cyl', [r, r * 0.8, r * 0.3, 5], petal, [x, y, z], { r: tilt, at }),
    part('cyl', [r * 0.85, r * 0.7, r * 0.42, 5], petal, [x, y, z], { r: rot, at }),
    part('sphere', [r * 0.38, 8, 6], center, [x + axis[0] * k, y + axis[1] * k, z + axis[2] * k], { at })
  ];
};
/** A four-point sparkle (2 parts). */
export const sparkle = (r: number, mat: WearableMat, pos: V3, at?: WearableAnchor): WearablePart[] => [
  part('ico', [r, 0], mat, pos, { s: [0.32, 1.25, 0.32], at }),
  part('ico', [r, 0], mat, pos, { s: [1, 0.32, 0.32], at })
];

/* ------------------------------------------------------------------ */
/* Garment blocks                                                      */
/* ------------------------------------------------------------------ */

export const body = (mat: WearableMat, k = 1): WearablePart => part('torso', [], mat, [0, 0, 0], { s: [k, 1, 0.86 * k] });
/** Jacket shell with an open front of `gap` radians. */
export const jacket = (mat: WearableMat, gap = 0.6, k = 1.09): WearablePart => part('torso', [gap], mat, [0, 0, 0], { s: [k, 1.01, 0.861 * k] });
export const hips = (mat: WearableMat): WearablePart => part('hips', [], mat, [0, 0, 0], { s: [1, 1, 0.88] });
/**
 * Flared panel around the body from y = `from` down to y = `to`. A panel that starts at the waist is widened
 * and raised just enough to cover the waistband of whatever bottom is worn under it.
 */
export const skirt = (rTop: number, rBottom: number, from: number, to: number, mat: WearableMat, seg = 20): WearablePart => {
  const waist = from > 0.33;
  const top = waist ? Math.max(from, 0.352) : from;
  return tube(waist ? Math.max(rTop, 0.191) : rTop, rBottom, top - to, mat, [0, (top + to) / 2, 0], { s: [1, 1, 0.92] }, seg);
};
/** Thin band around the body at height y; at the waist it sits over a `skirt` panel. */
export const belt = (r: number, y: number, h: number, mat: WearableMat, z = 0.92): WearablePart =>
  tube(y > 0.342 && y < 0.4 ? Math.max(r, 0.196) : r, y > 0.342 && y < 0.4 ? Math.max(r, 0.198) : r, h, mat, [0, y, 0], { s: [1, 1, z] }, 20);

const ARMS: Opt = { at: 'armL', sym: true };
export const sleeve = (kind: 'cap' | 'short' | 'elbow' | 'long' | 'bell' | 'puff', mat: WearableMat, cuff?: WearableMat): WearablePart[] => {
  const c = (r: number, y: number, h = 0.022) => (cuff ? [tube(r, r, h, cuff, [0, y, 0], ARMS, 12)] : []);
  switch (kind) {
    case 'cap': return [ball(0.068, mat, [0, -0.015, 0], { ...ARMS, s: [1, 0.8, 1] })];
    case 'short': return [tube(0.058, 0.07, 0.108, mat, [0, -0.033, 0], ARMS, 12), ...c(0.073, -0.084)];
    case 'elbow': return [tube(0.058, 0.071, 0.143, mat, [0, -0.051, 0], ARMS, 12), ...c(0.074, -0.118)];
    case 'long': return [tube(0.058, 0.066, 0.19, mat, [0, -0.075, 0], ARMS, 12), ...c(0.069, -0.163, 0.026)];
    case 'bell': return [tube(0.056, 0.108, 0.195, mat, [0, -0.078, 0], ARMS, 14), ...c(0.111, -0.172, 0.018)];
    case 'puff': return [ball(0.088, mat, [0, -0.04, 0], { ...ARMS, s: [1, 0.95, 1] }), ...c(0.066, -0.115)];
  }
};
/** Trouser legs from the hip down to `len` (0.09 shorts .. 0.21 full length). */
export const legs = (top: number, bottom: number, len: number, mat: WearableMat, hem?: WearableMat): WearablePart[] => [
  tube(top, bottom, len, mat, [0, -len / 2, 0], FEET, 12),
  ...(hem ? [tube(bottom + 0.004, bottom + 0.004, 0.024, hem, [0, -len + 0.012, 0], FEET, 12)] : [])
];
export const buttons = (n: number, mat: WearableMat, from = 0.5, step = 0.06, x = 0, z = 0.15): WearablePart[] =>
  Array.from({ length: n }, (_, i) => part('sphere', [0.013, 8, 6], mat, [x, from - i * step, z + Math.min(i, 2) * 0.005]));
/** Two flat collar points at the neck. */
export const collar = (mat: WearableMat, w = 0.075): WearablePart => box(w, 0.045, 0.02, mat, [0.045, 0.53, 0.122], { r: [-0.55, 0.25, -0.45], sym: true });

/** Options for a part on both feet. */
export const FEET: Opt = { at: 'legL', sym: true };
/** Rounded shoe upper; tall ones sit higher so they never show through the sole. */
export const foot = (mat: WearableMat, s: V3 = [0.95, 0.62, 1.32]): WearablePart => part('sphere', [0.07, 12, 10], mat, [0, Math.max(-0.232, -0.266 + 0.07 * s[1]), 0.022], { ...FEET, s });
export const sole = (mat: WearableMat, h = 0.02): WearablePart => tube(0.074, 0.074, h, mat, [0, -0.272 + h / 2, 0.022], { ...FEET, s: [0.98, 1, 1.36] }, 12);
export const shaft = (rTop: number, rBottom: number, h: number, mat: WearableMat): WearablePart => tube(rTop, rBottom, h, mat, [0, -0.235 + h / 2, 0], FEET, 12);

/**
 * Close-fitting hood that leaves the face free (pair with hair: 'hide'): a deep dome behind the head and a collar in
 * front of it that ends in a flat cut, so the edge crosses the head cleanly instead of grazing it.
 */
export const wrapHood = (mat: WearableMat): WearablePart[] => [
  dome(0.3, mat, [0, 0, 0.06], { r: [-Q, 0, 0], s: [1, 1.3, 1] }),
  tube(0.215, 0.3, 0.09, mat, [0, 0, 0.105], { r: FLAT }, 24)
];
/** Rolled edge around the face opening of `wrapHood`. */
export const hoodEdge = (mat: WearableMat, t = 0.02): WearablePart => ring(0.212, t, mat, [0, 0, 0.15]);
/** Rolled hem where a head wrap meets the brow and nape; `y` is its height at the middle of the head, `lean` how much higher the front is. */
export const wrapHem = (mat: WearableMat, y: number, lean = 0.33): WearablePart => ring(0.254, 0.021, mat, [0, y, 0], { r: [Q - lean, 0, 0] });
/** Arms of a pair of glasses, hugging the head from the frame's outer edge back to the ears. */
export const temples = (mat: WearableMat, y = -0.015): WearablePart => ring(0.2615, 0.0062, mat, [0, y, 0], { at: 'head', r: [Q, 0, -0.05], sym: true }, 1.05);
/** Flat strap around the back of the head from one side of the eyewear to the other; `gap` is the half angle left open in front. */
export const headStrap = (mat: WearableMat, y: number, R = 0.258, gap = 0.52, t = 0.007): WearablePart =>
  ring(R, t, mat, [0, y, 0], { at: 'head', r: [Q, 0, Q + gap], s: [1, 1, 2] }, Math.PI * 2 - gap * 2);
/** Diagonal strap from the right shoulder to the left hip. */
export const strap = (mat: WearableMat, t = 0.012): WearablePart => ring(0.2, t, mat, [0, 0.42, 0], { r: [-Q, 0.75, 0], s: [1.03, 0.86, 1] });

const LEAN = 0.58;
/** A point `t` meters up a stick held in the right hand; the stick leans outward so it clears the head and hair. */
export const onStick = (t: number, side = 0, front = 0, lean = LEAN): V3 => [
  -Math.sin(lean) * t - Math.cos(lean) * side, Math.cos(lean) * t - Math.sin(lean) * side, 0.05 + front
];
/** Options for a part in (or hanging from) the right hand; the palm is the origin. */
export const HAND: Opt = { at: 'handR' };
/** Options for a part turned to follow the stick. */
export const ALONG = (lean = LEAN): Opt => ({ ...HAND, r: [0, 0, lean] });
export const stick = (from: number, to: number, r: number, mat: WearableMat, lean = LEAN, front = 0): WearablePart =>
  tube(r, r, to - from, mat, onStick((from + to) / 2, 0, front, lean), ALONG(lean), 8);
