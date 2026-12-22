/**
 * The companion's model: a small island sprite, one merged vertex-coloured mesh per variant (one draw call).
 * Original designs: a dumpling body with stubby feet and big eyes, and a crest that says how it was earned
 * (sprout leaves, a mossy stone cap, petals, a flame, a puff of cloud, a star on a stalk). OWNER: villagers.
 */
import * as THREE from 'three';
import { primitives as G } from '../../avatar';
import type { CompanionDef, CompanionId } from '../../progression';
import { ball, cached, keyOf, leaf, mixHex, orb, shadeHex, type V3 } from './shapes';

interface Part {
  geo: THREE.BufferGeometry;
  color: string;
  pos?: V3;
  rot?: V3;
  scl?: V3 | number;
  /** Mirror across X as well. */
  sym?: boolean;
  paint?: (x: number, y: number, z: number) => string | undefined;
}

const M = new THREE.Matrix4();
const NM = new THREE.Matrix3();
const V = new THREE.Vector3();
const N = new THREE.Vector3();
const C = new THREE.Color();

function bake(parts: readonly Part[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const put = (p: Part, mirror: boolean): void => {
    const gp = p.geo.getAttribute('position');
    const gn = p.geo.getAttribute('normal');
    const sh = p.geo.getAttribute('shade');
    const gi = p.geo.getIndex();
    const s = p.scl === undefined ? [1, 1, 1] : typeof p.scl === 'number' ? [p.scl, p.scl, p.scl] : p.scl;
    M.compose(new THREE.Vector3(...(p.pos ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]))), new THREE.Vector3(s[0], s[1], s[2]));
    NM.getNormalMatrix(M);
    const base = pos.length / 3;
    for (let i = 0; i < gp.count; i++) {
      V.fromBufferAttribute(gp, i).applyMatrix4(M);
      N.fromBufferAttribute(gn, i).applyMatrix3(NM).normalize();
      C.set(p.paint?.(V.x, V.y, V.z) ?? p.color);
      const k = sh ? sh.getX(i) : 1;
      pos.push(mirror ? -V.x : V.x, V.y, V.z);
      nor.push(mirror ? -N.x : N.x, N.y, N.z);
      col.push(C.r * k, C.g * k, C.b * k);
    }
    const flip = M.determinant() < 0 !== mirror;
    const n = gi ? gi.count : gp.count;
    for (let i = 0; i < n; i += 3) {
      const a = base + (gi ? gi.getX(i) : i);
      const b = base + (gi ? gi.getX(i + 1) : i + 1);
      const c = base + (gi ? gi.getX(i + 2) : i + 2);
      if (flip) idx.push(a, c, b);
      else idx.push(a, b, c);
    }
  };
  for (const p of parts) {
    put(p, false);
    if (p.sym) put(p, true);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

const INK = '#3d2f2a';

/** Eyes, cheeks and a tiny smile on the front of a body of half-depth `rz` at height `y`. */
function face(y: number, rz: number, spread: number, cheek: string): Part[] {
  const z = rz * 0.93;
  return [
    { geo: ball(0.021, 0.027, 0.012, 8, 6), color: INK, pos: [spread, y, z], sym: true },
    { geo: ball(0.007, 0.008, 0.005, 6, 4), color: '#ffffff', pos: [spread - 0.006, y + 0.01, z + 0.009], sym: true },
    { geo: ball(0.02, 0.012, 0.008, 8, 5), color: cheek, pos: [spread + 0.034, y - 0.03, z - 0.012], sym: true },
    { geo: G.torus(0.014, 0.0045, Math.PI), color: INK, pos: [0, y - 0.022, z + 0.012], rot: [0, 0, Math.PI] }
  ];
}

const foot = (c: string): Part => ({ geo: ball(0.036, 0.022, 0.046, 8, 6), color: c, pos: [0.05, 0.02, 0.012], sym: true });

function build(def: CompanionDef): Part[] {
  const { body, accent, glow } = def.colors;
  const pale = mixHex(body, '#ffffff', 0.55);
  // Belly a touch paler than the back.
  const belly = (_x: number, y: number, z: number): string | undefined => (z > 0.03 && y < 0.16 ? pale : undefined);
  const dumpling = cached(keyOf('sprite-body'), () => orb(0.125, 0.115, 0.115, { w: 16, h: 12, shape: (_x, y) => 1 + 0.1 * Math.max(0, -y) }));
  const base: Part[] = [{ geo: dumpling, color: body, pos: [0, 0.13, 0], paint: belly }, foot(shadeHex(body, 0.2)), ...face(0.15, 0.115, 0.045, '#f6a7b8')];
  switch (def.id) {
    case 'sprig': {
      const blade = cached('sprite-leaf', () => leaf({ h: 0.13, width: (t) => 0.004 + 0.036 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)), thick: () => 0.006, bend: (t) => 0.03 * t * t, rows: 6, seg: 8 }));
      return [
        ...base,
        { geo: G.cyl(0.008, 0.011, 0.05, 6), color: accent, pos: [0, 0.262, 0] },
        { geo: blade, color: accent, pos: [0.004, 0.28, 0], rot: [0.15, 0, -0.8] },
        { geo: blade, color: shadeHex(accent, -0.12), pos: [-0.004, 0.28, 0], rot: [-0.15, 0, 0.7], scl: 0.8 },
        { geo: ball(0.013), color: glow, pos: [0, 0.292, 0] }
      ];
    }
    case 'pebble': {
      const cap = cached('sprite-cap', () => orb(0.118, 0.075, 0.112, { w: 14, h: 8, shape: (x, y, z) => (y < -0.1 ? 0.2 : 1 + 0.06 * Math.sin(x * 9) * Math.sin(z * 7)) }));
      return [
        ...base,
        { geo: cap, color: accent, pos: [0, 0.2, -0.012], rot: [-0.12, 0, 0], paint: (x, y, z) => (y > 0.235 && Math.sin(x * 40) * Math.cos(z * 36) > 0.1 ? '#8fbf6f' : undefined) },
        { geo: ball(0.03, 0.022, 0.03, 8, 6), color: '#8fbf6f', pos: [0.05, 0.268, 0.01] },
        { geo: ball(0.012), color: '#fff2d0', pos: [0.062, 0.29, 0.02] }
      ];
    }
    case 'bloom': {
      const petal = cached('sprite-petal', () => leaf({ h: 0.085, width: (t) => 0.008 + 0.034 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.1)), thick: () => 0.007, bend: (t) => -0.02 * t, rows: 5, seg: 8 }));
      const out: Part[] = [...base];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        out.push({ geo: petal, color: i % 2 ? accent : mixHex(accent, '#ffffff', 0.35), pos: [Math.sin(a) * 0.035, 0.235, Math.cos(a) * 0.035], rot: [1.05 * Math.cos(a), 0, -1.05 * Math.sin(a)] });
      }
      out.push({ geo: ball(0.034, 0.026, 0.034, 10, 6), color: glow, pos: [0, 0.252, 0] });
      return out;
    }
    case 'ember': {
      const flame = (h: number, w: number) => cached(keyOf('sprite-flame', h, w), () => leaf({ h, width: (t) => w * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.2)) * (1 - 0.5 * t), thick: (t) => w * 0.8 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.2)) * (1 - 0.5 * t), lean: (t) => 0.025 * Math.sin(t * 3), rows: 7, seg: 8 }));
      return [
        ...base,
        { geo: flame(0.15, 0.05), color: accent, pos: [0, 0.225, -0.005] },
        { geo: flame(0.1, 0.034), color: '#ffd95e', pos: [0.004, 0.232, 0.012] },
        { geo: flame(0.06, 0.02), color: glow, pos: [0.006, 0.238, 0.024] },
        { geo: flame(0.06, 0.02), color: accent, pos: [0.06, 0.2, -0.03], rot: [0, 0, -0.7], sym: true }
      ];
    }
    case 'cloud': {
      // A puff of cloud: it floats, so no feet.
      const puff = (r: number, x: number, y: number, z: number): Part => ({ geo: ball(r, r * 0.9, r, 10, 8), color: body, pos: [x, y, z], paint: (_x, yy) => (yy < y - r * 0.35 ? accent : undefined) });
      return [
        puff(0.105, 0, 0.14, 0),
        puff(0.075, 0.095, 0.115, -0.01),
        puff(0.075, -0.095, 0.115, -0.01),
        puff(0.07, 0.045, 0.2, -0.02),
        puff(0.06, -0.05, 0.195, -0.015),
        puff(0.06, 0, 0.12, -0.08),
        ...face(0.145, 0.105, 0.042, '#f6b7c6'),
        { geo: ball(0.012, 0.02, 0.012, 6, 5), color: '#8fc4ee', pos: [0.05, 0.02, 0] },
        { geo: ball(0.01, 0.016, 0.01, 6, 5), color: '#8fc4ee', pos: [-0.04, 0.0, 0.02] }
      ];
    }
    case 'comet':
    default: {
      const star = cached('sprite-star', () => orb(0.05, 0.05, 0.02, { w: 20, h: 6, shape: (x, y) => 0.5 + 0.62 * Math.pow(Math.abs(Math.cos(Math.atan2(y, x) * 2.5 + Math.PI / 2)), 2.2) }));
      const tail = cached('sprite-tail', () => leaf({ h: 0.2, width: (t) => 0.07 * (1 - t) + 0.004, thick: (t) => 0.06 * (1 - t) + 0.004, bend: (t) => -0.05 * t * t, rows: 6, seg: 8 }));
      return [
        { geo: dumpling, color: body, pos: [0, 0.13, 0], paint: belly },
        ...face(0.15, 0.115, 0.045, '#f6a7b8'),
        { geo: tail, color: accent, pos: [0, 0.14, -0.07], rot: [-1.9, 0, 0], paint: (_x, _y, z) => (z < -0.2 ? glow : undefined) },
        { geo: G.cyl(0.006, 0.008, 0.09, 6), color: accent, pos: [0.015, 0.28, 0], rot: [0, 0, -0.18] },
        { geo: star, color: glow, pos: [0.024, 0.345, 0] },
        { geo: ball(0.014), color: glow, pos: [0.1, 0.07, -0.16] },
        { geo: ball(0.01), color: glow, pos: [-0.08, 0.1, -0.2] }
      ];
    }
  }
}

const models = new Map<CompanionId, THREE.BufferGeometry>();

/** The variant's merged geometry (cached for the session: six small meshes at most). */
export function companionGeometry(def: CompanionDef): THREE.BufferGeometry {
  let g = models.get(def.id);
  if (!g) {
    g = bake(build(def));
    models.set(def.id, g);
  }
  return g;
}

/** These two drift above the ground instead of hopping along it. */
export const floats = (id: CompanionId): boolean => id === 'cloud' || id === 'comet';
