import { describe, expect, it } from 'vitest';
import {
  equivalentOrders,
  formatDuration,
  hashCode,
  mergePunches,
  nextControl,
  timing,
  tryPunch,
} from '../src/lib/race';
import type { Control, LocalPunch } from '../src/lib/types';

async function control(id: string, kind: Control['kind'], code: string): Promise<Control> {
  return {
    id, kind, event_id: 'e', number: 0, x_px: 0, y_px: 0, description: '', challenge: '',
    code_hash: await hashCode(id, code),
  };
}

const course = async () => [
  await control('s', 'start', '1111'),
  await control('a', 'control', '2222'),
  await control('f', 'finish', '3333'),
];

describe('tryPunch', () => {
  it('validates the expected control and moves on', async () => {
    const controls = await course();
    const result = await tryPunch('t', controls, [], '1111');
    expect(result.ok).toBe(true);
    if (result.ok) expect(nextControl(controls, [result.punch])?.id).toBe('a');
  });

  it('rejects a wrong code, and flags the code of another control', async () => {
    const controls = await course();
    expect(await tryPunch('t', controls, [], '0000')).toEqual({ ok: false, reason: 'wrong' });
    expect(await tryPunch('t', controls, [], '2222')).toEqual({ ok: false, reason: 'other' });
  });

  it('rejects a punch after the finish', async () => {
    const controls = await course();
    const punches: LocalPunch[] = [];
    for (const code of ['1111', '2222', '3333']) {
      const r = await tryPunch('t', controls, punches, code);
      if (r.ok) punches.push(r.punch);
    }
    expect(punches).toHaveLength(3);
    expect(await tryPunch('t', controls, punches, '1111')).toEqual({ ok: false, reason: 'done' });
  });
});

it('computes the time between start and finish', async () => {
  const controls = await course();
  const t = timing(controls, [
    { control_id: 's', punched_at: '2027-05-01T10:00:00Z' },
    { control_id: 'f', punched_at: '2027-05-01T11:02:03Z' },
  ]);
  expect(formatDuration(t.finishedAt! - t.startedAt!)).toBe('1:02:03');
});

it('merges without duplicates, the server being authoritative', () => {
  const base = { id: '1', team_id: 't', control_id: 'a', code_entered: '1', punched_at: '2' };
  const merged = mergePunches(
    [{ ...base, synced: false }, { ...base, id: '2', control_id: 'b', punched_at: '3', synced: false }],
    [{ ...base, id: '9', punched_at: '1' }],
  );
  expect(merged.map((p) => [p.id, p.synced])).toEqual([['9', true], ['2', false]]);
  // A punch sent then deleted by the admin disappears from the phone.
  expect(mergePunches([{ ...base, synced: true }], [])).toEqual([]);
});

it('builds equivalent yet different courses', () => {
  const orders = equivalentOrders([1, 2, 3, 4, 5, 6], 4);
  expect(new Set(orders.map(String)).size).toBe(4);
  for (const order of orders) expect([...order].sort()).toEqual([1, 2, 3, 4, 5, 6]);
});
