/** Shared world materials (all via toonMaterial) and the night-glow level switch. */
import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { SWAY_PATCH, toonMaterial, toonUniforms, type ToonShaderPatch } from '../../core/three/toon';
import { worldRuntime } from '../store';

export const vertexColorMat = () => toonMaterial('#ffffff', { vertexColors: true });
export const whiteMat = () => toonMaterial('#ffffff');
/** Vertex-colored material whose vertices sway in the wind (foliage, grass, reeds, their trunks and snow caps). */
export const swayMat = () => toonMaterial('#ffffff', { vertexColors: true, shader: SWAY_PATCH });

/* ---------------- water ---------------- */

/**
 * Sea uniforms (one sea is drawn at a time, so they are plain shared objects).
 *  - uWaveAmp / uWavePhase: wave height and phase (time × speed, accumulated on the CPU so changing the speed
 *    never makes the sea jump). Written by the Water component.
 *  - uSeaShallow / uSeaMid / uSeaDeep: the island's three chart tones, set when its sea mounts.
 *  - uSeaView: camera target x, z, sideways offset of the sun / moon glitter path, night level.
 *  - uSeaFx: detail level (0 on the low tier: no glyphs, no glitter), glitter strength, star strength.
 *  - uSeaGlint: colour of the glitter (warm by day, moon-pale at night).
 */
export const waterUniforms = {
  uWaveAmp: { value: 0.065 },
  uWavePhase: { value: 0 },
  uSeaShallow: { value: new THREE.Color('#bfeee8') },
  uSeaMid: { value: new THREE.Color('#6cc3d5') },
  uSeaDeep: { value: new THREE.Color('#3f93b3') },
  uSeaView: { value: new THREE.Vector4(0, 0, 0, 0) },
  uSeaFx: { value: new THREE.Vector4(1, 1, 0, 0) },
  uSeaGlint: { value: new THREE.Color('#fff4cf') }
};

const HASH_GLSL = `
float tdHash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}`;

/**
 * The sea, drawn like a chart that came alive: stepped depth bands that follow the coast (each with a pale
 * contour line), clear shallows that show the sand, a scalloped foam edge that breathes with the swell, small
 * inked wave marks out at sea, a glitter path under the sun or moon and, at night, reflected stars. Everything
 * is computed in the shader from the vertex attribute `aShore` (metres seaward of the waterline): one draw call,
 * no textures, and waves in the vertex shader on a static geometry.
 */
