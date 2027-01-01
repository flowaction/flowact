/**
 * Chart output page: a chart, a sparkline, and their scenes (`chartScene`, `sparklineScene`) written as SVG by
 * `toSvg` under them. The chart is a chart page's (chart-setup.ts, which lists its query parameters): `?recipe=` picks
 * a recipe as `<html data-recipe>` does there. `?values` draws two value series instead, and `?perf` the 100,000 day
 * buckets of chart-perf-data.ts (`?shape=` `line`, `area` or `bar`); `?zoom` turns on zoom for the value series. `?dir=rtl` puts `dir="rtl"` on the root. The suite
 * carries no font, so the scenes wait for one: a font file the reader picks, or the bytes a test passes to
 * `window.output.draw`, which returns the chart scene, the sparkline scene items, and, unless `paged` is false, the
 * chart scene's A4 page count and its PDF size, or the `OutputError` code `toPdf` refuses it with.
 * With a font, the page also makes the chart's Excel file: `chartSheet` of the chart with a `toPng` of its scene,
 * which `window.output.sheet` returns as the PNG and xlsx bytes. The chart must be shown: a hidden one has no plot size.
 */
import { chartScene, chartSheet, createChart, sparkline, sparklineScene, type ChartData, type ChartOptions, type SparkPoint } from '@flowact/chart';
import { toPng, toSvgElement } from '@flowact/dom';
import { OutputError, paginate, readFont, toPdf, toXlsx, type Scene } from '@flowact/export';
import { isoDate, keyField } from '@flowact/time';

const params = new URLSearchParams(location.search);
const recipe = params.get('recipe');
if (recipe) document.documentElement.dataset.recipe = recipe;
// Imported after the recipe is set: chart-setup.ts reads it, and `?dir`, when it is evaluated.
const setup = await import('./chart-setup.ts');
await setup.ready;

interface Day {
  readonly day: string;
  readonly planned: number;
  readonly done: number | null;
}
/** 30 days of March 2026: a planned count that rises and falls, and a done count with a gap. */
const days: Day[] = Array.from({ length: 30 }, (_, i) => ({ day: `2026-03-${String(i + 1).padStart(2, '0')}`, planned: 10 + ((i * 7) % 13), done: i % 9 === 4 ? null : (i * 5) % 11 }));

async function chartOf(): Promise<{ data: ChartData<never>; options: Omit<ChartOptions<never>, 'data'> }> {
  if (params.has('perf')) {
    const { perfChanges, RANGE } = await import('./chart-perf-data.ts');
    const shape = (params.get('shape') ?? 'line') as 'line' | 'area' | 'bar';
    return { data: { kind: 'changes', changes: perfChanges().changes, field: 'state', shape, order: ['open', 'done'], range: RANGE }, options: { zone: 'UTC', locale: 'en-US', label: 'Open and done records', today: false } };
  }
  if (params.has('values')) {
    const time = keyField<Day>('day', isoDate);
    const data: ChartData<Day> = { kind: 'values', records: days, time, series: [{ label: 'Planned', value: (r) => r.planned }, { label: 'Done', value: (r) => r.done }] };
    return { data: data as ChartData<never>, options: { zone: 'UTC', locale: 'en-US', label: 'Planned and done', today: false, zoom: params.has('zoom') } };
  }
  return { data: setup.data() as ChartData<never>, options: setup.options };
}

const root = document.getElementById('root') as HTMLElement;
if (params.get('dir') === 'rtl') root.dir = 'rtl';
const { data, options } = await chartOf();
performance.mark('fs:render-start');
const chart = createChart(root, { ...options, data });
void root.offsetHeight;
performance.mark('fs:first-render');

const points: SparkPoint[] = days.map((d) => ({ at: Date.parse(d.day), value: d.planned }));
const spark = document.createElement('p');
spark.className = 'spark';

const label = document.createElement('label');
label.textContent = 'Font file for the scene ';
label.className = 'demo-field';
const file = document.createElement('input');
file.type = 'file';
file.className = 'demo-input';
label.append(file);
const out = document.createElement('div');
out.className = 'scene';
const download = document.createElement('a');
download.download = 'chart.xlsx';
download.textContent = 'Excel file';
download.hidden = true;
root.append(spark, label, download, out);
// Once in the root: the sparkline reads its direction there.
sparkline(spark, points, { locale: 'en-US' });

const SPARK_BOX = { x: 0, y: 0, width: 96, height: 20 };

/**
 * Builds the scenes in the font `bytes` and writes them as SVG under the chart. Also returns how many A4 pages the chart
 * scene takes and the size of their PDF.
 */
async function draw(bytes: Uint8Array, paged = true) {
  const fonts = [readFont(bytes)];
  const scene = chartScene(chart, { fonts });
  const sparkItems = sparklineScene(points, SPARK_BOX, { locale: 'en-US', direction: getComputedStyle(spark).direction === 'rtl' ? 'rtl' : 'ltr' });
  const sparkScene: Scene = { ...SPARK_BOX, direction: scene.direction, lang: scene.lang, title: scene.title, fonts, items: sparkItems, bands: { rows: [], columns: [] }, repeat: { top: 0, start: 0 }, missing: [] };
  out.replaceChildren(toSvgElement(scene, { fonts: 'embed' }), toSvgElement(sparkScene));
  if (!paged) return { scene, spark: sparkItems };
  const pages = paginate(scene);
  const pdf = await toPdf(pages).then(
    (b) => b.length,
    (e: unknown) => (e instanceof OutputError ? e.code : Promise.reject(e)),
  );
  return { scene, spark: sparkItems, pages: pages.length, pdf };
}
/** The xlsx file of the chart's sheet with the PNG of its scene in the font `bytes`, and that PNG and its shown size. */
async function sheet(bytes: Uint8Array) {
  const scene = chartScene(chart, { fonts: [readFont(bytes)] });
  const image = { png: new Uint8Array(await (await toPng(scene)).arrayBuffer()), width: Math.ceil(scene.width), height: Math.ceil(scene.height) };
  return { ...image, xlsx: await toXlsx({ sheets: [chartSheet(chart, image)] }) };
}
file.addEventListener('change', async () => {
  const f = file.files?.[0];
  if (!f) return;
  const bytes = new Uint8Array(await f.arrayBuffer());
  await draw(bytes);
  URL.revokeObjectURL(download.href);
  const { xlsx } = await sheet(bytes);
  download.href = URL.createObjectURL(new Blob([xlsx.slice()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  download.hidden = false;
});

Object.assign(window, { chart, output: { draw, sheet, points, box: SPARK_BOX } });
