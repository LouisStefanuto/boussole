import type { TabProps } from './EventPage';

export function PostersTab({ data }: TabProps) {
  return (
    <>
      <div className="no-print">
        <p>Une affiche par borne, à poser sur le terrain. Elles contiennent les codes : ne les partage pas.</p>
        <button type="button" onClick={() => window.print()}>Imprimer</button>
      </div>
      <div className="posters">
        {data.controls.map((c) => (
          <section key={c.id} className="poster">
            <p>{data.event.name}</p>
            <h2>{c.kind === 'start' ? 'Départ' : c.kind === 'finish' ? 'Arrivée' : `Borne ${c.number}`}</h2>
            <p className="code">{data.codes.get(c.id)}</p>
            <p>Merci de laisser cette affiche en place.</p>
          </section>
        ))}
      </div>
    </>
  );
}
