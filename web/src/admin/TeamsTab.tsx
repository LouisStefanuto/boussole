import { t } from '../i18n';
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

  // Registrations come in while the tab is open.
  useEffect(() => {
    const timer = setInterval(() => void reload().catch(() => {}), 5000);
    return () => clearInterval(timer);
  }, [reload]);

  const assign = (teamId: string, courseId: string) =>
    check_(db.from('teams').update({ course_id: courseId || null }).eq('id', teamId));

  /** Assigns a course to every team without one, balancing them. */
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
        <Shuffle aria-hidden /> {t.teamsTab.assign}
      </Button>
      <Panel>
        <Table>
          <TableHeader>
            <TableRow><TableHead>{t.teamsTab.team}</TableHead><TableHead>{t.teamsTab.captain}</TableHead><TableHead>{t.teamsTab.teammates}</TableHead><TableHead>{t.teamsTab.teamCode}</TableHead><TableHead>{t.teamsTab.course}</TableHead><TableHead /></TableRow>
          </TableHeader>
          <TableBody>
            {teams.map((team) => (
              <TableRow key={team.id}>
                <TableCell className="font-semibold">{team.name}</TableCell>
                <TableCell>{team.captain}</TableCell>
                <TableCell className="whitespace-normal">{team.members.join(', ')}</TableCell>
                <TableCell><code>{team.join_code}</code></TableCell>
                <TableCell className="min-w-40">
                  <NativeSelect aria-label={t.teamsTab.courseOf(team.name)} value={team.course_id ?? ''} onChange={(e) => run(() => assign(team.id, e.target.value))}>
                    <NativeSelectOption value="">—</NativeSelectOption>
                    {courses.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
                  </NativeSelect>
                </TableCell>
                <TableCell className="text-right">
                  <Button type="button" variant="destructive" size="sm" onClick={() => confirm(t.teamsTab.confirmDelete(team.name)) && run(() => check_(db.from('teams').delete().eq('id', team.id)))}>
                    <Trash2 aria-hidden /> {t.common.delete}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!teams.length && <Hint>{t.teamsTab.none}</Hint>}
      </Panel>
    </>
  );
}

const check_ = async (query: PromiseLike<{ data: unknown; error: { message: string } | null }>) => check(await query);
