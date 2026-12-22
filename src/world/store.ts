/**
 * World runtime state: current island, travel, nearby target, daily tool spots, walk targets, persistence.
 */
import { create } from 'zustand';
import { getIsland } from '../content';
import { bus } from '../core/events';
import { inputState } from '../core/input';
import { persistStore, registerSlice } from '../core/save';
import { getSettings } from '../core/settings';
import { todayKey } from '../core/time';
import { ISLAND_IDS, SPOT_TOOL, type DayKey, type IslandId, type IslandLayout, type SpotKind, type ToolKind, type VillagerId, type WorldLocation } from '../core/types';
import { useUI } from '../core/ui-store';
import { hasTool, homeProgressText, homeRoomArea, homeRoomLevel, homeStage, isHomeBuilt, isIslandUnlocked, landmarkPosition, useProgress } from '../progression';
import { startTalk, useVillagers } from '../villagers';
import { startClock } from './clock';
import { obstacleIndex, registerObstacle, unregisterObstacle } from './collision';
import { getIslandData, HOME_ISLAND } from './gen/island';
import { HOME_ENTRY, HOME_OBSTACLE_RADIUS, homeDoorFront, NEAR_HOME_DOOR, NEAR_HOME_EXIT, NEAR_HOME_PLOT, stepInHome } from './home';
import { terrainHeight } from './gen/shape';
import { nextSpots, type DailySpot } from './spots';
import { DEFAULT_ZOOM_LEVEL, nextZoomLevel, normalizeZoomLevel, type ZoomLevel } from './zoom';

export type { DailySpot } from './spots';
export type { ZoomLevel } from './zoom';

export type NearbyTarget =
  | { kind: 'villager'; id: VillagerId }
  | { kind: 'shop' }
  | { kind: 'dock' }
  | { kind: 'spot'; spotId: string; spotKind: SpotKind }
  | { kind: 'landmark'; goalId: string }
  /** The player's home: step in (finished cottage), step out (inside), or check building progress (plot). */
  | { kind: 'home'; action: 'enter' | 'exit' | 'progress' };

export type TravelPhase = 'idle' | 'in' | 'hold' | 'out';

export interface WorldState {
  currentIsland: IslandId;
  traveling: boolean;
  travelTo: (id: IslandId) => boolean;
  nearby: NearbyTarget | null;
  spots: Partial<Record<IslandId, DailySpot[]>>;
  /** Day the stored spots belong to. */
  spotsDay: DayKey;
  travelPhase: TravelPhase;
  travelTarget: IslandId | null;
  /** Out on the current island, or inside the player's home. Persisted. */
  location: WorldLocation;
  /** Set while the short door fade plays (stepping in or out of the home). */
  doorway: 'in' | 'out' | null;
  /** Step inside the finished home (from anywhere on Sprout Cove). False if it isn't built or the player is elsewhere. */
  enterHome: () => boolean;
  exitHome: () => boolean;
  /** Camera zoom: 0 close (default), 1 medium, 2 far. Persisted. */
  zoomLevel: ZoomLevel;
  setZoomLevel: (level: ZoomLevel) => void;
  /** Close → medium → far → close. Returns the new level. */
  cycleZoom: () => ZoomLevel;
}

/** Mutable per-frame player state (read by avatar, villagers, juice). */
export const playerRuntime = { x: 0, y: 0, z: 0, facing: 0, moving: false, running: false };

export interface MoveTarget {
  x: number;
  z: number;
  onArrive?: () => void;
  best: number;
  lastProgress: number;
}

/** Non-reactive runtime shared between world components. */
export const worldRuntime = {
  moveTarget: null as MoveTarget | null,
  /** Incremented whenever the player is teleported (camera snaps). */
  teleportSeq: 0,
  velX: 0,
  velZ: 0,
  /** 0..1 multiplier for particle counts (adaptive quality / reduced motion). */
  particleScale: 1,
  /** Smoothed night factor 0..1 (lighting). */
  night: 0,
  /** Camera look-at point. */
  camX: 0,
  camZ: 0,
  /** Shader extras on (hatching, cloud shadows, sea marks and glitter): off on the low tier and when 'auto' runs out of steps. */
  extras: true,
  /** Current (animated) camera distance from the look-at point; the haze and the frame are scaled by it. */
  camDist: 26,
  /** performance.now() of the last pinch gesture (taps right after a pinch are ignored). */
  lastPinchAt: 0,
  /** Show the tap ring at the walk target. */
  showMarker: false
};

