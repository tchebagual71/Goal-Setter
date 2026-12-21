/** Tap/click resolution: what did the player tap in the world, and where should they walk? */
import { bus } from '../core/events';
import { useUI } from '../core/ui-store';
import { isHomeBuilt, useProgress } from '../progression';
import { insideObstacle } from './collision';
import { getIslandData } from './gen/island';
import { groundWalkable, inPier, PLAYER_RADIUS } from './gen/shape';
import { clampToHomeFloor, HOME_ENTRY, HOME_HALF_D, HOME_HALF_W, homeDoorFront, isHomeExitTap } from './home';
import { currentHomeArea, interactWith, playerRuntime, useWorld, walkTo } from './store';

/** Nearest walkable, unobstructed point on the line from (x,z) back toward the player. */
export function nearestReachable(islandId: Parameters<typeof getIslandData>[0], x: number, z: number): { x: number; z: number } | null {
  const data = getIslandData(islandId);
  const dx = playerRuntime.x - x;
  const dz = playerRuntime.z - z;
  const len = Math.hypot(dx, dz);
  const steps = Math.ceil(len / 0.35);
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    const px = x + dx * t;
    const pz = z + dz * t;
    if (groundWalkable(data, px, pz) && !insideObstacle(islandId, px, pz, PLAYER_RADIUS)) return { x: px, z: pz };
  }
  return null;
}

export function handleWorldTap(x: number, z: number): void {
  const st = useWorld.getState();
  const id = st.currentIsland;
  if (useUI.getState().decorating) {
    bus.emit('world:groundTap', { x, z });
    return;
  }
  if (st.location === 'home') {
    // Inside the home: the doormat leads out; anywhere else on the floor is a walk target.
    if (isHomeExitTap(x, z)) {
      walkTo(HOME_ENTRY.x, HOME_ENTRY.z, () => interactWith({ kind: 'home', action: 'exit' }));
      return;
    }
    const p = clampToHomeFloor(currentHomeArea(), x, z);
    bus.emit('world:groundTap', { x, z });
    walkTo(p.x, p.z);
    return;
  }
  const data = getIslandData(id);
  const near = (ax: number, az: number, r: number) => Math.hypot(x - ax, z - az) < r;

  for (const s of st.spots[id] ?? []) {
    if (near(s.x, s.z, 1.3) || near(s.stand.x, s.stand.z, 0.9)) {
      walkTo(s.stand.x, s.stand.z, () => interactWith({ kind: 'spot', spotId: s.id, spotKind: s.kind }));
      return;
    }
  }
  const L = data.layout;
  if (near(L.shop.x, L.shop.z, 2.0) || near(data.shopFront.x, data.shopFront.z, 0.8)) {
    walkTo(data.shopFront.x, data.shopFront.z, () => interactWith({ kind: 'shop' }));
    return;
  }
  const boat = data.structures.find((s) => s.kind === 'boat');
  if (inPier(data, x, z) || near(L.dock.x, L.dock.z, 1.1) || (boat && near(boat.x, boat.z, 1.9))) {
    walkTo(data.dockFront.x, data.dockFront.z, () => interactWith({ kind: 'dock' }));
    return;
  }
  const home = L.home;
  if (home && Math.abs(x - home.x) < HOME_HALF_W + 0.5 && z > home.z - HOME_HALF_D - 0.5 && z < home.z + HOME_HALF_D + 1.4) {
    // Tapping the home (or its plot) walks to the doorstep, then enters / shows building progress.
    const door = homeDoorFront(home);
    const action = isHomeBuilt() ? 'enter' : 'progress';
    walkTo(door.x, door.z, () => interactWith({ kind: 'home', action }));
    return;
  }
  for (const lm of useProgress.getState().landmarks) {
    if (lm.islandId !== id) continue;
    const slot = L.landmarkSlots[lm.slot];
    if (!slot || !near(slot.x, slot.z, 2.4)) continue;
    const dx = playerRuntime.x - slot.x;
    const dz = playerRuntime.z - slot.z;
    const d = Math.hypot(dx, dz) || 1;
    const goal = nearestReachable(id, slot.x + (dx / d) * 2.6, slot.z + (dz / d) * 2.6);
    const goalId = lm.goalId;
    if (goal) walkTo(goal.x, goal.z, () => interactWith({ kind: 'landmark', goalId }));
    else interactWith({ kind: 'landmark', goalId });
    return;
  }
  bus.emit('world:groundTap', { x, z });
  const target = nearestReachable(id, x, z);
  if (target) walkTo(target.x, target.z);
}
