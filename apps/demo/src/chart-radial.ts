/**
 * Radial bars and radial lines, vanilla. Three plots: hours by weekday as stacked radial bars on a band rotation axis
 * (value as radius, review stacked on build); share of each team's sprint done and planned as radial bars on a band
 * radius axis (value as angle, two slots per team with a 0.2 gap, rounded corners); open and closed items by month as
 * closed radial lines with area and marks, one of them a smooth curve. `?dir=rtl` mirrors the plots. `window.plots`
 * holds the plots and `window.data` their rows, for the tests to read and call setters on.
 */
import { createPlot, radialBar, radialLine } from '@flowact/chart';

const days = [
  { day: 'Mon', build: 6, review: 2 },
  { day: 'Tue', build: 7, review: 1 },
  { day: 'Wed', build: 5, review: 3 },
  { day: 'Thu', build: 8, review: 2 },
  { day: 'Fri', build: 4, review: 4 },
  { day: 'Sat', build: 1, review: 0 },
];
const teams = [
  { team: 'Core', done: 82, planned: 95 },
  { team: 'Web', done: 64, planned: 80 },
  { team: 'Mobile', done: 47, planned: 70 },
  { team: 'Data', done: 30, planned: 55 },
];
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((month, i) => ({
  month,
  opened: [14, 18, 22, 19, 25, 30, 27, 21, 17, 20, 16, 12][i]!,
  closed: [10, 15, 20, 21, 22, 26, 29, 24, 19, 18, 17, 14][i]!,
}));

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
// CSSOM, which a strict content security policy allows, unlike a style attribute.
root.style.setProperty('--fs-chart-height', '320px');
const at = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
performance.mark('fs:render-start');
const plots = {
  bars: createPlot(at('bars'), {
    label: 'Hours by weekday',
    dataset: days,
    rotation: [{ field: 'day', label: 'Day' }],
    radius: [{ label: 'Hours' }],
    series: [radialBar({ value: 'build', label: 'Build', stack: 'hours' }), radialBar({ value: 'review', label: 'Review', stack: 'hours' })],
  }),
  rings: createPlot(at('rings'), {
    label: 'Sprint share by team',
    dataset: teams,
    rotation: [{ scale: 'linear', min: 0, max: 100, end: 270, tickInterval: 25, format: (v) => `${v}%` }],
    radius: [{ field: 'team', scale: 'band', inner: 0.2, label: 'Team' }],
    series: [radialBar({ value: 'done', label: 'Done', gap: 0.2, cornerRadius: 4, format: (v) => `${v}%` }), radialBar({ value: 'planned', label: 'Planned', cornerRadius: 4, format: (v) => `${v}%` })],
  }),
  line: createPlot(at('line'), {
    label: 'Items by month',
    dataset: months,
    rotation: [{ field: 'month', scale: 'point', label: 'Month' }],
    radius: [{ min: 0, label: 'Items' }],
    series: [radialLine({ value: 'opened', label: 'Opened', closed: true, area: true }), radialLine({ value: 'closed', label: 'Closed', closed: true, curve: 'natural' })],
  }),
};
performance.mark('fs:first-render');
Object.assign(window, { plots, data: { days, teams, months }, radialBar, radialLine });
