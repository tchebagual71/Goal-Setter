/** Today's traveler and what they brought. OWNER: seasons. */
import { getItem, VISITOR_QUEST_COINS } from '../../content';
import { Button, CoinIcon } from '../../core/ui/kit';
import { useUI } from '../../core/ui-store';
import { ItemIcon, useProgress } from '../../progression';
import { useQuests } from '../../quests';
import { VillagerFace } from '../../villagers';
import { env } from '../env';
import { buyNow, claimNow, tradeNow, visitorAsVillager } from '../guestChat';
import { useSeasons, visitToday } from '../store';
import { Bar, Check } from './bits';

export function VisitorTab({ day }: { day: string }) {
  const visits = useSeasons((s) => s.visits);
  const coins = useProgress((s) => s.coins);
  useProgress((s) => s.inventory);
  useQuests((s) => s.completions);
  const view = visitToday({ visits }, day);
  if (!view) return <p className="sn-note">Nobody is passing through today. Travelers come by a couple of times a week.</p>;
  const { visitor, visit, quest } = view;
  const { offer } = visit;
  const item = getItem(offer.itemId);
  const bag = env.tradeables();
  return (
    <div className="sn-visitor" data-testid="seasons-visitor" data-visitor={visitor.id} data-offer={offer.kind}>
      <div className="sn-visitor__who">
        <VillagerFace def={visitorAsVillager(visitor)} size={84} />
        <div>
          <h3>{visitor.name}</h3>
          <p className="sn-visitor__role">Traveling {visitor.role.toLowerCase()}, at the plaza today</p>
          <p>{visitor.bio}</p>
        </div>
      </div>
      <div className="ti-card sn-offer">
        <ItemIcon itemId={offer.itemId} size={88} />
        <div className="sn-offer__text">
          <strong>{item?.name}</strong>
          <span>{item?.description}</span>
          {visit.done ? (
            <span className="sn-ware__have" data-testid="visitor-done">
              <Check /> Yours. {visitor.name} says thanks!
            </span>
          ) : offer.kind === 'sale' ? (
            <>
              <Button data-testid="visitor-buy" sfx={null} disabled={coins < (offer.price ?? 0)} onClick={() => buyNow(view)}>
                Buy for {offer.price} <CoinIcon />
              </Button>
              {coins < (offer.price ?? 0) && <span className="sn-note">You have {coins} coins. {visitor.name} comes back this way before long.</span>}
            </>
          ) : offer.kind === 'quest' && quest ? (
            <>
              <span className="sn-offer__quest">
                <strong>{quest.title}</strong>
                <span>{quest.note}</span>
                {quest.target > 1 && (
                  <span className="sn-step__bar">
                    <Bar value={quest.progress} max={quest.target} label={quest.title} /> {quest.progress}/{quest.target}
                  </span>
                )}
                <span>
                  For you: {item?.name} and {VISITOR_QUEST_COINS} coins
                </span>
              </span>
              {quest.complete ? (
                <Button variant="lemon" data-testid="visitor-claim" sfx="questComplete" onClick={() => claimNow(view)}>
                  Collect the thank-you
                </Button>
              ) : (
                <Button variant="secondary" data-testid="visitor-pick" onClick={() => useUI.getState().openPanel('questLog')}>
                  Pick a task
                </Button>
              )}
            </>
          ) : (
            <span>For any one of your finds. Pick whichever you can spare:</span>
          )}
        </div>
      </div>
      {!visit.done && offer.kind === 'trade' && (
        <ul className="sn-trades" data-testid="visitor-trades">
          {bag.map(({ item: it, count }) => (
            <li key={it.id}>
              <button type="button" className="ti-card sn-trade" data-testid="visitor-trade" data-item={it.id} onClick={() => tradeNow(view, it.id)} aria-label={`Trade ${it.name} for ${item?.name ?? 'the item'}`}>
                <ItemIcon itemId={it.id} size={48} />
                <span>{it.name}</span>
                <span className="sn-note">You have {count}</span>
              </button>
            </li>
          ))}
          {bag.length === 0 && <li className="sn-note">Your bag has no finds in it right now. Shells, bugs and buried treasures all count.</li>}
        </ul>
      )}
    </div>
  );
}
