import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bar } from '../../src/kinds/bar.ts';
import { errorBars } from '../../src/kinds/error-bars.ts';
import { line } from '../../src/kinds/line.ts';
import { scatter } from '../../src/kinds/scatter.ts';
import type { Series } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';

const number = new Intl.NumberFormat('en-US');
type Row = { k: string; v: number | null; m?: number | null; lo?: number | null; hi?: number | null };
const draw = (series: Series<never>, rows: readonly unknown[], axes = {}) => drawPlot(prepare([series], rows, axes, number, DEFAULT_PLOT_MESSAGES), { width: 400, height: 300, rtl: false, measure: (t) => t.length * 6 });
/** The whiskers' paths: the marks without a fill that name a point, without the edge under a bar's. */
const whiskers = (d: ReturnType<typeof draw>) => d.marks.flatMap((m) => (m.kind === 'path' && !m.fill && m.item && !m.stroke?.includes('surface') ? [m] : []));
const rows: Row[] = [{ k: 'a', v: 10, m: 4, lo: 12, hi: 3 }, { k: 'b', v: -5, m: -1, lo: -8 }, { k: 'c', v: 2 }, { k: 'd', v: null, m: 50, lo: 50, hi: 50 }];

test('margin: the same distance both ways whatever its sign, in the axis, the table and what is said', () => {
  for (const s of [bar<Row>({ value: 'v', label: 'V', error: errorBars({ margin: 'm' }) }), line<Row>({ value: 'v', label: 'V', error: errorBars({ margin: 'm' }) })]) {
    const d = draw(s as never, rows, { x: [{ field: 'k' }] });
    const y = d.layout.y();
    const [a, b, ...rest] = whiskers(d);
    assert.equal(rest.length, 0, 'no whisker without an error or a value');
    const ys = (w: typeof a) => w!.d.filter((v) => typeof v === 'number').filter((_, i) => i % 2);
    assert.deepEqual(ys(a), [y(14), y(6), y(6), y(6), y(14), y(14)]);
    assert.deepEqual(ys(b), [y(-4), y(-6), y(-6), y(-6), y(-4), y(-4)]);
    const [low, high] = d.frame.y('y').domain as readonly [number, number];
    assert.ok(high >= 14 && high < 50 && low <= -6, `${low} to ${high}`);
    const [t] = tablesOf(d.shown, 'Plot', DEFAULT_PLOT_MESSAGES);
    assert.deepEqual([t!.rows.head, t!.rows.row(0), t!.rows.row(2), t!.values(2)], [['Category', 'V: Value', 'V: Low', 'V: High'], ['a', '10', '6', '14'], ['c', '2', 'No value', 'No value'], ['c', 2, null, null]]);
    assert.deepEqual([0, 2].map((i) => d.shown[0]!.points.say(i)), ['a, V: 10, from 6 to 14', 'c, V: 2']);
  }
});

test('low and high: reversed ends are put in order, and one end alone goes to its side', () => {
  const d = draw(bar<Row>({ value: 'v', label: 'V', error: errorBars({ low: 'lo', high: 'hi' }) }) as never, rows, { x: [{ scale: 'linear' }], y: [{ scale: 'band', field: 'k' }] });
  assert.deepEqual(d.shown[0]!.points.values(0), [10, 3, 12]);
  assert.equal(d.shown[0]!.points.say(1), 'b, V: -5, low -8');
  const x = d.layout.x();
  const [a, b] = whiskers(d);
  assert.deepEqual([a!.d[1], a!.d[4]], [x(12), x(3)], 'bars along x have whiskers along x');
  assert.deepEqual([b!.d[1], b!.d[4], b!.d.length], [x(-5), x(-8), 12]);
});

test('a scatter has whiskers on y, a log axis leaves out an end below 0, and many points draw columns', () => {
  const points = [{ x: 1, y: 10, e: 20 }, { x: 2, y: 100, e: 50 }];
  const d = draw(scatter<(typeof points)[number]>({ xValue: 'x', yValue: 'y', label: 'S', error: errorBars({ margin: 'e' }) }) as never, points, { x: [{ scale: 'linear' }], y: [{ scale: 'log' }] });
  assert.equal(whiskers(d).length, 2);
  assert.doesNotMatch(JSON.stringify(d.marks), /null/);
  const [t] = tablesOf(d.shown, 'Plot', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual([t!.rows.head, t!.rows.row(1)], [['X', 'Y', 'Low', 'High'], ['2', '100', '50', '150']]);
  const many = Array.from({ length: 4000 }, (_, i) => ({ k: String(i), v: i % 7, m: 1 }));
  const dense = draw(line<Row>({ value: 'v', error: errorBars({ margin: 'm' }) }) as never, many);
  assert.equal(whiskers(dense).length, 0);
  assert.ok(dense.marks.length < 500);
});

test('a stacked series refuses error bars', () => {
  assert.throws(() => draw(bar<Row>({ value: 'v', stack: 's', error: errorBars({ margin: 'm' }) }) as never, rows), /stacked/);
});
