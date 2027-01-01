/**
 * Preset switch performance page. `?part=` picks the one component drawn: `grid` (default, 10,000 rows in 30
 * columns), `gantt` (1,000 tasks), `scheduler` (week of 2,000 events), or `chart` (100,000 day buckets). Each part reads
 * the data of its component's own page. `switchTo(name)` applies the named preset to the page root and resolves with
 * the ms from that call to the first task after the next frame: the token writes, the components' `fs-themechange`
 * work, and the frame's style, layout, and paint, plus the wait for that frame (up to one frame interval).
 */
import { createChart } from '@flowact/chart';
import { createStore } from '@flowact/data';
import { createGantt } from '@flowact/gantt';
import { createGrid } from '@flowact/grid';
import { createScheduler } from '@flowact/scheduler';
import type { WallTime } from '@flowact/recurrence';
import type { Minute } from '@flowact/scheduling';
import { applyPreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { perfChanges, RANGE } from './chart-perf-data.ts';
import { calendar, calendars, PROJECT_START, setupOf } from './gantt-scenario.ts';
import { columns, makeItems, query, type Item } from './grid-scenario.ts';
import { ANCHOR, fields, makeEvents, writer, type Ev } from './scheduler-scenario.ts';

const part = new URLSearchParams(location.search).get('part') ?? 'grid';
const root = document.getElementById('root') as HTMLElement;

function draw(): void {
  if (part === 'grid') {
    createGrid(root, { source: createStore<Item>({ getId: (r) => r.id, records: makeItems(10_000) }), columns, query, label: 'Items', treeColumn: 'name' });
  } else if (part === 'gantt') {
    const { records, fields: taskFields, columns: taskColumns } = setupOf(null, 1000);
    const store = createStore({ getId: (r) => r.id, records });
    createGantt(root, { store, fields: taskFields, calendar, calendars, columns: taskColumns, label: 'Tasks', gridWidth: 460, project: { start: PROJECT_START }, now: () => (PROJECT_START + 4 * 1440) as Minute });
  } else if (part === 'scheduler') {
    const store = createStore<Ev>({ getId: (r) => r.id, records: makeEvents(2000) });
    createScheduler(root, { store, fields, writer: writer(), title: (r) => r.title, view: 'week', date: ANCHOR, now: () => (ANCHOR + 10.5 * 3_600_000) as WallTime, locale: 'en-US', label: 'Team calendar' });
  } else if (part === 'chart') {
    const data = { kind: 'changes', changes: perfChanges().changes, field: 'state', shape: 'line', order: ['open', 'done'], range: RANGE } as const;
    createChart(root, { data, zone: 'America/New_York', locale: 'en-US', label: 'Open and done records', today: false });
  } else throw new RangeError(`unknown part ${part}`);
}

performance.mark('fs:render-start');
draw();
void root.offsetHeight;
performance.mark('fs:first-render');

function switchTo(name: string): Promise<number> {
  const preset = PRESETS.find((p) => p.name === name);
  if (!preset) return Promise.reject(new RangeError(`unknown preset ${name}`));
  const start = performance.now();
  applyPreset(document.documentElement, preset);
  // A task queued from the frame callback runs after that frame's style, layout, and paint.
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(() => resolve(performance.now() - start))));
}
Object.assign(window, { switchTo });
