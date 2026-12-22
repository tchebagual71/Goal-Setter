/** r3f: placed decor on the current island, plus the ghost preview and grid overlay while decorating. */
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getSettings } from '../core/settings';
import { frameActivity } from '../core/three/FrameGovernor';
import { blobGeometry, noRaycast, shadowMaterial } from '../core/three/decals';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergedModel } from '../core/three/PrimitiveModel';
import { toonMaterial } from '../core/three/toon';
import type { BuiltLandmark, IslandLayout, ItemDef, ModelSpec, PlaceId } from '../core/types';
import { useUI } from '../core/ui-store';
import { heightAt, useWorld } from '../world';
import { itemById, landmarkById } from './content-source';
import { useDecor } from './decor-store';
import { hungModel, mountIn, pieceInfo } from './mount';
import { cellKey, footprintCells, footprintCenter, type PlacedPiece, type Rot } from './placement';
import { decorAreaOf, homeRoomLevel, LANDMARK_SCALE, landmarkPosition, ridersOf, surfaceAt, useProgress, wallPieceOf } from './store';
import { ROW_Y, TALL_Y, wallPose, type WallRow } from './walls';

/** Ground height under a placement: island terrain, or the home's flat floor. */
function groundY(place: PlaceId, x: number, z: number): number {
  return place === 'home' ? 0 : heightAt(place, x, z);
}

let cellGeo: THREE.PlaneGeometry | null = null;
function cellGeometry(): THREE.PlaneGeometry {
  if (!cellGeo) {
    cellGeo = new THREE.PlaneGeometry(0.92, 0.92);
    cellGeo.rotateX(-Math.PI / 2);
  }
  return cellGeo;
}

/** Rugs float a hair above the floor (window light patches, the door mat), and shadows sit just above rugs. */
const RUG_LIFT = 0.012;
const SHADOW_Y = 0.035;
const SHADOW_ON_RUG_Y = 0.075;

interface Pose {
  spec: ModelSpec;
  position: [number, number, number];
  rotation: number;
  scale: [number, number, number];
}

/** Where and how a piece is drawn: on the ground, on a tabletop, flat as a rug, or hanging on a wall. */
function poseOf(p: Pick<PlacedPiece, 'uid' | 'itemId' | 'islandId' | 'x' | 'z' | 'rot'> & { row?: WallRow }, item: ItemDef & { model: ModelSpec }, ignore?: ReadonlySet<string>, roomLevel = homeRoomLevel()): Pose {
  const rotation = (p.rot * Math.PI) / 2;
  const mount = mountIn(item, p.islandId);
  if (mount === 'wall') {
    const at = wallPose(wallPieceOf(p), roomLevel);
    const hung = hungModel(item);
    const [ox, oy, oz] = hung.offset;
    const c = Math.cos(rotation), s = Math.sin(rotation);
    return { spec: hung.spec, position: [at.x + ox * c + oz * s, at.y + oy, at.z - ox * s + oz * c], rotation, scale: hung.scale };
  }
  const c = footprintCenter(item.model.footprint, p.x, p.z, p.rot);
  let y = groundY(p.islandId, c.x, c.z);
  if (mount === 'rug') y += RUG_LIFT;
  else if (mount === 'small') y += surfaceAt(p.islandId, p.x, p.z, ignore)?.top ?? 0;
  return { spec: item.model, position: [c.x, y, c.z], rotation, scale: [1, 1, 1] };
}

function modelled(itemId: string): (ItemDef & { model: ModelSpec }) | null {
  const item = itemById(itemId);
  return item?.model ? (item as ItemDef & { model: ModelSpec }) : null;
}

/** One piece on its own, used only while decorating so it can be tapped and picked up. */
const PlacedModel = memo(function PlacedModel({ p }: { p: PlacedPiece; y: number }) {
  const item = modelled(p.itemId);
  // A room upgrade moves the walls; `y` (a prop) changes when the table underneath comes or goes. Either re-renders
  // this piece, and the pose is cheap enough to work out each time.
  const roomLevel = useProgress(() => homeRoomLevel());
  const pose = item ? poseOf(p, item, undefined, roomLevel) : null;
  if (!pose) return null;
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const d = useDecor.getState();
    // With a ghost in hand, a tap on furniture is a tap on that spot (so small things can go on tables).
    if (d.mode) return;
    e.stopPropagation();
    d.startMoving(p.uid);
  };
  return (
    <group position={pose.position} rotation={[0, pose.rotation, 0]} scale={pose.scale} onClick={onClick}>
      {mergedModel(pose.spec).batches.map((b, i) => (
        <mesh key={i} geometry={b.geo} material={b.mat} />
      ))}
    </group>
  );
});

