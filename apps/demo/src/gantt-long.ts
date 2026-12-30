/**
 * A Gantt longer than a browser lays out, on either axis. `?tasks=` flat tasks (default 2,000) at `?rowHeight=`
 * (default 96) make the rows longer than any browser places them; `?years=` (default 1) spreads the same tasks over
 * that many years, which at `?zoom=hour` (960 px a day) makes the timeline longer than the same limit. No links, no
 * tree and no scheduling: the page is here for the two lengths alone. `fs:first-page` marks the frame that shows the
 * first task. `window.output` holds `ganttScene` and `readFont`, to export what the page shows.
 */
import { createStore } from '@flowact/data';
import { readFont } from '@flowact/export';
import { createGantt, ganttScene } from '@flowact/gantt';
import type { Minute } from '@flowact/scheduling';
import { calendar, columns, fields, PROJECT_START, type Task } from './gantt-scenario.ts';

const params = new URLSearchParams(location.search);
const count = Number(params.get('tasks') ?? 2000);
const years = Number(params.get('years') ?? 1);
const rowHeight = Number(params.get('rowHeight') ?? 96);
const zoom = params.get('zoom') ?? 'day';
const DAY = 1440;

/** Task `i` of `count`, two days long, its share of the way through the spread. The last one starts at its end. */
const makeTask = (i: number, of = count, over = years): Task => {
  const start = PROJECT_START + Math.round((i / Math.max(of - 1, 1)) * over * 365.25) * DAY;
  return { id: `t${i}`, name: `Task ${i + 1}`, kind: 'task', start, end: start + 2 * DAY, duration: 2 * 480 };
};

const store = createStore<Task>({ getId: (r) => r.id, records: Array.from({ length: count }, (_, i) => makeTask(i)) });
const drawn = (): boolean => [...document.querySelectorAll('[role=gridcell]')].some((c) => c.textContent === 'Task 1');
const watch = (): void => void (drawn() ? performance.mark('fs:first-page') : requestAnimationFrame(watch));
requestAnimationFrame(watch);

performance.mark('fs:render-start');
const gantt = createGantt(document.getElementById('root') as HTMLElement, {
  store,
  fields,
  calendar,
  columns,
  label: 'Tasks',
  gridWidth: 360,
  rowHeight,
  zoom,
  project: { start: PROJECT_START as Minute },
});
performance.mark('fs:first-render');

Object.assign(window, { gantt, store, output: { ganttScene, readFont } });
