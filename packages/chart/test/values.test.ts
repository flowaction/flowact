import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import { readValues, type ValueData } from '../src/values.ts';

interface Item {
  readonly at?: string | null;
  readonly a?: unknown;
  readonly b?: unknown;
}
const data = (records: readonly Item[], time = keyField<Item>('at', isoDateTime)): ValueData<Item> => ({
  kind: 'values',
  records,
  time,
  series: [
    { label: 'A', value: (r) => r.a as number | null },
    { label: 'B', value: (r) => r.b as number | null },
  ],
});
const read = (d: ValueData<Item>, zone = 'UTC') => readValues(d, zone).map((r) => [new Date(r.time.wall).toISOString().slice(0, 16), ...r.values]);

test('rows come in time order with each value or null, records at one time in record order', () => {
  const rows = read(
    data([
      { at: '2026-11-03T10:00:00Z', a: 3, b: -1.5 },
      { at: '2026-11-01T10:00:00Z', a: 1, b: null },
      { at: '2026-11-02T10:00:00Z', a: 2, b: 20 },
      { at: '2026-11-01T10:00:00Z', a: 0, b: 7 },
    ]),
  );
  assert.deepEqual(rows, [
    ['2026-11-01T10:00', 1, null],
    ['2026-11-01T10:00', 0, 7],
    ['2026-11-02T10:00', 2, 20],
    ['2026-11-03T10:00', 3, -1.5],
  ]);
});

test('a record without a readable time, or without a finite number on any line, has no row', () => {
  const rows = read(
    data([
      { at: null, a: 1 },
      { at: 'soon', a: 1 },
      { a: 1 },
      { at: '2026-11-01T10:00:00Z', a: '4', b: true },
      { at: '2026-11-01T11:00:00Z', a: Number.NaN, b: Number.POSITIVE_INFINITY },
      { at: '2026-11-01T12:00:00Z', a: '4', b: 0 },
    ]),
  );
  assert.deepEqual(rows, [['2026-11-01T12:00', null, 0]], 'text, booleans, NaN and infinities are not values; 0 is');
});

test('times are read on the wall clock of the zone, date-only values on their date in every zone', () => {
  const instant = data([{ at: '2026-11-01T06:30:00Z', a: 1 }]);
  assert.deepEqual(read(instant, 'America/New_York'), [['2026-11-01T01:30', 1, null]]);
  assert.deepEqual(read(instant, 'Pacific/Kiritimati'), [['2026-11-01T20:30', 1, null]]);
  const day = data([{ at: '2026-11-01', a: 1 }], keyField<Item>('at', isoDate));
  for (const zone of ['America/New_York', 'Pacific/Kiritimati']) {
    const [row] = readValues(day, zone);
    assert.equal(row?.time.dateOnly, true);
    assert.equal(new Date(row!.time.wall).toISOString(), '2026-11-01T00:00:00.000Z', zone);
  }
});
