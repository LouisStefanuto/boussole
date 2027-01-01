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
      // Hors ligne : les courses déjà téléchargées suffisent.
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
          <Field label="Course active">
            <NativeSelect value={current.id} onChange={(e) => select(e.target.value)}>
              {teams.map((t) => <NativeSelectOption key={t.id} value={t.id}>{t.label}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Button type="button" variant="ghost" size="sm" className="-ml-3 justify-self-start" onClick={() => setAdding(true)}>
            <Plus aria-hidden /> Rejoindre une autre course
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

/** Inscription en deux temps : le code de la course, puis l'équipe. */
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
      setError(navigator.onLine ? (err as Error).message : "Il faut du réseau pour s'inscrire.");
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
            <Button type="button" variant="ghost" size="sm" onClick={back}>Changer de course</Button>
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1">
            {([['create', 'Créer une équipe'], ['join', 'Rejoindre une équipe']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={mode === id} onClick={() => { setMode(id); setError(''); }}
                className={cn('rounded-lg px-2 py-2 text-sm font-medium', mode === id ? 'bg-card shadow-sm' : 'text-muted-foreground')}>
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      <Panel>
        {/* La clé évite qu'une saisie passe d'un formulaire à l'autre. */}
        <form key={race ? mode : 'race'} onSubmit={submit} className="grid gap-4">
          {!race ? (
            <Field label="Code de la course"><Input name="invite" required defaultValue={invite} autoCapitalize="characters" autoComplete="off" /></Field>
          ) : mode === 'create' ? (
            <>
              <Field label="Nom de l'équipe"><Input name="name" required maxLength={40} autoComplete="off" /></Field>
              <Field label="Coéquipiers (séparés par des virgules)"><Input name="members" autoComplete="off" /></Field>
              <Hint>Un seul téléphone par équipe. Pendant la course, sa position GPS est envoyée à l'organisateur, puis supprimée après l'épreuve.</Hint>
            </>
          ) : (
            <>
              <Field label="Code d'équipe"><Input name="code" required autoCapitalize="characters" autoComplete="off" /></Field>
              <Hint>Sert à reprendre l'équipe sur ce téléphone. L'ancien téléphone ne pourra plus envoyer.</Hint>
            </>
          )}
          {error && <Message>{error}</Message>}
          <Button type="submit" disabled={busy}>{!race ? 'Continuer' : mode === 'create' ? "Créer l'équipe" : "Reprendre l'équipe"}</Button>
          {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Annuler</Button>}
        </form>
      </Panel>
    </Page>
  );
}
