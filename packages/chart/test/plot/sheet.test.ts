// plotSheet without a browser: for each kind, the sheet written by toXlsx and read back by readXlsx holds
// every data table's rows with typed cells (numbers as numbers, times as dates, names as text), each cell agreeing with
// the screen table's text; tables follow each other with captions; the given PNG comes back unchanged. The browser
// round trip with a toPng picture is apps/demo/test/chart-plot-sheet.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dateSerial, readXlsx, toXlsx, type Cell, type Sheet } from '@flowact/export';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import { bar, rangeBar } from '../../src/kinds/bar.ts';
import { candlestick } from '../../src/kinds/candlestick.ts';
import { errorBars } from '../../src/kinds/error-bars.ts';
import { funnel } from '../../src/kinds/funnel.ts';
import { gauge } from '../../src/kinds/gauge.ts';
import { heatmap } from '../../src/kinds/heatmap.ts';
import { histogram } from '../../src/kinds/histogram.ts';
import { line } from '../../src/kinds/line.ts';
import { pie } from '../../src/kinds/pie.ts';
import { radar } from '../../src/kinds/radar.ts';
import { radialBar, radialLine } from '../../src/kinds/radial.ts';
import { rangeArea } from '../../src/kinds/range-area.ts';
import { sankey } from '../../src/kinds/sankey.ts';
import { scatter } from '../../src/kinds/scatter.ts';
import { boxPlot } from '../../src/kinds/box-plot.ts';
import { bullet } from '../../src/kinds/bullet.ts';
import { sunburst } from '../../src/kinds/sunburst.ts';
import { trendLine } from '../../src/kinds/trend-line.ts';
import { treemap } from '../../src/kinds/treemap.ts';
import { waterfall } from '../../src/kinds/waterfall.ts';
import type { Table } from '../../src/parts/tables.ts';
import type { Series } from '../../src/plot/draw.ts';
import { drawPlot, prepare, type PlotAxes } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';
import { plotSheet, stateSheet } from '../../src/plot/sheet.ts';
import type { PlotState } from '../../src/plot/state.ts';
import { timeAxis } from '../../src/plot/time-axis.ts';

type Row = Record<string, string | number | null>;
const weeks: Row[] = ['W1', 'W2', 'W3', 'W4', 'W5'].map((k, i) => ({ k, a: 3.25 + i * 2, b: 9 - i, c: i % 2 ? null : 4 + i, o: 10 + i, h: 14 + i, l: 8 + i, e: 10 + i + (i % 2 ? 2 : -1), y: 2020 + i }));
const cells: Row[] = ['Mon', 'Tue', 'Wed'].flatMap((k, i) => ['Design', 'Build'].map((g, j) => ({ k, g, v: i === 1 && j === 1 ? null : 2 + i * 3 + j * 5 })));
const tree: Row[] = [
  { id: 'p', up: null, name: 'Plan', h: null },
  { id: 'b', up: null, name: 'Build', h: null },
  { id: 'p1', up: 'p', name: 'Scope', h: 6 },
  { id: 'p2', up: 'p', name: 'Specs', h: 10.5 },
  { id: 'b1', up: 'b', name: 'Core', h: 24 },
  { id: 'b2', up: 'b', name: 'UI', h: null },
];
const flows: Row[] = [
  { from: 'Atlas', to: 'Web', h: 20 },
  { from: 'Atlas', to: 'Ops', h: 8 },
  { from: 'Beacon', to: 'Web', h: 12.5 },
  { from: 'Web', to: 'Build', h: 26 },
  { from: 'Ops', to: 'Fix', h: 8 },
];
const days: Row[] = [
  { on: '2026-03-02', at: '2026-03-02T00:00:00Z', v: 1 },
  { on: '2026-03-03', at: '2026-03-03T13:30:00Z', v: 2.5 },
  { on: '2026-03-05', at: '2026-03-05T06:00:00Z', v: 4 },
];
const tone = weeks.map((w, i) => ({ ...w, t: i % 2 ? 'odd' : 'even' }));

