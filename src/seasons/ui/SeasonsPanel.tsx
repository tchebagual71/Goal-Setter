/** The Seasons panel: festival, calendar, gazette and today's traveler. OWNER: seasons. */
import { useEffect, useState } from 'react';
import { todayKey } from '../../core/time';
import { Panel, Tabs } from '../../core/ui/kit';
import { useUI } from '../../core/ui-store';
import { SEASONS_PANEL, type SeasonsTab } from '../panel-id';
import { currentFestival, unreadIssue, useSeasons, visitToday } from '../store';
import { CalendarTab } from './CalendarTab';
import { FestivalTab } from './FestivalTab';
import { GazetteTab } from './GazetteTab';
import { VisitorTab } from './VisitorTab';
import '../seasons.css';

const isTab = (x: unknown): x is SeasonsTab => x === 'festival' || x === 'calendar' || x === 'gazette' || x === 'visitor';

export function SeasonsPanel() {
  const day = useSeasons((s) => s.day) || todayKey();
  const visits = useSeasons((s) => s.visits);
  const unread = useSeasons((s) => unreadIssue(s) !== null);
  const wanted = useUI((s) => (s.panel === SEASONS_PANEL ? s.params.tab : undefined));
  const here = visitToday({ visits }, day);
  const [tab, setTab] = useState<SeasonsTab>(() => (isTab(wanted) ? wanted : unread ? 'gazette' : currentFestival(day) || !here ? 'festival' : 'visitor'));
  useEffect(() => {
    if (isTab(wanted)) setTab(wanted);
  }, [wanted]);
  const shown: SeasonsTab = tab === 'visitor' && !here ? 'festival' : tab;

  const tabs: { id: SeasonsTab; label: string }[] = [
    { id: 'festival', label: 'Festival' },
    { id: 'calendar', label: 'Calendar' },
    { id: 'gazette', label: unread && shown !== 'gazette' ? 'Gazette •' : 'Gazette' },
    ...(here ? [{ id: 'visitor' as const, label: 'Visitor' }] : [])
  ];
  return (
    <Panel title="Seasons" testId="panel-seasons" className="sn-panel">
      <Tabs tabs={tabs} value={shown} onChange={setTab} label="Seasons" />
      <div role="tabpanel" aria-label={tabs.find((t) => t.id === shown)?.label}>
        {shown === 'festival' && <FestivalTab day={day} />}
        {shown === 'calendar' && <CalendarTab day={day} />}
        {shown === 'gazette' && <GazetteTab day={day} />}
        {shown === 'visitor' && <VisitorTab day={day} />}
      </div>
    </Panel>
  );
}
