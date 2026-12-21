/**
 * Dev/e2e-only renderer probe. OWNER: lead (src/core). Mounted inside the <Canvas> only when the URL has `?e2e`.
 * Exposes `window.__tidy.renderInfo()` (draw calls / triangles of the last rendered frame, current DPR)
 * so Playwright can profile the scene. Has no effect on gameplay or rendering.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Frustum, Matrix4, type InstancedMesh, type Mesh, type Object3D, type Points } from 'three';

export interface RenderInfoSnapshot {
  calls: number;
  triangles: number;
  points: number;
  lines: number;
  geometries: number;
  textures: number;
  programs: number;
  dpr: number;
  /** Highest draw-call count seen since the last `resetRenderPeak()`. */
  peakCalls: number;
}

export function PerfProbe() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const last = useRef<RenderInfoSnapshot>({ calls: 0, triangles: 0, points: 0, lines: 0, geometries: 0, textures: 0, programs: 0, dpr: 1, peakCalls: 0 });

  // info.render is reset at the start of every gl.render(), so at the start of the next frame it still holds
  // the totals of the previous one.
  useFrame(() => {
    const r = gl.info.render;
    const s = last.current;
    s.calls = r.calls;
    s.triangles = r.triangles;
    s.points = r.points;
    s.lines = r.lines;
    if (r.calls > s.peakCalls) s.peakCalls = r.calls;
  });

  useEffect(() => {
    const tidy = window.__tidy;
    if (!tidy) return;
    tidy.renderInfo = (): RenderInfoSnapshot => {
      const s = last.current;
      return {
        ...s,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
        programs: gl.info.programs?.length ?? 0,
        dpr: gl.getPixelRatio()
      };
    };
    /** Visible, in-frustum meshes grouped by their nearest named ancestor (or component path), heaviest first. */
    tidy.sceneBreakdown = () => {
      const frustum = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const out = new Map<string, { meshes: number; calls: number; triangles: number }>();
      scene.traverseVisible((o) => {
        const m = o as Mesh | InstancedMesh | Points;
        if (!(m as Mesh).isMesh && !(m as Points).isPoints) return;
        if (m.frustumCulled && m.geometry && !frustum.intersectsObject(m)) return;
        let label = '';
        for (let p: Object3D | null = m; p && !label; p = p.parent) label = p.name;
        if (!label) {
          const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as { color?: { getHexString(): string }; type: string };
          label = `${(m as InstancedMesh).isInstancedMesh ? 'instanced ' : ''}${m.geometry?.type ?? 'mesh'} ${mat?.type ?? ''} #${mat?.color?.getHexString() ?? ''}`;
        }
        const g = m.geometry;
        const count = g.index ? g.index.count : g.attributes.position?.count ?? 0;
        const inst = (m as InstancedMesh).isInstancedMesh ? (m as InstancedMesh).count : 1;
        const mats = Array.isArray(m.material) ? m.material.length : 1;
        const e = out.get(label) ?? { meshes: 0, calls: 0, triangles: 0 };
        e.meshes++;
        e.calls += mats;
        e.triangles += (m as Points).isPoints ? 0 : Math.round((count / 3) * inst);
        out.set(label, e);
      });
      return [...out.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.calls - a.calls);
    };
    tidy.resetRenderPeak = () => {
      last.current.peakCalls = 0;
    };
    return () => {
      delete tidy.renderInfo;
      delete tidy.resetRenderPeak;
      delete tidy.sceneBreakdown;
    };
  }, [gl, scene, camera]);

  return null;
}

/** True when the e2e/profiling hooks are enabled for this page load. */
export const PERF_PROBE_ENABLED = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('e2e');
