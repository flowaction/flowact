import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isoDate, isoLocalDateTime, keyField, type TimeField, type WallTime } from '@flowact/time';
import { cardDates } from '../src/date.ts';

interface Row {
  readonly start?: string;
  readonly end?: string;
  readonly done?: boolean;
}
const wall = (iso: string): WallTime => Date.parse(`${iso}Z`) as WallTime;
const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const dayTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
/** A field whose value is date-only or timed per record, as a consumer's own field may be. */
const either = (key: 'start' | 'end'): TimeField<Row> => ({
  read: (r, zone) => keyField<Row>(key, r[key]?.includes('T') ? isoLocalDateTime : isoDate).read(r, zone),
  write: (r) => r,
});

test('cardEnd: one range text, a date-only end being the last day shown; an empty end or start shows the other date alone', () => {
  const at = cardDates<Row>({ cardDate: keyField('start', isoDate), cardEnd: keyField('end', isoDate), locale: 'en-US' }, 'UTC');
  assert.equal(at({ start: '2026-03-02', end: '2026-03-05' })[0], day.formatRange(wall('2026-03-02T00:00'), wall('2026-03-05T00:00')));
  assert.equal(at({ start: '2026-03-02', end: '2026-03-05' })[0], 'Mar 2\u2009–\u20095, 2026');
  assert.equal(at({ start: '2026-03-02', end: '2026-03-02' })[0], 'Mar 2, 2026');
  assert.equal(at({ start: '2026-03-02' })[0], 'Mar 2, 2026');
  assert.equal(at({ end: '2026-03-05' })[0], 'Mar 5, 2026');
  assert.deepEqual(at({}), ['', false]);
  const timed = cardDates<Row>({ cardDate: keyField('start', isoLocalDateTime), cardEnd: keyField('end', isoLocalDateTime), locale: 'en-US' }, 'UTC');
  assert.equal(timed({ start: '2026-03-02T09:00', end: '2026-03-04T17:30' })[0], dayTime.formatRange(wall('2026-03-02T09:00'), wall('2026-03-04T17:30')));
});

test('cardEnd: an end before the start shows the start alone; a date-only date writes the range in the date style', () => {
  const mixed = cardDates<Row>({ cardDate: either('start'), cardEnd: either('end'), locale: 'en-US', overdue: true, now: () => wall('2026-03-04T12:00') }, 'UTC');
  assert.deepEqual(mixed({ start: '2026-03-05', end: '2026-03-02' }), ['Mar 5, 2026', false], 'the start alone, judged as the last date');
  assert.deepEqual(mixed({ start: '2026-03-05T09:00', end: '2026-03-05T08:00' }), [dayTime.format(wall('2026-03-05T09:00')), false]);
  assert.equal(mixed({ start: '2026-03-05T09:00', end: '2026-03-05' })[0], 'Mar 5, 2026', 'a date-only end on the start day is not before it');
  assert.equal(mixed({ start: '2026-03-02', end: '2026-03-05T17:00' })[0], day.formatRange(wall('2026-03-02T00:00'), wall('2026-03-05T17:00')));
  assert.equal(mixed({ start: '2026-03-02T09:00', end: '2026-03-05' })[0], 'Mar 2\u2009–\u20095, 2026');
  assert.deepEqual(mixed({ start: '2026-03-02', end: '2026-03-04T11:00' }), ['Mar 2\u2009–\u20094, 2026', true], 'a timed end is still judged by its time');
});

test('overdue: a timed last date before now, a date-only one before today; the function picks the cards; now is called only for them', () => {
  let now = wall('2026-03-05T10:00');
  let calls = 0;
  const clock = (): WallTime => (calls++, now);
  const days = cardDates<Row>({ cardDate: keyField('start', isoDate), cardEnd: keyField('end', isoDate), overdue: (r) => !r.done, now: clock }, 'UTC');
  assert.equal(days({ start: '2026-03-01', end: '2026-03-05' })[1], false, 'the end day is today');
  assert.equal(days({ start: '2026-03-01', end: '2026-03-04' })[1], true, 'the end day was yesterday');
  assert.equal(days({ start: '2026-03-04' })[1], true, 'no end: the start is the last date');
  assert.equal(days({ start: '2026-03-01', end: '2026-03-06' })[1], false, 'an end after today; the start does not count');
  const before = calls;
  assert.equal(days({ start: '2026-03-01', done: true })[1], false, 'the function leaves the card out');
  assert.equal(calls, before, 'a card the function leaves out does not read the clock');
  const timed = cardDates<Row>({ cardDate: keyField('start', isoLocalDateTime), overdue: true, now: clock }, 'UTC');
  assert.equal(timed({ start: '2026-03-05T09:59' })[1], true);
  assert.equal(timed({ start: '2026-03-05T10:00' })[1], false, 'now itself is not past');
  now = wall('2026-03-05T09:00');
  assert.equal(timed({ start: '2026-03-05T09:59' })[1], false, 'each call reads now');
  const off = cardDates<Row>({ cardDate: keyField('start', isoDate), now: clock }, 'UTC');
  assert.equal(off({ start: '2020-01-01' })[1], false, 'no overdue option, never overdue');
});
