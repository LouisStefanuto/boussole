import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createTeam, joinTeam, myTeams } from '../lib/player';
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

  if (teams === null) return <main className="page">Chargement…</main>;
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
        <div className="switcher">
          <label>
            Course active
            <select value={current.id} onChange={(e) => select(e.target.value)}>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <button type="button" className="secondary" onClick={() => setAdding(true)}>
            Rejoindre une autre course
          </button>
        </div>
      }
    />
  );
}

function Register({ invite, onDone, onCancel }: {
  invite: string;
  onDone: (team: Team) => void;
  onCancel?: () => void;
}) {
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
      const team =
        mode === 'create'
          ? await createTeam(value('invite'), value('name'), value('members').split(/[,\n]/).map((m) => m.trim()).filter(Boolean))
          : await joinTeam(value('code'));
      onDone(team);
    } catch (err) {
      setError(navigator.onLine ? (err as Error).message : "Il faut du réseau pour s'inscrire.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <h1>Boussole</h1>
      <div className="tabs">
        <button type="button" className={mode === 'create' ? 'on' : ''} onClick={() => setMode('create')}>Créer une équipe</button>
        <button type="button" className={mode === 'join' ? 'on' : ''} onClick={() => setMode('join')}>Rejoindre une équipe</button>
      </div>
      <form onSubmit={submit} className="card">
        {mode === 'create' ? (
          <>
            <label>Code de la course<input name="invite" required defaultValue={invite} autoCapitalize="characters" autoComplete="off" /></label>
            <label>Nom de l'équipe<input name="name" required maxLength={40} autoComplete="off" /></label>
            <label>Coéquipiers (séparés par des virgules)<input name="members" autoComplete="off" /></label>
            <p className="hint">Un seul téléphone par équipe. Pendant la course, sa position GPS est envoyée à l'organisateur, puis supprimée après l'épreuve.</p>
          </>
        ) : (
          <>
            <label>Code d'équipe<input name="code" required autoCapitalize="characters" autoComplete="off" /></label>
            <p className="hint">Sert à reprendre l'équipe sur ce téléphone. L'ancien téléphone ne pourra plus envoyer.</p>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{mode === 'create' ? "Créer l'équipe" : "Reprendre l'équipe"}</button>
        {onCancel && <button type="button" className="secondary" onClick={onCancel}>Annuler</button>}
      </form>
    </main>
  );
}
