/**
 * The villager model: one small skeleton, one merged vertex-coloured skinned mesh and one drawn-face mesh (which also
 * carries the blob shadow), so a villager is two draw calls. OWNER: villagers. Plain three.js, no React.
 *
 * `build()` runs when a villager appears: every part is placed, coloured per vertex, given bone weights and merged.
 * `applyPose()` only writes bone transforms and two face columns, so it can run every frame without allocating.
 */
import * as THREE from 'three';
import { CHARACTER_PATCH, toonGradient } from '../../core/three/toon';
import { acquireFaceTexture, FACE_COLS, FACE_ROWS, releaseFaceTexture, type FaceSpec } from './face';
import type { VPose } from './anim';
import type { V3 } from './shapes';

export const VBONES = ['ground', 'pelvis', 'spine', 'head', 'jaw', 'earL', 'earR', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'legR', 'tail', 'tail2', 'prop', 'propB', 'zA', 'zB'] as const;
export type VBone = (typeof VBONES)[number];
const BONE_INDEX = Object.fromEntries(VBONES.map((b, i) => [b, i])) as Record<VBone, number>;
const PARENT: Record<VBone, VBone | null> = {
  ground: null,
  pelvis: null,
  spine: 'pelvis',
  head: 'spine',
  jaw: 'head',
  earL: 'head',
  earR: 'head',
  zA: 'head',
  zB: 'head',
  armL: 'spine',
  foreL: 'armL',
  armR: 'spine',
  foreR: 'armR',
  legL: 'pelvis',
  legR: 'pelvis',
  tail: 'pelvis',
  tail2: 'tail',
  prop: 'foreR',
  propB: 'foreL'
};
const MIRROR_BONE: Partial<Record<VBone, VBone>> = { earL: 'earR', earR: 'earL', armL: 'armR', armR: 'armL', foreL: 'foreR', foreR: 'foreL', legL: 'legR', legR: 'legL', prop: 'propB', propB: 'prop' };

/** Up to two bones per vertex is plenty for these little bodies. */
export interface Influence {
  a: VBone;
  b: VBone;
  /** Weight of `b` (0 = all `a`). */
  t: number;
}
export type Skin = VBone | ((x: number, y: number, z: number, out: Influence) => void);

export interface VPart {
  geo: THREE.BufferGeometry;
  pos?: V3;
  rot?: V3;
  scl?: V3 | number;
  /** Origin of the group the part belongs to (head centre...); `paint` sees coordinates before this is added. */
  at?: V3;
  color: string;
  /** Colour per vertex (markings, stripes, hems). Coordinates are the part's, on the model's left for mirrored copies. */
  paint?: (x: number, y: number, z: number, lx: number, ly: number, lz: number) => string | undefined;
  shade?: number;
  skin: Skin;
  /** Also add a copy mirrored across X (left/right bones swap). */
  sym?: boolean;
}

/** Where the joints are for one body. All in metres, model space (feet on y = 0, facing +Z, +X = the model's left). */
export interface Frame {
  hipY: number;
  shoulderY: number;
  shoulderX: number;
  elbowY: number;
  handY: number;
  handX: number;
  hipX: number;
  /** Head centre and radii. */
  headY: number;
  headR: V3;
  neckY: number;
  /** Ear root on the model's left, relative to the head centre. */
  ear: V3;
  jaw: V3;
  tail: V3;
  tailLen: number;
  /** Torso half-depth at the waist (for sitting and back-worn things). */
  waistR: number;
  /** Top of everything, for bubbles and cameras. */
  top: number;
}

export interface FaceGeoSpec {
  /** Head-local centre height of the eye patch and of the mouth patch. */
  eyeY: number;
  mouthY: number;
  eyeZ: (x: number, y: number) => number;
  /** null: no drawn mouth (beaks). */
  mouthZ: ((x: number, y: number) => number) | null;
  /** Patch half sizes. */
  eyeHalf?: [number, number];
}

export interface VillagerBlueprint {
  frame: Frame;
  parts: VPart[];
  face: FaceSpec;
  faceGeo: FaceGeoSpec;
  /** Overall size. */
  scale: number;
  shadow: number;
  earRest?: readonly [number, number, number, number];
}

export type Stage = 'world' | 'studio';
const studioLift = { value: 0 };
const bodyMats = new Map<Stage, THREE.MeshToonMaterial>();

