// A Berlin Gantt whose task grid edits one time representation, for gantt-time-editor.test.mjs:
// `?rep=<name>` picks it from REPS (scenario.js), `?summary` adds its childless summary S, `?messages` replaces the time editor texts,
// `?units` gives the Gantt messages duration unit words (`day` for `d`), `?decimal` writes lengths in decimal days and `?dateGrid` adds the
// editors' date grid. B follows A (FS) under autoSchedule; C works around the clock (`calendars`), so its Saturday is a working day.
import { createStore } from '@flowact/data';
import { createGantt } from '@flowact/gantt';
import { autoSchedule, minuteFromCivil, WorkCalendar } from '@flowact/scheduling';
import { dateGrid, segmentedInput } from '@flowact/time-editor';
import { REPS, ZONE } from './scenario.js';

const params = new URLSearchParams(location.search);
// ?dateGrid with optional locale, hourCycle, calendarSystem and weekStart: the host settings its editors' date grid follows.
const host = params.has('dateGrid')
  ? { dateGrid, ...Object.fromEntries(['locale', 'hourCycle', 'calendarSystem', 'weekStart'].filter((k) => params.has(k)).map((k) => [k, k === 'weekStart' ? Number(params.get(k)) : params.get(k)])) }
  : {};
const rep = REPS[params.get('rep') ?? 'minute'];
const day = [[540, 1020]];
const calendar = new WorkCalendar({ week: [[], day, day, day, day, day, []] });
const all = [[0, 1440]];
const calendars = new Map([['all-day', new WorkCalendar({ week: [all, all, all, all, all, all, all] })]]);
const project = { start: minuteFromCivil({ year: 2026, month: 11, day: 2, hour: 9 }) };
const records = params.has('summary') ? [...rep.records, rep.summary] : rep.records;
const store = createStore({ getId: (r) => r.id, records, historyLimit: 20 });
const fields = { ...rep.fields, predecessors: 'preds', calendar: 'calendar', name: 'name', kind: 'kind' };
const scheduler = autoSchedule(store, fields, { project, calendar, calendars, zone: ZONE });
const gantt = createGantt(document.getElementById('root'), {
  store,
  fields,
  calendar,
  calendars,
  columns: [{ id: 'name', header: 'Task', value: (r) => r.name, width: 60 }, ...rep.columns],
  label: 'Tasks',
  gridWidth: 560,
  zone: ZONE,
  project,
  today: false,
  scheduler,
  ...host,
  // ?segments: the date and time inputs as the suite's own sections.
  ...(params.has('segments') && { segmentedInput }),
  ...(params.has('messages') && { timeEditorMessages: { zone: (name, offset) => `Zone ${name} ${offset}`, nonWorking: 'Day off' } }),
  ...(params.has('units') && { messages: { units: { w: 'wk', d: 'day', h: 'hr', m: 'min' } } }),
  ...(params.has('decimal') && { decimalDuration: 'd' }),
});
Object.assign(window, { gantt, store });
