import { Shuffle, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Hint, Panel } from '../components/layout';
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
      <Button type="button" className="justify-self-start" onClick={spread} disabled={!courses.length || teams.every((t) => t.course_id)}>
        <Shuffle aria-hidden /> Répartir les parcours
      </Button>
      <Panel>
        <Table>
          <TableHeader>
            <TableRow><TableHead>Équipe</TableHead><TableHead>Coéquipiers</TableHead><TableHead>Code d'équipe</TableHead><TableHead>Parcours</TableHead><TableHead /></TableRow>
          </TableHeader>
          <TableBody>
            {teams.map((t) => (
              <TableRow key={t.id}>
                <TableCell className="font-semibold">{t.name}</TableCell>
                <TableCell className="whitespace-normal">{t.members.join(', ')}</TableCell>
                <TableCell><code>{t.join_code}</code></TableCell>
                <TableCell className="min-w-40">
                  <NativeSelect aria-label={`Parcours de ${t.name}`} value={t.course_id ?? ''} onChange={(e) => run(() => assign(t.id, e.target.value))}>
                    <NativeSelectOption value="">—</NativeSelectOption>
                    {courses.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
                  </NativeSelect>
                </TableCell>
                <TableCell className="text-right">
                  <Button type="button" variant="destructive" size="sm" onClick={() => confirm(`Supprimer l'équipe ${t.name} et ses résultats ?`) && run(() => check_(db.from('teams').delete().eq('id', t.id)))}>
                    <Trash2 aria-hidden /> Supprimer
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!teams.length && <Hint>Aucune équipe inscrite. Ouvre les inscriptions et partage le lien.</Hint>}
      </Panel>
    </>
  );
}

const check_ = async (query: PromiseLike<{ data: unknown; error: { message: string } | null }>) => check(await query);
