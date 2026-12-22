/**
 * Fades an object toward transparency while it stands between the camera and a target (the player), so tall
 * scenery never hides the character. OWNER: world (src/core/three).
 *
 * `occludes()` is the pure test; `OcclusionFader` owns the material swap. While faded, the meshes under the
 * group use private transparent clones of their (shared, cached) toon materials; at full opacity the original
 * materials are put back, so an unfaded object costs nothing and renders exactly as before. Clones are made once,
 * the first time the object fades; per-frame work is a few multiplications.
 */
import type { Material, Mesh, Object3D } from 'three';

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** An upright cylinder: base centre, radius and height. */
export interface Pillar {
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
}

/**
 * True when the pillar blocks the line of sight from `eye` to `target`: it lies between the two (not beside or
 * beyond the target), the sight line passes within its radius, and passes below its top.
 */
export function occludes(eye: Point3, target: Point3, p: Pillar): boolean {
  const dx = target.x - eye.x;
  const dz = target.z - eye.z;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-6) return false;
  const t = ((p.x - eye.x) * dx + (p.z - eye.z) * dz) / len2;
  if (t <= 0.02 || t >= 1) return false;
  const cx = eye.x + dx * t - p.x;
  const cz = eye.z + dz * t - p.z;
  const reach = p.radius * 0.9 + 0.25;
  if (cx * cx + cz * cz > reach * reach) return false;
  // Where the sight line leaves the pillar on the target's side, it must still be below the top.
  const tNear = Math.min(1, t + p.radius / Math.sqrt(len2));
  const y = eye.y + (target.y - eye.y) * tNear;
  return y < p.y + p.height + 0.2;
}

export const FADED_OPACITY = 0.24;

export class OcclusionFader {
  /** Current opacity factor (1 = untouched). */
  opacity = 1;
  private meshes: Mesh[] = [];
  private originals: Material[] = [];
  private clones: Material[] = [];
  private applied = false;

  /** Move toward faded / solid. `k` is the damping factor for this frame (0..1). Call every frame. */
  update(root: Object3D | null, hidden: boolean, k: number): void {
    const goal = hidden ? FADED_OPACITY : 1;
    if (this.opacity === goal && !this.applied) return;
    this.opacity += (goal - this.opacity) * k;
    if (Math.abs(goal - this.opacity) < 0.01) this.opacity = goal;
    if (this.opacity >= 1) {
      this.restore();
      return;
    }
    if (!this.applied) {
      if (!root) return;
      this.collect(root);
      for (let i = 0; i < this.meshes.length; i++) this.meshes[i].material = this.clones[i];
      this.applied = true;
    }
    for (let i = 0; i < this.clones.length; i++) this.clones[i].opacity = this.originals[i].opacity * this.opacity;
  }

  private collect(root: Object3D): void {
    this.meshes.length = 0;
    this.originals.length = 0;
    const old = this.clones;
    this.clones = [];
    root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || Array.isArray(m.material)) return;
      const src = m.material;
      // Reuse a clone made earlier for the same source material.
      let clone = old.find((c) => c.userData.fadeOf === src);
      if (!clone) {
        clone = src.clone();
        // A clone does not inherit shader patches: carry the grade (and any variant) over, or the faded object
        // would drop out of the world's look.
        clone.onBeforeCompile = src.onBeforeCompile;
        clone.customProgramCacheKey = src.customProgramCacheKey;
        clone.transparent = true;
        clone.userData.fadeOf = src;
      }
      this.meshes.push(m);
      this.originals.push(src);
      this.clones.push(clone);
    });
    for (const c of old) if (!this.clones.includes(c)) c.dispose();
  }

  private restore(): void {
    if (!this.applied) return;
    for (let i = 0; i < this.meshes.length; i++) if (this.meshes[i].material === this.clones[i]) this.meshes[i].material = this.originals[i];
    this.applied = false;
  }

  dispose(): void {
    this.restore();
    for (const c of this.clones) c.dispose();
    this.clones = [];
    this.meshes = [];
    this.originals = [];
  }
}
