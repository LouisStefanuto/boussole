import { t } from '../i18n';
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { check, db } from './api';
import type { TabProps } from './EventPage';

/** The race itself: its status, how to join it, and what has been prepared. */
export function OverviewTab({ data, run }: TabProps) {
  const { event, map, controls, courses, teams } = data;
  const update = (fields: object) => run(async () => check(await db.from('events').update(fields).eq('id', event.id)));
  const invite = `#/?invite=${event.invite_code}`;
  const steps = [
    ['map', map ? `1:${map.scale}` : t.overviewTab.noMap],
    ['controls', controls.length],
    ['courses', courses.length],
    ['teams', teams.length],
  ] as const;

  return (
    <div className="grid max-w-2xl gap-8">
      <div className="divide-y border-y">
        <Row label={t.admin.status}>
          <NativeSelect value={event.status} onChange={(e) => update({ status: e.target.value })}>
            {Object.entries(t.status).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
          </NativeSelect>
        </Row>
        <Row label={t.admin.phone}>
          <Input type="tel" defaultValue={event.contact} onBlur={(e) => e.target.value !== event.contact && update({ contact: e.target.value })} />
        </Row>
        <div className="grid gap-1 py-3 text-sm sm:grid-cols-[14rem_minmax(0,1fr)] sm:gap-4">
          <span className="font-medium">{t.admin.registrationLink}</span>
          <a href={invite} className="break-all text-primary underline underline-offset-2">{`${location.origin}/${invite}`}</a>
        </div>
      </div>
      <section className="grid gap-2">
        <h2>{t.overviewTab.preparation}</h2>
        <ul className="divide-y border-y">
          {steps.map(([tab, value]) => (
            <li key={tab}>
              <a href={`#/admin/${event.id}/${tab}`} className="flex items-center gap-3 py-3 text-sm hover:bg-muted">
                <span className="flex-1 font-medium">{t.admin.tabs[tab]}</span>
                <span className="text-muted-foreground tabular-nums">{value}</span>
                <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid items-center gap-1 py-3 text-sm sm:grid-cols-[14rem_minmax(0,1fr)] sm:gap-4">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}