export const ARRIVE_DISTANCE = 0.6;

const isIslandId = (x: unknown): x is IslandId => typeof x === 'string' && (ISLAND_IDS as readonly string[]).includes(x);

export const useWorld = create<WorldState>(() => ({
  currentIsland: 'sprout-cove',
  traveling: false,
  travelTo: (id) => travelTo(id),
  nearby: null,
  spots: {},
  spotsDay: '',
  travelPhase: 'idle',
  travelTarget: null,
  location: 'island',
  doorway: null,
  enterHome: () => enterHome(),
  exitHome: () => exitHome(),
  zoomLevel: DEFAULT_ZOOM_LEVEL,
  setZoomLevel: (level) => setZoomLevel(level),
  cycleZoom: () => cycleZoom()
}));

/* ---------------- camera zoom ---------------- */

export function setZoomLevel(level: ZoomLevel): void {
  const next = normalizeZoomLevel(level);
  if (useWorld.getState().zoomLevel !== next) useWorld.setState({ zoomLevel: next });
}

export function cycleZoom(): ZoomLevel {
  const next = nextZoomLevel(useWorld.getState().zoomLevel);
  useWorld.setState({ zoomLevel: next });
  return next;
}

/* ---------------- player placement ---------------- */

export function placePlayerAtSpawn(islandId: IslandId): void {
  const d = getIslandData(islandId);
  const s = d.layout.playerSpawn;
  playerRuntime.x = s.x;
  playerRuntime.z = s.z;
  playerRuntime.y = terrainHeight(d, s.x, s.z);
  // Face inland, toward the plaza.
  playerRuntime.facing = Math.atan2(d.layout.plaza.x - s.x, d.layout.plaza.z - s.z);
  playerRuntime.moving = false;
  playerRuntime.running = false;
  worldRuntime.moveTarget = null;
  worldRuntime.velX = 0;
  worldRuntime.velZ = 0;
  worldRuntime.teleportSeq++;
}

/* ---------------- spots ---------------- */

export function ensureSpots(islandId: IslandId): void {
  const today = todayKey();
  const st = useWorld.getState();
  if (st.spotsDay !== today) {
    useWorld.setState({ spotsDay: today, spots: { [islandId]: nextSpots(islandId, today) } });
    return;
  }
  if (!st.spots[islandId]) useWorld.setState({ spots: { ...st.spots, [islandId]: nextSpots(islandId, today) } });
}

function removeSpot(islandId: IslandId, spotId: string): void {
  const st = useWorld.getState();
  const list = st.spots[islandId] ?? [];
  useWorld.setState({ spots: { ...st.spots, [islandId]: list.filter((s) => s.id !== spotId) } });
}

/* ---------------- walk-to ---------------- */

export function walkTo(x: number, z: number, onArrive?: () => void): void {
  if (useWorld.getState().traveling) return;
  worldRuntime.showMarker = !onArrive;
  const d = Math.hypot(x - playerRuntime.x, z - playerRuntime.z);
  if (d <= ARRIVE_DISTANCE) {
    worldRuntime.moveTarget = null;
    onArrive?.();
    return;
  }
  worldRuntime.moveTarget = { x, z, onArrive, best: d, lastProgress: performance.now() };
}

export function cancelWalk(): void {
  worldRuntime.moveTarget = null;
}

/* ---------------- nearby ---------------- */

interface Candidate {
  target: NearbyTarget;
  dist: number;
  at: number;
}
const external = new Map<string, Candidate>();
const STALE_MS = 450;

function targetKey(t: NearbyTarget): string {
  switch (t.kind) {
    case 'villager':
      return `villager:${t.id}`;
    case 'spot':
      return `spot:${t.spotId}`;
    case 'landmark':
      return `landmark:${t.goalId}`;
    case 'home':
      return `home:${t.action}`;
    default:
      return t.kind;
  }
}

