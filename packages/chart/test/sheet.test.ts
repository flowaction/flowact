import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dateSerial, readXlsx, toXlsx, type Sheet } from '@flowact/export';
import type { WallTime } from '@flowact/time';
import type { Chart } from '../src/chart.ts';
import { chartSheet } from '../src/index.ts';
import { STATE, type ChartState, type Points } from '../src/state.ts';

const DAY = 86_400_000;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 250]);

/** A chart whose table alternative is `points`, as createChart registers one. */
function chartOf(points: Points): Chart<unknown> {
  const chart: Chart<unknown> = { setData() {}, setAreas() {}, setRangeButtons() {}, destroy() {} };
  const layer = { summary: 'summary', legend: [], plot: () => undefined, points: () => points };
  const svg = { getAttribute: (k: string) => (k === 'aria-label' ? 'Planned and done, 3 values' : null) } as unknown as SVGSVGElement;
  const state: ChartState = [() => layer, [], null, 'Planned and done', 'en-US', false, {} as HTMLElement, svg, 0, 0];
  STATE.set(chart, () => state);
  return chart;
}

const times = [Date.UTC(2026, 2, 1), Date.UTC(2026, 2, 1, 13, 30), Date.UTC(1899, 0, 1)];
const values: (number | null)[][] = [
  [1.234567, 0.0001],
  [-3, null],
  [1e6, 2],
];
const series = chartOf({ head: ['Time', 'Planned', 'Done'], length: 3, row: (i) => [`t${i}`, ...values[i]!.map(String)], values: (i) => values[i]!, say: () => '', at: (i) => times[i]! as WallTime });

const roundTrip = async (sheet: Sheet): Promise<Sheet> => (await readXlsx(await toXlsx({ sheets: [sheet] }))).sheets[0]!;
const cells = (sheet: Sheet) => sheet.rows.map((r) => ('cells' in r ? r.cells : r).map((c) => (c !== null && typeof c === 'object' && 'value' in c ? c.value : c)));

test('a row per point: its time as a date or date-time cell, then each value as a number', async () => {
  const sheet = await roundTrip(chartSheet(series));
  assert.equal(sheet.name, 'Planned and done');
  const rows = cells(sheet);
  assert.deepEqual(rows[0], ['Time', 'Planned', 'Done']);
  assert.deepEqual(rows[1], [{ y: 2026, m: 3, d: 1 }, 1.234567, 0.0001], 'midnight is a date cell; values keep their digits');
  assert.equal(rows[2]![0], dateSerial({ y: 2026, m: 3, d: 1 })! + 13.5 / 24, 'off midnight is a date-time serial');
  assert.deepEqual(rows[2]!.slice(1), [-3], 'no value is an empty cell, which a read-back row leaves out at its end');
  assert.deepEqual(rows[3], ['1899-01-01', 1e6, 2], "outside Excel's years the time is ISO text");
});

test('a histogram bin is its text, and records have only their times', () => {
  const bins = chartOf({ head: ['Duration', 'Count'], length: 2, row: (i) => [`${i}–${i + 1} days`, String(i)], values: (i) => [i * 4], say: () => '' });
  assert.deepEqual(cells(chartSheet(bins)).slice(1), [['0–1 days', 0], ['1–2 days', 4]]);
  const records = chartOf({ head: ['Time'], length: 2, row: () => [''], say: () => '', key: (i) => (i * DAY) as WallTime });
  assert.deepEqual(cells(chartSheet(records)).slice(1), [[{ y: 1970, m: 1, d: 1 }], [{ y: 1970, m: 1, d: 2 }]]);
});

test('the sheet carries the PNG bytes it was given', async () => {
  assert.equal(chartSheet(series).images, undefined, 'no image without one');
  const [image] = (await roundTrip(chartSheet(series, { png: PNG, width: 640, height: 320 }))).images!;
  assert.deepEqual(image, { png: PNG, row: 1, col: 4, width: 640, height: 320, alt: 'Planned and done, 3 values' }, "right of the table below its frozen head, named as the chart's image");
  const [own] = chartSheet(series, { png: PNG, width: 10, height: 10, alt: 'Mine' }).images!;
  assert.equal(own!.alt, 'Mine');
});

test('a chart createChart did not make is refused', () => {
  assert.throws(() => chartSheet({ setData() {}, setAreas() {}, setRangeButtons() {}, destroy() {} }), TypeError);
});
