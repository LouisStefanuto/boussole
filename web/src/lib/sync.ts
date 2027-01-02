import type { LocalError, LocalPunch, Position, Punch, PunchError } from './types';

export interface Abandon {
  team_id: string;
  abandoned_at: string;
}

export interface SyncStore {
  punches(): Promise<LocalPunch[]>;
  errors(): Promise<LocalError[]>;
  /** Ids of punches or errors. */
  markSynced(ids: string[]): Promise<void>;
  abandons(): Promise<Abandon[]>;
  markAbandonSent(teamId: string): Promise<void>;
  positions(limit: number): Promise<Position[]>;
  dropPositions(sent: Position[]): Promise<void>;
}

export interface Remote {
  /** These uploads must be idempotent. */
  sendPunches(punches: Punch[]): Promise<void>;
  sendErrors(errors: PunchError[]): Promise<void>;
  sendPositions(positions: Position[]): Promise<void>;
  sendAbandon(abandon: Abandon): Promise<void>;
}

const BATCH = 500;

/**
 * Sends what is waiting. Nothing leaves the queue before the server confirms.
 * A rejected punch blocks neither the others nor the positions.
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
  for (const { synced, ...error } of await store.errors()) {
    if (synced) continue;
    try {
      await remote.sendErrors([error]);
      await store.markSynced([error.id]);
    } catch {
      errors++;
    }
  }
  for (const abandon of await store.abandons()) {
    try {
      await remote.sendAbandon(abandon);
      await store.markAbandonSent(abandon.team_id);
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
