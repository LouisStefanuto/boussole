import { openDB } from 'idb';
import type { Bundle, LocalError, LocalPunch, Position } from './types';

export interface StoredRace {
  bundle: Bundle;
  mapImage: Blob;
  punches: LocalPunch[];
  /** The team gave up and the server does not know it yet. */
  abandonPending?: boolean;
  errors?: LocalError[]; // absent from races stored by earlier versions
  /** A teammate's phone: it shows the map and records nothing. */
  follower?: boolean;
  /** When a follower entered the start code here, to see the map without network. */
  unlockedAt?: string;
}

const db = openDB('boussole', 1, {
  upgrade(d) {
    d.createObjectStore('races');
    d.createObjectStore('positions', { keyPath: ['team_id', 'recorded_at'] });
  },
});

export const loadRace = async (teamId: string): Promise<StoredRace | undefined> =>
  (await db).get('races', teamId);

export const saveRace = async (race: StoredRace): Promise<void> => {
  await (await db).put('races', race, race.bundle.team.id);
};

export const allRaces = async (): Promise<StoredRace[]> => (await db).getAll('races');

/** Updates a race in a single transaction (sync and input run concurrently). */
export async function updateRace(
  teamId: string,
  change: (race: StoredRace) => StoredRace,
): Promise<StoredRace | undefined> {
  const tx = (await db).transaction('races', 'readwrite');
  const current: StoredRace | undefined = await tx.store.get(teamId);
  const next = current && change(current);
  if (next) await tx.store.put(next, teamId);
  await tx.done;
  return next;
}

export const addPosition = async (p: Position): Promise<void> => {
  await (await db).put('positions', p);
};

export const pendingPositions = async (limit: number): Promise<Position[]> =>
  (await db).getAll('positions', undefined, limit);

export const dropPositions = async (sent: Position[]): Promise<void> => {
  const tx = (await db).transaction('positions', 'readwrite');
  for (const p of sent) await tx.store.delete([p.team_id, p.recorded_at]);
  await tx.done;
};

export const forgetRace = async (teamId: string): Promise<void> => {
  await (await db).delete('races', teamId);
};
