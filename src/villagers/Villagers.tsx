/**
 * r3f: renders unlocked villagers for the current island with wander / face / react / sleep behavior,
 * proximity reporting for the action button, click-to-talk and reaction bubbles.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { IslandId, Vec2, VillagerDef } from '../core/types';
import { inputState } from '../core/input';
import { getSettings } from '../core/settings';
import { todayKey } from '../core/time';
import { toonMaterial } from '../core/three/toon';
import { hashString, mulberry32, type Rng } from '../core/rng';
import { useProgress, isVillagerUnlocked } from '../progression';
import { getClock, getIslandLayout, heightAt, isWalkable, playerRuntime, setNearby, useWorld, walkTo } from '../world';
import { villagersOnIsland } from '../content';
import { VillagerModel } from './model/VillagerModel';
import { SpeechBubble } from './SpeechBubble';
import { placeBubble, toastBox } from './bubblePlacement';
import { clockSeconds, partyRuntime, useBubbles, useEmotes, villagerRuntime, type EmoteKind, type VillagerRuntime } from './reactions';
import { isBirthdayOn } from './logic/birthdays';
import { useVillagers } from './store';
import { villagerSays } from './init';
import { unitGeo } from './model/geometry';
import './villagers.css';

/** Interaction radius for the action button. */
export const TALK_RADIUS = 2.2;
const FACE_RADIUS = 3;
const WALK_SPEED = 1.05;
const PERSONAL_SPACE = 0.85;
/** Villagers do not stop on top of today's tool spots (dig / bug / water spots stay tappable and visible). */
const SPOT_CLEARANCE = 1.4;
const projected = new THREE.Vector3();

/** Hour shared by all agents, refreshed once a second. */
const worldTime = { hour: 12, next: 0 };

function homeSpots(island: IslandId, count: number): Vec2[] {
  const layout = getIslandLayout(island);
  if (layout.villagerSpots.length > 0) return layout.villagerSpots;
  const out: Vec2[] = [];
  const n = Math.max(6, count);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.4;
    const r = Math.min(4.5, layout.radius * 0.35);
    out.push({ x: layout.plaza.x + Math.cos(a) * r, z: layout.plaza.z + Math.sin(a) * r });
  }
  return out;
}

