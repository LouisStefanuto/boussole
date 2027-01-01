import { ArrowDown, ArrowUp, Plus, Shuffle, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Field, Hint, Panel } from '../components/layout';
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
  if (!map || !url) return <Hint>Import the map first.</Hint>;
  const start = controls.find((c) => c.kind === 'start');
  const finish = controls.find((c) => c.kind === 'finish');
  if (!start || !finish) return <Hint>Place a start and a finish in the Controls tab first.</Hint>;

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
      const name = `Course ${String.fromCharCode(65 + i)}`;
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
      <aside className="grid content-start gap-3">
        <ul className="grid gap-1">
          {courses.map((c) => (
            <li key={c.id}>
              <Button type="button" variant={c.id === course.id ? 'default' : 'outline'} className="h-auto min-h-11 w-full justify-start py-2 text-left whitespace-normal" onClick={() => setSelected(c.id)}>
                {c.name} · {routes.get(c.id)!.length - 2} controls · {km(routes.get(c.id)!)}
              </Button>
            </li>
          ))}
        </ul>
        <Button type="button" onClick={() => run(() => create(freeName(names()), plain))}><Plus aria-hidden /> New course</Button>
        <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-end gap-2">
          <Field label="Variants"><Input type="number" min={2} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} /></Field>
          <Button type="button" variant="secondary" className="h-auto min-h-11 whitespace-normal" onClick={generate} disabled={plain.length < 2}>
            <Shuffle aria-hidden /> Generate equivalent courses
          </Button>
        </div>
        <Hint>Variants reuse the controls of the displayed course in another order. Check that their lengths stay close.</Hint>
        {course && (
          <Panel>
            <h3>{course.name} (as the crow flies: {km(route)})</h3>
            <ol className="grid gap-1">
              {middle.map((c, i) => (
                <li key={c.id} className="flex items-center gap-1">
                  <span className="min-w-0 flex-1"><strong className="tabular-nums">{c.number}</strong> {c.description}</span>
                  <Button type="button" variant="outline" size="icon-sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp aria-hidden /></Button>
                  <Button type="button" variant="outline" size="icon-sm" aria-label="Move down" disabled={i === middle.length - 1} onClick={() => move(i, 1)}><ArrowDown aria-hidden /></Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove" onClick={() => run(() => write(course.id, middle.filter((x) => x.id !== c.id)))}><X aria-hidden /></Button>
                </li>
              ))}
            </ol>
            <NativeSelect value="" aria-label="Add a control" onChange={(e) => run(() => write(course.id, [...middle, plain.find((c) => c.id === e.target.value)!]))}>
              <NativeSelectOption value="">Add a control…</NativeSelectOption>
              {plain.filter((c) => !middle.includes(c)).map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.number} {c.description}</NativeSelectOption>)}
            </NativeSelect>
            <Button type="button" variant="destructive" onClick={() => confirm(`Delete ${course.name}?`) && run(async () => check(await db.from('courses').delete().eq('id', course.id)))}>
              <Trash2 aria-hidden /> Delete the course
            </Button>
          </Panel>
        )}
      </aside>
    </div>
  );
}
