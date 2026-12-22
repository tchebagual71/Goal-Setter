/** r3f: the festival dressing of the plaza and the visitor of the day. Mounted once inside the world scene. OWNER: seasons. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { FestivalDef } from '../../content';
import { inputState } from '../../core/input';
import { useSettings } from '../../core/settings';
import { toonMaterial } from '../../core/three/toon';
import type { IslandId } from '../../core/types';
import { useUI } from '../../core/ui-store';
import { TALK_RADIUS, VillagerModel, startTalk, useVillagers } from '../../villagers';
import { getIslandLayout, heightAt, isWalkable, playerRuntime, registerObstacle, setNearby, unregisterObstacle, useWorld, walkTo } from '../../world';
import { visitorAsVillager } from '../guestChat';
import { openSeasons } from '../panel-id';
import { currentFestival, useSeasons, visitToday, type VisitView } from '../store';
import { buildFestivalDecor, stallSpot, type Ground } from './decorGeometry';
import '../seasons.css';

const STALL_OBSTACLE = 'seasons:stall';
const hitGeo = new THREE.BoxGeometry(2, 2.1, 1.3).translate(0, 1.05, 0.1);
const guestHitGeo = new THREE.CylinderGeometry(0.45, 0.45, 1.25, 8).translate(0, 0.6, 0);

const pointer = {
  onPointerOver: (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = 'pointer';
  },
  onPointerOut: () => {
    document.body.style.cursor = '';
  }
};

/** Free ground: walkable with a little room around it and clear of today's tool spots. */
function groundOf(island: IslandId): Ground {
  const spots = useWorld.getState().spots?.[island] ?? [];
  const room = 0.35;
  return {
    height: (x, z) => heightAt(island, x, z),
    free: (x, z) =>
      isWalkable(island, x, z) &&
      isWalkable(island, x + room, z) &&
      isWalkable(island, x - room, z) &&
      isWalkable(island, x, z + room) &&
      isWalkable(island, x, z - room) &&
      !spots.some((s) => Math.hypot(s.x - x, s.z - z) < 1.1 || Math.hypot(s.stand.x - x, s.stand.z - z) < 0.9)
  };
}

function FestivalDecor({ festival, island }: { festival: FestivalDef; island: IslandId }) {
  const { geo, stall } = useMemo(() => {
    const plaza = getIslandLayout(island).plaza;
    const ground = groundOf(island);
    const at = stallSpot(plaza, ground);
    return { stall: at, geo: buildFestivalDecor(festival, plaza, at, ground) };
  }, [festival, island]);
  useEffect(
    () => () => {
      geo.solid.dispose();
      geo.glow.dispose();
    },
    [geo]
  );
  useEffect(() => {
    registerObstacle(STALL_OBSTACLE, island, stall.x, stall.z, 0.95);
    return () => unregisterObstacle(STALL_OBSTACLE);
  }, [island, stall]);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (inputState.blocked || useUI.getState().decorating) return;
    const front = { x: stall.x, z: stall.z + 1.35 };
    if (Math.hypot(playerRuntime.x - front.x, playerRuntime.z - front.z) < 1.6) openSeasons('festival');
    else walkTo(front.x, front.z, () => !inputState.blocked && openSeasons('festival'));
  };

  return (
    <group name="festival-decor">
      <mesh geometry={geo.solid} material={toonMaterial('#ffffff', { vertexColors: true })} />
      <mesh geometry={geo.glow} material={toonMaterial('#ffffff', { vertexColors: true, emissive: festival.palette.glow })} />
      {/* Never drawn, only tapped. */}
      <mesh geometry={hitGeo} visible={false} position={[stall.x, heightAt(island, stall.x, stall.z), stall.z]} onClick={onClick} {...pointer} />
    </group>
  );
}

/** Where a visitor waits: just off the paving, on the side the player comes from. */
function guestSpot(island: IslandId): { x: number; z: number } {
  const { plaza, home } = getIslandLayout(island);
  const ground = groundOf(island);
  // Nothing tall between them and the camera (which looks north), and not in front of the player's own house.
  const inView = (x: number, z: number): boolean =>
    [0.9, 1.8, 2.7, 3.6].every((d) => isWalkable(island, x, z + d)) && !(home && Math.abs(home.x - x) < 3.4 && home.z > z - 1 && home.z - z < 7);
  for (const r of [3.3, 2.7, 5.8, 6.6]) {
    for (const deg of [66, 114, 55, 125, 80, 100, 35, 145, 200, -20]) {
      const a = (deg * Math.PI) / 180;
      const x = plaza.x + Math.cos(a) * r;
      const z = plaza.z + Math.sin(a) * r;
      if (ground.free(x, z) && inView(x, z)) return { x, z };
    }
  }
  for (const r of [3.3, 5.8, 6.6]) {
    for (const deg of [50, 130, 65, 115, 30, 150, 10, 170]) {
      const a = (deg * Math.PI) / 180;
      const x = plaza.x + Math.cos(a) * r;
      const z = plaza.z + Math.sin(a) * r;
      if (ground.free(x, z)) return { x, z };
    }
  }
  return { x: plaza.x + 2.2, z: plaza.z + 2.2 };
}

