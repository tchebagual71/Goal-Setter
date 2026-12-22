/**
 * Festival dressing baked into two geometries: one lit normally, one glowing. OWNER: seasons.
 * Everything is in island space, so the whole set costs two draw calls wherever it stands.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getItem, type FestivalDef } from '../../content';
import { mergedModel } from '../../core/three/PrimitiveModel';
import type { ModelSpec, Primitive } from '../../core/types';

export interface DecorGeometry {
  solid: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
}

export interface Ground {
  height: (x: number, z: number) => number;
  /** Nothing solid, wet or useful there. */
  free: (x: number, z: number) => boolean;
}

export const POLE_RING = 5;
const POLES = 9;
const POLE_HEIGHT = 2.15;
const PENNANTS = 7;

const part = (shape: Primitive['shape'], size: number[], position: [number, number, number], color: string, rest: Partial<Primitive> = {}): Primitive => ({ shape, size, position, color, ...rest });

/** Market stall in the festival's colours, front toward +z. */
export function stallSpec(p: FestivalDef['palette']): ModelSpec {
  const parts: Primitive[] = [
    part('roundedBox', [1.7, 0.72, 0.62], [0, 0.36, 0], '#c99a6b'),
    part('roundedBox', [1.84, 0.08, 0.76], [0, 0.76, 0], '#fdf6e9'),
    part('box', [1.5, 0.3, 0.02], [0, 0.4, 0.32], p.main)
  ];
  for (const x of [-0.82, 0.82]) parts.push(part('cylinder', [0.045, 0.045, 1.95], [x, 0.975, -0.26], '#8a6247'), part('cylinder', [0.04, 0.04, 1.7], [x, 0.85, 0.36], '#8a6247'));
  for (let i = 0; i < 6; i++) {
    const x = -0.85 + i * 0.34;
    const color = i % 2 === 0 ? p.main : p.second;
    parts.push(part('box', [0.34, 0.05, 0.95], [x, 1.87, 0.08], color, { rotation: [0.24, 0, 0] }), part('cylinder', [0.17, 0.17, 0.04], [x, 1.72, 0.55], color, { rotation: [Math.PI / 2, 0, 0], scale: [1, 1, 0.8] }));
  }
  // A few parcels on the counter and a glowing lantern at each corner.
  parts.push(
    part('roundedBox', [0.26, 0.2, 0.24], [-0.5, 0.9, 0.04], p.third),
    part('roundedBox', [0.2, 0.26, 0.2], [-0.2, 0.93, -0.04], p.second),
    part('sphere', [0.12], [0.16, 0.92, 0.06], p.main),
    part('roundedBox', [0.3, 0.14, 0.22], [0.5, 0.87, 0], p.third),
    part('sphere', [0.1], [-0.82, 1.5, 0.45], '#fff6dc', { emissive: p.glow }),
    part('sphere', [0.1], [0.82, 1.5, 0.45], '#fff6dc', { emissive: p.glow })
  );
  return { parts, footprint: [2, 1] };
}

function triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color, out: { pos: number[]; nor: number[]; col: number[] }): void {
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
  for (const [p, q, r, s] of [[a, b, c, 1], [a, c, b, -1]] as const) {
    for (const v of [p, q, r]) {
      out.pos.push(v.x, v.y, v.z);
      out.nor.push(n.x * s, n.y * s, n.z * s);
      out.col.push(color.r, color.g, color.b);
    }
  }
}

/** Where the stall stands: on the far side of the plaza, front to the camera, on the first free angle. */
export function stallSpot(plaza: { x: number; z: number }, g: Ground): { x: number; z: number } {
  for (const deg of [-125, -55, -140, -40, -90, 180, 0]) {
    const a = (deg * Math.PI) / 180;
    const x = plaza.x + Math.cos(a) * 3.55;
    const z = plaza.z + Math.sin(a) * 3.55;
    if (g.free(x, z) && g.free(x, z + 1.1)) return { x, z };
  }
  return { x: plaza.x - 2.1, z: plaza.z - 2.9 };
}

