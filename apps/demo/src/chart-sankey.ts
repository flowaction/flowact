/**
 * Sankey plot, vanilla: hours from two projects through three teams to three kinds of work. The node list puts Beacon
 * first; the layout orders the columns to cross fewer links. Test takes in 25 hours and gives out 30, so it is as tall
 * as its 30. Beacon to Upkeep crosses the team column and holds a place there. `?dir=rtl` mirrors the plot.
 * `window.plot` is the plot, `window.rows` its rows, and `window.flow` its series options, for the tests to call
 * setters on.
 */
import { createPlot, sankey, type SankeyOptions } from '@flowact/chart';

interface Hours {
  readonly from: string;
  readonly to: string;
  readonly hours: number;
}

const link = (from: string, to: string, hours: number): Hours => ({ from, to, hours });
const rows: Hours[] = [
  link('Atlas', 'Design', 20),
  link('Atlas', 'Build', 40),
  link('Atlas', 'Test', 10),
  link('Beacon', 'Build', 30),
  link('Beacon', 'Test', 15),
  link('Beacon', 'Upkeep', 12),
  link('Design', 'Features', 18),
  link('Design', 'Fixes', 2),
  link('Build', 'Features', 45),
  link('Build', 'Fixes', 15),
  link('Build', 'Upkeep', 10),
  link('Test', 'Fixes', 22),
  link('Test', 'Upkeep', 8),
];
const flow: SankeyOptions<Hours> = { source: 'from', target: 'to', value: 'hours', label: 'Hours', nodes: ['Beacon', 'Atlas'], labels: 'both' };

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
// CSSOM, which a strict content security policy allows, unlike a style attribute.
root.style.setProperty('--fs-chart-height', '360px');
performance.mark('fs:render-start');
const plot = createPlot(root, { label: 'Hours by project, team, and work', dataset: rows, series: [sankey(flow)] });
performance.mark('fs:first-render');
Object.assign(window, { plot, rows, flow, sankey });
