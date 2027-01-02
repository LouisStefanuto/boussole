import { language, t } from '../i18n';
import { ArrowDown, ArrowUp, GripVertical, Plus, Shuffle, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { cn } from 'cn';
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
import { useDragOrder } from './useDragOrder';

export function CoursesTab({ data, run }: TabProps) {
  const url = useObjectUrl(data.mapImage);
  const [selected, setSelected] = useState('');
  const [count, setCount] = useState(4);
  const { map, controls, courses, routes } = data;
  const course = data.courses.find((c) => c.id === selected) ?? data.courses[0];
  const saved = course ? routes.get(course.id)! : [];
  const order = useDragOrder(
    course?.id ?? '',
    saved.filter((c) => c.kind === 'control').map((c) => c.id),
    (ids) => run(() => write(course.id, ids.map((id) => controls.find((c) => c.id === id)!))),
  );
  if (!map || !url) return <Hint>{t.controlsTab.needMap}</Hint>;
  const start = controls.find((c) => c.kind === 'start');
  const finish = controls.find((c) => c.kind === 'finish');
  if (!start || !finish) return <Hint>{t.coursesTab.needStartFinish}</Hint>;

  const middle = order.ids.map((id) => controls.find((c) => c.id === id)!);
  const route = course ? [start, ...middle, finish] : [];
  const plain = controls.filter((c) => c.kind === 'control');
  const km = (r: Control[]) => (r.length > 1 ? `${(pathLength(map.georef, r) / 1000).toLocaleString(language, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km` : '—');

  // A function declaration: the drag hook above saves with it.
  async function write(courseId: string, middleControls: Control[]) {
    check(await db.from('course_controls').delete().eq('course_id', courseId));
    check(await db.from('course_controls').insert(
      [start!, ...middleControls, finish!].map((c, position) => ({ course_id: courseId, position, control_id: c.id })),
    ));
  }

  const create = async (name: string, middleControls: Control[]) => {
    const created = check(await db.from('courses').insert({ event_id: data.event.id, name }).select().single()) as Course;
    await write(created.id, middleControls);
    setSelected(created.id);
  };

  const freeName = (taken: Set<string>) => {
    for (let i = 0; ; i++) {
      const name = t.coursesTab.courseName(String.fromCharCode(65 + i));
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
                {c.name} · {t.coursesTab.controls(routes.get(c.id)!.length - 2)} · {km(routes.get(c.id)!)}
              </Button>
            </li>
          ))}
        </ul>
        <Button type="button" onClick={() => run(() => create(freeName(names()), plain))}><Plus aria-hidden /> {t.coursesTab.newCourse}</Button>
        <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-end gap-2">
          <Field label={t.coursesTab.variants}><Input type="number" min={2} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} /></Field>
          <Button type="button" variant="secondary" className="h-auto min-h-11 whitespace-normal" onClick={generate} disabled={plain.length < 2}>
            <Shuffle aria-hidden /> {t.coursesTab.generate}
          </Button>
        </div>
        <Hint>{t.coursesTab.variantsHint}</Hint>
        {course && (
          <Panel>
            <h3>{t.coursesTab.crowFlies(course.name, km(route))}</h3>
            {middle.length > 1 && <Hint>{t.coursesTab.dragToOrder}</Hint>}
            <ol className="grid gap-1">
              {middle.map((c, i) => (
                // With a mouse the whole row can be dragged; by touch only the
                // handle, so that the rest of the row still scrolls the page.
                <li
                  key={c.id}
                  data-id={c.id}
                  className={cn('flex cursor-grab items-center gap-1 rounded-md select-none', order.dragged === c.id && 'cursor-grabbing bg-secondary')}
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse' && !(e.target as Element).closest('button')) order.start(c.id, e);
                  }}
                >
                  <span data-testid="drag-handle" className="grid size-8 shrink-0 touch-none place-items-center text-muted-foreground" onPointerDown={(e) => {
                    if (e.pointerType !== 'mouse') order.start(c.id, e);
                  }}>
                    <GripVertical aria-hidden className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1"><strong className="tabular-nums">{c.number}</strong> {c.description}</span>
                  <Button type="button" variant="outline" size="icon-sm" aria-label={t.coursesTab.moveUp} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp aria-hidden /></Button>
                  <Button type="button" variant="outline" size="icon-sm" aria-label={t.coursesTab.moveDown} disabled={i === middle.length - 1} onClick={() => move(i, 1)}><ArrowDown aria-hidden /></Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={t.coursesTab.remove} onClick={() => run(() => write(course.id, middle.filter((x) => x.id !== c.id)))}><X aria-hidden /></Button>
                </li>
              ))}
            </ol>
            <NativeSelect value="" aria-label={t.coursesTab.addControl} onChange={(e) => run(() => write(course.id, [...middle, plain.find((c) => c.id === e.target.value)!]))}>
              <NativeSelectOption value="">{t.coursesTab.addControl}…</NativeSelectOption>
              {plain.filter((c) => !middle.includes(c)).map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.number} {c.description}</NativeSelectOption>)}
            </NativeSelect>
            <Button type="button" variant="destructive" onClick={() => confirm(t.coursesTab.confirmDelete(course.name)) && run(async () => check(await db.from('courses').delete().eq('id', course.id)))}>
              <Trash2 aria-hidden /> {t.coursesTab.deleteCourse}
            </Button>
          </Panel>
        )}
      </aside>
    </div>
  );
}
