import assert from 'node:assert/strict';
import { test } from 'node:test';
import { epochMs, isFloating, isoDate, isoDateTime, isoLocalDateTime, keyField, minutes, type TimeField, type WallTime } from '@flowact/time';

type Row = { readonly at?: string | number | null; readonly zone?: string | null };

test('a wall-clock format without a record zone is floating, an empty value too', () => {
  const local = keyField<Row>('at', isoLocalDateTime, { zone: 'zone' });
  assert.equal(isFloating(local, { at: '2026-03-10T09:00' }), true);
  assert.equal(isFloating(local, { at: null }), true);
  assert.equal(isFloating(local, {}), true);
  assert.equal(isFloating(local, { at: '2026-03-10T09:00', zone: '' }), true);
  assert.equal(isFloating(keyField<Row>('at', minutes), { at: null }), true);
});

test('a record zone, an instant notation or a date is not floating', () => {
  const local = keyField<Row>('at', isoLocalDateTime, { zone: 'zone' });
  assert.equal(isFloating(local, { at: '2026-03-10T09:00', zone: 'Europe/London' }), false);
  assert.equal(isFloating(local, { at: null, zone: 'Europe/London' }), false);
  assert.equal(isFloating(local, { at: '2026-03-10T09:00', zone: 'Not/AZone' }), false, 'an unreadable zone is still a zone');
  assert.equal(isFloating(keyField<Row>('at', isoDateTime), { at: '2026-03-10T09:00:00Z' }), false);
  assert.equal(isFloating(keyField<Row>('at', isoDateTime), { at: null }), false);
  assert.equal(isFloating(keyField<Row>('at', epochMs), { at: 0 }), false);
  assert.equal(isFloating(keyField<Row>('at', isoDate), { at: '2026-03-10' }), false);
});

test('a field that does not say reads as floating when no zone moves its value', () => {
  type Wall = { readonly at: number | null };
  const wall: TimeField<Wall> = { read: (r) => (r.at === null ? null : { wall: r.at as WallTime, dateOnly: false }), write: (r) => r };
  assert.equal(isFloating(wall, { at: 0 }), true);
  assert.equal(isFloating(wall, { at: null }), false, 'an empty value gives no sign');
  const instant = keyField<Row>('at', isoDateTime);
  assert.equal(isFloating({ read: instant.read, write: instant.write }, { at: '2026-03-10T09:00:00Z' }), false);
  const day = keyField<Row>('at', isoDate);
  assert.equal(isFloating({ read: day.read, write: day.write }, { at: '2026-03-10' }), false);
});
