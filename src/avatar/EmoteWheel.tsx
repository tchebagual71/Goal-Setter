/** The ring of emote buttons around the player (DOM, inside drei <Html>). Opened by tapping yourself or pressing F. */
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { bus } from '../core/events';
import { EMOTES, playEmote, useEmoteWheel, type PlayerEmote } from './emotes';
import './emotes.css';

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const GLYPHS: Record<PlayerEmote, ReactNode> = {
  // A raised hand with two motion lines.
  wave: <path {...line} d="M8 13V7.5a1.5 1.5 0 0 1 3 0V11M11 10.5V5.8a1.5 1.5 0 0 1 3 0V11M14 11V7.4a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6 6 6 0 0 1-5.2-3.2L4 13.6a1.4 1.4 0 0 1 2.3-1.5L8 14M19.5 3.5c.9.8 1.4 1.8 1.5 3" />,
  // Arms thrown up.
  cheer: (
    <g {...line}>
      <circle cx="12" cy="8" r="2.8" />
      <path d="M12 11v5M12 16l-3 5M12 16l3 5M12 13 5.5 7M12 13l6.5-6M4 3.500l.8 1M20 3.500l-.8 1" />
    </g>
  ),
  // Two joined notes.
  dance: (
    <g {...line}>
      <path d="M9 17.500V6l10-2v11.5" />
      <circle cx="6.5" cy="17.5" r="2.5" />
      <circle cx="16.5" cy="15.5" r="2.5" />
    </g>
  ),
  // Two palms meeting.
  clap: <path {...line} d="M11 20c-3 0-5-2-5-5V9.500a1.5 1.5 0 0 1 3 0V13M13 20c3 0 5-2 5-5V9.500a1.5 1.5 0 0 0-3 0V13M12 8.500V20M12 2v3M6.5 3.5 8 5.800M17.5 3.5 16 5.8" />,
  // Leaning forward.
  bow: (
    <g {...line}>
      <circle cx="6.5" cy="10" r="2.7" />
      <path d="M9 11.500c3-.8 5.5-.5 7 1.500V21M16 13l2 8M11 12l-1.5 5" />
    </g>
  ),
  // Sitting on the ground.
  sit: (
    <g {...line}>
      <circle cx="9" cy="6" r="2.8" />
      <path d="M9 9v7.500h6.500L20 19.500M9 12l4.5 1.500M4 20.500h16" />
    </g>
  )
};

/** Ring radius in CSS pixels: 48 px buttons a thumb apart, narrow enough for a 320 px phone. */
const RADIUS = 92;
/** The buttons sweep over the top, from lower left to lower right, so the avatar and the ground stay visible. */
const SWEEP = 1.22 * Math.PI;

export function EmoteWheel() {
  const box = useRef<HTMLDivElement>(null);
  const close = () => useEmoteWheel.getState().setOpen(false);

  useEffect(() => {
    // Keyboard players land on the first choice; focus goes back where it was afterwards.
    const before = document.activeElement;
    box.current?.querySelector('button')?.focus({ preventScroll: true });
    const onPointer = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || !box.current?.contains(e.target)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div ref={box} className="wd-emotes" role="group" aria-label="Emotes" data-testid="emote-wheel">
      {EMOTES.map(({ kind, label }, i) => {
        const a = Math.PI / 2 + SWEEP / 2 - (i / (EMOTES.length - 1)) * SWEEP;
        const style = { '--x': `${Math.round(Math.cos(a) * RADIUS)}px`, '--y': `${Math.round(-Math.sin(a) * RADIUS)}px` } as CSSProperties;
        return (
          <button
            key={kind}
            type="button"
            className="wd-emote"
            style={style}
            onClick={() => {
              bus.emit('ui:sfx', { name: 'pop' });
              playEmote(kind);
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">{GLYPHS[kind]}</svg>
            <span className="wd-emote__label">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
