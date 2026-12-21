/** DOM SVG portrait of a villager's face, drawn per species from their colors. */
import { memo, type ReactNode } from 'react';
import type { Species, VillagerDef, VillagerId } from '../core/types';
import { findVillager } from './env';

const DARK = '#4a3a33';
const PINK = '#f6a7b8';
const BEAK = '#f4a640';
const WHITE = '#fffaf2';

interface FaceColors {
  body: string;
  accent: string;
  eyes: string;
}

/** Back layer (behind the head): ears, antlers, horns. */
function backLayer(species: Species, c: FaceColors): ReactNode {
  switch (species) {
    case 'cat':
      return (
        <>
          <path d="M14 30 L18 6 L36 22 Z" fill={c.body} />
          <path d="M86 30 L82 6 L64 22 Z" fill={c.body} />
          <path d="M19 25 L21 13 L30 21 Z" fill={PINK} />
          <path d="M81 25 L79 13 L70 21 Z" fill={PINK} />
        </>
      );
    case 'fox':
      return (
        <>
          <path d="M12 34 L14 2 L40 22 Z" fill={c.body} />
          <path d="M88 34 L86 2 L60 22 Z" fill={c.body} />
          <path d="M14 14 L14 2 L24 10 Z" fill={DARK} />
          <path d="M86 14 L86 2 L76 10 Z" fill={DARK} />
        </>
      );
    case 'raccoon':
      return (
        <>
          <path d="M16 30 L20 10 L36 22 Z" fill={c.body} />
          <path d="M84 30 L80 10 L64 22 Z" fill={c.body} />
          <path d="M21 25 L22 16 L30 22 Z" fill={DARK} />
          <path d="M79 25 L78 16 L70 22 Z" fill={DARK} />
        </>
      );
    case 'dog':
      return null;
    case 'bunny':
      return (
        <>
          <ellipse cx="36" cy="14" rx="8" ry="20" fill={c.body} transform="rotate(-8 36 14)" />
          <ellipse cx="64" cy="14" rx="8" ry="20" fill={c.body} transform="rotate(8 64 14)" />
          <ellipse cx="36" cy="15" rx="4" ry="14" fill={PINK} transform="rotate(-8 36 15)" />
          <ellipse cx="64" cy="15" rx="4" ry="14" fill={PINK} transform="rotate(8 64 15)" />
        </>
      );
    case 'bear':
      return (
        <>
          <circle cx="22" cy="24" r="11" fill={c.body} />
          <circle cx="78" cy="24" r="11" fill={c.body} />
          <circle cx="22" cy="24" r="6" fill={c.accent} />
          <circle cx="78" cy="24" r="6" fill={c.accent} />
        </>
      );
    case 'hamster':
      return (
        <>
          <circle cx="24" cy="24" r="8" fill={c.body} />
          <circle cx="76" cy="24" r="8" fill={c.body} />
          <circle cx="24" cy="24" r="4.5" fill={PINK} />
          <circle cx="76" cy="24" r="4.5" fill={PINK} />
        </>
      );
    case 'mouse':
      return (
        <>
          <circle cx="18" cy="22" r="16" fill={c.body} />
          <circle cx="82" cy="22" r="16" fill={c.body} />
          <circle cx="18" cy="22" r="10" fill={PINK} />
          <circle cx="82" cy="22" r="10" fill={PINK} />
        </>
      );
    case 'koala':
      return (
        <>
          <circle cx="12" cy="40" r="16" fill={c.body} />
          <circle cx="88" cy="40" r="16" fill={c.body} />
          <circle cx="12" cy="40" r="10" fill={c.accent} />
          <circle cx="88" cy="40" r="10" fill={c.accent} />
        </>
      );
    case 'deer':
      return (
        <>
          <path d="M38 22 L30 2 M33 10 L22 6 M30 2 L26 -2" stroke="#b58958" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M62 22 L70 2 M67 10 L78 6 M70 2 L74 -2" stroke="#b58958" strokeWidth="4" strokeLinecap="round" fill="none" />
          <ellipse cx="10" cy="40" rx="12" ry="5" fill={c.body} transform="rotate(20 10 40)" />
          <ellipse cx="90" cy="40" rx="12" ry="5" fill={c.body} transform="rotate(-20 90 40)" />
        </>
      );
    case 'owl':
      return (
        <>
          <path d="M14 28 L12 8 L30 20 Z" fill={c.body} />
          <path d="M86 28 L88 8 L70 20 Z" fill={c.body} />
        </>
      );
    case 'pig':
      return (
        <>
          <path d="M18 30 L20 10 L36 22 Z" fill={c.body} />
          <path d="M82 30 L80 10 L64 22 Z" fill={c.body} />
        </>
      );
    case 'sheep':
      return (
        <>
          <ellipse cx="8" cy="46" rx="12" ry="5" fill={c.body} transform="rotate(20 8 46)" />
          <ellipse cx="92" cy="46" rx="12" ry="5" fill={c.body} transform="rotate(-20 92 46)" />
        </>
      );
    case 'duck':
      return <path d="M50 14 Q46 4 52 2 Q50 8 56 10 Z" fill={c.body} />;
    default:
      return null;
  }
}

