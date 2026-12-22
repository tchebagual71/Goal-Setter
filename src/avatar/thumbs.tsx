/**
 * Small pictures of hair styles, builds, clothes and furnishings, rendered from the real model. OWNER: avatar.
 * One hidden renderer draws them one at a time between frames and each picture is copied to its own 2D canvas, so a
 * whole grid costs a single WebGL context. Pictures are cached; the renderer is released when nothing needs it.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { mergedModel } from '../core/three/PrimitiveModel';
import { toonGradient } from '../core/three/toon';
import type { AvatarLook, EquippedOutfit, ItemId, ModelSpec, WearSlot } from '../core/types';
import { getItem } from '../content';
import { canUseWebGL } from './webgl';
import { faceKey } from './face';
import { DEFAULT_LOOK, EMPTY_OUTFIT } from './looks';
import { AvatarRig } from './rig';
import { studioLights } from './studio';
import { putOn, wearSlotOf, type Dyes } from './wear';
import './thumbs.css';

/** A picture of a primitive model (furniture, decor, landmarks) instead of a character. */
export interface ModelThumbSpec {
  model: ModelSpec;
}

export interface ThumbSpec {
  show: 'all' | 'head' | 'items';
  look: AvatarLook;
  equipped: EquippedOutfit;
  dyes?: Dyes;
  /** Turn of the model, radians. */
  yaw: number;
}

/** Rendered size in device pixels (shown at up to ~72 CSS px). */
const PX = 160;
const CACHE_MAX = 260;
const RELEASE_AFTER_MS = 20_000;

const cache = new Map<string, HTMLCanvasElement>();
interface Job {
  key: string;
  spec: ThumbSpec | ModelThumbSpec;
  done: Set<(c: HTMLCanvasElement) => void>;
}
const jobs = new Map<string, Job>();

interface Studio {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  rig: AvatarRig;
  /** Holds the one primitive model being photographed. */
  prop: THREE.Group;
  /** Own copy of the light ramp: a shared one would keep every closed studio alive through its listeners. */
  gradient: THREE.Texture;
}
let studio: Studio | null = null;
let broken = false;
let ticking = false;
let releaseTimer: ReturnType<typeof setTimeout> | null = null;

function openStudio(): Studio | null {
  if (studio || broken) return studio;
  try {
    const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    gl.setPixelRatio(1);
    gl.setSize(PX, PX, false);
    gl.toneMapping = THREE.NoToneMapping;
    const scene = new THREE.Scene();
    for (const l of studioLights()) scene.add(l);
    const rig = new AvatarRig({ stage: 'studio', faceRes: 256 });
    scene.add(rig.root);
    const prop = new THREE.Group();
    const gradient = toonGradient().clone();
    gradient.needsUpdate = true;
    scene.add(prop);
    studio = { gl, scene, camera: new THREE.PerspectiveCamera(20, 1, 0.05, 60), rig, prop, gradient };
  } catch {
    broken = true;
  }
  return studio;
}

function closeStudio(): void {
  if (!studio || jobs.size) return;
  studio.rig.dispose();
  studio.gradient.dispose();
  studio.gl.dispose();
  studio.gl.forceContextLoss();
  studio = null;
}

const box = new THREE.Box3();
const size = new THREE.Vector3();
const mid = new THREE.Vector3();

function copyPicture(s: Studio): HTMLCanvasElement {
  s.gl.render(s.scene, s.camera);
  const out = document.createElement('canvas');
  out.width = PX;
  out.height = PX;
  out.getContext('2d')?.drawImage(s.gl.domElement, 0, 0);
  return out;
}

const corner = new THREE.Vector3();

