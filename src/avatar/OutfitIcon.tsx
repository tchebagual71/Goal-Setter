/**
 * Small SVG silhouettes for outfit items, one drawing per slot+style, tinted with the item's colors and
 * pattern. OWNER: avatar. Exported for the shop/catalog/inventory to reuse.
 */
import { useId, type ReactElement } from 'react';
import type { ItemId, OutfitPattern, OutfitSlot } from '../core/types';
import { getItem } from '../content';
import { shade } from './looks';

type Draw = (m: string, a: string) => ReactElement;

const LEAF = '#7cc26b';
const GOLD = '#f2c14e';
const SKIN = '#f6d0b1';

const NONE: Draw = () => (
  <g fill="none" stroke="#b8ad9f" strokeWidth="3" strokeLinecap="round">
    <circle cx="24" cy="24" r="14" strokeDasharray="4 5" />
    <path d="M15 33L33 15" />
  </g>
);

const BAND = (m: string) => <path d="M9 36a15 15 0 0130 0" fill="none" stroke={m} strokeWidth="5" strokeLinecap="round" />;

export const HAT_ICONS: Record<string, Draw> = {
  none: NONE,
  beanie: (m, a) => (
    <>
      <path d="M10 31a14 14 0 0128 0z" fill={m} />
      <rect x="8.5" y="29" width="31" height="8" rx="4" fill={a} />
      <circle cx="24" cy="12.5" r="4.5" fill={a} />
    </>
  ),
  cap: (m, a) => (
    <>
      <path d="M11 31a13 13 0 0126 0z" fill={m} />
      <path d="M30 28h11q3 0 1 4H29z" fill={a} />
      <circle cx="24" cy="17.5" r="2.2" fill={a} />
    </>
  ),
  strawHat: (m, a) => (
    <>
      <ellipse cx="24" cy="33" rx="21" ry="5.5" fill={m} />
      <path d="M15 33l2-14q7-4 14 0l2 14z" fill={m} />
      <rect x="15.3" y="26" width="17.4" height="4.5" fill={a} />
    </>
  ),
  flowerCrown: (m, a) => (
    <>
      <ellipse cx="24" cy="28" rx="16" ry="6" fill="none" stroke={LEAF} strokeWidth="3" />
      {[
        [8, 28],
        [14, 23],
        [24, 22],
        [34, 23],
        [40, 28],
        [17, 33.5],
        [31, 33.5]
      ].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="4" fill={i % 2 ? a : m} />
          <circle cx={x} cy={y} r="1.5" fill={GOLD} />
        </g>
      ))}
    </>
  ),
  beret: (m, a) => (
    <>
      <ellipse cx="25" cy="25" rx="18" ry="8" fill={m} transform="rotate(-8 25 25)" />
      <path d="M12 30q12 5 25 0" stroke={a} strokeWidth="3" fill="none" strokeLinecap="round" />
      <rect x="22" y="13" width="3" height="5" rx="1.5" fill={a} />
    </>
  ),
  bucketHat: (m, a) => (
    <>
      <path d="M15 30l2-14q7-4 14 0l2 14z" fill={m} />
      <path d="M7 37l7-8h20l7 8z" fill={m} />
      <rect x="15.5" y="25.5" width="17" height="4" fill={a} />
    </>
  ),
  wizard: (m, a) => (
    <>
      <path d="M26 4L35 33H13z" fill={m} />
      <ellipse cx="24" cy="34" rx="19" ry="4.5" fill={m} />
      <rect x="14" y="28" width="20" height="4" fill={a} />
      <path d="M26 2l1.2 2.6 2.8.3-2.1 1.9.6 2.8L26 8.2l-2.5 1.4.6-2.8L22 4.9l2.8-.3z" fill={GOLD} />
    </>
  ),
  crown: (m, a) => (
    <>
      <path d="M9 35V17l8 8 7-12 7 12 8-8v18z" fill={m} />
      <circle cx="17" cy="30" r="2.4" fill={a} />
      <circle cx="24" cy="29" r="2.8" fill={a} />
      <circle cx="31" cy="30" r="2.4" fill={a} />
    </>
  ),
  bow: (m, a) => (
    <>
      <path d="M24 24L7 13q-3 11 0 22z" fill={m} />
      <path d="M24 24l17-11q3 11 0 22z" fill={m} />
      <circle cx="24" cy="24" r="5.5" fill={a} />
    </>
  ),
  headband: (m, a) => (
    <>
      {BAND(m)}
      <circle cx="33" cy="24.5" r="3.5" fill={a} />
    </>
  ),
  bunnyEars: (m, a) => (
    <>
      {BAND(m)}
      <ellipse cx="17" cy="14" rx="5" ry="12" fill={m} transform="rotate(-10 17 14)" />
      <ellipse cx="31" cy="14" rx="5" ry="12" fill={m} transform="rotate(10 31 14)" />
      <ellipse cx="17" cy="14" rx="2.3" ry="8" fill={a} transform="rotate(-10 17 14)" />
      <ellipse cx="31" cy="14" rx="2.3" ry="8" fill={a} transform="rotate(10 31 14)" />
    </>
  ),
  catEars: (m, a) => (
    <>
      {BAND(m)}
      <path d="M10 27l2-17 11 9z" fill={m} />
      <path d="M38 27l-2-17-11 9z" fill={m} />
      <path d="M13 22l.8-7.5 5 4z" fill={a} />
      <path d="M35 22l-.8-7.5-5 4z" fill={a} />
    </>
  ),
  chefHat: (m, a) => (
    <>
      <rect x="14" y="30" width="20" height="8" rx="2" fill={a} />
      <circle cx="16" cy="23" r="8" fill={m} />
      <circle cx="32" cy="23" r="8" fill={m} />
      <circle cx="24" cy="17" r="9.5" fill={m} />
      <rect x="14" y="22" width="20" height="9" fill={m} />
    </>
  ),
  topHat: (m, a) => (
    <>
      <ellipse cx="24" cy="38" rx="19" ry="4.5" fill={m} />
      <rect x="14" y="8" width="20" height="30" rx="2" fill={m} />
      <rect x="14" y="29" width="20" height="5" fill={a} />
    </>
  ),
  hood: (m, a) => (
    <>
      <path d="M24 5c11 0 18 9 18 20v15H6V25C6 14 13 5 24 5z" fill={m} />
      <ellipse cx="24" cy="26" rx="11" ry="12" fill={a} />
      <ellipse cx="24" cy="27" rx="8.5" ry="9.5" fill={SKIN} />
    </>
  )
};

