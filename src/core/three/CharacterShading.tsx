/**
 * Scene-level character shading. Wrap any part of the scene that holds characters (the avatar, villagers):
 * every opaque toon mesh below it is switched to its `characterMaterial()` twin, which adds a soft dark rim and
 * a night-time ambient floor. The models themselves are untouched, so avatar and villager code needs no change.
 *
 * Models rebuild their meshes when an outfit changes; the group is re-scanned a few times a second (a plain
 * walk over a few dozen objects, no allocation) so new meshes pick the shading up almost at once.
 * Subtrees named in `skip` (decor, landmarks, effects) are left alone.
 */
import { useFrame } from '@react-three/fiber';
import { useRef, type ReactNode } from 'react';
import type { Group, Material, Mesh, Object3D } from 'three';
import { characterMaterial } from './toon';

const RESCAN_SECONDS = 0.3;

function shade(o: Object3D, skip: readonly string[] | undefined): void {
  if (o.name && skip && skip.includes(o.name)) return;
  const mesh = o as Mesh;
  if (mesh.isMesh && !Array.isArray(mesh.material)) {
    const next = characterMaterial(mesh.material as Material);
    if (next !== mesh.material) mesh.material = next;
  }
  const kids = o.children;
  for (let i = 0; i < kids.length; i++) shade(kids[i], skip);
}

export function CharacterShading({ children, skip }: { children?: ReactNode; skip?: readonly string[] }) {
  const group = useRef<Group>(null);
  const timer = useRef(0);
  useFrame((_, dt) => {
    timer.current -= dt;
    if (timer.current > 0 || !group.current) return;
    timer.current = RESCAN_SECONDS;
    shade(group.current, skip);
  });
  return <group ref={group}>{children}</group>;
}
