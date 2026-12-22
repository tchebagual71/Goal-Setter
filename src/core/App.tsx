/**
 * Root composition. OWNER: lead (src/core).
 * The 3D world lives in one <Canvas>; every module contributes scene children or DOM overlays.
 */
import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useMemo } from 'react';
import { PlayerAvatar } from '../avatar';
import { CelebrationOverlay, WorldEffects } from '../juice';
import { Landmarks, PlacedDecor } from '../progression';
import { SeasonsScene } from '../seasons';
import { UIRoot } from '../ui';
import { ErrorBoundary, WorldUnavailable } from './ErrorBoundary';
import { prefetchLazyComponents } from './lazy';
import { DialogueBox, Villagers } from '../villagers';
import { TravelOverlay, WorldScene } from '../world';
import { useSettings } from './settings';
import { FrameGovernor } from './three/FrameGovernor';
import { PERF_PROBE_ENABLED, PerfProbe } from './three/PerfProbe';

export function App() {
  const reduced = useSettings((s) => s.settings.reducedMotion);
  const quality = useSettings((s) => s.settings.quality);

  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', reduced);
  }, [reduced]);

  // The first frame with the interface on it (e2e/perf reads this; it costs nothing otherwise).
  useEffect(() => {
    const id = requestAnimationFrame(() => performance.mark('tidy:ui-frame'));
    return () => cancelAnimationFrame(id);
  }, []);

  // Code-split panels are fetched in the background once the world is up, so opening one is instant.
  useEffect(() => prefetchLazyComponents(), []);

  // Stable reference: r3f re-applies a changed `dpr` prop, which would undo the adaptive-quality DPR on re-render.
  const dpr = useMemo<[number, number]>(() => (quality === 'low' ? [0.75, 1] : quality === 'high' ? [1, 2] : [1, 1.75]), [quality]);

  return (
    <>
      <div id="game-canvas" style={{ position: 'fixed', inset: 0 }} aria-hidden="true">
        <ErrorBoundary fallback={<WorldUnavailable />}>
        <Canvas
          dpr={dpr}
          gl={{ antialias: quality !== 'low', powerPreference: 'high-performance', alpha: false }}
          camera={{ fov: 32, near: 0.5, far: 400, position: [0, 18, 22] }}
          // No tone mapping: ACES (r3f's default) renders white snow as grey and washes out the pastel palette.
          // Light intensities in world/lighting.ts are tuned so a lit surface shows its authored colour.
          flat
        >
          <Suspense fallback={null}>
            <WorldScene player={<PlayerAvatar />}>
              <Villagers />
              <PlacedDecor />
              <Landmarks />
              <SeasonsScene />
              <WorldEffects />
            </WorldScene>
          </Suspense>
          <FrameGovernor />
          {PERF_PROBE_ENABLED && <PerfProbe />}
        </Canvas>
        </ErrorBoundary>
      </div>
      <TravelOverlay />
      <UIRoot />
      <DialogueBox />
      <CelebrationOverlay />
    </>
  );
}
