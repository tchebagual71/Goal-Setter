/**
 * The avatar model: one skeleton, a handful of merged skinned meshes. OWNER: avatar. Plain three.js, no React.
 *
 * `dress()` rebuilds the meshes when the look or outfit changes: every part is placed in its anchor frame, warped onto
 * the body (bodySpace.ts), given bone weights and a baked vertex colour, then merged. What cannot share the one
 * vertex-coloured material stays separate: each patterned garment, clear lenses, and the drawn face. A typical
 * character is 3-5 draw calls. `applyPose()` only writes bone transforms, so it can run every frame.
 */
import * as THREE from 'three';
import { CHARACTER_PATCH, toonGradient } from '../core/three/toon';
import type { AvatarLook, EquippedOutfit, WearSlot } from '../core/types';
import { getItem } from '../content';
import { getWearableModel } from '../content';
import type { Pose } from './anim';
import { armGeo, earGeo, facePatchGeo, facePoint, handGeo, headGeo, legGeo, neckGeo, noseGeo, thumbGeo } from './body';
import {
  BONE_INDEX, BONE_PARENT, BONE_REGION, BONE_REST, BONES, fromAuthoring, HAND, HEAD_UP, HEAD_Y, HIP_Y, influences, physique, REGION, shapeBody, SHOULDER, LEG_X,
  type BoneName, type Physique
} from './bodySpace';
import { browColorOf, createFaceTexture, faceKey, luma, paintFace } from './face';
import { G } from './geo';
import { facialHairParts, hairParts, showsEars, type HairMode } from './hair';
import { shade } from './looks';
import { accessoryParts, bottomParts, expandParts, hatHairMode, hatParts, shoeParts, topParts, underlayer, type Anchor, type MatSlot, type Part, type ResolvedPart } from './parts';
import { patternTexture } from './patterns';
import { hidesBottom, outfitVisual, type Dyes, type OutfitVisual } from './wear';

/** Worn when a slot is empty: the avatar always has comfy basics on. */
const PLAIN_TOP: OutfitVisual = { itemId: '', style: 'tee', color: '#fdf3e1', accent: '#f2c6a0', pattern: 'plain' };
const PLAIN_BOTTOM: OutfitVisual = { itemId: '', style: 'shorts', color: '#8fb3d9', accent: '#6f93b9', pattern: 'plain' };

const DEFAULT_ANCHOR: Partial<Record<WearSlot, Anchor>> = { hat: 'head', shoes: 'legL', glasses: 'head', held: 'handR' };

/* ---------------- content models ---------------- */

const modelParts = new Map<string, Part[] | null>();

/** Parts of a wearable whose geometry ships as data with the item; null when it uses a built-in style. */
export function wearableParts(itemId: string): Part[] | null {
  let parts = modelParts.get(itemId);
  if (parts === undefined) {
    const model = getWearableModel(itemId);
    parts = model
      ? model.parts.flatMap((p): Part[] => {
          const make = (G as unknown as Record<string, ((...a: number[]) => THREE.BufferGeometry) | undefined>)[p.shape];
          if (!make) return [];
          // The item's own default (glasses and held items name their anchor in the data).
          const slot = getItem(itemId)?.outfit?.slot;
          const anchor: Anchor = p.anchor ?? (slot === 'hat' ? 'head' : slot === 'shoes' ? 'legL' : 'torso');
          return [{ geo: make(...p.size), mat: p.mat, anchor, pos: p.pos, rot: p.rot, scl: p.scl, sym: p.sym, flow: 'skirt' }];
        })
      : null;
    // Not remembered when missing: the item data may still be on its way.
    if (parts) modelParts.set(itemId, parts);
  }
  return parts;
}

function partsOf(slot: WearSlot, v: OutfitVisual): Part[] {
  const custom = wearableParts(v.itemId);
  if (custom) return slot === 'top' || slot === 'dress' ? [...underlayer(custom), ...custom] : custom;
  switch (slot) {
    case 'hat':
      return hatParts(v.style);
    case 'top':
    case 'dress':
      return topParts(v.style);
    case 'bottom':
      return bottomParts(v.style);
    case 'shoes':
      return shoeParts(v.style);
    default:
      return accessoryParts(v.style);
  }
}

