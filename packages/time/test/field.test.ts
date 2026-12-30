import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isoDate, isoDateTime, keyField, type WallTime } from '@flowact/time';

test('keyField reads a nested path and writes a copy, leaving the rest shared', () => {
  const r = { id: 1, fields: { duedate: '2026-11-27', other: { x: 1 } } };
  const f = keyField<typeof r>(['fields', 'duedate'], isoDate);
  const v = f.read(r, 'UTC')!;
  const w = f.write(r, { ...v, wall: (v.wall + 86_400_000) as WallTime }, 'UTC');
  assert.equal(w.fields.duedate, '2026-11-28');
  assert.equal(r.fields.duedate, '2026-11-27');
  assert.equal(w.fields.other, r.fields.other);
});

test('keyField: a missing key reads null; writing null to a missing key returns the same record', () => {
  const r = { id: 1, fields: {} as { duedate?: string | null } };
  const f = keyField<typeof r>(['fields', 'duedate'], isoDate);
  assert.equal(f.read(r, 'UTC'), null);
  assert.equal(f.write(r, null, 'UTC'), r);
  assert.equal(f.write({ id: 1, fields: { duedate: '2026-11-27' } }, null, 'UTC').fields.duedate, null);
});

test('keyField takes a single key and indexes into arrays', () => {
  const r = { d: '2026-01-01', list: [{ d: '2026-02-01' }] };
  assert.equal(keyField<typeof r>('d', isoDate).write(r, isoDate.parse('2026-01-05', 'UTC')!, 'UTC').d, '2026-01-05');
  const w = keyField<typeof r>(['list', 0, 'd'], isoDate).write(r, isoDate.parse('2026-02-05', 'UTC')!, 'UTC');
  assert.ok(Array.isArray(w.list));
  assert.equal(w.list[0]!.d, '2026-02-05');
  assert.equal(r.list[0]!.d, '2026-02-01');
});

test('keyField carries the format date-only mark', () => {
  assert.equal(keyField('d', isoDate).dateOnly, true);
  assert.equal(keyField('d', isoDateTime).dateOnly, undefined);
});