const _pose = new THREE.Matrix4();

/**
 * Everything placed here, baked into one mesh per material (all plain parts share one): a full room costs a few
 * draw calls however many pieces it holds. Rebuilt only when the placements change outside decorate mode.
 */
function bakeRoom(items: readonly PlacedPiece[], roomLevel: ReturnType<typeof homeRoomLevel>): { geo: THREE.BufferGeometry; mat: THREE.Material }[] {
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const p of items) {
    const item = modelled(p.itemId);
    if (!item) continue;
    const pose = poseOf(p, item, undefined, roomLevel);
    _pose.compose(_p.set(...pose.position), _q.setFromAxisAngle(_up, pose.rotation), _s.set(...pose.scale));
    for (const b of mergedModel(pose.spec).batches) {
      const g = b.geo.clone().applyMatrix4(_pose);
      const list = groups.get(b.mat);
      if (list) list.push(g);
      else groups.set(b.mat, [g]);
    }
  }
  return [...groups].map(([mat, parts]) => {
    const geo = mergeGeometries(parts, false);
    for (const g of parts) g.dispose();
    geo.computeBoundingSphere();
    return { geo, mat };
  });
}

function BakedPieces({ items }: { items: readonly PlacedPiece[] }) {
  // A room upgrade moves the walls (and what hangs on them).
  const roomLevel = useProgress(() => homeRoomLevel());
  const meshes = useMemo(() => bakeRoom(items, roomLevel), [items, roomLevel]);
  useEffect(() => () => meshes.forEach((m) => m.geo.dispose()), [meshes]);
  return (
    <>
      {meshes.map((m) => (
        <mesh key={m.mat.uuid} geometry={m.geo} material={m.mat} />
      ))}
    </>
  );
}

