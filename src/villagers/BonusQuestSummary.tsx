/**
 * Compact list of the bonus quests that are following the player's tasks right now (ready to claim first,
 * then today's with progress). Made to sit inside another surface, e.g. the quest log's Today tab; tapping
 * a row opens the Bonus Quests panel for the details and the claim. Renders nothing when there are none.
 */
import { useUI } from '../core/ui-store';
import { todayKey } from '../core/time';
import { findVillager } from './env';
import { selectTrackedQuests, useVillagers } from './store';
import { VillagerPortrait } from './VillagerPortrait';
import './villagers.css';

export function BonusQuestSummary() {
  const all = useVillagers((s) => s.quests);
  const quests = selectTrackedQuests({ quests: all }, todayKey());
  if (quests.length === 0) return null;
  return (
    <section className="vq-summary" data-testid="vquest-summary" aria-label="Bonus quests">
      <h3 className="vq-summary__title">Bonus quests</h3>
      <ul className="vq-summary__list">
        {quests.map((q) => {
          const def = findVillager(q.villagerId);
          const ready = q.status === 'complete';
          const progress = Math.min(q.progress, q.target);
          const who = def ? def.name : 'A neighbor';
          return (
            <li key={q.id}>
              <button
                type="button"
                className={`vq-summary__row ${ready ? 'vq-summary__row--ready' : ''}`}
                data-testid="vquest-summary-item"
                data-quest-id={q.id}
                data-status={q.status}
                aria-label={`${who}: ${q.title}. ${ready ? 'Ready to claim.' : `${progress} of ${q.target} done.`} Open Bonus Quests.`}
                onClick={() => useUI.getState().openPanel('villagerQuests')}
              >
                <VillagerPortrait villagerId={q.villagerId} size={32} />
                <span className="vq-summary__text">
                  <span className="vq-summary__who">{who}</span>
                  <span className="vq-summary__quest">{q.title}</span>
                </span>
                <span className="vq-summary__state">{ready ? 'Claim!' : `${progress}/${q.target}`}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