/** Offer a nearby target (villagers call this). Closest offer wins. `null` clears external offers. */
export function setNearby(target: NearbyTarget | null, priorityDistance: number): void {
  if (!target) {
    external.clear();
    return;
  }
  external.set(targetKey(target), { target, dist: priorityDistance, at: performance.now() });
}

export const NEAR_SHOP = 2.6;
export const NEAR_DOCK = 1.8;
export const NEAR_SPOT = 1.7;
export const NEAR_LANDMARK = 3.4;

/** World-owned candidates around the player. */
function internalCandidates(): Candidate[] {
  const st = useWorld.getState();
  const id = st.currentIsland;
  const d = getIslandData(id);
  const px = playerRuntime.x;
  const pz = playerRuntime.z;
  const t = performance.now();
  const out: Candidate[] = [];
  if (st.location === 'home') {
    const de = Math.hypot(px - HOME_ENTRY.x, pz - HOME_ENTRY.z);
    if (de < NEAR_HOME_EXIT) out.push({ target: { kind: 'home', action: 'exit' }, dist: de, at: t });
    return out;
  }
  const home = d.layout.home;
  if (home) {
    if (isHomeBuilt()) {
      const door = homeDoorFront(home);
      const dh = Math.hypot(px - door.x, pz - door.z);
      if (dh < NEAR_HOME_DOOR) out.push({ target: { kind: 'home', action: 'enter' }, dist: dh, at: t });
    } else {
      const dh = Math.hypot(px - home.x, pz - home.z);
      // Low priority: anything else in reach (a villager, a tool spot) wins over the progress note.
      if (dh < NEAR_HOME_PLOT) out.push({ target: { kind: 'home', action: 'progress' }, dist: dh + 1.5, at: t });
    }
  }
  const ds = Math.hypot(px - d.shopFront.x, pz - d.shopFront.z);
  if (ds < NEAR_SHOP) out.push({ target: { kind: 'shop' }, dist: ds, at: t });
  const dd = Math.min(Math.hypot(px - d.dockFront.x, pz - d.dockFront.z), Math.hypot(px - d.layout.dock.x, pz - d.layout.dock.z));
  if (dd < NEAR_DOCK) out.push({ target: { kind: 'dock' }, dist: dd, at: t });
  for (const s of st.spots[id] ?? []) {
    const dsp = Math.min(Math.hypot(px - s.stand.x, pz - s.stand.z), Math.hypot(px - s.x, pz - s.z));
    if (dsp < NEAR_SPOT) out.push({ target: { kind: 'spot', spotId: s.id, spotKind: s.kind }, dist: dsp, at: t });
  }
  for (const lm of useProgress.getState().landmarks) {
    if (lm.islandId !== id) continue;
    // Same position the landmark is rendered at (layout slot, or the overflow ring when slots run out).
    const pos = landmarkPosition(lm);
    const dl = Math.hypot(px - pos.x, pz - pos.z);
    if (dl < NEAR_LANDMARK) out.push({ target: { kind: 'landmark', goalId: lm.goalId }, dist: dl - 1.2, at: t });
  }
  return out;
}

/** Resolve the closest candidate and publish it to the store if it changed. */
export function updateNearby(): NearbyTarget | null {
  const t = performance.now();
  let best: Candidate | null = null;
  if (!useWorld.getState().traveling) {
    for (const c of internalCandidates()) if (!best || c.dist < best.dist) best = c;
    const indoors = useWorld.getState().location === 'home';
    for (const [k, c] of external) {
      if (t - c.at > STALE_MS || indoors) {
        external.delete(k);
        continue;
      }
      if (!best || c.dist < best.dist) best = c;
    }
  }
  const next = best ? best.target : null;
  const cur = useWorld.getState().nearby;
  if ((cur ? targetKey(cur) : '') !== (next ? targetKey(next) : '')) useWorld.setState({ nearby: next });
  return next;
}

/* ---------------- interact ---------------- */