/** The model from a little above and to the side, framed by its real outline as the camera sees it. */
function shootModel(s: Studio, spec: ModelThumbSpec): HTMLCanvasElement | null {
  // A copy of the spec: the merged geometry of a furnishing that is only looked at in a list is not worth keeping.
  const mm = mergedModel({ ...spec.model });
  if (!mm.batches.length) return null;
  const { yaw, pitch } = modelView(mm.all);
  mm.all.dispose();
  const parts = mm.batches.map((b) => {
    const mat = b.mat.clone();
    mat.gradientMap = s.gradient;
    return new THREE.Mesh(b.geo, mat);
  });
  s.prop.add(...parts);
  s.prop.rotation.y = yaw;
  s.prop.updateMatrixWorld(true);
  s.rig.root.visible = false;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  // Extents along the camera's right (x), up (cp·y − sp·z) and view (sp·y + cp·z) directions.
  let x0 = Infinity, x1 = -Infinity, u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const m of parts) {
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i += 3) {
      corner.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      const u = cp * corner.y - sp * corner.z;
      const v = sp * corner.y + cp * corner.z;
      x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x);
      u0 = Math.min(u0, u); u1 = Math.max(u1, u);
      v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
  }
  const half = (Math.max(x1 - x0, u1 - u0, 0.1) / 2) * 1.1;
  const d = half / Math.tan((s.camera.fov * Math.PI) / 360) + (v1 - v0) / 2;
  const u = (u0 + u1) / 2;
  const v = (v0 + v1) / 2;
  mid.set((x0 + x1) / 2, cp * u + sp * v, cp * v - sp * u);
  s.camera.position.set(mid.x, mid.y + sp * d, mid.z + cp * d);
  s.camera.lookAt(mid);
  const out = copyPicture(s);
  s.prop.remove(...parts);
  s.rig.root.visible = true;
  for (const m of parts) {
    m.geometry.dispose();
    m.material.dispose();
  }
  return out;
}

function shoot(s: Studio, spec: ThumbSpec | ModelThumbSpec): HTMLCanvasElement | null {
  if ('model' in spec) return shootModel(s, spec);
  s.rig.dress(spec.look, spec.equipped, spec.dyes ?? {}, spec.show);
  s.rig.root.rotation.y = spec.yaw;
  if (spec.show === 'head') {
    // One framing for every head, so styles can be compared at a glance.
    mid.set(0, s.rig.headY - 0.03, 0);
    size.set(0.7, 0.7, 0);
  } else if (spec.show === 'all') {
    mid.set(0, 0.57, 0);
    size.set(1.2, 1.26, 0);
  } else {
    s.rig.bounds(box);
    if (box.isEmpty()) return null;
    box.getCenter(mid);
    box.getSize(size);
    const c = Math.cos(spec.yaw);
    const n = Math.sin(spec.yaw);
    mid.set(mid.x * c + mid.z * n, mid.y, mid.z * c - mid.x * n);
    size.set((Math.abs(size.x * c) + Math.abs(size.z * n)) * 1.08, size.y * 1.08, 0);
  }
  const half = Math.max(size.x, size.y, 0.16) / 2;
  const d = half / Math.tan((s.camera.fov * Math.PI) / 360) + 0.15;
  s.camera.position.set(mid.x, mid.y + d * 0.17, mid.z + d);
  s.camera.lookAt(mid);
  return copyPicture(s);
}

/** Building one picture can take tens of milliseconds, so there is never more than one between two frames. */
function tick(): void {
  ticking = false;
  const wasOpen = studio !== null;
  const s = openStudio();
  if (!s) jobs.clear();
  else if (!wasOpen && jobs.size) {
    // Setting up the studio is a frame's work by itself.
    schedule();
    return;
  }
  // Skip what scrolled away or was closed before its turn.
  for (const job of jobs.values()) {
    if (job.done.size) break;
    jobs.delete(job.key);
  }
  const job = jobs.values().next().value;
  if (s && job) {
    jobs.delete(job.key);
    const pic = shoot(s, job.spec);
    if (pic) {
      cache.set(job.key, pic);
      if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
      job.done.forEach((f) => f(pic));
    }
  }
  if (jobs.size) schedule();
  else {
    if (releaseTimer) clearTimeout(releaseTimer);
    releaseTimer = setTimeout(closeStudio, RELEASE_AFTER_MS);
  }
}

/** Run when the page has a moment to spare; the timeout keeps pictures coming while the world is busy drawing. */
function schedule(): void {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(tick, { timeout: 120 });
    else setTimeout(tick, 0);
  });
}

/** Ask for a picture; returns a cancel function. */
function request(key: string, spec: ThumbSpec | ModelThumbSpec, done: (c: HTMLCanvasElement) => void): () => void {
  const hit = cache.get(key);
  if (hit) {
    // Keep recently used pictures at the end of the cache.
    cache.delete(key);
    cache.set(key, hit);
    done(hit);
    return () => undefined;
  }
  const job = jobs.get(key) ?? { key, spec, done: new Set() };
  job.done.add(done);
  jobs.set(key, job);
  schedule();
  return () => {
    job.done.delete(done);
  };
}

