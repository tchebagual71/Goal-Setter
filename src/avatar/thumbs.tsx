/**
 * Small pictures of hair styles, builds and clothes, rendered from the real model. OWNER: avatar.
 * One hidden renderer draws them one at a time between frames and each picture is copied to its own 2D canvas, so a
 * whole grid costs a single WebGL context. Pictures are cached; the renderer is released when nothing needs it.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import type { AvatarLook, EquippedOutfit, ItemId, WearSlot } from '../core/types';
import { getItem } from '../content';
import { canUseWebGL } from './webgl';
import { faceKey } from './face';
import { DEFAULT_LOOK, EMPTY_OUTFIT } from './looks';
import { AvatarRig } from './rig';
import { studioLights } from './studio';
import { putOn, wearSlotOf, type Dyes } from './wear';
import './thumbs.css';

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
  spec: ThumbSpec;
  done: Set<(c: HTMLCanvasElement) => void>;
}
const jobs = new Map<string, Job>();

interface Studio {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  rig: AvatarRig;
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
    studio = { gl, scene, camera: new THREE.PerspectiveCamera(20, 1, 0.05, 30), rig };
  } catch {
    broken = true;
  }
  return studio;
}

function closeStudio(): void {
  if (!studio || jobs.size) return;
  studio.rig.dispose();
  studio.gl.dispose();
  studio.gl.forceContextLoss();
  studio = null;
}

const box = new THREE.Box3();
const size = new THREE.Vector3();
const mid = new THREE.Vector3();

function shoot(s: Studio, spec: ThumbSpec): HTMLCanvasElement | null {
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
  s.gl.render(s.scene, s.camera);
  const out = document.createElement('canvas');
  out.width = PX;
  out.height = PX;
  out.getContext('2d')?.drawImage(s.gl.domElement, 0, 0);
  return out;
}

function tick(): void {
  ticking = false;
  const s = openStudio();
  const t0 = performance.now();
  // A few per frame at most, so scrolling and the big preview stay smooth.
  while (s && jobs.size && performance.now() - t0 < 7) {
    const job = jobs.values().next().value as Job;
    jobs.delete(job.key);
    if (job.done.size === 0) continue;
    const pic = shoot(s, job.spec);
    if (!pic) continue;
    cache.set(job.key, pic);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
    job.done.forEach((f) => f(pic));
  }
  if (!s) jobs.clear();
  if (jobs.size) schedule();
  else {
    if (releaseTimer) clearTimeout(releaseTimer);
    releaseTimer = setTimeout(closeStudio, RELEASE_AFTER_MS);
  }
}
function schedule(): void {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(tick);
}

/** Ask for a picture; returns a cancel function. */
function request(key: string, spec: ThumbSpec, done: (c: HTMLCanvasElement) => void): () => void {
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
export function Thumb({ spec, id, size: css = 64, fallback = null }: { spec: ThumbSpec; id: string; size?: number; fallback?: ReactNode }) {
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

/** For tests. */
export function __resetThumbsForTests(): void {
  cache.clear();
  jobs.clear();
}