const WATER_PATCH: ToonShaderPatch = {
  key: 'water',
  apply(shader) {
    shader.uniforms.uTime = toonUniforms.uTime;
    for (const [name, u] of Object.entries(waterUniforms)) shader.uniforms[name] = u;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWaveAmp;
        uniform float uWavePhase;
        attribute float aAmp;
        attribute float aShore;
        varying vec2 vWaterXZ;
        varying float vShore;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed.y += uWaveAmp * aAmp * (sin(position.x * 0.33 + uWavePhase * 1.1) + sin(position.z * 0.41 - uWavePhase * 0.85) * 0.8 + sin((position.x + position.z) * 0.9 + uWavePhase * 1.7) * 0.25);
        vWaterXZ = position.xz;
        vShore = aShore;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWavePhase;
        uniform vec3 uSeaShallow;
        uniform vec3 uSeaMid;
        uniform vec3 uSeaDeep;
        uniform vec4 uSeaView;
        uniform vec4 uSeaFx;
        uniform vec3 uSeaGlint;
        varying vec2 vWaterXZ;
        varying float vShore;
        ${HASH_GLSL}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 sw = vWaterXZ;
        float sFar = diffuseColor.a;
        float sBreath = sin(uWavePhase * 0.7);
        // A hand-drawn wobble (metres) so no band is a perfect offset of the coast.
        float sWob = sin(sw.x * 0.31 + sw.y * 0.17 + 1.3) * 0.55 + sin(sw.x * 0.13 - sw.y * 0.29) * 0.45;
        float sD = max(vShore + sWob * 0.7 + sBreath * 0.14, 0.0);
        // Bands widen with distance from the shore: edges at 1.2, 4.7, 10.6, 19 and 30 m. Six flat tones, like
        // the layers of a depth chart.
        float sU = sqrt(sD) * 0.92;
        float sBand = min(floor(sU), 5.0);
        vec3 sCol = sBand < 0.5 ? uSeaShallow
          : sBand < 1.5 ? mix(uSeaShallow, uSeaMid, 0.5)
          : sBand < 2.5 ? uSeaMid
          : sBand < 3.5 ? mix(uSeaMid, uSeaDeep, 0.45)
          : sBand < 4.5 ? mix(uSeaMid, uSeaDeep, 0.8) : uSeaDeep;
        // Pale contour at the inner edge of every band (the lit edge of a paper layer), fading out to sea.
        float sLineW = 0.07 / sqrt(max(sD, 1.0));
        float sLine = (1.0 - smoothstep(sLineW, sLineW * 1.8, fract(sU))) * step(1.0, sU) * step(sU, 5.6) * (0.62 - sBand * 0.07);
        sCol = mix(sCol, vec3(1.0), sLine);
        // Ponds and anything landward of the waterline: one calm, clear tone.
        float sSea = step(-0.6, vShore);
        sCol = mix(mix(uSeaShallow, uSeaMid, 0.35), sCol, sSea);
        float sAlpha = mix(0.56, mix(0.42, 0.95, smoothstep(0.0, 3.2, vShore)), sSea);
        float tdSpark = 0.0;
        if (uSeaFx.x > 0.5) {
          // Inked wave marks, one per 4.4 m cell on about a third of the cells, fading in and out.
          vec2 gp = sw / 4.4;
          vec2 gc = floor(gp);
          float gh = tdHash(gc);
          vec2 gf = (fract(gp) - 0.5) * 4.4 - (vec2(fract(gh * 7.3), fract(gh * 3.1)) - 0.5) * vec2(1.4, 1.8);
          float gArc = 0.12 * abs(sin(gf.x * 3.4));
          float glyph = (1.0 - smoothstep(0.03, 0.075, abs(gf.y - gArc))) * (1.0 - smoothstep(0.78, 0.92, abs(gf.x)));
          glyph *= step(0.64, gh) * smoothstep(3.5, 7.0, vShore) * (0.5 + 0.5 * sin(uTime * 0.3 + gh * 40.0));
          sCol = mix(sCol, vec3(1.0), glyph * 0.42 * (1.0 - smoothstep(60.0, 110.0, vShore)));
          // Glitter: twinkling points, dense in the path under the sun or moon, sparse (stars) everywhere at night.
          vec2 kp = sw / 0.85;
          vec2 kc = floor(kp);
          float kh = tdHash(kc + 17.0);
          vec2 kf = fract(kp) - 0.5 - (vec2(fract(kh * 5.3), fract(kh * 9.1)) - 0.5) * 0.6;
          float kTw = max(0.0, sin(uTime * (1.2 + kh * 2.2) + kh * 50.0));
          float kPath = exp(-pow((sw.x - uSeaView.x - uSeaView.z) / 3.2, 2.0)) * smoothstep(uSeaView.y + 9.0, uSeaView.y - 12.0, sw.y);
          float kDens = max(kPath * uSeaFx.y, uSeaFx.z * 0.16);
          tdSpark = (1.0 - smoothstep(0.05, 0.17, length(kf))) * kTw * kTw * step(1.0 - kDens * 0.5, fract(kh * 13.7)) * smoothstep(0.6, 2.5, vShore);
        }
        // The lapping edge: scalloped foam right at the waterline, then a thin broken line a little further out.
        float sScallop = 0.16 * sin(sw.x * 1.9 + sw.y * 1.3 + uWavePhase * 0.4) * sin(sw.x * 0.7 - sw.y * 1.1);
        float sFoam = (1.0 - smoothstep(0.0, 0.1, vShore - 0.3 - 0.22 * sBreath - sScallop)) * step(-0.25, vShore);
        float sLine2 = vShore - 1.75 - sBreath * 0.32 - sin(sw.x * 0.8 + sw.y * 0.6 + uWavePhase * 0.5) * 0.12;
        float sDash = smoothstep(-0.35, -0.1, sin(sw.x * 0.9 - sw.y * 0.7 + uWavePhase * 0.25));
        sFoam = max(sFoam, (1.0 - smoothstep(0.04, 0.16, abs(sLine2))) * sDash * (0.5 + 0.2 * sBreath));
        sCol = mix(sCol, vec3(1.0), sFoam);
        diffuseColor.rgb = sCol;
        diffuseColor.a = mix(max(sAlpha, sFoam * 0.96), 1.0, sFar);`
      )
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n        totalEmissiveRadiance += uSeaGlint * tdSpark;`);
  }
};

export const waterMat = () => toonMaterial('#ffffff', { vertexColors: true, transparent: true, shader: WATER_PATCH });

/* ---------------- ground ---------------- */

/**
 * Ground uniforms: uGround = (detail 0/1, snow 0..1, 0, 0); uGroundPlaza = (centre x, z, radius, 0); uGroundSand / uGroundDeep = the island's wet sand
 * and sea-bed tones (the grass tones stay in the vertex colours).
 */
