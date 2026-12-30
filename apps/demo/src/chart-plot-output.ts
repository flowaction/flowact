/**
 * Plot output page: a plot of each kind (the stacked bars with references), and a canvas plot with its svg twin, each with its scene
 * (`plotScene`) written as SVG by `toSvg` under it once a font is given. `?dir=rtl` puts `dir="rtl"` on the root and
 * names the bar series in Hebrew. The suite carries no font, so the scenes wait for one: a font file the
 * reader picks, or the bytes a test passes to `window.output.font`, which also draws the plots' text in that font so
 * the screen measures text as the scene does. `window.output.scene(name)` is a plot's scene, `window.output.files(name)`
 * its SVG, PDF and PNG, `window.output.sheet(name)` its table sheet (`plotSheet`) as xlsx with that PNG, and
 * `window.output.print(name)` hands its pages to `printPages`. `window.plots` holds the plots. `toggled`, `slices`, and `ramp`
 * show a `plotLegend` legend: a hidden series, a hidden pie category, and a continuous color map's ramp.
 */
import { bar, candlestick, createPlot, funnel, gauge, heatmap, line, pie, plotCanvas, plotLegend, plotScene, plotSheet, radar, radialBar, radialLine, referenceArea, referenceLine, referencePoint, sankey, scatter, treemap, type Plot, type PlotOptions } from '@flowact/chart';
import { printPages, toPng, toSvgElement } from '@flowact/dom';
import { paginate, readFont, toPdf, toSvg, toXlsx, type Font } from '@flowact/export';

type Row = Record<string, string | number | null>;
const rtl = new URLSearchParams(location.search).get('dir') === 'rtl';
const weeks: Row[] = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'].map((week, i) => ({ week, design: 3 + 2 * i, build: 9 - i, test: i === 2 ? null : 4 + i, open: 10 + i, high: 14 + i, low: 8 + i, close: 10 + i + (i % 2 ? 2 : -1) }));
const cells: Row[] = ['Mon', 'Tue', 'Wed', 'Thu'].flatMap((day, i) => ['Design', 'Build', 'Test'].map((team, j) => ({ day, team, hours: 2 + 3 * i + 5 * j })));
const tree: Row[] = [
  { id: 'plan', up: null, name: 'Plan', hours: null },
  { id: 'build', up: null, name: 'Build', hours: null },
  { id: 'scope', up: 'plan', name: 'Scope', hours: 6 },
  { id: 'specs', up: 'plan', name: 'Specs', hours: 10 },
  { id: 'core', up: 'build', name: 'Core', hours: 24 },
  { id: 'ui', up: 'build', name: 'UI', hours: 14 },
];
const flows: Row[] = [
  { from: 'Atlas', to: 'Web', hours: 20 },
  { from: 'Atlas', to: 'Ops', hours: 8 },
  { from: 'Beacon', to: 'Web', hours: 12 },
  { from: 'Web', to: 'Build', hours: 26 },
  { from: 'Web', to: 'Test', hours: 6 },
  { from: 'Ops', to: 'Fix', hours: 8 },
];
const dense: Row[] = Array.from({ length: 12_000 }, (_, i) => ({ t: (i * 7919) % 1000, v: (i * 104_729) % 997 }));
const [design, build] = rtl ? ['עיצוב', 'בנייה'] : ['Design', 'Build'];
const bars = (): PlotOptions<Row> => ({ label: 'Hours by week', dataset: weeks, x: [{ field: 'week', label: 'Week' }], series: [bar({ value: 'design', label: design, labels: 'value' }), bar({ value: 'build', label: build })] });

