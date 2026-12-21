/**
 * Hero art for celebration cards (DOM, inline SVG, no assets):
 *  - IslandArt: the island blob drawn on the travel map (same shapes, from the island's palette), larger.
 *  - LandmarkArt: a front view of a landmark's primitive model, the way item icons are drawn.
 *  - BlossomCoinsArt: an opened Star Blossom spilling coins.
 *  - ShopArt: the market stall.
 * The travel map's blob and the item icon projection live inside other modules' private files, so these are
 * small local equivalents built from the same public content data.
 */
import { memo, useMemo } from 'react';
import { getIsland, getLandmark } from '../../content';
import type { IslandId, ModelSpec, Primitive } from '../../core/types';

export function IslandArt({ islandId, size = 132 }: { islandId: string; size?: number }) {
  let island;
  try {
    island = getIsland(islandId as IslandId);
  } catch {
    return null;
  }
  const p = island.palette;
  const wobble = (island.seed % 7) - 3;
  return (
    <svg className="cel-art cel-art--island" width={size} height={size * 0.8} viewBox="0 0 60 48" aria-hidden="true">
      <ellipse cx="30" cy="34" rx="29" ry="12" fill={p.water} opacity="0.6" />
      <ellipse cx="30" cy="35" rx="24" ry="8.5" fill="#ffffff" opacity="0.5" />
      <path d={`M6 32 C4 ${20 + wobble} 18 12 30 13 C44 ${12 - wobble} 57 20 54 32 C52 40 10 41 6 32z`} fill={p.sand} />
      <path d={`M11 29 C10 ${20 + wobble} 20 16 30 16 C41 ${15 - wobble} 50 22 48 29 C46 35 13 35 11 29z`} fill={p.grass} />
      <path d="M21.4 24v-4M36.6 22.5v-3.6" stroke="#8a6247" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="22" cy="19" r="5" fill={p.foliage[0]} />
      <circle cx="37" cy="18" r="4" fill={p.foliage[1] ?? p.foliage[0]} />
      <circle cx="31" cy="26" r="2.2" fill={p.accent} />
      <path d="M44 30.5h4.5l-1 2.2h-2.6z" fill={p.accent} />
      <path d="M46 30.5v-4l2.4 3z" fill="#fffaf0" />
    </svg>
  );
}

/* ---------------- model front view ---------------- */

