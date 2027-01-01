import type { LocalPunch, Position, Punch } from './types';

export interface SyncStore {
  punches(): Promise<LocalPunch[]>;
  markSynced(ids: string[]): Promise<void>;
  positions(limit: number): Promise<Position[]>;
  dropPositions(sent: Position[]): Promise<void>;
}

export interface Remote {
  /** Ces envois doivent être idempotents. */
  sendPunches(punches: Punch[]): Promise<void>;
  sendPositions(positions: Position[]): Promise<void>;
}

const BATCH = 500;

/**
 * Envoie ce qui attend. Rien n'est retiré de la file avant l'accusé du serveur.
 * Une validation refusée ne bloque ni les autres ni les positions.
 */
export async function flush(store: SyncStore, remote: Remote): Promise<number> {
  let errors = 0;
  for (const { synced, ...punch } of await store.punches()) {
    if (synced) continue;
    try {
      await remote.sendPunches([punch]);
      await store.markSynced([punch.id]);
    } catch {
      errors++;
    }
  }
  const byTeam = new Map<string, Position[]>();
  for (const p of await store.positions(BATCH)) {
    byTeam.set(p.team_id, [...(byTeam.get(p.team_id) ?? []), p]);
  }
  for (const batch of byTeam.values()) {
    try {
      await remote.sendPositions(batch);
      await store.dropPositions(batch);
    } catch {
      errors++;
    }
  }
  return errors;
}
