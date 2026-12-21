/** DOM overlay for island travel: soft fade, a little boat bobbing across, and the island name card. */
import { getIsland } from '../content';
import { useSettings } from '../core/settings';
import { useWorld } from './store';
import './world.css';

function Boat() {
  return (
    <svg className="wt-boat" viewBox="0 0 120 80" width="120" height="80" aria-hidden="true">
      <path d="M58 8 L58 50" stroke="#7a5c3e" strokeWidth="4" strokeLinecap="round" />
      <path d="M61 12 Q88 30 62 46 Z" fill="#fffaf0" stroke="#e8d9bf" strokeWidth="2" />
      <path d="M55 16 Q36 32 55 44 Z" fill="#ffd166" />
      <path d="M14 50 Q60 62 106 50 Q100 72 60 72 Q20 72 14 50 Z" fill="#f28b6b" />
      <path d="M20 54 Q60 63 100 54" stroke="#fff4dc" strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="40" cy="61" r="3" fill="#fff4dc" />
      <circle cx="80" cy="61" r="3" fill="#fff4dc" />
    </svg>
  );
}

export function TravelOverlay() {
  const phase = useWorld((s) => s.travelPhase);
  const target = useWorld((s) => s.travelTarget);
  const doorway = useWorld((s) => s.doorway);
  const reduced = useSettings((s) => s.settings.reducedMotion);
  const island = target ? getIsland(target) : null;
  const active = phase !== 'idle';
  return (
    <div
      className={`wt-root ${active ? 'wt-on' : ''} wt-${phase} ${reduced ? 'wt-reduced' : ''} ${doorway ? 'wt-door' : ''}`}
      aria-hidden={!active}
      data-testid="travel-overlay"
    >
      <div className="wt-sea" />
      {active && doorway && (
        <div className="wt-card wt-card--door" role="status" aria-live="polite">
          <div className="wt-name">{doorway === 'in' ? 'Home sweet home' : 'Out you go!'}</div>
        </div>
      )}
      {active && island && (
        <>
          {!reduced && (
            <div className="wt-waves" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          )}
          {!reduced && <Boat />}
          <div className="wt-card" role="status" aria-live="polite">
            <div className="wt-sub">Sailing to</div>
            <div className="wt-name">{island.name}</div>
            <div className="wt-blurb">{island.blurb}</div>
          </div>
        </>
      )}
    </div>
  );
}
