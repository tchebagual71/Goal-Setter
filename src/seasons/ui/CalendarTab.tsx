/** Month view: festivals, birthdays, travelers seen, and open tasks per day. OWNER: seasons. */
import { useMemo, useState } from 'react';
import { getVillager } from '../../content';
import { relativeDayLabel } from '../../core/time';
import type { DayKey, Task } from '../../core/types';
import { IconButton } from '../../core/ui/kit';
import { useUI } from '../../core/ui-store';
import { useProgress } from '../../progression';
import { formatDueTime, useQuests } from '../../quests';
import { isBirthdayOn } from '../../villagers';
import { env } from '../env';
import { formatDay, monthGrid, monthOf, shiftMonth, WEEKDAY_LONG, WEEKDAY_SHORT } from '../logic/calendar';
import { occurrencesBetween, type FestivalOccurrence } from '../logic/festivals';
import { useSeasons } from '../store';
import { PackIcon, PennantIcon, plural } from './bits';

function CakeIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7zM3 20h18M4 15.5c2.7 2 5.3-2 8 0s5.3-2 8 0M12 11V7.5M12 4.2v.1" />
    </svg>
  );
}

export function CalendarTab({ day: today }: { day: DayKey }) {
  const [at, setAt] = useState(() => monthOf(today));
  const [picked, setPicked] = useState<DayKey>(today);
  const weekStart = useSeasons((s) => s.weekStart);
  const visits = useSeasons((s) => s.visits);
  const tasks = useQuests((s) => s.tasks);
  // Ids of the neighbours who have moved in, so the list follows unlocks.
  const neighborIds = useProgress(() => env.neighbors().map((v) => v.id).join(','));

  const weeks = useMemo(() => monthGrid(at.year, at.month, weekStart), [at, weekStart]);
  const first = weeks[0][0];
  const last = weeks[weeks.length - 1][6];
  const festivals = useMemo(() => occurrencesBetween(env.festivals(), first, last, env.hemisphere()), [first, last]);
  const neighbors = useMemo(() => env.neighbors().filter((v) => neighborIds.split(',').includes(v.id)), [neighborIds]);
  const due = useMemo(() => {
    const m = new Map<DayKey, Task[]>();
    for (const t of tasks) if (t.status === 'open' && t.dueDate) m.set(t.dueDate, [...(m.get(t.dueDate) ?? []), t]);
    return m;
  }, [tasks]);

  const festivalOf = (d: DayKey): FestivalOccurrence | undefined => festivals.find((o) => d >= o.start && d <= o.end);
  const birthdaysOf = (d: DayKey) => neighbors.filter((v) => isBirthdayOn(v.birthday, d));
  const visitorOf = (d: DayKey) => {
    const v = visits.find((x) => x.day === d);
    return v ? env.visitors().find((x) => x.id === v.visitorId) : undefined;
  };
  const move = (by: number) => setAt((m) => shiftMonth(m.year, m.month, by));
  const monthName = formatDay(`${at.year}-${String(at.month).padStart(2, '0')}-01`, { month: 'long', year: 'numeric' });
  const names = Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);

  const pf = festivalOf(picked) ?? occurrencesBetween(env.festivals(), picked, picked, env.hemisphere())[0];
  const pb = birthdaysOf(picked);
  const pv = visitorOf(picked);
  const pt = [...(due.get(picked) ?? [])].sort((a, b) => (a.dueTime ?? '99') < (b.dueTime ?? '99') ? -1 : 1);

  return (
    <div className="sn-cal" data-testid="seasons-calendar">
      <div className="sn-cal__head">
        <IconButton label="Previous month" data-testid="calendar-prev" onClick={() => move(-1)}>
          <span aria-hidden="true">‹</span>
        </IconButton>
        <h3 aria-live="polite">{monthName}</h3>
        <IconButton label="Next month" data-testid="calendar-next" onClick={() => move(1)}>
          <span aria-hidden="true">›</span>
        </IconButton>
      </div>
      <table className="sn-cal__grid" aria-label={monthName}>
        <thead>
          <tr>
            {names.map((n) => (
              <th key={n} scope="col">
                <abbr title={WEEKDAY_LONG[n]}>{WEEKDAY_SHORT[n]}</abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((d) => {
                const f = festivalOf(d);
                const b = birthdaysOf(d);
                const v = visitorOf(d);
                const n = due.get(d)?.length ?? 0;
                const label = [
                  formatDay(d, { weekday: 'long', month: 'long', day: 'numeric' }),
                  d === today ? 'today' : '',
                  f?.festival.name ?? '',
                  ...b.map((x) => `${x.name}'s birthday`),
                  v ? `${v.name} came by` : '',
                  n ? plural(n, 'task') : ''
                ]
                  .filter(Boolean)
                  .join(', ');
                const cls = ['sn-day', monthOf(d).month !== at.month ? 'is-out' : '', d === today ? 'is-today' : '', f ? 'has-festival' : '', f?.start === d ? 'is-start' : '', f?.end === d ? 'is-end' : ''];
                return (
                  <td key={d}>
                    <button
                      type="button"
                      className={cls.filter(Boolean).join(' ')}
                      style={f ? { ['--f-main' as string]: f.festival.palette.main } : undefined}
                      aria-label={label}
                      aria-pressed={picked === d}
                      data-testid="calendar-day"
                      data-day={d}
                      onClick={() => setPicked(d)}
                    >
                      <span className="sn-day__num">{Number(d.slice(8))}</span>
                      <span className="sn-day__marks" aria-hidden="true">
                        {b.length > 0 && <CakeIcon />}
                        {v && <PackIcon size={14} />}
                        {n > 0 && <span className="sn-day__count">{n}</span>}
                      </span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="sn-legend" aria-label="Key">
        <li>
          <PennantIcon size={14} /> Festival
        </li>
        <li>
          <CakeIcon /> Birthday
        </li>
        <li>
          <PackIcon size={14} /> Traveler came by
        </li>
        <li>
          <span className="sn-day__count">2</span> Tasks
        </li>
      </ul>
      <section className="ti-card sn-dayinfo" data-testid="calendar-details" data-day={picked} aria-live="polite">
        <h3>
          {formatDay(picked, { weekday: 'long', month: 'long', day: 'numeric' })}
          {['Today', 'Tomorrow', 'Yesterday'].includes(relativeDayLabel(picked, today)) ? ` (${relativeDayLabel(picked, today).toLowerCase()})` : ''}
        </h3>
        <ul>
          {pf && (
            <li>
              <PennantIcon size={16} /> {pf.festival.name}
              {pf.start === picked ? ' begins' : ''}
            </li>
          )}
          {pb.map((v) => (
            <li key={v.id}>
              <CakeIcon size={16} /> {getVillager(v.id)?.name}&rsquo;s birthday
            </li>
          ))}
          {pv && (
            <li>
              <PackIcon size={16} /> {pv.name} the {pv.role.toLowerCase()} {picked === today ? 'is here' : 'came by'}
            </li>
          )}
          {pt.map((t) => (
            <li key={t.id}>
              <button type="button" className="sn-taskrow" data-testid="calendar-task" onClick={() => useUI.getState().openPanel('taskEditor', { taskId: t.id })}>
                <span className="sn-taskrow__dot" style={{ background: `var(--cat-${t.category})` }} aria-hidden="true" />
                <span>{t.title}</span>
                {t.dueTime && <span className="sn-taskrow__time">{formatDueTime(t.dueTime)}</span>}
              </button>
            </li>
          ))}
          {!pf && pb.length === 0 && !pv && pt.length === 0 && <li className="sn-note">Wide open. A lovely thing for a day to be.</li>}
        </ul>
      </section>
    </div>
  );
}