/** Each plot's name and options: every kind, bulk points, and a canvas plot with its svg twin. */
const PLOTS: Readonly<Record<string, PlotOptions<Row>>> = {
  bar: bars(),
  stack: { label: 'Hours stacked', dataset: weeks, x: [{ field: 'week' }], y: [{ label: 'Hours' }], series: [bar({ value: 'design', label: 'Design', stack: 'h', radius: 3 }), bar({ value: 'build', label: 'Build', stack: 'h', radius: 3 }), bar({ value: 'test', label: 'Test', stack: 'h', labels: 'total' })],
    references: [referenceArea({ y: [10, 14], label: 'Target' }), referenceLine({ y: 20, label: 'Goal', dash: [4, 3] }), referenceLine({ x: 'W4', label: 'Release' }), referencePoint({ x: 'W6', y: 18, label: 'Peak' })],
  },
  line: { label: 'Hours by week', dataset: weeks, x: [{ field: 'week' }], series: [line({ value: 'design', label: 'Design', area: true, labels: 'value' }), line({ value: 'test', label: 'Test', curve: 'monotoneX' })] },
  pie: { label: 'Hours by week', dataset: weeks, series: [pie({ category: 'week', value: 'design', label: 'Design', labels: 'percent', innerRadius: '40%', padAngle: 2, cornerRadius: 3 })] },
  gauge: { label: 'Sprint done', series: [gauge({ value: 72, label: 'Done' })] },
  heatmap: { label: 'Hours by day and team', dataset: cells, x: [{ field: 'day' }], y: [{ scale: 'band', field: 'team' }], series: [heatmap({ value: 'hours', label: 'Hours', labels: true })] },
  candlestick: { label: 'Price', dataset: weeks, x: [{ field: 'week' }], y: [{}], series: [candlestick({ start: 'open', max: 'high', min: 'low', end: 'close', label: 'Price' })] },
  funnel: { label: 'Pipeline', dataset: weeks, series: [funnel({ category: 'week', value: 'design', label: 'Items' })] },
  treemap: { label: 'Hours by phase', dataset: tree, series: [treemap({ node: 'id', parent: 'up', value: 'hours', category: 'name', label: 'Hours' })] },
  sankey: { label: 'Hours by project and team', dataset: flows, series: [sankey({ source: 'from', target: 'to', value: 'hours', label: 'Hours' })] },
  radar: { label: 'Metrics', dataset: weeks, rotation: [{ field: 'week', scale: 'point' }], radius: [{ grid: 'polygon' }], series: [radar({ value: 'design', label: 'Design' }), radar({ value: 'build', label: 'Build' })] },
  radialBar: { label: 'Hours by week', dataset: weeks, rotation: [{ field: 'week' }], series: [radialBar({ value: 'design', label: 'Design', stack: 'h' }), radialBar({ value: 'build', label: 'Build', stack: 'h' })] },
  radialLine: { label: 'Hours by week', dataset: weeks, rotation: [{ field: 'week', scale: 'point' }], series: [radialLine({ value: 'design', label: 'Design', closed: true, area: true })] },
  scatter: { label: 'Design and build hours', dataset: weeks, x: [{ scale: 'linear' }], y: [{}], series: [scatter({ xValue: 'design', yValue: 'build', label: 'Weeks' }), scatter({ xValue: 'build', yValue: 'design', label: 'Swapped', marker: 'diamond' })] },
  dots: { label: '12,000 samples', dataset: dense, x: [{ scale: 'linear' }], y: [{}], series: [scatter({ xValue: 't', yValue: 'v', label: 'Samples', size: 3 })] },
  canvas: { ...bars(), renderer: plotCanvas({ rects: 0 }) },
  twin: bars(),
  toggled: { ...bars(), legend: plotLegend({ toggle: true }), hidden: ['test'], series: [bar({ value: 'design', label: design }), line({ id: 'test', value: 'test', label: 'Test' }), line({ value: 'build', label: build })] },
  slices: { label: 'Hours by week', dataset: weeks, legend: plotLegend({ toggle: true }), hidden: [{ series: 'design', index: 1 }], series: [pie({ id: 'design', category: 'week', value: 'design', label: 'Design' })] },
  ramp: { label: 'Hours by day and team', dataset: cells, x: [{ field: 'day' }], y: [{ scale: 'band', field: 'team' }], legend: plotLegend(), series: [heatmap({ value: 'hours', label: 'Hours', colorMap: { type: 'continuous', min: 0, max: 30, colors: ['#eff6ff', '#60a5fa', '#1e3a8a'] } })] },
};

const root = document.getElementById('root') as HTMLElement;
if (rtl) root.dir = 'rtl';
// CSSOM, which a strict content security policy allows: the page grows with its plots.
root.style.height = 'auto';
const label = document.createElement('label');
label.textContent = 'Font file for the scenes ';
const file = document.createElement('input');
file.type = 'file';
label.append(file);
root.append(label);
const previews = new Map<string, HTMLElement>();
performance.mark('fs:render-start');
const plots: Record<string, Plot<Row>> = {};
for (const [name, options] of Object.entries(PLOTS)) {
  const section = document.createElement('section');
  section.setAttribute('aria-labelledby', `${name}-title`);
  const heading = document.createElement('h2');
  heading.id = `${name}-title`;
  heading.textContent = name;
  const box = document.createElement('div');
  const preview = document.createElement('div');
  preview.className = 'scene';
  section.append(heading, box, preview);
  root.append(section);
  previews.set(name, preview);
  plots[name] = createPlot(box, options);
}
performance.mark('fs:first-render');

let fonts: Font[] = [];
const FAMILY = 'fs-plot-output';
/** Reads `bytes` as the scene font and draws every plot's text in it, so the screen measures text as the scene does. */
async function font(bytes: Uint8Array): Promise<void> {
  fonts = [readFont(bytes)];
  const face = new FontFace(FAMILY, bytes.slice().buffer);
  document.fonts.add(await face.load());
  for (const svg of document.querySelectorAll<SVGElement>('.fs-chart-svg')) svg.style.fontFamily = FAMILY;
  for (const plot of Object.values(plots)) plot.update({ animation: undefined });
  for (const name of Object.keys(plots)) previews.get(name)!.replaceChildren(toSvgElement(scene(name)));
}
const scene = (name: string) => plotScene(plots[name]!, { fonts });
/** A plot's scene as SVG with its font embedded, as A4 PDF pages, and as PNG: the scene's, or past a browser's image size its first page's. */
async function files(name: string) {
  const s = scene(name);
  const pages = paginate(s);
  const whole = s.height < 16_000;
  const png = await toPng(whole ? s : pages[0]!);
  return { svg: toSvg(s, { fonts: 'embed' }), pages: pages.length, pdf: await toPdf(pages), png: new Uint8Array(await png.arrayBuffer()), type: png.type, whole };
}
/** A plot's `plotSheet` with the PNG of `files`, as xlsx bytes, beside that PNG and its size. */
async function sheet(name: string) {
  const s = scene(name);
  const shot = s.height < 16_000 ? s : paginate(s)[0]!;
  const png = new Uint8Array(await (await toPng(shot)).arrayBuffer());
  const [width, height] = [Math.ceil(shot.width), Math.ceil(shot.height)];
  return { png, width, height, xlsx: await toXlsx({ sheets: [plotSheet(plots[name]!, { png, width, height })] }) };
}
const print = (name: string) => printPages(paginate(scene(name)));

file.addEventListener('change', async () => {
  const f = file.files?.[0];
  if (f) await font(new Uint8Array(await f.arrayBuffer()));
});

Object.assign(window, { plots, output: { font, scene, files, sheet, print } });
