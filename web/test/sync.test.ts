import { describe, expect, it } from 'vitest';
import { flush, type Abandon, type Remote, type SyncStore } from '../src/lib/sync';
import type { LocalError, LocalPunch, Position } from '../src/lib/types';

const punch = (id: string): LocalPunch => ({
  id, team_id: 't', control_id: id, code_entered: '1111', punched_at: id, synced: false,
});
const position: Position = { team_id: 't', recorded_at: 'x', lat: 45, lon: 4, accuracy_m: 5 };

function memory(punches: LocalPunch[], positions: Position[], errors: LocalError[] = [], abandons: Abandon[] = []) {
  const store: SyncStore = {
    punches: async () => punches,
    errors: async () => errors,
    markSynced: async (ids) => [...punches, ...errors].forEach((p) => ids.includes(p.id) && (p.synced = true)),
    abandons: async () => [...abandons],
    markAbandonSent: async (teamId) => {
      abandons.splice(abandons.findIndex((a) => a.team_id === teamId), 1);
    },
    positions: async () => [...positions],
    dropPositions: async (sent) => {
      for (const p of sent) positions.splice(positions.indexOf(p), 1);
    },
  };
  return { store, punches, positions };
}

describe('flush', () => {
  it('keeps everything queued without network, then sends once', async () => {
    const { store, punches, positions } = memory([punch('a')], [position]);
    const down: Remote = {
      sendPunches: async () => { throw new Error('offline'); },
      sendErrors: async () => {},
      sendPositions: async () => { throw new Error('offline'); },
      sendAbandon: async () => { throw new Error('offline'); },
    };
    expect(await flush(store, down)).toBe(2);
    expect(punches[0].synced).toBe(false);
    expect(positions).toHaveLength(1);

    const sent: string[] = [];
    const up: Remote = {
      sendPunches: async (p) => { sent.push(...p.map((x) => x.id)); },
      sendErrors: async () => {},
      sendPositions: async () => {},
      sendAbandon: async () => {},
    };
    await flush(store, up);
    await flush(store, up);
    expect(sent).toEqual(['a']);
    expect(positions).toHaveLength(0);
  });

  it('a rejected punch does not block the following ones', async () => {
    const { store, punches } = memory([punch('a'), punch('b')], []);
    await flush(store, {
      sendPunches: async ([p]) => { if (p.id === 'a') throw new Error('rejected'); },
      sendErrors: async () => {},
      sendPositions: async () => {},
      sendAbandon: async () => {},
    });
    expect(punches.map((p) => p.synced)).toEqual([false, true]);
  });

  it('sends the wrong codes once', async () => {
    const error: LocalError = { id: 'e', team_id: 't', control_id: 'a', code_entered: '0000', entered_at: 'x', synced: false };
    const { store } = memory([], [], [error]);
    const sent: string[] = [];
    const remote: Remote = {
      sendPunches: async () => {},
      sendErrors: async (e) => { sent.push(...e.map((x) => x.id)); },
      sendPositions: async () => {},
      sendAbandon: async () => {},
    };
    await flush(store, remote);
    await flush(store, remote);
    expect(sent).toEqual(['e']);
  });

  it('keeps a withdrawal queued until the server has it', async () => {
    const { store } = memory([], [], [], [{ team_id: 't', abandoned_at: 'x' }]);
    const up: Remote = { sendPunches: async () => {}, sendErrors: async () => {}, sendPositions: async () => {}, sendAbandon: async () => {} };
    expect(await flush(store, { ...up, sendAbandon: async () => { throw new Error('offline'); } })).toBe(1);
    expect(await store.abandons()).toHaveLength(1);
    await flush(store, up);
    expect(await store.abandons()).toHaveLength(0);
  });
});
