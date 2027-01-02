import { t } from '../i18n';
import { cn } from 'cn';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Panel } from '../components/layout';
import type { Status } from '../lib/types';

const STEPS: Status[] = ['draft', 'open', 'running', 'finished'];

/** The life of a race, from draft to results. Any step can be picked, to move on or to go back. */
export function StatusSteps({ status, onChange }: { status: Status; onChange: (status: Status) => void }) {
  const current = STEPS.indexOf(status);
  const next = STEPS[current + 1] as Exclude<Status, 'draft'> | undefined;

  return (
    <Panel>
      <h2 className="text-base">{t.admin.status}</h2>
      <ol aria-label={t.admin.status} className="grid gap-1 @xl:grid-cols-4">
        {STEPS.map((step, i) => (
          <li key={step}>
            <button
              type="button"
              aria-current={i === current ? 'step' : undefined}
              onClick={() => i !== current && onChange(step)}
              className="group grid h-full w-full content-start gap-2 rounded-md text-left"
            >
              <span aria-hidden className={cn('h-1.5 rounded-full', i === current ? 'bg-primary' : i < current ? 'bg-primary/30' : 'bg-secondary group-hover:bg-primary/15')} />
              <span className={cn('flex items-start gap-2 py-1 text-sm leading-5', i === current ? 'font-semibold text-primary' : 'text-muted-foreground group-hover:text-foreground')}>
                <span
                  aria-hidden
                  className={cn(
                    'grid size-5 shrink-0 place-items-center rounded-full text-xs tabular-nums',
                    i < current && 'bg-primary/10 text-primary',
                    i === current && 'bg-primary text-primary-foreground',
                    i > current && 'border border-input',
                  )}
                >
                  {i < current ? <Check className="size-3" /> : i + 1}
                </span>
                {t.status[step]}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <p className="min-w-0 flex-1 basis-60 text-muted-foreground">{t.overviewTab.about[status]}</p>
        {next && <Button type="button" size="sm" onClick={() => onChange(next)}>{t.overviewTab.advance[next]}</Button>}
      </div>
    </Panel>
  );
}
