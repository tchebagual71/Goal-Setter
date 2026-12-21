/** Lighting, sky tint, water glints & stars, fireflies and seasonal particles. All driven by the game clock. */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '../../core/rng';
import { getSettings } from '../../core/settings';
import { toonMaterial, toonUniforms } from '../../core/three/toon';
import type { IslandId, Season } from '../../core/types';
import { dampFactor } from '../camera';
import { getClock, useGameClock } from '../clock';
import { getIslandData } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import { lerpHex, lightingAt, type LightingState } from '../lighting';
import { useWorld, worldRuntime } from '../store';

/* ---------------- lights ---------------- */

/**
 * Inside the home: daylight still follows the clock (through the windows), but lamps keep the room warm and
 * readable at night, light always falls from the open front, and the backdrop is a soft dusk plum.
 */
function indoorLighting(out: LightingState): LightingState {
  const n = out.night;
  return {
    ...out,
    hemiSky: lerpHex(out.hemiSky, '#ffe6c4', 0.25 + n * 0.55),
    hemiGround: lerpHex(out.hemiGround, '#b08a6e', 0.4 + n * 0.4),
    hemiIntensity: Math.max(out.hemiIntensity, 0.44 * Math.PI),
    sunColor: lerpHex(out.sunColor, '#ffd9a8', n * 0.8),
    sunIntensity: Math.max(0.5 * Math.PI, out.sunIntensity * 0.85),
    sky: lerpHex('#5a4a63', '#2b2238', n),
    sunDir: [0.3, 0.86, 0.42]
  };
}

/** Ambient floor added to characters at deep night, as a fraction of their own colour. */
const CHARACTER_NIGHT_LIFT = 0.24;

export function Lights() {
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const scene = useThree((s) => s.scene);
  const target = useMemo(() => new THREE.Object3D(), []);
  const goal = useRef<LightingState>(lightingAt(getClock().hour));
  const cols = useMemo(
    () => ({
      sky: new THREE.Color(),
      ground: new THREE.Color(),
      sun: new THREE.Color(),
      bg: new THREE.Color(),
      // Parsed goal colors (refreshed once a second with the goal, not parsed from strings every frame).
      gSky: new THREE.Color(),
      gGround: new THREE.Color(),
      gSun: new THREE.Color(),
      gBg: new THREE.Color()
    }),
    []
  );
  const timer = useRef(0);
  const first = useRef(true);
  const indoors = useRef(false);

  useEffect(() => {
    scene.add(target);
    scene.background = cols.bg;
    return () => {
      scene.remove(target);
      if (scene.background === cols.bg) scene.background = null;
    };
  }, [scene, target, cols]);

  useFrame((state, dt) => {
    timer.current -= dt;
    const inside = useWorld.getState().location === 'home';
    // Shared shader clock and levels (foliage sway, critters, character night floor): one write per frame.
    toonUniforms.uTime.value = state.clock.elapsedTime;
    toonUniforms.uSway.value = getSettings().reducedMotion ? 0 : 1;
    toonUniforms.uCharLift.value = worldRuntime.night * (inside ? 0.06 : CHARACTER_NIGHT_LIFT);
    if (inside !== indoors.current) {
      // Stepping through the door: switch the light at once (the door fade covers it).
      indoors.current = inside;
      timer.current = 0;
      first.current = true;
    }
    if (timer.current <= 0) {
      timer.current = 1;
      const next = lightingAt(getClock().hour);
      goal.current = inside ? indoorLighting(next) : next;
      const g2 = goal.current;
      cols.gSky.set(g2.hemiSky);
      cols.gGround.set(g2.hemiGround);
      cols.gSun.set(g2.sunColor);
      cols.gBg.set(g2.sky);
    }
    const g = goal.current;
    const k = first.current ? 1 : dampFactor(1.2, dt);
    first.current = false;
    cols.sky.lerp(cols.gSky, k);
    cols.ground.lerp(cols.gGround, k);
    cols.sun.lerp(cols.gSun, k);
    cols.bg.lerp(cols.gBg, k);
    worldRuntime.night += (g.night - worldRuntime.night) * k;
    const h = hemi.current;
    if (h) {
      h.color.copy(cols.sky);
      h.groundColor.copy(cols.ground);
      h.intensity += (g.hemiIntensity - h.intensity) * k;
    }
    const s = sun.current;
    if (s) {
      s.color.copy(cols.sun);
      s.intensity += (g.sunIntensity - s.intensity) * k;
      target.position.set(worldRuntime.camX, 0, worldRuntime.camZ);
      s.position.set(worldRuntime.camX + g.sunDir[0] * 40, g.sunDir[1] * 40, worldRuntime.camZ + g.sunDir[2] * 40);
    }
  });

  return (
    <>
      <hemisphereLight ref={hemi} intensity={1.25} />
      <directionalLight ref={sun} intensity={2.05} target={target} />
    </>
  );
}