const TOOL_NAMES: Record<ToolKind, string> = {
  net: 'bug net',
  rod: 'fishing rod',
  'watering-can': 'watering can',
  shovel: 'shovel',
  camera: 'camera',
  umbrella: 'umbrella'
};

const SPOT_SFX = { bug: 'whoosh', fish: 'splash', dig: 'pop', flower: 'chime' } as const;

export function interactWith(target: NearbyTarget): void {
  const st = useWorld.getState();
  if (st.traveling || useUI.getState().decorating) return;
  switch (target.kind) {
    case 'villager':
      startTalk(target.id);
      return;
    case 'shop':
      useUI.getState().openPanel('shop');
      bus.emit('world:shopTap', {});
      return;
    case 'dock':
      useUI.getState().openPanel('travel');
      bus.emit('world:dockTap', {});
      return;
    case 'spot': {
      const tool = SPOT_TOOL[target.spotKind];
      const spot = (st.spots[st.currentIsland] ?? []).find((s) => s.id === target.spotId);
      if (!spot) return;
      if (hasTool(tool)) {
        removeSpot(st.currentIsland, spot.id);
        bus.emit('ui:sfx', { name: SPOT_SFX[spot.kind] });
        bus.emit('world:spotUsed', { spotId: spot.id, kind: spot.kind, islandId: st.currentIsland });
        updateNearby();
      } else {
        bus.emit('ui:sfx', { name: 'tap' });
        useUI.getState().toast({ text: `You'll need a ${TOOL_NAMES[tool]} — find it in the shop once unlocked.`, tone: 'info' });
      }
      return;
    }
    case 'landmark':
      bus.emit('world:landmarkTap', { goalId: target.goalId });
      return;
    case 'home':
      if (target.action === 'enter') enterHome();
      else if (target.action === 'exit') exitHome();
      else {
        bus.emit('ui:sfx', { name: 'tap' });
        useUI.getState().toast({ text: `${homeProgressText(useProgress.getState().home.tasksBest)}. Every finished task builds it!`, tone: 'info', ttlMs: 4000 });
      }
      return;
  }
}

/** Perform the current nearby action (action button / E key). */
export function triggerInteract(): void {
  const target = updateNearby();
  if (target) interactWith(target);
}

/* ---------------- home ---------------- */

/** Cells of the home's room at its current size. */
export function currentHomeArea(): IslandLayout['decorArea'] {
  return homeRoomArea(homeRoomLevel());
}

/** Move the walker inside the home: walls plus placed furniture. */
export function moveInHome(x: number, z: number, dx: number, dz: number) {
  const list = obstacleIndex('home').query(x, z, Math.hypot(dx, dz) + 3, []);
  return stepInHome(currentHomeArea(), list, x, z, dx, dz);
}

function placePlayerInHome(): void {
  playerRuntime.x = HOME_ENTRY.x;
  playerRuntime.z = HOME_ENTRY.z;
  playerRuntime.y = 0;
  playerRuntime.facing = Math.PI; // looking into the room
  stopPlayer();
}

function placePlayerAtHomeDoor(): void {
  const d = getIslandData(HOME_ISLAND);
  const home = d.layout.home;
  if (!home) {
    placePlayerAtSpawn(HOME_ISLAND);
    return;
  }
  const door = homeDoorFront(home);
  playerRuntime.x = door.x;
  playerRuntime.z = door.z;
  playerRuntime.y = terrainHeight(d, door.x, door.z);
  playerRuntime.facing = 0; // stepping out, toward the camera
  stopPlayer();
}

function stopPlayer(): void {
  playerRuntime.moving = false;
  playerRuntime.running = false;
  worldRuntime.moveTarget = null;
  worldRuntime.velX = 0;
  worldRuntime.velZ = 0;
  worldRuntime.teleportSeq++;
}

const HOME_OBSTACLE_ID = 'home:building';

/** The building blocks walkers once it has a foundation (the staked plot is open ground). */
export function syncHomeObstacle(): void {
  const home = getIslandData(HOME_ISLAND).layout.home;
  if (home && homeStage() >= 1) registerObstacle(HOME_OBSTACLE_ID, HOME_ISLAND, home.x, home.z, HOME_OBSTACLE_RADIUS);
  else unregisterObstacle(HOME_OBSTACLE_ID);
}

