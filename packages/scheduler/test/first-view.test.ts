// The table a server writes for a scheduler: the shown range by day, with the agenda's texts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { schedulerFirstView, type SchedulerOptions } from '../src/index.ts';
import { at, fields, store, writer, type Ev } from './helpers.ts';

const options: SchedulerOptions<Ev> = {
  store: store([
    { id: 'a', title: 'Stand-up <i>', start: at('2026-03-02 09:00'), end: at('2026-03-02 09:15'), rrule: 'FREQ=DAILY;COUNT=2' },
    { id: 'b', title: 'Trip', start: at('2026-03-03'), end: at('2026-03-05'), allDay: true },
    { id: 'c', title: 'Next week', start: at('2026-03-10 09:00'), end: at('2026-03-10 10:00') },
  ]),
  fields,
  writer: writer(),
  title: (r) => r.title ?? '',
  date: at('2026-03-04'),
  locale: 'en-US',
  hourCycle: 'h23',
  zone: 'UTC',
};
const cells = (html: string): string[][] => [...html.matchAll(/<tr>(.*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((c) => c[1]!.replace(/<[^>]*>/g, '').replace(/ /g, ' ')));

test('the events of the shown range stand under their days, a repeating one on each', () => {
  const html = schedulerFirstView(options);
  assert.deepEqual(cells(html), [
    ['Monday, March 2, 2026'],
    ['09:00 to 09:15', 'Stand-up &lt;i&gt;'],
    ['Tuesday, March 3, 2026'],
    ['Ends Wed, Mar 4', 'Trip'],
    ['09:00 to 09:15', 'Stand-up &lt;i&gt;'],
    ['Wednesday, March 4, 2026'],
    ['Ends Wed, Mar 4', 'Trip'],
  ]);
  assert.match(html, /<caption>Mar 2.*8, 2026<\/caption>/);
});

test('the filter, hidden weekdays, and the limit are applied', () => {
  assert.deepEqual(cells(schedulerFirstView({ ...options, filter: (r) => r.id === 'b', hiddenWeekdays: [2] })), [['Wednesday, March 4, 2026'], ['Ends Wed, Mar 4', 'Trip']]);
  assert.deepEqual(cells(schedulerFirstView(options, { rows: 2 })).slice(2), [['+5']]);
});

test('a month view of weeks lists those weeks', () => {
  const html = schedulerFirstView({ ...options, view: 'month', monthWeeks: 1 });
  assert.match(html, /<caption>Mar 2.*8, 2026<\/caption>/);
  assert.ok(!html.includes('Next week'));
});