/** One merged mesh of thin flat strips along the decor-area cell edges, following the terrain. */
function buildGridGeometry(islandId: PlaceId, area: IslandLayout['decorArea']): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const half = 0.025;
  const lift = 0.04;
  const quad = (ax: number, az: number, bx: number, bz: number) => {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * half, nz = (dx / len) * half;
    const base = positions.length / 3;
    const ya = groundY(islandId, ax, az) + lift;
    const yb = groundY(islandId, bx, bz) + lift;
    positions.push(ax + nx, ya, az + nz, ax - nx, ya, az - nz, bx - nx, yb, bz - nz, bx + nx, yb, bz + nz);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const x0 = area.minX - 0.5, x1 = area.maxX + 0.5, z0 = area.minZ - 0.5, z1 = area.maxZ + 0.5;
  for (let x = x0; x <= x1 + 1e-6; x++) for (let z = z0; z < z1 - 1e-6; z++) quad(x, z, x, z + 1);
  for (let z = z0; z <= z1 + 1e-6; z++) for (let x = x0; x < x1 - 1e-6; x++) quad(x, z, x + 1, z);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function DecorGrid({ islandId }: { islandId: PlaceId }) {
  // A room upgrade grows the home's grid.
  const roomLevel = useProgress(() => homeRoomLevel());
  const geo = useMemo(() => buildGridGeometry(islandId, decorAreaOf(islandId, roomLevel)), [islandId, roomLevel]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={toonMaterial('#ffffff', { opacity: 0.45, side: THREE.DoubleSide })} renderOrder={2} />;
}

const OK = '#7be07b';
const NO = '#f27b7b';

function Ghost() {
  const mode = useDecor((s) => s.mode);
  const itemId = useDecor((s) => s.itemId);
  const uid = useDecor((s) => s.uid);
  const islandId = useDecor((s) => s.islandId);
  const x = useDecor((s) => s.x);
  const z = useDecor((s) => s.z);
  const rot = useDecor((s) => s.rot);
  const row = useDecor((s) => s.row);
  const valid = useDecor((s) => s.valid);
  const placed = useProgress((s) => s.placed);
  const riders = useMemo(() => {
    const host = mode === 'moving' ? placed.find((p) => p.uid === uid) : undefined;
    return host ? { host, list: ridersOf(host) } : null;
  }, [mode, uid, placed]);
  const item = itemId ? modelled(itemId) : null;
  if (!mode || !item || !islandId) return null;
  const at = { uid: uid ?? '', itemId: item.id, islandId, x, z, rot: rot as Rot, row };
  const pose = poseOf(at, item, uid ? new Set([uid]) : undefined);
  const cells = footprintCells(item.model.footprint, x, z, rot as Rot);
  const cellMat = toonMaterial(valid ? OK : NO, { opacity: 0.55 });
  const body = toonMaterial(valid ? '#c9f7d4' : '#ffb3ab', { opacity: 0.62 });
  const mount = mountIn(item, islandId);
  const wall = mount === 'wall';
  const tall = wall && pieceInfo(item).tall;
  return (
    <group>
      {wall ? (
        // The slot itself, painted on the wall behind the piece.
        <mesh
          material={cellMat}
          position={(() => {
            const w = wallPose(wallPieceOf(at), homeRoomLevel());
            const out = 0.03;
            return [w.x + Math.sin(pose.rotation) * out, tall ? TALL_Y : ROW_Y[row], w.z + Math.cos(pose.rotation) * out] as [number, number, number];
          })()}
          rotation={[0, pose.rotation, 0]}
          renderOrder={3}
        >
          <boxGeometry args={[item.model.footprint[0] - 0.08, tall ? 1.1 : 0.56, 0.02]} />
        </mesh>
      ) : (
        cells.map((cell) => (
          <mesh key={`${cell.x},${cell.z}`} geometry={cellGeometry()} material={cellMat} position={[cell.x, groundY(islandId, cell.x, cell.z) + 0.085, cell.z]} renderOrder={3} />
        ))
      )}
      <group position={[pose.position[0], pose.position[1] + (wall ? 0 : 0.05), pose.position[2]]} rotation={[0, pose.rotation, 0]} scale={pose.scale}>
        <mesh geometry={mergedModel(pose.spec).all} material={body} />
        {riders?.list.map((r) => {
          const rider = modelled(r.itemId);
          if (!rider) return null;
          // Shown where it will stand: its offset from the table, in the table's own frame.
          const c = footprintCenter(item.model.footprint, riders.host.x, riders.host.z, riders.host.rot);
          const a = (-riders.host.rot * Math.PI) / 2;
          const dx = r.x - c.x, dz = r.z - c.z;
          return (
            <mesh
              key={r.uid}
              geometry={mergedModel(rider.model).all}
              material={body}
              position={[dx * Math.cos(a) + dz * Math.sin(a), pieceInfo(item).top ?? 0, -dx * Math.sin(a) + dz * Math.cos(a)]}
              rotation={[0, ((r.rot - riders.host.rot) * Math.PI) / 2, 0]}
            />
          );
        })}
      </group>
    </group>
  );
}

/**
 * Keeps the ghost in view. The world's camera follows the player, so a wall (or a far corner) can be off a phone's
 * screen; after the camera has been placed for the frame this slides it just far enough to bring the ghost into the
 * part of the view above the toolbar, and eases back when the session ends.
 */
function GhostCamera() {
  const shift = useRef({ x: 0, z: 0 });
  const dir = useRef(new THREE.Vector3());
  useFrame(({ camera }, rawDt) => {
    const d = useDecor.getState();
    const at = shift.current;
    let tx = 0;
    let tz = 0;
    const item = d.mode && d.itemId ? modelled(d.itemId) : null;
    if (item && d.islandId && camera instanceof THREE.PerspectiveCamera) {
      const wall = mountIn(item, d.islandId) === 'wall';
      const c = footprintCenter(item.model.footprint, d.x, d.z, d.rot);
      const ground = wall ? 0 : groundY(d.islandId, c.x, c.z);
      camera.getWorldDirection(dir.current);
      const v = dir.current;
      const down = Math.max(0.2, -v.y);
      const reach = (camera.position.y - ground) / down;
      // The ground point in the middle of the view, and how much ground the view covers around it.
      const midX = camera.position.x + v.x * reach;
      const midZ = camera.position.z + v.z * reach;
      const half = reach * Math.tan((camera.fov * Math.PI) / 360);
      const halfX = half * camera.aspect;
      const halfZ = half / down;
      // A raised point appears further up the screen.
      const gz = c.z - (wall ? ROW_Y[d.row] : 0.4) * (Math.abs(v.z) / down);
      const keep = (v0: number, lo: number, hi: number) => v0 - Math.min(hi, Math.max(lo, v0));
      tx = keep(c.x - midX, -halfX * 0.62, halfX * 0.62);
      tz = keep(gz - midZ, -halfZ * 0.62, halfZ * 0.02);
    }
    const k = 1 - Math.exp(-(getSettings().reducedMotion ? 40 : 6) * Math.min(rawDt, 0.05));
    at.x += (tx - at.x) * k;
    at.z += (tz - at.z) * k;
    if (Math.abs(at.x) + Math.abs(at.z) < 0.004 && tx === 0 && tz === 0) {
      at.x = 0;
      at.z = 0;
      return;
    }
    camera.position.x += at.x;
    camera.position.z += at.z;
    if (Math.abs(tx - at.x) + Math.abs(tz - at.z) > 0.004) frameActivity.cameraMoving = true;
  });
  return null;
}

/* ---------------- contact shadows ---------------- */

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

/**
 * Soft blob shadows under every placed item and built landmark of this place: one InstancedMesh, one draw call.
 * Both stand on flattened ground (garden, landmark slots, the home floor), so a flat scaled blob is enough.
 * Matrices are written when the lists change, never per frame.
 */
function GroundShadows({ place, items, landmarks, hiddenUid }: { place: PlaceId; items: PlacedPiece[]; landmarks: BuiltLandmark[]; hiddenUid: string | null }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const total = items.length + landmarks.length;
  // Capacity grows in steps so adding one item rarely rebuilds the mesh.
  const capacity = Math.max(16, Math.ceil(total / 16) * 16);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    let n = 0;
    const put = (x: number, y: number, z: number, rx: number, rz: number) => {
      _m.compose(_p.set(x, y, z), _q.identity(), _s.set(rx, 1, rz));
      mesh.setMatrixAt(n++, _m);
    };
    const rugCells = new Set(items.filter((p) => mountIn(itemById(p.itemId), place) === 'rug').flatMap((p) => footprintCells(itemById(p.itemId)?.model?.footprint ?? [1, 1], p.x, p.z, p.rot).map((c) => cellKey(c.x, c.z))));
    for (const p of items) {
      const item = itemById(p.itemId);
      const fp = item?.model?.footprint;
      if (!fp || p.uid === hiddenUid) continue;
      const mount = mountIn(item, place);
      // Flat and hanging pieces cast no blob, and neither does something standing on a table.
      if (mount === 'rug' || mount === 'wall' || (mount === 'small' && surfaceAt(place, p.x, p.z))) continue;
      const onRug = footprintCells(fp, p.x, p.z, p.rot).some((c) => rugCells.has(cellKey(c.x, c.z)));
      const lift = onRug ? SHADOW_ON_RUG_Y : SHADOW_Y;
      const k = mount === 'small' ? 0.6 : 1.12;
      const c = footprintCenter(fp, p.x, p.z, p.rot);
      const turned = p.rot % 2 === 1;
      put(c.x, groundY(place, c.x, c.z) + lift, c.z, ((turned ? fp[1] : fp[0]) / 2) * k, ((turned ? fp[0] : fp[1]) / 2) * k);
    }
    for (const lm of landmarks) {
      const fp = landmarkById(lm.landmarkId)?.model.footprint ?? [2, 2];
      const pos = landmarkPosition(lm);
      const r = (Math.max(fp[0], fp[1]) * LANDMARK_SCALE) / 2;
      put(pos.x, groundY(place, pos.x, pos.z) + 0.04, pos.z, r * 1.12, r * 1.02);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [place, items, landmarks, hiddenUid, capacity]);
  if (total === 0) return null;
  return <instancedMesh key={capacity} ref={ref} args={[blobGeometry(), shadowMaterial(), capacity]} renderOrder={2} name="decor-shadows" raycast={noRaycast} />;
}

export function PlacedDecor() {
  const island = useWorld((s): PlaceId => (s.location === 'home' ? 'home' : s.currentIsland));
  const placed = useProgress((s) => s.placed);
  const decorating = useUI((s) => s.decorating);
  const movingUid = useDecor((s) => (s.mode === 'moving' ? s.uid : null));
  const mine = useMemo(() => placed.filter((p) => p.islandId === island), [placed, island]);
  // Small things on a table being moved travel with its ghost.
  const riding = useMemo(() => {
    const host = movingUid ? placed.find((p) => p.uid === movingUid) : undefined;
    return new Set(host ? ridersOf(host).map((p) => p.uid) : []);
  }, [movingUid, placed]);
  const allLandmarks = useProgress((s) => s.landmarks);
  const landmarks = useMemo(() => (island === 'home' ? [] : allLandmarks.filter((l) => l.islandId === island)), [allLandmarks, island]);
  return (
    <group name="placed-decor">
      <GroundShadows place={island} items={mine} landmarks={landmarks} hiddenUid={movingUid} />
      {decorating
        ? mine.map((p) => (p.uid === movingUid || riding.has(p.uid) ? null : <PlacedModel key={p.uid} p={p} y={surfaceAt(island, p.x, p.z)?.top ?? 0} />))
        : mine.length > 0 && <BakedPieces items={mine} />}
      {decorating && <DecorGrid islandId={island} />}
      {decorating && <Ghost />}
      <GhostCamera />
    </group>
  );
}
