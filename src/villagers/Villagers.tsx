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
import { useProgress, isIslandUnlocked, isVillagerUnlocked } from '../progression';
import { getClock, getIslandLayout, heightAt, isWalkable, playerRuntime, setNearby, useWorld, walkTo } from '../world';
import { CONTENT, villagersOnIsland } from '../content';
import { VillagerModel } from './model/VillagerModel';
import { Companion } from './Companion';
import { SpeechBubble } from './SpeechBubble';
import { placeBubble, toastBox } from './bubblePlacement';
import { clockSeconds, partyRuntime, react, useBubbles, useEmotes, villagerRuntime, type EmoteKind, type VillagerRuntime } from './reactions';
import { isBirthdayOn } from './logic/birthdays';
import { greetingFor, pickScene, sceneSeconds, visitingFriends, warmthOf, type SceneKind } from './logic/scenes';
import { pastimesFor } from './model/designs';
import { useVillagers } from './store';
import { villagerSays } from './init';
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

/** Tap target: never drawn (it costs no draw call), still hit by the pointer. */
const hitGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.15, 8).translate(0, 0.575, 0);
const hitMat = () => toonMaterial('#ffffff', { opacity: 0 });

/** The player counts as "back" (worth a greeting) after this long out of sight. */
const GREET_AGAIN_S = 40;
const GREET_RADIUS = 3.2;
/** How long a villager stands still for a player who walked up to them. */
const WAIT_FOR_PLAYER_S = 6;
const LOOK_RADIUS = 5.5;
const CHAT_REACH = 10;

