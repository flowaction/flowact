/**
 * Category heatmap plot, vanilla: hours logged per weekday by four teams, a cell for each team and weekday colored by
 * the default four-step ramp, with the values written in the cells. Ops logged nothing on Wednesday (a null value) and
 * Test has no row for Friday: both draw the no-value cell. `?dir=rtl` mirrors the plot.
 * `window.plot` is the plot and `window.hours` its rows, for the tests to call setters on.
 */
import { createPlot, heatmap } from '@flowact/chart';

interface Hours {
  readonly team: string;
  readonly day: string;
  readonly hours: number | null;
}

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const logged: Record<string, readonly (number | null)[]> = {
  Design: [6, 7, 5, 8, 4],
  Build: [30, 34, 28, 38, 25],
  Test: [4, 10, 12, 16],
  Ops: [12, 9, null, 3, 18],
};
const hours: Hours[] = Object.entries(logged).flatMap(([team, values]) => values.map((v, i) => ({ team, day: days[i]!, hours: v })));

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
performance.mark('fs:render-start');
const plot = createPlot(root, {
  label: 'Hours logged per weekday',
  dataset: hours,
  x: [{ field: 'day', label: 'Day' }],
  y: [{ scale: 'band', field: 'team', label: 'Team', reverse: true }],
  series: [heatmap({ value: 'hours', label: 'Hours', labels: true })],
});
performance.mark('fs:first-render');
Object.assign(window, { plot, hours, heatmap });
