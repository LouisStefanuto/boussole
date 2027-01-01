import { useState } from 'react';
import { CourseOverlay } from '../components/CourseOverlay';
import { MapView, useObjectUrl } from '../components/MapView';
import { pathLength } from '../lib/geo';
import { equivalentOrders } from '../lib/race';
import type { Control, Course } from '../lib/types';
import { check, db } from './api';
import type { TabProps } from './EventPage';

export function CoursesTab({ data, run }: TabProps) {
  const url = useObjectUrl(data.mapImage);
  const [selected, setSelected] = useState('');
  const [count, setCount] = useState(4);
  const { map, controls, courses, routes } = data;
  if (!map || !url) return <p>Importe d'abord la carte.</p>;
  const start = controls.find((c) => c.kind === 'start');
  const finish = controls.find((c) => c.kind === 'finish');
  if (!start || !finish) return <p>Place d'abord un départ et une arrivée dans l'onglet Bornes.</p>;

  const course = courses.find((c) => c.id === selected) ?? courses[0];
  const route = course ? routes.get(course.id)! : [];
  const middle = route.filter((c) => c.kind === 'control');
  const plain = controls.filter((c) => c.kind === 'control');
  const km = (r: Control[]) => (r.length > 1 ? `${(pathLength(map.georef, r) / 1000).toFixed(2)} km` : '—');

  const write = async (courseId: string, middleControls: Control[]) => {
    check(await db.from('course_controls').delete().eq('course_id', courseId));
    check(await db.from('course_controls').insert(
      [start, ...middleControls, finish].map((c, position) => ({ course_id: courseId, position, control_id: c.id })),
    ));
  };

  const create = async (name: string, middleControls: Control[]) => {
    const created = check(await db.from('courses').insert({ event_id: data.event.id, name }).select().single()) as Course;
    await write(created.id, middleControls);
    setSelected(created.id);
  };

  const freeName = (taken: Set<string>) => {
    for (let i = 0; ; i++) {
      const name = `Parcours ${String.fromCharCode(65 + i)}`;
      if (!taken.has(name)) return name;
    }
  };
  const names = () => new Set(courses.map((c) => c.name));

  const generate = () =>
    run(async () => {
      const base = middle.length ? middle : plain;
      const taken = names();
      const existing = new Set(courses.map((c) => routes.get(c.id)!.map((x) => x.id).join()));
      for (const order of equivalentOrders(base, count)) {
        const key = [start, ...order, finish].map((x) => x.id).join();
        if (existing.has(key)) continue;
        existing.add(key);
        const name = freeName(taken);
        taken.add(name);
        await create(name, order);
      }
    });

  const move = (i: number, delta: number) => {
    const next = [...middle];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    void run(() => write(course.id, next));
  };

  return (
    <div className="split">
      <div className="admin-map">
        <MapView src={url} width={map.width_px} height={map.height_px}>
          <CourseOverlay map={map} controls={route} />
        </MapView>
      </div>
      <aside>
        <ul className="list compact">
          {courses.map((c) => (
            <li key={c.id}>
              <button type="button" className={c.id === course.id ? 'on' : 'secondary'} onClick={() => setSelected(c.id)}>
                {c.name} · {routes.get(c.id)!.length - 2} bornes · {km(routes.get(c.id)!)}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => run(() => create(freeName(names()), plain))}>Nouveau parcours</button>
        <div className="row">
          <label>Variantes<input type="number" min={2} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} /></label>
          <button type="button" className="secondary" onClick={generate} disabled={plain.length < 2}>Générer des parcours équivalents</button>
        </div>
        <p className="hint">Les variantes reprennent les bornes du parcours affiché dans un autre ordre. Vérifie que les longueurs restent proches.</p>
        {course && (
          <div className="card">
            <h3>{course.name} (à vol d'oiseau : {km(route)})</h3>
            <ol>
              {middle.map((c, i) => (
                <li key={c.id} className="route-item">
                  <span>{i + 1}. {c.number} {c.description}</span>
                  <button type="button" className="small" aria-label="Monter" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                  <button type="button" className="small" aria-label="Descendre" disabled={i === middle.length - 1} onClick={() => move(i, 1)}>↓</button>
                  <button type="button" className="small" aria-label="Retirer" onClick={() => run(() => write(course.id, middle.filter((x) => x.id !== c.id)))}>✕</button>
                </li>
              ))}
            </ol>
            <select value="" aria-label="Ajouter une borne" onChange={(e) => run(() => write(course.id, [...middle, plain.find((c) => c.id === e.target.value)!]))}>
              <option value="">Ajouter une borne…</option>
              {plain.filter((c) => !middle.includes(c)).map((c) => <option key={c.id} value={c.id}>{c.number} {c.description}</option>)}
            </select>
            <button type="button" className="danger" onClick={() => confirm(`Supprimer ${course.name} ?`) && run(async () => check(await db.from('courses').delete().eq('id', course.id)))}>
              Supprimer le parcours
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
