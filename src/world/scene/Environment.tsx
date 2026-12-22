/** Lighting and the world grade, fireflies and the weather mood. All driven by the game clock. */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '../../core/rng';
import { getSettings } from '../../core/settings';
import { noRaycast, shadowMaterial } from '../../core/three/decals';
import { gradeUniforms, toonMaterial, toonUniforms, type ToonShaderPatch } from '../../core/three/toon';
import type { IslandId } from '../../core/types';
import { ATMOSPHERES, gradeFor, moodFor, twilight } from '../atmosphere';
import { dampFactor } from '../camera';
import { getClock, useGameClock } from '../clock';
import { getIslandData } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import { lerpHex, lightingAt, type LightingState } from '../lighting';
import { useWorld, worldRuntime } from '../store';
import { lifeShare } from '../growth';
import { useGrowthLevel } from './growthHooks';
import { groundUniforms, waterUniforms } from './materials';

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

/** Drift of the cloud shadows, in pattern units per second. */
const CLOUD_WIND = [0.021, 0.012] as const;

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
      gBg: new THREE.Color(),
      gHaze: new THREE.Color(),
      gGlint: new THREE.Color()
    }),
    []
  );
  /** The grade the shaders are easing toward (plain numbers: ink rgb, levels, haze, mist, cloud, vignette). */
  const grade = useRef({ ink: [1, 1, 1], lo: 0.5, hi: 0.9, amount: 0, rim: 0, haze: 0, mist: 0, cloud: 0, vignette: 0, hatch: 0, glitter: 0, stars: 0, path: 0 });
  const timer = useRef(0);
  const first = useRef(true);
  const indoors = useRef(false);
  const island = useRef('');

  useEffect(() => {
    scene.add(target);
    scene.background = cols.bg;
    // The grade belongs to this scene only: other renderers that share the toon materials stay ungraded.
    const before = scene.onBeforeRender;
    const after = scene.onAfterRender;
    scene.onBeforeRender = () => {
      gradeUniforms.uTdOn.value = 1;
    };
    scene.onAfterRender = () => {
      gradeUniforms.uTdOn.value = 0;
    };
    return () => {
      scene.remove(target);
      if (scene.background === cols.bg) scene.background = null;
      scene.onBeforeRender = before;
      scene.onAfterRender = after;
      gradeUniforms.uTdOn.value = 0;
    };
  }, [scene, target, cols]);

  useFrame((state, dt) => {
    timer.current -= dt;
    const world = useWorld.getState();
    const inside = world.location === 'home';
    const settings = getSettings();
    const reduced = settings.reducedMotion;
    // Shared shader clock and levels (foliage sway, critters, character night floor): one write per frame.
    toonUniforms.uTime.value = state.clock.elapsedTime;
    toonUniforms.uSway.value = reduced ? 0 : 1;
    toonUniforms.uCharLift.value = worldRuntime.night * (inside ? 0.06 : CHARACTER_NIGHT_LIFT);
    if (inside !== indoors.current || world.currentIsland !== island.current) {
      // Stepping through the door or landing on another island: switch at once (the fade covers it).
      indoors.current = inside;
      island.current = world.currentIsland;
      timer.current = 0;
      first.current = true;
    }
    if (timer.current <= 0) {
      timer.current = 1;
      const hour = getClock().hour;
      const next = lightingAt(hour);
      goal.current = inside ? indoorLighting(next) : next;
      const g2 = goal.current;
      cols.gSky.set(g2.hemiSky);
      cols.gGround.set(g2.hemiGround);
      cols.gSun.set(g2.sunColor);
      cols.gBg.set(g2.sky);
      const detail = worldRuntime.extras ? 1 : 0;
      const gr = gradeFor(ATMOSPHERES[getIslandData(world.currentIsland).def.biome], g2, { dusk: hour >= 12, indoors: inside, detail });
      const t = grade.current;
      t.ink = gr.ink;
      t.lo = gr.inkLo;
      t.hi = gr.inkHi;
      t.amount = gr.inkAmount;
      t.rim = gr.rim;
      t.haze = gr.haze;
      t.mist = gr.mist;
      t.cloud = gr.cloud;
      t.vignette = gr.vignette;
      t.hatch = gr.hatch;
      cols.gHaze.set(gr.hazeColor);
      // The glitter path lies under the sun (to the east in the morning) or the moon; none indoors or on low.
      t.glitter = detail * (0.55 + 0.45 * twilight(g2.night));
      t.stars = detail * Math.max(0, (g2.night - 0.5) / 0.5);
      t.path = g2.sunDir[0] * 11;
      cols.gGlint.set(lerpHex('#fff2c4', '#dfe8ff', Math.min(1, g2.night * 1.4)));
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
    // The grade: eased like the lights, written straight into the shared uniforms (no allocation).
    const t = grade.current;
    const ink = gradeUniforms.uTdInk.value;
    ink.x += (t.ink[0] - ink.x) * k;
    ink.y += (t.ink[1] - ink.y) * k;
    ink.z += (t.ink[2] - ink.z) * k;
    // Contact shadows share the ink (their baked colour is a neutral navy).
    shadowMaterial().color.setRGB(ink.x * 1.25, ink.y * 1.25, ink.z * 1.25);
    const lv = gradeUniforms.uTdInkLevels.value;
    lv.x += (t.lo - lv.x) * k;
    lv.y += (t.hi - lv.y) * k;
    lv.z += (t.amount - lv.z) * k;
    lv.w += (t.rim - lv.w) * k;
    const hz = gradeUniforms.uTdHaze.value;
    // Haze starts just beyond the point the camera looks at and is complete one more camera distance out, so
    // the close view melts into the distance while the far view stays crisp as a map.
    const d = worldRuntime.camDist;
    hz.x = d * 1.05 + 2;
    hz.y = 1 / (d * 0.9 + 6);
    hz.z += (t.haze - hz.z) * k;
    hz.w += (t.mist - hz.w) * k;
    gradeUniforms.uTdHazeColor.value.lerp(cols.gHaze, k);
    const cl = gradeUniforms.uTdCloud.value;
    if (!reduced) {
      const step = Math.min(dt, 0.1);
      cl.x += CLOUD_WIND[0] * step;
      cl.y += CLOUD_WIND[1] * step;
    }
    cl.z += (t.cloud - cl.z) * k;
    cl.w = 0.19;
    const vg = gradeUniforms.uTdVig.value;
    vg.x += (t.vignette - vg.x) * k;
    vg.y += (t.hatch - vg.y) * k;
    const view = waterUniforms.uSeaView.value;
    view.x = worldRuntime.camX;
    view.y = worldRuntime.camZ;
    view.z += (t.path - view.z) * k;
    view.w = worldRuntime.night;
    const fx = waterUniforms.uSeaFx.value;
    fx.x = worldRuntime.extras ? 1 : 0;
    fx.y += (t.glitter - fx.y) * k;
    fx.z += (t.stars - fx.z) * k;
    waterUniforms.uSeaGlint.value.lerp(cols.gGlint, k);
    groundUniforms.uGround.value.x = fx.x;
  });

  return (
    <>
      <hemisphereLight ref={hemi} intensity={1.25} />
      <directionalLight ref={sun} intensity={2.05} target={target} />
    </>
  );
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/* ---------------- fireflies ---------------- */

const flyGeo = new THREE.IcosahedronGeometry(0.07, 0);
const MAX_FLIES = 44;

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
  const life = lifeShare(useGrowthLevel(islandId));
  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    const vis = allowed ? Math.max(0, (worldRuntime.night - 0.3) / 0.5) : 0;
    m.visible = vis > 0.01;
    if (!m.visible) return;
    // Reduced motion: the fireflies hang almost still and glow steadily instead of drifting and blinking.
    const reduced = getSettings().reducedMotion;
    const t = state.clock.elapsedTime * (reduced ? 0.12 : 1);
    const count = Math.max(6, Math.round(MAX_FLIES * life * worldRuntime.particleScale * (reduced ? 0.5 : 1)));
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

/* ---------------- weather mood ---------------- */

const MAX_MOTES = 120;
/** The box of air (metres) the motes live in; it wraps around the camera so the air is never empty. */
const MOOD_BOX = [34, 11, 28] as const;

/**
 * uMoodA = (fall m/s, drift m/s, wobble m, spin), uMoodB = (size, glow, flatness 0..1, visibility),
 * uMoodView = (camera x, camera z, mood clock, 0).
 */
const moodUniforms = {
  uMoodA: { value: new THREE.Vector4(0.4, 0.4, 0.8, 0) },
  uMoodB: { value: new THREE.Vector4(1, 0, 0, 1) },
  uMoodView: { value: new THREE.Vector4(0, 0, 0, 0) }
};

/**
 * Every mote is placed by the vertex shader from one per-instance seed: it falls (or rises), drifts with the
 * wind, wobbles and tumbles inside a box that follows the camera, and shrinks to nothing at the top and bottom
 * so nothing pops. No per-frame CPU work at all.
 */
const MOOD_PATCH: ToonShaderPatch = {
  key: 'mood',
  apply(shader) {
    for (const [name, u] of Object.entries(moodUniforms)) shader.uniforms[name] = u;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec4 uMoodA;
        uniform vec4 uMoodB;
        uniform vec4 uMoodView;
        attribute vec4 aSeed;
        vec3 moodCenter() {
          vec3 box = vec3(${MOOD_BOX[0].toFixed(1)}, ${MOOD_BOX[1].toFixed(1)}, ${MOOD_BOX[2].toFixed(1)});
          float t = uMoodView.z;
          float y = mod(aSeed.y * box.y - uMoodA.x * t * (0.6 + 0.8 * aSeed.w), box.y);
          vec2 xz = aSeed.xz * box.xz + uMoodA.y * t * vec2(1.0, 0.35);
          vec2 rel = mod(xz - uMoodView.xy, box.xz) - box.xz * 0.5;
          float ph = aSeed.w * 40.0;
          return vec3(uMoodView.x + rel.x + sin(t * 0.6 + ph) * uMoodA.z, y, uMoodView.y + rel.y - 3.0 + cos(t * 0.5 + ph) * uMoodA.z * 0.5);
        }`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `float mAng = uMoodView.z * uMoodA.w * (aSeed.w - 0.5) * 2.0 + aSeed.w * 30.0;
        float mC = cos(mAng);
        float mS = sin(mAng);
        float mC2 = cos(mAng * 0.7 + 1.0);
        float mS2 = sin(mAng * 0.7 + 1.0);
        vec3 objectNormal = vec3(normal.x * mC + normal.z * mS, normal.y, normal.z * mC - normal.x * mS);
        objectNormal = vec3(objectNormal.x, objectNormal.y * mC2 - objectNormal.z * mS2, objectNormal.z * mC2 + objectNormal.y * mS2);`
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 mCenter = moodCenter();
        float mFade = smoothstep(0.0, 0.9, mCenter.y) * (1.0 - smoothstep(${(MOOD_BOX[1] - 1.5).toFixed(1)}, ${MOOD_BOX[1].toFixed(1)}, mCenter.y));
        vec3 mLocal = position * vec3(1.0, mix(1.0, 0.14, uMoodB.z), mix(1.0, 0.72, uMoodB.z)) * uMoodB.x * uMoodB.w * mFade * (0.7 + 0.6 * aSeed.x);
        mLocal = vec3(mLocal.x * mC + mLocal.z * mS, mLocal.y, mLocal.z * mC - mLocal.x * mS);
        mLocal = vec3(mLocal.x, mLocal.y * mC2 - mLocal.z * mS2, mLocal.z * mC2 + mLocal.y * mS2);
        vec3 transformed = mCenter + mLocal;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uMoodB;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uMoodB.y;');
  }
};

let moteGeo: THREE.InstancedBufferGeometry | null = null;
/** An octahedron mote (flattened into a petal by the shader) with a random seed per instance. */
function moteGeometry(): THREE.InstancedBufferGeometry {
  if (moteGeo) return moteGeo;
  const base = new THREE.OctahedronGeometry(0.085, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', base.getAttribute('position'));
  g.setAttribute('normal', base.getAttribute('normal'));
  const rng = mulberry32(4242);
  const seeds = new Float32Array(MAX_MOTES * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rng();
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  moteGeo = g;
  return g;
}

const moodMat = () => toonMaterial('#ffffff', { shader: MOOD_PATCH });

/**
 * What drifts in the island's air: seeds, petals, sea spray, spores, floating lantern lights, snow, embers,
 * stardust, or the season's leaves and snow (see `moodFor`). One instanced draw call.
 */
export function MoodParticles({ islandId }: { islandId: IslandId }) {
  const season = useGameClock().season;
  const biome = getIslandData(islandId).def.biome;
  const mood = moodFor(biome, season);
  const ref = useRef<THREE.InstancedMesh>(null);
  const clock = useRef(0);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const c = new THREE.Color();
    for (let i = 0; i < MAX_MOTES; i++) m.setColorAt(i, c.set(mood.colors[i % mood.colors.length]));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    moodUniforms.uMoodA.value.set(mood.fall, mood.drift, mood.wobble, mood.spin);
    moodUniforms.uMoodB.value.set(mood.size, mood.glow, mood.shape === 'flake' ? 1 : 0, 1);
  }, [mood]);
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    const reduced = getSettings().reducedMotion;
    // Reduced motion: far fewer motes, almost hanging in the air.
    clock.current += Math.min(dt, 0.1) * (reduced ? 0.12 : 1);
    const vis = mood.nightOnly > 0 ? Math.min(1, Math.max(0, (worldRuntime.night - 0.3) / 0.4)) : 1;
    m.count = vis > 0.01 ? Math.round(MAX_MOTES * mood.density * worldRuntime.particleScale * (reduced ? 0.35 : 1)) : 0;
    moodUniforms.uMoodB.value.w = vis;
    moodUniforms.uMoodView.value.set(worldRuntime.camX, worldRuntime.camZ, clock.current, 0);
  });
  return <instancedMesh ref={ref} args={[moteGeometry(), moodMat(), MAX_MOTES]} frustumCulled={false} raycast={noRaycast} name="mood" />;
}