const TEE = 'M14 9l6-2q4 4 8 0l6 2 8 8-6 5-3-3v21H15V19l-3 3-6-5z';
const LONG = 'M14 9l6-2q4 4 8 0l6 2 7 6 3 20h-6l-3-15v20H15V20l-3 15H6l3-20z';

export const TOP_ICONS: Record<string, Draw> = {
  tee: (m, a) => (
    <>
      <path d={TEE} fill={m} />
      <path d="M20 7q4 5 8 0" stroke={a} strokeWidth="2.5" fill="none" />
    </>
  ),
  hoodie: (m, a) => (
    <>
      <path d={LONG} fill={m} />
      <path d="M18 8q6-6 12 0q-6 5-12 0z" fill={shade(m, 0.12)} />
      <rect x="18" y="29" width="12" height="6" rx="2" fill={a} />
      <path d="M22 12v6M26 12v6" stroke={a} strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
  sweater: (m, a) => (
    <>
      <path d={LONG} fill={m} />
      <path d="M19 7.5q5 5 10 0" stroke={a} strokeWidth="3.5" fill="none" />
      <rect x="15" y="36" width="18" height="4" fill={a} />
    </>
  ),
  overalls: (m, a) => (
    <>
      <path d={TEE} fill={a} />
      <path d="M17 18h14v8h2v16h-8l-1-8-1 8h-8V26h2z" fill={m} />
      <path d="M18 18l-1-9M30 18l1-9" stroke={m} strokeWidth="3" strokeLinecap="round" />
      <circle cx="19" cy="20" r="1.4" fill={GOLD} />
      <circle cx="29" cy="20" r="1.4" fill={GOLD} />
    </>
  ),
  dress: (m, a) => (
    <>
      <path d="M17 8l3-1q4 4 8 0l3 1 5 7-5 3v6l9 18H8l9-18v-6l-5-3z" fill={m} />
      <rect x="16" y="22" width="16" height="3.5" fill={a} />
    </>
  ),
  raincoat: (m, a) => (
    <>
      <path d="M14 9l6-2q4 4 8 0l6 2 7 6 3 20h-6l-3-12v21H13V23l-3 12H4l3-20z" fill={m} />
      <path d="M24 9v35" stroke={shade(m, 0.15)} strokeWidth="1.5" />
      {[16, 24, 32].map((y) => (
        <circle key={y} cx="27" cy={y} r="1.7" fill={a} />
      ))}
    </>
  ),
  kimono: (m, a) => (
    <>
      <path d="M15 8l5-1 4 8 4-8 5 1 11 8-4 10-7-5v21H15V21l-7 5-4-10z" fill={m} />
      <path d="M20 7l4 11 4-11" stroke={a} strokeWidth="2.5" fill="none" />
      <rect x="15" y="26" width="18" height="5" fill={a} />
    </>
  ),
  vest: (m, a) => (
    <>
      <path d={TEE} fill={a} />
      <path d="M16 10l4-2 4 13 4-13 4 2v30h-7V24h-2v16h-7z" fill={m} />
      <circle cx="23" cy="28" r="1.1" fill={GOLD} />
      <circle cx="23" cy="33" r="1.1" fill={GOLD} />
    </>
  ),
  tank: (m, a) => (
    <>
      <path d="M17 7h3q1 7 4 7t4-7h3l1 9 1 24H15l1-24z" fill={m} />
      <path d="M20 7q1 7 4 7t4-7" stroke={a} strokeWidth="2" fill="none" />
    </>
  ),
  cardigan: (m, a) => (
    <>
      <path d={LONG} fill={m} />
      <path d="M21 8l3 32 3-32q-3 2-6 0z" fill={a} />
      {[17, 24, 31].map((y) => (
        <circle key={y} cx="20.5" cy={y} r="1.3" fill={a} />
      ))}
    </>
  ),
  puffer: (m, a) => (
    <>
      <path d="M13 10l7-3h8l7 3 7 6 2 19h-7l-2-12v19H14V23l-2 12H5l2-19z" fill={m} />
      <path d="M14 20h20M14 28h20M14 36h20" stroke={shade(m, 0.18)} strokeWidth="1.6" />
      <rect x="18" y="5" width="12" height="5" rx="2.5" fill={a} />
    </>
  ),
  apron: (m, a) => (
    <>
      <path d={TEE} fill={a} />
      <path d="M17 14h14v6l2 2v19H15V22l2-2z" fill={m} />
      <path d="M17 14q7-9 14 0" stroke={m} strokeWidth="2" fill="none" />
      <rect x="20" y="28" width="8" height="5" rx="1.5" fill={a} />
    </>
  )
};

export const BOTTOM_ICONS: Record<string, Draw> = {
  shorts: (m, a) => (
    <>
      <path d="M11 12h26l3 20H27l-3-9-3 9H8z" fill={m} />
      <rect x="11" y="10" width="26" height="4" rx="1" fill={a} />
    </>
  ),
  pants: (m, a) => (
    <>
      <path d="M13 8h22l3 34H27l-3-24-3 24H10z" fill={m} />
      <rect x="13" y="6" width="22" height="4" rx="1" fill={a} />
    </>
  ),
  skirt: (m, a) => (
    <>
      <path d="M15 12h18l8 24H7z" fill={m} />
      <rect x="15" y="10" width="18" height="4" rx="1" fill={a} />
      <path d="M8 34h32" stroke={a} strokeWidth="2.5" />
    </>
  ),
  leggings: (m, a) => (
    <>
      <path d="M15 8h18l1 34h-7l-3-24-3 24h-7z" fill={m} />
      <rect x="15" y="6" width="18" height="3.5" rx="1" fill={a} />
    </>
  ),
  cargo: (m, a) => (
    <>
      <path d="M11 8h26l4 34H28l-4-22-4 22H7z" fill={m} />
      <rect x="11" y="6" width="26" height="4" rx="1" fill={a} />
      <rect x="7" y="24" width="7" height="8" rx="1.5" fill={a} />
      <rect x="34" y="24" width="7" height="8" rx="1.5" fill={a} />
    </>
  ),
  none: NONE
};

export const SHOE_ICONS: Record<string, Draw> = {
  sneakers: (m, a) => (
    <>
      <path d="M8 34V22q6 1 10-3l6 4q8 3 14 5 4 2 3 6z" fill={m} />
      <rect x="7" y="33" width="35" height="5" rx="2.5" fill="#fbfbf7" />
      <path d="M17 24l4 2M20 21l4 2" stroke={a} strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  boots: (m, a) => (
    <>
      <path d="M12 8h12v18q10 2 15 5 3 2 2 5H10z" fill={m} />
      <rect x="9" y="35" width="33" height="4" rx="2" fill={a} />
      <rect x="11" y="8" width="14" height="4" rx="2" fill={a} />
    </>
  ),
  sandals: (m, a) => (
    <>
      <path d="M10 33q3-6 11-6l10 1q9 1 10 5z" fill={SKIN} />
      <rect x="8" y="33" width="34" height="4" rx="2" fill={m} />
      <path d="M17 33q2-8 8-6M27 33q1-5 5-5" stroke={a} strokeWidth="2.5" fill="none" />
    </>
  ),
  slippers: (m, a) => (
    <>
      <path d="M7 35q0-12 16-12h8q10 0 10 12z" fill={m} />
      <circle cx="33" cy="25" r="4.5" fill={a} />
    </>
  ),
  rainBoots: (m, a) => (
    <>
      <path d="M13 6h12v20q10 2 14 5 3 2 2 5H11z" fill={m} />
      <rect x="10" y="35" width="32" height="4" rx="2" fill="#3d3340" />
      <rect x="12" y="6" width="14" height="4" rx="2" fill={a} />
      <path d="M16 12v14" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  loafers: (m, a) => (
    <>
      <path d="M7 34q1-8 10-8 8 0 14 3 9 1 10 5z" fill={m} />
      <rect x="7" y="33" width="34" height="3.5" rx="1.75" fill="#3d3340" />
      <path d="M22 28h9" stroke={a} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="26.5" cy="28" r="1.4" fill={GOLD} />
    </>
  )
};

export const ACCESSORY_ICONS: Record<string, Draw> = {
  none: NONE,
  glasses: (m) => (
    <g fill="none" stroke={m} strokeWidth="3">
      <circle cx="15" cy="25" r="7" fill="#e6f6ff" fillOpacity="0.6" />
      <circle cx="33" cy="25" r="7" fill="#e6f6ff" fillOpacity="0.6" />
      <path d="M22 24q2-2 4 0M8 24L3 21M40 24l5-3" strokeLinecap="round" />
    </g>
  ),
  sunglasses: (m, a) => (
    <>
      <path d="M6 20h15v5q0 7-7.5 7T6 25zM27 20h15v5q0 7-7.5 7T27 25z" fill={m} />
      <path d="M6 20h36M21 22q3-2 6 0" stroke={a} strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </>
  ),
  scarf: (m, a) => (
    <>
      <rect x="8" y="12" width="32" height="10" rx="5" fill={m} />
      <path d="M26 20h8l-2 18h-8z" fill={m} />
      <rect x="23.5" y="35" width="9" height="4" fill={a} />
    </>
  ),
  backpack: (m, a) => (
    <>
      <rect x="11" y="10" width="26" height="32" rx="8" fill={m} />
      <path d="M11 20q0-10 13-10t13 10v3H11z" fill={a} />
      <rect x="17" y="29" width="14" height="9" rx="3" fill={a} />
    </>
  ),
  flower: (m, a) => (
    <>
      {[0, 72, 144, 216, 288].map((deg) => (
        <ellipse key={deg} cx="24" cy="14" rx="6" ry="9" fill={m} transform={`rotate(${deg} 24 24)`} />
      ))}
      <circle cx="24" cy="24" r="5" fill={a} />
    </>
  ),
  bowtie: (m, a) => (
    <>
      <path d="M24 24L7 14v20zM24 24l17-10v20z" fill={m} />
      <rect x="20" y="19" width="8" height="10" rx="3" fill={a} />
    </>
  ),
  necklace: (m, a) => (
    <>
      <path d="M8 10q16 26 32 0" stroke={m} strokeWidth="2.5" fill="none" />
      <path d="M24 26l5 6-5 7-5-7z" fill={a} />
    </>
  ),
  wings: (m, a) => (
    <>
      <ellipse cx="14" cy="18" rx="9" ry="13" fill={m} transform="rotate(-25 14 18)" />
      <ellipse cx="34" cy="18" rx="9" ry="13" fill={m} transform="rotate(25 34 18)" />
      <ellipse cx="15" cy="35" rx="6" ry="8" fill={a} transform="rotate(25 15 35)" />
      <ellipse cx="33" cy="35" rx="6" ry="8" fill={a} transform="rotate(-25 33 35)" />
    </>
  ),
  cape: (m, a) => (
    <>
      <path d="M16 8h16l10 34q-18 5-36 0z" fill={m} />
      <circle cx="17" cy="9" r="3" fill={a} />
      <circle cx="31" cy="9" r="3" fill={a} />
    </>
  )
};

export const OUTFIT_ICON_TABLES: Record<OutfitSlot, Record<string, Draw>> = {
  hat: HAT_ICONS,
  top: TOP_ICONS,
  bottom: BOTTOM_ICONS,
  shoes: SHOE_ICONS,
  accessory: ACCESSORY_ICONS
};

const FALLBACK: Record<OutfitSlot, string> = { hat: 'beanie', top: 'tee', bottom: 'shorts', shoes: 'sneakers', accessory: 'none' };

function PatternDef({ id, pattern, color, accent }: { id: string; pattern: OutfitPattern; color: string; accent: string }) {
  const shapes: Record<Exclude<OutfitPattern, 'plain'>, ReactElement> = {
    stripes: <rect width="8" height="4" fill={accent} />,
    dots: (
      <>
        <circle cx="2" cy="2" r="1.3" fill={accent} />
        <circle cx="6" cy="6" r="1.3" fill={accent} />
      </>
    ),
    checker: (
      <>
        <rect width="4" height="4" fill={accent} />
        <rect x="4" y="4" width="4" height="4" fill={accent} />
      </>
    ),
    stars: <path d="M4 .8l.9 2 2.2.2-1.7 1.4.5 2.1L4 5.4 2.1 6.5l.5-2.1L.9 3l2.2-.2z" fill={accent} />,
    hearts: <path d="M4 6.6C1 4.6.8 3 1.6 2.1 2.4 1.2 3.6 1.6 4 2.5c.4-.9 1.6-1.3 2.4-.4.8.9.6 2.5-2.4 4.5z" fill={accent} />,
    flowers: (
      <>
        {[0, 72, 144, 216, 288].map((d) => (
          <circle key={d} cx="4" cy="2.4" r="1.1" fill={accent} transform={`rotate(${d} 4 4)`} />
        ))}
        <circle cx="4" cy="4" r="0.9" fill="#fff6c9" />
      </>
    )
  };
  if (pattern === 'plain') return null;
  return (
    <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse">
      <rect width="8" height="8" fill={color} />
      {shapes[pattern]}
    </pattern>
  );
}

export interface OutfitIconProps {
  slot: OutfitSlot;
  style: string;
  color: string;
  accent: string;
  pattern?: OutfitPattern;
  size?: number;
}

/** SVG silhouette of an outfit piece (decorative: aria-hidden). Unknown styles fall back to a slot default. */
export function OutfitIcon({ slot, style, color, accent, pattern = 'plain', size = 48 }: OutfitIconProps) {
  const rawId = useId();
  const id = `wdp-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const table = OUTFIT_ICON_TABLES[slot] ?? HAT_ICONS;
  const draw = table[style] ?? table[FALLBACK[slot]] ?? NONE;
  const main = pattern === 'plain' ? color : `url(#${id})`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="wd-icon">
      <defs>
        <PatternDef id={id} pattern={pattern} color={color} accent={accent} />
      </defs>
      {draw(main, accent)}
    </svg>
  );
}

/** Icon for an outfit item by id (renders nothing for unknown / non-outfit items). */
export function OutfitItemIcon({ itemId, size = 48 }: { itemId: ItemId; size?: number }) {
  const o = getItem(itemId)?.outfit;
  if (!o) return null;
  return <OutfitIcon slot={o.slot} style={o.style} color={o.color} accent={o.accent} pattern={o.pattern} size={size} />;
}
