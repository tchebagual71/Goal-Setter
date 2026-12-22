/** Stats: a gentle look back at everything you've done. */
import { useMemo, type ReactNode } from 'react';
import { addDays, weekdayOf } from '../core/time';
import { TASK_CATEGORIES } from '../core/types';
import { CoinIcon, Panel, StarIcon } from '../core/ui/kit';
import { levelForXp, useProgress } from '../progression';
import { buildHeatMap, GOAL_COMPLETE_REWARD, HEATMAP_WEEKS, selectStats, useQuests, type HeatCell, type QuestsData } from '../quests';
import { CATEGORY_LABEL, WEEKDAY_LONG, WEEKDAY_SHORT, pluralize, useToday } from './hooks';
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
  // Slices, not the whole store: Stats re-renders when a count changes, not when a task is renamed or re-sorted.
  const dailyCounts = useQuests((s) => s.dailyCounts);
  const categoryCounts = useQuests((s) => s.categoryCounts);
  const goals = useQuests((s) => s.goals);
  const streak = useQuests((s) => s.streak);
  const completions = useQuests((s) => s.completions);
  const today = useToday();
  const xp = useProgress((s) => s.xp);
  const stars = useProgress((s) => s.stars);
  const stats = useMemo(() => selectStats({ dailyCounts, categoryCounts, goals, streak }), [dailyCounts, categoryCounts, goals, streak]);
  const coins = useProgress((s) => s.coins);
  const levelRewardedUpTo = useProgress((s) => s.levelRewardedUpTo);
  const coinsSpent = useProgress((s) => s.coinsSpent);
  const lifetimeCoins = useMemo(() => lifetimeCoinsEarned({ completions, goals }, { coins, levelRewardedUpTo, coinsSpent }), [completions, goals, coins, levelRewardedUpTo, coinsSpent]);
  const week = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const day = addDays(today, i - 6);
        return { day, count: dailyCounts[day] ?? 0, wd: WEEKDAY_SHORT[weekdayOf(day)] };
      }),
    [dailyCounts, today]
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

      <CompletionHeatMap dailyCounts={dailyCounts} today={today} />

      <h3 className="ql-section">By category</h3>
      <ul className="sx-cats">
        {TASK_CATEGORIES.map((c) => (
          <li key={c} className="sx-cat" style={{ ['--cat' as string]: `var(--cat-${c})` }}>
            <span className="sx-cat__label">
              <Icon name={CATEGORY_ICON[c]} size={16} />
              {CATEGORY_LABEL[c]}
            </span>
            <span className="sx-cat__bar" aria-hidden="true">
              <span style={{ transform: `translateX(${(stats.byCategory[c] / maxCat) * 100 - 100}%)` }} />
            </span>
            <span className="sx-cat__n">{stats.byCategory[c]}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function longDate(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}
function shortDate(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** What a cell says to a screen reader and in its tooltip: the date and the count, in words. */
export function heatCellLabel(cell: HeatCell): string {
  if (cell.future) return `${longDate(cell.day)}: still to come`;
  return `${longDate(cell.day)}: ${cell.count === 0 ? 'nothing checked off' : `${pluralize(cell.count, 'task')} done`}${cell.today ? ' (today)' : ''}`;
}

/**
 * A calendar of the last 12 weeks: one row per week, one column per weekday. Every day shows its count as a
 * number (the shade only repeats it), and each cell carries the full date and count as its label.
 */
export function CompletionHeatMap({ dailyCounts, today }: { dailyCounts: Record<string, number>; today: string }) {
  const map = useMemo(() => buildHeatMap(dailyCounts, today, HEATMAP_WEEKS), [dailyCounts, today]);
  return (
    <section className="sx-heat" aria-labelledby="sx-heat-title" data-testid="stats-heatmap">
      <h3 className="ql-section" id="sx-heat-title">
        Last {HEATMAP_WEEKS} weeks
      </h3>
      <p className="sx-heat__sum" data-testid="stats-heatmap-summary">
        {map.total === 0
          ? 'A fresh calendar. Every task you check off lights up its day.'
          : `${pluralize(map.total, 'task')} done on ${pluralize(map.activeDays, 'day')}. Every one of them counts.`}
      </p>
      <table className="sx-heat__table">
        <caption className="sr-only">Tasks completed per day over the last {HEATMAP_WEEKS} weeks, one row per week, oldest first</caption>
        <thead>
          <tr>
            <th scope="col" className="sx-heat__corner">
              <span className="sr-only">Week of</span>
            </th>
            {WEEKDAY_SHORT.map((d, i) => (
              <th key={i} scope="col" className="sx-heat__wd" abbr={WEEKDAY_LONG[i]}>
                <span aria-hidden="true">{d}</span>
                <span className="sr-only">{WEEKDAY_LONG[i]}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {map.weeks.map((week) => (
            <tr key={week[0].day}>
              <th scope="row" className="sx-heat__week">
                {shortDate(week[0].day)}
              </th>
              {week.map((c) => (
                <td key={c.day} className="sx-heat__td">
                  <span
                    className={`sx-heat__cell sx-heat__cell--${c.level}${c.today ? ' is-today' : ''}${c.future ? ' is-future' : ''}`}
                    data-testid="heat-cell"
                    data-day={c.day}
                    data-count={c.count}
                    data-level={c.level}
                    title={heatCellLabel(c)}
                  >
                    <span aria-hidden="true">{c.future ? '' : c.count > 0 ? (c.count > 99 ? '99+' : c.count) : '·'}</span>
                    <span className="sr-only">{heatCellLabel(c)}</span>
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="sx-heat__legend" aria-hidden="true">
        <span>Quieter</span>
        {[0, 1, 2, 3, 4].map((l) => (
          <span key={l} className={`sx-heat__cell sx-heat__cell--${l} sx-heat__swatch`} />
        ))}
        <span>Busier</span>
        <span className="sx-heat__legend-today">
          <span className="sx-heat__cell sx-heat__cell--0 sx-heat__swatch is-today" /> Today
        </span>
      </p>
    </section>
  );
}
