/** Bottom toolbar shown while decorating: rotate / place / store / done, plus nudge arrows. */
import { useEffect, useState, type ReactNode } from 'react';
import { Button, IconButton } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { useWorld } from '../world';
import { itemById } from './content-source';
import { ghostMount, useDecor } from './decor-store';
import { HOME_DOOR_STYLES, HOME_EXTERIOR_READY, HOME_FLOORS, HOME_ROOF_STYLES, HOME_WALLS, type HomeColorStyle } from './home';
import { ItemIcon } from './ItemIcon';
import { surfaceAt, useProgress } from './store';
import { pieceInfo } from './mount';
import type { PlacementProblem } from './placement';
import './progression.css';

const PROBLEM_TEXT: Record<Exclude<PlacementProblem, null>, string> = {
  outside: 'Keep it inside the decorating area (the soft grid).',
  overlap: "Something's already sitting there.",
  blocked: "That spot's taken by nature. Try another cell.",
  wrongPlace: "This piece doesn't belong here. Try it in the other spot!",
  doorway: 'Keep the doorway clear so you can pop in and out.',
  needsWall: 'This one hangs up. Tap a wall to choose a spot.',
  window: 'A window or lamp is already there. Try a bit further along.',
  lowWall: 'The wall is too low here. Try the lower row or further back.'
};

function ExteriorRow({ label, styles, value, onPick }: { label: string; styles: readonly HomeColorStyle[]; value: number; onPick: (i: number) => void }) {
  return (
    <div className="pg-style__group" role="group" aria-label={`${label} color`}>
      <span className="pg-style__label" aria-hidden="true">
        {label}
      </span>
      {styles.map((c, i) => (
        <button key={c.id} type="button" className="pg-style__swatch" aria-label={`${c.name} ${label.toLowerCase()}`} aria-pressed={value === i} title={c.name} style={{ background: c.color }} onClick={() => onPick(i)} />
      ))}
    </div>
  );
}

