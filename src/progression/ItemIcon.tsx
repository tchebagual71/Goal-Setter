/** DOM item icon: a picture of the item's own model (an SVG front projection until it is drawn), the avatar's own picture of a garment or a tool glyph. */
import { memo, useId, type ReactNode } from 'react';
import { ItemThumb, ModelThumb } from '../avatar';
import type { ItemDef, ItemId, ModelSpec, OutfitPattern, Primitive, ToolKind } from '../core/types';
import { itemById, toolKindOfItem } from './content-source';
import { modelBounds, primitiveHalfExtents } from './mount';

/* ------------------------------------------------------------------ */
/* color helpers                                                       */
/* ------------------------------------------------------------------ */

function shade(hex: string, amt: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/* ------------------------------------------------------------------ */
/* model projection                                                    */
/* ------------------------------------------------------------------ */

type Mat3 = [number, number, number, number, number, number, number, number, number];

/** Rotation matrix for a three.js 'XYZ' Euler (row-major). */
function eulerMatrix(rx: number, ry: number, rz: number): Mat3 {
  const a = Math.cos(rx), b = Math.sin(rx);
  const c = Math.cos(ry), d = Math.sin(ry);
  const e = Math.cos(rz), f = Math.sin(rz);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  return [c * e, -c * f, d, af + be * d, ae - bf * d, -b * c, bf - ae * d, be + af * d, a * c];
}

export type IconShape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; rx: number; rotate: number; cx: number; cy: number }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { kind: 'poly'; points: [number, number][] }
  | { kind: 'ring'; cx: number; cy: number; r: number; width: number };

export interface ProjectedPart {
  shape: IconShape;
  color: string;
  opacity: number;
  depth: number;
  bounds: [number, number, number, number]; // minX, minY, maxX, maxY (svg space)
}

