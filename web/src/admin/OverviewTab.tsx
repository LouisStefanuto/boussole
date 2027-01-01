import { t } from '../i18n';
import { ChevronRight } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Field, Panel } from '../components/layout';
import { check, db } from './api';
import type { TabProps } from './EventPage';
import { StatusSteps } from './StatusSteps';

/** The race itself: its status, what has been prepared and how to join it. */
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
    <div className="grid max-w-3xl gap-4">
      <StatusSteps status={event.status} onChange={(status) => update({ status })} />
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
          <p className="min-w-0 break-all">
            <span className="font-medium">{t.admin.registrationLink}</span>
            <a href={invite} className="block py-1 text-primary underline underline-offset-2">{`${location.origin}/${invite}`}</a>
          </p>
        </Panel>
      </div>
    </div>
  );
}
