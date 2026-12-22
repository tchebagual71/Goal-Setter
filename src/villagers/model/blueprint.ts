/**
 * Turns a villager (species, colours, outfit) and their design into a blueprint for the rig: body frame, coloured and
 * weighted parts, face. OWNER: villagers. Pure geometry; called once when a villager appears.
 */
import type { AvatarStyle, Personality, Species } from '../../core/types';
import { primitives as G, sculpt } from '../../avatar';
import { inkFor, type BrowStyle, type FaceSpec } from './face';
import { hatParts, partyHat } from './hats';
import { extraParts, propParts, type Extra, type PropKind } from './extras';
import type { FaceGeoSpec, Frame, Influence, Skin, VBone, VillagerBlueprint, VPart } from './rig';
import { ball, box, cached, gauss, keyOf, leaf, loft, mixHex, orb, shadeHex, smooth, tube, type Ring, type V3 } from './shapes';
import { SPECIES, type SpeciesKit } from './species';

export interface Build {
  /** Overall size (1 = about a metre to the top of the head). */
  scale: number;
  legLen: number;
  torsoH: number;
  girth: number;
  /** 0 straight .. 1 pear. */
  belly: number;
  chest: number;
  head: number;
  neck: number;
  armLen: number;
  armR: number;
  legR: number;
}

export const BASE_BUILD: Build = { scale: 1, legLen: 0.15, torsoH: 0.27, girth: 1, belly: 0.45, chest: 1, head: 1, neck: 0, armLen: 0.2, armR: 0.044, legR: 0.056 };

export type TopStyle = 'tee' | 'tank' | 'sweater' | 'hoodie' | 'dress' | 'overalls' | 'vest' | 'apron' | 'coat' | 'poncho' | 'robe' | 'none';

export interface Design {
  build?: Partial<Build>;
  top: TopStyle;
  /** Second colour of the outfit (shirt under overalls, trim, sash). */
  trim?: string;
  pants?: string;
  extras?: Extra[];
  /** Things for the right and left hand, shown only while an activity uses them. */
  prop?: PropKind;
  propB?: PropKind;
  /** Ear carriage: a lop ear, perked ears. [left x, left z, right x, right z] radians. */
  earRest?: readonly [number, number, number, number];
  earStyle?: string;
  tailStyle?: string;
  face?: Partial<FaceSpec>;
  /** Fur markings understood by some species. */
  marks?: string;
}

/** What the builder needs to know about a character (villagers and visitors both fit). */
export interface Character {
  id: string;
  species: Species;
  personality: Personality;
  colors: { body: string; accent: string; eyes: string };
  outfit: { top: string; hat: AvatarStyle<'hat'> | null; hatColor: string };
}

export interface Palette {
  body: string;
  accent: string;
  top: string;
  trim: string;
  hat: string;
  dark: string;
  white: string;
  pink: string;
  nose: string;
  paw: string;
}

/** Everything a species or accessory builder may touch. */
export interface Ctx {
  parts: VPart[];
  f: Frame;
  b: Build;
  pal: Palette;
  ch: Character;
  design: Design;
  headR: V3;
  headShape: (x: number, y: number, z: number) => number;
  /** Front surface of the head (and muzzle), head-local. */
  headZ: (x: number, y: number) => number;
  muzzleZ: ((x: number, y: number) => number) | null;
  /** Torso half-width and half-depth at a height (fur, without clothes). */
  rx: (y: number) => number;
  rz: (y: number) => number;
  cz: (y: number) => number;
  /** Cloth thickness over the torso at a height (0 where bare). */
  cloth: (y: number) => number;
  handX: number;
  /** Where the eyes are on the head (head-local). */
  eyeAt: { x: number; y: number };
  skin: { body: Skin; arm: Skin; ear: Skin; tail: Skin; head: VBone };
  /** Add a head part (coordinates relative to the head centre). */
  head: (p: Omit<VPart, 'skin' | 'at'> & { skin?: Skin }) => void;
  add: (p: VPart) => void;
}

const two = (out: Influence, a: VBone, b: VBone, t: number): void => {
  out.a = a;
  out.b = b;
  out.t = t;
};

