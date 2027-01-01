import { useEffect } from 'react';
import { check, db } from './api';
import type { TabProps } from './EventPage';

export function TeamsTab({ data, run, reload }: TabProps) {
  const { teams, courses } = data;

  // Les inscriptions arrivent pendant que l'onglet est ouvert.
  useEffect(() => {
    const timer = setInterval(() => void reload().catch(() => {}), 5000);
    return () => clearInterval(timer);
  }, [reload]);

  const assign = (teamId: string, courseId: string) =>
    check_(db.from('teams').update({ course_id: courseId || null }).eq('id', teamId));

  /** Attribue un parcours à chaque équipe qui n'en a pas, en équilibrant. */
  const spread = () =>
    run(async () => {
      const load = new Map(courses.map((c) => [c.id, teams.filter((t) => t.course_id === c.id).length]));
      for (const team of teams.filter((t) => !t.course_id)) {
        const [id] = [...load].sort((a, b) => a[1] - b[1])[0];
        await assign(team.id, id);
        load.set(id, load.get(id)! + 1);
      }
    });

  return (
    <>
      <div className="row">
        <button type="button" onClick={spread} disabled={!courses.length || teams.every((t) => t.course_id)}>Répartir les parcours</button>
      </div>
      <table>
        <thead><tr><th>Équipe</th><th>Coéquipiers</th><th>Code d'équipe</th><th>Parcours</th><th /></tr></thead>
        <tbody>
          {teams.map((t) => (
            <tr key={t.id}>
              <td>{t.name}</td>
              <td>{t.members.join(', ')}</td>
              <td><code>{t.join_code}</code></td>
              <td>
                <select aria-label={`Parcours de ${t.name}`} value={t.course_id ?? ''} onChange={(e) => run(() => assign(t.id, e.target.value))}>
                  <option value="">—</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </td>
              <td>
                <button type="button" className="danger small" onClick={() => confirm(`Supprimer l'équipe ${t.name} et ses résultats ?`) && run(() => check_(db.from('teams').delete().eq('id', t.id)))}>
                  Supprimer
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!teams.length && <p>Aucune équipe inscrite. Ouvre les inscriptions et partage le lien.</p>}
    </>
  );
}

const check_ = async (query: PromiseLike<{ data: unknown; error: { message: string } | null }>) => check(await query);
