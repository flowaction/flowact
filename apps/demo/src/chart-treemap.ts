/**
 * Treemap plot, vanilla: hours by phase and task, a box per task inside its phase, areas proportional to hours, each
 * phase heading its box and coloring its tasks. Test / Triage logged 0 hours and Release / Notes has no value: both keep
 * a table row and a keyboard stop and draw no box. `?dir=rtl` mirrors the plot; `?rows=N` draws N generated leaves in
 * 100 groups instead, for the first render timing. `window.plot` is the plot, `window.rows` its rows, and
 * `window.options` its series options, for the tests to call setters on.
 */
import { createPlot, treemap, type TreemapOptions } from '@flowact/chart';

interface Task {
  readonly id: string;
  readonly phase?: string;
  readonly name: string;
  readonly hours?: number | null;
}

const phases: Record<string, readonly (readonly [string, number | null])[]> = {
  Design: [['Research', 14], ['Wireframes', 22], ['Review', 6]],
  Build: [['API', 48], ['UI', 36], ['Data', 20], ['Docs', 8]],
  Test: [['Unit', 18], ['E2E', 16], ['Triage', 0]],
  Release: [['Deploy', 6], ['Notes', null]],
};
const count = Number(new URLSearchParams(location.search).get('rows'));
let seed = 1;
const next = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rows: Task[] =
  count > 0
    ? Array.from({ length: 100 }, (_, g) => [{ id: `g${g}`, name: `Group ${g + 1}` }, ...Array.from({ length: Math.ceil(count / 100) }, (_, k) => ({ id: `g${g}-${k}`, phase: `g${g}`, name: `Leaf ${k + 1}`, hours: Math.floor(next() * 100) + 1 }))]).flat()
    : Object.entries(phases).flatMap(([phase, tasks]) => [{ id: phase, name: phase }, ...tasks.map(([name, hours]) => ({ id: `${phase}/${name}`, phase, name, hours }))]);
const options: TreemapOptions<Task> = { node: 'id', parent: 'phase', value: 'hours', category: 'name', label: 'Hours', padding: [3, 1] };

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
// CSSOM, which a strict content security policy allows, unlike a style attribute.
root.style.setProperty('--fs-chart-height', '360px');
performance.mark('fs:render-start');
const plot = createPlot(root, { label: 'Hours by phase and task', dataset: rows, series: [treemap(options)] });
performance.mark('fs:first-render');
Object.assign(window, { plot, rows, options, treemap });