/** Front layer (on the face): muzzles, beaks, masks, cheeks. */
function frontLayer(species: Species, c: FaceColors): ReactNode {
  switch (species) {
    case 'dog':
      return (
        <>
          <ellipse cx="14" cy="50" rx="9" ry="18" fill={c.accent} transform="rotate(14 14 50)" />
          <ellipse cx="86" cy="50" rx="9" ry="18" fill={c.accent} transform="rotate(-14 86 50)" />
          <ellipse cx="50" cy="66" rx="15" ry="11" fill={c.accent} />
          <ellipse cx="50" cy="61" rx="5" ry="3.5" fill={DARK} />
        </>
      );
    case 'cat':
    case 'bunny':
    case 'mouse':
    case 'hamster':
      return (
        <>
          {species === 'hamster' && (
            <>
              <circle cx="27" cy="66" r="11" fill={c.accent} />
              <circle cx="73" cy="66" r="11" fill={c.accent} />
            </>
          )}
          <ellipse cx="50" cy="66" rx="11" ry="7" fill={c.accent} />
          <ellipse cx="50" cy="62" rx="3.2" ry="2.4" fill={PINK} />
          {species === 'cat' && <path d="M20 62 L8 60 M20 66 L8 68 M80 62 L92 60 M80 66 L92 68" stroke={DARK} strokeWidth="1.3" strokeLinecap="round" />}
        </>
      );
    case 'bear':
    case 'deer':
      return (
        <>
          <ellipse cx="50" cy="66" rx="14" ry="10" fill={c.accent} />
          <ellipse cx="50" cy="61" rx="5" ry="3.5" fill={DARK} />
        </>
      );
    case 'fox':
      return (
        <>
          <path d="M18 56 Q50 92 82 56 Q66 66 50 64 Q34 66 18 56 Z" fill={c.accent} />
          <ellipse cx="50" cy="63" rx="4" ry="3" fill={DARK} />
        </>
      );
    case 'raccoon':
      return (
        <>
          <path d="M14 44 Q32 36 50 46 Q68 36 86 44 Q86 58 68 56 Q50 52 32 56 Q14 58 14 44 Z" fill={DARK} />
          <ellipse cx="50" cy="66" rx="12" ry="8" fill={c.accent} />
          <ellipse cx="50" cy="62" rx="4" ry="3" fill={DARK} />
        </>
      );
    case 'frog':
      return (
        <>
          <path d="M34 66 Q50 76 66 66" stroke={DARK} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </>
      );
    case 'duck':
      return <ellipse cx="50" cy="66" rx="16" ry="7" fill={BEAK} />;
    case 'owl':
      return (
        <>
          <circle cx="35" cy="48" r="13" fill={c.accent} />
          <circle cx="65" cy="48" r="13" fill={c.accent} />
          <path d="M45 58 L55 58 L50 68 Z" fill={BEAK} />
        </>
      );
    case 'sheep':
      return (
        <>
          <circle cx="30" cy="22" r="11" fill={c.accent} />
          <circle cx="50" cy="16" r="12" fill={c.accent} />
          <circle cx="70" cy="22" r="11" fill={c.accent} />
          <circle cx="20" cy="32" r="8" fill={c.accent} />
          <circle cx="80" cy="32" r="8" fill={c.accent} />
          <ellipse cx="50" cy="63" rx="3.2" ry="2.4" fill={PINK} />
        </>
      );
    case 'penguin':
      return (
        <>
          <path d="M20 48 Q20 30 38 34 Q50 40 62 34 Q80 30 80 48 Q80 80 50 82 Q20 80 20 48 Z" fill={c.accent} />
          <path d="M44 62 L56 62 L50 70 Z" fill={BEAK} />
        </>
      );
    case 'koala':
      return <ellipse cx="50" cy="60" rx="7" ry="10" fill={DARK} />;
    case 'pig':
      return (
        <>
          <ellipse cx="50" cy="64" rx="12" ry="9" fill={c.accent} />
          <ellipse cx="45.5" cy="64" rx="2" ry="3" fill={DARK} />
          <ellipse cx="54.5" cy="64" rx="2" ry="3" fill={DARK} />
        </>
      );
    default:
      return null;
  }
}

