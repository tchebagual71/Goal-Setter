/** Bottom toolbar shown while decorating: rotate / place / store / done, plus nudge arrows. */
import { useEffect, useState } from 'react';
import { Button, IconButton } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { useWorld } from '../world';
import { itemById } from './content-source';
import { useDecor } from './decor-store';
import { HOME_FLOORS, HOME_WALLS } from './home';
import { ItemIcon } from './ItemIcon';
import { useProgress } from './store';
import type { PlacementProblem } from './placement';
import './progression.css';

const PROBLEM_TEXT: Record<Exclude<PlacementProblem, null>, string> = {
  outside: 'Keep it inside the decorating area (the soft grid).',
  overlap: "Something's already sitting there.",
  blocked: "That spot's taken by nature. Try another cell.",
  wrongPlace: "This piece doesn't belong here. Try it in the other spot!",
  doorway: 'Keep the doorway clear so you can pop in and out.'
};

/** Free wallpaper and floor picker for the home (shown while decorating inside). */
function HomeStylePicker() {
  const wall = useProgress((s) => s.home.wall);
  const floor = useProgress((s) => s.home.floor);
  const setHomeStyle = useProgress((s) => s.setHomeStyle);
  return (
    <div className="pg-style" data-testid="home-style-panel">
      <div className="pg-style__group" role="group" aria-label="Wall color">
        <span className="pg-style__label" aria-hidden="true">
          Walls
        </span>
        {HOME_WALLS.map((w, i) => (
          <button
            key={w.id}
            type="button"
            className="pg-style__swatch"
            data-testid={`home-wall-${w.id}`}
            aria-label={`${w.name} walls`}
            aria-pressed={wall === i}
            title={w.name}
            style={{ background: w.color }}
            onClick={() => setHomeStyle({ wall: i })}
          />
        ))}
      </div>
      <div className="pg-style__group" role="group" aria-label="Floor style">
        <span className="pg-style__label" aria-hidden="true">
          Floor
        </span>
        {HOME_FLOORS.map((f, i) => (
          <button
            key={f.id}
            type="button"
            className="pg-style__swatch"
            data-testid={`home-floor-${f.id}`}
            aria-label={`${f.name} floor`}
            aria-pressed={floor === i}
            title={f.name}
            style={{ background: `repeating-linear-gradient(${f.kind === 'planks' ? '90deg' : '45deg'}, ${f.a} 0 8px, ${f.b} 8px 16px)` }}
            onClick={() => setHomeStyle({ floor: i })}
          />
        ))}
      </div>
    </div>
  );
}

function Arrow({ dir }: { dir: 'left' | 'right' | 'up' | 'down' }) {
  const rot = { up: 0, right: 90, down: 180, left: 270 }[dir];
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" style={{ transform: `rotate(${rot}deg)` }}>
      <path d="M9 3l6 7H3z" fill="currentColor" />
    </svg>
  );
}

export function DecorateToolbar() {
  const decorating = useUI((s) => s.decorating);
  const openPanel = useUI((s) => s.openPanel);
  const mode = useDecor((s) => s.mode);
  const itemId = useDecor((s) => s.itemId);
  const valid = useDecor((s) => s.valid);
  const problem = useDecor((s) => s.problem);
  const x = useDecor((s) => s.x);
  const z = useDecor((s) => s.z);
  const inside = useWorld((s) => s.location === 'home');
  const [styleOpen, setStyleOpen] = useState(false);
  const { rotate, confirm, storeSelected, cancel, finish, setCursor } = useDecor.getState();

  useEffect(() => {
    if (!decorating) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (useUI.getState().panel) return;
      const d = useDecor.getState();
      if (e.key === 'r' || e.key === 'R') {
        d.rotate();
      } else if (e.key === 'Enter' && d.mode && d.valid) {
        e.preventDefault();
        d.confirm();
      } else if (e.key === 'Escape') {
        if (d.mode) d.cancel();
        else d.finish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [decorating]);

  useEffect(() => {
    if (!decorating || !inside) setStyleOpen(false);
  }, [decorating, inside]);

  if (!decorating) return <></>;
  const item = itemId ? itemById(itemId) : undefined;

  return (
    <div className="pg-decor" role="toolbar" aria-label="Decorating" data-testid="decorate-toolbar">
      <div className="pg-decor__status" aria-live="polite">
        {item && <ItemIcon itemId={item.id} size={40} />}
        {mode ? (
          <p>
            <strong>{mode === 'placing' ? `Placing ${item?.name ?? 'item'}` : `Moving ${item?.name ?? 'item'}`}</strong>
            <br />
            {valid ? <span>Tap the ground to move it, then place.</span> : <span className="pg-decor__problem">{problem ? PROBLEM_TEXT[problem] : 'Tap the ground to choose a spot.'}</span>}
          </p>
        ) : (
          <p>Tap a placed item to move it, or pick something from your bag.</p>
        )}
      </div>
      {inside && styleOpen && !mode && <HomeStylePicker />}
      {mode && (
        <div className="pg-nudge" aria-label="Nudge">
          <IconButton label="Nudge left" onClick={() => setCursor(x - 1, z)}>
            <Arrow dir="left" />
          </IconButton>
          <IconButton label="Nudge up" onClick={() => setCursor(x, z - 1)}>
            <Arrow dir="up" />
          </IconButton>
          <IconButton label="Nudge down" onClick={() => setCursor(x, z + 1)}>
            <Arrow dir="down" />
          </IconButton>
          <IconButton label="Nudge right" onClick={() => setCursor(x + 1, z)}>
            <Arrow dir="right" />
          </IconButton>
        </div>
      )}
      <div className="pg-decor__row">
        {mode ? (
          <>
            <Button variant="secondary" sfx={null} data-testid="decorate-rotate" onClick={rotate}>
              Rotate
            </Button>
            <Button sfx={null} data-testid="decorate-place" disabled={!valid} onClick={() => confirm()}>
              {mode === 'moving' ? 'Move here' : 'Place'}
            </Button>
            {mode === 'moving' ? (
              <Button variant="peach" sfx={null} data-testid="decorate-store" onClick={storeSelected}>
                Store
              </Button>
            ) : (
              <Button variant="ghost" onClick={cancel}>
                Cancel
              </Button>
            )}
          </>
        ) : (
          <>
            <Button variant="secondary" data-testid="decorate-bag" onClick={() => openPanel('inventory')}>
              Open bag
            </Button>
            {inside && (
              <Button variant="peach" data-testid="home-style-btn" aria-expanded={styleOpen} onClick={() => setStyleOpen((v) => !v)}>
                Home style
              </Button>
            )}
          </>
        )}
        <Button variant="lemon" data-testid="decorate-done" onClick={finish}>
          Done
        </Button>
      </div>
    </div>
  );
}