export function buildFestivalDecor(festival: FestivalDef, plaza: { x: number; z: number }, stall: { x: number; z: number }, ground: Ground): DecorGeometry {
  const solid: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  const place = (spec: ModelSpec, x: number, z: number, yaw: number, scale = 1): void => {
    m.compose(new THREE.Vector3(x, ground.height(x, z), z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(scale, scale, scale));
    for (const b of mergedModel(spec).batches) (b.mat.emissiveIntensity > 0 ? glow : solid).push(b.geo.clone().applyMatrix4(m));
  };

  place(stallSpec(festival.palette), stall.x, stall.z, 0);

  // The festival's own pieces, two of each, around the paving.
  let placed = 0;
  for (const deg of [-20, 200, 22, 158, -90, 5, 175]) {
    if (placed >= 4) break;
    const a = (deg * Math.PI) / 180;
    const x = plaza.x + Math.cos(a) * 4.1;
    const z = plaza.z + Math.sin(a) * 4.1;
    if (!ground.free(x, z) || Math.hypot(x - stall.x, z - stall.z) < 2) continue;
    const spec = getItem(festival.dressing[placed % 2])?.model;
    // Turned toward the middle, but never with the back to the camera.
    if (spec) place(spec, x, z, Math.max(-0.7, Math.min(0.7, (plaza.x - x) * 0.17)));
    placed++;
  }

  // Bunting: poles in a ring, open toward the camera and wherever a pole has no room.
  const poleSpec: ModelSpec = {
    parts: [part('cylinder', [0.045, 0.06, POLE_HEIGHT], [0, POLE_HEIGHT / 2, 0], '#fdf6e9'), part('sphere', [0.1], [0, POLE_HEIGHT + 0.06, 0], '#fff6dc', { emissive: festival.palette.glow })],
    footprint: [1, 1]
  };
  const tops: (THREE.Vector3 | null)[] = [];
  for (let i = 0; i < POLES; i++) {
    const a = Math.PI / 2 + ((i + 0.5) / POLES) * Math.PI * 2;
    const x = plaza.x + Math.cos(a) * POLE_RING;
    const z = plaza.z + Math.sin(a) * POLE_RING;
    if (!ground.free(x, z)) {
      tops.push(null);
      continue;
    }
    place(poleSpec, x, z, 0);
    tops.push(new THREE.Vector3(x, ground.height(x, z) + POLE_HEIGHT - 0.05, z));
  }
  const cloth = { pos: [] as number[], nor: [] as number[], col: [] as number[] };
  const colors = [festival.palette.main, festival.palette.second, festival.palette.third].map((c) => new THREE.Color(c));
  const rope = new THREE.Color('#8a6247');
  let k = 0;
  for (let i = 0; i < POLES - 1; i++) {
    const a = tops[i];
    const b = tops[i + 1];
    if (!a || !b) continue;
    const at = (t: number): THREE.Vector3 => new THREE.Vector3().lerpVectors(a, b, t).setY(THREE.MathUtils.lerp(a.y, b.y, t) - Math.sin(Math.PI * t) * 0.32);
    for (let j = 0; j < PENNANTS; j++) {
      const l = at(j / PENNANTS);
      const r = at((j + 1) / PENNANTS);
      const inset = 0.12;
      const p = new THREE.Vector3().lerpVectors(l, r, inset);
      const q = new THREE.Vector3().lerpVectors(l, r, 1 - inset);
      const tip = new THREE.Vector3().addVectors(p, q).multiplyScalar(0.5);
      tip.y -= 0.36;
      triangle(p, tip, q, colors[k++ % colors.length], cloth);
      const low = (v: THREE.Vector3): THREE.Vector3 => v.clone().setY(v.y - 0.035);
      triangle(l, low(l), r, rope, cloth);
      triangle(r, low(l), low(r), rope, cloth);
    }
  }
  if (cloth.pos.length > 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(cloth.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(cloth.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cloth.col, 3));
    solid.push(g);
  }

  const merge = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => {
    const g = list.length > 0 ? mergeGeometries(list, false) : new THREE.BufferGeometry();
    for (const x of list) x.dispose();
    if (list.length > 0) g.computeBoundingSphere();
    return g;
  };
  return { solid: merge(solid), glow: merge(glow) };
}
