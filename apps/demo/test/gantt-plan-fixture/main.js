// A small plan for gantt-plan.test.mjs. `window.make(options)` draws it with any Gantt options over the page's own and
// answers the Gantt, so a test needs no query switch. `window.calls` holds what the callbacks were given.
// S (summary) holds A, then B after A, then T (summary) with C after B.
import { createStore } from '@flowact/data';
import { paginate, readFont } from '@flowact/export';
import { createGantt, ganttBarJumps, ganttScene, ganttOverview, ganttTotals, ganttTotalsSheet } from '@flowact/gantt';
import { autoSchedule, minuteFromCivil, WorkCalendar } from '@flowact/scheduling';
import { isoDate, keyField } from '@flowact/time';
import { valueLanes } from '@flowact/timeline';
import { createTimelineView, timelineViewScene } from '@flowact/timeline-view';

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
  if (!options.store) window.store = createStore({ getId: (r) => r.id, records: records(), historyLimit: 20 });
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
/** A plan of four phases, each of three stages of twelve tasks, 160 rows: P0, P0-0, P0-0-0. */
window.makeDeep = (options = {}) => {
  const list = [];
  for (let p = 0; p < 4; p++) {
    list.push({ id: `P${p}`, name: `Phase ${p}`, kind: 'summary' });
    for (let s = 0; s < 3; s++) {
      list.push({ id: `P${p}-${s}`, name: `Stage ${p}.${s}`, parent: `P${p}`, kind: 'summary' });
      for (let t = 0; t < 12; t++) list.push({ id: `P${p}-${s}-${t}`, name: `Task ${p}.${s}.${t}`, parent: `P${p}-${s}`, start: at(2 + ((p + s + t) % 4)), end: at(3 + ((p + s + t) % 4), 17), duration: 2 * DAY, progress: 0.5 });
    }
  }
  return window.make({ store: (window.store = createStore({ getId: (r) => r.id, records: list, historyLimit: 20 })), scheduler: undefined, project: undefined, ...options });
};
window.at = at;
window.lib = { ganttBarJumps, ganttOverview, ganttTotals, ganttTotalsSheet };
window.fields = fields;
/** The items of the scene, flat, with a font the test gives. */
window.scene = (font, options) => {
  const scene = ganttScene(window.gantt, { fonts: [readFont(new Uint8Array(font))], ...options });
  const flat = (items) => items.flatMap((i) => (i.items ? flat(i.items) : [i]));
  return { width: scene.width, start: scene.repeat.start, legend: scene.legend, items: flat(scene.items) };
};
/** The texts of each page of the scene on a landscape A5 sheet of `height` px, in reading order, with their y. */
window.pages = (font, height) => {
  const scene = ganttScene(window.gantt, { fonts: [readFont(new Uint8Array(font))] });
  const flat = (items) => items.flatMap((i) => (i.items ? flat(i.items) : [i]));
  return paginate(scene, { size: { width: 560, height }, margin: 20 }).map((p) => flat(p.items).filter((i) => i.kind === 'text').map((t) => ({ text: t.text, y: t.y, weight: t.weight })));
};
/** A Timeline view of one record in place of the Gantt, and its scene. */
window.timeline = (options) => {
  window.gantt?.destroy();
  window.gantt = undefined;
  window.view?.destroy();
  window.view = createTimelineView(document.getElementById('root'), {
    store: createStore({ getId: (r) => r.id, records: [{ id: 'A', name: 'Dig', start: '2026-11-02', end: '2026-11-04', crew: 'North' }] }),
    fields: { start: keyField('start', isoDate), end: keyField('end', isoDate) },
    title: (r) => r.name,
    lanes: { records: { ids: () => ['North'], get: String }, name: String, field: valueLanes('crew') },
    date: Date.UTC(2026, 10, 2),
    locale: 'en-US',
    ...options,
  });
  return window.view;
};
window.timelineScene = (font) => {
  const flat = (items) => items.flatMap((i) => (i.items ? flat(i.items) : [i]));
  return flat(timelineViewScene(window.view, { fonts: [readFont(new Uint8Array(font))] }).items);
};
window.make();
