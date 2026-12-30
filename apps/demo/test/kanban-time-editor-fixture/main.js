// A Kanban board in Berlin whose card editor has one field per time representation, for
// kanban-time-editor.test.mjs. Cards a and b hold the same representations in the other raw type where a format keeps
// it (epoch and seconds as number or digit string, offset as +0100 or +01:00). The timeline is one value holding a
// start and an inclusive end, as a monday timeline column does. The trip's ends keep their wall clocks in their own
// zones: New York and London on card a, New York for both on card b. Card a's call keeps its New York wall clock with
// the offset. Weekends are days off in the work calendar.
import { createStore } from '@flowact/data';
import { createKanban, evenKeys } from '@flowact/kanban';
import { WorkCalendar } from '@flowact/scheduling';
import { epochMs, isoDate, isoDateTime, isoLocalDateTime, keyDuration, keyField, seconds, workUnits } from '@flowact/time';
import { dateGrid, segmentedInput } from '@flowact/time-editor';

const q = new URLSearchParams(location.search);
// ?dateGrid with optional locale, hourCycle, calendarSystem and weekStart: the host settings its editors' date grid follows.
const host = q.has('dateGrid')
  ? { dateGrid, ...Object.fromEntries(['locale', 'hourCycle', 'calendarSystem', 'weekStart'].filter((k) => q.has(k)).map((k) => [k, k === 'weekStart' && /^\d$/.test(q.get(k)) ? Number(q.get(k)) : q.get(k)])) }
  : {};
const units = { hoursPerDay: 8, daysPerWeek: 5 };
const day = [[540, 1020]];
const [first, second] = evenKeys(2);
const store = createStore({
  getId: (r) => r.id,
  records: [
    { id: 'a', title: 'Alpha', status: 'todo', order: first, due: '2026-12-18', created: '2026-10-05T09:12:40.118+0100', start: 1791187200000, meet: '2026-11-10T12:00', local: '2026-03-10T09:00', zone: 'America/New_York', timeline: { from: '2026-12-01', to: '2026-12-04' }, estimate: '1d 4h', spent: 5400, leave: '2026-03-10T09:00', back: '2026-03-12T17:00', backZone: 'Europe/London', call: '2026-10-31T09:00-04:00' },
    { id: 'b', title: 'Beta', status: 'todo', order: second, due: '2026-12-19', created: '2026-10-06T16:30:00+01:00', start: '1791187200000', meet: '2026-11-10T12:00:00', local: '2026-03-10T09:00', zone: 'America/New_York', timeline: { from: '2026-12-07', to: '2026-12-07' }, estimate: '1.5h', spent: '5400', leave: '2026-03-10T09:00', back: '2026-03-12T17:00', backZone: 'America/New_York' },
  ],
});
const kanban = createKanban(document.getElementById('board'), {
  store,
  column: 'status',
  columns: [{ id: 'todo', label: 'To do' }],
  rank: 'order',
  label: 'Cards',
  cardHeight: 40,
  card: (el) => ({ update: (r) => void (el.textContent = r.title) }),
  zone: 'Europe/Berlin',
  calendar: new WorkCalendar({ week: [[], day, day, day, day, day, []] }),
  ...host,
  // ?segments: the date and time inputs as the suite's own sections.
  ...(q.has('segments') && { segmentedInput }),
  fields: [
    { key: 'title', label: 'Title' },
    { key: 'due', label: 'Due', time: keyField('due', isoDate) },
    { key: 'created', label: 'Created', time: keyField('created', isoDateTime) },
    { key: 'start', label: 'Start', time: keyField('start', epochMs) },
    { key: 'meet', label: 'Meet', time: keyField('meet', isoLocalDateTime) },
    { key: 'local', label: 'Local', time: keyField('local', isoLocalDateTime, { zone: 'zone' }) },
    { key: 'timeline', label: 'Timeline', time: keyField(['timeline', 'from'], isoDate), end: keyField(['timeline', 'to'], isoDate) },
    { key: 'estimate', label: 'Estimate', duration: keyDuration('estimate', workUnits(units), 'work'), workDay: units },
    { key: 'spent', label: 'Spent', duration: keyDuration('spent', seconds, 'elapsed') },
    { key: 'trip', label: 'Trip', time: keyField('leave', isoLocalDateTime, { zone: 'zone' }), end: keyField('back', isoLocalDateTime, { zone: 'backZone' }) },
    { key: 'call', label: 'Call', time: keyField('call', isoDateTime, { zone: 'zone' }) },
  ],
});
Object.assign(window, { kanban, store });
