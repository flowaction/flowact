import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isoDate, keyField } from '@flowact/time';
import { bar } from '../../src/kinds/bar.ts';
import { line } from '../../src/kinds/line.ts';
import { placeAt, pointAtPlace } from '../../src/plot/cursor.ts';
import type { Series } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { timeAxis } from '../../src/plot/time-axis.ts';

const draw = (series: readonly Series<never>[], rows: readonly unknown[], axes = {}) => {
  const p = prepare(series, rows, axes, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES);
  const d = drawPlot(p, { width: 400, height: 200, rtl: false, measure: (t) => t.length * 6 });
  return { d, a: p.axes[0]!, mid: d.frame.area.y + 10 };
};

test('a category goes to the series the keyboard is on, else to the first with a row there', () => {
  const rows = [{ k: 'a', u: 1, v: 1 }, { k: 'b', u: null, v: 2 }];
  const { d, a, mid } = draw([bar({ value: 'u', id: 'u' }), bar({ value: 'v', id: 'v' })] as never, rows, { x: [{ field: 'k' }] });
  assert.deepEqual(placeAt(d, a, d.layout.x()('b'), mid), { on: 'category', value: 'b' });
  assert.equal(placeAt(d, a, 0, mid), null, 'off the plot area');
  assert.deepEqual(pointAtPlace(d, a, { on: 'category', value: 'a' }), { series: 0, index: 0 });
  assert.deepEqual(pointAtPlace(d, a, { on: 'category', value: 'a', series: 'v' }), { series: 1, index: 0 });
  assert.deepEqual(pointAtPlace(d, a, { on: 'category', value: 'b' }), { series: 1, index: 1 });
  assert.equal(pointAtPlace(d, a, { on: 'category', value: 'c' }), null);
});

test('a time goes to the nearest point, and the pointer to the time of the point nearest to it', () => {
  const rows = ['2026-05-01', '2026-05-04', '2026-05-10'].map((on, v) => ({ on, v }));
  const { d, a, mid } = draw([line({ value: 'v' })] as never, rows, { x: [timeAxis({ time: keyField<(typeof rows)[number]>('on', isoDate), zone: 'UTC' })] });
  const day = (n: number) => Date.UTC(2026, 4, n);
  for (const [at, index] of [[day(1) - 5, 0], [day(2), 0], [day(3), 1], [day(6), 1], [day(8), 2], [day(30), 2]] as const) assert.deepEqual(pointAtPlace(d, a, { on: 'time', value: at }), { series: 0, index }, String(index));
  assert.deepEqual(placeAt(d, a, d.layout.x()(day(5)), mid), { on: 'time', value: day(4) });
  assert.equal(pointAtPlace(draw([line({ value: 'v' })] as never, [], {}).d, a, { on: 'time', value: 1 }), null);
});
