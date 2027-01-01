/**
 * Chart performance page: open and done records over 100,000 day buckets (chart-perf-data.ts), drawn once. The changes
 * are made before `fs:render-start`, so the measured first render is the chart's own work: reading the instants on the
 * wall clock, bucketing, sampling, and drawing. `?shape=` picks `line` (default), `area`, or `bar`, and `?zone=` the
 * zone (default America/New_York). `?dir=rtl` puts `dir="rtl"` on the root before the chart is made.
 */
import { createChart, type ChangeData } from '@flowact/chart';
import { perfChanges, RANGE } from './chart-perf-data.ts';

const params = new URLSearchParams(location.search);
const data: ChangeData = {
  kind: 'changes',
  changes: perfChanges().changes,
  field: 'state',
  shape: (params.get('shape') as ChangeData['shape']) ?? 'line',
  order: ['open', 'done'],
  range: RANGE,
};

const root = document.getElementById('root') as HTMLElement;
if (params.get('dir') === 'rtl') root.dir = 'rtl';
performance.mark('fs:render-start');
const chart = createChart(root, { data, zone: params.get('zone') ?? 'America/New_York', locale: 'en-US', label: 'Open and done records', today: false });
void root.offsetHeight;
performance.mark('fs:first-render');
Object.assign(window, { chart });