/** What the worn hat does to the hair. */
export function hairModeFor(hat: OutfitVisual | null): HairMode {
  if (!hat) return 'free';
  return getWearableModel(hat.itemId)?.hair ?? hatHairMode(hat.style);
}

/* ---------------- materials ---------------- */

/** 'world' follows the scene's night lift; 'studio' (previews, thumbnails) is always lit for daytime. */
export type Stage = 'world' | 'studio';

const studioLift = { value: 0 };

function patch(m: THREE.MeshToonMaterial, stage: Stage, key: string, extra?: (s: THREE.WebGLProgramParametersWithUniforms) => void): void {
  m.onBeforeCompile = (s) => {
    CHARACTER_PATCH.apply(s);
    if (stage === 'studio') s.uniforms.uCharLift = studioLift;
    extra?.(s);
  };
  m.customProgramCacheKey = () => key;
}

/** Depth-only offset: the surface is drawn where it is, but tested as if `tuck` metres further from the camera. */
function tuckPatch(s: THREE.WebGLProgramParametersWithUniforms, fixed?: number): void {
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${fixed === undefined ? 'attribute float tuck;' : `const float tuck = ${fixed.toFixed(4)};`}`).replace(
    '#include <project_vertex>',
    `#include <project_vertex>
    vec4 tuckedPos = projectionMatrix * vec4(mvPosition.xyz + normalize(mvPosition.xyz) * tuck, 1.0);
    gl_Position.z = tuckedPos.z / tuckedPos.w * gl_Position.w;`
  );
}

/**
 * Materials (and the textures they use) for one renderer. A renderer leaves a listener on everything it draws, so a
 * preview that comes and goes must not draw with shared objects: they would keep its dead renderer and page nodes
 * alive. The world's kit lives as long as the game; every studio rig has its own and throws it away with itself.
 */
class MaterialKit {
  private readonly materials = new Map<string, THREE.MeshToonMaterial>();
  private readonly textures = new Map<string, THREE.Texture>();
  readonly gradient: THREE.Texture;

  constructor(private readonly stage: Stage) {
    this.gradient = this.own(toonGradient());
  }

  private own(t: THREE.Texture): THREE.Texture {
    if (this.stage === 'world') return t;
    let c = this.textures.get(t.uuid);
    if (!c) {
      c = t.clone();
      c.needsUpdate = true;
      this.textures.set(t.uuid, c);
    }
    return c;
  }

  body(map: THREE.Texture | null, glass: boolean): THREE.MeshToonMaterial {
    const key = `${map?.uuid ?? ''}|${glass ? 1 : 0}`;
    let m = this.materials.get(key);
    if (!m) {
      m = new THREE.MeshToonMaterial({ vertexColors: true, map: map && this.own(map), gradientMap: this.gradient, side: THREE.DoubleSide, transparent: glass, opacity: glass ? 0.2 : 1, depthWrite: !glass });
      patch(m, this.stage, 'avatar', (s) => tuckPatch(s));
      this.materials.set(key, m);
    }
    return m;
  }

  dispose(): void {
    if (this.stage === 'world') return;
    for (const m of this.materials.values()) m.dispose();
    for (const t of this.textures.values()) t.dispose();
  }
}
const worldKit = new MaterialKit('world');

/* ---------------- baking ---------------- */

interface Bucket {
  pos: number[];
  nor: number[];
  col: number[];
  uv: number[];
  tuck: number[];
  skinI: number[];
  skinW: number[];
  idx: number[];
}
const bucket = (): Bucket => ({ pos: [], nor: [], col: [], uv: [], tuck: [], skinI: [], skinW: [], idx: [] });

const M = new THREE.Matrix4();
const NM = new THREE.Matrix3();
const V = new THREE.Vector3();
const NV = new THREE.Vector3();
const E = new THREE.Euler();
const Q = new THREE.Quaternion();
const P0 = new THREE.Vector3();
const S0 = new THREE.Vector3();
const C = new THREE.Color();
const bi: number[] = [];
const bw: number[] = [];

/** Pivots that `space: 'body'` parts are relative to, on the neutral body. */
const BODY_PIVOT: Partial<Record<Anchor, readonly [number, number, number]>> = {
  armL: SHOULDER,
  armR: [-SHOULDER[0], SHOULDER[1], 0],
  handL: [SHOULDER[0], SHOULDER[1] - HAND, 0],
  handR: [-SHOULDER[0], SHOULDER[1] - HAND, 0],
  legL: [LEG_X, HIP_Y, 0],
  legR: [-LEG_X, HIP_Y, 0],
  head: [0, HEAD_Y, 0]
};

function bake(b: Bucket, p: ResolvedPart, color: string, ph: Physique): void {
  const pos = p.geo.getAttribute('position');
  const nor = p.geo.getAttribute('normal');
  const uv = p.geo.getAttribute('uv');
  const sh = p.geo.getAttribute('shade');
  const index = p.geo.getIndex();
  M.compose(P0.set(...p.pos), Q.setFromEuler(E.set(...p.rot)), S0.set(...p.scl));
  if (p.mirror) M.multiply(MIRROR);
  NM.getNormalMatrix(M);
  C.set(color);
  const base = b.pos.length / 3;
  const region = REGION[p.anchor];
  const piv = BODY_PIVOT[p.anchor];
  for (let i = 0; i < pos.count; i++) {
    V.fromBufferAttribute(pos, i).applyMatrix4(M);
    let q: [number, number, number];
    if (p.space === 'body') q = piv ? [V.x + piv[0], V.y + piv[1], V.z + piv[2]] : [V.x, V.y, V.z];
    else q = fromAuthoring(p.anchor, [V.x, V.y, V.z], p.pos);
    const n = influences(p.anchor, q, p.flow, bi, bw);
    const f = shapeBody(region, q, ph);
    b.pos.push(f[0], f[1], f[2]);
    NV.fromBufferAttribute(nor, i).applyMatrix3(NM).normalize();
    b.nor.push(NV.x, NV.y, NV.z);
    b.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    b.tuck.push(p.tuck);
    const k = (sh ? sh.getX(i) : 1) * p.shade;
    b.col.push(C.r * k, C.g * k, C.b * k);
    for (let j = 0; j < 4; j++) {
      b.skinI.push(j < n ? bi[j] : 0);
      b.skinW.push(j < n ? bw[j] : 0);
    }
  }
  const count = index ? index.count : pos.count;
  for (let i = 0; i < count; i += 3) {
    const a = base + (index ? index.getX(i) : i);
    const c = base + (index ? index.getX(i + 1) : i + 1);
    const d = base + (index ? index.getX(i + 2) : i + 2);
    if (p.mirror) b.idx.push(a, d, c);
    else b.idx.push(a, c, d);
  }
}
const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1);

function toBuffer(b: Bucket): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  g.setAttribute('tuck', new THREE.Float32BufferAttribute(b.tuck, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(b.skinI, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(b.skinW, 4));
  g.setIndex(b.idx);
  return g;
}

const IDENTITY = new THREE.Matrix4();
/** Generous bounds: the meshes are never culled, this only spares three from skinning vertices on the CPU. */
const BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 1.4);

export interface RigOptions {
  stage?: Stage;
  /** Pixels per expression in the face atlas (256 in the world, 512 where the face fills the view). */
  faceRes?: number;
  castShadow?: boolean;
}

export class AvatarRig {
  readonly root = new THREE.Group();
  readonly bones: Record<BoneName, THREE.Bone>;
  /** Height of the hip joint and the top of the head, for sitting down and framing cameras. */
  hipY = HIP_Y;
  headY = HEAD_Y;
  private readonly body = new THREE.Group();
  private readonly skeleton: THREE.Skeleton;
  private readonly rest = {} as Record<BoneName, THREE.Vector3>;
  private readonly stage: Stage;
  private readonly kit: MaterialKit;
  private readonly castShadow: boolean;
  private meshes: THREE.SkinnedMesh[] = [];
  private face: THREE.SkinnedMesh | null = null;
  private readonly faceMat: THREE.MeshToonMaterial;
  private readonly faceTex: THREE.DataTexture;
  private readonly faceCols = { value: new THREE.Vector2(0, 0) };
  private faceSig = '';
  private faceShape = '';
  private armOut = 0;
  private holdL = false;
  private holdR = false;
  private hold = 0;

  constructor(o: RigOptions = {}) {
    this.stage = o.stage ?? 'world';
    this.kit = this.stage === 'world' ? worldKit : new MaterialKit(this.stage);
    this.castShadow = !!o.castShadow;
    this.bones = Object.fromEntries(
      BONES.map((n) => {
        const b = new THREE.Bone();
        b.name = n;
        return [n, b];
      })
    ) as Record<BoneName, THREE.Bone>;
    for (const n of BONES) {
      const parent = BONE_PARENT[n];
      if (parent) this.bones[parent].add(this.bones[n]);
      else this.body.add(this.bones[n]);
      this.rest[n] = new THREE.Vector3();
    }
    this.skeleton = new THREE.Skeleton(BONES.map((n) => this.bones[n]));
    this.root.add(this.body);
    this.faceTex = createFaceTexture(o.faceRes ?? 256);
    this.faceMat = new THREE.MeshToonMaterial({ map: this.faceTex, gradientMap: this.kit.gradient, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const cols = this.faceCols;
    patch(this.faceMat, this.stage, 'avatar-face', (s) => {
      // Stay a hair in front of the head it is drawn on, and behind anything over it.
      tuckPatch(s, SKIN_TUCK - 0.0015);
      s.uniforms.uFaceCols = cols;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float facePart;\nuniform vec2 uFaceCols;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((uv.x + mix(uFaceCols.x, uFaceCols.y, facePart)) * 0.25, uv.y);');
    });
  }

  /**
   * Rebuild for a look and outfit. Call only when they change. `show` limits what is built, for thumbnails: just the
   * head with its hair, or just the worn items without the body.
   */
  dress(look: AvatarLook, eq: EquippedOutfit, dyes: Dyes = {}, show: 'all' | 'head' | 'items' = 'all'): void {
    const ph = physique(look);
    this.setRest(ph);
    const vis = (s: WearSlot) => outfitVisual(s, eq[s], dyes);
    const hat = vis('hat');
    const dress = vis('dress');
    const top = dress ?? vis('top') ?? PLAIN_TOP;
    const bottom = dress && hidesBottom(getItem(dress.itemId)) ? null : (vis('bottom') ?? PLAIN_BOTTOM);
    const shoes = vis('shoes');
    const buckets = new Map<string, { b: Bucket; map: THREE.Texture | null; glass: boolean }>();
    const into = (key: string, map: THREE.Texture | null, glass: boolean): Bucket => {
      let e = buckets.get(key);
      if (!e) {
        e = { b: bucket(), map, glass };
        buckets.set(key, e);
      }
      return e.b;
    };
    const fixed: Record<string, string> = {
      skin: look.skin,
      hair: look.hairColor,
      hairDark: shade(look.hairColor, 0.16),
      cover: look.coverColor,
      brow: browColorOf(look),
      tie: '#f49ac1',
      white: '#fbfbf7',
      dark: '#3d3340',
      gold: '#f2c14e',
      glass: '#e6f6ff',
      leaf: '#7cc26b'
    };
    const add = (parts: readonly Part[], anchor: Anchor, v: OutfitVisual | null) => {
      for (const p of expandParts(parts, anchor)) {
        const own = v ?? top;
        const m: MatSlot = p.mat;
        const main = m === 'main' || m === 'mainD' || m === 'under';
        const src = m === 'under' ? top : own;
        const map = main ? patternTexture(src.pattern, src.color, src.accent) : null;
        const color = map ? '#ffffff' : main ? src.color : m === 'accent' ? own.accent : (fixed[m] ?? m);
        const glass = m === 'glass';
        bake(into(map ? `p:${map.uuid}` : glass ? 'glass' : 'solid', map, glass), p, color, ph);
      }
    };

    const mode = hairModeFor(hat);
    const body = show !== 'items';
    const clothes = show !== 'head';
    if (body) add(bodyParts(look, showsEars(look.hairStyle, mode)).filter((p) => clothes || p.anchor === 'head'), 'torso', null);
    // Built-in hoods let the fringe peek out; hoods from content bring their own.
    if (body) add(mode === 'hide' && hat && !wearableParts(hat.itemId) ? hairParts(look.hairStyle, 'free').filter((p) => p.fringe) : hairParts(look.hairStyle, mode), 'head', null);
    if (body) add(facialHairParts(look.facialHair, look.faceShape), 'head', null);
    if (hat && clothes) add(partsOf('hat', hat), 'head', hat);
    if (show === 'all' || (clothes && top !== PLAIN_TOP)) add(partsOf(dress ? 'dress' : 'top', top), 'torso', top);
    if (bottom && (show === 'all' || (clothes && bottom !== PLAIN_BOTTOM))) add(partsOf('bottom', bottom), 'torso', bottom);
    if (show === 'all' || (clothes && shoes)) add(shoes ? partsOf('shoes', shoes) : shoeParts(null), 'legL', shoes);
    this.holdL = false;
    this.holdR = false;
    for (const s of ['glasses', 'neck', 'back', 'held', 'accessory'] as const) {
      const v = vis(s);
      if (!v || !clothes) continue;
      const parts = partsOf(s, v);
      add(parts, DEFAULT_ANCHOR[s] ?? 'torso', v);
      if (s === 'held') {
        this.holdL = parts.some((p) => p.anchor === 'handL');
        this.holdR = parts.some((p) => (p.anchor ?? 'handR') === 'handR');
      }
    }
    // Arms hang further out around wide bodies and full skirts or coats.
    this.armOut = Math.max(0, ph.belly - 1) * 0.55 + (top.style === 'dress' || top.style === 'raincoat' || top.style === 'puffer' ? 0.1 : 0);

    for (const m of this.meshes) {
      this.body.remove(m);
      m.geometry.dispose();
    }
    this.meshes = [];
    for (const { b, map, glass } of buckets.values()) this.meshes.push(this.mesh(toBuffer(b), this.kit.body(map, glass), glass ? 3 : 0));
    this.setFaceShape(look, ph);
    if (this.face) this.face.visible = body;
    const sig = faceKey(look);
    if (sig !== this.faceSig) {
      this.faceSig = sig;
      paintFace(this.faceTex, look);
    }
  }

  private mesh(g: THREE.BufferGeometry, m: THREE.Material, order: number): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(g, m);
    mesh.bind(this.skeleton, IDENTITY);
    mesh.frustumCulled = false;
    mesh.boundingSphere = BOUNDS;
    mesh.renderOrder = order;
    mesh.castShadow = this.castShadow && order === 0;
    this.body.add(mesh);
    return mesh;
  }

  private setFaceShape(look: AvatarLook, ph: Physique): void {
    const key = `${look.faceShape}|${look.height}`;
    if (key === this.faceShape) return;
    this.faceShape = key;
    const src = facePatchGeo(look.faceShape);
    const g = src.clone();
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const lift = shapeBody('head', [0, HEAD_Y, 0], ph)[1];
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + lift);
    const n = p.count;
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      si[i * 4] = BONE_INDEX.head;
      sw[i * 4] = 1;
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    if (this.face) {
      this.body.remove(this.face);
      this.face.geometry.dispose();
    }
    this.face = this.mesh(g, this.faceMat, 2);
  }

  /** Move the bone pivots to the body's proportions and re-bind. */
  private setRest(ph: Physique): void {
    const abs = {} as Record<BoneName, [number, number, number]>;
    for (const n of BONES) abs[n] = shapeBody(BONE_REGION[n], BONE_REST[n], ph);
    for (const n of BONES) {
      const parent = BONE_PARENT[n];
      const o = parent ? abs[parent] : ([0, 0, 0] as const);
      this.rest[n].set(abs[n][0] - o[0], abs[n][1] - o[1], abs[n][2] - o[2]);
      const b = this.bones[n];
      b.position.copy(this.rest[n]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
    this.hipY = abs.legL[1];
    this.headY = abs.head[1] + HEAD_UP;
    // Inverse bind matrices, taken relative to the rig (it may already sit somewhere in a scene).
    const pelvis = this.bones.pelvis;
    this.body.remove(pelvis);
    pelvis.updateMatrixWorld(true);
    this.skeleton.calculateInverses();
    this.body.add(pelvis);
  }

  /** Pick the drawn expression (EYES / MOUTH columns). */
  setFace(eyes: number, mouth: number): void {
    this.faceCols.value.set(eyes, mouth);
  }

  /** Write a pose to the bones. `t` = seconds, for cloth and hair; allocation-free. */
  applyPose(p: Pose, t: number, dt: number): void {
    const b = this.bones;
    const r = this.rest;
    this.root.position.y = p.rootY - p.sit * (this.hipY - 0.1);
    this.root.rotation.y = p.rootYaw;
    b.pelvis.position.x = p.sway;
    // Feet stay planted while the hips shift over them.
    const plant = -p.sway / Math.max(0.15, this.hipY);
    b.legL.rotation.set(p.legLX, p.toeOut, plant + p.legSpread);
    b.legR.rotation.set(p.legRX, -p.toeOut, plant - p.legSpread);
    b.shinL.rotation.x = p.kneeL;
    b.shinR.rotation.x = p.kneeR;
    b.spine.position.y = r.spine.y + p.bob;
    b.spine.rotation.set(p.lean * 0.55, p.twist * 0.4, p.hipRoll);
    b.chest.rotation.set(p.lean * 0.45, p.twist * 0.6, -p.hipRoll * 1.4);
    const inv = 1 / Math.sqrt(Math.max(0.5, p.squash));
    b.spine.scale.set(inv, p.squash, inv);
    b.head.rotation.set(p.headPitch - p.lean * 0.35, p.headYaw - p.twist * 0.7, p.headRoll);

    // A held item: the arm bends to carry it, unless it is up cheering.
    this.hold += ((p.armRZ < -1.2 && p.wave < 0.1 ? 0.35 : 1) - this.hold) * Math.min(1, dt * 8);
    const hr = this.holdR ? this.hold : 0;
    const hl = this.holdL ? this.hold : 0;
    const out = this.armOut;
    const swapWave = this.holdR && !this.holdL;
    const lx = p.armLX * (1 - 0.7 * hl) - 0.32 * hl;
    const rx = p.armRX * (1 - 0.7 * hr) - 0.32 * hr;
    let lz = p.armLZ;
    let rz = p.armRZ;
    let el = p.elbowL;
    let er = p.elbowR;
    // Wave with the free hand.
    if (swapWave && rz < -1.2 && lz < 1) {
      const z = -rz;
      rz = -lz;
      lz = z;
      const e = er;
      er = el;
      el = e;
    }
    b.armL.rotation.set(lx, 0, lz + out);
    b.armR.rotation.set(rx, 0, rz - out);
    el = el * (1 - hl) - 0.85 * hl;
    er = er * (1 - hr) - 0.85 * hr;
    b.foreL.rotation.set(el, 0, -p.elbowIn + (swapWave ? p.wave : 0));
    b.foreR.rotation.set(er, 0, p.elbowIn - (swapWave ? 0 : p.wave));
    // Held things stay upright in the hand.
    b.handL.rotation.set(-(lx + el) * 0.92, 0, -(lz + out) * 0.8);
    b.handR.rotation.set(-(rx + er) * 0.92, 0, -(rz - out) * 0.8);

    const f = p.flutter;
    const flap = Math.sin(t * (2.4 + 7 * f));
    b.cape.rotation.x = 0.05 + f * 0.42 + flap * 0.045 * f + p.lean * 0.4 + p.sit * 0.5;
    const wing = (0.12 + 0.34 * f) * flap;
    b.wingL.rotation.y = 0.3 + wing;
    b.wingR.rotation.y = -0.3 - wing;
    b.tail.rotation.set(0.05 + f * 0.36 + Math.abs(p.bob) * 4 - p.headPitch * 0.6, 0, Math.sin(t * 1.3) * 0.035 - p.headRoll * 0.6 + p.hipRoll * 2 + flap * 0.06 * f);
    b.drape.rotation.set(0.02 + f * 0.16 - p.headPitch * 0.7 + p.lean * 0.3 + flap * 0.03 * f, 0, -p.headRoll * 0.7 + Math.sin(t * 1.1) * 0.012);
  }

  /** Bounds of what `dress` built, in the rest pose. */
  bounds(out = new THREE.Box3()): THREE.Box3 {
    out.makeEmpty();
    for (const m of this.meshes) {
      m.geometry.computeBoundingBox();
      if (m.geometry.boundingBox) out.union(m.geometry.boundingBox);
    }
    return out;
  }

  /** Draw calls and triangles of this character. */
  stats(): { calls: number; triangles: number } {
    const all = [...this.meshes, ...(this.face ? [this.face] : [])];
    return { calls: all.length, triangles: all.reduce((s, m) => s + (m.geometry.index?.count ?? 0) / 3, 0) };
  }

  dispose(): void {
    for (const m of this.meshes) m.geometry.dispose();
    this.face?.geometry.dispose();
    this.faceMat.dispose();
    this.faceTex.dispose();
    this.kit.dispose();
    this.skeleton.dispose();
    this.root.removeFromParent();
  }
}

/** Skin gives way to anything worn within this distance of it. */
const SKIN_TUCK = 0.012;

/** Skin and features that are always there. */
export function bodyParts(look: AvatarLook, ears = true): Part[] {
  const nose = noseGeo(look.nose);
  const at = facePoint(look.faceShape, 0, nose?.y ?? 0, nose?.out ?? 0);
  const ear = facePointEar(look.faceShape);
  const out: Part[] = [
    { geo: headGeo(look.faceShape), mat: 'skin', tuck: SKIN_TUCK, anchor: 'head', space: 'body' },
    { geo: neckGeo(), mat: 'skin', tuck: SKIN_TUCK, anchor: 'torso', space: 'body' },
    { geo: armGeo(), mat: 'skin', tuck: SKIN_TUCK, anchor: 'armL', space: 'body', sym: true },
    { geo: handGeo(), mat: 'skin', tuck: SKIN_TUCK, anchor: 'armL', pos: [0, -HAND + 0.008, 0], space: 'body', sym: true },
    { geo: thumbGeo(), mat: 'skin', tuck: SKIN_TUCK, anchor: 'armL', pos: [0, -HAND + 0.008, -0.008], space: 'body', sym: true },
    { geo: legGeo(), mat: 'skin', tuck: SKIN_TUCK, anchor: 'legL', space: 'body', sym: true }
  ];
  if (ears) out.push({ geo: earGeo(), mat: 'skin', tuck: SKIN_TUCK, anchor: 'head', pos: ear, rot: [0, -0.35, 0.06], sym: true, space: 'body' });
  if (nose) out.push({ geo: nose.geo, mat: 'skin', tuck: SKIN_TUCK, anchor: 'head', pos: at, space: 'body', shade: luma(look.skin) < 0.3 ? 1.35 : 0.95 });
  return out;
}

function facePointEar(shape: AvatarLook['faceShape']): [number, number, number] {
  const wide = shape === 'wide' ? 0.253 : shape === 'oval' ? 0.238 : 0.246;
  return [wide, -0.032, -0.006];
}
