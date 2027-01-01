import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect } from '@flowact/data';
import { eventOccurrences, type EventFields, type Occurrence } from '@flowact/scheduler';
import type { WallRange } from '@flowact/recurrence';
import { showsIn } from '../src/events.ts';
import { at, fields, fmt, source, store, type Ev } from './helpers.ts';

const show = (os: readonly Occurrence[]) => os.map((o) => `${String(o.id)} ${fmt(o.start)}..${fmt(o.end)}${o.instance ? ` <${String(o.instance.series)} ${fmt(o.instance.start)}>` : ''}`);

test('single events: half-open window, end exclusive, zero-length events at the window start count', () => {
  const s = store([
    { id: 'before', start: at('2026-03-01 09:00'), end: at('2026-03-02 00:00') },
    { id: 'across', start: at('2026-03-01 22:00'), end: at('2026-03-02 01:00') },
    { id: 'point', start: at('2026-03-02 00:00'), end: at('2026-03-02 00:00') },
    { id: 'last', start: at('2026-03-02 23:00'), end: at('2026-03-03 02:00') },
    { id: 'after', start: at('2026-03-03 00:00'), end: at('2026-03-03 01:00') },
  ]);
  const got = eventOccurrences(source(s), { from: at('2026-03-02'), to: at('2026-03-03') });
  assert.deepEqual(show(got), ['across 2026-03-01 22:00..2026-03-02 01:00', 'point 2026-03-02 00:00..2026-03-02 00:00', 'last 2026-03-02 23:00..2026-03-03 02:00']);
});

test('series: EXDATE removes an instance, an exception replaces one wherever it moved, instances starting before the window overlap it', () => {
  const series: Ev = { id: 's', start: at('2026-03-02 22:00'), end: at('2026-03-03 02:00'), rrule: 'FREQ=DAILY;COUNT=6', exdate: [at('2026-03-04 22:00')] };
  const s = store([
    series,
    // Moves Mar 5 out of the window.
    { id: 'x1', start: at('2026-04-01 10:00'), end: at('2026-04-01 11:00'), rid: { series: 's', start: at('2026-03-05 22:00') } },
    // Moves Mar 7 (outside the window) into it.
    { id: 'x2', start: at('2026-03-04 08:00'), end: at('2026-03-04 09:00'), rid: { series: 's', start: at('2026-03-07 22:00') } },
  ]);
  const got = eventOccurrences(source(s), { from: at('2026-03-03'), to: at('2026-03-07') });
  assert.deepEqual(show(got), [
    's 2026-03-02 22:00..2026-03-03 02:00 <s 2026-03-02 22:00>',
    's 2026-03-03 22:00..2026-03-04 02:00 <s 2026-03-03 22:00>',
    'x2 2026-03-04 08:00..2026-03-04 09:00 <s 2026-03-07 22:00>',
    's 2026-03-06 22:00..2026-03-07 02:00 <s 2026-03-06 22:00>',
  ]);
});

test('an override whose instance is removed takes it out of the series and draws nothing', () => {
  const removed = (r: Ev) => r.title === 'cancelled';
  const s = store([
    { id: 's', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rrule: 'FREQ=DAILY;COUNT=4' },
    // Cancels Mar 3; its own time sits inside the window and is not drawn either.
    { id: 'x1', title: 'cancelled', start: at('2026-03-04 14:00'), end: at('2026-03-04 15:00'), rid: { series: 's', start: at('2026-03-03 09:00') } },
    // Moves Mar 4 and stays drawn.
    { id: 'x2', start: at('2026-03-04 11:00'), end: at('2026-03-04 12:00'), rid: { series: 's', start: at('2026-03-04 09:00') } },
    // Not an override: the flag is not read.
    { id: 'one', title: 'cancelled', start: at('2026-03-03 13:00'), end: at('2026-03-03 14:00') },
  ]);
  const got = eventOccurrences({ records: s, fields: { ...fields, instanceRemoved: removed } }, { from: at('2026-03-01'), to: at('2026-03-08') });
  assert.deepEqual(show(got), [
    's 2026-03-02 09:00..2026-03-02 10:00 <s 2026-03-02 09:00>',
    'one 2026-03-03 13:00..2026-03-03 14:00',
    'x2 2026-03-04 11:00..2026-03-04 12:00 <s 2026-03-04 09:00>',
    's 2026-03-05 09:00..2026-03-05 10:00 <s 2026-03-05 09:00>',
  ]);
});

