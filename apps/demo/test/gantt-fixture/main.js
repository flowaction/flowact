// One scenario of scenario.js in a Gantt, for gantt-fixture.test.mjs: `?case=<name>`, and `?wrapper=<framework>` (react,
// vue, angular, svelte) to mount it through that wrapper. `?defaultDuration=<work minutes>` passes that option, and
// `?endonly` maps no duration field, so the Gantt writes ends. `?time` adds editable Start, End and Duration time editor
// columns to any scenario; without it only `?case=unscheduled` has date columns, and those are read only. `window.swap()` passes the wrapper a new `resources` with upper-case names. `window.exportIcs()` writes every
// task through `icsTasks` in UTC; `exportIcs(true)` writes the days each task covers as date-only values, as for a Gantt
// that keeps whole days. `?hide` hides non-working time, `?quarter` shows a 15-minute zoom (snap 15 minutes), and
// `?group` groups by the first resource with a custom `gridMessages.groupRow`.
// Selecting and opening, for gantt-selection.test.mjs: `?ids` adds an Id column whose cells carry `data-row-id`, so a
// test reaches one task's row; `?selection=A,B` starts a controlled selection; `&apply` makes the page apply every
// reported one; `?open` adds an open handler and `?open=prevent` one that also stops the Gantt's own action;
// `?readonly` turns editing off. `window.selections` and `window.opens` hold what the two callbacks were given.
// The task detail dialog, for gantt-editor.test.mjs: `?editor` passes `taskEditor`, maps `progress` and adds a
// predecessor column, so the dialog shows every field the Gantt can write; `?editor=app` passes the page's own
// factory, which writes the name alone, so the option replaces the body of the dialog and nothing else. `?shadow`
// draws the Gantt in an open shadow root (`window.shadow`) and `?rtl` in a right-to-left box. `?manual` drops
// `autoSchedule` from the store, so what one edit writes is all that changes.
// Locking and refusing, for gantt-edit-guards.test.mjs: `?lock=<id,id>` passes a `readOnly` that locks those tasks and
// `?lock=all` passes `readOnly: true`; `?block=<minute>` passes a `canDrop` that refuses every drop starting at or
// after that wall-clock minute and `?blockParent=<id>` one that refuses that tree parent (`none` for the top level),
// and `window.drops` holds every `{ record, to }` it was asked.
import { readFont } from '@flowact/export';
import { assignmentColumn, createGantt, ganttScene, predecessorColumn, taskEditor } from '@flowact/gantt';
import { icsTasks, writeIcs } from '@flowact/icalendar';
import { Gantt as ReactGantt } from '@flowact/react';
import { Gantt as VueGantt } from '@flowact/vue';
import { createElement, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { createApp, h, shallowRef } from 'vue';
import { keyDuration, keyField, minutes } from '@flowact/time';
import { scenario } from './scenario.js';

const params = new URLSearchParams(location.search);
// `?actuals` maps the actual date fields and `?status=<ISO>` gives the status date.
// `?manual` leaves the store with no `autoSchedule` at all, so one field written moves nothing else.
const s = scenario(params.get('case') ?? 'backward', { schedule: !params.has('manual') });
const day = (m) => (m === undefined ? null : new Date(m * 60_000).toISOString().slice(0, 10));
const dates = [
  { id: 'start', header: 'Start', value: (r) => day(r.start), width: 90, type: 'date' },
  { id: 'end', header: 'End', value: (r) => day(r.end), width: 90, type: 'date' },
  { id: 'duration', header: 'Days', value: (r) => (r.duration === undefined ? null : r.duration / 480), width: 50, type: 'number' },
];
const timed = [
  { id: 'start', header: 'Start', time: keyField('start', minutes), width: 140 },
  { id: 'end', header: 'End', time: keyField('end', minutes), width: 140 },
  { id: 'duration', header: 'Duration', duration: keyDuration('duration', { parse: (raw) => raw, format: Math.round }, 'work'), workDay: { hoursPerDay: 8, daysPerWeek: 5 }, width: 80 },
];
const idColumn = { id: 'rid', header: 'Id', value: (r) => r.id, width: 60, render: (el, v) => { el.textContent = String(v ?? ''); if (v != null) el.dataset.rowId = String(v); } };
const editor = params.get('editor');
// `?actuals` maps what has happened, which the test writes on the records, and `?status=<ISO>` draws the line.
const actuals = params.has('actuals');
const statusDate = params.has('status') ? Date.parse(params.get('status')) / 60_000 : null;
const fields = {
  ...(params.has('endonly') ? { ...s.fields, duration: undefined } : s.fields),
  ...(editor !== null && { progress: 'progress' }),
  ...(params.has('second') && { secondConstraint: 'limit' }),
  ...(actuals && { actualStart: 'actualStart', actualEnd: 'actualEnd', remaining: 'remaining' }),
};
/** The page's own editor: one name box, to show that `editor` replaces the body of the dialog and not the dialog. */
const appEditor = (el, ctx) => {
  const box = el.ownerDocument.createElement('input');
  box.name = 'name';
  box.setAttribute('aria-label', 'Task name');
  box.value = ctx.record.name ?? '';
  el.append(box);
  return { read: () => ({ name: box.value }), destroy: () => box.remove() };
};
const columns = [{ id: 'name', header: 'Task', value: (r) => r.name, width: 140 }, ...(params.has('ids') ? [idColumn] : []), ...(s.resources ? [assignmentColumn(s.fields, s.resources)] : []), ...(params.has('time') ? timed : params.get('case') === 'unscheduled' ? dates : []), ...(editor !== null && s.fields.predecessors !== undefined ? [predecessorColumn(s.store, s.fields)] : [])];

/** Every `onSelectionChange` payload's ids, and every `onOpen` payload without its event. */
const selections = [];
const opens = [];
const selection = params.has('selection') ? params.get('selection').split(',').filter(Boolean) : undefined;
const lock = params.get('lock');
const lockedIds = new Set((lock ?? '').split(',').filter(Boolean));
let blockFrom = params.has('block') ? Number(params.get('block')) : undefined;
let blockParent = params.get('blockParent');
/** Every place `canDrop` was asked about, with the record's id in place of the record. */
const drops = [];
const onSelectionChange = ({ ids }) => {
  selections.push([...ids]);
  if (params.has('apply')) window.gantt.setSelection(ids);
};
const onOpen = (o) => {
  opens.push({ id: o.id, part: o.part, type: o.event.type, name: o.record.name });
  if (params.get('open') === 'prevent') o.event.preventDefault();
};
const options = {
  store: s.store,
  fields,
  ...(editor !== null && { editor: editor === 'app' ? appEditor : taskEditor }),
  ...(params.has('defaultDuration') && { defaultDuration: Number(params.get('defaultDuration')) }),
  calendar: s.calendar,
  calendars: s.calendars,
  ...(s.resources && { resources: s.resources }),
  columns,
  label: 'Tasks',
  gridWidth: params.get('case') === 'unscheduled' ? (params.has('time') ? 520 : 420) : 300,
  ...(s.zone && { zone: s.zone }),
  critical: true,
  project: s.project,
  today: false,
  ...(statusDate !== null && { statusDate }),
  ...(s.scheduler && { scheduler: s.scheduler }),
  ...(params.get('refused') === 'custom' && { messages: { refused: (r) => `custom ${r.kind}` } }),
  ...(params.has('hide') && { hideNonWorking: true }),
  ...(params.has('quarter') && { zoomLevels: [{ name: 'quarter-hour', rows: [{ unit: 'hour' }, { unit: 'minute', step: 15 }], pxPerDay: 96 * 20 }], zoom: 'quarter-hour' }),
  ...(selection && { selection }),
  onSelectionChange,
  ...(params.has('open') && { onOpen }),
  ...(params.has('readonly') && { readOnly: true }),
  ...(lock === 'all' ? { readOnly: true } : lock ? { readOnly: (r) => lockedIds.has(String(r.id)) } : {}),
  ...((blockFrom !== undefined || blockParent !== null) && {
    canDrop: ({ record, to }) => {
      drops.push({ record: record.id, to });
      // A row drag asks about a parent and a bar drag about a range, so each page answers only the one it blocks.
      if ('parent' in to) return blockParent === null || String(to.parent ?? 'none') !== blockParent;
      return blockFrom === undefined || to.start < blockFrom;
    },
  }),
  ...(params.has('group') && { groupBy: [{ value: (r) => r.assigned?.[0]?.resource ?? 'nobody' }], gridMessages: { groupRow: (label) => `Crew ${label}` } }),
};
const shouted = s.resources && { ...s.resources, name: (p) => p.name.toUpperCase() };
// `?shadow` draws the Gantt in an open shadow root and `?rtl` in a right-to-left box, so the same checks run on both
// sides of the boundary and in both directions. `window.shadow` is the root when there is one.
const page = document.getElementById('root');
const root = params.has('shadow') ? page.attachShadow({ mode: 'open' }).appendChild(document.createElement('div')) : page;
if (params.has('rtl')) page.dir = 'rtl';
let swap = () => {};
let engine;

if (params.get('wrapper') === 'react') {
  let ref = null;
  function Page() {
    const [resources, setResources] = useState(options.resources);
    swap = () => flushSync(() => setResources(shouted));
    return createElement(ReactGantt, { ...options, resources, ref: (g) => void (ref = g) });
  }
  flushSync(() => createRoot(root).render(createElement(Page)));
  engine = () => ref;
} else if (params.get('wrapper') === 'vue') {
  const resources = shallowRef(options.resources);
  const gantt = shallowRef(null);
  createApp({ setup: () => () => h(VueGantt, { ...options, resources: resources.value, ref: gantt }) }).mount(root);
  swap = () => void (resources.value = shouted);
  engine = () => gantt.value?.engine;
} else if (params.get('wrapper') === 'angular') {
  const [{ mountAngular }, { Gantt }] = await Promise.all([import('../angular-mount.js'), import('@flowact/angular')]);
  const app = await mountAngular(Gantt, root, options);
  swap = () => app.set({ resources: shouted });
  engine = () => app.instance.engine;
} else if (params.get('wrapper') === 'svelte') {
  const [{ flushSync, mount }, { default: Page }] = await Promise.all([import('svelte'), import('./gantt.svelte')]);
  const app = mount(Page, { target: root, props: { options } });
  flushSync();
  swap = () => {
    app.swap(shouted);
    flushSync();
  };
  engine = () => app.engine();
} else {
  const gantt = createGantt(root, options);
  engine = () => gantt;
}

Object.defineProperty(window, 'gantt', { get: engine, configurable: true });
/** A date-only field over minute key `key`: the day the minute falls in, for an end the last day before it. */
const wholeDays = (key, end) => ({ read: (r) => (r[key] == null ? null : { wall: Math.floor((r[key] - (end ? 1 : 0)) / 1440) * 86_400_000, dateOnly: true }), write: (r) => r });
const exportIcs = (days) => {
  const fields = days ? { start: wholeDays('start', false), end: wholeDays('end', true), name: 'name' } : { start: 'start', end: 'end', name: 'name' };
  return writeIcs({ calendars: [] }, icsTasks(s.store.ids().map((id) => s.store.get(id)), fields, { uid: (r) => `${r.id}@gantt.example`, zone: 'UTC', stamp: 0 }));
};
// `allowAll()` makes `canDrop` answer true from now on: the shared rules use it to see whether a view kept an
// answer past the gesture it was asked in.
Object.assign(window, { ganttScene, readFont, store: s.store, shadow: root.getRootNode(), swap: () => swap(), exportIcs, selections, opens, drops, allowAll: () => void ((blockFrom = undefined), (blockParent = null)) });