/* ---------------- water glints & stars ---------------- */

const starGeo = new THREE.OctahedronGeometry(0.09, 0).scale(1, 0.4, 1);
const glintGeo = new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function WaterSparkles() {
  const stars = useRef<THREE.InstancedMesh>(null);
  const glints = useRef<THREE.InstancedMesh>(null);
  const starPos = useMemo(() => {
    const rng = mulberry32(77);
    const out: { x: number; z: number; ph: number }[] = [];
    for (let i = 0; i < 70; i++) {
      const a = rng() * Math.PI * 2;
      const r = 24 + rng() * 40;
      out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, ph: rng() * 10 });
    }
    return out;
  }, []);
  const moonMode = useRef<boolean | null>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const night = worldRuntime.night;
    const st = stars.current;
    if (st) {
      const vis = Math.max(0, (night - 0.4) / 0.6);
      st.visible = vis > 0.01;
      if (st.visible) {
        starPos.forEach((p, i) => {
          const tw = 0.6 + 0.4 * Math.sin(t * 2.2 + p.ph);
          _p.set(p.x, 0.09, p.z);
          _s.setScalar(vis * tw * 1.6);
          _m.compose(_p, _q.identity(), _s);
          st.setMatrixAt(i, _m);
        });
        st.instanceMatrix.needsUpdate = true;
      }
    }
    const gl = glints.current;
    if (gl) {
      const moon = night > 0.5;
      if (moon !== moonMode.current) {
        moonMode.current = moon;
        gl.material = moon
          ? toonMaterial('#dfe8ff', { emissive: '#dfe8ff', emissiveIntensity: 0.9, opacity: 0.75 })
          : toonMaterial('#fff4cf', { emissive: '#fff1c0', emissiveIntensity: 0.8, opacity: 0.7 });
      }
      for (let i = 0; i < 7; i++) {
        const shimmer = 0.6 + 0.4 * Math.sin(t * 1.8 + i * 1.7);
        _p.set(worldRuntime.camX + Math.sin(t * 0.7 + i) * 0.4 + (i % 2 ? 0.6 : -0.6), 0.08, worldRuntime.camZ - 17 - i * 1.3);
        _s.set((2.4 - i * 0.22) * shimmer, 1, 0.22);
        _m.compose(_p, _q.identity(), _s);
        gl.setMatrixAt(i, _m);
      }
      gl.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <>
      <instancedMesh ref={stars} args={[starGeo, toonMaterial('#ffffff', { emissive: '#fffbe0', emissiveIntensity: 1.1 }), starPos.length]} frustumCulled={false} />
      <instancedMesh ref={glints} args={[glintGeo, toonMaterial('#fff4cf', { opacity: 0.7 }), 7]} frustumCulled={false} renderOrder={3} />
    </>
  );
}

/* ---------------- fireflies ---------------- */

const flyGeo = new THREE.IcosahedronGeometry(0.07, 0);
const MAX_FLIES = 36;

export function Fireflies({ islandId }: { islandId: IslandId }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const season = useGameClock().season;
  const data = getIslandData(islandId);
  const flies = useMemo(() => {
    const rng = mulberry32(data.def.seed + 99);
    const anchors = data.flowerPatches.length ? data.flowerPatches : [data.layout.plaza];
    return Array.from({ length: MAX_FLIES }, () => {
      const a = anchors[Math.floor(rng() * anchors.length)];
      const x = a.x + (rng() - 0.5) * 6;
      const z = a.z + (rng() - 0.5) * 6;
      return { x, z, y: terrainHeight(data, x, z) + 0.6 + rng() * 0.9, ph: rng() * 20, sp: 0.4 + rng() * 0.6 };
    });
  }, [data]);
  const allowed = !data.rules.alwaysSnow && season !== 'winter';
  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    const vis = allowed ? Math.max(0, (worldRuntime.night - 0.3) / 0.5) : 0;
    m.visible = vis > 0.01;
    if (!m.visible) return;
    // Reduced motion: the fireflies hang almost still and glow steadily instead of drifting and blinking.
    const reduced = getSettings().reducedMotion;
    const t = state.clock.elapsedTime * (reduced ? 0.12 : 1);
    const count = Math.max(6, Math.round(MAX_FLIES * worldRuntime.particleScale * (reduced ? 0.5 : 1)));
    m.count = count;
    for (let i = 0; i < count; i++) {
      const f = flies[i];
      const tt = t * f.sp + f.ph;
      _p.set(f.x + Math.sin(tt * 0.7) * 1.2, f.y + Math.sin(tt * 1.3) * 0.35, f.z + Math.cos(tt * 0.6) * 1.2);
      const blink = 0.5 + 0.5 * Math.sin(tt * 3.1);
      _s.setScalar(Math.min(1, vis) * (0.5 + blink * 0.8));
      _m.compose(_p, _q.identity(), _s);
      m.setMatrixAt(i, _m);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[flyGeo, toonMaterial('#f6ff9e', { emissive: '#e8ff6a', emissiveIntensity: 1.2 }), MAX_FLIES]} frustumCulled={false} />;
}

