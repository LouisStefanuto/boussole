import { LanguagePicker } from '../components/LanguagePicker';
import { serverMessage, t } from '../i18n';
import { LogOut, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Brand, Field, HomeLink, Loading, Message, Page, Panel } from '../components/layout';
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
    else if (!admin) setError(t.admin.notAdmin);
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
    if (error) setError(serverMessage(error.message));
    else await verify();
  };

  if (state === 'loading') return <Loading />;
  if (state === 'out') {
    return (
      <Page className="max-w-sm pt-16">
        <div className="flex items-center justify-between gap-3">
          <Brand>{t.admin.organiser}</Brand>
          <div className="flex items-center gap-1">
            <HomeLink />
            <LanguagePicker />
          </div>
        </div>
        <Panel>
          <form onSubmit={login} className="grid gap-4">
            <Field label={t.admin.email}><Input name="email" type="email" required autoComplete="username" /></Field>
            <Field label={t.admin.password}><Input name="password" type="password" required autoComplete="current-password" /></Field>
            {error && <Message>{error}</Message>}
            <Button type="submit">{t.admin.signIn}</Button>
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
    if (!confirm(t.admin.confirmDeleteRace(event.name))) return;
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
        <Brand>{t.admin.races}</Brand>
        <div className="ml-auto flex items-center gap-1">
          <HomeLink />
          <LanguagePicker />
        </div>
        <Button type="button" variant="ghost" onClick={() => db.auth.signOut().then(() => location.reload())}>
          <LogOut aria-hidden /> {t.admin.signOut}
        </Button>
      </div>
      {error && <Message>{error}</Message>}
      <ul className="grid gap-2">
        {events.map((ev) => (
          <li key={ev.id}>
            <Panel className="flex-row flex-wrap items-center py-3">
              <a href={`#/admin/${ev.id}`} className="min-w-0 flex-1 text-base font-semibold text-primary hover:underline">{ev.name}</a>
              <Badge variant={ev.status === 'running' ? 'default' : 'secondary'}>{t.status[ev.status]}</Badge>
              <code className="text-muted-foreground">{ev.invite_code}</code>
              <Button type="button" variant="destructive" size="sm" onClick={() => remove(ev)}><Trash2 aria-hidden /> {t.common.delete}</Button>
            </Panel>
          </li>
        ))}
      </ul>
      <Panel>
        <h2>{t.admin.newRace}</h2>
        <form onSubmit={create} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label={t.admin.name}><Input name="name" required maxLength={80} /></Field>
          <Field label={t.admin.inviteCode}><Input name="invite" required pattern="[A-Za-z0-9-]{3,20}" defaultValue={randomInvite()} /></Field>
          <Button type="submit"><Plus aria-hidden /> {t.admin.createRace}</Button>
        </form>
      </Panel>
    </Page>
  );
}
