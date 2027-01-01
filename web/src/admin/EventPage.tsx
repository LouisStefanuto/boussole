import type { Status } from '../lib/types';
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
  carte: ['Carte', MapTab],
  bornes: ['Bornes', ControlsTab],
  parcours: ['Parcours', CoursesTab],
  equipes: ['Équipes', TeamsTab],
  direct: ['Direct', LiveTab],
  affiches: ['Affiches', PostersTab],
} as const;

const STATUS: Record<Status, string> = {
  draft: 'Brouillon',
  open: 'Inscriptions ouvertes',
  running: 'Course en cours',
  finished: 'Terminée',
};

export function EventPage({ eventId, tab }: { eventId: string; tab?: string }) {
  const { data, error, run, reload } = useEventData(eventId);
  if (!data) return <main className="page">{error || 'Chargement…'}</main>;
  const key = tab && tab in TABS ? (tab as keyof typeof TABS) : 'carte';
  const Tab = TABS[key][1];
  const update = (fields: object) => run(async () => check(await db.from('events').update(fields).eq('id', eventId)));

  return (
    <main className="page wide">
      <div className="no-print">
        <a href="#/admin">← Toutes les courses</a>
        <h1>{data.event.name}</h1>
        <div className="row">
          <label>
            État
            <select value={data.event.status} onChange={(e) => update({ status: e.target.value })}>
              {Object.entries(STATUS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            Téléphone de l'organisateur
            <input type="tel" defaultValue={data.event.contact} onBlur={(e) => e.target.value !== data.event.contact && update({ contact: e.target.value })} />
          </label>
          <p>
            Lien d'inscription : <a href={`#/?invite=${data.event.invite_code}`}>{`${location.origin}/#/?invite=${data.event.invite_code}`}</a>
          </p>
        </div>
        <nav className="tabs">
          {Object.entries(TABS).map(([id, [label]]) => (
            <a key={id} href={`#/admin/${eventId}/${id}`} className={id === key ? 'on' : ''}>{label}</a>
          ))}
        </nav>
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <Tab data={data} run={run} reload={reload} />
    </main>
  );
}