function wrapAngle(a: number): number {
  let d = a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** The nearest bit of shore straight out from the island's middle: where to stand and which way to cast. */
function shoreSpot(island: IslandId, from: Vec2, out: Vec2): number | null {
  const d = Math.hypot(from.x, from.z);
  if (d < 0.5) return null;
  const ux = from.x / d;
  const uz = from.z / d;
  let lastX = from.x;
  let lastZ = from.z;
  for (let i = 1; i <= 24; i++) {
    const x = from.x + ux * i * 0.5;
    const z = from.z + uz * i * 0.5;
    if (!isWalkable(island, x, z)) {
      // Water lies below the beach; a rock or a fence in the way is not a shore.
      if (heightAt(island, x + ux * 1.5, z + uz * 1.5) > 0.05) return null;
      out.x = lastX - ux * 0.2;
      out.z = lastZ - uz * 0.2;
      return Math.atan2(ux, uz);
    }
    lastX = x;
    lastZ = z;
  }
  return null;
}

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
    () => ({ id: def.id, x: home.x, z: home.z, facing: rng() * Math.PI * 2, present: true, anim: 'idle', hop: 0, attentionUntil: 0, appear: 1, speed: 0, lookYaw: 0, lookPitch: 0, warmth: 0, distance: 0, reaction: null, reactionUntil: 0 }),
    [def.id, home.x, home.z, rng]
  );
  const pastimes = useMemo(() => pastimesFor(def).filter((a): a is SceneKind => a !== 'idle'), [def]);
  const brain = useRef({
    target: null as Vec2 | null,
    waitUntil: clockSeconds() + 1 + rng() * 3,
    nextPartyHop: 0,
    /** The scene being acted out, the one to start on arrival, and where to face for it. */
    scene: null as SceneKind | null,
    sceneUntil: 0,
    pending: null as SceneKind | null,
    face: null as number | null,
    partner: null as string | null,
    seenAt: Number.NaN,
    nearSince: Infinity,
    warmthAt: 0,
    spot: { x: 0, z: 0 }
  });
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

  const clearOfSpots = (p: Vec2): boolean => {
    const daily = useWorld.getState().spots?.[island] ?? [];
    return !daily.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < SPOT_CLEARANCE || Math.hypot(s.stand.x - p.x, s.stand.z - p.z) < SPOT_CLEARANCE);
  };

  const pickTarget = (): Vec2 | null => {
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
      if (isWalkable(island, p.x, p.z) && clearOfSpots(p)) return p;
    }
    return null;
  };

  /** Decide the next little scene and where it happens. Returns false to just wander. */
  const planScene = (t: number): boolean => {
    const b = brain.current;
    const kind = pickScene(def.personality, worldTime.hour, pastimes, rng(), rng());
    if (!kind) return false;
    b.face = null;
    b.partner = null;
    if (kind === 'fish') {
      const face = shoreSpot(island, { x: rt.x, z: rt.z }, b.spot);
      if (face === null || Math.hypot(b.spot.x - home.x, b.spot.z - home.z) > 14 || !clearOfSpots(b.spot)) return false;
      b.target = { x: b.spot.x, z: b.spot.z };
      b.face = face;
    } else if (kind === 'chat') {
      // Walk over to a neighbour who is free, and stop a step away.
      let best: VillagerRuntime | null = null;
      let bestD = CHAT_REACH;
      for (const o of villagerRuntime.values()) {
        if (o === rt || !o.present || o.busy || o.anim === 'sleep' || o.anim === 'talk' || t < o.attentionUntil) continue;
        const d = Math.hypot(o.x - rt.x, o.z - rt.z);
        if (d < bestD) {
          best = o;
          bestD = d;
        }
      }
      if (!best) return false;
      const d = Math.max(0.01, bestD);
      b.partner = best.id;
      b.target = { x: best.x + ((rt.x - best.x) / d) * 1.15, z: best.z + ((rt.z - best.z) / d) * 1.15 };
      if (!isWalkable(island, b.target.x, b.target.z)) return false;
    } else if (kind === 'sit' || kind === 'garden') {
      const p = pickTarget();
      if (!p) return false;
      b.target = p;
      b.face = rng() * Math.PI * 2;
    } else {
      // Reading, stretching and admiring the view happen right here.
      b.target = null;
      b.scene = kind;
      b.sceneUntil = t + sceneSeconds(kind, rng());
      b.face = kind === 'admire' ? Math.atan2(-rt.x, -rt.z) + (rng() - 0.5) : null;
      return true;
    }
    b.pending = kind;
    return true;
  };

  const endScene = (t: number, pause = 1.5): void => {
    const b = brain.current;
    if (b.scene === 'chat' && b.partner) {
      const o = villagerRuntime.get(b.partner);
      if (o && o.chatWith === def.id) o.chatUntil = 0;
    }
    b.scene = null;
    b.pending = null;
    b.partner = null;
    b.face = null;
    rt.chatUntil = 0;
    b.waitUntil = Math.max(b.waitUntil, t + pause);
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
    const reacting = !!rt.reaction && t < (rt.reactionUntil ?? 0);
    if (!reacting) rt.reaction = null;
    const attentive = isTalking || reacting || t < rt.attentionUntil;
    const x0 = rt.x;
    const z0 = rt.z;

    // Someone who comes right up to a wandering villager is waited for: a few seconds to start a chat.
    if (distP > TALK_RADIUS + 0.8) b.nearSince = Infinity;
    else if (distP < TALK_RADIUS && b.nearSince === Infinity) b.nearSince = t;
    const waitedFor = b.nearSince !== Infinity && t - b.nearSince < WAIT_FOR_PLAYER_S;

    if (t > b.warmthAt) {
      b.warmthAt = t + 1;
      rt.warmth = warmthOf(useVillagers.getState().friendship[def.id] ?? 0);
    }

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

    // A neighbour came over for a chat: stop and turn to them.
    const chatting = !attentive && !away && !napping && !!rt.chatWith && t < (rt.chatUntil ?? 0);
    const partner = chatting && rt.chatWith ? villagerRuntime.get(rt.chatWith) : undefined;

    if (away || napping) {
      if (b.scene || b.pending) endScene(t);
      const arrived = moveToward(home.x, home.z, WALK_SPEED * 0.8);
      if (arrived && away) rt.appear = Math.max(0, rt.appear - dt * 1.5);
    } else {
      rt.appear = Math.min(1, rt.appear + dt * 1.5);
      if (attentive) {
        if (b.scene || b.pending) endScene(t);
        rt.facing = angleLerp(rt.facing, facePlayer, Math.min(1, dt * 7));
        b.target = null;
        b.waitUntil = Math.max(b.waitUntil, t + 1.5);
      } else if (partner && partner.present) {
        b.target = null;
        b.pending = null;
        if (b.scene && b.scene !== 'chat') b.scene = null;
        rt.facing = angleLerp(rt.facing, Math.atan2(partner.x - rt.x, partner.z - rt.z), Math.min(1, dt * 5));
        b.waitUntil = Math.max(b.waitUntil, t + 1);
      } else if (b.scene) {
        if (t > b.sceneUntil) endScene(t, 1 + rng() * 2);
        else if (b.face !== null) rt.facing = angleLerp(rt.facing, b.face, Math.min(1, dt * 5));
      } else {
        if (waitedFor) {
          b.target = null;
          b.pending = null;
          b.partner = null;
          b.waitUntil = Math.max(b.waitUntil, t + 0.5);
        }
        if (!b.target && t > b.waitUntil) {
          if (!planScene(t)) {
            b.pending = null;
            b.target = pickTarget();
            if (!b.target) b.waitUntil = t + 2 + rng() * 3;
          }
        }
        if (b.target) {
          if (moveToward(b.target.x, b.target.z, WALK_SPEED)) {
            b.target = null;
            b.waitUntil = t + 2 + rng() * 5;
            if (b.pending) {
              const o = b.partner ? villagerRuntime.get(b.partner) : undefined;
              const length = sceneSeconds(b.pending, rng());
              if (b.pending !== 'chat') {
                b.scene = b.pending;
                b.sceneUntil = t + length;
              } else if (o && o.present && !o.busy && t >= o.attentionUntil && Math.hypot(o.x - rt.x, o.z - rt.z) < 2.2) {
                b.scene = 'chat';
                b.sceneUntil = t + length;
                rt.chatWith = o.id;
                rt.chatUntil = t + length;
                o.chatWith = def.id;
                o.chatUntil = t + length;
              }
              b.pending = null;
            }
          }
        } else if (!b.scene && distP < FACE_RADIUS) {
          rt.facing = angleLerp(rt.facing, facePlayer, Math.min(1, dt * 4));
        }
        // Soft avoidance: step aside when the player is very close.
        if (!b.scene && distP < PERSONAL_SPACE && distP > 0.001) {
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

    // The player walks up after a while away: a greeting that warms with friendship.
    if (Number.isNaN(b.seenAt)) b.seenAt = distP < GREET_RADIUS + 3 ? t : -1e6;
    if (distP < GREET_RADIUS && rt.present && !napping && !isTalking && !reacting) {
      if (t - b.seenAt > GREET_AGAIN_S) {
        const hello = greetingFor(rt.warmth ?? 0);
        react(def.id, hello.anim);
        if (hello.hop && !getSettings().reducedMotion) rt.hop = 0.6;
        if (hello.emote && !useBubbles.getState().bubbles[def.id]) useEmotes.getState().show(def.id, hello.emote, 1800);
      }
    }
    if (distP < GREET_RADIUS + 3) b.seenAt = t;

    const sceneAnim = b.scene && !moving ? b.scene : null;
    rt.busy = !!sceneAnim || chatting || napping || away;
    rt.anim = isTalking ? 'talk' : rt.reaction ? rt.reaction : napping && !moving ? 'sleep' : moving ? 'walk' : chatting && partner ? 'chat' : (sceneAnim ?? 'idle');
    rt.speed = dt > 0 ? Math.hypot(rt.x - x0, rt.z - z0) / dt : 0;
    rt.distance = distP;
    // Heads turn to follow the player nearby (the body stays with what it is doing).
    const wantLook = distP < LOOK_RADIUS && rt.anim !== 'sleep' && !moving;
    const yaw = wantLook ? Math.max(-1.05, Math.min(1.05, wrapAngle(facePlayer - rt.facing))) : 0;
    rt.lookYaw = (rt.lookYaw ?? 0) + (yaw - (rt.lookYaw ?? 0)) * Math.min(1, dt * 6);
    rt.lookPitch = wantLook ? -0.06 : 0;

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
        geometry={hitGeo}
        material={hitMat()}
        visible={false}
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
  // A string of ids, so newly claimed villagers appear and nothing re-renders otherwise.
  const residents = useProgress(() =>
    villagersOnIsland(island)
      .filter((v) => isVillagerUnlocked(v.id))
      .map((v) => v.id)
      .sort()
      .join(',')
  );
  // Friends from other islands drop by more often as lifetime stars grow (stars only come from real tasks).
  const day = useVillagers((s) => s.dailyOfferDay);
  const visitors = useProgress((s) =>
    visitingFriends(CONTENT.villagers, isVillagerUnlocked, island, day ?? todayKey(), s.stars, isIslandUnlocked)
      .map((v) => v.id)
      .join(',')
  );
  const defs = useMemo(() => {
    const ids = [...residents.split(','), ...visitors.split(',')].filter(Boolean);
    return ids.map((id) => CONTENT.villagers.find((v) => v.id === id)).filter((v): v is VillagerDef => !!v);
  }, [residents, visitors]);
  const spots = useMemo(() => homeSpots(island, villagersOnIsland(island).length), [island]);

  useEffect(() => () => villagerRuntime.clear(), [island]);

  // Nobody wanders into the player's home: villagers stay out on the island. The companion comes along.
  if (indoors) return <Companion />;

  return (
    <group name="villagers">
      <Companion />
      <VillagerSense />
      {defs.map((def, i) => {
        const all = villagersOnIsland(island).map((v) => v.id).sort();
        // Residents keep their own spot; a visiting friend takes the next free one.
        const at = all.indexOf(def.id);
        const idx = at >= 0 ? at : all.length + i;
        const home = spots[idx % spots.length];
        return <VillagerAgent key={`${island}:${def.id}`} def={def} island={island} home={home} spots={spots} />;
      })}
    </group>
  );
}
