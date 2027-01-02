import { t } from '../i18n';
import { cn } from 'cn';
import { Check, Download, Trash2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Message, Panel } from '../components/layout';
import { MapView, useObjectUrl } from '../components/MapView';
import { mmToPx, CourseOverlay } from '../components/CourseOverlay';
import { toPixel } from '../lib/geo';
import { addPositions, emptyTraces, fetchSince } from '../lib/positions';
import { formatDuration, nextControl, penaltyMs, timing } from '../lib/race';
import type { LocalPunch, Position, Punch, PunchError, Team } from '../lib/types';
import { ErrorsPanel } from './ErrorsPanel';
import { check, db, download, fetchAll } from './api';
import type { TabProps } from './EventPage';

const COLORS = ['#d7191c', '#2b6cb0', '#1a9641', '#e66101', '#5e3c99', '#008080', '#8c510a', '#c51b7d', '#333333', '#b8860b'];

export function LiveTab({ data, run }: TabProps) {
  const url = useObjectUrl(data.mapImage);
  const [punches, setPunches] = useState<Punch[]>([]);
  const [abandoned, setAbandoned] = useState(new Map<string, string | null>());
  const [errors, setErrors] = useState<PunchError[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [focus, setFocus] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const { map, teams, routes, event, codes } = data;
  const eventId = event.id;

  // Positions pile up during a race: only the new ones are fetched.
  const traces = useRef(emptyTraces());
  const loading = useRef<Promise<void> | null>(null);
  const stale = useRef(false);

  const fetchRace = useCallback(async () => {
    try {
      const current = check(await db.from('teams').select('*').eq('event_id', eventId)) as Team[];
      setAbandoned(new Map(current.map((t) => [t.id, t.abandoned_at])));
      const ids = current.map((t) => t.id);
      setPunches(await fetchAll<Punch>((a, b) => db.from('punches').select('*').in('team_id', ids).order('punched_at').order('id').range(a, b)));
      setErrors(await fetchAll<PunchError>((a, b) => db.from('punch_errors').select('*').in('team_id', ids).order('entered_at').order('id').range(a, b)));
      const before = traces.current;
      const since = fetchSince(before);
      const rows = await fetchAll<Position>((a, b) => {
        const query = db.from('positions').select('*').in('team_id', ids);
        return (since ? query.gte('received_at', since) : query).order('received_at').order('recorded_at').order('team_id').range(a, b);
      });
      // Emptied while we were fetching: these rows may have been deleted.
      if (traces.current === before) {
        traces.current = addPositions(before, rows);
        setPositions(traces.current.positions);
      }
      setNow(Date.now());
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [eventId]);

  /** One load at a time; a request made meanwhile triggers one more. */
  const load = useCallback((): Promise<void> => {
    stale.current = true;
    loading.current ??= (async () => {
      while (stale.current) {
        stale.current = false;
        await fetchRace();
      }
      loading.current = null;
    })();
    return loading.current;
  }, [fetchRace]);

  /** Forgets the traces, so the next load reads them all again. */
  const reset = useCallback(() => {
    traces.current = emptyTraces();
    setPositions([]);
  }, []);

  useEffect(() => {
    void load();
    // Realtime, backed by a regular refresh in case the connection drops.
    let pending: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      pending ??= setTimeout(() => {
        pending = undefined;
        void load();
      }, 1000);
    };
    const channel = db.channel(`live-${eventId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'punches' }, soon)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'teams' }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'punch_errors' }, soon)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'positions' }, soon)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'positions' }, () => {
        reset();
        soon();
      })
      .subscribe();
    const timer = setInterval(load, 10_000);
    return () => {
      clearInterval(timer);
      clearTimeout(pending);
      void db.removeChannel(channel);
    };
  }, [eventId, load, reset]);

  const rows = teams.map((team, i) => {
    const route = (team.course_id && routes.get(team.course_id)) || [];
    const mine = punches.filter((p) => p.team_id === team.id);
    const trace = positions.filter((p) => p.team_id === team.id);
    const { startedAt, finishedAt } = timing(route, mine);
    const done = route.filter((c) => mine.some((p) => p.control_id === c.id)).length;
    const wrong = errors.filter((e) => e.team_id === team.id).length;
    const penalty = penaltyMs(wrong, event.penalty_s);
    // Crossing the finish line outweighs an earlier withdrawal.
    const abandonedAt = finishedAt === null ? abandoned.get(team.id) : null;
    const end = finishedAt ?? (abandonedAt ? Date.parse(abandonedAt) : now);
    // The time that ranks the team: penalties included.
    const elapsed = startedAt === null ? null : end - startedAt + penalty;
    return { team, color: COLORS[i % COLORS.length], route, mine, trace, done, wrong, penalty, elapsed, finished: finishedAt !== null, abandoned: Boolean(abandonedAt), last: trace.at(-1) };
  });

  const validateNext = (team: Team) => {
    const row = rows.find((r) => r.team.id === team.id)!;
    const next = nextControl(row.route, row.mine as unknown as LocalPunch[]);
    if (!next || !confirm(t.liveTab.confirmValidate(next.number, team.name))) return;
    void run(async () => {
      check(await db.from('punches').insert({ team_id: team.id, control_id: next.id, code_entered: codes.get(next.id) ?? 'admin', punched_at: new Date().toISOString() }));
      await load();
    });
  };

  const undo = (team: Team) => {
    const last = rows.find((r) => r.team.id === team.id)!.mine.at(-1);
    if (!last || !confirm(t.liveTab.confirmUndo(team.name))) return;
    void run(async () => {
      check(await db.from('punches').delete().eq('id', last.id));
      await load();
    });
  };

  const exportCsv = () => {
    const quote = (v: unknown) => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
    const lines = [t.liveTab.csvHeader].concat(
      rows.map((r) => [r.team.name, r.team.captain ?? '', r.team.members.join(', '), String(r.done), String(r.route.length), String(r.wrong), formatDuration(r.penalty), r.elapsed === null ? '' : formatDuration(r.elapsed), r.finished ? t.common.yes : t.common.no, r.abandoned ? t.common.yes : t.common.no]),
    );
    download(`${event.name}.csv`, '﻿' + lines.map((l) => l.map(quote).join(';')).join('\n'));
  };

  const purge = () => {
    if (!confirm(t.liveTab.confirmPurge)) return;
    void run(async () => {
      check(await db.from('positions').delete().in('team_id', teams.map((t) => t.id)));
      reset();
      await load();
    });
  };

  const age = (p?: Position) => (p ? t.common.ago(formatDuration(now - Date.parse(p.recorded_at))) : '—');
  const mm = map ? mmToPx(map) : 1;
  const shown = rows.filter((r) => !focus || r.team.id === focus);

  return (
    <>
      {error && <Message>{error}</Message>}
      <Panel>
        <Table>
          <TableHeader>
            <TableRow><TableHead>{t.liveTab.team}</TableHead><TableHead>{t.liveTab.progress}</TableHead><TableHead>{t.liveTab.errors}</TableHead><TableHead>{t.liveTab.time}</TableHead><TableHead>{t.liveTab.position}</TableHead><TableHead>{t.liveTab.corrections}</TableHead></TableRow>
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
                    {r.done}/{r.route.length}{r.finished && <Check aria-label={t.liveTab.finish} className="size-4 text-success" />}
                    {r.abandoned && <Badge variant="secondary">{t.liveTab.abandoned}</Badge>}
                  </span>
                </TableCell>
                <TableCell className={cn('tabular-nums', r.wrong && 'font-semibold text-destructive')} data-testid="errors">{r.wrong}</TableCell>
                <TableCell className="tabular-nums">
                  {r.elapsed === null ? '—' : formatDuration(r.elapsed)}
                  {r.penalty > 0 && <span className="block text-xs text-destructive">{t.liveTab.ofWhich(formatDuration(r.penalty))}</span>}
                </TableCell>
                <TableCell className="text-muted-foreground tabular-nums">{age(r.last)}</TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => validateNext(r.team)} disabled={!r.route.length || r.done === r.route.length || r.abandoned}><Check aria-hidden /> {t.liveTab.validateNext}</Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => undo(r.team)} disabled={!r.mine.length}><Undo2 aria-hidden /> {t.liveTab.undoLast}</Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="outline" onClick={exportCsv}><Download aria-hidden /> {t.liveTab.exportCsv}</Button>
        <Button type="button" variant="destructive" onClick={purge}><Trash2 aria-hidden /> {t.liveTab.deletePositions}</Button>
      </div>
      <ErrorsPanel
        errors={errors}
        teams={teams}
        controls={data.controls}
        codes={codes}
        remove={(error) => {
          if (!confirm(t.liveTab.confirmDeleteError(teams.find((x) => x.id === error.team_id)!.name))) return;
          void run(async () => {
            check(await db.from('punch_errors').delete().eq('id', error.id));
            await load();
          });
        }}
      />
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
