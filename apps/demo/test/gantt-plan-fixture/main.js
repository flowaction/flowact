// A small plan for gantt-plan.test.mjs. `window.make(options)` draws it with any Gantt options over the page's own and
// answers the Gantt, so a test needs no query switch. `window.calls` holds what the callbacks were given.
// S (summary) holds A, then B after A, then T (summary) with C after B.
import { createStore } from '@flowact/data';
import { readFont } from '@flowact/export';
import { createGantt, ganttScene } from '@flowact/gantt';
import { autoSchedule, minuteFromCivil, WorkCalendar } from '@flowact/scheduling';

const DAY = 480;
const week = [[540, 1020]];
const calendar = new WorkCalendar({ week: [[], week, week, week, week, week, []] });
const calendars = new Map([['weekend', new WorkCalendar({ week: [week, [], [], week, week, week, week] })]]);
const at = (day, hour = 9) => minuteFromCivil({ year: 2026, month: 11, day, hour });
const project = { start: at(2) };
const records = () => [
  { id: 'S', name: 'Site', kind: 'summary' },
  { id: 'A', name: 'Dig', parent: 'S', start: at(2), end: at(4, 17), duration: 3 * DAY, progress: 0.5 },
  { id: 'B', name: 'Pour', parent: 'S', start: at(5), end: at(6, 17), duration: 2 * DAY, preds: [{ source: 'A', type: 'FS' }], progress: 0.5 },
  { id: 'T', name: 'Frame', parent: 'S', kind: 'summary' },
  { id: 'C', name: 'Cut', parent: 'T', start: at(9), end: at(10, 17), duration: 2 * DAY, preds: [{ source: 'B', type: 'FS' }], progress: 0 },
];
const fields = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'preds', calendar: 'calendar', name: 'name', progress: 'progress' };

window.calls = [];
const log = (name) => (value) => window.calls.push({ name, value });
window.make = (options = {}) => {
  window.gantt?.destroy();
  window.store = createStore({ getId: (r) => r.id, records: records(), historyLimit: 20 });
  const scheduler = autoSchedule(window.store, fields, { project, calendar, calendars });
  window.gantt = createGantt(document.getElementById('root'), {
    store: window.store,
    fields,
    calendar,
    calendars,
    project,
    scheduler,
    today: false,
    label: 'Tasks',
    gridWidth: 200,
    columns: [{ id: 'name', header: 'Task', value: (r) => r.name, width: 200 }],
    onCollapsedChange: log('collapsed'),
    onLinkSelectionChange: log('links'),
    ...(options.menu && { onMenu: ({ id, part, x, y, event }) => (window.calls.push({ name: 'menu', value: { id, part, type: event.type, x: Math.round(x), y: Math.round(y) } }), event.preventDefault()) }),
    ...options,
  });
  return window.gantt;
};
window.at = at;
window.fields = fields;
/** The items of the scene, flat, with a font the test gives. */
window.scene = (font, options) => {
  const scene = ganttScene(window.gantt, { fonts: [readFont(new Uint8Array(font))], ...options });
  const flat = (items) => items.flatMap((i) => (i.items ? flat(i.items) : [i]));
  return { width: scene.width, start: scene.repeat.start, legend: scene.legend, items: flat(scene.items) };
};
window.make();
