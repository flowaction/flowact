// The monday contract board's items on a Gantt or a Scheduler for monday-calendar.test.mjs, with the default work
// schedule and time offs of the availability fixture read into a WorkCalendar by @flowact/reference. Times read and
// write the timeline column's raw `value` and assignments its people column. `?c=` picks the component:
// - `task`: a Gantt whose default calendar is monday's.
// - `resource`: a Gantt on an always-working calendar whose resources (the board's people and team) are on monday's.
// - `always`: the same Gantt with no resources, so nothing limits a move.
// - `resource-week`, `resource-day`: a Scheduler resource view whose rows are on monday's calendar. `?date=` is its day.
import { createStore } from '@flowact/data';
import { createGantt } from '@flowact/gantt';
import { mondayCalendar, mondayColumn, mondayPeople } from '@flowact/reference';
import { createScheduler } from '@flowact/scheduler';
import { minuteFromCivil, WorkCalendar } from '@flowact/scheduling';
import { wallTime } from '@flowact/recurrence';
import availability from '../../../../fixtures/contracts/monday/availability.json';
import board from '../../../../fixtures/contracts/monday/board.json';
import users from '../../../../fixtures/contracts/monday/users.json';

const params = new URLSearchParams(location.search);
const c = params.get('c') ?? 'task';
const monday = mondayCalendar(availability.data);
const ALWAYS = new WorkCalendar({ week: Array.from({ length: 7 }, () => [[0, 1440]]) });
const people = [...users.data.users.map((u) => ({ id: `person:${u.id}`, name: u.name })), { id: 'team:7300', name: 'Platform team' }];
const resources = { records: createStore({ getId: (p) => p.id, records: people }), name: (p) => p.name, calendar: () => 'monday' };
const calendars = new Map([['monday', monday]]);
const times = { start: mondayColumn('plan', 'from'), end: mondayColumn('plan', 'to') };
const owner = mondayPeople('owner');
const title = (r) => r.name;
const store = createStore({ getId: (r) => r.id, records: board.data.boards[0].items_page.items, historyLimit: 20 });
const root = document.getElementById('root');

let view;
if (c.startsWith('resource-')) {
  const [y, m, d] = (params.get('date') ?? '2026-12-21').split('-').map(Number);
  view = createScheduler(root, {
    store,
    fields: times,
    writer: { newId: () => { throw new Error('monday items do not recur'); }, write: (r) => r },
    title,
    view: c,
    date: wallTime(y, m, d),
    now: () => wallTime(y, m, d),
    zone: 'UTC',
    locale: 'en-US',
    resources: { ...resources, assignments: owner, calendars },
    label: 'Calendar',
  });
} else {
  view = createGantt(root, {
    store,
    fields: { ...times, name: { read: title, write: (r, name) => ({ ...r, name }) }, ...(c === 'resource' && { assignments: owner }) },
    calendar: c === 'task' ? monday : ALWAYS,
    ...(c === 'resource' && { calendars, resources }),
    zone: 'UTC',
    project: { start: minuteFromCivil({ year: 2026, month: 11, day: 30 }) },
    today: false,
    label: 'Items',
    gridWidth: 260,
    columns: [{ id: 'name', header: 'Name', value: title, width: 200 }],
  });
}
Object.assign(window, { view, store });