export function projectPrimitive(p: Primitive): ProjectedPart {
  const [px, py, pz] = p.position ?? [0, 0, 0];
  const [rx, ry, rz] = p.rotation ?? [0, 0, 0];
  const [sx, sy, sz] = p.scale ?? [1, 1, 1];
  const [hx0, hy0, hz0] = primitiveHalfExtents(p);
  const hx = hx0 * Math.abs(sx), hy = hy0 * Math.abs(sy), hz = hz0 * Math.abs(sz);
  const m = eulerMatrix(rx, ry, rz);
  const ex = Math.abs(m[0]) * hx + Math.abs(m[1]) * hy + Math.abs(m[2]) * hz;
  const ey = Math.abs(m[3]) * hx + Math.abs(m[4]) * hy + Math.abs(m[5]) * hz;
  const ez = Math.abs(m[6]) * hx + Math.abs(m[7]) * hy + Math.abs(m[8]) * hz;
  // SVG y grows downward.
  const cx = px, cy = -py;
  const up = { x: m[1], y: m[4], z: m[7] }; // local +Y in world
  const fwd = { x: m[2], y: m[5], z: m[8] }; // local +Z in world
  const onlyZ = Math.abs(rx) < 1e-3 && Math.abs(ry) < 1e-3;
  let shape: IconShape;
  switch (p.shape) {
    case 'box':
    case 'roundedBox': {
      const round = p.shape === 'roundedBox' ? Math.min(hx, hy) * 0.36 : Math.min(hx, hy) * 0.06;
      shape = onlyZ
        ? { kind: 'rect', x: cx - hx, y: cy - hy, w: hx * 2, h: hy * 2, rx: round, rotate: (-rz * 180) / Math.PI, cx, cy }
        : { kind: 'rect', x: cx - ex, y: cy - ey, w: ex * 2, h: ey * 2, rx: round, rotate: 0, cx, cy };
      break;
    }
    case 'cylinder': {
      if (Math.abs(up.y) > 0.7) {
        const sgn = up.y > 0 ? 1 : -1;
        const rTop = (p.size[0] ?? 0.5) * Math.abs(sx);
        const rBot = (p.size[1] ?? p.size[0] ?? 0.5) * Math.abs(sx);
        const topR = sgn > 0 ? rTop : rBot, botR = sgn > 0 ? rBot : rTop;
        shape = { kind: 'poly', points: [[cx - topR, cy - ey], [cx + topR, cy - ey], [cx + botR, cy + ey], [cx - botR, cy + ey]] };
      } else if (Math.abs(up.z) > 0.7) {
        shape = { kind: 'ellipse', cx, cy, rx: ex, ry: ey };
      } else {
        shape = { kind: 'rect', x: cx - ex, y: cy - ey, w: ex * 2, h: ey * 2, rx: Math.min(ex, ey) * 0.3, rotate: 0, cx, cy };
      }
      break;
    }
    case 'cone': {
      if (Math.abs(up.y) > 0.6) {
        shape = up.y > 0
          ? { kind: 'poly', points: [[cx, cy - ey], [cx + ex, cy + ey], [cx - ex, cy + ey]] }
          : { kind: 'poly', points: [[cx - ex, cy - ey], [cx + ex, cy - ey], [cx, cy + ey]] };
      } else if (Math.abs(up.x) > 0.6) {
        shape = up.x > 0
          ? { kind: 'poly', points: [[cx + ex, cy], [cx - ex, cy - ey], [cx - ex, cy + ey]] }
          : { kind: 'poly', points: [[cx - ex, cy], [cx + ex, cy - ey], [cx + ex, cy + ey]] };
      } else {
        shape = { kind: 'ellipse', cx, cy, rx: ex, ry: ey };
      }
      break;
    }
    case 'torus': {
      if (Math.abs(fwd.z) > 0.7) {
        const tube = (p.size[1] ?? 0.15) * Math.abs(sx);
        shape = { kind: 'ring', cx, cy, r: Math.max(ex, ey) - tube, width: tube * 2 };
      } else {
        shape = { kind: 'rect', x: cx - ex, y: cy - ey, w: ex * 2, h: ey * 2, rx: Math.min(ex, ey), rotate: 0, cx, cy };
      }
      break;
    }
    case 'capsule':
      shape = { kind: 'rect', x: cx - ex, y: cy - ey, w: ex * 2, h: ey * 2, rx: Math.min(ex, ey), rotate: 0, cx, cy };
      break;
    case 'icosahedron':
    case 'dodecahedron': {
      const n = p.shape === 'icosahedron' ? 6 : 5;
      const pts: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2 + rz;
        pts.push([cx + Math.cos(a) * ex, cy + Math.sin(a) * ey]);
      }
      shape = { kind: 'poly', points: pts };
      break;
    }
    default:
      shape = { kind: 'ellipse', cx, cy, rx: ex, ry: ey };
  }
  return { shape, color: p.color, opacity: p.opacity ?? 1, depth: pz + ez * 0.25, bounds: [cx - ex, cy - ey, cx + ex, cy + ey] };
}

/** Top view of a flat part (mats, discs): x stays right, +z points down the page. */
function projectFromAbove(p: Primitive): ProjectedPart {
  const [px, py, pz] = p.position ?? [0, 0, 0];
  const turn = p.rotation?.[1] ?? 0;
  const [sx, , sz] = p.scale ?? [1, 1, 1];
  const [hx0, , hz0] = primitiveHalfExtents(p);
  const hx = hx0 * Math.abs(sx), hz = hz0 * Math.abs(sz);
  const c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn));
  const ex = c * hx + s * hz, ez = s * hx + c * hz;
  const boxy = p.shape === 'box' || p.shape === 'roundedBox';
  const shape: IconShape = boxy
    ? { kind: 'rect', x: px - hx, y: pz - hz, w: hx * 2, h: hz * 2, rx: Math.min(hx, hz) * 0.08, rotate: (-turn * 180) / Math.PI, cx: px, cy: pz }
    : { kind: 'ellipse', cx: px, cy: pz, rx: ex, ry: ez };
  return { shape, color: p.color, opacity: p.opacity ?? 1, depth: py + (primitiveHalfExtents(p)[1] ?? 0), bounds: [px - ex, pz - ez, px + ex, pz + ez] };
}

