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
        <Shuffle aria-hidden /> Assign courses
      </Button>
      <Panel>
        <Table>
          <TableHeader>
            <TableRow><TableHead>Team</TableHead><TableHead>Teammates</TableHead><TableHead>Team code</TableHead><TableHead>Course</TableHead><TableHead /></TableRow>
          </TableHeader>
          <TableBody>
            {teams.map((t) => (
              <TableRow key={t.id}>
                <TableCell className="font-semibold">{t.name}</TableCell>
                <TableCell className="whitespace-normal">{t.members.join(', ')}</TableCell>
                <TableCell><code>{t.join_code}</code></TableCell>
                <TableCell className="min-w-40">
                  <NativeSelect aria-label={`Course of ${t.name}`} value={t.course_id ?? ''} onChange={(e) => run(() => assign(t.id, e.target.value))}>
                    <NativeSelectOption value="">—</NativeSelectOption>
                    {courses.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
                  </NativeSelect>
                </TableCell>
                <TableCell className="text-right">
                  <Button type="button" variant="destructive" size="sm" onClick={() => confirm(`Delete team ${t.name} and its results?`) && run(() => check_(db.from('teams').delete().eq('id', t.id)))}>
                    <Trash2 aria-hidden /> Delete
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!teams.length && <Hint>No team registered. Open registration and share the link.</Hint>}
      </Panel>
    </>
  );
}

const check_ = async (query: PromiseLike<{ data: unknown; error: { message: string } | null }>) => check(await query);
