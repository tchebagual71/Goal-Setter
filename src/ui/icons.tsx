/**
 * Inline SVG icon set for the UI module. All icons are original.
 * One hand: a 24×24 grid, round caps and joins, 2.2 px strokes for pictures (things: a house, a boat) and
 * 2.8 px for marks (plus, tick, cross, chevrons, menu), which are drawn small and must stay crisp at 14 px.
 * Small filled dots are the only fills. Colour always comes from `currentColor`.
 */
import type { ReactNode } from 'react';
import type { Season, TaskCategory } from '../core/types';

export type IconName =
  | 'plus'
  | 'grip'
  | 'list'
  | 'menu'
  | 'check'
  | 'flame'
  | 'calendar'
  | 'repeat'
  | 'subtasks'
  | 'flag'
  | 'gear'
  | 'shirt'
  | 'bag'
  | 'book'
  | 'sofa'
  | 'tree'
  | 'boat'
  | 'chat'
  | 'chart'
  | 'sun'
  | 'moon'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'winter'
  | 'close'
  | 'up'
  | 'down'
  | 'right'
  | 'trash'
  | 'pin'
  | 'lock'
  | 'edit'
  | 'sparkle'
  | 'house'
  | 'briefcase'
  | 'heart'
  | 'brush'
  | 'flower'
  | 'undo'
  | 'download'
  | 'upload'
  | 'map'
  | 'hand'
  | 'eye'
  | 'net'
  | 'gift'
  | 'clock'
  | 'people'
  | 'basket'
  | 'catalog'
  | 'bolt'
  | 'tag'
  | 'more'
  | 'search'
  | 'sort'
  | 'filter';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
/** Stroke for marks. */
const MARK = 2.8;