export interface ProjectedModel {
  parts: ProjectedPart[];
  viewBox: string;
}

const projCache = new WeakMap<ModelSpec, ProjectedModel>();

export function projectModel(spec: ModelSpec): ProjectedModel {
  const hit = projCache.get(spec);
  if (hit) return hit;
  // Rugs and paths would be a thin line from the front: look at them from above.
  const flat = modelBounds(spec.parts).max[1] <= 0.12;
  const parts = spec.parts.map(flat ? projectFromAbove : projectPrimitive).sort((a, b) => a.depth - b.depth);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of parts) {
    minX = Math.min(minX, p.bounds[0]);
    minY = Math.min(minY, p.bounds[1]);
    maxX = Math.max(maxX, p.bounds[2]);
    maxY = Math.max(maxY, p.bounds[3]);
  }
  if (!Number.isFinite(minX)) {
    minX = -0.5; minY = -0.5; maxX = 0.5; maxY = 0.5;
  }
  const size = Math.max(maxX - minX, maxY - minY, 0.01) * 1.16;
  const mx = (minX + maxX) / 2, my = (minY + maxY) / 2;
  const out = { parts, viewBox: `${mx - size / 2} ${my - size / 2} ${size} ${size}` };
  projCache.set(spec, out);
  return out;
}

export function ModelSvg({ spec, size }: { spec: ModelSpec; size: number }) {
  const { parts, viewBox } = projectModel(spec);
  const vb = viewBox.split(' ').map(Number);
  const stroke = vb[2] * 0.022;
  return (
    <svg width={size} height={size} viewBox={viewBox} aria-hidden="true" className="pg-icon-svg">
      {parts.map((p, i) => {
        const common = { fill: p.color, stroke: shade(p.color, -0.28), strokeWidth: stroke, opacity: p.opacity, strokeLinejoin: 'round' as const };
        const s = p.shape;
        switch (s.kind) {
          case 'rect':
            return <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} transform={s.rotate ? `rotate(${s.rotate} ${s.cx} ${s.cy})` : undefined} {...common} />;
          case 'ellipse':
            return <ellipse key={i} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} {...common} />;
          case 'poly':
            return <polygon key={i} points={s.points.map((q) => q.join(',')).join(' ')} {...common} />;
          case 'ring':
            return <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill="none" stroke={p.color} strokeWidth={s.width} opacity={p.opacity} />;
          default:
            return null;
        }
      })}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* outfit silhouettes                                                  */
/* ------------------------------------------------------------------ */

function PatternFill({ id, pattern, base, accent }: { id: string; pattern: OutfitPattern; base: string; accent: string }) {
  if (pattern === 'plain') return null;
  let inner: ReactNode;
  switch (pattern) {
    case 'stripes':
      inner = <rect x="0" y="0" width="8" height="3" fill={accent} />;
      break;
    case 'dots':
      inner = <circle cx="4" cy="4" r="1.6" fill={accent} />;
      break;
    case 'checker':
      inner = (
        <>
          <rect x="0" y="0" width="4" height="4" fill={accent} />
          <rect x="4" y="4" width="4" height="4" fill={accent} />
        </>
      );
      break;
    case 'stars':
      inner = <path d="M4 1.2l.9 1.9 2 .3-1.5 1.4.4 2L4 5.8 2.2 6.8l.4-2L1.1 3.4l2-.3z" fill={accent} />;
      break;
    case 'hearts':
      inner = <path d="M4 6.4L1.6 4A1.3 1.3 0 014 2.4 1.3 1.3 0 016.4 4z" fill={accent} />;
      break;
    case 'flowers':
      inner = (
        <>
          <circle cx="4" cy="2.6" r="1.1" fill={accent} />
          <circle cx="2.6" cy="4.2" r="1.1" fill={accent} />
          <circle cx="5.4" cy="4.2" r="1.1" fill={accent} />
          <circle cx="4" cy="4" r="0.8" fill="#fff6c9" />
        </>
      );
      break;
    default:
      inner = null;
  }
  return (
    <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse">
      <rect width="8" height="8" fill={base} />
      {inner}
    </pattern>
  );
}

