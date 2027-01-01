import { t } from '../i18n';
import { cn } from 'cn';
import { Check } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import type { Status } from '../lib/types';
import { STATUS_COLORS } from './status';

const STEPS = Object.keys(STATUS_COLORS) as Status[];

/** The life of a race, from draft to results. Any step can be picked, to move on or to go back. */
export function StatusSteps({ status, onChange }: { status: Status; onChange: (status: Status) => void }) {
  const current = STEPS.indexOf(status);
  const next = STEPS[current + 1] as Exclude<Status, 'draft'> | undefined;

  return (
    <section className="grid gap-3" style={{ '--current': STATUS_COLORS[status] } as CSSProperties}>
      <h2>{t.admin.status}</h2>
      <ol aria-label={t.admin.status} className="grid gap-1 sm:grid-cols-4">
        {STEPS.map((step, i) => (
          <li key={step} style={{ '--step': STATUS_COLORS[step] } as CSSProperties}>
            <button
              type="button"
              aria-current={i === current ? 'step' : undefined}
              onClick={() => i !== current && onChange(step)}
              className="group grid h-full w-full content-start gap-2 rounded-md text-left"
            >
              <span aria-hidden className={cn('h-1.5 rounded-full', i <= current ? 'bg-(--step)' : 'bg-secondary group-hover:bg-(--step)/40')} />
              <span className={cn('flex items-start gap-2 py-1 text-sm leading-5', i === current ? 'font-semibold text-(--step)' : 'text-muted-foreground group-hover:text-foreground')}>
                <span
                  aria-hidden
                  className={cn(
                    'grid size-5 shrink-0 place-items-center rounded-full text-xs tabular-nums',
                    i < current && 'bg-(--step)/15 text-(--step)',
                    i === current && 'bg-(--step) text-white',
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-(--current)/8 px-3 py-2">
        <p className="min-w-0 flex-1 basis-60 text-sm">{t.overviewTab.about[status]}</p>
        {next && (
          <Button type="button" size="sm" className="bg-(--next) text-white hover:bg-(--next)/85" style={{ '--next': STATUS_COLORS[next] } as CSSProperties} onClick={() => onChange(next)}>
            {t.overviewTab.advance[next]}
          </Button>
        )}
      </div>
    </section>
  );
}
