import { describe, expect, test } from 'vitest';
import { addPositions, emptyTraces, fetchSince } from '../src/lib/positions';

const at = (second: number) => new Date(Date.UTC(2027, 0, 1, 10, 0, second)).toISOString();
const position = (recorded: number, received: number) =>
  ({ team_id: 'a', recorded_at: at(recorded), received_at: at(received), lat: 45, lon: 4, accuracy_m: 5 });

describe('live traces', () => {
  test('the first load asks for everything', () => {
    expect(fetchSince(emptyTraces())).toBe('');
  });

  test('later loads start shortly before the last reception', () => {
    const traces = addPositions(emptyTraces(), [position(0, 50), position(5, 40)]);
    expect(fetchSince(traces)).toBe(at(20));
  });

  test('rows fetched twice are kept once', () => {
    const first = addPositions(emptyTraces(), [position(0, 10)]);
    const second = addPositions(first, [position(0, 10), position(5, 20)]);
    expect(second.positions.map((p) => p.recorded_at)).toEqual([at(0), at(5)]);
  });

  test('positions sent late take their place in the trace', () => {
    const first = addPositions(emptyTraces(), [position(30, 31)]);
    const second = addPositions(first, [position(10, 60)]);
    expect(second.positions.map((p) => p.recorded_at)).toEqual([at(10), at(30)]);
    expect(second.receivedAt).toBe(at(60));
  });
});
