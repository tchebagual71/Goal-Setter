/** Root of the 3D world: lights, camera, island, player controller and module children. */
import type { ThreeEvent } from '@react-three/fiber';
import type { ReactNode } from 'react';
import { inputState } from '../../core/input';
import { useWorld, worldRuntime } from '../store';
import { handleWorldTap } from '../tap';
import { CameraRig } from './CameraRig';
import { Fireflies, Lights, SeasonParticles, WaterSparkles } from './Environment';
import { AdaptiveQuality, TapMarker } from './Helpers';
import { IslandView } from './IslandView';
import { PlayerController } from './PlayerController';
import { Spots } from './Spots';

function onWorldClick(e: ThreeEvent<MouseEvent>): void {
  e.stopPropagation();
  if (e.delta > 12) return;
  if (inputState.blocked || useWorld.getState().traveling) return;
  if (performance.now() - worldRuntime.lastPinchAt < 400) return;
  handleWorldTap(e.point.x, e.point.z);
}

export function WorldScene({ children, player }: { children?: ReactNode; player?: ReactNode }) {
  const islandId = useWorld((s) => s.currentIsland);
  return (
    <>
      <Lights />
      <AdaptiveQuality />
      <CameraRig />
      <group onClick={onWorldClick}>
        <IslandView key={islandId} islandId={islandId} />
        <Spots islandId={islandId} />
        {children}
      </group>
      <PlayerController>{player}</PlayerController>
      <TapMarker />
      <WaterSparkles />
      <Fireflies key={islandId} islandId={islandId} />
      <SeasonParticles islandId={islandId} />
    </>
  );
}