/** The pack on a traveler's back; the bedroll sticks out on both sides so it reads from the front too. */
function TravelPack({ color }: { color: string }) {
  return (
    <group position={[0, 0.42, -0.24]}>
      <mesh material={toonMaterial(color)} scale={[0.36, 0.36, 0.2]}>
        <boxGeometry />
      </mesh>
      <mesh material={toonMaterial('#fdf6e9')} position={[0, 0.24, 0.0]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.085, 0.5, 4, 10]} />
      </mesh>
      <mesh material={toonMaterial('#8a6247')} position={[0.2, 0.24, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.092, 0.092, 0.05, 12]} />
      </mesh>
      <mesh material={toonMaterial('#8a6247')} position={[-0.2, 0.24, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.092, 0.092, 0.05, 12]} />
      </mesh>
    </group>
  );
}

/** Where today's visitor stands (for tests and tooling); null when nobody is here. */
export const visitorRuntime: { at: { x: number; z: number } | null } = { at: null };

function VisitorGuest({ view, island }: { view: VisitView; island: IslandId }) {
  const def = useMemo(() => visitorAsVillager(view.visitor), [view.visitor]);
  const spot = useMemo(() => guestSpot(island), [island]);
  const group = useRef<THREE.Group>(null);
  const controller = useRef<{ anim: 'idle' | 'talk'; hop: number }>({ anim: 'idle', hop: 0 });
  const acc = useRef({ t: 0, nextHop: 2 });
  const talking = useVillagers((s) => s.talkingTo === def.id);
  const reduced = useSettings((s) => s.settings.reducedMotion);

  useEffect(() => {
    visitorRuntime.at = spot;
    return () => {
      visitorRuntime.at = null;
    };
  }, [spot]);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(delta, 0.1);
    const dx = playerRuntime.x - spot.x;
    const dz = playerRuntime.z - spot.z;
    const dist = Math.hypot(dx, dz);
    // Looks at the player when they are near, otherwise out over the plaza toward the camera.
    const want = dist < 6 ? Math.atan2(dx, dz) : 0;
    const turn = Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y));
    g.rotation.y += turn * Math.min(1, dt * 5);
    const isTalking = useVillagers.getState().talkingTo === def.id;
    const c = controller.current;
    c.anim = isTalking ? 'talk' : 'idle';
    c.hop = Math.max(0, c.hop - dt);
    const a = acc.current;
    a.nextHop -= dt;
    // A small wave-like hop now and then until they have been greeted.
    if (!view.visit.met && !isTalking && !reduced && a.nextHop <= 0 && dist < 12) {
      c.hop = 0.6;
      a.nextHop = 5;
    }
    a.t += delta;
    if (a.t < 0.1) return;
    a.t = 0;
    if (dist <= TALK_RADIUS && !isTalking) setNearby({ kind: 'villager', id: def.id }, dist);
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (inputState.blocked || useVillagers.getState().talkingTo) return;
    const dx = playerRuntime.x - spot.x;
    const dz = playerRuntime.z - spot.z;
    const d = Math.hypot(dx, dz);
    if (d <= TALK_RADIUS) startTalk(def.id);
    else walkTo(spot.x + (dx / d) * 1.2, spot.z + (dz / d) * 1.2, () => !inputState.blocked && !useVillagers.getState().talkingTo && startTalk(def.id));
  };

  return (
    <group ref={group} position={[spot.x, heightAt(island, spot.x, spot.z), spot.z]}>
      <VillagerModel def={def} controller={controller.current} />
      <TravelPack color={view.visitor.pack} />
      <mesh geometry={guestHitGeo} visible={false} onClick={onClick} {...pointer} />
      {!view.visit.met && !talking && (
        <Html position={[0, 1.42, 0]} center zIndexRange={[8, 0]} pointerEvents="none" wrapperClass="vl-bubble-wrap">
          <div className="sn-guest-badge" data-testid="visitor-badge">
            {view.visitor.name}
          </div>
        </Html>
      )}
    </group>
  );
}

export function SeasonsScene() {
  const island = useWorld((s) => s.currentIsland);
  const indoors = useWorld((s) => s.location === 'home');
  const day = useSeasons((s) => s.day);
  const visits = useSeasons((s) => s.visits);
  const hemisphere = useSettings((s) => s.settings.hemisphere);
  const festival = useMemo(() => (day ? currentFestival(day)?.festival ?? null : null), [day, hemisphere]);
  const visit = useMemo(() => (day ? visitToday({ visits }, day) : null), [day, visits]);
  if (indoors) return null;
  return (
    <>
      {/* 'world-fx' keeps the scene from shading props like characters. */}
      <group name="world-fx">{festival && <FestivalDecor key={`${festival.id}:${island}`} festival={festival} island={island} />}</group>
      {visit && <VisitorGuest key={`${visit.visitor.id}:${island}`} view={visit} island={island} />}
    </>
  );
}
