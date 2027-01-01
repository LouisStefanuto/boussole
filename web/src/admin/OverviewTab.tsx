import { t } from '../i18n';
import { ChevronRight } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Field, Panel } from '../components/layout';
import { check, db } from './api';
import type { TabProps } from './EventPage';
import { InviteLink } from './InviteLink';
import { StatusSteps } from './StatusSteps';

/** The race itself: its status, what has been prepared and how to join it. */
export function OverviewTab({ data, run }: TabProps) {
  const { event, map, controls, courses, teams } = data;
  const update = (fields: object) => run(async () => check(await db.from('events').update(fields).eq('id', event.id)));
  const steps = [
    ['map', map ? `1:${map.scale}` : t.overviewTab.noMap],
    ['controls', controls.length],
    ['courses', courses.length],
    ['teams', teams.length],
  ] as const;

  return (
    <div className="grid max-w-5xl gap-4">
      <div className="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_18rem]">
        <StatusSteps status={event.status} onChange={(status) => update({ status })} />
        <InviteLink code={event.invite_code} status={event.status} />
      </div>
      <div className="grid gap-4 @2xl:grid-cols-2">
        <Panel>
          <h2 className="text-base">{t.overviewTab.preparation}</h2>
          <ul className="divide-y">
            {steps.map(([tab, value]) => (
              <li key={tab}>
                <a href={`#/admin/${event.id}/${tab}`} className="flex items-center gap-2 py-2 hover:text-primary">
                  <span className="flex-1">{t.admin.tabs[tab]}</span>
                  <span className="text-muted-foreground tabular-nums">{value}</span>
                  <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
                </a>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel>
          <h2 className="text-base">{t.overviewTab.details}</h2>
          <Field label={t.admin.phone}>
            <Input type="tel" defaultValue={event.contact} onBlur={(e) => e.target.value !== event.contact && update({ contact: e.target.value })} />
          </Field>
        </Panel>
      </div>
    </div>
  );
}
