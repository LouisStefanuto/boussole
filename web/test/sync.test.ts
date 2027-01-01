import { describe, expect, it } from 'vitest';
import { flush, type Remote, type SyncStore } from '../src/lib/sync';
import type { LocalPunch, Position } from '../src/lib/types';

const punch = (id: string): LocalPunch => ({
  id, team_id: 't', control_id: id, code_entered: '1111', punched_at: id, synced: false,
});
const position: Position = { team_id: 't', recorded_at: 'x', lat: 45, lon: 4, accuracy_m: 5 };

function memory(punches: LocalPunch[], positions: Position[]) {
  const store: SyncStore = {
    punches: async () => punches,
    markSynced: async (ids) => punches.forEach((p) => ids.includes(p.id) && (p.synced = true)),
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
      sendPositions: async () => { throw new Error('offline'); },
    };
    expect(await flush(store, down)).toBe(2);
    expect(punches[0].synced).toBe(false);
    expect(positions).toHaveLength(1);

    const sent: string[] = [];
    const up: Remote = {
      sendPunches: async (p) => { sent.push(...p.map((x) => x.id)); },
      sendPositions: async () => {},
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
      sendPositions: async () => {},
    });
    expect(punches.map((p) => p.synced)).toEqual([false, true]);
  });
});
