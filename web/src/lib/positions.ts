import type { Position } from './types';

/**
 * How far before the last reception to ask again: a row is stamped when its
 * upload starts and only becomes readable when it ends.
 */
const OVERLAP_MS = 30_000;

export interface Traces {
  /** In capture order. */
  positions: Position[];
  /** Latest reception time seen, empty before the first load. */
  receivedAt: string;
}

export const emptyTraces = (): Traces => ({ positions: [], receivedAt: '' });

/** Reception time from which to fetch; empty means everything. */
export const fetchSince = ({ receivedAt }: Traces): string =>
  receivedAt && new Date(Date.parse(receivedAt) - OVERLAP_MS).toISOString();

/** Adds the fetched rows, ignoring the ones already there. */
export function addPositions(traces: Traces, rows: Position[]): Traces {
  const key = (p: Position) => `${p.team_id} ${p.recorded_at}`;
  const known = new Set(traces.positions.map(key));
  const added = rows.filter((p) => !known.has(key(p)));
  let { receivedAt } = traces;
  for (const p of rows) {
    if (p.received_at && (!receivedAt || Date.parse(p.received_at) > Date.parse(receivedAt))) receivedAt = p.received_at;
  }
  const positions = added.length
    ? [...traces.positions, ...added].sort((a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at))
    : traces.positions;
  return { positions, receivedAt };
}