/** Where a ray from the head centre plane at (x, y) meets the shaped head. */
function surfaceZ(r: V3, shape: (x: number, y: number, z: number) => number, x: number, y: number): number {
  let k = 1;
  let z = 0;
  for (let i = 0; i < 6; i++) {
    const q = 1 - Math.pow(x / (r[0] * k), 2) - Math.pow(y / (r[1] * k), 2);
    z = r[2] * k * Math.sqrt(Math.max(0.004, q));
    const ux = x / r[0];
    const uy = y / r[1];
    const uz = z / r[2];
    const l = Math.hypot(ux, uy, uz) || 1;
    k = shape(ux / l, uy / l, uz / l);
  }
  return z;
}

const BROWS: Record<Personality, BrowStyle> = { cheerful: 'soft', sleepy: 'soft', sporty: 'thick', bookish: 'soft', grumpy: 'grumpy', dreamy: 'arched', fancy: 'arched', shy: 'worried' };

export function blueprint(ch: Character, design: Design, o: { party?: boolean } = {}): VillagerBlueprint {
  const kit: SpeciesKit = SPECIES[ch.species] ?? SPECIES.cat;
  const b: Build = { ...BASE_BUILD, ...kit.build, ...design.build };
  const pal: Palette = {
    body: ch.colors.body,
    accent: ch.colors.accent,
    top: ch.outfit.top,
    trim: design.trim ?? mixHex(ch.outfit.top, '#ffffff', 0.55),
    hat: ch.outfit.hatColor,
    dark: '#4a3a33',
    white: '#fffaf2',
    pink: '#f6a7b8',
    nose: '#4a3a33',
    paw: ch.colors.body
  };
  kit.palette?.(pal, ch);

  /* ----- frame ----- */
  const R0 = 0.165 * b.girth;
  const hipY = b.legLen;
  const y0 = hipY - 0.045;
  const shoulderY = hipY + b.torsoH;
  const yTop = shoulderY + 0.03;
  const table: [number, number][] = [
    [0, 0.5],
    [0.1, 0.84],
    [0.3, 1 + 0.1 * b.belly],
    [0.52, 0.97 + 0.04 * b.belly],
    [0.74, 0.8 * b.chest],
    [0.9, 0.6 * b.chest],
    [1, 0.42 * b.chest]
  ];
  const tOf = (y: number) => (y - y0) / (yTop - y0);
  const rx = (y: number) => R0 * sculpt.curve(table, 1, Math.max(0, Math.min(1, tOf(y))));
  const rz = (y: number) => rx(y) * 0.9;
  const cz = (y: number) => 0.016 * b.belly * gauss(tOf(y) - 0.32, 0.26);
  const headR: V3 = [kit.head[0] * b.head, kit.head[1] * b.head, kit.head[2] * b.head];
  const headY = shoulderY + b.neck + headR[1] * 0.76;
  const sx = rx(shoulderY - 0.035) * 0.96;
  const handX = sx + b.armR * 0.7;
  const f: Frame = {
    hipY,
    shoulderY: shoulderY - 0.03,
    shoulderX: sx + b.armR * 0.3,
    elbowY: shoulderY - 0.03 - b.armLen * 0.46,
    handY: shoulderY - 0.03 - b.armLen,
    handX,
    hipX: Math.max(b.legR * 1.02, R0 * 0.5),
    headY,
    headR,
    neckY: shoulderY + b.neck * 0.4 + 0.01,
    ear: [kit.earAt[0] * b.head, kit.earAt[1] * b.head, kit.earAt[2] * b.head],
    jaw: [0, (kit.jawAt?.[1] ?? -0.08) * b.head, (kit.jawAt?.[2] ?? 0.12) * b.head],
    tail: [0, hipY + 0.035, -rz(hipY + 0.035) * 0.86],
    tailLen: kit.tailLen ?? 0.12,
    waistR: rz(hipY),
    top: headY + headR[1] + (kit.topExtra ?? 0.1)
  };

  /* ----- skinning ----- */
  const bodySkin: Skin = (_x, y, _z, out) => two(out, 'pelvis', 'spine', smooth(hipY + 0.01, hipY + 0.11, y));
  const armSkin: Skin = (_x, y, _z, out) => two(out, 'armL', 'foreL', smooth(f.elbowY + 0.028, f.elbowY - 0.028, y));
  const earSkin: Skin = (x, y, z, out) => two(out, 'head', 'earL', smooth(0.03, 0.09, Math.hypot(x - f.ear[0], y - headY - f.ear[1], z - f.ear[2])));
  const tailSkin: Skin = (x, y, z, out) => {
    const d = Math.hypot(x - f.tail[0], y - f.tail[1], z - f.tail[2]);
    if (d < f.tailLen * 0.42) two(out, 'pelvis', 'tail', smooth(0, 0.035, d));
    else two(out, 'tail', 'tail2', smooth(f.tailLen * 0.42, f.tailLen * 0.62, d));
  };

  const parts: VPart[] = [];
  const headShape = kit.headShape ?? (() => 1);
  const hs = (x: number, y: number, z: number) => headShape(x, y, z);
  const headZ = (x: number, y: number) => surfaceZ(headR, hs, x, y);

  /* ----- clothes on the torso ----- */
  const top = design.top;
  const thick = top === 'sweater' || top === 'hoodie' || top === 'coat' ? 0.016 : top === 'none' ? 0 : 0.011;
  const hemT = top === 'none' ? 2 : top === 'sweater' || top === 'hoodie' ? 0.13 : top === 'coat' || top === 'robe' ? 0.02 : top === 'dress' ? 0.3 : top === 'overalls' ? 0.02 : top === 'poncho' ? 0.5 : 0.2;
  const hemY = y0 + hemT * (yTop - y0);
  const collarY = y0 + (top === 'tank' ? 0.84 : 0.93) * (yTop - y0);
  const cloth = (y: number) => (top !== 'none' && y >= hemY && y <= collarY ? thick : 0);

  const ctx: Ctx = {
    parts,
    f,
    b,
    pal,
    ch,
    design,
    headR,
    headShape: hs,
    headZ,
    muzzleZ: null,
    rx,
    rz,
    cz,
    cloth,
    handX,
    eyeAt: { x: kit.eyeX * b.head, y: kit.eyeY * b.head },
    skin: { body: bodySkin, arm: armSkin, ear: earSkin, tail: tailSkin, head: 'head' },
    head: (p) => parts.push({ ...p, at: [0, headY, 0], skin: p.skin ?? 'head' }),
    add: (p) => parts.push(p)
  };

  /* ----- torso ----- */
  const furPaint = kit.bodyPaint?.(ctx);
  const sleeve = top === 'vest' || top === 'overalls' ? pal.trim : pal.top;
  const garment = (x: number, y: number, z: number): string => {
    const t = tOf(y);
    const w = rx(y);
    switch (top) {
      case 'overalls': {
        // Trousers and a bib over a shirt; straps run over the shoulders.
        if (t < 0.46) return pal.top;
        if (t < 0.72 && Math.abs(x) < w * 0.62 && z > 0) return pal.top;
        if (Math.abs(Math.abs(x) - w * 0.5) < 0.022) return pal.top;
        return pal.trim;
      }
      case 'vest':
        return z > 0 && Math.abs(x) < w * (0.2 + 0.25 * smooth(0.5, 0.9, t)) ? pal.trim : pal.top;
      case 'apron':
        return z > 0 && Math.abs(x) < w * 0.72 && t < 0.8 ? pal.trim : t > 0.82 && z > 0 && Math.abs(Math.abs(x) - w * 0.42) < 0.014 ? pal.trim : pal.top;
      case 'sweater':
        // Ribbed hem and a band of trim across the chest.
        return t < hemT + 0.07 ? shadeHex(pal.top, 0.12) : Math.abs(t - 0.62) < 0.045 ? pal.trim : pal.top;
      case 'hoodie':
        return t < hemT + 0.06 ? shadeHex(pal.top, 0.12) : z > 0 && Math.abs(x) < w * 0.5 && t > 0.24 && t < 0.42 ? shadeHex(pal.top, 0.1) : pal.top;
      case 'coat':
        return z > 0 && Math.abs(x) < 0.012 ? shadeHex(pal.top, 0.22) : z > 0 && t > 0.7 && Math.abs(x) < w * 0.45 ? pal.trim : pal.top;
      case 'robe':
        return Math.abs(t - 0.5) < 0.05 ? pal.trim : z > 0 && Math.abs(x + (t - 0.5) * 0.12) < 0.012 && t > 0.5 ? shadeHex(pal.top, 0.2) : pal.top;
      case 'tank':
        return Math.abs(t - 0.5) < 0.03 ? pal.trim : pal.top;
      case 'dress':
        return t > 0.8 ? pal.trim : pal.top;
      default:
        return pal.top;
    }
  };
  const rows = 19;
  const ys: number[] = [];
  for (let i = 0; i < rows; i++) ys.push(y0 + ((yTop - y0) * i) / (rows - 1));
  if (top !== 'none') {
    for (const edge of [hemY, collarY]) {
      if (edge <= y0 || edge >= yTop) continue;
      // A hem is a step: one ring of fur and one of cloth, a hair apart.
      ys.push(edge - 0.0015, edge + (edge === hemY ? 0 : 0.0015));
    }
  }
  ys.sort((p, q) => p - q);
  const wool = kit.wool ?? 0;
  const rings: Ring[] = ys.map((y) => {
    const c = y >= hemY - 0.0005 && y <= collarY + 0.0005 && top !== 'none' ? thick : 0;
    return { y, rx: rx(y) + c, rz: rz(y) + c, cz: cz(y) };
  });
  ctx.add({
    geo: loft(rings, {
      seg: 28,
      bump: wool ? (az, t) => (top === 'none' || t < hemT ? wool * (0.6 + 0.4 * Math.sin(az * 7 + t * 9)) * Math.sin(Math.min(1, t * 1.4) * Math.PI) : 0) : undefined,
      tone: (az, t) => 1 - 0.1 * smooth(0.25, 0, t) - (wool && (top === 'none' || t < hemT) ? 0.07 * (0.5 + 0.5 * Math.sin(az * 7 + t * 9 + Math.PI)) : 0)
    }),
    color: pal.body,
    paint: (x, y, z) => (top !== 'none' && y >= hemY - 0.0005 && y <= collarY + 0.0005 ? garment(x, y, z - cz(y)) : furPaint?.(x, y, z, x, y, z)),
    skin: bodySkin
  });

  // Skirts and long hems hang outside the body.
  if (top === 'dress' || top === 'coat' || top === 'robe' || top === 'poncho') {
    const from = top === 'poncho' ? shoulderY + 0.005 : y0 + (top === 'dress' ? 0.44 : 0.3) * (yTop - y0);
    const to = top === 'poncho' ? shoulderY - b.torsoH * 0.52 : top === 'dress' ? hipY - 0.055 : top === 'robe' ? 0.06 : hipY - 0.07;
    const flare = top === 'dress' ? 0.62 : top === 'poncho' ? 0.75 : top === 'robe' ? 0.22 : 0.16;
    const n = 6;
    const sk: Ring[] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const y = from + (to - from) * u;
      const base = top === 'poncho' ? rx(shoulderY - 0.03) * 0.7 : rx(Math.max(y, y0 + 0.02));
      const out = thick + 0.004 + flare * R0 * (top === 'poncho' ? Math.sin(u * Math.PI * 0.5) : u * u * 0.6 + u * 0.4);
      sk.push({ y, rx: base + out, rz: (base + out) * (top === 'poncho' ? 0.82 : 0.92), cz: cz(y) * (1 - u) });
    }
    ctx.add({
      geo: loft(sk, { seg: 18, capTop: false, capBottom: false, bump: (az, t) => 0.006 * Math.sin(az * 8) * t, tone: (az, t) => 1 - 0.09 * t * (0.5 + 0.5 * Math.sin(az * 8 + 1.2)) }),
      color: pal.top,
      paint: (_x, y) => (y < to + 0.022 ? pal.trim : undefined),
      skin: top === 'poncho' ? 'spine' : bodySkin
    });
  }
  if (top === 'sweater' || top === 'coat' || top === 'hoodie') {
    // A soft roll at the neck.
    ctx.add({ geo: G.torus(rx(collarY) + 0.012, 0.02), color: top === 'coat' ? pal.trim : shadeHex(pal.top, 0.08), pos: [0, collarY + 0.006, cz(collarY)], rot: [Math.PI / 2, 0, 0], scl: [1, 0.9, 1], skin: 'spine' });
  }
  if (top === 'hoodie') {
    ctx.add({ geo: cached('hoodbag', () => orb(0.1, 0.075, 0.07, { w: 12, h: 8 })), color: pal.top, pos: [0, collarY - 0.005, -rz(collarY) - 0.035], rot: [0.5, 0, 0], skin: 'spine' });
  }
  if (top === 'coat') {
    for (const dy of [0.02, 0.075]) ctx.add({ geo: ball(0.012), color: pal.trim, pos: [0.03, hemY + (collarY - hemY) * 0.35 + dy, rz(hemY + 0.1) + cz(hemY + 0.1) + thick + 0.004], skin: bodySkin });
  }

  /* ----- arms ----- */
  const sleeveT = top === 'none' || top === 'tank' || top === 'apron' || top === 'poncho' ? 0 : top === 'tee' || top === 'dress' || top === 'overalls' ? 0.42 : 0.88;
  const armTop = f.shoulderY + 0.012;
  const sleeveY = armTop - (armTop - f.handY) * sleeveT;
  if (kit.arm === 'wing' || kit.arm === 'flipper') {
    const flip = kit.arm === 'flipper';
    const len = b.armLen * (flip ? 1.25 : 1.2);
    ctx.add({
      geo: cached(keyOf('wing', len, flip ? 1 : 0), () =>
        leaf({ h: len, width: (t) => (flip ? 0.052 : 0.07) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)), 0.7) * (1 - 0.35 * t), thick: (t) => 0.022 * (1 - 0.6 * t), rows: 7, seg: 10 })
      ),
      color: kit.wingColor?.(pal) ?? pal.body,
      pos: [f.shoulderX + 0.01, armTop, 0],
      rot: [0, 0.55, Math.PI],
      paint: (_x, y) => (sleeveT > 0 && y > sleeveY ? sleeve : y < f.handY + 0.05 && !flip ? shadeHex(kit.wingColor?.(pal) ?? pal.body, 0.14) : undefined),
      skin: armSkin,
      sym: true
    });
    f.handY = armTop - len;
    f.elbowY = armTop - len * 0.5;
  } else {
    const ar = b.armR;
    ctx.add({
      geo: tube(
        [
          [sx * 0.8, armTop - 0.006, 0],
          [f.shoulderX + ar * 0.1, armTop - 0.02, 0],
          [handX, f.elbowY, 0.004],
          [handX, f.handY + ar * 0.8, 0.012]
        ],
        (t) => ar * (1.0 + 0.1 * Math.sin(t * Math.PI)) + (sleeveT > 0 && t < sleeveT ? thick * 0.75 : 0),
        { seg: 9, steps: 9 }
      ),
      color: pal.body,
      paint: (_x, y) => (sleeveT > 0 && y > sleeveY ? sleeve : undefined),
      skin: armSkin,
      sym: true
    });
    ctx.add({ geo: ball(ar * 1.32, ar * 1.25, ar * 1.3, 10, 8), color: pal.paw, pos: [handX, f.handY, 0.014], skin: 'foreL', sym: true });
  }

  /* ----- legs and feet ----- */
  const lr = b.legR;
  const foot = kit.foot ?? 'paw';
  const legTop = hipY + 0.03;
  const pants = design.pants ?? (top === 'overalls' ? pal.top : undefined);
  ctx.add({
    geo: tube(
      [
        [f.hipX, legTop, 0],
        [f.hipX, hipY * 0.5, 0.002],
        [f.hipX, lr * 0.75, 0.006]
      ],
      (t) => lr * (foot === 'hoof' ? 0.9 - 0.2 * t : 1.04 - 0.06 * t),
      { seg: 9, steps: 6 }
    ),
    color: kit.legColor?.(pal) ?? pal.body,
    paint: (_x, y) => (pants && y > 0.07 ? pants : foot === 'hoof' && y < 0.05 ? pal.dark : undefined),
    skin: 'legL',
    sym: true
  });
  if (foot === 'web') {
    ctx.add({
      geo: cached(keyOf('web', lr), () => orb(lr * 1.5, 0.022, lr * 2.1, { w: 12, h: 6, shape: (x, _y, z) => 1 + (z > 0 ? 0.16 * Math.cos(x * 9) * z : 0) })),
      color: kit.footColor?.(pal) ?? '#f4a640',
      pos: [f.hipX, 0.022, 0.045],
      rot: [0, -0.12, 0],
      skin: 'legL',
      sym: true
    });
  } else if (foot !== 'hoof') {
    ctx.add({
      geo: cached(keyOf('foot', lr), () => orb(lr * 1.16, 0.045, lr * 1.75, { w: 12, h: 8, shape: (_x, y) => (y < -0.3 ? 0.86 : 1) })),
      color: kit.footColor?.(pal) ?? pal.paw,
      pos: [f.hipX, 0.04, 0.03],
      rot: [0, -0.1, 0],
      skin: 'legL',
      sym: true
    });
  }

  /* ----- neck ----- */
  if (b.neck > 0.01) {
    ctx.add({
      geo: tube(
        [
          [0, shoulderY - 0.02, 0],
          [0, headY - headR[1] * 0.5, 0.01]
        ],
        (t) => rx(shoulderY) * (0.78 - 0.14 * t),
        { seg: 12, steps: 4 }
      ),
      color: pal.body,
      skin: (_x, y, _z, out) => two(out, 'spine', 'head', smooth(shoulderY, f.neckY + 0.04, y))
    });
  }

  /* ----- head, by species ----- */
  ctx.head({
    geo: orb(headR[0], headR[1], headR[2], { w: 22, h: 16, shape: hs }),
    color: pal.body,
    paint: kit.headPaint?.(ctx)
  });
  const faceGeo: FaceGeoSpec = { eyeY: kit.eyeY * b.head, mouthY: kit.mouthY * b.head, eyeZ: headZ, mouthZ: headZ };
  kit.buildHead(ctx, faceGeo);
  kit.buildTail?.(ctx);

  /* ----- hat, extras, things to hold ----- */
  const hat = o.party ? partyHat(ctx, kit) : hatParts(ch.outfit.hat, ctx, kit);
  for (const p of hat) ctx.head(p);
  for (const e of design.extras ?? []) extraParts(e, ctx, kit);
  if (design.prop) propParts(design.prop, ctx, 'prop');
  if (design.propB) propParts(design.propB, ctx, 'propB');
  // Sleepy Zs, tucked away until needed.
  for (const bone of ['zA', 'zB'] as const) {
    const at: V3 = [0, headY + headR[1], 0];
    const zc = '#cfc2ff';
    ctx.add({ geo: box(0.085, 0.022, 0.022), color: zc, at, pos: [0, 0.04, 0], skin: bone });
    ctx.add({ geo: box(0.105, 0.022, 0.022), color: zc, at, pos: [0, 0, 0], rot: [0, 0, 0.72], skin: bone });
    ctx.add({ geo: box(0.085, 0.022, 0.022), color: zc, at, pos: [0, -0.04, 0], skin: bone });
  }

  /* ----- face ----- */
  const fur = kit.faceFur?.(pal) ?? pal.body;
  const eyeX = kit.eyeX * b.head;
  const face: FaceSpec = {
    fur,
    muzzle: kit.muzzleColor?.(pal) ?? fur,
    eye: ch.personality === 'sleepy' && kit.eye !== 'big' ? 'sleepy' : kit.eye,
    eyeColor: ch.colors.eyes,
    eyeX,
    eyeSize: (kit.eyeSize ?? 1) * b.head,
    lashes: ch.personality === 'fancy' || ch.personality === 'dreamy',
    brows: BROWS[ch.personality],
    browColor: mixHex(inkFor(fur), fur, 0.25),
    blush: ch.personality === 'grumpy' ? null : '#f58fa6',
    blushX: Math.min(0.185, eyeX + 0.062 * b.head),
    blushY: -0.058 * b.head,
    mouth: kit.mouth,
    ink: inkFor(kit.muzzleColor?.(pal) ?? fur),
    ...kit.face?.(ctx),
    ...design.face
  };
  if (face.mouth === 'none') faceGeo.mouthZ = null;

  return { frame: f, parts, face, faceGeo, scale: b.scale, shadow: Math.max(0.2, R0 * 1.55), earRest: design.earRest };
}