/* ---------------- seasonal particles ---------------- */

type ParticleKind = 'petal' | 'leaf' | 'snow' | 'pollen';
const PARTICLE_GEO: Record<ParticleKind, THREE.BufferGeometry> = {
  petal: new THREE.BoxGeometry(0.16, 0.02, 0.11),
  leaf: new THREE.BoxGeometry(0.2, 0.02, 0.13),
  snow: new THREE.IcosahedronGeometry(0.06, 0),
  pollen: new THREE.IcosahedronGeometry(0.035, 0)
};
const PARTICLE_COLORS: Record<ParticleKind, string[]> = {
  petal: ['#ffc2d6', '#ffd6e4', '#ffffff', '#f9a8c8'],
  leaf: ['#e9a23b', '#e2703a', '#d9534f', '#f2c14e'],
  snow: ['#ffffff', '#f2f7ff'],
  pollen: ['#fffbe0', '#ffffff']
};
const MAX_PARTICLES = 110;

function particleKind(season: Season, alwaysSnow: boolean): ParticleKind {
  if (alwaysSnow) return 'snow';
  return season === 'spring' ? 'petal' : season === 'autumn' ? 'leaf' : season === 'winter' ? 'snow' : 'pollen';
}

export function SeasonParticles({ islandId }: { islandId: IslandId }) {
  const season = useGameClock().season;
  const data = getIslandData(islandId);
  const kind = particleKind(season, data.rules.alwaysSnow);
  const ref = useRef<THREE.InstancedMesh>(null);
  const parts = useMemo(() => {
    const rng = mulberry32(4242);
    return Array.from({ length: MAX_PARTICLES }, () => ({
      x: (rng() - 0.5) * 34,
      y: rng() * 11,
      z: (rng() - 0.6) * 28,
      ph: rng() * 10,
      fall: 0.4 + rng() * 0.5,
      spin: (rng() - 0.5) * 4
    }));
  }, []);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const cols = PARTICLE_COLORS[kind];
    const c = new THREE.Color();
    for (let i = 0; i < MAX_PARTICLES; i++) m.setColorAt(i, c.set(cols[i % cols.length]));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [kind]);
  const euler = useMemo(() => new THREE.Euler(), []);
  useFrame((state, dt) => {
    const m = ref.current;
    if (!m) return;
    const t = state.clock.elapsedTime;
    const reduced = getSettings().reducedMotion;
    const base = kind === 'pollen' ? 0.3 : kind === 'snow' ? 1 : 0.6;
    const count = Math.round(MAX_PARTICLES * base * worldRuntime.particleScale * (reduced ? 0.35 : 1));
    m.count = count;
    const fallMul = kind === 'snow' ? 1 : kind === 'pollen' ? 0.15 : 0.7;
    const step = Math.min(dt, 0.1);
    for (let i = 0; i < count; i++) {
      const p = parts[i];
      p.y -= p.fall * fallMul * step;
      if (p.y < 0) p.y += 11;
      const x = worldRuntime.camX + p.x + Math.sin(t * 0.6 + p.ph) * 0.8;
      const z = worldRuntime.camZ + p.z + Math.cos(t * 0.5 + p.ph) * 0.4;
      _p.set(x, p.y, z);
      euler.set(t * p.spin * 0.6, t * p.spin, t * p.spin * 0.4);
      _q.setFromEuler(euler);
      _s.setScalar(1);
      _m.compose(_p, _q, _s);
      m.setMatrixAt(i, _m);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  const mat = kind === 'snow' || kind === 'pollen' ? toonMaterial('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.35 }) : toonMaterial('#ffffff');
  return <instancedMesh key={kind} ref={ref} args={[PARTICLE_GEO[kind], mat, MAX_PARTICLES]} frustumCulled={false} />;
}