export const groundUniforms = {
  uGround: { value: new THREE.Vector4(1, 0, 0, 0) },
  uGroundPlaza: { value: new THREE.Vector4(0, 0, 4.3, 0) },
  uGroundSand: { value: new THREE.Color('#f7e2b0') },
  uGroundDeep: { value: new THREE.Color('#3f93b3') }
};

/**
 * The painted ground. The mesh carries flat vertex colours plus two attributes: `aMat` (what a face is: 0 grass,
 * 1 sand, 2 path, 3 plaza, 4 rock, 5 sea bed) and `aField` (signed metres to the sand line, the path edge and
 * the plaza rim; negative inside; the plaza itself is measured exactly from a uniform). From those the shader paints, per pixel:
 *  - cut-paper edges: where one ground layer meets another, an ink line, a soft shadow on the lower layer and a
 *    lit lip on the upper one;
 *  - large painted tone shapes and chart tick marks on grass, stipple on sand, strata on rock, ring lines on
 *    the plaza;
 *  - a wet band, tide lines and a moving foam line along every waterline, and stepped tones on the sea bed.
 */
const GROUND_PATCH: ToonShaderPatch = {
  key: 'ground',
  apply(shader) {
    shader.uniforms.uWavePhase = waterUniforms.uWavePhase;
    for (const [name, u] of Object.entries(groundUniforms)) shader.uniforms[name] = u;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aMat;
        attribute vec3 aField;
        varying float vMat;
        varying vec3 vField;`
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vMat = aMat;\n        vField = aField;`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWavePhase;
        uniform vec4 uGround;
        uniform vec4 uGroundPlaza;
        uniform vec3 uGroundSand;
        uniform vec3 uGroundDeep;
        varying float vMat;
        varying vec3 vField;
        ${HASH_GLSL}
        // One ground layer meeting another at field value 0 (f < 0 on the lower layer).
        vec3 tdLayerEdge(vec3 c, float f, float shadowW, float shadowK) {
          c *= 1.0 - shadowK * (1.0 - smoothstep(0.0, shadowW, -f)) * step(f, 0.0);
          c *= 1.0 + 0.07 * (1.0 - smoothstep(0.03, 0.2, f)) * step(0.0, f);
          return c * (1.0 - 0.3 * (1.0 - smoothstep(0.025, 0.06, abs(f))));
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 gc = diffuseColor.rgb;
          vec2 gw = vTdW.xz;
          float gy = vTdW.y;
          float gDetail = uGround.x * (1.0 - smoothstep(26.0, 44.0, vViewPosition.z));
          float gSnow = 1.0 - 0.65 * uGround.y;
          float gPlaza = length(gw - uGroundPlaza.xy) - uGroundPlaza.z;
          if (vMat < 0.5) {
            // Grass: three painted tones in large soft-edged shapes, then tick marks.
            vec2 p = gw * 0.21;
            p += 0.9 * sin(p.yx * 1.3 + vec2(0.7, 2.9));
            float n1 = sin(p.x) * sin(p.y);
            float n2 = sin(gw.x * 0.57 + 1.0) * sin(gw.y * 0.63 + 4.0) + 0.5 * sin(gw.x * 1.3 - gw.y * 1.1);
            gc *= 1.0 + gSnow * (0.06 * smoothstep(0.16, 0.2, n1) - 0.065 * smoothstep(0.28, 0.32, -n1) + 0.04 * smoothstep(0.62, 0.66, n2));
            if (gDetail > 0.01) {
              vec2 tp = gw / 0.9;
              float th = tdHash(floor(tp));
              vec2 tf = fract(tp) - 0.5 - (vec2(fract(th * 7.1), fract(th * 3.7)) - 0.5) * 0.55;
              float lean = (fract(th * 11.3) - 0.5) * 0.9;
              float tick = (1.0 - smoothstep(0.016, 0.034, abs(tf.x + tf.y * lean))) * (1.0 - smoothstep(0.07, 0.1, abs(tf.y)));
              tick += (1.0 - smoothstep(0.016, 0.034, abs(tf.x - 0.09 + tf.y * (lean + 0.5)))) * (1.0 - smoothstep(0.045, 0.07, abs(tf.y - 0.02)));
              gc *= 1.0 - 0.17 * min(tick, 1.0) * step(0.42, th) * gDetail * gSnow;
            }
          } else if (vMat < 2.5) {
            // Sand and paths: stipple (the chart sign for sand), sparser on paths.
            if (gDetail > 0.01) {
              vec2 dp = gw / 0.46;
              float dh = tdHash(floor(dp) + 5.0);
              vec2 df = fract(dp) - 0.5 - (vec2(fract(dh * 5.7), fract(dh * 9.3)) - 0.5) * 0.6;
              float dotK = (1.0 - smoothstep(0.05, 0.085, length(df))) * step(vMat < 1.5 ? 0.55 : 0.78, dh);
              gc *= 1.0 - 0.13 * dotK * gDetail * gSnow;
            }
            if (vMat > 1.5) gc *= 1.0 + 0.05 * smoothstep(0.1, 0.6, -vField.y);
          } else if (vMat < 3.5) {
            // Plaza: an ink line on every paving ring.
            float pr = gPlaza + uGroundPlaza.z;
            float ring = min(min(abs(pr - 1.3), abs(pr - 2.6)), abs(pr - 3.9));
            gc *= 1.0 - 0.16 * (1.0 - smoothstep(0.02, 0.055, ring));
          } else if (vMat < 4.5) {
            // Rock: strata, like stacked paper.
            float st = fract(gy * 2.1 + sin(gw.x * 0.7 + gw.y * 0.9) * 0.12);
            gc *= 1.0 - 0.08 * step(0.5, st) - 0.14 * (1.0 - smoothstep(0.0, 0.07, st));
          }
          // Layer edges: grass over sand, path cut into grass, plaza set into grass.
          if (vMat < 3.5) {
            gc = tdLayerEdge(gc, vField.x, 0.5, 0.15);
            gc = tdLayerEdge(gc, vField.y, 0.26, 0.11);
            gc = tdLayerEdge(gc, -gPlaza, 0.3, 0.1);
          }
          // Waterline: wet band, two old tide lines, a moving lace of foam, stepped sea bed.
          float gTide = 0.03 + 0.03 * sin(uWavePhase * 0.7) + 0.012 * sin(gw.x * 1.9 + gw.y * 1.3);
          if (gy < 0.62 && vMat > 0.5 && vMat < 1.5) {
            gc *= 1.0 - 0.045 * (1.0 - smoothstep(0.008, 0.022, abs(gy - 0.33 - gTide * 0.6))) - 0.03 * (1.0 - smoothstep(0.008, 0.02, abs(gy - 0.52 - gTide)));
          }
          if (gy < 0.2) {
            float wet = 1.0 - smoothstep(0.1 + gTide, 0.125 + gTide, gy);
            gc = mix(gc, gc * vec3(0.8, 0.83, 0.86), wet * step(vMat, 4.5));
            if (gy < 0.0) {
              float db = min(floor(-gy / 0.5), 4.0) / 4.0;
              gc = mix(uGroundSand * 0.84, uGroundDeep, db);
              gc *= 1.0 + 0.07 * (1.0 - smoothstep(0.0, 0.05, fract(-gy / 0.5)));
            }
            gc = mix(gc, vec3(1.0), (1.0 - smoothstep(0.012, 0.03, abs(gy - gTide))) * 0.85);
          }
          diffuseColor.rgb = gc;
        }`
      );
  }
};

export const groundMat = () => toonMaterial('#ffffff', { vertexColors: true, shader: GROUND_PATCH });

const LEVELS = [0.04, 0.4, 0.75, 1.05];

/** Warm glow (windows, lanterns, fire) at a night level 0..3. */
export const warmGlowMat = (level: number) => toonMaterial('#ffffff', { vertexColors: true, emissive: '#ffcf7a', emissiveIntensity: LEVELS[level] });
/** Cool crystal glow, tinted per instance. */
export const crystalMat = (level: number) => toonMaterial('#ffffff', { emissive: '#a99cff', emissiveIntensity: 0.12 + LEVELS[level] * 0.45 });

/** Star blooms: swaying, and softly lit from within once night falls. */
export const bloomMat = (level: number) => toonMaterial('#ffffff', { vertexColors: true, emissive: '#ffd98a', emissiveIntensity: [0, 0.1, 0.22, 0.34][level], shader: SWAY_PATCH });

export function nightLevel(night: number): number {
  return night < 0.15 ? 0 : night < 0.4 ? 1 : night < 0.7 ? 2 : 3;
}

/** Swap a mesh's material when the night level changes (no per-frame allocation). */
export function useNightMaterial(ref: RefObject<THREE.Mesh | THREE.InstancedMesh | null>, make: (level: number) => THREE.Material): void {
  const last = useRef(-1);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const lvl = nightLevel(worldRuntime.night);
    if (lvl !== last.current) {
      last.current = lvl;
      m.material = make(lvl);
    }
  });
}
