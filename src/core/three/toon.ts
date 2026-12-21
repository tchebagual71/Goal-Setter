/**
 * Shared toon shading helpers. OWNER: lead (src/core).
 * Use `toonMaterial(color)` everywhere so the whole world shares one look and materials are cached.
 */
import * as THREE from 'three';

let gradient: THREE.DataTexture | null = null;

/** 4-step soft gradient for MeshToonMaterial. */
export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  const data = new Uint8Array([110, 110, 110, 255, 170, 170, 170, 255, 225, 225, 225, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

const cache = new Map<string, THREE.MeshToonMaterial>();

export interface ToonOpts {
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
  side?: THREE.Side;
  vertexColors?: boolean;
}

/** Cached toon material for a color + options. Do not mutate the returned material. */
export function toonMaterial(color: string, opts: ToonOpts = {}): THREE.MeshToonMaterial {
  const key = `${color}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? ''}|${opts.opacity ?? 1}|${opts.side ?? 0}|${opts.vertexColors ? 1 : 0}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({
      color: new THREE.Color(color),
      gradientMap: toonGradient(),
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: opts.emissiveIntensity ?? (opts.emissive ? 0.8 : 0),
      transparent: opts.opacity !== undefined && opts.opacity < 1,
      opacity: opts.opacity ?? 1,
      side: opts.side ?? THREE.FrontSide,
      vertexColors: !!opts.vertexColors
    });
    cache.set(key, m);
  }
  return m;
}
