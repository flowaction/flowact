/**
 * The view memory fixture for memory.test.mjs: `window.cycle(name, rounds)` makes a view, edits it, and destroys it
 * `rounds` times, leaving the host empty. `window.views` names them. Every view reads the one plan of
 * showcase-data.ts and gets a store of its own each round, so what the loop leaves behind is the view's own.
 */
import { bar, createChart, createPlot } from '@flowact/chart';
import { createStore } from '@flowact/data';
import { createGantt } from '@flowact/gantt';
import { createGraph, listEdges, orthogonal, tree } from '@flowact/graph';
import { createGrid } from '@flowact/grid';
import { createKanban, kanbanCard } from '@flowact/kanban';
import { createScheduler } from '@flowact/scheduler';
import { assignmentField, autoSchedule } from '@flowact/scheduling';
import { keyField, minutes } from '@flowact/time';
import { assignmentLanes } from '@flowact/timeline';
import { createTimeEditor, dateGrid } from '@flowact/time-editor';
import { createTimelineView } from '@flowact/timeline-view';
import { calendar, DAY, NEXT_MONTH, PROJECTS, START, TASKS, TEAMS, TODAY, weeksOf } from '../../src/showcase-data.ts';

const host = document.getElementById('root');
const TASKS_ONLY = TASKS.filter((t) => t.kind === 'task');
const PLAN = TASKS.filter((t) => t.project === 'warehouse');
const STAFFED = TASKS_ONLY.filter((t) => t.team?.length);
const FIELDS = { name: 'name', kind: 'kind', parent: 'parent', projectKey: 'project', start: 'start', end: 'end', duration: 'duration', progress: 'progress', predecessors: 'preds', assignments: 'team' };
const ASSIGNED = assignmentField('team');
const WEEKS = weeksOf(TASKS);
const COMMON = { locale: 'en-US', zone: 'UTC' };

const store = (records) => createStore({ getId: (r) => r.id, records });
/** One edit a user could make: the first record's name and its progress. */
const retitle = (s, step) => {
  const [id] = s.ids();
  s.transact((d) => d.update(id, { name: `Edit ${step}`, progress: (step % 10) / 10 }));
};

/** Each view, made in `el`, edited once per `edit` call, and destroyed. */
const VIEWS = {
  grid(el) {
    const s = store(TASKS_ONLY);
    const grid = createGrid(el, {
      source: s,
      columns: [
        { id: 'name', header: 'Task', value: (t) => t.name, width: 220 },
        { id: 'days', header: 'Days', value: (t) => (t.duration ?? 0) / DAY, type: 'number', width: 90 },
        { id: 'progress', header: 'Done', value: (t) => t.progress ?? 0, type: 'number', width: 90 },
      ],
      rowHeight: 28,
      locale: 'en-US',
      label: 'Tasks',
    });
    return { edit: (n) => retitle(s, n), destroy: () => grid.destroy() };
  },
  gantt(el) {
    const s = store(PLAN);
    const gantt = createGantt(el, {
      store: s,
      fields: FIELDS,
      calendar,
      scheduler: autoSchedule(s, FIELDS, { project: { start: START }, calendar }),
      columns: [{ id: 'name', header: 'Task', value: (t) => t.name, width: 180 }],
      gridWidth: 180,
      zoom: 'week',
      now: () => TODAY,
      label: 'Warehouse fit-out',
      ...COMMON,
    });
    return { edit: (n) => retitle(s, n), destroy: () => gantt.destroy() };
  },
  scheduler(el) {
    const s = store(STAFFED);
    const scheduler = createScheduler(el, {
      store: s,
      fields: { start: (t) => t.start, end: (t) => t.end },
      writer: { newId: () => crypto.randomUUID(), write: (t, change) => ({ ...t, ...change }) },
      title: (t) => t.name,
      view: 'week',
      date: START * 60_000,
      label: 'Team week',
      ...COMMON,
    });
    return { edit: (n) => retitle(s, n), destroy: () => scheduler.destroy() };
  },
  kanban(el) {
    const s = store(TASKS_ONLY.map((t, i) => ({ ...t, order: `a${i}` })));
    const kanban = createKanban(el, {
      store: s,
      column: 'project',
      columns: PROJECTS.map((p) => ({ id: p.id, label: p.name })),
      rank: 'order',
      cardHeight: 120,
      columnWidth: 240,
      card: kanbanCard({ title: (t) => t.name, progress: (t) => t.progress }),
      locale: 'en-US',
      label: 'Board',
    });
    return { edit: (n) => retitle(s, n), destroy: () => kanban.destroy() };
  },
  'timeline-view'(el) {
    const s = store(STAFFED);
    const view = createTimelineView(el, {
      store: s,
      fields: { start: keyField('start', minutes), end: keyField('end', minutes) },
      title: (t) => t.name,
      lanes: { records: { ids: () => TEAMS.map((t) => t.id), get: (id) => TEAMS.find((x) => x.id === id) }, name: (t) => t.name, field: assignmentLanes(ASSIGNED), capacity: () => 1 },
      load: { assignments: ASSIGNED },
      calendar,
      preset: 'month',
      date: NEXT_MONTH * 60_000,
      label: 'Team workload',
      ...COMMON,
    });
    return { edit: (n) => retitle(s, n), destroy: () => view.destroy() };
  },
  graph(el) {
    const s = store(PLAN);
    const graph = createGraph(el, {
      store: s,
      fields: { id: (t) => t.id, parent: 'parent', edges: listEdges(s, (t) => t.id, 'preds') },
      layout: (g) => orthogonal(g, tree(g, { direction: 'right', nodeGap: 16, layerGap: 24 }), { sides: 'left-right', margin: 8 }),
      node: (node) => ({ update: (t) => void (node.textContent = t.name), destroy: () => {} }),
      nodeSize: { width: 120, height: 40 },
      locale: 'en-US',
      label: 'Plan graph',
    });
    return { edit: (n) => retitle(s, n), destroy: () => graph.destroy() };
  },
  chart(el) {
    const chart = createChart(el, { data: { kind: 'records', records: TASKS_ONLY, time: keyField('start', minutes) }, today: false, label: 'Tasks by start', ...COMMON });
    return {
      edit: (n) => chart.setData({ kind: 'records', records: TASKS_ONLY.slice(n % 3), time: keyField('start', minutes) }),
      destroy: () => chart.destroy(),
    };
  },
  plot(el) {
    const plot = createPlot(el, {
      dataset: WEEKS,
      x: [{ field: 'week' }],
      y: [{ label: 'Days' }],
      series: PROJECTS.map((p) => bar({ value: p.id, label: p.name, stack: 'projects' })),
      locale: 'en-US',
      label: 'Planned days per week',
    });
    return { edit: (n) => plot.setDataset(WEEKS.slice(n % 3)), destroy: () => plot.destroy() };
  },
  'time-editor'(el) {
    const editor = createTimeEditor(el, { label: 'Start', value: { wall: Date.UTC(2027, 0, 11), dateOnly: true }, dateGrid, hourCycle: 'h23', ...COMMON });
    return {
      edit: () => {
        editor.focus();
        document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      },
      destroy: () => editor.destroy(),
    };
  },
};

window.views = Object.keys(VIEWS);
/** Makes, edits and destroys `name` `rounds` times. Leaves the host empty. */
window.cycle = (name, rounds, edits = 3) => {
  for (let round = 0; round < rounds; round++) {
    const el = host.appendChild(document.createElement('div'));
    const view = VIEWS[name](el);
    for (let step = 0; step < edits; step++) view.edit(step);
    view.destroy();
    el.remove();
  }
};
performance.mark('fs:first-render');