/** Picture of a spec, drawn once it scrolls into view; `fallback` shows until then and without WebGL. */
export function Thumb({ spec, id, size: css = 64, fallback = null }: { spec: ThumbSpec | ModelThumbSpec; id: string; size?: number; fallback?: ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const holder = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  const [ready, setReady] = useState(false);
  const can = canUseWebGL() && !broken;

  useEffect(() => {
    const el = holder.current;
    if (!el || !can || seen) return;
    if (typeof IntersectionObserver === 'undefined') {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setSeen(true), { rootMargin: '120px' });
    io.observe(el);
    return () => io.disconnect();
  }, [can, seen]);

  const latest = useRef(spec);
  latest.current = spec;
  useEffect(() => {
    if (!seen || !can) return;
    return request(id, latest.current, (pic) => {
      const c = ref.current?.getContext('2d');
      if (!c) return;
      c.clearRect(0, 0, PX, PX);
      c.drawImage(pic, 0, 0);
      setReady(true);
    });
  }, [seen, can, id]);

  return (
    <span ref={holder} className="wd-thumb" style={{ width: css, height: css }} aria-hidden="true">
      {!ready && fallback}
      {can && <canvas ref={ref} width={PX} height={PX} className={ready ? 'is-ready' : ''} />}
    </span>
  );
}

/** Head with one feature changed (hair style, face shape, facial hair). */
export function HeadThumb({ look, size: css, yaw = 0.42 }: { look: AvatarLook; size?: number; yaw?: number }) {
  const id = `h|${faceKey(look)}|${look.hairStyle}|${look.hairColor}|${look.coverColor}|${look.faceShape}|${look.nose}|${look.facialHair}|${look.browColor ?? ''}|${yaw}`;
  return <Thumb id={id} size={css} spec={{ show: 'head', look: { ...look, height: 'medium', build: 'medium' }, equipped: EMPTY_OUTFIT, yaw }} />;
}

/** Whole body in the current clothes (build and height options). */
export function BodyThumb({ look, equipped, dyes, size: css }: { look: AvatarLook; equipped: EquippedOutfit; dyes: Dyes; size?: number }) {
  const id = `b|${JSON.stringify([{ ...look, name: '' }, equipped, dyes])}`;
  return <Thumb id={id} size={css} spec={{ show: 'all', look, equipped, dyes, yaw: 0.3 }} />;
}

/** Turn that shows each kind of piece best. */
const ITEM_YAW: Partial<Record<WearSlot, number>> = { back: Math.PI - 0.5, shoes: 0.75, accessory: 0.5, glasses: 0.35 };

/** A piece of clothing on its own, in its dyed colours. */
export function ItemThumb({ itemId, dyes, size: css, fallback }: { itemId: ItemId; dyes?: Dyes; size?: number; fallback?: ReactNode }) {
  const slot = wearSlotOf(getItem(itemId));
  if (!slot) return <>{fallback}</>;
  const d = dyes?.[itemId];
  return (
    <Thumb
      id={`i|${itemId}|${d?.main ?? ''}|${d?.accent ?? ''}`}
      size={css}
      fallback={fallback}
      spec={{ show: 'items', look: DEFAULT_LOOK, equipped: putOn(EMPTY_OUTFIT, slot, itemId), dyes: d ? { [itemId]: d } : undefined, yaw: ITEM_YAW[slot] ?? 0.4 }}
    />
  );
}

let modelIds = 0;
const modelKeys = new WeakMap<ModelSpec, string>();

/** A piece of furniture, a plant, a landmark: the model that stands in the world, from a friendly angle. */
export function ModelThumb({ model, size: css, fallback }: { model: ModelSpec; size?: number; fallback?: ReactNode }) {
  let key = modelKeys.get(model);
  if (!key) {
    key = `m|${++modelIds}`;
    modelKeys.set(model, key);
  }
  return <Thumb id={key} size={css} fallback={fallback} spec={{ model }} />;
}

/** Flat pieces are seen from well above, wall pieces almost straight on, everything else from the side a little. */
function modelView(g: THREE.BufferGeometry): { yaw: number; pitch: number } {
  if (!g.boundingBox) g.computeBoundingBox();
  const b = g.boundingBox;
  if (!b) return { yaw: -0.5, pitch: 0.35 };
  if (b.max.y <= 0.12) return { yaw: -0.35, pitch: 0.95 };
  if (b.min.y < -0.05) return { yaw: -0.3, pitch: 0.12 };
  return { yaw: -0.5, pitch: 0.35 };
}

/** For tests. */
export function __resetThumbsForTests(): void {
  cache.clear();
  jobs.clear();
}