type Shape =
  | { k: 'rect'; x: number; y: number; w: number; h: number; r: number; rot: number; cx: number; cy: number }
  | { k: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { k: 'poly'; pts: string };

interface Flat {
  shape: Shape;
  color: string;
  opacity: number;
  depth: number;
  box: [number, number, number, number];
}

function halfExtents(p: Primitive): [number, number, number] {
  const s = p.size;
  switch (p.shape) {
    case 'box':
    case 'roundedBox':
      return [(s[0] ?? 1) / 2, (s[1] ?? 1) / 2, (s[2] ?? 1) / 2];
    case 'cylinder': {
      const r = Math.max(s[0] ?? 0.5, s[1] ?? s[0] ?? 0.5);
      return [r, (s[2] ?? 1) / 2, r];
    }
    case 'cone':
      return [s[0] ?? 0.5, (s[1] ?? 1) / 2, s[0] ?? 0.5];
    case 'torus': {
      const R = (s[0] ?? 0.5) + (s[1] ?? 0.15);
      return [R, R, s[1] ?? 0.15];
    }
    case 'capsule': {
      const r = s[0] ?? 0.3;
      return [r, (s[1] ?? 0.6) / 2 + r, r];
    }
    default: {
      const r = s[0] ?? 0.5;
      return [r, r, r];
    }
  }
}

/** Orthographic front view (looking along −Z) of one primitive: its silhouette class and screen box. */
function flatten(p: Primitive): Flat {
  const [px, py, pz] = p.position ?? [0, 0, 0];
  const [rx, ry, rz] = p.rotation ?? [0, 0, 0];
  const [sx, sy, sz] = p.scale ?? [1, 1, 1];
  const h = halfExtents(p);
  const hx = h[0] * Math.abs(sx), hy = h[1] * Math.abs(sy), hz = h[2] * Math.abs(sz);
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
  // Rows of the XYZ Euler rotation matrix.
  const m = [c * e, -c * f, d, a * f + b * e * d, a * e - b * f * d, -b * c, b * f - a * e * d, b * e + a * f * d, a * c];
  const ex = Math.abs(m[0]) * hx + Math.abs(m[1]) * hy + Math.abs(m[2]) * hz;
  const ey = Math.abs(m[3]) * hx + Math.abs(m[4]) * hy + Math.abs(m[5]) * hz;
  const ez = Math.abs(m[6]) * hx + Math.abs(m[7]) * hy + Math.abs(m[8]) * hz;
  const cx = px, cy = -py;
  const upY = m[4];
  const flatSpin = Math.abs(rx) < 1e-3 && Math.abs(ry) < 1e-3;
  let shape: Shape;
  if (p.shape === 'box' || p.shape === 'roundedBox') {
    const r = Math.min(hx, hy) * (p.shape === 'roundedBox' ? 0.36 : 0.06);
    shape = flatSpin ? { k: 'rect', x: cx - hx, y: cy - hy, w: hx * 2, h: hy * 2, r, rot: (-rz * 180) / Math.PI, cx, cy } : { k: 'rect', x: cx - ex, y: cy - ey, w: ex * 2, h: ey * 2, r, rot: 0, cx, cy };
  } else if (p.shape === 'cylinder' && Math.abs(upY) > 0.7) {
    const top = (p.size[0] ?? 0.5) * Math.abs(sx), bot = (p.size[1] ?? p.size[0] ?? 0.5) * Math.abs(sx);
    const t = upY > 0 ? top : bot, bt = upY > 0 ? bot : top;
    shape = { k: 'poly', pts: `${cx - t},${cy - ey} ${cx + t},${cy - ey} ${cx + bt},${cy + ey} ${cx - bt},${cy + ey}` };
  } else if (p.shape === 'cone' && Math.abs(upY) > 0.6) {
    shape = { k: 'poly', pts: upY > 0 ? `${cx},${cy - ey} ${cx + ex},${cy + ey} ${cx - ex},${cy + ey}` : `${cx - ex},${cy - ey} ${cx + ex},${cy - ey} ${cx},${cy + ey}` };
  } else if (p.shape === 'capsule' || (p.shape === 'cylinder' && Math.abs(m[7]) <= 0.7)) {
    shape = { k: 'rect', x: cx - ex, y: cy - ey, w: ex * 2, h: ey * 2, r: Math.min(ex, ey) * (p.shape === 'capsule' ? 1 : 0.3), rot: 0, cx, cy };
  } else {
    shape = { k: 'ellipse', cx, cy, rx: ex, ry: ey };
  }
  return { shape, color: p.color, opacity: p.opacity ?? 1, depth: pz + ez * 0.25, box: [cx - ex, cy - ey, cx + ex, cy + ey] };
}

function darker(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(v * 0.72);
  return `#${((1 << 24) | (ch((n >> 16) & 255) << 16) | (ch((n >> 8) & 255) << 8) | ch(n & 255)).toString(16).slice(1)}`;
}

export const ModelArt = memo(function ModelArt({ spec, size = 120 }: { spec: ModelSpec; size?: number }) {
  const { parts, viewBox, stroke } = useMemo(() => {
    const flat = spec.parts.map(flatten).sort((p, q) => p.depth - q.depth);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of flat) {
      x0 = Math.min(x0, p.box[0]);
      y0 = Math.min(y0, p.box[1]);
      x1 = Math.max(x1, p.box[2]);
      y1 = Math.max(y1, p.box[3]);
    }
    if (!Number.isFinite(x0)) [x0, y0, x1, y1] = [-0.5, -0.5, 0.5, 0.5];
    const side = Math.max(x1 - x0, y1 - y0, 0.01) * 1.12;
    return { parts: flat, viewBox: `${(x0 + x1) / 2 - side / 2} ${(y0 + y1) / 2 - side / 2} ${side} ${side}`, stroke: side * 0.016 };
  }, [spec]);
  return (
    <svg className="cel-art cel-art--model" width={size} height={size} viewBox={viewBox} aria-hidden="true">
      {parts.map((p, i) => {
        const common = { fill: p.color, stroke: darker(p.color), strokeWidth: stroke, opacity: p.opacity, strokeLinejoin: 'round' as const };
        const s = p.shape;
        if (s.k === 'rect') return <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} transform={s.rot ? `rotate(${s.rot} ${s.cx} ${s.cy})` : undefined} {...common} />;
        if (s.k === 'ellipse') return <ellipse key={i} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} {...common} />;
        return <polygon key={i} points={s.pts} {...common} />;
      })}
    </svg>
  );
});

