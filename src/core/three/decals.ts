/**
 * Ground decals: soft blob shadows and additive light pools. OWNER: world (src/core/three).
 *
 * A decal is a small fan of triangles lying on the ground whose vertex colour carries the falloff (RGBA: dark and
 * opaque in the middle, transparent at the rim for shadows; bright in the middle, black at the rim for light).
 * Many decals are merged into one geometry (`DecalBuilder`, heights sampled per vertex so they hug the terrain)
 * or drawn as one InstancedMesh of `blobGeometry()` on flat ground: one draw call either way.
 *
 * These two materials are the one exception to "every material is a toonMaterial": decals must be unlit
 * (a shadow that the sun brightens is not a shadow) and light pools need additive blending.
 */
import * as THREE from 'three';

const SEG = 10;

/** Pass as a mesh's `raycast` so taps go straight through a decal to the ground under it. */
export function noRaycast(): void {}


let shadowMat: THREE.MeshBasicMaterial | null = null;
/** Alpha-blended, unlit, never writes depth; polygon offset keeps it from z-fighting with the terrain facets. */
export function shadowMaterial(): THREE.MeshBasicMaterial {
  if (!shadowMat) {
    shadowMat = new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  }
  return shadowMat;
}

let glowMat: THREE.MeshBasicMaterial | null = null;
/** Additive light pool material. Its owner animates `opacity` with the night level (it is shared: one writer). */
export function glowMaterial(): THREE.MeshBasicMaterial {
  if (!glowMat) {
    glowMat = new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  }
  return glowMat;
}

let haloMat: THREE.MeshBasicMaterial | null = null;
/**
 * Soft glow around a light: an additive shell (any convex mesh with normals, vertex-coloured) that is brightest
 * where it faces the camera and fades to nothing at its silhouette, so a small sphere reads as a halo from every
 * angle. No post-processing. Its owner animates `opacity` with the night level (shared: one writer).
 */
export function haloMaterial(): THREE.MeshBasicMaterial {
  if (!haloMat) {
    haloMat = new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    haloMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vHalo;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvHalo = max(dot(normalize(normalMatrix * normal), normalize(-mvPosition.xyz)), 0.0);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vHalo;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vHalo * vHalo * vHalo;');
    };
    haloMat.customProgramCacheKey = () => 'halo';
  }
  return haloMat;
}

export const SHADOW_COLOR = '#22304a';
export const SHADOW_ALPHA = 0.34;

let blob: THREE.BufferGeometry | null = null;
/** Unit blob (radius 1, on y = 0) with the shadow falloff baked in: scale it per instance. */
export function blobGeometry(): THREE.BufferGeometry {
  if (!blob) {
    const b = new DecalBuilder();
    b.add(0, 0, 1, 1, 0, SHADOW_COLOR, SHADOW_ALPHA, () => 0, 0, true);
    blob = b.build();
  }
  return blob;
}

const _c = new THREE.Color();

export class DecalBuilder {
  private pos: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];

  /**
   * Add an elliptical decal centred on (x, z) with radii rx/rz, turned by `rot` (radians about Y).
   * `strength` scales the colour's alpha (shadows) or brightness (additive light: pass alpha 1 and a dim colour).
   * `heightAt` gives the ground height under each vertex; `lift` raises the decal above it.
   * `soft` adds a middle ring for a rounder falloff and better terrain following (use for large decals).
   */
  add(x: number, z: number, rx: number, rz: number, rot: number, color: string, strength: number, heightAt: (x: number, z: number) => number, lift = 0.05, soft = false): this {
    const base = this.pos.length / 3;
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    _c.set(color);
    const push = (lx: number, lz: number, a: number) => {
      const wx = x + lx * cs + lz * sn;
      const wz = z - lx * sn + lz * cs;
      this.pos.push(wx, heightAt(wx, wz) + lift, wz);
      this.col.push(_c.r, _c.g, _c.b, a);
    };
    push(0, 0, strength);
    const rings = soft ? [0.58, 1] : [1];
    const alphas = soft ? [strength * 0.78, 0] : [0];
    for (let r = 0; r < rings.length; r++) {
      for (let s = 0; s < SEG; s++) {
        const a = (s / SEG) * Math.PI * 2;
        push(Math.cos(a) * rx * rings[r], Math.sin(a) * rz * rings[r], alphas[r]);
      }
    }
    for (let s = 0; s < SEG; s++) {
      const s1 = (s + 1) % SEG;
      this.idx.push(base, base + 1 + s1, base + 1 + s);
      if (soft) {
        const i0 = base + 1 + s, i1 = base + 1 + s1, o0 = i0 + SEG, o1 = i1 + SEG;
        this.idx.push(i0, i1, o0, i1, o1, o0);
      }
    }
    return this;
  }

  get count(): number {
    return this.idx.length / 3;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.col), 4));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}
