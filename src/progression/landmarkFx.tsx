/**
 * r3f: what makes a finished landmark feel lived in, and the materials of its build-up sequence.
 * Budget per landmark: one draw call each for the turning part's material group, all smoke or spray (instanced),
 * all flags (one merged, vertex-waved mesh), all night halos (one merged mesh) and a lighthouse beam.
 * Everything animates in the frame loop from the clock; nothing allocates per frame.
 */
import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { LandmarkLife } from '../content';
import { getSettings } from '../core/settings';
import { haloMaterial, noRaycast } from '../core/three/decals';
import { PrimitiveModel } from '../core/three/PrimitiveModel';
import { GRADE_PATCH, toonMaterial, toonUniforms, type ToonShaderPatch } from '../core/three/toon';
import type { ModelSpec } from '../core/types';

/* ---------------- flags ---------------- */

/** Pennants wave from their pole: `flagPin` is 0 at the pole and 1 at the tip. */
const FLAG_PATCH: ToonShaderPatch = {
  key: 'flag',
  apply(shader) {
    shader.uniforms.uTime = toonUniforms.uTime;
    shader.uniforms.uSway = toonUniforms.uSway;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float flagPin;\nuniform float uTime;\nuniform float uSway;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float fw = flagPin * flagPin * uSway;
        float fp = uTime * 5.0 + position.x * 9.0 + position.y * 3.0;
        transformed.z += sin(fp) * 0.09 * fw;
        transformed.y += cos(fp * 0.8) * 0.03 * fw;`
      );
  }
};

const _c = new THREE.Color();

function flagGeometry(flags: NonNullable<LandmarkLife['flags']>): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const pin: number[] = [];
  const idx: number[] = [];
  const COLS = 5;
  for (const f of flags) {
    const [x, y, z] = f.at;
    const size = f.size ?? 0.45;
    const base = pos.length / 3;
    // The pole: a thin dark quad pair, pinned.
    const poleH = size * 0.95;
    for (const [px, py] of [[-0.012, 0], [0.012, 0], [0.012, poleH], [-0.012, poleH]]) {
      pos.push(x + px, y + py, z);
      _c.set('#6f5a48');
      col.push(_c.r, _c.g, _c.b);
      pin.push(0);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    // The pennant: a strip tapering to a point, top edge at the top of the pole.
    const start = pos.length / 3;
    _c.set(f.color);
    for (let i = 0; i <= COLS; i++) {
      const u = i / COLS;
      const half = (size * 0.3 * (1 - u)) / 1;
      for (const s of [1, -1]) {
        pos.push(x + 0.012 + u * size, y + poleH - size * 0.3 + s * half, z);
        const k = 1 - 0.12 * (i % 2);
        col.push(_c.r * k, _c.g * k, _c.b * k);
        pin.push(u);
      }
    }
    for (let i = 0; i < COLS; i++) {
      const a = start + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('flagPin', new THREE.Float32BufferAttribute(pin, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ---------------- night halos ---------------- */

let unitHalo: THREE.BufferGeometry | null = null;

function haloGeometry(lights: NonNullable<LandmarkLife['lights']>): THREE.BufferGeometry {
  unitHalo ??= new THREE.IcosahedronGeometry(1, 2);
  const src = unitHalo;
  const sp = src.getAttribute('position');
  const sn = src.getAttribute('normal');
  const n = sp.count;
  const pos = new Float32Array(n * 3 * lights.length);
  const nor = new Float32Array(n * 3 * lights.length);
  const col = new Float32Array(n * 3 * lights.length);
  lights.forEach((l, k) => {
    _c.set(l.color);
    for (let i = 0; i < n; i++) {
      const o = (k * n + i) * 3;
      pos[o] = l.at[0] + sp.getX(i) * l.radius;
      pos[o + 1] = l.at[1] + sp.getY(i) * l.radius;
      pos[o + 2] = l.at[2] + sp.getZ(i) * l.radius;
      nor[o] = sn.getX(i);
      nor[o + 1] = sn.getY(i);
      nor[o + 2] = sn.getZ(i);
      col[o] = _c.r * 0.6;
      col[o + 1] = _c.g * 0.6;
      col[o + 2] = _c.b * 0.6;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/* ---------------- beam ---------------- */

let beamMat: THREE.MeshBasicMaterial | null = null;
function beamMaterial(): THREE.MeshBasicMaterial {
  beamMat ??= new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  return beamMat;
}

/** A soft wedge of light: bright at the lamp, fading to nothing at the far end. */
function beamGeometry(length: number, color: string): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(length * 0.16, length, 10, 1, true);
  // Tip at the origin, opening along +X.
  g.translate(0, -length / 2, 0);
  g.rotateZ(Math.PI / 2);
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  _c.set(color);
  for (let i = 0; i < p.count; i++) {
    const k = Math.pow(1 - Math.min(1, p.getX(i) / length), 1.6) * 0.55;
    col[i * 3] = _c.r * k;
    col[i * 3 + 1] = _c.g * k;
    col[i * 3 + 2] = _c.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/* ---------------- smoke and spray ---------------- */

const PUFFS_PER_CHIMNEY = 4;
const DROPS = 12;
let puffGeo: THREE.BufferGeometry | null = null;
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
/** A cheap stable 0..1 per index. */
const frac = (n: number): number => n - Math.floor(n);
const seeded = (i: number, k: number): number => frac(Math.sin(i * 127.1 + k * 311.7) * 43758.5453);

export interface LandmarkLifeProps {
  life: LandmarkLife;
  /** 0..1: how much of the life is showing (it unfurls as the build finishes). */
  appear?: { current: number };
}

/** Rendered inside the landmark's scaled group, so everything is in the model's own units. */
export const LandmarkLifeFx = memo(function LandmarkLifeFx({ life, appear }: LandmarkLifeProps) {
  const spin = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Mesh>(null);
  const puffs = useRef<THREE.InstancedMesh>(null);
  const flagsRef = useRef<THREE.Mesh>(null);
  const clock = useRef(0);

  const spinSpec = useMemo<ModelSpec | null>(() => (life.spin ? { footprint: [1, 1], parts: life.spin.parts } : null), [life.spin]);
  const flags = useMemo(() => (life.flags?.length ? flagGeometry(life.flags) : null), [life.flags]);
  const halos = useMemo(() => (life.lights?.length ? haloGeometry(life.lights) : null), [life.lights]);
  const beamGeo = useMemo(() => (life.beam ? beamGeometry(life.beam.length, life.beam.color) : null), [life.beam]);
  useEffect(
    () => () => {
      flags?.dispose();
      halos?.dispose();
      beamGeo?.dispose();
    },
    [flags, halos, beamGeo]
  );
  const puffCount = life.spray ? DROPS : (life.smoke?.length ?? 0) * PUFFS_PER_CHIMNEY;
  puffGeo ??= new THREE.IcosahedronGeometry(1, 1);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const reduced = getSettings().reducedMotion;
    const shown = appear ? appear.current : 1;
    clock.current += dt * (reduced ? 0.3 : 1);
    const t = clock.current;
    if (spin.current && life.spin) {
      spin.current.rotation[life.spin.axis] += life.spin.speed * dt * (reduced ? 0.25 : 1);
      spin.current.scale.setScalar(Math.max(0.001, shown));
    }
    if (flagsRef.current) flagsRef.current.scale.set(1, Math.max(0.001, shown), 1);
    // The world fades the shared halo material in at dusk: the beam follows the same night level.
    const night = haloMaterial().opacity;
    if (beam.current) {
      beam.current.visible = night > 0.03 && shown > 0.99;
      beam.current.rotation.y += dt * (reduced ? 0.15 : 0.7);
      beamMaterial().opacity = Math.min(1, night * 1.1);
    }
    const im = puffs.current;
    if (im) {
      im.visible = shown > 0.99;
      if (life.spray) {
        const { at, height, spread } = life.spray;
        for (let i = 0; i < DROPS; i++) {
          const u = frac(t * 0.8 + i / DROPS);
          const a = seeded(i, 1) * Math.PI * 2;
          const r = spread * u * (0.6 + 0.4 * seeded(i, 2));
          // Up and over, then down past the top bowl.
          const y = at[1] + height * 4 * u * (1 - u) - u * u * 0.7;
          const sz = 0.05 * Math.sin(Math.PI * Math.min(1, u * 1.15));
          _m.compose(_p.set(at[0] + Math.cos(a) * r, y, at[2] + Math.sin(a) * r), _q.identity(), _s.set(sz, sz * 1.5, sz));
          im.setMatrixAt(i, _m);
        }
      } else if (life.smoke) {
        for (let c = 0; c < life.smoke.length; c++) {
          const at = life.smoke[c];
          for (let k = 0; k < PUFFS_PER_CHIMNEY; k++) {
            const i = c * PUFFS_PER_CHIMNEY + k;
            const u = frac(t * 0.22 + k / PUFFS_PER_CHIMNEY + seeded(c, 3));
            const sz = (0.08 + 0.16 * u) * Math.sin(Math.PI * Math.pow(u, 0.6));
            _m.compose(_p.set(at[0] + Math.sin(t * 0.7 + i) * 0.1 * u + 0.25 * u * u, at[1] + u * 1.3, at[2] + Math.cos(t * 0.5 + i * 2) * 0.06 * u), _q.identity(), _s.set(sz, sz * 0.85, sz));
            im.setMatrixAt(i, _m);
          }
        }
      }
      im.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      {spinSpec && life.spin && (
        <group ref={spin} position={life.spin.pivot}>
          <PrimitiveModel spec={spinSpec} />
        </group>
      )}
      {flags && <mesh ref={flagsRef} geometry={flags} material={toonMaterial('#ffffff', { vertexColors: true, side: THREE.DoubleSide, shader: FLAG_PATCH })} raycast={noRaycast} />}
      {halos && <mesh geometry={halos} material={haloMaterial()} raycast={noRaycast} renderOrder={3} />}
      {beamGeo && life.beam && <mesh ref={beam} geometry={beamGeo} material={beamMaterial()} position={life.beam.at} rotation={[0, 0, -0.06]} raycast={noRaycast} renderOrder={4} visible={false} />}
      {puffCount > 0 && (
        <instancedMesh
          ref={puffs}
          args={[puffGeo, life.spray ? toonMaterial('#bfeaf5', { opacity: 0.8, emissive: '#8fd8ea', emissiveIntensity: 0.25 }) : toonMaterial('#f4efe6', { opacity: 0.72 }), puffCount]}
          raycast={noRaycast}
          frustumCulled={false}
          renderOrder={2}
        />
      )}
    </>
  );
});

/* ---------------- the build-up sequence ---------------- */

export interface BuildUniform {
  /** x = world height the structure has reached; y = thickness of the glowing seam below it. */
  value: THREE.Vector2;
}

/**
 * A copy of a model material that only draws below a rising height, with a bright seam where it is being built.
 * One per material of a landmark under construction; dispose it when the build is done.
 */
export function buildMaterial(src: THREE.Material, uniform: BuildUniform): THREE.Material {
  const m = src.clone();
  m.onBeforeCompile = (shader) => {
    GRADE_PATCH.apply(shader);
    shader.uniforms.uBuild = uniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vBuildY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvBuildY = (modelMatrix * vec4(transformed, 1.0)).y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBuildY;\nuniform vec2 uBuild;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vBuildY > uBuild.x) discard;')
      .replace('#include <tonemapping_fragment>', 'float seam = smoothstep(uBuild.x - uBuild.y, uBuild.x, vBuildY);\ngl_FragColor.rgb += vec3(1.0, 0.86, 0.45) * seam * seam * 1.3;\n#include <tonemapping_fragment>');
  };
  m.customProgramCacheKey = () => `${GRADE_PATCH.key}+build`;
  return m;
}
