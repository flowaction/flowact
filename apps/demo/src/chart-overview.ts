/**
 * Overview strip, vanilla: a year of days on a time axis whose zoom a bar plot of the same days shares, and a plot
 * without a y axis, which has its buttons under the strip. `?dir=rtl` mirrors them. `window.plots` holds the plots.
 */
import { bar, createPlot, line, plotOverview, plotScene, plotZoom, timeAxis, type Plot, type PlotRange } from '@flowact/chart';
import { isoDate, keyField } from '@flowact/time';
import { readFont, toSvg } from '@flowact/export';

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
root.style.setProperty('--fs-chart-height', '260px');
const section = (id: string): HTMLElement => Object.assign(root.appendChild(document.createElement('section')), { id });

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 1);
/** A day's row. */
interface Day {
  readonly on: string;
  readonly orders: number;
  readonly returns: number;
}
const days: readonly Day[] = Array.from({ length: 365 }, (_, i) => ({
  on: new Date(START + i * DAY).toISOString().slice(0, 10),
  orders: Math.round(60 + 30 * Math.sin(i / 40) + 12 * Math.sin(i / 3)),
  returns: Math.round(8 + 5 * Math.cos(i / 25)),
}));
const teams = Array.from({ length: 24 }, (_, i) => ({ team: `Team ${i + 1}`, open: 4 + ((i * 7) % 19) }));

const log: unknown[] = [];
performance.mark('fs:render-start');
const plots = {
  orders: createPlot(section('orders'), {
    label: 'Orders per day',
    dataset: days,
    x: [timeAxis({ time: keyField<Day>('on', isoDate), zone: 'UTC', label: 'Day', zoom: { slider: plotOverview() } })],
    series: [line({ value: 'orders', label: 'Orders' })],
    zoom: plotZoom(),
    zoomed: [{ axis: 'x', from: START + 90 * DAY, to: START + 181 * DAY }],
    onZoomChange: (zoom) => {
      log.push(['orders', zoom]);
      plots.returns.setZoom(zoom);
    },
  }),
  returns: createPlot(section('returns'), {
    label: 'Returns per day',
    dataset: days,
    x: [timeAxis({ time: keyField<Day>('on', isoDate), zone: 'UTC', label: 'Day', zoom: { slider: false } })],
    series: [line({ value: 'returns', label: 'Returns', area: true })],
    zoom: plotZoom(),
    zoomed: [{ axis: 'x', from: START + 90 * DAY, to: START + 181 * DAY }],
    onZoomChange: (zoom) => {
      log.push(['returns', zoom]);
      plots.orders.setZoom(zoom);
    },
  }),
  teams: createPlot(section('teams'), {
    label: 'Open requests per team',
    dataset: teams,
    x: [{ field: 'team', label: 'Team', zoom: { slider: plotOverview() } }],
    y: [{ position: 'none' }],
    series: [bar({ value: 'open', label: 'Open' })],
    zoom: plotZoom(),
    zoomed: [{ axis: 'x', from: 6, to: 14 }] as readonly PlotRange[],
    onZoomChange: (zoom) => void log.push(['teams', zoom]),
  }),
};
performance.mark('fs:first-render');
/** The scene of `id` as svg text, for the tests. */
const picture = (id: keyof typeof plots, font: Uint8Array): string => toSvg(plotScene(plots[id] as Plot<unknown>, { fonts: [readFont(font)], theme: 'screen' }), { fonts: 'embed' });
Object.assign(window, { plots, log, picture, START, DAY });
