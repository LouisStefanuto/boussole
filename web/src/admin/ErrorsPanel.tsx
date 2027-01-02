// The wrong codes of a race: which controls cause them, then each one.
import { language, t } from '../i18n';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Hint, Panel } from '../components/layout';
import type { Control, PunchError, Team } from '../lib/types';

export function ErrorsPanel({ errors, teams, controls, codes, remove }: {
  errors: PunchError[];
  teams: Team[];
  controls: Control[];
  codes: Map<string, string>;
  remove: (error: PunchError) => void;
}) {
  const name = (c: Control) => (c.kind === 'control' ? t.control(c.number) : t.kinds[c.kind]);
  const counts = controls
    .map((c) => ({ control: c, count: errors.filter((e) => e.control_id === c.id).length }))
    .filter((x) => x.count)
    .sort((a, b) => b.count - a.count);

  return (
    <Panel>
      <h2>{t.liveTab.errorsTitle}</h2>
      {!errors.length ? <Hint>{t.liveTab.noErrors}</Hint> : (
        <>
          <h3 className="text-sm font-medium text-muted-foreground">{t.liveTab.perControl}</h3>
          <ul className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm tabular-nums">
            {counts.map(({ control, count }) => (
              <li key={control.id} className="contents">
                <span>{name(control)}</span>
                <span aria-hidden className="h-3 rounded-sm bg-destructive" style={{ width: `${(100 * count) / counts[0].count}%` }} />
                <span className="text-right font-semibold">{count}</span>
              </li>
            ))}
          </ul>
          <div className="max-h-80 overflow-auto">
            <Table data-testid="error-list">
              <TableHeader>
                <TableRow><TableHead>{t.liveTab.at}</TableHead><TableHead>{t.liveTab.team}</TableHead><TableHead>{t.liveTab.expected}</TableHead><TableHead>{t.liveTab.entered}</TableHead><TableHead /></TableRow>
              </TableHeader>
              <TableBody>
                {/* Latest first. */}
                {[...errors].reverse().map((e) => {
                  const expected = controls.find((c) => c.id === e.control_id);
                  const other = controls.find((c) => c.id !== e.control_id && codes.get(c.id) === e.code_entered);
                  return (
                    <TableRow key={e.id}>
                      <TableCell className="tabular-nums">{new Date(e.entered_at).toLocaleTimeString(language)}</TableCell>
                      <TableCell>{teams.find((x) => x.id === e.team_id)?.name}</TableCell>
                      <TableCell>{expected && name(expected)}</TableCell>
                      <TableCell className="whitespace-normal">
                        <span className="font-mono">{e.code_entered}</span>
                        {other && <span className="text-muted-foreground"> ({t.liveTab.codeOfControl(other.number)})</span>}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button type="button" variant="ghost" size="icon-sm" aria-label={t.liveTab.deleteError} onClick={() => remove(e)}><X aria-hidden /></Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </Panel>
  );
}