/** Free wallpaper and floor picker for the home (shown while decorating inside). */
function HomeStylePicker() {
  const wall = useProgress((s) => s.home.wall);
  const floor = useProgress((s) => s.home.floor);
  const roof = useProgress((s) => s.home.roof ?? s.home.wall % 4);
  const door = useProgress((s) => s.home.door ?? s.home.wall % 4);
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
      {HOME_EXTERIOR_READY && (
        <>
          <ExteriorRow label="Roof" styles={HOME_ROOF_STYLES} value={roof} onPick={(i) => setHomeStyle({ roof: i })} />
          <ExteriorRow label="Door" styles={HOME_DOOR_STYLES} value={door} onPick={(i) => setHomeStyle({ door: i })} />
        </>
      )}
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

const GLYPHS = {
  undo: 'M7 5L3 9l4 4M3 9h8a4 4 0 010 8H8',
  redo: 'M13 5l4 4-4 4M17 9H9a4 4 0 000 8h3',
  box: 'M3 7h14v10H3zM2 3.5h16V7H2zM8 11h4',
  add: 'M10 4v12M4 10h12',
  quests: 'M4 6l1.5 1.5L8 5M4 13l1.5 1.5L8 12M11 6.5h6M11 13.5h6'
} as const;
function Glyph({ name }: { name: keyof typeof GLYPHS }) {
  return (
    <svg width="22" height="22" viewBox="0 0 20 20" aria-hidden="true">
      <path d={GLYPHS[name]} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Undo, redo and clear the room (or the nudge arrows while something is in hand), and the way back to real tasks: always one tap away while decorating. */
function QuickRow({ onClear, canClear, children }: { onClear: () => void; canClear: boolean; children?: ReactNode }) {
  const canUndo = useDecor((s) => s.past.length > 0);
  const canRedo = useDecor((s) => s.future.length > 0);
  const { undo, redo } = useDecor.getState();
  return (
    <div className="pg-decor__quick">
      {children || (
        <>
          <IconButton label="Undo" sfx={null} data-testid="decorate-undo" disabled={!canUndo} onClick={undo}>
            <Glyph name="undo" />
          </IconButton>
          <IconButton label="Redo" sfx={null} data-testid="decorate-redo" disabled={!canRedo} onClick={redo}>
            <Glyph name="redo" />
          </IconButton>
          <IconButton label="Store everything here" data-testid="decorate-store-all" disabled={!canClear} onClick={onClear}>
            <Glyph name="box" />
          </IconButton>
        </>
      )}
      <span className="pg-decor__gap" />
      <IconButton label="Quest log" data-testid="decorate-quests" onClick={() => useUI.getState().openPanel('questLog')}>
        <Glyph name="quests" />
      </IconButton>
      <IconButton label="Add a task" className="pg-decor__add" data-testid="decorate-add-task" onClick={() => useUI.getState().setQuickAdd(true)}>
        <Glyph name="add" />
      </IconButton>
    </div>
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
  const [clearing, setClearing] = useState(false);
  const row = useDecor((s) => s.row);
  const islandId = useDecor((s) => s.islandId);
  const place = useWorld((s) => (s.location === 'home' ? 'home' : s.currentIsland));
  const placedHere = useProgress((s) => s.placed.reduce((n, p) => n + (p.islandId === place ? 1 : 0), 0));
  const { rotate, confirm, storeSelected, cancel, finish, nudge, toggleRow, storeAll } = useDecor.getState();

  useEffect(() => {
    if (!decorating) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (useUI.getState().panel) return;
      const d = useDecor.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) d.redo();
        else d.undo();
      } else if (mod && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        d.redo();
      } else if (mod) {
        return;
      } else if (e.key === 'r' || e.key === 'R') {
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
    setClearing(false);
  }, [decorating, inside, mode]);

  if (!decorating) return <></>;
  const item = itemId ? itemById(itemId) : undefined;
  const mount = ghostMount({ itemId, islandId });
  const onWall = !!mode && mount === 'wall';
  const tall = !!item && pieceInfo(item).tall;
  const host = mode && mount === 'small' && islandId ? surfaceAt(islandId, x, z) : null;
  const help = onWall ? 'Tap a wall to move it, then hang it.' : host ? 'It will stand on top here.' : mount === 'small' && mode ? 'Tap the floor, or a table to stand it on.' : 'Tap the ground to move it, then place.';

  return (
    <div className="pg-decor" role="toolbar" aria-label="Decorating" data-testid="decorate-toolbar">
      <div className="pg-decor__status" aria-live="polite">
        {item && <ItemIcon itemId={item.id} size={40} />}
        {mode ? (
          <p>
            <strong>{mode === 'placing' ? `Placing ${item?.name ?? 'item'}` : `Moving ${item?.name ?? 'item'}`}</strong>
            <br />
            {valid ? <span>{help}</span> : <span className="pg-decor__problem">{problem ? PROBLEM_TEXT[problem] : 'Tap the ground to choose a spot.'}</span>}
          </p>
        ) : (
          <p>Tap a placed item to move it, or pick something from your bag.</p>
        )}
      </div>
      <QuickRow canClear={placedHere > 0} onClear={() => setClearing(true)}>
        {mode && (
          <div className="pg-nudge" role="group" aria-label="Nudge">
            <IconButton label="Nudge left" onClick={() => nudge(-1, 0)}>
              <Arrow dir="left" />
            </IconButton>
            <IconButton label="Nudge up" onClick={() => nudge(0, -1)}>
              <Arrow dir="up" />
            </IconButton>
            <IconButton label="Nudge down" onClick={() => nudge(0, 1)}>
              <Arrow dir="down" />
            </IconButton>
            <IconButton label="Nudge right" onClick={() => nudge(1, 0)}>
              <Arrow dir="right" />
            </IconButton>
          </div>
        )}
      </QuickRow>
      {clearing && !mode && (
        <div className="pg-decor__confirm" role="alertdialog" aria-label="Store everything" data-testid="store-all-confirm">
          <p>
            Put all {placedHere} {placedHere === 1 ? 'piece' : 'pieces'} here back in your bag? You can undo it.
          </p>
          <div className="pg-decor__row">
            <Button variant="ghost" onClick={() => setClearing(false)}>
              Keep them
            </Button>
            <Button
              variant="peach"
              sfx={null}
              data-testid="store-all-yes"
              onClick={() => {
                storeAll();
                setClearing(false);
              }}
            >
              Store all
            </Button>
          </div>
        </div>
      )}
      {inside && styleOpen && !mode && !clearing && <HomeStylePicker />}
      <div className="pg-decor__row">
        {mode ? (
          <>
            <Button variant="secondary" sfx={null} data-testid="decorate-rotate" onClick={rotate}>
              {onWall ? 'Next wall' : 'Rotate'}
            </Button>
            {onWall && !tall && (
              <Button variant="secondary" sfx={null} data-testid="decorate-row" onClick={toggleRow}>
                {row === 1 ? 'Lower' : 'Higher'}
              </Button>
            )}
            <Button sfx={null} data-testid="decorate-place" disabled={!valid} onClick={() => confirm()}>
              {mode === 'moving' ? 'Move here' : onWall ? 'Hang' : 'Place'}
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
