/** Root of the 3D world: lights, camera, island, player controller and module children. */
import type { ThreeEvent } from '@react-three/fiber';
import type { ReactNode } from 'react';
import { inputState } from '../../core/input';
import { CharacterShading } from '../../core/three/CharacterShading';
import { useWorld, worldRuntime } from '../store';
import { handleWorldTap } from '../tap';
import { CameraRig } from './CameraRig';
import { Critters } from './Critters';
import { Fireflies, Lights, MoodParticles } from './Environment';
import { AdaptiveQuality, ShaderWarmup, TapMarker } from './Helpers';
import { HomeInterior } from './HomeInterior';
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

/** Named groups among the scene children that are not characters. */
const NOT_CHARACTERS = ['placed-decor', 'landmarks', 'world-fx', 'villager-ui'] as const;

export function WorldScene({ children, player }: { children?: ReactNode; player?: ReactNode }) {
  const islandId = useWorld((s) => s.currentIsland);
  const indoors = useWorld((s) => s.location === 'home');
  return (
    <>
      <Lights />
      <AdaptiveQuality />
      <CameraRig />
      <group onClick={onWorldClick}>
        {/* Inside the home the island (terrain, water, props, tool spots) is not rendered at all. */}
        {indoors ? <HomeInterior /> : <IslandView key={islandId} islandId={islandId} />}
        {!indoors && <Spots islandId={islandId} />}
        {/* Module children: villagers get the character rim + night floor; decor, landmarks and effects do not. */}
        <CharacterShading skip={NOT_CHARACTERS}>{children}</CharacterShading>
      </group>
      <PlayerController>{player}</PlayerController>
      <TapMarker />
      {!indoors && <Fireflies key={islandId} islandId={islandId} />}
      {!indoors && <Critters islandId={islandId} />}
      {!indoors && <MoodParticles islandId={islandId} />}
      {/* Last, so its effect runs once everything above is mounted. */}
      <ShaderWarmup place={indoors ? 'home' : islandId} />
    </>
  );
}
