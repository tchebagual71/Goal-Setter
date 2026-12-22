/** The weekly Island Gazette: the newest issue, the archive and the day it comes out. OWNER: seasons. */
import { useEffect, useState, type ReactNode } from 'react';
import { FESTIVALS, getIsland, getItem, getVillager, VISITORS, FRIENDSHIP_TIERS } from '../../content';
import { addDays, daysBetween, relativeDayLabel } from '../../core/time';
import { TASK_CATEGORIES, type DayKey, type IslandId } from '../../core/types';
import { IconButton } from '../../core/ui/kit';
import { ItemIcon } from '../../progression';
import { VillagerFace } from '../../villagers';
import { visitorAsVillager } from '../guestChat';
import { formatDay, formatRange, startOfWeek, WEEKDAY_LONG } from '../logic/calendar';
import { MIN_ISSUE_DAYS, type AheadEntry, type GazetteIssue } from '../logic/gazette';
import { useSeasons } from '../store';
import { CATEGORY_NAMES, plural } from './bits';

const nameOf = (id: string): string => getVillager(id)?.name ?? 'A neighbor';
const listOf = (a: string[]): string => (a.length < 2 ? (a[0] ?? '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

function Story({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="sn-story">
      <h4>{title}</h4>
      {children}
    </section>
  );
}

function aheadText(e: AheadEntry, printed: DayKey): string {
  const when = daysBetween(printed, e.day) <= 6 && daysBetween(printed, e.day) >= 0 ? formatDay(e.day, { weekday: 'long' }) : formatDay(e.day);
  if (e.kind === 'festival') {
    const f = FESTIVALS.find((x) => x.id === e.festivalId);
    return e.day <= printed ? `${f?.name ?? 'A festival'} is on right now. Come and see the plaza!` : `${f?.name ?? 'A festival'} begins on ${when}.`;
  }
  if (e.kind === 'birthday') return e.day === printed ? `It is ${nameOf(e.villagerId)}'s birthday today!` : `${nameOf(e.villagerId)}'s birthday is on ${when}.`;
  return e.count === 1 ? `${when}: "${e.first}".` : `${when}: "${e.first}" and ${e.count - 1} more.`;
}

function Issue({ issue, latest, weekStart }: { issue: GazetteIssue; latest: boolean; weekStart: number }) {
  const cats = TASK_CATEGORIES.filter((c) => (issue.byCategory[c] ?? 0) > 0).sort((a, b) => (issue.byCategory[b] ?? 0) - (issue.byCategory[a] ?? 0));
  const most = Math.max(1, ...cats.map((c) => issue.byCategory[c] ?? 0));
  const printed = addDays(issue.to, 1);
  const news: string[] = [
    ...issue.islands.map((id) => `${getIsland(id as IslandId).name} opened its harbor to us.`),
    ...(issue.neighbors.length ? [`${listOf(issue.neighbors.map(nameOf))} moved in. Welcome!`] : []),
    ...issue.friends.map((f) => `You and ${nameOf(f.villagerId)}: ${(FRIENDSHIP_TIERS[f.tier]?.name ?? 'closer friends').toLowerCase()} now.`),
    ...(issue.level ? [`You reached level ${issue.level}.`] : []),
    ...issue.festivals.map((f) => `${plural(f.tokens, 'token')} collected at ${FESTIVALS.find((x) => x.id === f.festivalId)?.name ?? 'the festival'}.`)
  ];
  const guests = issue.visitors.flatMap((id) => VISITORS.filter((v) => v.id === id));
  return (
    <article className="sn-paper" data-testid="gazette-issue" data-issue={issue.number}>
      <header className="sn-paper__head">
        <p className="sn-paper__title">Island Gazette</p>
        <p className="sn-paper__line">
          <span>No. {issue.number}</span>
          <span>{formatRange(issue.from, issue.to)}</span>
        </p>
      </header>
      <h3 className="sn-paper__headline">{issue.headline}</h3>

      <div className="sn-moment" data-testid="gazette-moment" data-kind={issue.moment.kind}>
        <h4>Moment of the week</h4>
        <p>{issue.moment.text}</p>
      </div>

      {issue.total > 0 ? (
        <Story title={`${plural(issue.total, 'thing')} done`}>
          <ul className="sn-cats" data-testid="gazette-categories">
            {cats.map((c) => (
              <li key={c}>
                <span>{CATEGORY_NAMES[c]}</span>
                <span className="sn-cats__track" aria-hidden="true">
                  <span style={{ width: `${((issue.byCategory[c] ?? 0) / most) * 100}%`, background: `var(--cat-${c})` }} />
                </span>
                <strong>{issue.byCategory[c]}</strong>
              </li>
            ))}
          </ul>
          <p>
            {issue.activeDays === 1 ? 'All on one good day' : `Spread over ${plural(issue.activeDays, 'day')}`}
            {issue.streak > 1 ? `, with a ${issue.streak}-day streak glowing in the window.` : '.'}
          </p>
        </Story>
      ) : (
        <Story title="A restful week">
          <p>The to-do list napped, and so did the island. Both look better for it.</p>
        </Story>
      )}

      {(issue.goalsBuilt.length > 0 || issue.goalsAdvanced.length > 0) && (
        <Story title="Big goals">
          <ul className="sn-bullets">
            {issue.goalsBuilt.map((t, i) => (
              <li key={`b${i}`}>
                <strong>{t}</strong>: finished, landmark and all!
              </li>
            ))}
            {issue.goalsAdvanced.map((g, i) => (
              <li key={`a${i}`}>
                <strong>{g.title}</strong>: {plural(g.steps, 'step')} further along.
              </li>
            ))}
          </ul>
        </Story>
      )}

      {news.length > 0 && (
        <Story title="Around the islands">
          <ul className="sn-bullets">
            {news.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </Story>
      )}

      {guests.length > 0 && (
        <Story title="Passing through">
          <ul className="sn-guests">
            {guests.map((v) => (
              <li key={v.id}>
                <VillagerFace def={visitorAsVillager(v)} size={40} />
                <span>
                  <strong>{v.name}</strong>
                  <span>{v.role}</span>
                </span>
              </li>
            ))}
          </ul>
        </Story>
      )}

      {issue.items.length > 0 && (
        <Story title={`${plural(issue.itemCount, 'new thing')} in the bag`}>
          <ul className="sn-finds" data-testid="gazette-items">
            {issue.items.map((id) => (
              <li key={id}>
                <ItemIcon itemId={id} size={48} />
                <span>{getItem(id)?.name}</span>
              </li>
            ))}
          </ul>
        </Story>
      )}

      {latest && issue.ahead.length > 0 && (
        <Story title="Looking ahead">
          <ul className="sn-bullets" data-testid="gazette-ahead">
            {issue.ahead.map((e, i) => (
              <li key={i}>{aheadText(e, startOfWeek(printed, weekStart))}</li>
            ))}
          </ul>
        </Story>
      )}
      <p className="sn-paper__signoff">{issue.signoff}</p>
    </article>
  );
}

export function GazetteTab({ day }: { day: DayKey }) {
  const issues = useSeasons((s) => s.issues);
  const weekStart = useSeasons((s) => s.weekStart);
  const since = useSeasons((s) => s.since) ?? day;
  const [at, setAt] = useState(issues.length - 1);
  const issue = issues[Math.min(at, issues.length - 1)];
  const isLatest = at >= issues.length - 1;

  useEffect(() => {
    if (isLatest) useSeasons.getState().markGazetteRead();
  }, [isLatest, issues.length]);

  // The first week start that leaves enough days to write about.
  let next = addDays(startOfWeek(day, weekStart), 7);
  const from = issues.length ? addDays(issues[issues.length - 1].to, 1) : since;
  if (daysBetween(from, next) < MIN_ISSUE_DAYS) next = addDays(next, 7);

  return (
    <div data-testid="seasons-gazette">
      {issue ? (
        <>
          {issues.length > 1 && (
            <div className="sn-cal__head sn-archive">
              <IconButton label="Older issue" data-testid="gazette-older" disabled={at <= 0} onClick={() => setAt((i) => Math.max(0, i - 1))}>
                <span aria-hidden="true">‹</span>
              </IconButton>
              <label className="sn-archive__pick">
                <span className="sr-only">Choose an issue</span>
                <select className="ti-input" data-testid="gazette-archive" value={Math.min(at, issues.length - 1)} onChange={(e) => setAt(Number(e.target.value))}>
                  {issues.map((x, i) => (
                    <option key={x.number} value={i}>
                      No. {x.number}: {formatRange(x.from, x.to)}
                    </option>
                  ))}
                </select>
              </label>
              <IconButton label="Newer issue" data-testid="gazette-newer" disabled={isLatest} onClick={() => setAt((i) => Math.min(issues.length - 1, i + 1))}>
                <span aria-hidden="true">›</span>
              </IconButton>
            </div>
          )}
          <Issue key={issue.number} issue={issue} latest={isLatest} weekStart={weekStart} />
        </>
      ) : (
        <div className="ti-card sn-empty" data-testid="gazette-empty">
          <p className="sn-paper__title">Island Gazette</p>
          <p>The first issue is still being written. It has a very nice blank page and a lot of hope.</p>
        </div>
      )}
      <div className="sn-weekstart">
        <label htmlFor="sn-weekstart">A new issue comes out every</label>
        <select id="sn-weekstart" className="ti-input" data-testid="gazette-weekday" value={weekStart} onChange={(e) => useSeasons.getState().setWeekStart(Number(e.target.value))}>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <option key={d} value={d}>
              {WEEKDAY_LONG[d]}
            </option>
          ))}
        </select>
        <p className="sn-note">
          Next one: {relativeDayLabel(next, day).toLowerCase() === 'tomorrow' ? 'tomorrow' : formatDay(next, { weekday: 'long', month: 'short', day: 'numeric' })}. If you are away that day, it waits for you.
        </p>
      </div>
    </div>
  );
}