const OUTFIT_PATHS: Record<string, string> = {
  hat: 'M10 30c0-9 6-16 14-16s14 7 14 16zM5 30h38a3 3 0 010 6H5a3 3 0 010-6z',
  top: 'M17 8l-10 5-4 10 7 3 2-5v21h24V21l2 5 7-3-4-10-10-5c-1 3-4 5-7 5s-6-2-7-5z',
  bottom: 'M12 8h24l3 34h-11l-4-22-4 22H9z',
  skirt: 'M15 9h18l8 28H7z',
  shoes: 'M4 30c0-6 3-10 8-10l2 4h5c3 0 5 3 5 6v4H4zM24 30c0-6 3-10 8-10l2 4h5c3 0 5 3 5 6v4H24z',
  glasses: 'M6 22a6 6 0 1012 0 6 6 0 10-12 0zM30 22a6 6 0 1012 0 6 6 0 10-12 0zM18 21h12',
  scarf: 'M8 14h32v8H8zM28 22h8l-2 18h-8z',
  backpack: 'M14 12a10 6 0 0120 0v28H14zM18 26h12v8H18z',
  flower: 'M24 14a5 5 0 110 10 5 5 0 110-10zM14 20a5 5 0 1110 0M24 20a5 5 0 1110 0M16 30a5 5 0 118-6M32 30a5 5 0 10-8-6',
  bowtie: 'M8 16l14 8-14 8zM40 16l-14 8 14 8zM21 20h6v8h-6z',
  necklace: 'M10 10c2 14 26 14 28 0M24 24l4 6-4 6-4-6z',
  wings: 'M24 24C16 8 4 10 4 20s10 12 20 4zM24 24c8-16 20-14 20-4s-10 12-20 4z',
  cape: 'M14 8h20l8 34H6z',
  accessory: 'M24 8l6 16-6 16-6-16z'
};

function outfitPath(slot: string, style: string): string {
  if (slot === 'bottom' && style === 'skirt') return OUTFIT_PATHS.skirt;
  if (slot === 'accessory') return OUTFIT_PATHS[style] ?? OUTFIT_PATHS.accessory;
  return OUTFIT_PATHS[slot] ?? OUTFIT_PATHS.accessory;
}