/** Each kind's series, rows, and axes, with no values and fractions among them. */
const KINDS: Readonly<Record<string, readonly [readonly Series<never>[], readonly Row[], PlotAxes<never>]>> = {
  bar: [[bar({ value: 'a', label: 'A' }), bar({ value: 'c', label: 'C' })], weeks, { x: [{ field: 'k' }] } as never],
  stack: [[bar({ value: 'a', label: 'A', stack: 's' }), bar({ value: 'b', label: 'B', stack: 's' })], weeks, {}],
  rangeBar: [[rangeBar({ start: 'l', end: 'h', label: 'Span' }), bar({ value: 'a', label: 'A' })], weeks, {}],
  years: [[bar({ value: 'a', label: 'A' })], weeks, { x: [{ field: 'y' }] } as never],
  line: [[line({ value: 'a', label: 'A', area: true }), line({ value: 'c', label: 'C' })], weeks, {}],
  numberLine: [[line({ value: 'v', label: 'V' })], days.map((d, i) => ({ ...d, n: 1000 + i * 1500.5 })), { x: [{ scale: 'linear', field: 'n' }] } as never],
  timeLine: [[line({ value: 'v', label: 'V' })], days, { x: [timeAxis({ time: keyField<Row>('on', isoDate), zone: 'UTC' })] } as never],
  timedLine: [[line({ value: 'v', label: 'V' })], days, { x: [timeAxis({ time: keyField<Row>('at', isoDateTime), zone: 'UTC' })] } as never],
  pie: [[pie({ category: 'k', value: 'a', label: 'A' })], weeks, {}],
  gauge: [[gauge({ value: 72.5, label: 'Done' })], [], {}],
  heatmap: [[heatmap({ value: 'v', label: 'Hours' })], cells, { x: [{ field: 'k' }], y: [{ scale: 'band', field: 'g' }] } as never],
  candlestick: [[candlestick({ start: 'o', max: 'h', min: 'l', end: 'e', label: 'Price' })], weeks, { x: [{ field: 'k' }], y: [{}] } as never],
  funnel: [[funnel({ category: 'k', value: 'a', label: 'Items' })], weeks, {}],
  sunburst: [[sunburst({ node: 'id', parent: 'up', value: 'h', category: 'name', label: 'Hours' })], tree, {}],
  waterfall: [[waterfall({ value: 'a', label: 'A', labels: 'value' })], weeks, {}],
  bullet: [[bullet({ value: 'a', target: 'b', ranges: [{ to: 'c', label: 'Fair' }], label: 'A' })], weeks, {}],
  boxPlot: [[boxPlot({ low: 'l', q1: 'o', median: 'e', q3: 'h', high: (r: Row) => Number(r.h) + 2, outliers: () => [1, 30.5], label: 'Spread' } as never)], weeks, { x: [{ field: 'k' }] } as never],
  rangeArea: [[rangeArea({ low: 'l', high: 'h', label: 'Range' }), line({ value: 'e', label: 'End' })], weeks, {}],
  trendLine: [[line({ value: 'c', label: 'C' }), trendLine({ value: 'c', label: 'Trend' }), trendLine({ value: 'a', label: 'Mean', window: 2 })], weeks, {}],
  histogram: [[histogram({ value: 'a', label: 'A', bins: 4, labels: 'value' }), histogram({ value: 'b', label: 'B' })], weeks, { x: [{ scale: 'linear' }] } as never],
  errorBar: [[bar({ value: 'a', label: 'A', error: errorBars({ margin: 'b' }) }), line({ value: 'e', label: 'End', error: errorBars({ low: 'l', high: 'c' }) })], weeks, {}],
  errorScatter: [[scatter({ xValue: 'a', yValue: 'b', label: 'A', error: errorBars({ low: 'l', high: 'c' }) })], weeks, { x: [{ scale: 'linear' }], y: [{}] } as never],
  treemap: [[treemap({ node: 'id', parent: 'up', value: 'h', category: 'name', label: 'Hours' })], tree, {}],
  sankey: [[sankey({ source: 'from', target: 'to', value: 'h', label: 'Hours' })], flows, {}],
  radar: [[radar({ value: 'a', label: 'A' }), radar({ value: 'b', label: 'B' })], weeks, { rotation: [{ field: 'k', scale: 'point' }] } as never],
  radialBar: [[radialBar({ value: 'a', label: 'A', stack: 's' }), radialBar({ value: 'b', label: 'B', stack: 's' })], weeks, { rotation: [{ field: 'k' }] } as never],
  radialLine: [[radialLine({ value: 'a', label: 'A', closed: true })], weeks, { rotation: [{ field: 'k', scale: 'point' }] } as never],
  scatter: [[scatter({ xValue: 'a', yValue: 'b', z: 'o', color: 't', label: 'A' }), scatter({ xValue: 'b', yValue: 'a', label: 'B' })], tone, { x: [{ scale: 'linear' }], y: [{}] } as never],
};