export function LandmarkArt({ landmarkId, size = 120 }: { landmarkId: string; size?: number }) {
  const lm = getLandmark(landmarkId);
  if (!lm || lm.model.parts.length === 0) return null;
  return (
    <span className="cel-art cel-art--landmark" style={{ width: size, height: size }}>
      <ModelArt spec={lm.model} size={size} />
    </span>
  );
}

/** An opened Star Blossom with coins tumbling out. */
export function BlossomCoinsArt({ size = 120 }: { size?: number }) {
  const petals = [0, 72, 144, 216, 288];
  return (
    <svg className="cel-art cel-art--blossom" width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <ellipse cx="60" cy="104" rx="40" ry="7" fill="#f3e2b8" />
      <path d="M60 104C58 90 60 80 60 70" stroke="#6fbf73" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M60 92c-12-2-18-9-19-16 9 0 17 5 19 16zM60 96c11-3 17-9 18-15-9 0-16 5-18 15z" fill="#8fd38a" />
      <g transform="translate(60 48)">
        {petals.map((a) => (
          <path key={a} transform={`rotate(${a})`} d="M0 0C-11-9-11-25 0-33 11-25 11-9 0 0z" fill="#ffd166" stroke="#f2b632" strokeWidth="2" strokeLinejoin="round" />
        ))}
        <circle r="9" fill="#fff6d6" stroke="#f2b632" strokeWidth="2" />
      </g>
      {[[24, 84, 9], [94, 80, 10], [40, 100, 8], [80, 100, 8], [100, 98, 7]].map(([x, y, r], i) => (
        <g key={i} className="cel-art__coin" style={{ animationDelay: `${180 + i * 90}ms` }}>
          <circle cx={x} cy={y} r={r} fill="#f2b632" stroke="#c98f1e" strokeWidth="1.6" />
          <circle cx={x} cy={y} r={r * 0.55} fill="none" stroke="#fff1b8" strokeWidth="1.4" />
        </g>
      ))}
    </svg>
  );
}

export function ShopArt({ size = 110 }: { size?: number }) {
  return (
    <svg className="cel-art cel-art--shop" width={size} height={size * 0.86} viewBox="0 0 110 94" aria-hidden="true">
      <ellipse cx="55" cy="86" rx="46" ry="7" fill="#bfe3a8" />
      <rect x="20" y="42" width="70" height="42" rx="5" fill="#fffaf0" stroke="#d9c7a6" strokeWidth="2.5" />
      <rect x="28" y="56" width="54" height="10" rx="3" fill="#f3d6a4" />
      {['#ff8fab', '#8fd3ff', '#ffd166', '#b5e48c'].map((c, i) => (
        <circle key={c} cx={35 + i * 13.5} cy="51" r="5" fill={c} />
      ))}
      <path d="M12 42l8-24h70l8 24z" fill="#f7a8c4" stroke="#e184a6" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M32 42l3-24M46 42l2-24M64 42l-2-24M78 42l-3-24" stroke="#fffaf0" strokeWidth="6" />
      <rect x="46" y="68" width="18" height="16" rx="3" fill="#8fd3c7" />
    </svg>
  );
}
