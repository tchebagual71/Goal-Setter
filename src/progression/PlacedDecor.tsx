/** r3f: placed decor on the current island, plus the ghost preview and grid overlay while decorating. */
import type { ThreeEvent } from '@react-three/fiber';
import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { PrimitiveModel } from '../core/three/PrimitiveModel';
import { toonMaterial } from '../core/three/toon';
import type { IslandLayout, PlaceId, PlacedItem } from '../core/types';
import { useUI } from '../core/ui-store';
import { heightAt, useWorld } from '../world';
import { itemById } from './content-source';
import { useDecor } from './decor-store';
import { footprintCells, footprintCenter, type Rot } from './placement';
import { decorAreaOf, useProgress } from './store';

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

const PlacedModel = memo(function PlacedModel({ p, interactive }: { p: PlacedItem; interactive: boolean }) {
  const item = itemById(p.itemId);
  const pos = useMemo(() => {
    const fp = item?.model?.footprint ?? [1, 1];
    const c = footprintCenter(fp, p.x, p.z, p.rot);
    return [c.x, groundY(p.islandId, c.x, c.z), c.z] as [number, number, number];
  }, [item, p.x, p.z, p.rot, p.islandId]);
  if (!item?.model) return null;
  const onClick = interactive
    ? (e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        useDecor.getState().startMoving(p.uid);
      }
    : undefined;
  return (
    <group position={pos} rotation={[0, (p.rot * Math.PI) / 2, 0]} onClick={onClick}>
      <PrimitiveModel spec={item.model} />
    </group>
  );
});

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
  // Re-read when unlocks change: a room upgrade grows the home's grid.
  const claimed = useProgress((s) => s.claimedUnlocks);
  const geo = useMemo(() => buildGridGeometry(islandId, decorAreaOf(islandId)), [islandId, claimed]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={toonMaterial('#ffffff', { opacity: 0.45, side: THREE.DoubleSide })} renderOrder={2} />;
}

function Ghost() {
  const mode = useDecor((s) => s.mode);
  const itemId = useDecor((s) => s.itemId);
  const islandId = useDecor((s) => s.islandId);
  const x = useDecor((s) => s.x);
  const z = useDecor((s) => s.z);
  const rot = useDecor((s) => s.rot);
  const valid = useDecor((s) => s.valid);
  const item = itemId ? itemById(itemId) : undefined;
  if (!mode || !item?.model || !islandId) return null;
  const fp = item.model.footprint;
  const c = footprintCenter(fp, x, z, rot as Rot);
  const cells = footprintCells(fp, x, z, rot as Rot);
  const mat = toonMaterial(valid ? '#7be07b' : '#f27b7b', { opacity: 0.55 });
  return (
    <group>
      {cells.map((cell) => (
        <mesh key={`${cell.x},${cell.z}`} geometry={cellGeometry()} material={mat} position={[cell.x, groundY(islandId, cell.x, cell.z) + 0.06, cell.z]} renderOrder={3} />
      ))}
      <group position={[c.x, groundY(islandId, c.x, c.z) + 0.05, c.z]} rotation={[0, (rot * Math.PI) / 2, 0]}>
        <PrimitiveModel spec={item.model} ghost />
      </group>
    </group>
  );
}

export function PlacedDecor() {
  const island = useWorld((s): PlaceId => (s.location === 'home' ? 'home' : s.currentIsland));
  const placed = useProgress((s) => s.placed);
  const decorating = useUI((s) => s.decorating);
  const movingUid = useDecor((s) => (s.mode === 'moving' ? s.uid : null));
  const mine = useMemo(() => placed.filter((p) => p.islandId === island), [placed, island]);
  return (
    <group name="placed-decor">
      {mine.map((p) => (p.uid === movingUid ? null : <PlacedModel key={p.uid} p={p} interactive={decorating} />))}
      {decorating && <DecorGrid islandId={island} />}
      {decorating && <Ghost />}
    </group>
  );
}