const number = new Intl.NumberFormat('en-US');
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 7, 128, 255]);

/** The state `createPlot` registers, for a plot of `kind` drawn at 480 x 300. */
function stateOf(kind: string): PlotState {
  const [list, rows, axes] = KINDS[kind]!;
  const p = prepare(list, rows, axes, number, DEFAULT_PLOT_MESSAGES);
  const draw = () => drawPlot(p, { width: 480, height: 300, rtl: false, measure: (t) => t.length * 6, overlay: () => [] });
  return { width: 480, height: 300, rtl: false, name: `${kind} plot`, summary: `${kind} summary`, locale: 'en-US', root: undefined as never, legend: [], draw, tables: () => tablesOf(draw().shown, `${kind} plot`, DEFAULT_PLOT_MESSAGES) };
}

const roundTrip = async (sheet: Sheet): Promise<Sheet> => (await readXlsx(await toXlsx({ sheets: [sheet] }))).sheets[0]!;
const plain = (c: Cell): unknown => (c !== null && typeof c === 'object' && 'value' in c ? c.value : c);
const bold = (c: Cell): boolean => c !== null && typeof c === 'object' && 'style' in c && c.style?.bold === true;
/** A read-back row's cells, filled with null to `n`: a row read back leaves out its empty end. */
const filled = (sheet: Sheet, r: number, n: number): unknown[] => {
  const row = sheet.rows[r]!;
  const got = ('cells' in row ? row.cells : row).map(plain);
  return [...got, ...Array<null>(Math.max(0, n - got.length)).fill(null)];
};
const DAY = 86_400_000;
const dayText = ({ y, m, d }: { y: number; m: number; d: number }): string => new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
/** Whether sheet cell `v` writes the screen's `text` with the plot's en-US defaults: a number grouped, a share as a percent, or a value with its unit after it. */
function screenOf(v: unknown, text: string): boolean {
  if (v === null) return text === DEFAULT_PLOT_MESSAGES.noValue;
  if (typeof v === 'string') return v === text;
  return typeof v === 'number' && [number.format(v), percent.format(v)].some((t) => text === t || text.startsWith(`${t} `));
}

