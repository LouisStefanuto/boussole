import { t } from '../i18n';
import { cn } from 'cn';
import { Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Field, Hint, Loading, Message, Panel } from '../components/layout';
import { createTeam, findRace, joinTeam, myTeams, type RaceInfo } from '../lib/player';
import { allRaces } from '../lib/store';
import type { Team } from '../lib/types';
import { JoinLayout } from './JoinLayout';
import { TeamScreen } from './TeamScreen';

export const ACTIVE = 'boussole-active-team';

interface Entry {
  id: string;
  label: string;
  /** Race code, known for the downloaded races. */
  invite?: string;
}

export function Player({ hash }: { hash: string }) {
  const invite = (new URLSearchParams(hash.split('?')[1]).get('invite') ?? '').trim().toUpperCase();
  const [teams, setTeams] = useState<Entry[] | null>(null);
  const [active, setActive] = useState(localStorage.getItem(ACTIVE) ?? '');
  const [adding, setAdding] = useState(false);

  const select = useCallback((id: string) => {
    localStorage.setItem(ACTIVE, id);
    setActive(id);
    setAdding(false);
  }, []);

  const load = useCallback(async () => {
    const entries = new Map<string, Entry>();
    for (const r of await allRaces()) {
      entries.set(r.bundle.team.id, { id: r.bundle.team.id, label: `${r.bundle.event.name} · ${r.bundle.team.name}`, invite: r.bundle.event.invite_code });
    }
    if (entries.size) setTeams([...entries.values()]);
    try {
      for (const t of await myTeams()) {
        if (!entries.has(t.id)) entries.set(t.id, { id: t.id, label: t.name });
      }
      setTeams([...entries.values()]);
    } catch {
      // Offline: the races already downloaded are enough.
      setTeams([...entries.values()]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, active]);

  /** Closes the registration: a followed link is forgotten, so it does not open again. */
  const leave = useCallback(() => {
    setAdding(false);
    if (invite) location.replace('#/play');
  }, [invite]);

  // A link to a race already on the phone goes straight to it, even offline.
  const linked = invite ? teams?.find((t) => t.invite === invite)?.id : undefined;
  useEffect(() => {
    if (!linked) return;
    select(linked);
    leave();
  }, [linked, select, leave]);

  if (teams === null || linked) return <Loading />;
  const current = teams.find((t) => t.id === active) ?? teams[0];

  if (!current || adding || invite) {
    return (
      <Register
        invite={invite}
        onDone={(team) => {
          select(team.id);
          leave();
        }}
        onCancel={current ? leave : undefined}
      />
    );
  }

  return (
    <TeamScreen
      key={current.id}
      teamId={current.id}
      switcher={
        <div className="grid gap-2 border-b pb-4">
          <Field label={t.register.activeRace}>
            <NativeSelect value={current.id} onChange={(e) => select(e.target.value)}>
              {teams.map((t) => <NativeSelectOption key={t.id} value={t.id}>{t.label}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Button type="button" variant="ghost" size="sm" className="-ml-3 justify-self-start" onClick={() => setAdding(true)}>
            <Plus aria-hidden /> {t.register.joinAnother}
          </Button>
        </div>
      }
    />
  );
}

interface Race extends RaceInfo {
  invite: string;
}

/** Two-step registration: the race code, then the team. A link skips the first step. */
function Register({ invite, onDone, onCancel }: {
  invite: string;
  onDone: (team: Team) => void;
  onCancel?: () => void;
}) {
  const [race, setRace] = useState<Race | null>(null);
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [role, setRole] = useState<'follower' | 'captain'>('follower');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const draft = race?.status === 'draft';
  const closed = race?.status === 'finished';

  const attempt = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(navigator.onLine ? (err as Error).message : t.register.offline);
    } finally {
      setBusy(false);
    }
  };

  const show = (code: string, found: RaceInfo) => {
    setRace({ invite: code, ...found });
    // A finished race only lets an existing team change phones.
    setMode(found.status === 'finished' ? 'join' : 'create');
  };

  const followed = useRef('');
  useEffect(() => {
    if (!invite || followed.current === invite) return;
    followed.current = invite;
    void attempt(async () => {
      const found = await findRace(invite);
      const mine = (await myTeams()).find((team) => team.event_id === found.id);
      if (mine) onDone(mine);
      else show(invite, found);
    });
  }, [invite]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '').trim();
    void attempt(async () => {
      if (!race) {
        const code = value('invite').toUpperCase();
        show(code, await findRace(code));
      } else if (mode === 'create') {
        const members = value('members').split(/[,\n]/).map((m) => m.trim()).filter(Boolean);
        onDone(await createTeam(race.invite, value('name'), value('captain'), members));
      } else {
        onDone(await joinTeam(race.invite, value('code'), role === 'captain'));
      }
    });
  };

  const back = () => {
    setRace(null);
    setError('');
  };

  return (
    <JoinLayout back={onCancel}>
        {race && (
          <>
            <div className="flex items-center justify-between gap-3">
              <h2>{race.name}</h2>
              <Button type="button" variant="ghost" size="sm" onClick={back}>{t.register.changeRace}</Button>
            </div>
            {closed && <Hint>{t.register.closed}</Hint>}
            {!draft && !closed && (
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1">
                {([['create', t.register.createTab], ['join', t.register.joinTab]] as const).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={mode === id} onClick={() => { setMode(id); setError(''); }}
                    className={cn('rounded-lg px-2 py-2 text-sm font-medium', mode === id ? 'bg-card shadow-sm' : 'text-muted-foreground')}>
                    {label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        <Panel>
          {race && draft ? (
            <div className="grid gap-4">
              <h3>{t.register.notOpen}</h3>
              <Hint>{t.register.notOpenHint}</Hint>
              {error && <Message>{error}</Message>}
              <Button type="button" disabled={busy} onClick={() => attempt(async () => show(race.invite, await findRace(race.invite)))}>{t.register.checkAgain}</Button>
            </div>
          ) : (
            // The key stops input from carrying over between forms.
            <form key={race ? mode : 'race'} onSubmit={submit} className="grid gap-4">
              {!race ? (
                <Field label={t.register.raceCode}><Input name="invite" required autoFocus placeholder="ABC123" defaultValue={invite} autoCapitalize="characters" autoComplete="off" /></Field>
              ) : mode === 'create' ? (
                <>
                  <Field label={t.register.teamName}><Input name="name" required maxLength={40} autoComplete="off" /></Field>
                  <Field label={t.register.captain}><Input name="captain" required maxLength={40} autoComplete="off" /></Field>
                  <Field label={t.register.teammates}><Input name="members" autoComplete="off" /></Field>
                  <Hint>{t.register.captainPhone}</Hint>
                </>
              ) : (
                <>
                  <Field label={t.register.teamCode}><Input name="code" required autoCapitalize="characters" autoComplete="off" /></Field>
                  <fieldset className="grid gap-2">
                    <legend className="mb-2 text-sm font-medium">{t.register.role}</legend>
                    {(['follower', 'captain'] as const).map((id) => (
                      <label key={id} className="flex items-center gap-2 text-sm">
                        <input type="radio" name="role" className="size-4 accent-primary" checked={role === id} onChange={() => setRole(id)} />
                        {t.register.roles[id]}
                      </label>
                    ))}
                  </fieldset>
                  <Hint>{t.register.roleHints[role]}</Hint>
                </>
              )}
              {error && <Message>{error}</Message>}
              <Button type="submit" disabled={busy}>{!race ? t.register.continue : mode === 'create' ? t.register.create : t.register.join}</Button>
            </form>
          )}
        </Panel>
    </JoinLayout>
  );
}