test('a period load without a removed instance\'s override takes it out of the store, and the instance draws again', async () => {
  const f = { ...fields, instanceRemoved: (r: Ev) => r.title === 'cancelled' };
  const series: Ev = { id: 's', start: at('2026-11-01 09:00'), end: at('2026-11-01 10:00'), rrule: 'FREQ=DAILY;COUNT=6' };
  const cancelled: Ev = { id: 'x6', title: 'cancelled', start: at('2026-11-06 09:00'), end: at('2026-11-06 10:00'), rid: { series: 's', start: at('2026-11-06 09:00') } };
  let sent = [series, cancelled];
  const s = store([]);
  const connection = connect(s, { loadPeriod: async () => sent, save: async () => ({}) }, { getId: (r: Ev) => r.id });
  const overlaps = (r: Ev, w: WallRange) => showsIn(r, f, 'UTC', w);
  const days = () => eventOccurrences({ records: s, fields: f, zone: 'UTC' }, { from: at('2026-11-01'), to: at('2026-11-08') }).map((o) => fmt(o.start).slice(5, 10));
  await connection.period!({ from: at('2026-11-01'), to: at('2026-11-05') }, 'UTC', overlaps);
  assert.deepEqual(days(), ['11-01', '11-02', '11-03', '11-04', '11-05']);
  // The server deletes the override; the next range that holds its time arrives without it.
  sent = [series];
  await connection.period!({ from: at('2026-11-01'), to: at('2026-11-08') }, 'UTC', overlaps);
  assert.equal(s.get('x6'), undefined);
  assert.deepEqual(days(), ['11-01', '11-02', '11-03', '11-04', '11-05', '11-06']);
  connection.dispose();
});

test('showsIn reads a class instance of fields whose methods use private members', () => {
  // Times are read detached, so as properties; the optional parts are methods called on the fields object.
  class Fields implements EventFields<Ev> {
    readonly #title = 'cancelled';
    readonly start = (r: Ev) => r.start;
    readonly end = (r: Ev) => r.end;
    recurrenceId(r: Ev) {
      return this.#title ? r.rid : undefined;
    }
    instanceRemoved(r: Ev) {
      return r.title === this.#title;
    }
  }
  const cancelled: Ev = { id: 'x', title: 'cancelled', start: at('2026-11-06 09:00'), end: at('2026-11-06 10:00'), rid: { series: 's', start: at('2026-11-06 09:00') } };
  const w = { from: at('2026-11-06'), to: at('2026-11-07') };
  assert.equal(showsIn(cancelled, new Fields(), 'UTC', w), true, 'a removing override counts by its own times');
  assert.equal(showsIn(cancelled, new Fields(), 'UTC', { from: at('2026-11-07'), to: at('2026-11-08') }), false);
});

test('all-day flag carries to every instance', () => {
  const s = store([{ id: 'a', start: at('2026-03-02'), end: at('2026-03-04'), allDay: true, rrule: 'FREQ=WEEKLY;COUNT=2' }]);
  const got = eventOccurrences(source(s), { from: at('2026-03-01'), to: at('2026-04-01') });
  assert.deepEqual(got.map((o) => [fmt(o.start), fmt(o.end), o.allDay]), [
    ['2026-03-02 00:00', '2026-03-04 00:00', true],
    ['2026-03-09 00:00', '2026-03-11 00:00', true],
  ]);
});
