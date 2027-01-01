import { useState, type FormEvent } from 'react';
import { ControlSymbol, mmToPx, PURPLE } from '../components/CourseOverlay';
import { MapView, useObjectUrl } from '../components/MapView';
import type { Control, Kind } from '../lib/types';
import { check, db, randomCode } from './api';
import type { TabProps } from './EventPage';

const KINDS: Record<Kind, string> = { start: 'Départ', control: 'Borne', finish: 'Arrivée' };

export function ControlsTab({ data, run }: TabProps) {
  const url = useObjectUrl(data.mapImage);
  const [selected, setSelected] = useState('');
  const [moving, setMoving] = useState(false);
  const [kind, setKind] = useState<Kind | null>(null);
  const { map, controls, codes } = data;
  if (!map || !url) return <p>Importe d'abord la carte.</p>;

  // Par défaut : le départ, puis l'arrivée, puis les bornes.
  const newKind: Kind = kind ?? (!controls.some((c) => c.kind === 'start') ? 'start' : !controls.some((c) => c.kind === 'finish') ? 'finish' : 'control');
  const control = controls.find((c) => c.id === selected);
  const mm = mmToPx(map);

  const pick = (x: number, y: number) => {
    if (moving && control) {
      setMoving(false);
      return void run(async () => check(await db.from('controls').update({ x_px: x, y_px: y }).eq('id', control.id)));
    }
    const hit = controls.find((c) => Math.hypot(c.x_px - x, c.y_px - y) < 3 * mm);
    if (hit) return setSelected(hit.id);
    void run(async () => {
      const used = new Set(controls.map((c) => c.number));
      let number = newKind === 'start' ? 1 : newKind === 'finish' ? 100 : 31;
      while (used.has(number)) number++;
      const created = check(
        await db.from('controls').insert({ event_id: data.event.id, number, kind: newKind, x_px: x, y_px: y }).select().single(),
      ) as Control;
      check(await db.from('control_secrets').insert({ control_id: created.id, code: randomCode(codes.values()) }));
      setSelected(created.id);
      setKind(null);
    });
  };

  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    void run(async () => {
      const code = text('code');
      if ([...codes].some(([id, c]) => c === code && id !== control!.id)) {
        throw new Error('Ce code est déjà utilisé par une autre borne.');
      }
      check(await db.from('controls').update({
        number: Number(text('number')),
        kind: text('kind'),
        description: text('description'),
        challenge: text('challenge'),
      }).eq('id', control!.id));
      check(await db.from('control_secrets').upsert({ control_id: control!.id, code }));
    });
  };

  const remove = () => {
    if (!confirm(`Supprimer la borne ${control!.number} ? Elle sera retirée des parcours.`)) return;
    void run(async () => check(await db.from('controls').delete().eq('id', control!.id)));
    setSelected('');
  };

  return (
    <div className="split">
      <div className="admin-map">
        <MapView src={url} width={map.width_px} height={map.height_px} onPick={pick}>
          {controls.map((c) => (
            <g key={c.id} opacity={selected && selected !== c.id ? 0.7 : 1}>
              <ControlSymbol control={c} mm={mm} label={String(c.number)} />
              {selected === c.id && <circle cx={c.x_px} cy={c.y_px} r={4.5 * mm} fill="none" stroke={PURPLE} strokeDasharray={`${mm} ${mm}`} strokeWidth={0.4 * mm} />}
            </g>
          ))}
        </MapView>
      </div>
      <aside>
        <label>
          Un clic sur la carte ajoute
          <select value={newKind} onChange={(e) => setKind(e.target.value as Kind)}>
            {Object.entries(KINDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        {moving && <p className="success">Clique le nouvel emplacement.</p>}
        {control && (
          <form className="card" key={control.id + (codes.get(control.id) ?? '')} onSubmit={save}>
            <h3>{KINDS[control.kind]} {control.number}</h3>
            <label>Numéro<input name="number" type="number" min={1} required defaultValue={control.number} /></label>
            <label>Type
              <select name="kind" defaultValue={control.kind}>
                {Object.entries(KINDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label>Définition<input name="description" defaultValue={control.description} placeholder="angle du mur, côté sud" /></label>
            <label>Défi (facultatif)<input name="challenge" defaultValue={control.challenge} /></label>
            <label>Code à 4 chiffres<input name="code" inputMode="numeric" pattern="[0-9]{4}" required defaultValue={codes.get(control.id)} /></label>
            <button type="submit">Enregistrer</button>
            <button type="button" className="secondary" onClick={() => setMoving(true)}>Déplacer</button>
            <button type="button" className="danger" onClick={remove}>Supprimer</button>
          </form>
        )}
        <ul className="list compact">
          {controls.map((c) => (
            <li key={c.id}>
              <button type="button" className={c.id === selected ? 'on' : 'secondary'} onClick={() => setSelected(c.id)}>
                {c.number} · {KINDS[c.kind]} {c.description && `· ${c.description}`}
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