function doorTransition(to: WorldLocation): void {
  const reduced = getSettings().reducedMotion;
  const tIn = reduced ? 140 : 300;
  const tHold = reduced ? 60 : 140;
  const tOut = reduced ? 140 : 320;
  cancelWalk();
  inputState.interact = false;
  useUI.getState().closeAll();
  useWorld.setState({ traveling: true, travelPhase: 'in', travelTarget: null, doorway: to === 'home' ? 'in' : 'out', nearby: null });
  bus.emit('ui:sfx', { name: to === 'home' ? 'open' : 'close' });
  timers.push(
    setTimeout(() => {
      useWorld.setState({ travelPhase: 'hold', location: to });
      if (to === 'home') placePlayerInHome();
      else placePlayerAtHomeDoor();
      bus.emit('world:locationChanged', { location: to });
    }, tIn)
  );
  timers.push(setTimeout(() => useWorld.setState({ travelPhase: 'out' }), tIn + tHold));
  timers.push(
    setTimeout(() => {
      useWorld.setState({ travelPhase: 'idle', traveling: false, doorway: null });
      timers.length = 0;
    }, tIn + tHold + tOut)
  );
}

export function enterHome(): boolean {
  const st = useWorld.getState();
  if (st.traveling || st.location === 'home' || st.currentIsland !== HOME_ISLAND || !isHomeBuilt()) return false;
  doorTransition('home');
  return true;
}

export function exitHome(): boolean {
  const st = useWorld.getState();
  if (st.traveling || st.location !== 'home') return false;
  doorTransition('island');
  return true;
}

/* ---------------- travel ---------------- */

const timers: ReturnType<typeof setTimeout>[] = [];

export function travelTo(id: IslandId): boolean {
  const st = useWorld.getState();
  if (st.traveling || id === st.currentIsland || !isIslandId(id) || !isIslandUnlocked(id)) return false;
  getIsland(id); // throws early for unknown content
  const reduced = getSettings().reducedMotion;
  const tIn = reduced ? 220 : 560;
  const tHold = reduced ? 120 : 480;
  const tOut = reduced ? 220 : 560;
  const from = st.currentIsland;
  cancelWalk();
  inputState.interact = false;
  useUI.getState().closeAll();
  useWorld.setState({ traveling: true, travelPhase: 'in', travelTarget: id, nearby: null });
  bus.emit('ui:sfx', { name: 'travel' });
  timers.push(
    setTimeout(() => {
      const wasHome = useWorld.getState().location === 'home';
      useWorld.setState({ travelPhase: 'hold', currentIsland: id, location: 'island' });
      ensureSpots(id);
      placePlayerAtSpawn(id);
      // Sailing off from inside the home: you step outside first, then board.
      if (wasHome) bus.emit('world:locationChanged', { location: 'island' });
      bus.emit('world:islandChanged', { from, to: id });
    }, tIn)
  );
  timers.push(setTimeout(() => useWorld.setState({ travelPhase: 'out' }), tIn + tHold));
  timers.push(
    setTimeout(() => {
      useWorld.setState({ travelPhase: 'idle', traveling: false, travelTarget: null });
      timers.length = 0;
    }, tIn + tHold + tOut)
  );
  return true;
}

/* ---------------- persistence ---------------- */

interface WorldSave {
  /** Added with the home: absent in older saves (hydrates to 'island'). */
  location?: WorldLocation;
  currentIsland: IslandId;
  spotsDay: DayKey;
  spots: Partial<Record<IslandId, DailySpot[]>>;
  /** Added after v1 shipped: absent in older saves (hydrates to the default level). */
  zoomLevel?: ZoomLevel;
}

