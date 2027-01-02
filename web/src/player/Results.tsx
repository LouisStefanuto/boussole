import { t } from '../i18n';
import { cn } from 'cn';
import { CloudCheck, CloudUpload } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Page, Panel } from '../components/layout';
import { leaderboard } from '../lib/player';
import { DEFAULT_PENALTY_S, formatDuration, penaltyMs, timing } from '../lib/race';
import type { StoredRace } from '../lib/store';
import type { LeaderboardRow } from '../lib/types';

export function Results({ race, switcher, onSync }: {
  race: StoredRace;
  switcher: ReactNode;
  onSync: () => void;
}) {
  const { controls, event, team } = race.bundle;
  const times = timing(controls, race.punches);
  const { finishedAt } = times;
  // A follower may get the finish before the start, if the organiser removed it.
  const startedAt = times.startedAt ?? Date.parse(race.unlockedAt ?? '');
  const errors = race.errors ?? [];
  const penalty = penaltyMs(errors.length, event.penalty_s ?? DEFAULT_PENALTY_S);
  const pending = [...race.punches, ...errors].filter((p) => !p.synced).length;
  // Crossing the finish line outweighs an earlier withdrawal.
  const abandonedAt = finishedAt === null ? team.abandoned_at : null;
  const endedAt = finishedAt ?? Date.parse(abandonedAt!);
  const [rows, setRows] = useState<LeaderboardRow[]>([]);

  // The braces matter: React would call a returned promise as a cleanup, and
  // crash on leaving this screen.
  useEffect(() => {
    void onSync();
  }, [onSync]);
  useEffect(() => {
    if (event.status === 'finished') leaderboard(event.id).then(setRows, () => {});
  }, [event.id, event.status]);

  return (
    <Page>
      {switcher}
      <Panel className="items-center bg-primary py-6 text-center text-primary-foreground">
        <h1>{abandonedAt ? t.results.abandoned : t.results.finished}</h1>
        <h2 className="opacity-80">{team.name}</h2>
        <p className="text-6xl font-bold tracking-tight tabular-nums" data-testid="final-time">{formatDuration(endedAt - startedAt! + penalty)}</p>
        {errors.length > 0 && (
          <p className="text-sm opacity-80 tabular-nums" data-testid="penalty">
            {t.results.penalty(formatDuration(endedAt - startedAt!), errors.length, formatDuration(penalty))}
          </p>
        )}
      </Panel>
      {/* A follower's phone has nothing to send. */}
      {!race.follower && <p className={cn('flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium', pending || race.abandonPending ? 'bg-warning' : 'bg-success/10 text-success')}>
        {pending || race.abandonPending ? <CloudUpload aria-hidden className="size-5 shrink-0" /> : <CloudCheck aria-hidden className="size-5 shrink-0" />}
        <span data-testid="pending">{pending ? t.results.pending(pending) : race.abandonPending ? t.results.abandonPending : t.results.sent}</span>
      </p>}
      <Panel>
        <h2>{t.results.splits}</h2>
        <Table>
          <TableBody>
            {controls.slice(1).map((c) => {
              const p = race.punches.find((x) => x.control_id === c.id);
              return (
                <TableRow key={c.id}>
                  <TableCell>{c.kind === 'finish' ? t.kinds.finish : t.control(c.number)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{p ? formatDuration(Date.parse(p.punched_at) - startedAt!) : '—'}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Panel>
      {rows.length > 0 && (
        <Panel>
          <h2>{t.results.leaderboard}</h2>
          <ol className="grid gap-1">
            {rows.map((r, i) => (
              <li key={r.team_id} className={cn('flex items-center gap-3 rounded-lg px-2 py-2', r.team_id === team.id && 'bg-muted font-semibold')}>
                <span className="grid size-7 place-items-center rounded-full bg-secondary text-sm font-semibold tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{r.team_name}</span>
                {r.errors > 0 && <span className="text-xs text-destructive">{t.results.errors(r.errors)}</span>}
                <span className="tabular-nums">{r.abandoned ? t.results.gaveUp : r.duration_s === null ? t.results.progress(r.punched, r.total) : formatDuration(r.duration_s * 1000)}</span>
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </Page>
  );
}