/** The shared vertex-coloured character material (toon ramp, rim, night floor). One per stage for everyone. */
export function bodyMaterial(stage: Stage): THREE.MeshToonMaterial {
  let m = bodyMats.get(stage);
  if (!m) {
    m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient(), side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      CHARACTER_PATCH.apply(s);
      if (stage === 'studio') s.uniforms.uCharLift = studioLift;
    };
    m.customProgramCacheKey = () => `villager-${stage}`;
    bodyMats.set(stage, m);
  }
  return m;
}

/* ---------------- baking ---------------- */

const M = new THREE.Matrix4();
const NM = new THREE.Matrix3();
const V = new THREE.Vector3();
const NV = new THREE.Vector3();
const E = new THREE.Euler();
const Q = new THREE.Quaternion();
const P0 = new THREE.Vector3();
const S0 = new THREE.Vector3();
const C = new THREE.Color();
const colorCache = new Map<string, [number, number, number]>();
function rgb(hex: string): [number, number, number] {
  let c = colorCache.get(hex);
  if (!c) {
    C.set(hex);
    c = [C.r, C.g, C.b];
    colorCache.set(hex, c);
  }
  return c;
}

interface Bucket {
  pos: number[];
  nor: number[];
  col: number[];
  si: number[];
  sw: number[];
  idx: number[];
}

const inf: Influence = { a: 'pelvis', b: 'pelvis', t: 0 };

function bakePart(b: Bucket, p: VPart, mirror: boolean): void {
  const pos = p.geo.getAttribute('position');
  const nor = p.geo.getAttribute('normal');
  const sh = p.geo.getAttribute('shade');
  const index = p.geo.getIndex();
  const scl = p.scl === undefined ? ([1, 1, 1] as V3) : typeof p.scl === 'number' ? ([p.scl, p.scl, p.scl] as V3) : p.scl;
  M.compose(P0.set(...(p.pos ?? [0, 0, 0])), Q.setFromEuler(E.set(...(p.rot ?? [0, 0, 0]))), S0.set(...scl));
  NM.getNormalMatrix(M);
  const flip = M.determinant() < 0 !== mirror;
  const base = b.pos.length / 3;
  const at = p.at ?? [0, 0, 0];
  const own = rgb(p.color);
  const k0 = p.shade ?? 1;
  for (let i = 0; i < pos.count; i++) {
    V.fromBufferAttribute(pos, i);
    const lx = V.x;
    const ly = V.y;
    const lz = V.z;
    V.applyMatrix4(M);
    const c = p.paint ? p.paint(V.x, V.y, V.z, lx, ly, lz) : undefined;
    const col = c ? rgb(c) : own;
    const x = V.x + at[0];
    const y = V.y + at[1];
    const z = V.z + at[2];
    if (typeof p.skin === 'string') {
      inf.a = p.skin;
      inf.b = p.skin;
      inf.t = 0;
    } else {
      inf.t = 0;
      p.skin(x, y, z, inf);
    }
    NV.fromBufferAttribute(nor, i).applyMatrix3(NM).normalize();
    b.pos.push(mirror ? -x : x, y, z);
    b.nor.push(mirror ? -NV.x : NV.x, NV.y, NV.z);
    const k = (sh ? sh.getX(i) : 1) * k0;
    b.col.push(col[0] * k, col[1] * k, col[2] * k);
    const a = mirror ? (MIRROR_BONE[inf.a] ?? inf.a) : inf.a;
    const bb = mirror ? (MIRROR_BONE[inf.b] ?? inf.b) : inf.b;
    const t = inf.t < 0 ? 0 : inf.t > 1 ? 1 : inf.t;
    b.si.push(BONE_INDEX[a], BONE_INDEX[bb], 0, 0);
    b.sw.push(1 - t, t, 0, 0);
  }
  const count = index ? index.count : pos.count;
  for (let i = 0; i < count; i += 3) {
    const a = base + (index ? index.getX(i) : i);
    const c = base + (index ? index.getX(i + 1) : i + 1);
    const d = base + (index ? index.getX(i + 2) : i + 2);
    if (flip) b.idx.push(a, d, c);
    else b.idx.push(a, c, d);
  }
}

