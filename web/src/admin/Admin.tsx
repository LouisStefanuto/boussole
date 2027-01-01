import { LogOut, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Brand, Field, Loading, Message, Page, Panel } from '../components/layout';
import type { RaceEvent } from '../lib/types';
import { check, db, randomInvite } from './api';
import { EventPage } from './EventPage';
import { STATUS } from './status';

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

  if (state === 'loading') return <Loading />;
  if (state === 'out') {
    return (
      <Page className="max-w-sm pt-16">
        <Brand>Organisateur</Brand>
        <Panel>
          <form onSubmit={login} className="grid gap-4">
            <Field label="E-mail"><Input name="email" type="email" required autoComplete="username" /></Field>
            <Field label="Mot de passe"><Input name="password" type="password" required autoComplete="current-password" /></Field>
            {error && <Message>{error}</Message>}
            <Button type="submit">Se connecter</Button>
          </form>
        </Panel>
      </Page>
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
    <Page wide className="max-w-3xl">
      <div className="flex items-center justify-between gap-3">
        <Brand>Courses</Brand>
        <Button type="button" variant="ghost" onClick={() => db.auth.signOut().then(() => location.reload())}>
          <LogOut aria-hidden /> Se déconnecter
        </Button>
      </div>
      {error && <Message>{error}</Message>}
      <ul className="grid gap-2">
        {events.map((ev) => (
          <li key={ev.id}>
            <Panel className="flex-row flex-wrap items-center py-3">
              <a href={`#/admin/${ev.id}`} className="min-w-0 flex-1 text-base font-semibold text-primary hover:underline">{ev.name}</a>
              <Badge variant={ev.status === 'running' ? 'default' : 'secondary'}>{STATUS[ev.status]}</Badge>
              <code className="text-muted-foreground">{ev.invite_code}</code>
              <Button type="button" variant="destructive" size="sm" onClick={() => remove(ev)}><Trash2 aria-hidden /> Supprimer</Button>
            </Panel>
          </li>
        ))}
      </ul>
      <Panel>
        <h2>Nouvelle course</h2>
        <form onSubmit={create} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Nom"><Input name="name" required maxLength={80} /></Field>
          <Field label="Code d'invitation"><Input name="invite" required pattern="[A-Za-z0-9-]{3,20}" defaultValue={randomInvite()} /></Field>
          <Button type="submit"><Plus aria-hidden /> Créer la course</Button>
        </form>
      </Panel>
    </Page>
  );
}
