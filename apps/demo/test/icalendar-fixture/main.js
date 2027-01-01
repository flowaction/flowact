// The iCalendar contract fixtures imported into one store that a Grid and a Scheduler share, both in the `?zone=` display
// zone (default UTC), for icalendar.test.mjs. The files come in as bytes, since a fold may split a UTF-8 character.
// `exportIcs()` writes the store back into both files' calendars. `?grid` adds the scheduler's grid view. `?dateGrid`
// with optional `locale`, `hourCycle`, `calendarSystem` and `weekStart` gives the scheduler those host settings.
import { createStore } from '@flowact/data';
import { createGrid } from '@flowact/grid';
import { icsFields, icsText, icsWriter, readIcs, writeIcs } from '@flowact/icalendar';
import { wallTime } from '@flowact/recurrence';
import { createScheduler, schedulerGridView } from '@flowact/scheduler';
import { dateGrid } from '@flowact/time-editor';
import events from '../../../../fixtures/contracts/icalendar/events.ics?url';
import todos from '../../../../fixtures/contracts/icalendar/todos.ics?url';

const files = (await Promise.all([events, todos].map((url) => fetch(url).then((r) => r.arrayBuffer())))).map((b) => readIcs(new Uint8Array(b)));
const store = createStore({ getId: (r) => r.id, records: files.flatMap((f) => f.records) });
const exportIcs = () => writeIcs({ calendars: files.flatMap((f) => f.calendars) }, store.ids().map((id) => store.get(id)));
const zone = new URLSearchParams(location.search).get('zone') ?? 'UTC';
const q = new URLSearchParams(location.search);
const host = q.has('dateGrid') ? { dateGrid, ...Object.fromEntries(['locale', 'hourCycle', 'calendarSystem', 'weekStart'].filter((k) => q.has(k)).map((k) => [k, k === 'weekStart' ? Number(q.get(k)) : q.get(k)])) } : {};
const title = (r) => icsText(r, 'SUMMARY') ?? '';
const grid = createGrid(document.getElementById('grid'), {
  source: store,
  zone,
  label: 'Records',
  columns: [
    { id: 'id', header: 'Id', value: (r) => r.id, width: 320 },
    { id: 'title', header: 'Title', value: title, width: 320 },
    { id: 'start', header: 'Start', time: icsFields.start, width: 180 },
    { id: 'end', header: 'End', time: icsFields.end, width: 180 },
  ],
});
const scheduler = createScheduler(document.getElementById('scheduler'), {
  store,
  fields: icsFields,
  writer: icsWriter,
  title,
  view: 'month',
  date: wallTime(2026, 11, 1),
  now: () => wallTime(2026, 11, 1),
  zone,
  locale: 'en-US',
  maxLanes: 20,
  label: 'Calendar',
  ...(new URLSearchParams(location.search).has('grid') && { gridView: schedulerGridView() }),
  ...host,
});
Object.assign(window, { store, grid, scheduler, exportIcs });