function bakeBody(parts: readonly VPart[]): THREE.BufferGeometry {
  const b: Bucket = { pos: [], nor: [], col: [], si: [], sw: [], idx: [] };
  for (const p of parts) {
    bakePart(b, p, false);
    if (p.sym) bakePart(b, p, true);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(b.si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(b.sw, 4));
  g.setIndex(b.idx);
  return g;
}

/** Eye patch, mouth patch and the shadow blob, sharing the face atlas. `facePart`: 0 eyes, 1 mouth, 2 fixed picture. */
function bakeFace(bp: VillagerBlueprint): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const part: number[] = [];
  const si: number[] = [];
  const idx: number[] = [];
  const fg = bp.faceGeo;
  const hy = bp.frame.headY;
  const patch = (cy: number, hw: number, hh: number, row: number, id: number, zf: (x: number, y: number) => number, W: number, H: number) => {
    const base = pos.length / 3;
    for (let i = 0; i <= H; i++) {
      const y = cy - hh + (2 * hh * i) / H;
      for (let j = 0; j <= W; j++) {
        const x = -hw + (2 * hw * j) / W;
        const z = zf(x, y);
        // Normal from the surface slope, so the patch is lit like the fur under it.
        const e = 0.004;
        const nx = -(zf(x + e, y) - zf(x - e, y)) / (2 * e);
        const ny = -(zf(x, y + e) - zf(x, y - e)) / (2 * e);
        const l = Math.hypot(nx, ny, 1);
        pos.push(x, hy + y, z + 0.0035);
        nor.push(nx / l, ny / l, 1 / l);
        uv.push(j / W, (row + i / H) / FACE_ROWS);
        part.push(id);
        si.push(BONE_INDEX.head, 0, 0, 0);
      }
    }
    for (let i = 0; i < H; i++)
      for (let j = 0; j < W; j++) {
        const a = base + i * (W + 1) + j;
        idx.push(a, a + 1, a + W + 1, a + 1, a + W + 2, a + W + 1);
      }
  };
  const [ew, eh] = fg.eyeHalf ?? [0.21, 0.105];
  patch(fg.eyeY, ew, eh, 2, 0, fg.eyeZ, 14, 8);
  if (fg.mouthZ) patch(fg.mouthY, 0.105, 0.0525, 1, 1, fg.mouthZ, 10, 6);
  // Shadow: a quad on the ground showing the soft blob in the atlas' first fixed cell.
  const s = bp.shadow;
  const base = pos.length / 3;
  for (const [x, z, u, v] of [[-s, -s, 0, 0], [s, -s, 1, 0], [s, s, 1, 1], [-s, s, 0, 1]] as const) {
    pos.push(x, 0.02, z);
    nor.push(0, 1, 0);
    // The blob is square in a 2:1 cell: use its left half.
    uv.push((u * 0.5) / 1, v / FACE_ROWS);
    part.push(2);
    si.push(BONE_INDEX.ground, 0, 0, 0);
  }
  idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('facePart', new THREE.Float32BufferAttribute(part, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  const sw = new Float32Array((pos.length / 3) * 4);
  for (let i = 0; i < sw.length; i += 4) sw[i] = 1;
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(idx);
  return g;
}

const IDENTITY = new THREE.Matrix4();

export interface VRigOptions {
  stage?: Stage;
  /** Pixels across one face cell (192 in the world, 256 where the face fills the view). */
  faceRes?: number;
  shadow?: boolean;
}

export class VillagerRig {
  readonly root = new THREE.Group();
  readonly bones: Record<VBone, THREE.Bone>;
  frame: Frame | null = null;
  private readonly skeleton: THREE.Skeleton;
  private readonly rest = {} as Record<VBone, THREE.Vector3>;
  private readonly stage: Stage;
  private readonly faceRes: number;
  private readonly showShadow: boolean;
  private body: THREE.SkinnedMesh | null = null;
  private face: THREE.SkinnedMesh | null = null;
  private faceMat: THREE.MeshToonMaterial | null = null;
  private faceKey = '';
  /** Resting ear carriage (a lop ear): left x, left z, right x, right z. */
  private earRest: readonly [number, number, number, number] = [0, 0, 0, 0];
  private readonly faceCols = { value: new THREE.Vector2(0, 0) };
  private readonly bounds = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 1.2);

  constructor(o: VRigOptions = {}) {
    this.stage = o.stage ?? 'world';
    this.faceRes = o.faceRes ?? 192;
    this.showShadow = o.shadow !== false;
    this.bones = Object.fromEntries(
      VBONES.map((n) => {
        const b = new THREE.Bone();
        b.name = n;
        return [n, b];
      })
    ) as Record<VBone, THREE.Bone>;
    for (const n of VBONES) {
      const parent = PARENT[n];
      if (parent) this.bones[parent].add(this.bones[n]);
      else this.root.add(this.bones[n]);
      this.rest[n] = new THREE.Vector3();
    }
    this.skeleton = new THREE.Skeleton(VBONES.map((n) => this.bones[n]));
  }

  /** Build (or rebuild) the meshes from a blueprint. */
  build(bp: VillagerBlueprint): void {
    this.clear();
    this.frame = bp.frame;
    this.earRest = bp.earRest ?? [0, 0, 0, 0];
    this.root.scale.setScalar(bp.scale);
    this.setRest(bp.frame);
    this.bounds.center.set(0, bp.frame.top * 0.5, 0);
    this.bounds.radius = bp.frame.top * 0.5 + 0.55;
    this.body = this.mesh(bakeBody(bp.parts), bodyMaterial(this.stage), 0);
    const tex = acquireFaceTexture(bp.face, this.faceRes);
    this.faceKey = tex.key;
    const cols = this.faceCols;
    const mat = new THREE.MeshToonMaterial({ map: tex.texture, gradientMap: toonGradient(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const stage = this.stage;
    mat.onBeforeCompile = (s) => {
      CHARACTER_PATCH.apply(s);
      if (stage === 'studio') s.uniforms.uCharLift = studioLift;
      s.uniforms.uFaceCols = cols;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float facePart;\nuniform vec2 uFaceCols;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vec2((uv.x + mix(uFaceCols.x, uFaceCols.y, step(0.5, facePart)) * step(facePart, 1.5)) / ${FACE_COLS.toFixed(1)}, uv.y);`);
    };
    mat.customProgramCacheKey = () => `villager-face-${stage}`;
    this.faceMat = mat;
    const fg = bakeFace(bp);
    if (!this.showShadow) {
      // Drop the shadow quad (the last two triangles).
      const index = fg.getIndex();
      if (index) fg.setDrawRange(0, index.count - 6);
    }
    this.face = this.mesh(fg, mat, 2);
  }

  private mesh(g: THREE.BufferGeometry, m: THREE.Material, order: number): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(g, m);
    mesh.bind(this.skeleton, IDENTITY);
    // A fixed sphere: cheap culling, and three never has to skin vertices on the CPU to find the bounds.
    mesh.boundingSphere = this.bounds;
    mesh.frustumCulled = true;
    mesh.renderOrder = order;
    this.root.add(mesh);
    return mesh;
  }

  private setRest(f: Frame): void {
    const abs: Record<VBone, V3> = {
      ground: [0, 0, 0],
      pelvis: [0, f.hipY, 0],
      spine: [0, f.hipY + 0.05, 0],
      head: [0, f.neckY, 0],
      jaw: [f.jaw[0], f.headY + f.jaw[1], f.jaw[2]],
      earL: [f.ear[0], f.headY + f.ear[1], f.ear[2]],
      earR: [-f.ear[0], f.headY + f.ear[1], f.ear[2]],
      zA: [0, f.headY + f.headR[1], 0],
      zB: [0, f.headY + f.headR[1], 0],
      armL: [f.shoulderX, f.shoulderY, 0],
      foreL: [f.shoulderX, f.elbowY, 0],
      armR: [-f.shoulderX, f.shoulderY, 0],
      foreR: [-f.shoulderX, f.elbowY, 0],
      legL: [f.hipX, f.hipY, 0],
      legR: [-f.hipX, f.hipY, 0],
      tail: f.tail,
      tail2: [f.tail[0], f.tail[1], f.tail[2] - f.tailLen * 0.5],
      prop: [-f.handX, f.handY, 0.014],
      propB: [f.handX, f.handY, 0.014]
    };
    for (const n of VBONES) {
      const parent = PARENT[n];
      const o = parent ? abs[parent] : ([0, 0, 0] as V3);
      this.rest[n].set(abs[n][0] - o[0], abs[n][1] - o[1], abs[n][2] - o[2]);
      const b = this.bones[n];
      b.position.copy(this.rest[n]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
    // Inverse bind matrices relative to the rig, wherever it sits in a scene.
    const parent = this.root.parent;
    const sc = this.root.scale.x;
    P0.copy(this.root.position);
    Q.copy(this.root.quaternion);
    if (parent) parent.remove(this.root);
    this.root.position.set(0, 0, 0);
    this.root.quaternion.identity();
    this.root.scale.setScalar(1);
    this.root.updateMatrixWorld(true);
    this.skeleton.calculateInverses();
    this.root.scale.setScalar(sc);
    this.root.position.copy(P0);
    this.root.quaternion.copy(Q);
    if (parent) parent.add(this.root);
  }

  /** Pick the drawn expression: an eye column and a mouth column of the atlas. */
  setFace(eyes: number, mouth: number): void {
    this.faceCols.value.set(eyes, mouth);
  }

  /** Write a pose to the bones. Allocation-free. */
  applyPose(p: VPose): void {
    const f = this.frame;
    if (!f) return;
    const b = this.bones;
    const r = this.rest;
    // Sitting puts the seat on the ground (or on `p.seat` metres of bench).
    const down = p.sit * (f.hipY - f.waistR * 0.55 - p.seat) + p.crouch * f.hipY * 0.35;
    b.pelvis.position.set(p.swayX, f.hipY - down + p.hop + p.bob, p.sit * -0.02);
    b.pelvis.rotation.set(p.pitch, p.rootYaw, p.roll);
    const inv = 1 / Math.sqrt(Math.max(0.5, p.squash));
    b.pelvis.scale.set(inv, p.squash, inv);
    b.spine.rotation.set(p.lean, p.twist, p.side);
    b.head.rotation.set(p.headPitch - p.lean * 0.5, p.headYaw - p.twist * 0.6, p.headRoll - p.side * 0.6);
    b.head.position.y = r.head.y + p.headLift;
    b.jaw.rotation.x = p.jaw;
    b.earL.rotation.set(p.earLX + this.earRest[0], 0, -p.earSplay + this.earRest[1]);
    b.earR.rotation.set(p.earRX + this.earRest[2], 0, p.earSplay + this.earRest[3]);
    b.armL.rotation.set(p.armLX, 0, p.armLZ);
    b.armR.rotation.set(p.armRX, 0, -p.armRZ);
    b.foreL.rotation.set(p.foreLX, 0, p.foreLZ);
    b.foreR.rotation.set(p.foreRX, 0, -p.foreRZ);
    b.legL.rotation.set(p.legLX, 0, p.legSplay);
    b.legR.rotation.set(p.legRX, 0, -p.legSplay);
    b.tail.rotation.set(p.tailPitch, p.tailYaw, 0);
    b.tail2.rotation.set(p.tailPitch * 0.6 + p.tailCurl, p.tailYaw * 1.2, 0);
    const ps = p.prop < 0.01 ? 0.0001 : p.prop;
    b.prop.scale.setScalar(ps);
    const pb = p.propB < 0.01 ? 0.0001 : p.propB;
    b.propB.scale.setScalar(pb);
    // Held things stay upright in the hand.
    b.prop.rotation.set(-(p.armRX + p.foreRX) * p.propLevel, 0, (p.armRZ + p.foreRZ) * p.propLevel);
    b.propB.rotation.set(-(p.armLX + p.foreLX) * p.propLevel, 0, -(p.armLZ + p.foreLZ) * p.propLevel);
    // Sleepy Zs drift up from the head and fade by shrinking.
    const za = p.zzz < 0.01 ? 0.0001 : p.zzz * Math.sin(Math.PI * p.zA);
    const zb = p.zzz < 0.01 ? 0.0001 : p.zzz * Math.sin(Math.PI * p.zB);
    b.zA.scale.setScalar(Math.max(0.0001, za));
    b.zB.scale.setScalar(Math.max(0.0001, zb * 0.8));
    b.zA.position.set(r.zA.x + 0.1 + p.zA * 0.16, r.zA.y + 0.02 + p.zA * 0.34, r.zA.z);
    b.zB.position.set(r.zB.x + 0.1 + p.zB * 0.16, r.zB.y + 0.02 + p.zB * 0.34, r.zB.z);
    // The head keeps the Zs upright while it droops.
    b.zA.rotation.set(-b.head.rotation.x, 0, -b.head.rotation.z);
    b.zB.rotation.set(-b.head.rotation.x, 0, -b.head.rotation.z);
  }

  stats(): { calls: number; triangles: number } {
    const all = [this.body, this.face].filter((m): m is THREE.SkinnedMesh => !!m);
    return { calls: all.length, triangles: all.reduce((s, m) => s + (m.geometry.index?.count ?? 0) / 3, 0) };
  }

  private clear(): void {
    for (const m of [this.body, this.face]) {
      if (!m) continue;
      this.root.remove(m);
      m.geometry.dispose();
    }
    this.body = null;
    this.face = null;
    this.faceMat?.dispose();
    this.faceMat = null;
    if (this.faceKey) releaseFaceTexture(this.faceKey);
    this.faceKey = '';
  }

  dispose(): void {
    this.clear();
    this.skeleton.dispose();
    this.root.removeFromParent();
  }
}
