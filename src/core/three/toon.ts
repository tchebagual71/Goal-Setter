/**
 * Shared toon shading helpers. OWNER: lead (src/core).
 * Use `toonMaterial(color)` everywhere so the whole world shares one look and materials are cached.
 */
import * as THREE from 'three';

let gradient: THREE.DataTexture | null = null;

/**
 * Light bands, from a face turned away from the sun to one turned toward it (8 texels, each a quarter of the
 * N·L range): one shade tone for everything facing away, two half-tones as a form turns into the light, then
 * full light. Shade is where the world grade lays the island's ink, so the steps read as paint, not as grey.
 */
export const TOON_BANDS: readonly number[] = [0.47, 0.47, 0.47, 0.5, 0.64, 0.84, 1, 1];

/** Stepped light ramp for MeshToonMaterial (shared by every toon material). */
export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  const data = new Uint8Array(TOON_BANDS.length * 4);
  TOON_BANDS.forEach((v, i) => {
    const b = Math.round(v * 255);
    data.set([b, b, b, 255], i * 4);
  });
  gradient = new THREE.DataTexture(data, TOON_BANDS.length, 1, THREE.RGBAFormat);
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
 * The world grade ("Living Chart" look, docs/GDD.md §8.1). One set of uniform objects shared by every toon
 * program; the world writes them once per frame from its lighting loop, nothing here allocates.
 *
 *  - uTdOn: master switch. The world scene raises it while it renders (Scene.onBeforeRender) and lowers it after,
 *    so any other renderer that draws toon materials (wardrobe preview, thumbnails) keeps the plain toon look.
 *  - uTdInk / uTdInkLevels: shadows are never grey. Where a surface receives little light it is multiplied
 *    toward the ink colour (xyz = multiplier); levels = (light level where ink is full, where it is gone,
 *    strength, world rim strength).
 *  - uTdHaze / uTdHazeColor: aerial perspective. x = view depth where it starts, y = 1 / range, z = most haze,
 *    w = extra low-lying mist (fades out 3 m above the sea).
 *  - uTdCloud: drifting cloud shadows. xy = drift offset, z = strength, w = pattern scale.
 *  - uTdVig: x = soft edge darkening, drawn in the materials themselves (no post pass); y = strength of the
 *    engraver's hatching drawn inside every shaded area (world-locked, fades out before the lines get too fine).
 */
export const gradeUniforms = {
  uTdOn: { value: 0 },
  uTdInk: { value: new THREE.Vector3(1, 1, 1) },
  uTdInkLevels: { value: new THREE.Vector4(0.5, 0.9, 0, 0) },
  uTdHaze: { value: new THREE.Vector4(1000, 0.01, 0, 0) },
  uTdHazeColor: { value: new THREE.Color('#ffffff') },
  uTdCloud: { value: new THREE.Vector4(0, 0, 0, 0.055) },
  uTdVig: { value: new THREE.Vector4(0, 0, 0, 0) }
};

/** GLSL shared by the grade and by the unlit decal / halo materials that join it. */
export const GRADE_FRAGMENT_PARS = `
uniform float uTdOn;
uniform vec3 uTdInk;
uniform vec4 uTdInkLevels;
uniform vec4 uTdHaze;
uniform vec3 uTdHazeColor;
uniform vec4 uTdCloud;
uniform vec4 uTdVig;
varying vec3 vTdW;
varying vec3 vTdClip;
float tdCloud(vec2 xz) {
  vec2 p = xz * uTdCloud.w + uTdCloud.xy;
  p += 1.35 * sin(p.yx * 0.71 + vec2(1.7, 4.1));
  float c = sin(p.x) * sin(p.y) + 0.35 * sin(p.x * 2.3 + p.y * 1.1);
  return smoothstep(0.16, 0.46, c);
}
float tdHazeAt(float depth, float y) {
  float d = clamp((depth - uTdHaze.x) * uTdHaze.y, 0.0, 1.0);
  return clamp(d * d * uTdHaze.z + d * uTdHaze.w * (1.0 - smoothstep(0.2, 3.0, y)), 0.0, 1.0);
}
/**
 * Parallel pen strokes, locked to the world: 1 on a stroke. Up close the strokes split in two so they stay fine;
 * far away they fade out before they get thinner than two pixels.
 */
float tdStroke(float u, float fw) {
  return smoothstep(0.66 - fw, 0.66 + fw, abs(fract(u) - 0.5) * 2.0);
}
float tdHatch(vec3 w) {
  float u = (w.x + w.z * 0.55 - w.y * 0.9) * 4.6;
  float fw = fwidth(u) + 0.0001;
  float near = 1.0 - smoothstep(0.075, 0.115, fw);
  return mix(tdStroke(u, fw), tdStroke(u * 2.0, fw * 2.0), near) * (1.0 - smoothstep(0.22, 0.42, fw));
}
float tdVignette() {
  vec2 q = vTdClip.xy / vTdClip.z;
  return smoothstep(0.42, 1.5, dot(q, q)) * uTdVig.x;
}`;

export const GRADE_VERTEX_PARS = `
varying vec3 vTdW;
varying vec3 vTdClip;`;