function eyesFor(species: Species): { y: number; dx: number; r: number } {
  switch (species) {
    case 'frog':
      return { y: 30, dx: 18, r: 5.5 };
    case 'owl':
      return { y: 48, dx: 15, r: 6.5 };
    case 'koala':
      return { y: 48, dx: 18, r: 4.2 };
    default:
      return { y: 50, dx: 15, r: 5 };
  }
}

export interface VillagerFaceProps {
  def: Pick<VillagerDef, 'species' | 'colors' | 'name'> & Partial<Pick<VillagerDef, 'outfit'>>;
  size?: number;
  /** Decorative portraits are hidden from assistive tech (default true). */
  decorative?: boolean;
}

export const VillagerFace = memo(function VillagerFace({ def, size = 48, decorative = true }: VillagerFaceProps) {
  const c: FaceColors = def.colors;
  const e = eyesFor(def.species);
  const blush = def.species !== 'owl' && def.species !== 'raccoon';
  return (
    <svg
      width={size}
      height={size}
      viewBox="-4 -6 108 108"
      className="vl-portrait"
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : def.name}
    >
      {backLayer(def.species, c)}
      {def.species === 'frog' && (
        <>
          <circle cx="32" cy="30" r="13" fill={c.body} />
          <circle cx="68" cy="30" r="13" fill={c.body} />
        </>
      )}
      <ellipse cx="50" cy="56" rx={def.species === 'frog' ? 42 : 38} ry={def.species === 'frog' ? 32 : 35} fill={c.body} />
      {frontLayer(def.species, c)}
      {[-1, 1].map((s) => (
        <g key={s}>
          <ellipse cx={50 + s * e.dx} cy={e.y} rx={e.r} ry={e.r * 1.25} fill={c.eyes} />
          <circle cx={50 + s * e.dx + 1.6} cy={e.y - e.r * 0.5} r={e.r * 0.38} fill={WHITE} />
        </g>
      ))}
      {blush && (
        <>
          <ellipse cx="24" cy="64" rx="6" ry="3.2" fill="#f7a1b5" opacity="0.85" />
          <ellipse cx="76" cy="64" rx="6" ry="3.2" fill="#f7a1b5" opacity="0.85" />
        </>
      )}
      {def.species !== 'frog' && def.species !== 'duck' && <path d="M46 73 Q50 76 54 73" stroke="#6b3b3b" strokeWidth="2" fill="none" strokeLinecap="round" />}
    </svg>
  );
});

/** Portrait by villager id (falls back to a friendly neutral face if unknown). */
export function VillagerPortrait({ villagerId, size = 48 }: { villagerId: VillagerId; size?: number }) {
  const def = findVillager(villagerId);
  if (!def) {
    return <VillagerFace def={{ species: 'bear', name: 'Villager', colors: { body: '#e8d5bd', accent: '#f6ecd8', eyes: DARK } }} size={size} />;
  }
  return <VillagerFace def={def} size={size} />;
}
