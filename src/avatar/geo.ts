/**
 * Cached procedural geometries for the avatar. OWNER: avatar.
 * Every helper returns a shared BufferGeometry keyed by its parameters; never dispose these.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const cache = new Map<string, THREE.BufferGeometry>();

function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) {
    g = make();
    cache.set(key, g);
  }
  return g;
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

export const G = {
  sphere: (r: number, w = 16, h = 12) => cached(`sp:${r3(r)}:${w}:${h}`, () => new THREE.SphereGeometry(r, w, h)),
  /** Upper half sphere (dome), open at the bottom. */
  hemi: (r: number) => cached(`hemi:${r3(r)}`, () => new THREE.SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
  cyl: (rt: number, rb: number, h: number, seg = 16, open = false) =>
    cached(`cyl:${r3(rt)}:${r3(rb)}:${r3(h)}:${seg}:${open ? 1 : 0}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)),
  /** Half cylinder / half disc covering +Z (used for cap brims). */
  halfCyl: (r: number, h: number) => cached(`hcyl:${r3(r)}:${r3(h)}`, () => new THREE.CylinderGeometry(r, r, h, 14, 1, false, -Math.PI / 2, Math.PI)),
  /** Back half of an open cone/cylinder (capes). */
  backShell: (rt: number, rb: number, h: number) =>
    cached(`bshell:${r3(rt)}:${r3(rb)}:${r3(h)}`, () => new THREE.CylinderGeometry(rt, rb, h, 14, 3, true, Math.PI / 2, Math.PI)),
  cone: (r: number, h: number, seg = 12) => cached(`cone:${r3(r)}:${r3(h)}:${seg}`, () => new THREE.ConeGeometry(r, h, seg)),
  torus: (R: number, tube: number, arc = Math.PI * 2) =>
    cached(`tor:${r3(R)}:${r3(tube)}:${r3(arc)}`, () => new THREE.TorusGeometry(R, tube, 8, 24, arc)),
  capsule: (r: number, len: number) => cached(`cap:${r3(r)}:${r3(len)}`, () => new THREE.CapsuleGeometry(r, len, 4, 10)),
  rbox: (w: number, h: number, d: number) =>
    cached(`rbox:${r3(w)}:${r3(h)}:${r3(d)}`, () => new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.4)),
  ico: (r: number, detail = 0) => cached(`ico:${r3(r)}:${detail}`, () => new THREE.IcosahedronGeometry(r, detail)),
  /** The chibi torso: a soft bean lathed around Y, in body-space meters (y 0.245..0.595). */
  torso: (phiGap = 0) =>
    cached(`torso:${r3(phiGap)}`, () => {
      const pts = [
        [0, 0.245],
        [0.12, 0.25],
        [0.168, 0.28],
        [0.18, 0.33],
        [0.176, 0.4],
        [0.16, 0.47],
        [0.128, 0.535],
        [0.075, 0.578],
        [0, 0.595]
      ].map(([x, y]) => new THREE.Vector2(x, y));
      return phiGap > 0 ? new THREE.LatheGeometry(pts, 20, phiGap / 2, Math.PI * 2 - phiGap) : new THREE.LatheGeometry(pts, 20);
    }),
  /** Waistband/hip piece of a bottom garment, slightly larger than the torso's lower bulge. */
  hips: () =>
    cached('hips', () => {
      const pts = [
        [0, 0.24],
        [0.124, 0.245],
        [0.174, 0.278],
        [0.186, 0.33],
        [0.184, 0.345]
      ].map(([x, y]) => new THREE.Vector2(x, y));
      return new THREE.LatheGeometry(pts, 20);
    })
};

const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

/** Euler rotation that points a +Y-aligned primitive along `dir`. */
export function alignY(dir: [number, number, number]): [number, number, number] {
  const v = new THREE.Vector3(...dir).normalize();
  tmpQ.setFromUnitVectors(UP, v);
  tmpE.setFromQuaternion(tmpQ);
  return [tmpE.x, tmpE.y, tmpE.z];
}