const PATHS: Record<IconName, ReactNode> = {
  plus: <path {...S} strokeWidth={MARK} d="M12 5v14M5 12h14" />,
  list: (
    <g {...S}>
      <rect x="3.5" y="4.5" width="5" height="5" rx="1.6" />
      <path d="M12 7h8.5M12 16.5h8.5M3.6 16.4l1.8 1.8 3.2-3.6" />
    </g>
  ),
  menu: <path {...S} strokeWidth={MARK} d="M4.5 7h15M4.5 12h15M4.5 17h15" />,
  check: <path {...S} strokeWidth={MARK} d="M5 12.5l4.5 4.5L19 7.5" />,
  flame: (
    <path
      {...S}
      d="M12 21c-3.9 0-6.5-2.6-6.5-6.1 0-3.4 2.6-5.3 3.6-8.4.4 1.6 1.4 2.6 2.4 3 .3-2.8 1.6-5 3.6-6.5-.3 2.8.9 4.6 2.2 6.4 1 1.4 1.7 3 1.7 5 0 3.8-3 6.6-7 6.6z"
    />
  ),
  calendar: (
    <g {...S}>
      <rect x="3.5" y="5" width="17" height="15" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </g>
  ),
  repeat: (
    <g {...S}>
      <path d="M4 11V9.5A3.5 3.5 0 017.5 6H18l-2.5-2.5M20 13v1.5a3.5 3.5 0 01-3.5 3.5H6l2.5 2.5" />
    </g>
  ),
  subtasks: (
    <g {...S}>
      <rect x="3.5" y="4" width="5" height="5" rx="1.5" />
      <path d="M11.5 6.5h9M6 9v7.5a1.5 1.5 0 001.5 1.5h4M14.5 18h6" />
    </g>
  ),
  flag: (
    <g {...S}>
      <path d="M5.5 21V4" />
      <path d="M5.5 4.5c3-1.6 5.5 1.5 8.5 0s4.5-.5 4.5-.5v8.5s-1.5-1-4.5.5-5.5-1.6-8.5 0" />
    </g>
  ),
  gear: (
    <g {...S}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3L5.5 5.5" />
    </g>
  ),
  shirt: <path {...S} d="M8.5 3.5L3.5 6.5l2 4 2-1V20.5h9V9.5l2 1 2-4-5-3c-.5 1.6-1.8 2.5-3.5 2.5s-3-.9-3.5-2.5z" />,
  bag: (
    <g {...S}>
      <path d="M5 8h14l-1.2 11.5a1.8 1.8 0 01-1.8 1.5H8a1.8 1.8 0 01-1.8-1.5z" />
      <path d="M9 10V7a3 3 0 016 0v3" />
    </g>
  ),
  book: (
    <g {...S}>
      <path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z" />
      <path d="M12 6.5V20" />
    </g>
  ),
  sofa: (
    <g {...S}>
      <path d="M5 11V8.5A2.5 2.5 0 017.5 6h9A2.5 2.5 0 0119 8.5V11" />
      <path d="M3.5 12.5a2 2 0 014 0V14h9v-1.5a2 2 0 014 0V18h-17z" />
      <path d="M6 18v2M18 18v2" />
    </g>
  ),
  tree: (
    <g {...S}>
      <path d="M12 21v-6" />
      <path d="M12 3l3.5 4.5h-2l3.5 4.5h-2.5l3.5 3H6l3.5-3H7l3.5-4.5h-2z" />
      <circle cx="17.5" cy="4.5" r="1" fill="currentColor" />
    </g>
  ),
  boat: (
    <g {...S}>
      <path d="M3 15h18l-2.5 4.5h-13z" />
      <path d="M12 15V3.5l6 8.5h-6M12 6L7.5 12H12" />
    </g>
  ),
  chat: <path {...S} d="M4 6.5A2.5 2.5 0 016.5 4h11A2.5 2.5 0 0120 6.5v7a2.5 2.5 0 01-2.5 2.5H11l-4.5 4v-4h0A2.5 2.5 0 014 13.5z" />,
  chart: (
    <g {...S}>
      <path d="M4 20h16" />
      <rect x="5.5" y="11" width="3" height="6.5" rx="1" />
      <rect x="10.5" y="6.5" width="3" height="11" rx="1" />
      <rect x="15.5" y="13.5" width="3" height="4" rx="1" />
    </g>
  ),
  sun: (
    <g {...S}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M21.5 12h-2M4.5 12h-2M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4M18.7 18.7l-1.4-1.4M6.7 6.7L5.3 5.3" />
    </g>
  ),
  moon: <path {...S} d="M19.5 14.5A8 8 0 019.5 4.5a8 8 0 1010 10z" />,
  spring: (
    <g {...S}>
      <circle cx="12" cy="9" r="2.2" />
      <path d="M12 4.5a2.3 2.3 0 012.3 2.6M16.4 9a2.3 2.3 0 01-2.4 2.6M7.6 9a2.3 2.3 0 012.4-2.6M12 13.5a2.3 2.3 0 01-2.4-2.4M12 13.5V21M12 18c-2.5 0-4-1.5-4.5-3 2 0 3.8.8 4.5 3zM12 17c1-1.8 2.5-2.5 4.5-2.5-.5 1.6-2 2.5-4.5 2.5z" />
    </g>
  ),
  summer: (
    <g {...S}>
      <circle cx="12" cy="12" r="4.5" fill="currentColor" fillOpacity="0.25" />
      <path d="M12 2.5v2.5M12 19v2.5M21.5 12H19M5 12H2.5M18.7 5.3L17 7M7 17l-1.7 1.7M18.7 18.7L17 17M7 7L5.3 5.3" />
    </g>
  ),
  autumn: (
    <g {...S}>
      <path d="M12 21v-4M12 17c-4.5 0-7.5-3-7.5-7 2 .5 3 0 3.5-1.5 1 1 2 1 2.5 0 .5-2 1-4 1.5-5.5.5 1.5 1 3.5 1.5 5.5.5 1 1.5 1 2.5 0 .5 1.5 1.5 2 3.5 1.5 0 4-3 7-7.5 7z" />
      <path d="M12 17v-7" />
    </g>
  ),
  winter: (
    <g {...S}>
      <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
      <path d="M9.5 4.5L12 6.5l2.5-2M9.5 19.5L12 17.5l2.5 2M4.5 10.5l3 .5-1 3M19.5 13.5l-3-.5 1-3M4.5 13.5l3-.5-1-3M19.5 10.5l-3 .5 1 3" />
    </g>
  ),
  close: <path {...S} strokeWidth={MARK} d="M6 6l12 12M18 6L6 18" />,
  up: <path {...S} strokeWidth={MARK} d="M6 15l6-6 6 6" />,
  down: <path {...S} strokeWidth={MARK} d="M6 9l6 6 6-6" />,
  right: <path {...S} strokeWidth={MARK} d="M9 6l6 6-6 6" />,
  trash: (
    <g {...S}>
      <path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 12.5a1.5 1.5 0 001.5 1.5h7a1.5 1.5 0 001.5-1.5L18 7" />
      <path d="M10 11v6M14 11v6" />
    </g>
  ),
  pin: (
    <g {...S}>
      <path d="M9 3.5h6l-1 6 3.5 3.5h-11L10 9.5z" />
      <path d="M12 13v7.5" />
    </g>
  ),
  lock: (
    <g {...S}>
      <rect x="5" y="10.5" width="14" height="10" rx="3" />
      <path d="M8 10.5V8a4 4 0 018 0v2.5M12 14.5v2.5" />
    </g>
  ),
  edit: <path {...S} d="M4 20l1-4.5L15.5 5a2.1 2.1 0 013 3L8 18.5zM13.5 7l3 3" />,
  sparkle: (
    <g {...S}>
      <path d="M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z" fill="currentColor" fillOpacity="0.2" />
      <path d="M19 16.5c.2 1.3.9 2 2.2 2.2-1.3.2-2 .9-2.2 2.2-.2-1.3-.9-2-2.2-2.2 1.3-.2 2-.9 2.2-2.2z" />
    </g>
  ),
  house: (
    <g {...S}>
      <path d="M3.5 11L12 4l8.5 7" />
      <path d="M6 9.5V20h12V9.5M10 20v-5h4v5" />
    </g>
  ),
  briefcase: (
    <g {...S}>
      <rect x="3.5" y="7.5" width="17" height="12" rx="2.5" />
      <path d="M9 7.5V5.5a1.5 1.5 0 011.5-1.5h3A1.5 1.5 0 0115 5.5v2M3.5 12.5h17" />
    </g>
  ),
  heart: <path {...S} d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0112 7.5 4.2 4.2 0 0119.5 10c0 5.4-7.5 10-7.5 10z" />,
  brush: (
    <g {...S}>
      <path d="M14.5 4.5l5 5-7 7-5-5z" />
      <path d="M7.5 11.5c-2 0-3.5 1.5-3.5 3.5 0 2-1 3.5-1 3.5s5 .5 7-1.5c1.2-1.2 1-3-.5-4.5" />
    </g>
  ),
  flower: (
    <g {...S}>
      <circle cx="12" cy="12" r="2.4" />
      <path d="M12 9.6c-1.6-2.3-1.2-5 0-6 1.2 1 1.6 3.7 0 6zM14.4 12c2.3-1.6 5-1.2 6 0-1 1.2-3.7 1.6-6 0zM12 14.4c1.6 2.3 1.2 5 0 6-1.2-1-1.6-3.7 0-6zM9.6 12c-2.3 1.6-5 1.2-6 0 1-1.2 3.7-1.6 6 0z" />
    </g>
  ),
  undo: <path {...S} d="M9 6L4.5 10.5 9 15M5 10.5h9.5a5 5 0 010 10H11" />,
  download: <path {...S} d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 19.5h15" />,
  upload: <path {...S} d="M12 15.5v-11M7.5 9L12 4.5 16.5 9M4.5 19.5h15" />,
  map: <path {...S} d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2zM9 4.5v13M15 6.5v13" />,
  hand: <path {...S} d="M8 12.5V6a1.5 1.5 0 013 0v5.5V4.5a1.5 1.5 0 013 0v7V6a1.5 1.5 0 013 0v8c0 4-2.5 6.5-6 6.5-2.5 0-4-1.2-5.5-3.5L4 13.5a1.5 1.5 0 012.5-1.6z" />,
  eye: (
    <g {...S}>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
    </g>
  ),
  net: (
    <g {...S}>
      <circle cx="14.5" cy="9.5" r="5.5" />
      <path d="M10.6 13.4L3.5 20.5M11 7l7 5M12.5 4.5l1 10M17 4.8l-6 8" strokeWidth={1.4} />
    </g>
  ),
  gift: (
    <g {...S}>
      <rect x="3.5" y="8.5" width="17" height="4" rx="1.2" />
      <path d="M5 12.5v7.5h14v-7.5M12 8.5V20M12 8.5c-1.5-3.5-5.5-4-5.5-1.5 0 1.5 3 1.5 5.5 1.5zM12 8.5c1.5-3.5 5.5-4 5.5-1.5 0 1.5-3 1.5-5.5 1.5z" />
    </g>
  ),
  clock: (
    <g {...S}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </g>
  ),
  people: (
    <g {...S}>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.5 19.5c.5-3.5 2.8-5.5 5.5-5.5s5 2 5.5 5.5" />
      <circle cx="16.5" cy="9.5" r="2.4" />
      <path d="M15.5 14.2c2.6-.4 4.6 1.4 5 4.3" />
    </g>
  ),
  basket: (
    <g {...S}>
      <path d="M3.5 10h17l-2 9.5h-13z" />
      <path d="M7.5 10l3-5.5M16.5 10l-3-5.5M9 13.5v3M12 13.5v3M15 13.5v3" />
    </g>
  ),
  catalog: (
    <g {...S}>
      <rect x="4" y="3.5" width="16" height="17" rx="2.5" />
      <path d="M8 3.5v17M11 8h5.5M11 12h5.5" />
    </g>
  ),
  bolt: <path {...S} d="M13 3L5 13.5h6L10 21l8-10.5h-6z" />,
  tag: (
    <g {...S}>
      <path d="M4.5 5.5v6.2c0 .5.2 1 .6 1.4l6.4 6.4a2 2 0 0 0 2.8 0l5.2-5.2a2 2 0 0 0 0-2.8l-6.4-6.4a2 2 0 0 0-1.4-.6H5.5a1 1 0 0 0-1 1z" />
      <circle cx="8.8" cy="8.8" r="1.1" fill="currentColor" />
    </g>
  ),
  search: (
    <g {...S}>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15.2 15.2L20 20" />
    </g>
  ),
  sort: <path {...S} d="M7.5 5v14M4 15.5L7.5 19l3.5-3.5M16.5 19V5M13 8.5L16.5 5 20 8.5" />,
  filter: <path {...S} d="M4 7h16M7 12h10M10 17h4" />,
  grip: (
    <g fill="currentColor">
      <circle cx="8.5" cy="6" r="2" />
      <circle cx="15.5" cy="6" r="2" />
      <circle cx="8.5" cy="12" r="2" />
      <circle cx="15.5" cy="12" r="2" />
      <circle cx="8.5" cy="18" r="2" />
      <circle cx="15.5" cy="18" r="2" />
    </g>
  ),
  more: (
    <g fill="currentColor">
      <circle cx="5" cy="12" r="2.1" />
      <circle cx="12" cy="12" r="2.1" />
      <circle cx="19" cy="12" r="2.1" />
    </g>
  )
};

export interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  title?: string;
}

/** Decorative by default (aria-hidden); pass `title` to expose a label. */
export function Icon({ name, size = 22, className, title }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      aria-label={title}
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

export const SEASON_ICON: Record<Season, IconName> = { spring: 'spring', summer: 'summer', autumn: 'autumn', winter: 'winter' };

export const CATEGORY_ICON: Record<TaskCategory, IconName> = {
  home: 'house',
  work: 'briefcase',
  health: 'heart',
  learning: 'book',
  social: 'people',
  errands: 'basket',
  creative: 'brush',
  'self-care': 'flower',
  other: 'tag'
};
