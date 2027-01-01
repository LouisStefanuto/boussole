import { t } from '../i18n';
import { ArrowLeft, Flag, LayoutDashboard, Map as MapIcon, Printer, Radio, Route, Users } from 'lucide-react';
import { Loading, Message, Page } from '../components/layout';
import { AdminShell, SidebarLink } from './AdminShell';
import { useEventData, type EventData, type Run } from './api';
import { ControlsTab } from './ControlsTab';
import { CoursesTab } from './CoursesTab';
import { LiveTab } from './LiveTab';
import { MapTab } from './MapTab';
import { OverviewTab } from './OverviewTab';
import { PostersTab } from './PostersTab';
import { STATUS_COLORS } from './status';
import { TeamsTab } from './TeamsTab';

export interface TabProps {
  data: EventData;
  run: Run;
  reload: () => Promise<void>;
}

const TABS = {
  overview: [OverviewTab, LayoutDashboard],
  map: [MapTab, MapIcon],
  controls: [ControlsTab, Flag],
  courses: [CoursesTab, Route],
  teams: [TeamsTab, Users],
  live: [LiveTab, Radio],
  posters: [PostersTab, Printer],
} as const;

export function EventPage({ eventId, tab }: { eventId: string; tab?: string }) {
  const { data, error, run, reload } = useEventData(eventId);
  if (!data) return error ? <Page><Message>{error}</Message></Page> : <Loading />;
  const key = tab && tab in TABS ? (tab as keyof typeof TABS) : 'overview';
  const Tab = TABS[key][0];

  return (
    <AdminShell
      sidebar={
        <>
          <SidebarLink href="#/admin" icon={ArrowLeft}>{t.admin.allRaces}</SidebarLink>
          <div className="px-2.5">
            <p className="text-sm font-semibold break-words">{data.event.name}</p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span aria-hidden className="size-2 rounded-full" style={{ background: STATUS_COLORS[data.event.status] }} />
              {t.status[data.event.status]}
            </p>
          </div>
          <nav className="flex gap-0.5 overflow-x-auto md:flex-col md:overflow-visible">
            {(Object.keys(TABS) as (keyof typeof TABS)[]).map((id) => (
              <SidebarLink key={id} href={`#/admin/${eventId}/${id}`} icon={TABS[id][1]} current={id === key}>
                {t.admin.tabs[id]}
              </SidebarLink>
            ))}
          </nav>
        </>
      }
    >
      <h1 className="break-words print:hidden">{key === 'overview' ? data.event.name : t.admin.tabs[key]}</h1>
      {error && <Message className="print:hidden">{error}</Message>}
      <Tab data={data} run={run} reload={reload} />
    </AdminShell>
  );
}
