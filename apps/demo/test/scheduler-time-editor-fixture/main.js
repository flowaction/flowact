// A Scheduler in UTC on epoch ms fields, for scheduler-time-editor.test.mjs. Ana works Monday to Friday and Ben Tuesday
// to Saturday, so only their merged calendar has Monday off. "text" holds its times as digit strings.
import { createStore } from '@flowact/data';
import { createScheduler, schedulerGridView } from '@flowact/scheduler';
import { assignmentField, WorkCalendar } from '@flowact/scheduling';
import { epochMs, keyField } from '@flowact/time';
import { dateGrid, segmentedInput } from '@flowact/time-editor';
import { writer } from '../../src/scheduler-scenario.ts';

const q = new URLSearchParams(location.search);
// ?dateGrid with optional locale, hourCycle, calendarSystem and weekStart: the host settings its editors' date grid follows.
const host = q.has('dateGrid')
  ? { dateGrid, ...Object.fromEntries(['locale', 'hourCycle', 'calendarSystem', 'weekStart'].filter((k) => q.has(k)).map((k) => [k, k === 'weekStart' && /^\d$/.test(q.get(k)) ? Number(q.get(k)) : q.get(k)])) }
  : {};
// ?grid adds the grid view.
const grid = q.has('grid') ? { gridView: schedulerGridView() } : {};
const HOUR = 3_600_000;
const MONDAY = Date.UTC(2026, 2, 16);
const hours = [[540, 1020]];
const at = (day, hour) => MONDAY + day * 24 * HOUR + hour * HOUR;
const store = createStore({
  getId: (r) => r.id,
  records: [
    { id: 'both', title: 'Pair review', start: at(0, 10), end: at(0, 11), assignees: [{ resource: 'ana' }, { resource: 'ben' }] },
    { id: 'ana', title: 'Solo review', start: at(0, 13), end: at(0, 14), assignees: [{ resource: 'ana' }] },
    { id: 'none', title: 'Open slot', start: at(5, 10), end: at(5, 11) },
    { id: 'text', title: 'Imported', start: String(at(2, 10)), end: String(at(2, 11)) },
  ],
});
const people = createStore({
  getId: (p) => p.id,
  records: [
    { id: 'ana', name: 'Ana', calendar: 'weekdays' },
    { id: 'ben', name: 'Ben', calendar: 'midweek' },
  ],
});
const scheduler = createScheduler(document.getElementById('root'), {
  store,
  fields: { start: keyField('start', epochMs), end: keyField('end', epochMs) },
  writer: writer(),
  title: (r) => r.title,
  view: 'week',
  date: MONDAY,
  zone: 'UTC',
  // ?noLocale leaves the scheduler's locale out.
  ...(!q.has('noLocale') && { locale: 'en-US' }),
  label: 'Team calendar',
  ...host,
  // ?segments: the date and time inputs as the suite's own sections.
  ...(q.has('segments') && { segmentedInput }),
  ...grid,
  resources: {
    records: people,
    assignments: assignmentField('assignees'),
    name: (p) => p.name,
    calendar: (p) => p.calendar,
    calendars: new Map([
      ['weekdays', new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []] })],
      ['midweek', new WorkCalendar({ week: [[], [], hours, hours, hours, hours, hours] })],
    ]),
  },
});
Object.assign(window, { scheduler, store });
