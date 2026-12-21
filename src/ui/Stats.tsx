/** Stats: a gentle look back at everything you've done. */
import { useMemo, type ReactNode } from 'react';
import { addDays, weekdayOf } from '../core/time';
import { TASK_CATEGORIES } from '../core/types';
import { CoinIcon, Panel, StarIcon } from '../core/ui/kit';
import { levelForXp, useProgress } from '../progression';
import { GOAL_COMPLETE_REWARD, selectStats, tasksCompletedOn, useQuests, type QuestsData } from '../quests';
import { CATEGORY_LABEL, WEEKDAY_SHORT, useToday } from './hooks';
import { CATEGORY_ICON, Icon } from './icons';

/** Coins paid for each level-up (GDD §5.3). Progression pays it once per level and records how far in `levelRewardedUpTo`. */
const LEVEL_UP_COINS = 50;

/**
 * Lifetime coins earned, from what the quests log and progression's public state expose: task rewards,
 * goal rewards and level-up rewards. Coins from sources that keep no history (villager quest claims) are
 * not itemized anywhere, so the figure is floored at the current balance: it can never read lower than
 * what the player is holding.
 */
export function lifetimeCoinsEarned(qs: Pick<QuestsData, 'completions' | 'goals'>, wallet: { coins: number; levelRewardedUpTo: number; coinsSpent?: number }): number {
  const fromTasks = qs.completions.reduce((sum, c) => sum + c.reward.coins, 0);
  const fromGoals = qs.goals.filter((g) => g.rewardClaimed).length * GOAL_COMPLETE_REWARD.coins;
  const fromLevels = Math.max(0, wallet.levelRewardedUpTo - 1) * LEVEL_UP_COINS;
  // Balance + everything ever spent is exact from the moment spending is tracked; the itemized sum covers older saves.
  return Math.max(wallet.coins + (wallet.coinsSpent ?? 0), fromTasks + fromGoals + fromLevels);
}

export function StatsPanel() {
  const qs = useQuests();
  const today = useToday();
  const xp = useProgress((s) => s.xp);
  const stars = useProgress((s) => s.stars);
  const stats = useMemo(() => selectStats(qs), [qs]);
  const coins = useProgress((s) => s.coins);
  const levelRewardedUpTo = useProgress((s) => s.levelRewardedUpTo);
  const coinsSpent = useProgress((s) => s.coinsSpent);
  const lifetimeCoins = useMemo(() => lifetimeCoinsEarned(qs, { coins, levelRewardedUpTo, coinsSpent }), [qs, coins, levelRewardedUpTo, coinsSpent]);
  const week = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const day = addDays(today, i - 6);
        return { day, count: tasksCompletedOn(qs, day), wd: WEEKDAY_SHORT[weekdayOf(day)] };
      }),
    [qs, today]
  );
  const maxWeek = Math.max(1, ...week.map((d) => d.count));
  const maxCat = Math.max(1, ...TASK_CATEGORIES.map((c) => stats.byCategory[c]));
  const lvl = levelForXp(xp);

  const tiles: { label: string; value: number | string; icon: ReactNode }[] = [
    { label: 'Done today', value: stats.today, icon: <Icon name="check" size={20} /> },
    { label: 'This week', value: stats.week, icon: <Icon name="calendar" size={20} /> },
    { label: 'All time', value: stats.allTime, icon: <Icon name="sparkle" size={20} /> },
    { label: 'Current streak', value: `${stats.currentStreak}d`, icon: <Icon name="flame" size={20} /> },
    { label: 'Best streak', value: `${stats.bestStreak}d`, icon: <Icon name="flame" size={20} /> },
    { label: 'Goals built', value: stats.goalsCompleted, icon: <Icon name="flag" size={20} /> },
    { label: 'Level', value: lvl.level, icon: <Icon name="bolt" size={20} /> },
    { label: 'Coins earned', value: lifetimeCoins, icon: <CoinIcon size={20} /> },
    { label: 'Lifetime stars', value: stars, icon: <StarIcon size={20} /> }
  ];

  return (
    <Panel
      title={
        <span className="ql-title">
          <Icon name="chart" size={24} /> Your Stats
        </span>
      }
      testId="stats-panel"
      bodyFocusable
    >
      <ul className="sx-tiles">
        {tiles.map((t) => (
          <li key={t.label} className="sx-tile" data-testid={`stat-${t.label.toLowerCase().replace(/\s+/g, '-')}`}>
            <span className="sx-tile__icon">{t.icon}</span>
            <span className="sx-tile__value">{t.value}</span>
            <span className="sx-tile__label">{t.label}</span>
          </li>
        ))}
      </ul>

      <h3 className="ql-section">Last 7 days</h3>
      <figure className="sx-week">
        <svg viewBox="0 0 280 120" className="sx-week__svg" role="img" aria-label={`Tasks completed in the last 7 days: ${week.map((d) => `${d.count}`).join(', ')}`}>
          {week.map((d, i) => {
            const h = (d.count / maxWeek) * 78;
            const x = 12 + i * 38;
            const isToday = d.day === today;
            return (
              <g key={d.day}>
                <rect x={x} y={92 - 78} width="26" height="78" rx="9" fill="var(--c-panel-2)" />
                <rect x={x} y={92 - Math.max(h, d.count > 0 ? 8 : 0)} width="26" height={Math.max(h, d.count > 0 ? 8 : 0)} rx="9" fill={isToday ? 'var(--c-mint-deep)' : 'var(--c-mint)'} />
                <text x={x + 13} y={108} textAnchor="middle" className="sx-week__wd">
                  {d.wd}
                </text>
                {d.count > 0 && (
                  <text x={x + 13} y={92 - Math.max(h, 8) - 4} textAnchor="middle" className="sx-week__n">
                    {d.count}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </figure>

      <h3 className="ql-section">By category</h3>
      <ul className="sx-cats">
        {TASK_CATEGORIES.map((c) => (
          <li key={c} className="sx-cat" style={{ ['--cat' as string]: `var(--cat-${c})` }}>
            <span className="sx-cat__label">
              <Icon name={CATEGORY_ICON[c]} size={16} />
              {CATEGORY_LABEL[c]}
            </span>
            <span className="sx-cat__bar" aria-hidden="true">
              <span style={{ width: `${(stats.byCategory[c] / maxCat) * 100}%` }} />
            </span>
            <span className="sx-cat__n">{stats.byCategory[c]}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
