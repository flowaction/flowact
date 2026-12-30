/**
 * Gantt branch loading over a server of N tasks (`?tasks=`, default 1,000,000): N / 100 projects in the store, each with
 * 99 tasks the server makes from their index when the project is first expanded. The Gantt has no range mode,
 * so this is its way to show a server's million tasks. Dates are the server's; there is no scheduling engine.
 * `fs:first-page` marks the first frame that shows the first project.
 */
import { connect, createStore, type RangeProvider } from '@flowact/data';
import { createGantt, type GanttFields } from '@flowact/gantt';
import type { Minute } from '@flowact/scheduling';
import { calendar, columns, PROJECT_START, type Task } from './gantt-scenario.ts';

const PER = 100;
const DAY = 1440;
const tasks = Number(new URLSearchParams(location.search).get('tasks') ?? 1_000_000);
const startOf = (p: number): number => PROJECT_START + (p % 200) * DAY;
const project = (p: number): Task => ({ id: `p${p}`, name: `Project ${p + 1}`, kind: 'summary', start: startOf(p), end: startOf(p) + 40 * DAY });
const child = (p: number, k: number): Task => {
  const start = startOf(p) + ((k - 1) % 20) * DAY;
  const days = 1 + (k % 5);
  return { id: `t${p * PER + k}`, name: `Task ${p + 1}.${k}`, parent: `p${p}`, kind: 'task', start, end: start + days * DAY, duration: days * 480 };
};

const server = { calls: 0, rows: 0 };
const provider: RangeProvider<Task> = {
  async loadRows({ query, start, count }) {
    const parent = query.filters.parent?.kind === 'set' ? String(query.filters.parent.values[0]) : '';
    const p = Number(parent.slice(1));
    const end = Math.min(PER - 1, start + count);
    server.calls++;
    server.rows += end - start;
    return { records: Array.from({ length: end - start }, (_, k) => child(p, start + k + 1)), end: end === PER - 1 };
  },
  save: async () => ({}),
};
const store = createStore<Task>({ getId: (r) => r.id, records: Array.from({ length: Math.ceil(tasks / PER) }, (_, p) => project(p)) });
const connection = connect(store, provider, { getId: (r) => r.id });
const fields: GanttFields<Task> = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', name: 'name', hasUnloadedChildren: (r) => r.kind === 'summary' };

const drawn = (): boolean => [...document.querySelectorAll('[role=gridcell]')].some((c) => c.textContent?.endsWith('Project 1'));
const watch = (): void => void (drawn() ? performance.mark('fs:first-page') : requestAnimationFrame(watch));
requestAnimationFrame(watch);

performance.mark('fs:render-start');
const gantt = createGantt(document.getElementById('root') as HTMLElement, { store, fields, calendar, columns, connection, label: 'Tasks', gridWidth: 460, zoom: 'day', project: { start: PROJECT_START as Minute } });
performance.mark('fs:first-render');

Object.assign(window, { gantt, store, connection, server });