for (const kind of Object.keys(KINDS))
  test(`${kind}: toXlsx then readXlsx gives the table rows of every kind`, async () => {
    const state = stateOf(kind);
    const tables: readonly Table[] = state.tables();
    assert.ok(tables.length > 0, `${kind} has tables`);
    const sheet = await roundTrip(stateSheet(state));
    assert.equal(sheet.name, `${kind} plot`);
    let r = 0;
    for (const t of tables) {
      if (tables.length > 1) {
        if (r > 0) assert.deepEqual(filled(sheet, r++, 0), [], `${kind}: an empty row between tables`);
        assert.deepEqual(filled(sheet, r, 1), [t.caption], `${kind}: the caption row`);
        assert.ok(bold((sheet.rows[r++] as Cell[])[0]!), `${kind}: the caption is bold`);
      }
      const head = sheet.rows[r] as Cell[];
      assert.deepEqual(head.map(plain), t.rows.head, `${kind}: the head row`);
      assert.ok(head.every(bold), `${kind}: the head row is bold`);
      r++;
      for (let i = 0; i < t.rows.length; i++, r++) {
        const text = t.rows.row(i);
        const got = filled(sheet, r, text.length);
        assert.equal(got.length, text.length, `${kind} ${t.caption} row ${i}: a cell per column`);
        got.forEach((v, c) => {
          const want = t.values(i)[c];
          if (want !== null && typeof want === 'object') {
            const at = new Date(want.time);
            const day = { y: at.getUTCFullYear(), m: at.getUTCMonth() + 1, d: at.getUTCDate() };
            assert.deepEqual(v, want.time % DAY === 0 ? day : dateSerial(day)! + (want.time % DAY) / DAY, `${kind} row ${i}: a time is a date cell, or a date-time serial off midnight`);
            assert.ok(text[c]!.startsWith(dayText(day)), `${kind} row ${i}: the screen's "${text[c]}" is on ${dayText(day)}`);
          } else {
            assert.equal(v, want, `${kind} row ${i} cell ${c}`);
            assert.ok(screenOf(v, text[c]!), `${kind} ${t.caption} row ${i} cell ${c}: ${JSON.stringify(v)} is the screen's "${text[c]}"`);
          }
        });
      }
    }
    assert.equal(sheet.rows.length, r, `${kind}: no rows past the tables`);
    assert.deepEqual(sheet.freeze, tables.length === 1 ? { rows: 1 } : undefined, `${kind}: one table freezes its head`);
  });

test('values are numbers and categories keep their type on the sheet', async () => {
  const bars = await roundTrip(stateSheet(stateOf('bar')));
  assert.deepEqual(filled(bars, 1, 3), ['W1', 3.25, 4]);
  assert.deepEqual(filled(bars, 2, 3), ['W2', 5.25, null], 'no value is an empty cell');
  const years = await roundTrip(stateSheet(stateOf('years')));
  assert.deepEqual(filled(years, 1, 2), [2020, 3.25], 'a number category is a number, not its grouped text');
  const linear = await roundTrip(stateSheet(stateOf('numberLine')));
  assert.deepEqual(filled(linear, 2, 2), [2500.5, 2.5], "a number x is the number, not the screen's 2,500.5");
  const timed = await roundTrip(stateSheet(stateOf('timeLine')));
  assert.deepEqual(filled(timed, 1, 2), [{ y: 2026, m: 3, d: 2 }, 1], 'a date x is a date cell');
  const stamp = await roundTrip(stateSheet(stateOf('timedLine')));
  assert.equal(filled(stamp, 2, 2)[0], dateSerial({ y: 2026, m: 3, d: 3 })! + 13.5 / 24, 'a time of day is a date-time serial');
});

test('the picture bytes come back unchanged', async () => {
  const state = stateOf('bar');
  assert.equal(stateSheet(state).images, undefined, 'no picture without one');
  const [image] = (await roundTrip(stateSheet(state, { png: PNG, width: 640, height: 320 }))).images!;
  assert.deepEqual(image, { png: PNG, row: 1, col: 4, width: 640, height: 320, alt: 'bar summary' }, "right of the table below its frozen head, named as the plot's image");
  const [wide] = stateSheet(stateOf('sankey'), { png: PNG, width: 10, height: 10, alt: 'Flows' }).images!;
  assert.deepEqual([wide!.col, wide!.alt], [4, 'Flows'], 'right of the widest table, with its own alt');
});

test('a plot createPlot did not make is refused', () => {
  assert.throws(() => plotSheet({} as never), /plotSheet takes a plot made by createPlot/);
});