function OutfitSvg({ outfit, size }: { outfit: NonNullable<ItemDef['outfit']>; size: number }) {
  const pid = `pg-pat-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const lineOnly = outfit.slot === 'accessory' && outfit.style === 'glasses';
  const fill = outfit.pattern !== 'plain' ? `url(#${pid})` : outfit.color;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="pg-icon-svg">
      <defs>
        <PatternFill id={pid} pattern={outfit.pattern} base={outfit.color} accent={outfit.accent} />
      </defs>
      <path
        d={outfitPath(outfit.slot, outfit.style)}
        fill={lineOnly ? 'none' : fill}
        stroke={lineOnly ? outfit.color : shade(outfit.color, -0.3)}
        strokeWidth={lineOnly ? 3 : 1.6}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {outfit.slot === 'hat' && <rect x="10" y="26" width="28" height="3" rx="1.5" fill={outfit.accent} />}
      {outfit.slot === 'top' && <path d="M17 8c1 3 4 5 7 5s6-2 7-5" fill="none" stroke={outfit.accent} strokeWidth="2.2" strokeLinecap="round" />}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* tool glyphs                                                         */
/* ------------------------------------------------------------------ */

const TOOL_GLYPHS: Record<ToolKind, (c: string, d: string) => ReactNode> = {
  net: (c, d) => (
    <>
      <path d="M8 42L24 26" stroke="#b07a4a" strokeWidth="4" strokeLinecap="round" />
      <circle cx="31" cy="17" r="11" fill="#ffffff" fillOpacity="0.6" stroke={c} strokeWidth="3.5" />
      <path d="M24 10l14 14M24 24l14-14M31 6v22M20 17h22" stroke={d} strokeWidth="1" opacity="0.5" />
    </>
  ),
  rod: (c, d) => (
    <>
      <path d="M8 42L36 8" stroke="#b07a4a" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M36 8c4 8 4 18 2 26" stroke={d} strokeWidth="1.2" fill="none" />
      <circle cx="38" cy="36" r="4" fill={c} stroke={d} strokeWidth="1.2" />
      <circle cx="14" cy="35" r="3.5" fill={c} />
    </>
  ),
  'watering-can': (c, d) => (
    <>
      <path d="M10 18h22v20a4 4 0 01-4 4H14a4 4 0 01-4-4z" fill={c} stroke={d} strokeWidth="1.5" />
      <path d="M32 24l10-10" stroke={c} strokeWidth="4" strokeLinecap="round" />
      <path d="M14 18c0-6 4-10 7-10s7 4 7 10" fill="none" stroke={d} strokeWidth="2.5" />
      <circle cx="43" cy="13" r="2.5" fill={d} />
    </>
  ),
  shovel: (c, d) => (
    <>
      <path d="M30 18L10 38" stroke="#b07a4a" strokeWidth="4" strokeLinecap="round" />
      <path d="M28 12l8-6 6 6-6 8-6 2z" fill={c} stroke={d} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M6 36l6 6" stroke={d} strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  camera: (c, d) => (
    <>
      <rect x="6" y="14" width="36" height="24" rx="5" fill={c} stroke={d} strokeWidth="1.5" />
      <rect x="16" y="9" width="12" height="7" rx="2" fill={d} />
      <circle cx="24" cy="26" r="8" fill="#ffffff" stroke={d} strokeWidth="2" />
      <circle cx="24" cy="26" r="4" fill={d} />
    </>
  ),
  umbrella: (c, d) => (
    <>
      <path d="M4 24a20 16 0 0140 0c-3-2-7-2-10 0-3-2-7-2-10 0-3-2-7-2-10 0-3-2-7-2-10 0z" fill={c} stroke={d} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M24 24v14a4 4 0 01-8 0" fill="none" stroke={d} strokeWidth="2.5" strokeLinecap="round" />
    </>
  )
};

export function ToolSvg({ kind, color, size }: { kind: ToolKind; color: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="pg-icon-svg">
      {TOOL_GLYPHS[kind](color, shade(color, -0.4))}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* public component                                                    */
/* ------------------------------------------------------------------ */

/** The real model, photographed; its flat outline stands in until the picture is ready or without WebGL. */
export function ModelIcon({ spec, size }: { spec: ModelSpec; size: number }) {
  return <ModelThumb model={spec} size={size} fallback={<ModelSvg spec={spec} size={size} />} />;
}

export interface ItemIconProps {
  itemId: ItemId;
  size?: number;
  /** Render as an undiscovered silhouette. */
  silhouette?: boolean;
}

export const ItemIcon = memo(function ItemIcon({ itemId, size = 48, silhouette = false }: ItemIconProps) {
  const item = itemById(itemId);
  let body: ReactNode;
  if (!item) {
    body = <span className="pg-icon-fallback" style={{ width: size * 0.7, height: size * 0.7, background: '#d8ccb8' }} />;
  } else if (item.outfit) {
    // The real garment, drawn by the avatar module; the flat outline stands in until it is ready or without WebGL.
    body = <ItemThumb itemId={item.id} size={size} fallback={<OutfitSvg outfit={item.outfit} size={size} />} />;
  } else if (item.tool || item.category === 'tool') {
    const kind = item.tool?.kind ?? toolKindOfItem(item.id) ?? 'net';
    body = <ToolSvg kind={kind} color={item.iconColor} size={size} />;
  } else if (item.model && item.model.parts.length > 0) {
    body = <ModelIcon spec={item.model} size={size} />;
  } else {
    body = <span className="pg-icon-fallback" style={{ width: size * 0.7, height: size * 0.7, background: item.iconColor }} />;
  }
  return (
    <span className={`pg-icon${silhouette ? ' pg-icon--silhouette' : ''}`} style={{ width: size, height: size }} aria-hidden="true">
      {body}
    </span>
  );
});
