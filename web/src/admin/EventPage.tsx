import { LanguagePicker } from '../components/LanguagePicker';
import { t } from '../i18n';
import { cn } from 'cn';
import { ArrowLeft, Flag, Map as MapIcon, Printer, Radio, Route, Users } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Field, Loading, Message, Page, Panel, HomeLink } from '../components/layout';
import { check, db, useEventData, type EventData, type Run } from './api';
import { ControlsTab } from './ControlsTab';
import { CoursesTab } from './CoursesTab';
import { LiveTab } from './LiveTab';
import { MapTab } from './MapTab';
import { PostersTab } from './PostersTab';
import { TeamsTab } from './TeamsTab';

export interface TabProps {
  data: EventData;
  run: Run;
  reload: () => Promise<void>;
}

const TABS = {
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
  const key = tab && tab in TABS ? (tab as keyof typeof TABS) : 'map';
  const Tab = TABS[key][0];
  const update = (fields: object) => run(async () => check(await db.from('events').update(fields).eq('id', eventId)));

  const inviteLink = `${location.origin}/#/?invite=${data.event.invite_code}`;

  return (
    <Page wide>
      <div className="grid gap-4 print:hidden">
        <header className="grid gap-1">
          <div className="flex items-center justify-between gap-3">
            <a href="#/admin" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft aria-hidden className="size-4" /> {t.admin.allRaces}
            </a>
            <div className="flex items-center gap-1">
              <HomeLink />
              <LanguagePicker />
            </div>
          </div>
          <h1>{data.event.name}</h1>
        </header>
        <Panel>
          <div className="grid gap-3 md:grid-cols-[14rem_14rem_minmax(0,1fr)] md:items-end">
            <Field label={t.admin.status}>
              <NativeSelect value={data.event.status} onChange={(e) => update({ status: e.target.value })}>
                {Object.entries(t.status).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
            <Field label={t.admin.phone}>
              <Input type="tel" defaultValue={data.event.contact} onBlur={(e) => e.target.value !== data.event.contact && update({ contact: e.target.value })} />
            </Field>
            <p className="min-w-0 text-sm break-all">
              <span className="font-medium">{t.admin.registrationLink}</span>
              <a href={`#/?invite=${data.event.invite_code}`} className="block py-1 text-primary underline underline-offset-2">{inviteLink}</a>
            </p>
          </div>
        </Panel>
        <nav className="flex gap-1 overflow-x-auto border-b">
          {(Object.keys(TABS) as (keyof typeof TABS)[]).map((id) => [id, TABS[id][1]] as const).map(([id, Icon]) => (
            <a key={id} href={`#/admin/${eventId}/${id}`} aria-current={id === key ? 'page' : undefined}
              className={cn(
                'flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap',
                id === key ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon aria-hidden className="size-4" /> {t.admin.tabs[id]}
            </a>
          ))}
        </nav>
        {error && <Message>{error}</Message>}
      </div>
      <Tab data={data} run={run} reload={reload} />
    </Page>
  );
}
