/** Travel panel: a hand-drawn style map of the archipelago. */
import { useState } from 'react';
import { CONTENT } from '../content';
import { type IslandDef, type IslandId } from '../core/types';
import { Button, Panel, StarIcon } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { isIslandUnlocked, useProgress } from '../progression';
import { useWorld } from '../world';
import { Icon } from './icons';

/** Map positions in percent of a square map. */
export const MAP_POS: Record<IslandId, { x: number; y: number }> = {
  'sprout-cove': { x: 18, y: 84 },
  'blossom-key': { x: 50, y: 76 },
  'pebble-shoals': { x: 82, y: 84 },
  'mossy-hollow': { x: 80, y: 52 },
  'lantern-bay': { x: 46, y: 46 },
  'frostberry-isle': { x: 15, y: 46 },
  'ember-mesa': { x: 26, y: 15 },
  'starfall-atoll': { x: 70, y: 16 }
};

export type IslandStatus = 'current' | 'open' | 'claimable' | 'locked';

export function islandStatus(island: IslandDef, current: IslandId, stars: number): IslandStatus {
  if (island.id === current) return 'current';
  if (isIslandUnlocked(island.id)) return 'open';
  if (stars >= island.starCost) return 'claimable';
  return 'locked';
}

/** Soft blob silhouette for an island, seeded by its id. */
function IslandBlob({ island, status, size = 52 }: { island: IslandDef; status: IslandStatus; size?: number }) {
  const p = island.palette;
  const locked = status === 'locked' || status === 'claimable';
  const wobble = (island.seed % 7) - 3;
  return (
    <svg width={size} height={size * 0.8} viewBox="0 0 60 48" aria-hidden="true" className="tv-blob">
      <ellipse cx="30" cy="34" rx="28" ry="11" fill={p.water} opacity="0.55" />
      <path d={`M6 32 C4 ${20 + wobble} 18 12 30 13 C44 ${12 - wobble} 57 20 54 32 C52 40 10 41 6 32z`} fill={locked ? '#e6dccb' : p.sand} />
      <path d={`M11 29 C10 ${20 + wobble} 20 16 30 16 C41 ${15 - wobble} 50 22 48 29 C46 35 13 35 11 29z`} fill={locked ? '#d6cbb7' : p.grass} />
      {!locked && (
        <>
          <circle cx="22" cy="20" r="5" fill={p.foliage[0]} />
          <circle cx="37" cy="19" r="4" fill={p.foliage[1] ?? p.foliage[0]} />
          <circle cx="31" cy="25" r="2.2" fill={p.accent} />
        </>
      )}
      {locked && <path d="M26 20h8v7h-8zM27.5 20v-2.2a2.5 2.5 0 015 0V20" fill="none" stroke="#a89880" strokeWidth="1.8" strokeLinecap="round" />}
    </svg>
  );
}

const STATUS_TEXT: Record<IslandStatus, string> = {
  current: 'You are here',
  open: 'Open',
  claimable: 'Ready to unlock',
  locked: 'Locked'
};

