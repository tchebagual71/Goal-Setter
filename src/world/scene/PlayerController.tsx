/** Moves the player group from input (keys/joystick/tap-to-walk) with collisions and ground following. */
import { useFrame } from '@react-three/fiber';
import { useRef, type ReactNode } from 'react';
import type * as THREE from 'three';
import { inputState } from '../../core/input';
import { CharacterShading } from '../../core/three/CharacterShading';
import { dampFactor, facingFor, inputToWorld, RUN_SPEED, turnToward, WALK_SPEED } from '../camera';
import { moveOnIsland } from '../collision';
import { getIslandData } from '../gen/island';
import { terrainHeight } from '../gen/shape';
import { ARRIVE_DISTANCE, cancelWalk, isTalking, moveInHome, playerRuntime, triggerInteract, updateNearby, useWorld, worldRuntime } from '../store';

export function PlayerController({ children }: { children?: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const seq = useRef(-1);
  const nearbyTimer = useRef(0);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const st = useWorld.getState();
    const id = st.currentIsland;
    const data = getIslandData(id);
    const indoors = st.location === 'home';
    const blocked = inputState.blocked || st.traveling;

    if (inputState.interact && !isTalking()) {
      inputState.interact = false;
      if (!blocked) triggerInteract();
    }

    let dirX = 0;
    let dirZ = 0;
    let speed = 0;
    let running = false;
    const mx = inputState.move.x;
    const my = inputState.move.y;
    const mag = Math.hypot(mx, my);
    if (!blocked && mag > 0.08) {
      cancelWalk();
      const w = inputToWorld(mx, my);
      dirX = w.x / mag;
      dirZ = w.z / mag;
      running = inputState.run;
      speed = (running ? RUN_SPEED : WALK_SPEED) * Math.min(1, mag);
    } else if (!blocked && worldRuntime.moveTarget) {
      const mt = worldRuntime.moveTarget;
      const dx = mt.x - playerRuntime.x;
      const dz = mt.z - playerRuntime.z;
      const d = Math.hypot(dx, dz);
      if (d <= ARRIVE_DISTANCE) {
        worldRuntime.moveTarget = null;
        mt.onArrive?.();
      } else {
        dirX = dx / d;
        dirZ = dz / d;
        speed = Math.min(WALK_SPEED * 1.1, d * 5 + 1.2);
        const t = performance.now();
        if (d < mt.best - 0.05) {
          mt.best = d;
          mt.lastProgress = t;
        } else if (t - mt.lastProgress > 700) {
          worldRuntime.moveTarget = null;
        }
      }
    }

    const k = dampFactor(speed > 0 ? 12 : 16, dt);
    worldRuntime.velX += (dirX * speed - worldRuntime.velX) * k;
    worldRuntime.velZ += (dirZ * speed - worldRuntime.velZ) * k;
    if (blocked) {
      worldRuntime.velX = 0;
      worldRuntime.velZ = 0;
    }

    const ox = playerRuntime.x;
    const oz = playerRuntime.z;
    if (Math.abs(worldRuntime.velX) + Math.abs(worldRuntime.velZ) > 0.01) {
      const stepX = worldRuntime.velX * dt;
      const stepZ = worldRuntime.velZ * dt;
      const r = indoors ? moveInHome(ox, oz, stepX, stepZ) : moveOnIsland(id, ox, oz, stepX, stepZ);
      playerRuntime.x = r.x;
      playerRuntime.z = r.z;
    }
    const actual = dt > 0 ? Math.hypot(playerRuntime.x - ox, playerRuntime.z - oz) / dt : 0;
    playerRuntime.moving = actual > 0.4;
    playerRuntime.running = running && actual > WALK_SPEED * 0.9;

    if (speed > 0) playerRuntime.facing = turnToward(playerRuntime.facing, facingFor(dirX, dirZ), 13 * dt);

    const ground = indoors ? 0 : terrainHeight(data, playerRuntime.x, playerRuntime.z);
    if (seq.current !== worldRuntime.teleportSeq) {
      seq.current = worldRuntime.teleportSeq;
      playerRuntime.y = ground;
    } else {
      playerRuntime.y += (ground - playerRuntime.y) * dampFactor(18, dt);
    }

    const g = group.current;
    if (g) {
      g.position.set(playerRuntime.x, playerRuntime.y, playerRuntime.z);
      g.rotation.y = playerRuntime.facing;
    }

    nearbyTimer.current -= dt;
    if (nearbyTimer.current <= 0) {
      nearbyTimer.current = 0.1;
      updateNearby();
    }
  });

  return (
    <group ref={group}>
      <CharacterShading>{children}</CharacterShading>
    </group>
  );
}
