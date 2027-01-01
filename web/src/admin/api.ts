import { useCallback, useEffect, useRef, useState } from 'react';
import { adminClient as db, check } from '../lib/supabase';
import type { Control, Course, MapInfo, RaceEvent, Team } from '../lib/types';

export { db, check };

export interface EventData {
  event: RaceEvent;
  map: MapInfo | null;
  mapImage: Blob | undefined;
  controls: Control[];
  codes: Map<string, string>;
  courses: Course[];
  /** Controls of each course, in order. */
  routes: Map<string, Control[]>;
  teams: Team[];
}

/** Reads every row, beyond the limit of 1000 per request. */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const batch = check(await page(from, from + 999)) as T[];
    rows.push(...batch);
    if (batch.length < 1000) return rows;
  }
}

async function loadEvent(id: string, previous?: EventData | null): Promise<EventData> {
  const event = check(await db.from('events').select('*').eq('id', id).single()) as RaceEvent;
  const map = check(await db.from('maps').select('*').eq('event_id', id).maybeSingle()) as MapInfo | null;
  const controls = check(await db.from('controls').select('*').eq('event_id', id).order('number')) as Control[];
  const courses = check(await db.from('courses').select('*').eq('event_id', id).order('name')) as Course[];
  const teams = check(await db.from('teams').select('*').eq('event_id', id).order('name')) as Team[];
  const secrets = check(
    await db.from('control_secrets').select('control_id, code, controls!inner(event_id)').eq('controls.event_id', id),
  ) as unknown as { control_id: string; code: string }[];
  const links = check(
    await db.from('course_controls').select('course_id, position, control_id, courses!inner(event_id)')
      .eq('courses.event_id', id).order('position'),
  ) as unknown as { course_id: string; control_id: string }[];
  const byId = new Map(controls.map((c) => [c.id, c]));
  const routes = new Map(
    courses.map((course) => [
      course.id,
      links.filter((l) => l.course_id === course.id).map((l) => byId.get(l.control_id)!),
    ]),
  );
  let mapImage = previous?.map?.image_path === map?.image_path ? previous?.mapImage : undefined;
  if (map && !mapImage) mapImage = check(await db.storage.from('maps').download(map.image_path)) as Blob;
  return { event, map, mapImage, controls, courses, routes, teams, codes: new Map(secrets.map((s) => [s.control_id, s.code])) };
}

export function useEventData(id: string) {
  const [data, setData] = useState<EventData | null>(null);
  const [error, setError] = useState('');

  const latest = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++latest.current;
    const next = await loadEvent(id);
    // A reload started later has fresher data, even if it finished first.
    if (mine !== latest.current) return;
    setData((previous) =>
      previous?.map?.image_path === next.map?.image_path && previous?.mapImage
        ? { ...next, mapImage: previous.mapImage }
        : next,
    );
  }, [id]);

  useEffect(() => {
    reload().catch((e: Error) => setError(e.message));
  }, [reload]);

  /** Runs an action then reloads; the error is shown in the page. */
  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      setError('');
      try {
        await action();
      } catch (e) {
        setError((e as Error).message);
      }
      await reload().catch((e: Error) => setError(e.message));
    },
    [reload],
  );

  return { data, error, reload, run };
}

export type Run = ReturnType<typeof useEventData>['run'];

export function download(name: string, content: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const randomInvite = () =>
  [...crypto.getRandomValues(new Uint8Array(6))].map((n) => ALPHABET[n % ALPHABET.length]).join('');

export function randomCode(used: Iterable<string>): string {
  const taken = new Set(used);
  for (;;) {
    const code = String(crypto.getRandomValues(new Uint16Array(1))[0] % 10_000).padStart(4, '0');
    if (!taken.has(code)) return code;
  }
}
