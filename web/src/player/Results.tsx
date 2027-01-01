import { useEffect, useState, type ReactNode } from 'react';
import { leaderboard } from '../lib/player';
import { formatDuration, timing } from '../lib/race';
import type { StoredRace } from '../lib/store';
import type { LeaderboardRow } from '../lib/types';

export function Results({ race, switcher, onSync }: {
  race: StoredRace;
  switcher: ReactNode;
  onSync: () => void;
}) {
  const { controls, event, team } = race.bundle;
  const { startedAt, finishedAt } = timing(controls, race.punches);
  const pending = race.punches.filter((p) => !p.synced).length;
  const [rows, setRows] = useState<LeaderboardRow[]>([]);

  useEffect(onSync, [onSync]);
  useEffect(() => {
    if (event.status === 'finished') leaderboard(event.id).then(setRows, () => {});
  }, [event.id, event.status]);

  return (
    <main className="page">
      {switcher}
      <h1>Arrivée !</h1>
      <h2>{team.name}</h2>
      <p className="chrono big" data-testid="final-time">{formatDuration(finishedAt! - startedAt!)}</p>
      <p data-testid="pending">{pending ? `${pending} validations à envoyer : retrouve du réseau et garde l'application ouverte.` : 'Résultats envoyés à l’organisateur.'}</p>
      <div className="card">
        <h3>Temps de passage</h3>
        <table>
          <tbody>
            {controls.slice(1).map((c) => {
              const p = race.punches.find((x) => x.control_id === c.id);
              return (
                <tr key={c.id}>
                  <td>{c.kind === 'finish' ? 'Arrivée' : `Borne ${c.number}`}</td>
                  <td>{p ? formatDuration(Date.parse(p.punched_at) - startedAt!) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > 0 && (
        <div className="card">
          <h3>Classement</h3>
          <ol>
            {rows.map((r) => (
              <li key={r.team_id}>
                {r.team_name} : {r.duration_s === null ? `${r.punched}/${r.total} bornes` : formatDuration(r.duration_s * 1000)}
              </li>
            ))}
          </ol>
        </div>
      )}
    </main>
  );
}
