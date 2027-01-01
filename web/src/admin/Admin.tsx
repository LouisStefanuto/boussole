import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { RaceEvent } from '../lib/types';
import { check, db, randomInvite } from './api';
import { EventPage } from './EventPage';

export default function Admin({ hash }: { hash: string }) {
  const [state, setState] = useState<'loading' | 'out' | 'in'>('loading');
  const [error, setError] = useState('');

  const verify = useCallback(async () => {
    const { data } = await db.auth.getSession();
    if (!data.session) return setState('out');
    const { data: admin, error } = await db.rpc('is_admin');
    if (error) setError(error.message);
    else if (!admin) setError("Ce compte n'est pas administrateur.");
    setState(admin ? 'in' : 'out');
  }, []);

  useEffect(() => {
    void verify();
  }, [verify]);

  const login = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError('');
    const { error } = await db.auth.signInWithPassword({
      email: String(form.get('email')),
      password: String(form.get('password')),
    });
    if (error) setError(error.message);
    else await verify();
  };

  if (state === 'loading') return <main className="page">Chargement…</main>;
  if (state === 'out') {
    return (
      <main className="page">
        <h1>Organisateur</h1>
        <form onSubmit={login} className="card">
          <label>E-mail<input name="email" type="email" required autoComplete="username" /></label>
          <label>Mot de passe<input name="password" type="password" required autoComplete="current-password" /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit">Se connecter</button>
        </form>
      </main>
    );
  }
  const [, , eventId, tab] = hash.split('/');
  return eventId ? <EventPage key={eventId} eventId={eventId} tab={tab} /> : <Events />;
}

function Events() {
  const [events, setEvents] = useState<RaceEvent[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setEvents(check(await db.from('events').select('*').order('created_at', { ascending: false })) as RaceEvent[]);
  }, []);
  useEffect(() => {
    load().catch((e: Error) => setError(e.message));
  }, [load]);

  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    try {
      const event = check(
        await db.from('events').insert({
          name: String(form.get('name')).trim(),
          invite_code: String(form.get('invite')).trim().toUpperCase(),
        }).select().single(),
      ) as RaceEvent;
      location.hash = `#/admin/${event.id}`;
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const remove = async (event: RaceEvent) => {
    if (!confirm(`Supprimer « ${event.name} » avec ses équipes et ses résultats ? C'est définitif.`)) return;
    try {
      const files = check(await db.storage.from('maps').list(event.id)) ?? [];
      if (files.length) check(await db.storage.from('maps').remove(files.map((f) => `${event.id}/${f.name}`)));
      check(await db.from('events').delete().eq('id', event.id));
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <main className="page wide">
      <h1>Courses</h1>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="list">
        {events.map((ev) => (
          <li key={ev.id} className="card row">
            <a href={`#/admin/${ev.id}`}>{ev.name}</a>
            <span className="badge">{ev.status}</span>
            <code>{ev.invite_code}</code>
            <button type="button" className="danger small" onClick={() => remove(ev)}>Supprimer</button>
          </li>
        ))}
      </ul>
      <form onSubmit={create} className="card">
        <h3>Nouvelle course</h3>
        <label>Nom<input name="name" required maxLength={80} /></label>
        <label>Code d'invitation<input name="invite" required pattern="[A-Za-z0-9-]{3,20}" defaultValue={randomInvite()} /></label>
        <button type="submit">Créer la course</button>
      </form>
      <button type="button" className="secondary" onClick={() => db.auth.signOut().then(() => location.reload())}>Se déconnecter</button>
    </main>
  );
}
