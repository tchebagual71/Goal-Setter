/** DOM dialogue box: name tag + portrait, typewriter text with babble, tap to advance, choices. */
import { useEffect, useId, useRef, useState } from 'react';
import { bus } from '../core/events';
import { inputState } from '../core/input';
import { useSettings } from '../core/settings';
import { todayKey } from '../core/time';
import { useUI } from '../core/ui-store';
import { duckMusic } from '../juice';
import { labelInk } from './contrast';
import { BondLine, Hearts, bondSummary, bondOf } from './Hearts';
import { findVillager } from './env';
import { isBirthdayOn } from './logic/birthdays';
import { useBubbles } from './reactions';
import { useVillagers, type DialogueChoice } from './store';
import { useTypewriter } from './typewriter';
import { VillagerFace } from './VillagerPortrait';
import './villagers.css';

function restoreBlocked(): void {
  const ui = useUI.getState();
  inputState.blocked = ui.panel !== null || ui.quickAddOpen;
}

/** Screen-reader announcements for reaction bubbles (the 3D canvas is aria-hidden). */
function BubbleAnnouncer() {
  const [msg, setMsg] = useState('');
  useEffect(
    () =>
      useBubbles.subscribe((s, p) => {
        for (const [id, b] of Object.entries(s.bubbles)) {
          if (p.bubbles[id]?.key !== b.key) {
            const def = findVillager(id);
            setMsg(def ? `${def.name} says: ${b.text}` : b.text);
          }
        }
      }),
    []
  );
  return (
    <div className="sr-only" aria-live="polite">
      {msg}
    </div>
  );
}

export function DialogueBox() {
  const dialogue = useVillagers((s) => s.dialogue);
  return (
    <>
      <BubbleAnnouncer />
      {dialogue && <DialogueInner key={dialogue.villagerId} />}
    </>
  );
}

function DialogueInner() {
  const dialogue = useVillagers((s) => s.dialogue);
  const friendship = useVillagers((s) => (s.dialogue ? s.friendship[s.dialogue.villagerId] ?? 0 : 0));
  const speed = useSettings((s) => s.settings.textSpeed);
  const guest = dialogue?.guest;
  const def = guest?.def ?? (dialogue ? findVillager(dialogue.villagerId) : undefined);
  const line = dialogue ? dialogue.lines[dialogue.index] ?? '' : '';
  const lineKey = dialogue ? `${dialogue.lines.length}:${dialogue.index}:${line}` : '';
  const [textRef, done, finish] = useTypewriter<HTMLParagraphElement>({ text: line, speed, voice: def?.voice });
  const isLast = !!dialogue && dialogue.index >= dialogue.lines.length - 1;
  const choices: DialogueChoice[] = isLast && dialogue?.choices ? dialogue.choices : [];
  const showChoices = done && choices.length > 0;
  const firstChoice = useRef<HTMLButtonElement>(null);
  const advanceBtn = useRef<HTMLButtonElement>(null);
  const hintId = useId();

  // Block world input & duck music while the dialogue is open.
  useEffect(() => {
    inputState.blocked = true;
    duckMusic(true);
    const prev = document.activeElement as HTMLElement | null;
    return () => {
      duckMusic(false);
      restoreBlocked();
      // Return keyboard focus to where the conversation was started from (e.g. the Talk button), if still there.
      if (prev && prev !== document.body && prev.isConnected) prev.focus({ preventScroll: true });
    };
  }, []);

  const advance = () => {
    if (!done) {
      finish();
      return;
    }
    if (showChoices) return;
    bus.emit('ui:sfx', { name: 'tap' });
    useVillagers.getState().advanceDialogue();
  };
  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        bus.emit('ui:sfx', { name: 'close' });
        useVillagers.getState().endTalk();
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        const target = e.target as HTMLElement | null;
        // Let focused choice buttons handle their own activation.
        if (target && target.closest('[data-dlg-choice]')) return;
        e.preventDefault();
        if (!e.repeat) advanceRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useEffect(() => {
    if (showChoices) firstChoice.current?.focus({ preventScroll: true });
    else advanceBtn.current?.focus({ preventScroll: true });
  }, [showChoices, lineKey]);

  if (!dialogue || !def) return null;

  const accent = def.colors.accent;
  const ink = labelInk(accent);
  const bond = bondOf(friendship);
  const onChoose = (c: DialogueChoice) => {
    bus.emit('ui:sfx', { name: c.action === 'claimQuest' ? 'questComplete' : 'tap' });
    useVillagers.getState().choose(c);
  };

  return (
    <div className="dlg-root" data-testid="dialogue-box" role="dialog" aria-label={`Talking with ${def.name}`}>
      <div className="dlg-box" style={{ borderColor: accent }}>
        <div className={`dlg-tag ${ink.dark ? 'dlg-tag--ink' : ''}`} style={{ background: accent, color: ink.color }}>
          <span className="dlg-tag__face">
            <VillagerFace def={def} size={44} />
          </span>
          <span className="dlg-tag__name">{def.name}</span>
          {!guest && (
            <span className="dlg-tag__hearts" role="img" aria-label={bondSummary(bond)} title={bondSummary(bond)}>
              <Hearts friendship={friendship} stroke={ink.color} />
            </span>
          )}
        </div>
        <p className="dlg-bond">
          {guest ? <span data-testid="dialogue-guest">{guest.subtitle}</span> : <BondLine friendship={friendship} testId="dialogue-bond" birthday={isBirthdayOn(def.birthday, todayKey())} />}
        </p>
        {/* The typed line sits outside the button so its half-typed text never fights the button's name. */}
        <div className="dlg-line">
          <p ref={textRef} className="dlg-text" aria-hidden="true" />
          <button
            ref={advanceBtn}
            type="button"
            className="dlg-advance"
            data-testid="dialogue-advance"
            aria-label={`${def.name}: ${line}`}
            aria-describedby={hintId}
            onClick={advance}
          >
            {done && !showChoices && <span className="dlg-next" aria-hidden="true" />}
          </button>
        </div>
        <span id={hintId} className="sr-only">
          {done ? (showChoices ? 'Choose a reply below.' : isLast ? 'Press Enter to close.' : 'Press Enter for the next line.') : 'Press Enter to show the whole line.'}
        </span>
        {showChoices && (
          <div className="dlg-choices" role="group" aria-label="Replies">
            {choices.map((c, i) => (
              <button
                key={`${c.action}-${i}`}
                ref={i === 0 ? firstChoice : undefined}
                type="button"
                data-dlg-choice
                data-testid={`dialogue-choice-${i}`}
                className={`dlg-choice ${i === 0 ? 'dlg-choice--primary' : ''}`}
                onClick={() => onChoose(c)}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className="dlg-close"
          aria-label="End conversation"
          onClick={() => {
            bus.emit('ui:sfx', { name: 'close' });
            useVillagers.getState().endTalk();
          }}
        >
          <svg width="14" height="14" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