/** After `<project_vertex>`: world position and clip position for the fragment stage. */
export const GRADE_VERTEX = `
vec4 tdW = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  tdW = instanceMatrix * tdW;
#endif
vTdW = (modelMatrix * tdW).xyz;
vTdClip = gl_Position.xyw;`;

function bindGrade(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.uniforms.uTdOn = gradeUniforms.uTdOn;
  shader.uniforms.uTdInk = gradeUniforms.uTdInk;
  shader.uniforms.uTdInkLevels = gradeUniforms.uTdInkLevels;
  shader.uniforms.uTdHaze = gradeUniforms.uTdHaze;
  shader.uniforms.uTdHazeColor = gradeUniforms.uTdHazeColor;
  shader.uniforms.uTdCloud = gradeUniforms.uTdCloud;
  shader.uniforms.uTdVig = gradeUniforms.uTdVig;
}

/**
 * The grade itself, applied to every toon material (and re-usable by custom toon materials: it is idempotent).
 * Order in the fragment stage: ink-shifted shade and soft ink rim on the lit colour, then cloud shadow, haze
 * and edge darkening on everything (emissive included, so far lanterns sink into the haze too).
 */
export const GRADE_PATCH: ToonShaderPatch = {
  key: 'grade',
  apply(shader) {
    if (shader.fragmentShader.includes('uTdInkLevels')) return;
    bindGrade(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${GRADE_VERTEX_PARS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>${GRADE_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${GRADE_FRAGMENT_PARS}`)
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 tdLitCol = outgoingLight - totalEmissiveRadiance;
          float tdLevel = dot(tdLitCol, vec3(0.299, 0.587, 0.114)) / (dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)) + 0.02);
          float tdShade = (1.0 - smoothstep(uTdInkLevels.x, uTdInkLevels.y, tdLevel)) * uTdInkLevels.z;
          #ifndef TD_CHARACTER
            float tdFacing = saturate(dot(normalize(vViewPosition), normal));
            tdShade = max(tdShade, (1.0 - smoothstep(0.02, 0.3, tdFacing)) * uTdInkLevels.w);
          #endif
          tdLitCol = mix(tdLitCol, tdLitCol * uTdInk, tdShade * uTdOn);
          // Cloud shadow: a half-neutral ink that only ever darkens, or it would stain pale ground.
          float tdCl = tdCloud(vTdW.xz) * uTdCloud.z;
          tdLitCol *= mix(vec3(1.0), min(uTdInk, vec3(0.98)) * 0.45 + 0.4, tdCl * uTdOn);
          #ifndef TD_CHARACTER
            tdLitCol *= 1.0 - tdHatch(vTdW) * max(tdShade, tdCl) * uTdVig.y * uTdOn;
          #endif
          outgoingLight = tdLitCol + totalEmissiveRadiance;
          outgoingLight = mix(outgoingLight, uTdHazeColor, tdHazeAt(vViewPosition.z, vTdW.y) * uTdOn);
          outgoingLight = mix(outgoingLight, outgoingLight * uTdInk * 0.82, tdVignette() * uTdOn);
        }
        #include <opaque_fragment>`
      );
  }
};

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
 * pale characters do not melt into sand and snow) plus an ambient floor at night. It includes the world grade
 * (with the character rim in place of the softer world rim), so `CHARACTER_PATCH.apply(shader)` is all a custom
 * character material needs.
 */
export const CHARACTER_PATCH: ToonShaderPatch = {
  key: 'character',
  apply(shader) {
    GRADE_PATCH.apply(shader);
    if (shader.fragmentShader.includes('uCharLift')) return;
    shader.fragmentShader = `#define TD_CHARACTER\n${shader.fragmentShader}`;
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

/** Toon materials that carry a variant patch on top of the grade (they are not eligible for character twins). */
const variants = new WeakSet<THREE.Material>();

function applyPatch(m: THREE.Material, patch?: ToonShaderPatch): void {
  if (!patch) {
    m.onBeforeCompile = (shader) => GRADE_PATCH.apply(shader);
    m.customProgramCacheKey = () => GRADE_PATCH.key;
    return;
  }
  variants.add(m);
  m.onBeforeCompile = (shader) => {
    GRADE_PATCH.apply(shader);
    patch.apply(shader);
  };
  m.customProgramCacheKey = () => `${GRADE_PATCH.key}+${patch.key}`;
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
    applyPatch(m, opts.shader);
    if (!opts.shader) graded.add(m);
    cache.set(key, m);
  }
  return m;
}

/** Materials made by `toonMaterial()` (their only patch is the grade). */
const graded = new WeakSet<THREE.Material>();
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
  if (!toon.isMeshToonMaterial || base.transparent || variants.has(base) || (!graded.has(base) && base.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile)) return base;
  let v = characterVariants.get(base) as THREE.MeshToonMaterial | undefined;
  if (!v) {
    v = toon.clone();
    v.onBeforeCompile = (shader) => CHARACTER_PATCH.apply(shader);
    v.customProgramCacheKey = () => CHARACTER_PATCH.key;
    characterVariants.set(base, v);
    characterSet.add(v);
  }
  return v;
}
