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

/**
 * Uniforms shared by every shader variant below (one object each, so a single write per frame drives all of
 * them). The world writes them from its frame loop; nothing here allocates.
 *  - uTime: seconds, for vertex-shader animation (foliage sway, water, ambient critters).
 *  - uSway: 0..1 foliage sway amount (0 with reduced motion).
 *  - uCharLift: ambient floor added to characters so faces stay readable at night (0 by day).
 *  - uCharRim: strength of the dark silhouette rim on characters.
 */
export const toonUniforms = {
  uTime: { value: 0 },
  uSway: { value: 1 },
  uCharLift: { value: 0 },
  uCharRim: { value: 0.48 }
};

/** A named shader patch applied in `onBeforeCompile`. Materials with the same patch share one program. */
export interface ToonShaderPatch {
  /** Unique, stable name (part of the material and program cache keys). */
  key: string;
  apply(shader: THREE.WebGLProgramParametersWithUniforms): void;
}

/**
 * Gentle wind sway in the vertex shader: the higher a vertex sits above the model origin, the more it leans.
 * The phase comes from the object's (or instance's) world position, so neighbours do not move in step, and every
 * part of one prop (trunk, canopy, snow cap) bends by the same amount at the same height.
 */
export const SWAY_PATCH: ToonShaderPatch = {
  key: 'sway',
  apply(shader) {
    shader.uniforms.uTime = toonUniforms.uTime;
    shader.uniforms.uSway = toonUniforms.uSway;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uSway;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 swOrigin = instanceMatrix[3].xyz;
        #else
          vec3 swOrigin = modelMatrix[3].xyz;
        #endif
        float swH = max(transformed.y, 0.0);
        float swW = uSway * 0.06 * swH / (1.0 + 0.3 * swH);
        float swPh = swOrigin.x * 0.37 + swOrigin.z * 0.29;
        transformed.x += sin(uTime * 1.25 + swPh + transformed.y * 0.35) * swW;
        transformed.z += cos(uTime * 0.95 + swPh * 1.3) * swW * 0.7;`
      );
  }
};

/**
 * Character readability: a soft dark rim where the surface turns away from the camera (reads as an outline, so
 * pale characters do not melt into sand and snow) plus an ambient floor at night.
 */
export const CHARACTER_PATCH: ToonShaderPatch = {
  key: 'character',
  apply(shader) {
    shader.uniforms.uCharLift = toonUniforms.uCharLift;
    shader.uniforms.uCharRim = toonUniforms.uCharRim;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCharLift;\nuniform float uCharRim;')
      .replace(
        '#include <opaque_fragment>',
        `float chFacing = saturate(dot(normalize(vViewPosition), normal));
        outgoingLight += diffuseColor.rgb * uCharLift;
        outgoingLight *= 1.0 - uCharRim * (1.0 - smoothstep(0.05, 0.36, chFacing));
        #include <opaque_fragment>`
      );
  }
};

function applyPatch(m: THREE.Material, patch: ToonShaderPatch): void {
  m.onBeforeCompile = (shader) => patch.apply(shader);
  m.customProgramCacheKey = () => patch.key;
}

export interface ToonOpts {
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
  side?: THREE.Side;
  vertexColors?: boolean;
  /** Blend even at opacity 1 (per-vertex alpha, or a material whose opacity is animated by its owner). */
  transparent?: boolean;
  /** Shader variant (sway, character, water...). */
  shader?: ToonShaderPatch;
}

/** Cached toon material for a color + options. Do not mutate the returned material. */
export function toonMaterial(color: string, opts: ToonOpts = {}): THREE.MeshToonMaterial {
  const key = `${color}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? ''}|${opts.opacity ?? 1}|${opts.side ?? 0}|${opts.vertexColors ? 1 : 0}|${opts.transparent ? 1 : 0}|${opts.shader?.key ?? ''}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({
      color: new THREE.Color(color),
      gradientMap: toonGradient(),
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: opts.emissiveIntensity ?? (opts.emissive ? 0.8 : 0),
      transparent: !!opts.transparent || (opts.opacity !== undefined && opts.opacity < 1),
      opacity: opts.opacity ?? 1,
      side: opts.side ?? THREE.FrontSide,
      vertexColors: !!opts.vertexColors
    });
    if (opts.shader) applyPatch(m, opts.shader);
    cache.set(key, m);
  }
  return m;
}

const characterVariants = new WeakMap<THREE.Material, THREE.Material>();
const characterSet = new WeakSet<THREE.Material>();

/**
 * The character-shaded twin of a toon material (same look + rim and night floor). Cached per source material, so
 * swapping it onto meshes never allocates after the first use. Materials that are not opaque toon materials are
 * returned unchanged (contact shadows, glass, hit areas).
 */
export function characterMaterial<T extends THREE.Material>(base: T): T | THREE.MeshToonMaterial {
  if (characterSet.has(base)) return base;
  const toon = base as unknown as THREE.MeshToonMaterial;
  if (!toon.isMeshToonMaterial || base.transparent || base.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return base;
  let v = characterVariants.get(base) as THREE.MeshToonMaterial | undefined;
  if (!v) {
    v = toon.clone();
    applyPatch(v, CHARACTER_PATCH);
    characterVariants.set(base, v);
    characterSet.add(v);
  }
  return v;
}