function angleLerp(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

interface AgentProps {
  def: VillagerDef;
  island: IslandId;
  home: Vec2;
  spots: Vec2[];
}

const hitMat = () => toonMaterial('#ffffff', { opacity: 0 });

const EMOTE_PATHS: Record<EmoteKind, string> = {
  star: 'M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4L2.8 9.3l6.4-.8z',
  heart: 'M12 20.5L3.6 12.3a5 5 0 0 1 8.4-5 5 5 0 0 1 8.4 5z',
  note: 'M9 4.5l10-2v12.2a3.2 3.2 0 1 1-2-3V6.6l-6 1.2v9.4a3.2 3.2 0 1 1-2-3z'
};
const EMOTE_COLORS: Record<EmoteKind, string> = { star: '#ffcf3f', heart: '#e8456f', note: '#6a9be0' };
const EMOTE_NAMES: Record<EmoteKind, string> = { star: 'cheering', heart: 'delighted', note: 'singing' };

/** A small glyph in a bubble above a villager who is cheering without words. */
function EmoteBadge({ kind }: { kind: EmoteKind }) {
  return (
    <div className="vl-emote" data-testid="villager-emote" data-kind={kind} role="img" aria-label={EMOTE_NAMES[kind]}>
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <path d={EMOTE_PATHS[kind]} fill={EMOTE_COLORS[kind]} stroke="#4a3f35" strokeOpacity="0.35" strokeWidth="1.2" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function VillagerAgent({ def, island, home, spots }: AgentProps) {
  const group = useRef<THREE.Group>(null);
  const rng = useMemo<Rng>(() => mulberry32(hashString(`${def.id}|wander`)), [def.id]);
  const rt = useMemo<VillagerRuntime>(
    () => ({ id: def.id, x: home.x, z: home.z, facing: rng() * Math.PI * 2, present: true, anim: 'idle', hop: 0, attentionUntil: 0, appear: 1 }),
    [def.id, home.x, home.z, rng]
  );
  const brain = useRef({ target: null as Vec2 | null, waitUntil: clockSeconds() + 1 + rng() * 3, nextPartyHop: 0 });
  const bubble = useBubbles((s) => s.bubbles[def.id]);
  const talking = useVillagers((s) => s.talkingTo === def.id);
  const emote = useEmotes((s) => s.emotes[def.id]);
  // Recomputed when the day's quests are refreshed (new day) so the party hat comes and goes with the date.
  const birthday = useVillagers((s) => isBirthdayOn(def.birthday, s.dailyOfferDay ?? todayKey()));

  useEffect(() => {
    villagerRuntime.set(def.id, rt);
    return () => {
      if (villagerRuntime.get(def.id) === rt) villagerRuntime.delete(def.id);
    };
  }, [def.id, rt]);

  // Greet the player when this villager has just moved in.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const check = (pending: string[]) => {
      if (!pending.includes(def.id) || timer) return;
      timer = setTimeout(() => {
        timer = null;
        if (!rt.present) return;
        useBubbles.setState((s) => ({ pendingWelcome: s.pendingWelcome.filter((x) => x !== def.id) }));
        villagerSays(def.id, 'welcomeNew');
      }, 1400);
    };
    check(useBubbles.getState().pendingWelcome);
    const unsub = useBubbles.subscribe((s, p) => {
      if (s.pendingWelcome !== p.pendingWelcome) check(s.pendingWelcome);
    });
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, [def.id, rt]);

  const pickTarget = (): Vec2 | null => {
    const daily = useWorld.getState().spots?.[island] ?? [];
    const onSpot = (p: Vec2) =>
      daily.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < SPOT_CLEARANCE || Math.hypot(s.stand.x - p.x, s.stand.z - p.z) < SPOT_CLEARANCE);
    for (let i = 0; i < 6; i++) {
      let p: Vec2;
      if (rng() < 0.45 && spots.length > 0) {
        const s = spots[Math.floor(rng() * spots.length) % spots.length];
        if (Math.hypot(s.x - home.x, s.z - home.z) > 9) continue;
        p = { x: s.x + (rng() - 0.5) * 1.2, z: s.z + (rng() - 0.5) * 1.2 };
      } else {
        const a = rng() * Math.PI * 2;
        const r = 0.8 + rng() * 3.2;
        p = { x: home.x + Math.cos(a) * r, z: home.z + Math.sin(a) * r };
      }
      if (isWalkable(island, p.x, p.z) && !onSpot(p)) return p;
    }
    return null;
  };

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(delta, 0.1);
    const t = clockSeconds();
    const b = brain.current;
    const hour = worldTime.hour;
    const isTalking = useVillagers.getState().talkingTo === def.id;
    const away = !isTalking && hour < 5 && (def.personality === 'sleepy' || def.personality === 'shy');
    const napping = !isTalking && !away && def.personality === 'sleepy' && (hour >= 21 || hour < 7);

    const dxP = playerRuntime.x - rt.x;
    const dzP = playerRuntime.z - rt.z;
    const distP = Math.hypot(dxP, dzP);
    const facePlayer = Math.atan2(dxP, dzP);
    const attentive = isTalking || t < rt.attentionUntil;

    let moving = false;
    const moveToward = (tx: number, tz: number, speed: number): boolean => {
      const dx = tx - rt.x;
      const dz = tz - rt.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.15) return true;
      const step = Math.min(d, speed * dt);
      const nx = rt.x + (dx / d) * step;
      const nz = rt.z + (dz / d) * step;
      if (!isWalkable(island, nx, nz)) return true;
      rt.x = nx;
      rt.z = nz;
      rt.facing = angleLerp(rt.facing, Math.atan2(dx, dz), Math.min(1, dt * 8));
      moving = true;
      return false;
    };

    if (away || napping) {
      const arrived = moveToward(home.x, home.z, WALK_SPEED * 0.8);
      if (arrived && away) rt.appear = Math.max(0, rt.appear - dt * 1.5);
    } else {
      rt.appear = Math.min(1, rt.appear + dt * 1.5);
      if (attentive) {
        rt.facing = angleLerp(rt.facing, facePlayer, Math.min(1, dt * 7));
        b.target = null;
        b.waitUntil = Math.max(b.waitUntil, t + 1.5);
      } else {
        if (!b.target && t > b.waitUntil) {
          b.target = pickTarget();
          if (!b.target) b.waitUntil = t + 2 + rng() * 3;
        }
        if (b.target) {
          if (moveToward(b.target.x, b.target.z, WALK_SPEED)) {
            b.target = null;
            b.waitUntil = t + 2 + rng() * 5;
          }
        } else if (distP < FACE_RADIUS) {
          rt.facing = angleLerp(rt.facing, facePlayer, Math.min(1, dt * 4));
        }
        // Soft avoidance: step aside when the player is very close.
        if (distP < PERSONAL_SPACE && distP > 0.001) {
          const push = (PERSONAL_SPACE - distP) * dt * 3;
          const nx = rt.x - (dxP / distP) * push;
          const nz = rt.z - (dzP / distP) * push;
          if (isWalkable(island, nx, nz)) {
            rt.x = nx;
            rt.z = nz;
          }
        }
      }
    }

    rt.present = rt.appear > 0.05;
    if (rt.hop > 0) rt.hop = Math.max(0, rt.hop - dt);
    // A birthday party: everyone who is up keeps hopping for a few seconds.
    if (t < partyRuntime.until && rt.present && !napping && !isTalking) {
      rt.attentionUntil = Math.max(rt.attentionUntil, partyRuntime.until);
      if (rt.hop <= 0 && t > b.nextPartyHop && !getSettings().reducedMotion) {
        rt.hop = 0.6;
        b.nextPartyHop = t + 0.8 + rng() * 0.5;
      }
    }
    rt.anim = isTalking ? 'talk' : napping && !moving ? 'sleep' : moving ? 'walk' : 'idle';

    g.visible = rt.present;
    g.position.set(rt.x, heightAt(island, rt.x, rt.z), rt.z);
    g.rotation.y = rt.facing;
    const s = rt.appear < 1 ? THREE.MathUtils.smoothstep(rt.appear, 0, 1) : 1;
    g.scale.setScalar(Math.max(0.001, s));
  });

  // Bubble position: above the head, kept on screen and out from under the toast stack.
  const bubbleEl = useRef<HTMLDivElement>(null);
  const bubblePosition = useCallback((obj: THREE.Object3D, camera: THREE.Camera, size: { width: number; height: number }): number[] => {
    projected.setFromMatrixPosition(obj.matrixWorld).project(camera);
    const anchor = { x: (projected.x * size.width) / 2 + size.width / 2, y: -(projected.y * size.height) / 2 + size.height / 2 };
    const el = bubbleEl.current;
    if (!el) return [anchor.x, anchor.y];
    const width = el.offsetWidth;
    const p = placeBubble({ anchor, bubble: { width, height: el.offsetHeight }, viewport: size, toasts: toastBox(clockSeconds() * 1000) });
    const reach = Math.max(0, width / 2 - 26);
    el.style.setProperty('--vl-tail-x', `${Math.round(Math.max(-reach, Math.min(reach, anchor.x - p.x)))}px`);
    return [p.x, p.y];
  }, []);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (inputState.blocked || useVillagers.getState().talkingTo || !rt.present) return;
    const dx = playerRuntime.x - rt.x;
    const dz = playerRuntime.z - rt.z;
    const d = Math.hypot(dx, dz);
    rt.attentionUntil = clockSeconds() + 6;
    if (d <= TALK_RADIUS) {
      useVillagers.getState().startTalk(def.id);
      return;
    }
    const ax = rt.x + (dx / d) * 1.2;
    const az = rt.z + (dz / d) * 1.2;
    walkTo(ax, az, () => {
      if (!useVillagers.getState().talkingTo && !inputState.blocked) useVillagers.getState().startTalk(def.id);
    });
  };

  return (
    <group ref={group} position={[home.x, 0, home.z]}>
      <VillagerModel def={def} controller={rt} party={birthday} />
      <mesh
        geometry={unitGeo('cyl')}
        material={hitMat()}
        position={[0, 0.55, 0]}
        scale={[0.42, 1.15, 0.42]}
        onClick={onClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = '';
        }}
      />
      {bubble && !talking && (
        <Html position={[0, 1.38, 0]} center zIndexRange={[9, 0]} pointerEvents="none" wrapperClass="vl-bubble-wrap" calculatePosition={bubblePosition}>
          <SpeechBubble key={bubble.key} def={def} text={bubble.text} boxRef={bubbleEl} />
        </Html>
      )}
      {emote && !bubble && !talking && (
        <Html position={[0, 1.3, 0]} center zIndexRange={[8, 0]} pointerEvents="none" wrapperClass="vl-bubble-wrap">
          <EmoteBadge key={emote.key} kind={emote.kind} />
        </Html>
      )}
    </group>
  );
}

