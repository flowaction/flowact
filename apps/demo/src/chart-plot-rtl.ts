/**
 * Every plot kind on one page, for the right-to-left and locale sweep: bar, range bar, line on a time axis,
 * scatter, candlestick, heatmap, pie, funnel, gauge, radar, radial bar, radial line, sankey, and treemap, each in its
 * own section. `?dir=rtl` mirrors the page. `?text=rtl` gives Hebrew and Arabic labels in place of English ones; both
 * sets hold labels that start with a digit. `?locale=` passes a BCP 47 tag to every plot, and `?messages=custom`
 * replaces every container and kind message table. `window.plots` maps each kind to its plot, `window.labels`
 * holds the label texts the page gave, and `window.values` the numbers it drew, for the tests to read back.
 */
import {
  bar,
  candlestick,
  createPlot,
  funnel,
  gauge,
  heatmap,
  line,
  pie,
  radar,
  radialBar,
  radialLine,
  rangeBar,
  sankey,
  scatter,
  timeAxis,
  treemap,
  type PlotMessages,
  type PlotOptions,
} from '@flowact/chart';
import { isoDate, keyField } from '@flowact/time';

const params = new URLSearchParams(location.search);
const root = document.getElementById('root') as HTMLElement;
if (params.get('dir') === 'rtl') root.dir = 'rtl';
const locale = params.get('locale') ?? 'en-US';
const custom = params.get('messages') === 'custom';

const TEXT = {
  ltr: { stages: ['3 reviews', 'Design', 'Build (v2)', 'Test', 'Release'], series: ['Plan', '2nd team'], stage: 'Stage', hours: 'Hours', day: 'Day', root: 'Work' },
  rtl: { stages: ['3 סקירות', 'עיצוב', 'בנייה (v2)', 'בדיקה', 'שחרור'], series: ['خطة', '2 فريق'], stage: 'שלב', hours: 'שעות', day: 'יום', root: 'עבודה' },
};
const t = TEXT[params.get('text') === 'rtl' ? 'rtl' : 'ltr'];

interface Row {
  readonly stage: string;
  readonly on: string;
  readonly plan: number;
  readonly team: number;
  readonly low: number;
  readonly high: number;
}
const plan = [1200, 3400.5, 2100, 900, 1800];
const team = [800, 1500, 2600.25, 1200, 400];
const rows: Row[] = t.stages.map((stage, i) => ({
  stage,
  on: `2026-11-0${i + 2}`,
  plan: plan[i]!,
  team: team[i]!,
  low: Math.min(plan[i]!, team[i]!) - 100,
  high: Math.max(plan[i]!, team[i]!) + 100,
}));
const cells = rows.flatMap((r) => [
  { ...r, row: t.series[0]!, value: r.plan },
  { ...r, row: t.series[1]!, value: r.team },
]);
const links = [
  { from: t.series[0]!, to: t.stages[1]!, value: 1200 },
  { from: t.series[0]!, to: t.stages[2]!, value: 2400 },
  { from: t.series[1]!, to: t.stages[2]!, value: 1500 },
  { from: t.stages[1]!, to: t.stages[0]!, value: 1000 },
  { from: t.stages[2]!, to: t.stages[0]!, value: 3100 },
];
const nodes = [{ id: 'root', name: t.root }, ...rows.map((r) => ({ id: r.stage, up: 'root', name: r.stage, value: r.plan }))];

/** Replaced tables for the container and every kind's summary part; the tests find `recap` once per shown series. */
const plotMessages: Partial<PlotMessages> = custom
  ? { plot: 'Diagram', summary: (name, parts) => [name, ...parts].join(' / '), table: 'Show the numbers', category: 'Group', noValue: 'nothing', series: (n) => `Row ${n}` }
  : {};
const messages = custom ? { messages: { describe: (series: string, n: number | string) => `${series} recap ${n}` } } : {};

const s0 = { label: t.series[0]!, ...messages };
const s1 = { label: t.series[1]!, ...messages };
const cartesian = { dataset: rows, x: [{ field: 'stage' as const, label: t.stage }], y: [{ label: t.hours }] };
const polar = { dataset: rows, rotation: [{ field: 'stage' as const, label: t.stage }], radius: [{ label: t.hours }] };

const KINDS = {
  bar: { ...cartesian, series: [bar({ ...s0, value: 'plan', labels: 'value' }), bar({ ...s1, value: 'team', labels: 'value' })] },
  rangeBar: { ...cartesian, series: [rangeBar({ ...s0, start: 'low', end: 'high', labels: 'value' })] },
  line: {
    dataset: rows,
    x: [timeAxis({ time: keyField<Row>('on', isoDate), zone: 'UTC', label: t.day })],
    y: [{ label: t.hours }],
    series: [line({ ...s0, value: 'plan', labels: 'value' }), line({ ...s1, value: 'team' })],
  },
  scatter: { dataset: rows, x: [{ scale: 'linear', label: t.series[0] }], y: [{ label: t.series[1] }], series: [scatter({ ...s0, xValue: 'plan', yValue: 'team' })] },
  candlestick: { ...cartesian, series: [candlestick({ ...s0, start: 'plan', max: 'high', min: 'low', end: 'team' })] },
  heatmap: {
    dataset: cells,
    x: [{ field: 'stage', label: t.stage }],
    y: [{ scale: 'band', field: 'row', label: t.hours }],
    series: [heatmap({ ...s0, value: 'value', labels: true })],
  },
  pie: { dataset: rows, series: [pie({ ...s0, category: 'stage', value: 'plan', labels: 'percent' })] },
  funnel: { dataset: rows, series: [funnel({ ...s0, category: 'stage', value: 'plan', labels: 'percent' })] },
  gauge: { series: [gauge({ ...s0, value: 1234.5, min: 0, max: 2000 })] },
  radar: { ...polar, rotation: [{ field: 'stage', scale: 'point', label: t.stage }], series: [radar({ ...s0, value: 'plan', ticks: true }), radar({ ...s1, value: 'team' })] },
  radialBar: { ...polar, series: [radialBar({ ...s0, value: 'plan' }), radialBar({ ...s1, value: 'team' })] },
  radialLine: { ...polar, rotation: [{ field: 'stage', scale: 'point', label: t.stage }], series: [radialLine({ ...s0, value: 'plan', closed: true })] },
  sankey: { dataset: links, series: [sankey({ ...s0, source: 'from', target: 'to', value: 'value', labels: 'both' })] },
  treemap: { dataset: nodes, series: [treemap({ ...s0, node: 'id', parent: 'up', value: 'value', category: 'name' })] },
} as unknown as Record<string, PlotOptions<never>>;

root.style.setProperty('--fs-chart-height', '280px');
performance.mark('fs:render-start');
const plots = Object.fromEntries(
  Object.entries(KINDS).map(([kind, options]) => {
    const section = document.createElement('section');
    section.dataset.kind = kind;
    const title = document.createElement('h2');
    title.id = `${kind}-title`;
    title.textContent = kind;
    section.setAttribute('aria-labelledby', title.id);
    const host = document.createElement('div');
    section.append(title, host);
    root.append(section);
    return [kind, createPlot(host, { ...options, label: kind, locale, messages: plotMessages })];
  }),
);
performance.mark('fs:first-render');
Object.assign(window, { plots, labels: [...t.stages, ...t.series, t.stage, t.hours, t.day, t.root], values: { plan, team, gauge: 1234.5 } });
