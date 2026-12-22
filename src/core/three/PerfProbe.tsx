/**
 * Dev/e2e-only renderer probe. OWNER: lead (src/core). Mounted inside the <Canvas> only when the URL has `?e2e`.
 * Exposes `window.__tidy.renderInfo()` (draw calls / triangles of the last rendered frame, current DPR)
 * so Playwright can profile the scene. Has no effect on gameplay or rendering.
 */
import { addAfterEffect, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { E2E_MODE } from '../e2e';
import { Frustum, Matrix4, type InstancedMesh, type Material, type Mesh, type Object3D, type Points, type Texture } from 'three';

export interface RenderInfoSnapshot {
  calls: number;
  triangles: number;
  points: number;
  lines: number;
  geometries: number;
  textures: number;
  programs: number;
  dpr: number;
  /** Frames drawn since the renderer was created (two readings give the real frame rate, throttled or not). */
  frame: number;
  /** Highest draw-call count seen since the last `resetRenderPeak()`. */
  peakCalls: number;
}

export function PerfProbe() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const last = useRef<RenderInfoSnapshot>({ calls: 0, triangles: 0, points: 0, lines: 0, geometries: 0, textures: 0, programs: 0, dpr: 1, frame: 0, peakCalls: 0 });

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

  // The first frame that reached the screen, for the cold-load numbers of e2e/perf (docs/PERF.md).
  useEffect(() => {
    const off = addAfterEffect(() => {
      if (gl.info.render.frame === 0) return;
      performance.mark('tidy:world-frame');
      off();
    });
    return off;
  }, [gl]);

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
        dpr: gl.getPixelRatio(),
        frame: gl.info.render.frame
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
    /** Every texture a material in the scene uses, largest first (canvas textures count at their backing size). */
    tidy.textureList = () => {
      const seen = new Map<Texture, { name: string; width: number; height: number; users: number }>();
      scene.traverse((o) => {
        const material = (o as Mesh).material as Material | Material[] | undefined;
        for (const mat of Array.isArray(material) ? material : material ? [material] : []) {
          for (const value of Object.values(mat)) {
            const tex = value as Texture | null;
            if (!tex || tex.isTexture !== true) continue;
            const img = tex.image as { width?: number; height?: number } | null;
            const e = seen.get(tex) ?? { name: tex.name || mat.name || mat.type, width: img?.width ?? 0, height: img?.height ?? 0, users: 0 };
            e.users++;
            seen.set(tex, e);
          }
        }
      });
      return [...seen.values()].sort((a, b) => b.width * b.height - a.width * a.height);
    };
    tidy.resetRenderPeak = () => {
      last.current.peakCalls = 0;
    };
    return () => {
      delete tidy.renderInfo;
      delete tidy.resetRenderPeak;
      delete tidy.sceneBreakdown;
      delete tidy.textureList;
    };
  }, [gl, scene, camera]);

  return null;
}

/** True when the e2e/profiling hooks are enabled for this page load. */
export const PERF_PROBE_ENABLED = E2E_MODE;
