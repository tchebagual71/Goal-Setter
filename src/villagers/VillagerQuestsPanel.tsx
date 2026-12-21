/** Bonus Quests panel: ready to claim, active (with progress), and today's offers. */
import type { ReactNode } from 'react';
import type { VillagerQuest } from '../core/types';
import { Button, CoinIcon, Panel, StarIcon } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { todayKey } from '../core/time';
import { env, findVillager } from './env';
import { MAX_ACTIVE_QUESTS, activeCount, claimDaysLeft, itemChanceFor } from './logic/quests';
import { useVillagers } from './store';
import { VillagerPortrait } from './VillagerPortrait';
import './villagers.css';

function RewardChips({ q }: { q: VillagerQuest }) {
  return (
    <div className="vq-rewards" aria-label="Reward">
      {q.reward.coins > 0 && (
        <span className="ti-chip">
          <CoinIcon size={16} /> {q.reward.coins}
          <span className="sr-only"> coins</span>
        </span>
      )}
      {q.reward.stars > 0 && (
        <span className="ti-chip">
          <StarIcon size={16} /> {q.reward.stars}
          <span className="sr-only"> {q.reward.stars === 1 ? 'star' : 'stars'}</span>
        </span>
      )}
      {itemChanceFor(q, env.templates()) > 0 && <span className="ti-chip vq-chip-bonus">+ gift chance</span>}
    </div>
  );
}

function QuestCard({ q, children, note }: { q: VillagerQuest; children?: ReactNode; note?: string }) {
  const def = findVillager(q.villagerId);
  const pct = Math.round((Math.min(q.progress, q.target) / q.target) * 100);
  return (
    <li className="vq-card ti-card" data-quest-id={q.id}>
      <div className="vq-card__head">
        <VillagerPortrait villagerId={q.villagerId} size={46} />
        <div className="vq-card__titles">
          <span className="vq-card__who">{def ? def.name : 'A neighbor'}</span>
          <span className="vq-card__title">{q.title}</span>
        </div>
      </div>
      {q.description && <p className="vq-card__desc">{q.description}</p>}
      {q.status !== 'offered' && (
        <div className="vq-progress">
          <div className="vq-progress__bar" role="progressbar" aria-valuemin={0} aria-valuemax={q.target} aria-valuenow={q.progress} aria-label={`${q.title} progress`}>
            <span style={{ width: `${pct}%` }} />
          </div>
          <span className="vq-progress__label">
            {Math.min(q.progress, q.target)}/{q.target}
          </span>
        </div>
      )}
      <div className="vq-card__foot">
        <RewardChips q={q} />
        {children}
      </div>
      {note && <p className="vq-card__note">{note}</p>}
    </li>
  );
}

export function VillagerQuestsPanel() {
  const quests = useVillagers((s) => s.quests);
  const filterId = useUI((s) => s.params.villagerId);
  const today = todayKey();
  const mine = filterId ? quests.filter((q) => q.villagerId === filterId) : quests;
  const ready = mine.filter((q) => q.status === 'complete');
  const active = mine.filter((q) => q.status === 'active');
  const offered = mine.filter((q) => q.status === 'offered' && q.expiresDay >= today);
  const full = activeCount(quests) >= MAX_ACTIVE_QUESTS;
  const empty = ready.length + active.length + offered.length === 0;

  return (
    <Panel title="Bonus Quests" testId="vquests-panel">
      <p className="vq-intro">Neighbors' little challenges wrap your real tasks. Finish tasks to make progress, then claim extra rewards!</p>
      {empty && (
        <div className="ti-empty">
          No bonus quests right now. Chat with your neighbors — each one may have a fresh idea for you every day.
        </div>
      )}
      {ready.length > 0 && (
        <section className="vq-section" aria-labelledby="vq-ready">
          <h3 id="vq-ready" className="vq-section__title">
            Ready to claim
          </h3>
          <ul className="vq-list">
            {ready.map((q) => {
              const left = claimDaysLeft(q, today);
              return (
                <QuestCard key={q.id} q={q} note={left === 0 ? 'Claim by tonight!' : `Claimable for ${left} more day${left === 1 ? '' : 's'}.`}>
                  <Button variant="lemon" small sfx="questComplete" data-testid={`vquest-claim-${q.id}`} onClick={() => useVillagers.getState().claimQuest(q.id)}>
                    Claim
                  </Button>
                </QuestCard>
              );
            })}
          </ul>
        </section>
      )}
      {active.length > 0 && (
        <section className="vq-section" aria-labelledby="vq-active">
          <h3 id="vq-active" className="vq-section__title">
            Active ({activeCount(quests)}/{MAX_ACTIVE_QUESTS})
          </h3>
          <ul className="vq-list">
            {active.map((q) => (
              <QuestCard key={q.id} q={q} note="Ends tonight — any matching task counts." />
            ))}
          </ul>
        </section>
      )}
      {offered.length > 0 && (
        <section className="vq-section" aria-labelledby="vq-offered">
          <h3 id="vq-offered" className="vq-section__title">
            Offered today
          </h3>
          <ul className="vq-list">
            {offered.map((q) => (
              <QuestCard key={q.id} q={q} note={full ? `You can have ${MAX_ACTIVE_QUESTS} quests going at once. Finish one to take this.` : undefined}>
                <Button small sfx="questOffer" disabled={full} data-testid={`vquest-accept-${q.id}`} onClick={() => useVillagers.getState().acceptQuest(q.id)}>
                  Accept
                </Button>
              </QuestCard>
            ))}
          </ul>
        </section>
      )}
    </Panel>
  );
}
