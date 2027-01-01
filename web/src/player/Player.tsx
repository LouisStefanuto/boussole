import { cn } from 'cn';
import { Plus } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Brand, Field, Hint, Loading, Message, Page, Panel } from '../components/layout';
import { createTeam, findRace, joinTeam, myTeams } from '../lib/player';
import { allRaces } from '../lib/store';
import type { Team } from '../lib/types';
import { TeamScreen } from './TeamScreen';

const ACTIVE = 'boussole-active-team';

interface Entry {
  id: string;
  label: string;
}

export function Player({ hash }: { hash: string }) {
  const invite = new URLSearchParams(hash.split('?')[1]).get('invite') ?? '';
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
      entries.set(r.bundle.team.id, { id: r.bundle.team.id, label: `${r.bundle.event.name} · ${r.bundle.team.name}` });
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

  if (teams === null) return <Loading />;
  const current = teams.find((t) => t.id === active) ?? teams[0];

  if (!current || adding) {
    return (
      <Register
        invite={invite}
        onDone={(team) => {
          select(team.id);
          history.replaceState(null, '', location.pathname);
        }}
        onCancel={current ? () => setAdding(false) : undefined}
      />
    );
  }

  return (
    <TeamScreen
      key={current.id}
      teamId={current.id}
      switcher={
        <div className="grid gap-2 border-b pb-4">
          <Field label="Active race">
            <NativeSelect value={current.id} onChange={(e) => select(e.target.value)}>
              {teams.map((t) => <NativeSelectOption key={t.id} value={t.id}>{t.label}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Button type="button" variant="ghost" size="sm" className="-ml-3 justify-self-start" onClick={() => setAdding(true)}>
            <Plus aria-hidden /> Join another race
          </Button>
        </div>
      }
    />
  );
}

interface Race {
  invite: string;
  name: string;
}

/** Two-step registration: the race code, then the team. */
function Register({ invite, onDone, onCancel }: {
  invite: string;
  onDone: (team: Team) => void;
  onCancel?: () => void;
}) {
  const [race, setRace] = useState<Race | null>(null);
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '').trim();
    setBusy(true);
    setError('');
    try {
      if (!race) {
        const code = value('invite').toUpperCase();
        setRace({ invite: code, name: await findRace(code) });
      } else if (mode === 'create') {
        const members = value('members').split(/[,\n]/).map((m) => m.trim()).filter(Boolean);
        onDone(await createTeam(race.invite, value('name'), members));
      } else {
        onDone(await joinTeam(race.invite, value('code')));
      }
    } catch (err) {
      setError(navigator.onLine ? (err as Error).message : 'You need a network connection to register.');
    } finally {
      setBusy(false);
    }
  };

  const back = () => {
    setRace(null);
    setError('');
  };

  return (
    <Page>
      <Brand>Boussole</Brand>
      {race && (
        <>
          <div className="flex items-center justify-between gap-3">
            <h2>{race.name}</h2>
            <Button type="button" variant="ghost" size="sm" onClick={back}>Change race</Button>
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1">
            {([['create', 'Create a team'], ['join', 'Join a team']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={mode === id} onClick={() => { setMode(id); setError(''); }}
                className={cn('rounded-lg px-2 py-2 text-sm font-medium', mode === id ? 'bg-card shadow-sm' : 'text-muted-foreground')}>
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      <Panel>
        {/* The key stops input from carrying over between forms. */}
        <form key={race ? mode : 'race'} onSubmit={submit} className="grid gap-4">
          {!race ? (
            <Field label="Race code"><Input name="invite" required defaultValue={invite} autoCapitalize="characters" autoComplete="off" /></Field>
          ) : mode === 'create' ? (
            <>
              <Field label="Team name"><Input name="name" required maxLength={40} autoComplete="off" /></Field>
              <Field label="Teammates (comma-separated)"><Input name="members" autoComplete="off" /></Field>
              <Hint>One phone per team. During the race, its GPS position is sent to the organiser, then deleted after the event.</Hint>
            </>
          ) : (
            <>
              <Field label="Team code"><Input name="code" required autoCapitalize="characters" autoComplete="off" /></Field>
              <Hint>Takes the team over on this phone. The old phone will no longer be able to send.</Hint>
            </>
          )}
          {error && <Message>{error}</Message>}
          <Button type="submit" disabled={busy}>{!race ? 'Continue' : mode === 'create' ? 'Create the team' : 'Take over the team'}</Button>
          {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>}
        </form>
      </Panel>
    </Page>
  );
}
