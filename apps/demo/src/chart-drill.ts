/**
 * Drill down, vanilla: `local` opens levels from rows at hand, `loaded` from a Promise the tests settle. `?dir=rtl`
 * mirrors them, and `?path=` is the saved path of `local`, as JSON. `window.plots` holds the plots.
 */
import { bar, createPlot, pie, plotDrill, plotLegend, plotTooltip, plotZoom, type DrillLevel, type DrillStep } from '@flowact/chart';

const query = new URLSearchParams(location.search);
const root = document.getElementById('root') as HTMLElement;
if (query.get('dir') === 'rtl') root.dir = 'rtl';
root.style.setProperty('--fs-chart-height', '300px');
const section = (id: string): HTMLElement => Object.assign(root.appendChild(document.createElement('section')), { id });

/** A row with the rows under it, which the next level draws. */
interface Row {
  readonly name: string;
  readonly orders: number;
  readonly under?: readonly Row[];
}
const row = (name: string, ...under: readonly Row[]): Row => ({ name, orders: under.reduce((sum, r) => sum + r.orders, 0), under });
const PLACES: readonly Row[] = [
  row('North', row('Oslo', { name: 'Chairs', orders: 24 }, { name: 'Desks', orders: 11 }), row('Bergen', { name: 'Chairs', orders: 9 })),
  row('South', row('Rome', { name: 'Chairs', orders: 31 }, { name: 'Desks', orders: 18 }), row('Naples', { name: 'Lamps', orders: 14 })),
  row('West', row('Porto', { name: 'Lamps', orders: 21 })),
];

const log: unknown[] = [];
/** The loads asked for, for the tests to settle. */
const loads: { readonly path: readonly DrillStep[]; readonly signal: AbortSignal; give(level: DrillLevel): void; fail(error: Error): void }[] = [];
const held = query.has('held');
const MONTHS: Record<string, readonly Row[]> = {
  Chairs: [{ name: 'May', orders: 30 }, { name: 'June', orders: 34 }],
  Desks: [{ name: 'May', orders: 12 }, { name: 'June', orders: 17 }],
};
let tries = 0;

const saved = query.get('path');
performance.mark('fs:render-start');
const plots = {
  local: createPlot(section('local'), {
    label: 'Orders by place',
    dataset: PLACES,
    x: [{ field: 'name', zoom: true }],
    series: [bar({ value: 'orders', label: 'Orders' })],
    zoom: plotZoom(),
    tooltip: plotTooltip(),
    drill: plotDrill<Row>({
      into: ({ row }) => (row?.under ? { id: row.name, label: row.name } : null),
      load: (path, { rows }) => ({ dataset: path.reduce((list, step) => list.find((r) => r.name === step.id)?.under ?? [], rows) }),
    }),
    drilled: saved ? (JSON.parse(saved) as DrillStep[]) : [],
    onDrillChange: (path) => void log.push(['local', path]),
    onZoomChange: (zoom) => void log.push(['zoom', zoom]),
    onPress: ({ row }) => void log.push(['press', row?.name]),
  }),
  loaded: createPlot(section('loaded'), {
    label: 'Orders by product',
    dataset: [{ name: 'Chairs', orders: 64 }, { name: 'Desks', orders: 29 }, { name: 'Lamps', orders: 35 }],
    rotation: [{ id: 'turn' }],
    series: [pie({ value: 'orders', category: 'name', label: 'Orders' })],
    legend: plotLegend(),
    drill: plotDrill<Row>({
      into: ({ row }, path) => (row && path.length === 0 ? { id: row.name, label: row.name } : null),
      load: (path, { signal }) => {
        const level = (dataset: readonly Row[]): DrillLevel => ({ dataset, rotation: [], x: [{ field: 'name' }], series: [bar({ value: 'orders', label: 'Orders' })] });
        if (held) return new Promise((give, fail) => void loads.push({ path, signal, give, fail }));
        // A server that does not answer the first time Lamps is asked for.
        return new Promise((give, fail) => setTimeout(() => (path[0]!.id === 'Lamps' && tries++ === 0 ? fail(new Error('The server did not answer.')) : give(level(MONTHS[path[0]!.id] ?? [{ name: 'May', orders: 15 }, { name: 'June', orders: 20 }]))), 400));
      },
    }),
    onDrillChange: (path) => void log.push(['loaded', path]),
  }),
};
performance.mark('fs:first-render');
Object.assign(window, { plots, log, loads, bar });