function isSpot(x: unknown): x is DailySpot {
  if (!x || typeof x !== 'object') return false;
  const s = x as Partial<DailySpot>;
  return (
    typeof s.id === 'string' &&
    (s.kind === 'bug' || s.kind === 'fish' || s.kind === 'dig' || s.kind === 'flower') &&
    typeof s.x === 'number' &&
    typeof s.z === 'number' &&
    !!s.stand &&
    typeof s.stand.x === 'number' &&
    typeof s.stand.z === 'number'
  );
}

function resetState(): void {
  for (const t of timers) clearTimeout(t);
  timers.length = 0;
  useWorld.setState({ currentIsland: 'sprout-cove', spots: {}, spotsDay: '', traveling: false, travelPhase: 'idle', travelTarget: null, nearby: null, zoomLevel: DEFAULT_ZOOM_LEVEL, location: 'island', doorway: null });
}

registerSlice<WorldSave>({
  key: 'world',
  version: 1,
  serialize: () => {
    const s = useWorld.getState();
    return { currentIsland: s.currentIsland, spotsDay: s.spotsDay, spots: s.spots, zoomLevel: s.zoomLevel, location: s.location };
  },
  hydrate: (data) => {
    resetState();
    const d = (data ?? {}) as Partial<WorldSave>;
    const spots: Partial<Record<IslandId, DailySpot[]>> = {};
    if (d.spots && typeof d.spots === 'object') {
      for (const [k, v] of Object.entries(d.spots)) {
        if (isIslandId(k) && Array.isArray(v)) spots[k] = v.filter(isSpot);
      }
    }
    useWorld.setState({
      currentIsland: isIslandId(d.currentIsland) ? d.currentIsland : 'sprout-cove',
      location: d.location === 'home' ? 'home' : 'island',
      spotsDay: typeof d.spotsDay === 'string' ? d.spotsDay : '',
      spots,
      zoomLevel: normalizeZoomLevel(d.zoomLevel)
    });
  },
  reset: resetState,
  validate: (d) => !!d && typeof d === 'object'
});
persistStore(useWorld, (s) => s.currentIsland);
persistStore(useWorld, (s) => s.spots);
persistStore(useWorld, (s) => s.location);
persistStore(useWorld, (s) => s.zoomLevel);

/* ---------------- init ---------------- */

let initialized = false;
export function initWorld(): void {
  if (initialized) return;
  initialized = true;
  startClock();
  const afterLoad = () => {
    const st = useWorld.getState();
    if (!isIslandUnlocked(st.currentIsland)) useWorld.setState({ currentIsland: 'sprout-cove' });
    const id = useWorld.getState().currentIsland;
    ensureSpots(id);
    syncHomeObstacle();
    // Saved while inside: wake up at home (only possible on Sprout Cove once the cottage stands).
    const inHome = useWorld.getState().location === 'home' && id === HOME_ISLAND && isHomeBuilt();
    if (inHome) placePlayerInHome();
    else placePlayerAtSpawn(id);
    useWorld.setState({ nearby: null, location: inHome ? 'home' : 'island' });
  };
  bus.on('save:loaded', afterLoad);
  bus.on('save:imported', afterLoad);
  bus.on('save:reset', afterLoad);
  // The building becomes solid once it has a foundation (also after a silent sync on load, or a reset).
  useProgress.subscribe((s, prev) => {
    if (s.home !== prev.home) syncHomeObstacle();
  });
  // The boat leaves from the island: opening Travel while indoors steps outside first (no fade, the panel covers it).
  bus.on('ui:panelOpened', ({ panel }) => {
    const st = useWorld.getState();
    if (panel !== 'travel' || st.location !== 'home' || st.traveling) return;
    useWorld.setState({ location: 'island', nearby: null });
    placePlayerAtHomeDoor();
    bus.emit('world:locationChanged', { location: 'island' });
  });
  bus.on('day:changed', ({ dayKey }) => {
    const id = useWorld.getState().currentIsland;
    useWorld.setState({ spotsDay: dayKey, spots: { [id]: nextSpots(id, dayKey) } });
  });
  placePlayerAtSpawn(useWorld.getState().currentIsland);
}

/** True while a villager conversation is open (the dialogue box owns the interact key then). */
export function isTalking(): boolean {
  return useVillagers.getState().talkingTo !== null;
}
