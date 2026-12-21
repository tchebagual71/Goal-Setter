/** Shared world materials (all via toonMaterial) and the night-glow level switch. */
import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import type * as THREE from 'three';
import { SWAY_PATCH, toonMaterial, toonUniforms, type ToonShaderPatch } from '../../core/three/toon';
import { worldRuntime } from '../store';

export const vertexColorMat = () => toonMaterial('#ffffff', { vertexColors: true });
export const whiteMat = () => toonMaterial('#ffffff');
/** Vertex-colored material whose vertices sway in the wind (foliage, grass, reeds, their trunks and snow caps). */
export const swayMat = () => toonMaterial('#ffffff', { vertexColors: true, shader: SWAY_PATCH });

/* ---------------- water ---------------- */

/** Wave height and speed (smaller and slower with reduced motion). Written by the Water component. */
export const waterUniforms = {
  uWaveAmp: { value: 0.065 },
  /** Wave phase = time × speed, accumulated on the CPU so changing the speed never makes the sea jump. */
  uWavePhase: { value: 0 }
};

/**
 * The sea: waves in the vertex shader (the geometry is static), and in the fragment shader a slow drifting
 * colour variation so open water is not one flat tone, a pale shallow band hugging the shore and a second, thin
 * foam line that breathes in and out a little further out.
 */
const WATER_PATCH: ToonShaderPatch = {
  key: 'water',
  apply(shader) {
    shader.uniforms.uTime = toonUniforms.uTime;
    shader.uniforms.uWaveAmp = waterUniforms.uWaveAmp;
    shader.uniforms.uWavePhase = waterUniforms.uWavePhase;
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
        varying vec2 vWaterXZ;
        varying float vShore;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wVar = sin(vWaterXZ.x * 0.19 + uTime * 0.07) * sin(vWaterXZ.y * 0.23 - uTime * 0.05) * 0.55
          + sin((vWaterXZ.x + vWaterXZ.y) * 0.083 + 1.7) * sin((vWaterXZ.x - vWaterXZ.y) * 0.061 - uTime * 0.03) * 0.45;
        diffuseColor.rgb *= 1.0 + wVar * 0.075;
        float wBand = 1.0 - smoothstep(0.0, 3.2, vShore);
        diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.22 + vec3(0.05, 0.09, 0.08), vec3(1.0)), wBand * 0.6);
        float wLine = vShore - 1.75 - sin(uWavePhase * 0.7) * 0.32 - sin(vWaterXZ.x * 0.8 + vWaterXZ.y * 0.6 + uWavePhase * 0.5) * 0.1;
        float wFoam = (1.0 - smoothstep(0.05, 0.2, abs(wLine))) * (0.3 + 0.14 * sin(uWavePhase * 0.7 + 1.6));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), wFoam);`
      );
  }
};

export const waterMat = () => toonMaterial('#ffffff', { vertexColors: true, transparent: true, shader: WATER_PATCH });

const LEVELS = [0.04, 0.4, 0.75, 1.05];

/** Warm glow (windows, lanterns, fire) at a night level 0..3. */
export const warmGlowMat = (level: number) => toonMaterial('#ffffff', { vertexColors: true, emissive: '#ffcf7a', emissiveIntensity: LEVELS[level] });
/** Cool crystal glow, tinted per instance. */
export const crystalMat = (level: number) => toonMaterial('#ffffff', { emissive: '#a99cff', emissiveIntensity: 0.12 + LEVELS[level] * 0.45 });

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
