/**
 * The Friends tab of the Bonus Quests panel: whose birthday is coming up, and every neighbor who has moved
 * in with their hearts, the next friendship milestone and the keepsakes they have given so far.
 */
import { todayKey } from '../core/time';
import { env } from './env';
import { BondLine, Hearts, bondOf, bondSummary } from './Hearts';
import { birthdayLabel, inDaysLabel, upcomingBirthdays } from './logic/birthdays';
import { CompanionPicker } from './CompanionPicker';
import { useVillagers } from './store';
import { VillagerPortrait } from './VillagerPortrait';
import './villagers.css';

/** How many birthdays the "coming up" list shows. */
export const UPCOMING_BIRTHDAYS = 3;

export function FriendsList() {
  const friendship = useVillagers((s) => s.friendship);
  const milestones = useVillagers((s) => s.milestones);
  // Follows the day the quests were last refreshed for, so the list turns over at midnight with them.
  const today = useVillagers((s) => s.dailyOfferDay) ?? todayKey();
  const tiers = env.tiers();
  const neighbors = env.villagers().filter((v) => env.isUnlocked(v.id));
  const birthdays = upcomingBirthdays(neighbors, today, UPCOMING_BIRTHDAYS);
  const sorted = [...neighbors].sort((a, b) => (friendship[b.id] ?? 0) - (friendship[a.id] ?? 0) || a.name.localeCompare(b.name));

  if (neighbors.length === 0) {
    return (
      <div className="vf-root" data-testid="vfriends">
        <div className="ti-empty">Nobody has moved in yet. Neighbors arrive as your stars add up.</div>
        <CompanionPicker />
      </div>
    );
  }

  return (
    <div className="vf-root" data-testid="vfriends">
      <section className="vq-section" aria-labelledby="vf-birthdays">
        <h3 id="vf-birthdays" className="vq-section__title">
          Birthdays coming up
        </h3>
        <ul className="vf-bdays" data-testid="vbirthdays">
          {birthdays.map((b) => {
            const def = neighbors.find((v) => v.id === b.villagerId);
            if (!def) return null;
            const isToday = b.inDays === 0;
            return (
              <li key={b.villagerId} className={`vf-bday ${isToday ? 'vf-bday--today' : ''}`} data-testid="vbirthday-row" data-villager-id={def.id} data-in-days={b.inDays}>
                <VillagerPortrait villagerId={def.id} size={36} />
                <span className="vf-bday__text">
                  <span className="vf-bday__name">{def.name}</span>
                  <span className="vf-bday__date">{birthdayLabel(def.birthday)}</span>
                </span>
                <span className="vf-bday__when">{isToday ? 'Today! Say hello' : inDaysLabel(b.inDays)}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="vq-section" aria-labelledby="vf-friends">
        <h3 id="vf-friends" className="vq-section__title">
          Neighbors
        </h3>
        <p className="vq-intro">Hearts grow when you say hello (once a day) and when you claim a neighbor's bonus quest. At 3, 6 and 10 hearts a friend has a keepsake and new things to say.</p>
        <ul className="vq-list">
          {sorted.map((def) => {
            const f = friendship[def.id] ?? 0;
            const bond = bondOf(f);
            const given = Math.min(tiers.length, milestones[def.id] ?? 0);
            return (
              <li key={def.id} className="vf-row ti-card" data-testid="vfriend-row" data-villager-id={def.id} data-tier={bond.tier} data-hearts={bond.heartsExact}>
                <VillagerPortrait villagerId={def.id} size={46} />
                <div className="vf-row__main">
                  <div className="vf-row__top">
                    <span className="vf-row__name">{def.name}</span>
                    <span className="vf-row__hearts" role="img" aria-label={bondSummary(bond)}>
                      <Hearts friendship={f} size={16} />
                    </span>
                  </div>
                  <BondLine friendship={f} testId="vfriend-next" />
                  <div className="vf-row__meta">
                    <span>Birthday {birthdayLabel(def.birthday)}</span>
                    <span data-testid="vfriend-keepsakes">
                      {given} of {tiers.length} keepsakes
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <CompanionPicker />
    </div>
  );
}
