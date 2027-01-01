import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Hint } from '../components/layout';
import type { TabProps } from './EventPage';

export function PostersTab({ data }: TabProps) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Hint>Une affiche par borne, à poser sur le terrain. Elles contiennent les codes : ne les partage pas.</Hint>
        <Button type="button" onClick={() => window.print()}><Printer aria-hidden /> Imprimer</Button>
      </div>
      <div className="grid gap-4 print:block">
        {data.controls.map((c) => (
          <section key={c.id} className="poster break-inside-avoid rounded-xl border-4 border-black bg-white p-6 text-center text-black print:mb-4 print:flex print:h-[13cm] print:flex-col print:justify-center print:rounded-none">
            <p className="text-lg">{data.event.name}</p>
            <h2 className="text-5xl font-bold">{c.kind === 'start' ? 'Départ' : c.kind === 'finish' ? 'Arrivée' : `Borne ${c.number}`}</h2>
            <p className="text-8xl font-extrabold tracking-widest tabular-nums">{data.codes.get(c.id)}</p>
            <p>Merci de laisser cette affiche en place.</p>
          </section>
        ))}
      </div>
    </>
  );
}
