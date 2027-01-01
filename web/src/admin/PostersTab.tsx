import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Hint } from '../components/layout';
import type { TabProps } from './EventPage';

export function PostersTab({ data }: TabProps) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Hint>One poster per control, to put up on site. They contain the codes: do not share them.</Hint>
        <Button type="button" onClick={() => window.print()}><Printer aria-hidden /> Print</Button>
      </div>
      <div className="grid gap-4 print:block">
        {data.controls.map((c) => (
          <section key={c.id} className="poster break-inside-avoid rounded-xl border-4 border-black bg-white p-6 text-center text-black print:mb-4 print:flex print:h-[13cm] print:flex-col print:justify-center print:rounded-none">
            <p className="text-lg">{data.event.name}</p>
            <h2 className="text-5xl font-bold">{c.kind === 'start' ? 'Start' : c.kind === 'finish' ? 'Finish' : `Control ${c.number}`}</h2>
            <p className="text-8xl font-extrabold tracking-widest tabular-nums">{data.codes.get(c.id)}</p>
            <p>Please leave this poster in place.</p>
          </section>
        ))}
      </div>
    </>
  );
}