export function TravelPanel() {
  const current = useWorld((s) => s.currentIsland);
  const stars = useProgress((s) => s.stars);
  useProgress((s) => s.claimedUnlocks);
  const [selected, setSelected] = useState<IslandId>(current);
  const islands = CONTENT.islands;
  const sel = islands.find((i) => i.id === selected) ?? islands[0];
  const selStatus = islandStatus(sel, current, stars);

  const go = (id: IslandId) => {
    const ok = useWorld.getState().travelTo(id);
    const ui = useUI.getState();
    if (ok) ui.closeAll();
    else ui.toast({ text: 'The boat can’t sail there just yet.', tone: 'info' });
  };

  const onIsland = (island: IslandDef) => {
    const st = islandStatus(island, current, stars);
    if (st === 'open') go(island.id);
    else setSelected(island.id);
  };

  const ordered = [...islands].sort((a, b) => a.starCost - b.starCost);
  const route = ordered.map((i) => `${MAP_POS[i.id].x},${MAP_POS[i.id].y}`).join(' ');

  return (
    <Panel
      title={
        <span className="ql-title">
          <Icon name="boat" size={24} /> Sail the Isles
        </span>
      }
      testId="travel-panel"
      className="tv-panel"
    >
      <div className="tv-map" role="group" aria-label="Archipelago map">
        <svg className="tv-sea" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <radialGradient id="tv-sea-grad" cx="50%" cy="45%" r="70%">
              <stop offset="0%" stopColor="#bfe8f3" />
              <stop offset="100%" stopColor="#8fd0e6" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="100" height="100" rx="6" fill="url(#tv-sea-grad)" />
          {[12, 34, 62, 88].map((y, i) => (
            <path key={y} d={`M${4 + i * 6} ${y} q3 -2 6 0 t6 0`} stroke="#ffffff" strokeOpacity="0.7" strokeWidth="0.8" fill="none" strokeLinecap="round" />
          ))}
          <polyline points={route} fill="none" stroke="#fffaf0" strokeWidth="0.9" strokeDasharray="1.6 2" strokeLinecap="round" />
          <g transform="translate(92 50)" opacity="0.75">
            <circle r="5" fill="#fffaf0" />
            <path d="M0 -4 L1 0 L0 4 L-1 0z" fill="var(--c-peach)" />
            <path d="M-4 0 L0 1 L4 0 L0 -1z" fill="#c9b79e" />
          </g>
        </svg>
        {islands.map((island) => {
          const st = islandStatus(island, current, stars);
          const pos = MAP_POS[island.id];
          const pillText = st === 'locked' || st === 'claimable' ? `${island.starCost} stars` : STATUS_TEXT[st];
          const label = `${island.name} ${pillText}. ${island.blurb} ${
            st === 'current'
              ? ''
              : st === 'open'
                ? 'Tap to sail here.'
                : st === 'claimable'
                  ? 'Ready to unlock in the Star Tree.'
                  : `Locked: needs ${island.starCost} lifetime stars, you have ${stars}.`
          }`.trim();
          return (
            <button
              key={island.id}
              type="button"
              data-testid={`travel-island-${island.id}`}
              data-status={st}
              className={`tv-island tv-island--${st}${selected === island.id ? ' is-selected' : ''}`}
              style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
              aria-label={label}
              onClick={() => onIsland(island)}
            >
              {st === 'current' && (
                <span className="tv-marker" aria-hidden="true">
                  <Icon name="flag" size={16} />
                </span>
              )}
              <IslandBlob island={island} status={st} />
              <span className="tv-island__name">{island.name}</span>{' '}
              <span className={`tv-pill tv-pill--${st}`} aria-hidden="true">
                {st === 'locked' || st === 'claimable' ? (
                  <>
                    <StarIcon size={11} /> {island.starCost}
                  </>
                ) : (
                  STATUS_TEXT[st]
                )}
              </span>
            </button>
          );
        })}
      </div>

      <div className="tv-detail ti-card" aria-live="polite">
        <div className="tv-detail__head">
          <IslandBlob island={sel} status={selStatus} size={44} />
          <div>
            <h3 className="tv-detail__name">{sel.name}</h3>
            <p className="tv-detail__status">
              {selStatus === 'locked' || selStatus === 'claimable' ? <Icon name="lock" size={14} /> : <Icon name="check" size={14} />} {STATUS_TEXT[selStatus]}
            </p>
          </div>
        </div>
        <p className="tv-detail__blurb">{sel.blurb}</p>
        {selStatus === 'locked' && (
          <p className="tv-detail__hint">
            <StarIcon size={16} /> Needs {sel.starCost} lifetime stars, you have {stars}. Every finished task brings it closer!
          </p>
        )}
        {selStatus === 'claimable' && (
          <Button variant="lemon" onClick={() => useUI.getState().openPanel('starTree')}>
            <Icon name="tree" size={18} /> Unlock in the Star Tree
          </Button>
        )}
        {selStatus === 'open' && (
          <Button onClick={() => go(sel.id)}>
            <Icon name="boat" size={18} /> Sail to {sel.name}
          </Button>
        )}
        {selStatus === 'current' && <p className="tv-detail__hint">You’re already here. Tap an open island on the map to set sail.</p>}
      </div>
    </Panel>
  );
}
