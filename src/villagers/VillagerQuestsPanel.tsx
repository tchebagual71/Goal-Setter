/** Bonus Quests panel: ready to claim, and today's quests with their progress (they track by themselves). */
import { useState, type ReactNode } from 'react';
import type { VillagerQuest } from '../core/types';
import { Button, CoinIcon, Panel, StarIcon, Tabs } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { todayKey } from '../core/time';
import { env, findVillager } from './env';
import { FriendsList } from './FriendsList';
import { isBirthdayQuest } from './logic/birthdays';
import { claimDaysLeft, itemChanceFor } from './logic/quests';
import { isBestFriend, useVillagers } from './store';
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
      {q.reward.items.length > 0 && q.status !== 'claimed' && <span className="ti-chip vq-chip-bonus">+ keepsake</span>}
      {itemChanceFor(q, env.templates()) > 0 && (
        <span className="ti-chip vq-chip-bonus" data-testid="vquest-gift-chance">
          {isBestFriend(q.villagerId) ? '+ better gift chance' : '+ gift chance'}
        </span>
      )}
    </div>
  );
}

function QuestCard({ q, children, note }: { q: VillagerQuest; children?: ReactNode; note?: string }) {
  const def = findVillager(q.villagerId);
  const pct = Math.round((Math.min(q.progress, q.target) / q.target) * 100);
  return (
    <li className={`vq-card ti-card ${isBirthdayQuest(q) ? 'vq-card--birthday' : ''}`} data-testid="vquest-card" data-quest-id={q.id} data-status={q.status}>
      <div className="vq-card__head">
        <VillagerPortrait villagerId={q.villagerId} size={46} />
        <div className="vq-card__titles">
          <span className="vq-card__who">
            {def ? def.name : 'A neighbor'}
            {isBirthdayQuest(q) && <span className="vq-card__bday"> · Birthday</span>}
          </span>
          <span className="vq-card__title">{q.title}</span>
        </div>
      </div>
      {q.description && <p className="vq-card__desc">{q.description}</p>}
      <div className="vq-progress">
        <div className="vq-progress__bar" role="progressbar" aria-valuemin={0} aria-valuemax={q.target} aria-valuenow={Math.min(q.progress, q.target)} aria-label={`${q.title} progress`}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <span className="vq-progress__label" data-testid="vquest-progress">
          {Math.min(q.progress, q.target)}/{q.target}
        </span>
      </div>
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
  const active = mine.filter((q) => q.status === 'active' && q.expiresDay >= today);
  const empty = ready.length + active.length === 0;
  const startTab = useUI((s) => s.params.tab);
  const [tab, setTab] = useState<'quests' | 'friends'>(startTab === 'friends' ? 'friends' : 'quests');
  // The friendship store is read here so the gift-odds chip follows a milestone reached while the panel is open.
  useVillagers((s) => s.milestones);

  return (
    <Panel title="Bonus Quests" testId="vquests-panel">
      <div className="vq-tabs" data-testid="vquests-tabs" data-tab={tab}>
        <Tabs
          label="Bonus quests and friends"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'quests', label: 'Quests' },
            { id: 'friends', label: 'Friends' }
          ]}
        />
      </div>
      {tab === 'friends' ? <FriendsList /> : <QuestsTab empty={empty} ready={ready} active={active} today={today} />}
    </Panel>
  );
}

function QuestsTab({ empty, ready, active, today }: { empty: boolean; ready: VillagerQuest[]; active: VillagerQuest[]; today: string }) {
  return (
    <>
      <p className="vq-intro">Neighbors' little challenges wrap your real tasks. They count by themselves all day, also the tasks you finished before saying hello. When one is done, claim the extra reward here or from the neighbor!</p>
      {empty && (
        <div className="ti-empty">
          No bonus quests right now. New ones start by themselves each morning, and a neighbor you chat with may have a fresh idea too.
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
            Today's quests
          </h3>
          <ul className="vq-list">
            {active.map((q) => (
              <QuestCard key={q.id} q={q} note="Counting by itself until tonight. Any matching task you finish today counts." />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
