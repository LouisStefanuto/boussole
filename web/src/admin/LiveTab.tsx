import { cn } from 'cn';
import { Check, Download, Trash2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Message, Panel } from '../components/layout';
import { MapView, useObjectUrl } from '../components/MapView';
import { mmToPx, CourseOverlay } from '../components/CourseOverlay';
import { toPixel } from '../lib/geo';
import { formatDuration, nextControl, timing } from '../lib/race';
import type { LocalPunch, Position, Punch, Team } from '../lib/types';
import { check, db, download, fetchAll } from './api';
import type { TabProps } from './EventPage';

const COLORS = ['#d7191c', '#2b6cb0', '#1a9641', '#e66101', '#5e3c99', '#008080', '#8c510a', '#c51b7d', '#333333', '#b8860b'];

export function LiveTab({ data, run }: TabProps) {
  const url = useObjectUrl(data.mapImage);
  const [punches, setPunches] = useState<Punch[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [focus, setFocus] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const { map, teams, routes, event, codes } = data;
  const eventId = event.id;

  const load = useCallback(async () => {
    try {
      const ids = (check(await db.from('teams').select('id').eq('event_id', eventId)) as { id: string }[]).map((t) => t.id);
      setPunches(await fetchAll<Punch>((a, b) => db.from('punches').select('*').in('team_id', ids).order('punched_at').order('id').range(a, b)));
      setPositions(await fetchAll<Position>((a, b) => db.from('positions').select('*').in('team_id', ids).order('recorded_at').order('team_id').range(a, b)));
      setNow(Date.now());
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [eventId]);

  useEffect(() => {
    void load();
    // Temps réel, doublé d'un rafraîchissement régulier en cas de coupure.
    let pending: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      pending ??= setTimeout(() => {
        pending = undefined;
        void load();
      }, 1000);
    };
    const channel = db.channel(`live-${eventId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'punches' }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'positions' }, soon)
      .subscribe();
    const timer = setInterval(load, 10_000);
    return () => {
      clearInterval(timer);
      clearTimeout(pending);
      void db.removeChannel(channel);
    };
  }, [eventId, load]);

  const rows = teams.map((team, i) => {
    const route = (team.course_id && routes.get(team.course_id)) || [];
    const mine = punches.filter((p) => p.team_id === team.id);
    const trace = positions.filter((p) => p.team_id === team.id);
    const { startedAt, finishedAt } = timing(route, mine);
    const done = route.filter((c) => mine.some((p) => p.control_id === c.id)).length;
    const elapsed = startedAt === null ? null : (finishedAt ?? now) - startedAt;
    return { team, color: COLORS[i % COLORS.length], route, mine, trace, done, elapsed, finished: finishedAt !== null, last: trace.at(-1) };
  });

  const validateNext = (team: Team) => {
    const row = rows.find((r) => r.team.id === team.id)!;
    const next = nextControl(row.route, row.mine as unknown as LocalPunch[]);
    if (!next || !confirm(`Valider la borne ${next.number} pour ${team.name}, à l'heure actuelle ?`)) return;
    void run(async () => {
      check(await db.from('punches').insert({ team_id: team.id, control_id: next.id, code_entered: codes.get(next.id) ?? 'admin', punched_at: new Date().toISOString() }));
      await load();
    });
  };

  const undo = (team: Team) => {
    const last = rows.find((r) => r.team.id === team.id)!.mine.at(-1);
    if (!last || !confirm(`Annuler la dernière validation de ${team.name} ?`)) return;
    void run(async () => {
      check(await db.from('punches').delete().eq('id', last.id));
      await load();
    });
  };

  const exportCsv = () => {
    const quote = (v: unknown) => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
    const lines = [['équipe', 'coéquipiers', 'bornes', 'total', 'temps', 'arrivé']].concat(
      rows.map((r) => [r.team.name, r.team.members.join(', '), String(r.done), String(r.route.length), r.elapsed === null ? '' : formatDuration(r.elapsed), r.finished ? 'oui' : 'non']),
    );
    download(`${event.name}.csv`, '﻿' + lines.map((l) => l.map(quote).join(';')).join('\n'));
  };

  const purge = () => {
    if (!confirm('Supprimer toutes les positions GPS de cette course ? C’est définitif.')) return;
    void run(async () => {
      check(await db.from('positions').delete().in('team_id', teams.map((t) => t.id)));
      await load();
    });
  };

  const age = (p?: Position) => (p ? `il y a ${formatDuration(now - Date.parse(p.recorded_at))}` : '—');
  const mm = map ? mmToPx(map) : 1;
  const shown = rows.filter((r) => !focus || r.team.id === focus);

  return (
    <>
      {error && <Message>{error}</Message>}
      <Panel>
        <Table>
          <TableHeader>
            <TableRow><TableHead>Équipe</TableHead><TableHead>Avancement</TableHead><TableHead>Temps</TableHead><TableHead>Position</TableHead><TableHead>Corrections</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.team.id} data-testid={`live-${r.team.name}`}>
                <TableCell>
                  <button type="button" aria-pressed={focus === r.team.id} className={cn('flex items-center gap-2 rounded-md px-2 py-1 font-semibold', focus === r.team.id && 'bg-secondary')} onClick={() => setFocus(focus === r.team.id ? '' : r.team.id)}>
                    <span aria-hidden className="size-3 rounded-full" style={{ background: r.color }} />
                    {r.team.name}
                  </button>
                </TableCell>
                <TableCell className="tabular-nums">
                  <span className="flex items-center gap-1">
                    {r.done}/{r.route.length}{r.finished && <Check aria-label="Arrivée" className="size-4 text-success" />}
                  </span>
                </TableCell>
                <TableCell className="tabular-nums">{r.elapsed === null ? '—' : formatDuration(r.elapsed)}</TableCell>
                <TableCell className="text-muted-foreground tabular-nums">{age(r.last)}</TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => validateNext(r.team)} disabled={!r.route.length || r.done === r.route.length}><Check aria-hidden /> Valider la suivante</Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => undo(r.team)} disabled={!r.mine.length}><Undo2 aria-hidden /> Annuler la dernière</Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="outline" onClick={exportCsv}><Download aria-hidden /> Exporter les résultats (CSV)</Button>
        <Button type="button" variant="destructive" onClick={purge}><Trash2 aria-hidden /> Supprimer les positions</Button>
      </div>
      {map && url && (
        <div className="admin-map">
          <MapView src={url} width={map.width_px} height={map.height_px}>
            {focus && shown[0] && <CourseOverlay map={map} controls={shown[0].route} />}
            {shown.map((r) => {
              const points = r.trace.map((p) => toPixel(map.georef, p.lat, p.lon));
              const last = points.at(-1);
              if (!last) return null;
              return (
                <g key={r.team.id} data-testid="trace">
                  <polyline points={points.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={r.color} strokeWidth={0.6 * mm} opacity={0.7} />
                  <circle cx={last.x} cy={last.y} r={1.5 * mm} fill={r.color} stroke="#fff" strokeWidth={0.4 * mm} />
                  <text x={last.x + 2 * mm} y={last.y} fontSize={4 * mm} fill={r.color} stroke="#fff" strokeWidth={0.8 * mm} paintOrder="stroke">{r.team.name}</text>
                </g>
              );
            })}
          </MapView>
        </div>
      )}
    </>
  );
}
