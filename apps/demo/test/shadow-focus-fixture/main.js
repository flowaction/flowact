// One scene per view, for shadow-focus.test.mjs. `?view=<name>` picks the view and `?shadow` puts it in an open
// shadow root instead of the page, so the same checks run on both sides of the boundary. Every scene holds three
// records named a, b and c in the order the arrow keys walk, so a check can move twice and land on c.
// `window.view` is the view, `window.store` its store, and `window.opens` every `onOpen` payload.
import { bar, createPlot, plotLegend } from '@flowact/chart';
import { createStore } from '@flowact/data';
import { createGantt } from '@flowact/gantt';
import { createGraph, layered, listEdges, orthogonal } from '@flowact/graph';
import { createGrid } from '@flowact/grid';
import { createKanban, kanbanCard } from '@flowact/kanban';
import { autoSchedule, minuteFromCivil, WorkCalendar } from '@flowact/scheduling';
import { createScheduler } from '@flowact/scheduler';
import { isoDate, isoLocalDateTime, keyField } from '@flowact/time';
import { valueLanes } from '@flowact/timeline';
import { createTimelineView } from '@flowact/timeline-view';

const query = new URLSearchParams(location.search);
const opens = [];
const onOpen = ({ id, part, event }) => void opens.push({ id: String(id), part, type: event.type });
const ID = ['a', 'b', 'c'];
const DAY = [[480, 720], [780, 1020]];
const calendar = new WorkCalendar({ week: [[], DAY, DAY, DAY, DAY, DAY, []] });
const START = minuteFromCivil({ year: 2026, month: 12, day: 28, hour: 8 });
/** 2026-12-28 is a Monday, so a, b and c sit on three working days. */
const iso = (i) => `2026-12-${28 + i}`;

const views = {
  gantt(mount) {
    const store = createStore({ getId: (t) => t.id, records: ID.map((id, i) => ({ id, text: `Task ${id}`, start: START + i * 1440, duration: 480 })) });
    const fields = { name: 'text', start: 'start', end: 'end', duration: 'duration' };
    const view = createGantt(mount, {
      store,
      fields,
      calendar,
      scheduler: autoSchedule(store, fields, { project: { start: START }, calendar }),
      columns: [{ id: 'name', header: 'Name', value: (t) => t.text, width: 120 }],
      gridWidth: 120,
      zoom: 'day',
      locale: 'en-US',
      zone: 'UTC',
      label: 'Plan',
      onOpen,
    });
    return { view, store };
  },

  scheduler(mount) {
    const store = createStore({
      getId: (e) => e.id,
      records: ID.map((id, i) => ({ id, title: `Event ${id}`, start: `${iso(i)}T09:00`, end: `${iso(i)}T10:00` })),
    });
    const view = createScheduler(mount, {
      store,
      fields: { start: keyField('start', isoLocalDateTime), end: keyField('end', isoLocalDateTime), allDay: () => false },
      writer: { newId: () => crypto.randomUUID(), write: (e, change) => ({ ...e, ...change }) },
      title: (e) => e.title,
      view: 'week',
      date: Date.UTC(2026, 11, 28),
      hours: { from: 8, to: 12 },
      zone: 'UTC',
      locale: 'en-US',
      label: 'Team calendar',
      onOpen,
    });
    return { view, store };
  },

  grid(mount) {
    const store = createStore({ getId: (r) => r.id, records: ID.map((id) => ({ id, name: id })) });
    const view = createGrid(mount, {
      source: store,
      columns: [{ id: 'name', header: 'Name', value: (r) => r.name, set: (r, v) => ({ ...r, name: String(v ?? '') }), width: 160 }],
      locale: 'en-US',
      label: 'Items',
      onOpen,
    });
    return { view, store };
  },

  kanban(mount) {
    const store = createStore({ getId: (c) => c.id, records: ID.map((id, i) => ({ id, title: `Card ${id}`, status: 'todo', order: `a${i}` })) });
    const view = createKanban(mount, {
      store,
      column: 'status',
      columns: [{ id: 'todo', label: 'To do' }, { id: 'doing', label: 'Doing' }],
      rank: 'order',
      cardHeight: 56,
      columnWidth: 180,
      card: kanbanCard({ title: (c) => c.title }),
      locale: 'en-US',
      label: 'Board',
      onOpen,
    });
    return { view, store };
  },

  'timeline-view'(mount) {
    const store = createStore({ getId: (t) => t.id, records: ID.map((id, i) => ({ id, title: `Item ${id}`, lane: 'one', start: iso(i), end: iso(i + 1) })) });
    const view = createTimelineView(mount, {
      store,
      fields: { start: keyField('start', isoDate), end: keyField('end', isoDate) },
      title: (t) => t.title,
      lanes: { records: { ids: () => ['one'], get: String }, name: String, field: valueLanes('lane') },
      preset: 'month',
      date: Date.UTC(2026, 11, 28),
      zone: 'UTC',
      locale: 'en-US',
      label: 'Work',
      onOpen,
    });
    return { view, store };
  },

  chart(mount) {
    const view = createPlot(mount, {
      label: 'Hours logged per week',
      dataset: ID.map((id, i) => ({ week: `Week ${id}`, design: 12 + i, build: 30 - i, test: 4 + i })),
      x: [{ field: 'week', label: 'Week' }],
      y: [{ label: 'Hours' }],
      series: [bar({ value: 'design', label: 'Design' }), bar({ value: 'build', label: 'Build' }), bar({ value: 'test', label: 'Test' })],
      legend: plotLegend({ toggle: true }),
      locale: 'en-US',
    });
    return { view, store: null };
  },

  graph(mount) {
    const store = createStore({
      getId: (s) => s.id,
      records: [
        { id: 'a', title: 'Step a', after: [] },
        { id: 'b', title: 'Step b', after: [{ source: 'a' }] },
        { id: 'c', title: 'Step c', after: [{ source: 'b' }] },
      ],
    });
    const view = createGraph(mount, {
      store,
      fields: { id: (s) => s.id, position: { x: 'x', y: 'y' }, edges: listEdges(store, (s) => s.id, 'after') },
      node: (el) => ({ update: (s) => void (el.textContent = s.title), destroy: () => {} }),
      layout: (g) => orthogonal(g, layered(g, { direction: 'down' })),
      locale: 'en-US',
      label: 'Steps',
      onOpen,
    });
    return { view, store };
  },
};

let mount = document.getElementById('root');
if (query.has('shadow')) {
  // The host keeps the id, so the page stylesheet still sizes it; its own rules do not reach inside, so the mount
  // takes the whole host here. Both runs then lay the view out at the same size.
  const shadow = mount.attachShadow({ mode: 'open' });
  mount = document.createElement('div');
  mount.style.height = '100%';
  shadow.append(mount);
  window.shadow = shadow;
}
const { view, store } = views[query.get('view')](mount);
Object.assign(window, { view, store, opens });
performance.mark('fs:first-render');
