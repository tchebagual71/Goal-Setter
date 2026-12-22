/** The festival that is on (or the next one): quest line, tokens, stall, and the year's festivals. OWNER: seasons. */
import { useState } from 'react';
import { bus } from '../../core/events';
import { getIsland, getItem, type FestivalDef } from '../../content';
import { Button } from '../../core/ui/kit';
import { relativeDayLabel } from '../../core/time';
import { useUI } from '../../core/ui-store';
import { ItemIcon, useProgress } from '../../progression';
import { useQuests } from '../../quests';
import { formatRange } from '../logic/calendar';
import type { FestivalOccurrence } from '../logic/festivals';
import { currentFestival, lineSteps, nextFestivals, useSeasons } from '../store';
import { Bar, Check, plural, Section, TokenIcon } from './bits';

function Banner({ o, live }: { o: FestivalOccurrence; live: boolean }) {
  const f = o.festival;
  return (
    <div className="sn-banner" data-testid="festival-banner" data-festival={f.id} style={{ ['--f-main' as string]: f.palette.main, ['--f-second' as string]: f.palette.second, ['--f-third' as string]: f.palette.third }}>
      <span className="sn-banner__flags" aria-hidden="true" />
      <div className="sn-banner__text">
        <h3>{f.name}</h3>
        <p className="sn-banner__when">
          {live ? 'On now' : `Next up: ${relativeDayLabel(o.start).toLowerCase()}`} · {formatRange(o.start, o.end)} · {getIsland(f.islandId).name}
        </p>
        <p>{f.description}</p>
      </div>
    </div>
  );
}

function Pouch() {
  const tokens = useSeasons((s) => s.tokens);
  return (
    <span className="ti-chip sn-pouch" data-testid="festival-tokens" data-tokens={tokens}>
      <TokenIcon /> {plural(tokens, 'token')}
    </span>
  );
}

function QuestLine({ o }: { o: FestivalOccurrence }) {
  const lines = useSeasons((s) => s.lines);
  useQuests((s) => s.completions);
  const steps = lineSteps({ lines }, o);
  const claim = (id: string) => {
    const got = useSeasons.getState().claimStep(id);
    if (got > 0) {
      bus.emit('ui:sfx', { name: 'questComplete' });
      useUI.getState().toast({ text: `+${plural(got, 'festival token')}`, tone: 'reward' });
    }
  };
  return (
    <Section title="Festival fun" extra={<Pouch />} testId="festival-steps">
      <p className="sn-note">Your own tasks do all of this. Do as many or as few as you like, in any order.</p>
      <ul className="sn-steps">
        {steps.map(({ step, progress, done, claimed }) => (
          <li key={step.id} className={`sn-step ${claimed ? 'is-claimed' : done ? 'is-done' : ''}`} data-testid="festival-step" data-step={step.id} data-state={claimed ? 'claimed' : done ? 'done' : 'open'}>
            <div className="sn-step__text">
              <strong>{step.title}</strong>
              <span>{step.note}</span>
              {!claimed && step.target > 1 && (
                <span className="sn-step__bar">
                  <Bar value={progress} max={step.target} label={step.title} /> {progress}/{step.target}
                </span>
              )}
            </div>
            {claimed ? (
              <span className="sn-step__got">
                <Check /> Collected
              </span>
            ) : done ? (
              <Button small variant="lemon" sfx={null} data-testid="festival-collect" onClick={() => claim(step.id)} aria-label={`Collect ${plural(step.tokens, 'token')} for ${step.title}`}>
                Collect {step.tokens} <TokenIcon size={18} />
              </Button>
            ) : (
              <span className="sn-step__worth">
                {step.tokens} <TokenIcon size={18} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Stall({ festival, live }: { festival: FestivalDef; live: boolean }) {
  const tokens = useSeasons((s) => s.tokens);
  const discovered = useProgress((s) => s.discovered);
  const inventory = useProgress((s) => s.inventory);
  const buy = (itemId: string) => {
    if (useSeasons.getState().exchange(itemId) !== 'ok') return;
    bus.emit('ui:sfx', { name: 'purchase' });
    const item = getItem(itemId);
    useUI.getState().toast({ text: `${item?.name ?? 'It'} is yours! Find it in your ${item?.outfit ? 'wardrobe' : 'bag'}.`, tone: 'reward' });
  };
  return (
    <Section title={live ? 'Festival stall' : 'At the stall'} extra={live ? <Pouch /> : undefined} testId="festival-stall">
      <ul className="sn-stall">
        {festival.stall.map(({ itemId, tokens: price }) => {
          const item = getItem(itemId);
          if (!item) return null;
          const owned = discovered.includes(itemId);
          const once = !!item.outfit && owned;
          const spare = inventory[itemId] ?? 0;
          return (
            <li key={itemId} className="ti-card sn-ware" data-testid="festival-item" data-item={itemId}>
              <ItemIcon itemId={itemId} size={64} />
              <strong>{item.name}</strong>
              <span className="sn-ware__desc">{item.description}</span>
              {once ? (
                <span className="sn-ware__have">
                  <Check /> In your wardrobe
                </span>
              ) : (
                <>
                  {owned && <span className="sn-ware__have">{spare > 0 ? `${spare} in your bag` : 'You have one'}</span>}
                  {live ? (
                    <Button
                      small
                      variant={tokens >= price ? 'primary' : 'secondary'}
                      sfx={null}
                      disabled={tokens < price}
                      data-testid="festival-exchange"
                      onClick={() => buy(itemId)}
                      aria-label={`Exchange ${plural(price, 'token')} for ${item.name}`}
                    >
                      {price} <TokenIcon size={18} />
                    </Button>
                  ) : (
                    <span className="sn-step__worth">
                      {price} <TokenIcon size={18} />
                    </span>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      <p className="sn-note" data-testid="festival-returns">
        {festival.name} comes back every year with all of these, so there is never a rush. Tokens keep, too: spend them now or at any later festival.
      </p>
    </Section>
  );
}

export function FestivalTab({ day }: { day: string }) {
  const [preview, setPreview] = useState<string | null>(null);
  const now = currentFestival(day);
  const next = nextFestivals(day);
  const shown = now ?? next[0];
  const later = next.filter((o) => o.festival.id !== shown?.festival.id);
  if (!shown) return null;
  return (
    <div data-testid="seasons-festival">
      <Banner o={shown} live={!!now} />
      {now ? <QuestLine o={now} /> : null}
      <Stall festival={shown.festival} live={!!now} />
      <Section title="Around the year" extra={now ? undefined : <Pouch />}>
        <ul className="sn-year">
          {later.map((o) => {
            const open = preview === o.festival.id;
            return (
              <li key={o.festival.id} className="ti-card">
                <button type="button" className="sn-year__row" aria-expanded={open} data-testid="festival-year" data-festival={o.festival.id} onClick={() => setPreview(open ? null : o.festival.id)}>
                  <span className="sn-year__dot" style={{ background: o.festival.palette.main }} aria-hidden="true" />
                  <span className="sn-year__text">
                    <strong>{o.festival.name}</strong>
                    <span>{o.festival.tagline}</span>
                  </span>
                  <span className="sn-year__when">{formatRange(o.start, o.end)}</span>
                </button>
                {open && <Stall festival={o.festival} live={false} />}
              </li>
            );
          })}
        </ul>
      </Section>
    </div>
  );
}
