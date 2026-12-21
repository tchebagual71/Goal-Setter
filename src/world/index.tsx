/** World public API. OWNER: world agent. (Phase-0 stub; replaced in Phase 1.) */
import type { ReactNode } from 'react';
import { create } from 'zustand';
import type { GameClock, IslandId, IslandLayout, SpotKind, VillagerId } from '../core/types';
import { clockAt, now } from '../core/time';

export const playerRuntime = { x: 0, y: 0, z: 0, facing: 0, moving: false, running: false };

export type NearbyTarget =
  | { kind: 'villager'; id: VillagerId }
  | { kind: 'shop' }
  | { kind: 'dock' }
  | { kind: 'spot'; spotId: string; spotKind: SpotKind }
  | { kind: 'landmark'; goalId: string };

export interface DailySpot {
  id: string;
  kind: SpotKind;
  x: number;
  z: number;
}

export interface WorldState {
  currentIsland: IslandId;
  traveling: boolean;
  travelTo: (id: IslandId) => boolean;
  nearby: NearbyTarget | null;
  spots: Partial<Record<IslandId, DailySpot[]>>;
}

export const useWorld = create<WorldState>(() => ({
  currentIsland: 'sprout-cove',
  traveling: false,
  travelTo: () => false,
  nearby: null,
  spots: {}
}));

export function setNearby(_t: NearbyTarget | null, _d: number): void {}
export function triggerInteract(): void {}
export function getIslandLayout(islandId: IslandId): IslandLayout {
  return {
    islandId, radius: 20, playerSpawn: { x: 0, z: 4 }, dock: { x: 0, z: 18 }, shop: { x: 6, z: -4 }, plaza: { x: 0, z: 0 },
    villagerSpots: [], landmarkSlots: [], decorArea: { minX: -6, maxX: 6, minZ: -6, maxZ: 6 }
  };
}
export function heightAt(_id: IslandId, _x: number, _z: number): number {
  return 0;
}
export function isWalkable(_id: IslandId, _x: number, _z: number): boolean {
  return true;
}
export function registerObstacle(_id: string, _i: IslandId, _x: number, _z: number, _r: number): void {}
export function unregisterObstacle(_id: string): void {}
export function walkTo(_x: number, _z: number, _onArrive?: () => void): void {}
export function TravelOverlay() {
  return null;
}
export function getClock(): GameClock {
  return clockAt(now());
}
export function useGameClock(): GameClock {
  return getClock();
}
export function WorldScene({ children, player }: { children?: ReactNode; player?: ReactNode }) {
  return (
    <group>
      {player}
      {children}
    </group>
  );
}
export function initWorld(): void {}
