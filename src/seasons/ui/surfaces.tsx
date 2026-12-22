/** Self-contained pieces for other surfaces: a HUD chip and a row for the welcome-back card. OWNER: seasons. */
import { useEffect } from 'react';
import { useSettings } from '../../core/settings';
import { bus } from '../../core/events';
import { useQuests } from '../../quests';
import { dismissNewsToast, openSeasons, type SeasonsTab } from '../panel-id';
import { claimableSteps, currentFestival, unreadIssue, useSeasons, visitToday } from '../store';
import { NewsIcon, PackIcon, PennantIcon } from './bits';
import '../seasons.css';

interface Highlight {
  kind: 'collect' | 'gazette' | 'visitor' | 'festival';
  tab: SeasonsTab;
  /** Short word for the chip, and the full sentence. */
  short: string;
  text: string;
}

/** What is worth a mention right now, most useful first. */
function useHighlights(): Highlight[] {
  const day = useSeasons((s) => s.day);
  const state = useSeasons();
  useQuests((s) => s.completions);
  useSettings((s) => s.settings.hemisphere);
  if (!day) return [];
  const out: Highlight[] = [];
  const f = currentFestival(day)?.festival;
  const ready = claimableSteps(state, day).length;
  if (f && ready > 0) out.push({ kind: 'collect', tab: 'festival', short: 'Collect', text: `${f.name}: tokens to collect` });
  const issue = unreadIssue(state);
  if (issue) out.push({ kind: 'gazette', tab: 'gazette', short: 'News', text: `The Island Gazette is out: "${issue.headline}"` });
  const v = visitToday(state, day);
  if (v && !v.visit.done && (!v.visit.met || v.quest?.complete)) out.push({ kind: 'visitor', tab: 'visitor', short: v.visitor.name, text: `${v.visitor.name} the ${v.visitor.role.toLowerCase()} is at the plaza` });
  if (f && ready === 0) out.push({ kind: 'festival', tab: 'festival', short: 'Festival', text: `${f.name} is on` });
  return out;
}

const iconFor = (k: Highlight['kind'], size: number) => (k === 'gazette' ? <NewsIcon size={size} /> : k === 'visitor' ? <PackIcon size={size} /> : <PennantIcon size={size} />);

/** Quiet chip for the HUD row; renders nothing on ordinary days. */
export function SeasonsHudChip() {
  const top = useHighlights()[0];
  const onboarded = useSettings((s) => s.settings.onboarded);
  if (!top || !onboarded) return null;
  const open = () => {
    bus.emit('ui:sfx', { name: 'tap' });
    openSeasons(top.tab);
  };
  return (
    <button type="button" className="sn-hud" data-testid="hud-seasons" data-kind={top.kind} aria-label={`${top.text}. Open Seasons`} title={top.text} onClick={open}>
      <span className={`hud-chip sn-hud__chip sn-hud__chip--${top.kind}`}>
        {iconFor(top.kind, 17)}
        <span className="sn-hud__word">{top.short}</span>
      </span>
    </button>
  );
}

/** One row for the welcome-back card (its `wb-row` classes): the festival, traveler or gazette of the day. */
export function SeasonsWelcomeRow({ onOpen }: { onOpen?: () => void }) {
  const items = useHighlights().slice(0, 2);
  const shown = items.length > 0;
  useEffect(() => {
    if (shown) dismissNewsToast();
  }, [shown]);
  if (items.length === 0) return null;
  return (
    <div className="wb-row" data-testid="welcome-seasons">
      <span className="wb-row__icon sn-wb-icon">{iconFor(items[0].kind, 18)}</span>
      <div className="wb-row__text">
        {items.map((h) => (
          <button
            key={h.kind}
            type="button"
            className="sn-wb-link"
            onClick={() => {
              onOpen?.();
              openSeasons(h.tab);
            }}
          >
            {h.text}
          </button>
        ))}
      </div>
    </div>
  );
}
