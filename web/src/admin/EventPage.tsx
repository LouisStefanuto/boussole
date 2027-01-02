import { t } from '../i18n';
import { Flag, LayoutDashboard, Map as MapIcon, Printer, Radio, Route, Users } from 'lucide-react';
import { Loading, Message, Page } from '../components/layout';
import { AdminShell, SidebarLink } from './AdminShell';
import { useEventData, type EventData, type Run } from './api';
import { ControlsTab } from './ControlsTab';
import { CoursesTab } from './CoursesTab';
import { LiveTab } from './LiveTab';
import { MapTab } from './MapTab';
import { OverviewTab } from './OverviewTab';
import { PostersTab } from './PostersTab';
import { RaceSwitcher } from './RaceSwitcher';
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
          <RaceSwitcher event={data.event} tab={key} />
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
      {/* The overview goes without a visible title: the sidebar already names the race. */}
      <h1 className={key === 'overview' ? 'sr-only' : 'break-words print:hidden'}>{key === 'overview' ? data.event.name : t.admin.tabs[key]}</h1>
      {error && <Message className="print:hidden">{error}</Message>}
      <Tab data={data} run={run} reload={reload} />
    </AdminShell>
  );
}