/** Proximity + shared clock driver (one per scene). */
function VillagerSense() {
  const acc = useRef({ prox: 0, hadNearby: false });
  useFrame((_, delta) => {
    const t = clockSeconds();
    if (t > worldTime.next) {
      worldTime.hour = getClock().hour;
      worldTime.next = t + 1;
    }
    const a = acc.current;
    a.prox += delta;
    if (a.prox < 0.1) return;
    a.prox = 0;
    let best: { id: string; d: number } | null = null;
    for (const r of villagerRuntime.values()) {
      if (!r.present || r.appear < 0.6) continue;
      const d = Math.hypot(r.x - playerRuntime.x, r.z - playerRuntime.z);
      if (d <= TALK_RADIUS && (!best || d < best.d)) best = { id: r.id, d };
    }
    if (best) {
      setNearby({ kind: 'villager', id: best.id }, best.d);
      a.hadNearby = true;
    } else if (a.hadNearby) {
      setNearby(null, Infinity);
      a.hadNearby = false;
    }
  });
  return null;
}

export function Villagers() {
  const island = useWorld((s) => s.currentIsland);
  const indoors = useWorld((s) => s.location === 'home');
  // Re-render when unlocks change so newly claimed villagers appear.
  const claimed = useProgress((s) => s.claimedUnlocks);
  const defs = useMemo(
    () =>
      villagersOnIsland(island)
        .filter((v) => isVillagerUnlocked(v.id))
        .sort((a, b) => a.id.localeCompare(b.id)),
    [island, claimed]
  );
  const spots = useMemo(() => homeSpots(island, villagersOnIsland(island).length), [island]);

  useEffect(() => () => villagerRuntime.clear(), [island]);

  // Nobody wanders into the player's home: villagers stay out on the island.
  if (indoors) return null;

  return (
    <group>
      <VillagerSense />
      {defs.map((def) => {
        const all = villagersOnIsland(island).map((v) => v.id).sort();
        const idx = Math.max(0, all.indexOf(def.id));
        const home = spots[idx % spots.length];
        return <VillagerAgent key={`${island}:${def.id}`} def={def} island={island} home={home} spots={spots} />;
      })}
    </group>
  );
}
