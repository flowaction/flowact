import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bar, rangeBar } from '../../src/kinds/bar.ts';
import { made, type Series } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';
import { bandScale } from '../../src/plot/scale.ts';

const number = new Intl.NumberFormat('en-US');
const size = { width: 400, height: 200, rtl: false, measure: (t: string) => t.length * 6 };
interface Row {
  readonly q: string;
  readonly a: number | null;
  readonly b: number;
}
const rows: Row[] = [
  { q: 'Q1', a: 10, b: 5 },
  { q: 'Q2', a: null, b: 15 },
  { q: 'Q3', a: -5, b: 20 },
];
const plot = (list = [bar<Row>({ value: 'a', label: 'A' }), bar<Row>({ value: 'b', label: 'B' })], r: readonly Row[] = rows, y = {}) =>
  drawPlot(prepare(list, r, { x: [{ field: 'q' }], y: [y] }, number, DEFAULT_PLOT_MESSAGES), size);

test('grouped bars split each band with a gap of a tenth of a bar and stand on 0', () => {
  const d = plot();
  const { area } = d.layout;
  const band = bandScale({ domain: ['Q1', 'Q2', 'Q3'], range: [area.x, area.x + area.width] });
  const width = band.bandwidth / 2.1;
  const zero = d.layout.y()(0);
  const rects = d.marks.flatMap((m) => (m.kind === 'rect' ? [m] : []));
  assert.deepEqual(
    rects.map((r) => [r.item, r.x, r.width]),
    [
      [{ series: 0, index: 0 }, band.map('Q1'), width],
      [{ series: 0, index: 1 }, band.map('Q3'), width],
      [{ series: 1, index: 0 }, band.map('Q1')! + width * 1.1, width],
      [{ series: 1, index: 1 }, band.map('Q2')! + width * 1.1, width],
      [{ series: 1, index: 2 }, band.map('Q3')! + width * 1.1, width],
    ],
    'no bar for an empty value',
  );
  assert.equal(rects[0]!.y + rects[0]!.height, zero, 'a positive bar ends at 0');
  assert.equal(rects[1]!.y, zero, 'a negative bar starts at 0');
  assert.equal(rects[1]!.y + rects[1]!.height, d.layout.y()(-5));
});

test('bar points read the values in category order and name them for the table and announcements', () => {
  const d = plot();
  const [a, b] = d.shown.map((s) => s.points);
  assert.deepEqual([a!.length, a!.label(1), a!.values(1), a!.text(1), a!.category!(1)], [2, 'Q3', [-5], ['-5'], 2]);
  assert.equal(b!.say(2), 'Q3, B: 20');
  const [table] = tablesOf(d.shown, 'Sales', DEFAULT_PLOT_MESSAGES);
  assert.equal(table?.caption, 'Sales');
  assert.deepEqual(table?.rows.head, ['Category', 'A', 'B'], 'one wide table for series on one band axis');
  assert.deepEqual(
    Array.from({ length: table!.rows.length }, (_, i) => table!.rows.row(i)),
    [
      ['Q1', '10', '5'],
      ['Q2', 'No value', '15'],
      ['Q3', '-5', '20'],
    ],
  );
  assert.equal(d.shown[0]!.entry.kind.describe(d.shown[0]!.entry.state), 'A: 2 values, first 10, last -5, lowest -5, highest 10');
});

test('a bar series needs a band x axis, one row per category, and a log axis keeps bars above its low end', () => {
  const one = [bar<Row>({ value: 'b' })];
  assert.throws(() => drawPlot(prepare(one, rows, { x: [{ scale: 'linear', field: 'b' }] }, number, DEFAULT_PLOT_MESSAGES), size), /bar bar-1 needs a band axis and a number axis/);
  assert.throws(() => plot(one, [...rows, { q: 'Q1', a: 1, b: 1 }]), /bar bar-1 has two rows for category Q1/);
  const log = plot(one, rows, { scale: 'log' });
  const low = log.layout.y()(1);
  assert.equal(log.marks.flatMap((m) => (m.kind === 'rect' ? [m.y + m.height] : [])).every((bottom) => bottom === low), true, 'bars stand on the log axis floor, 1');
});

interface Mix {
  readonly q: string;
  readonly a: number;
  readonly b: number;
}
const mix: Mix[] = [
  { q: 'Q1', a: 10, b: 5 },
  { q: 'Q2', a: -4, b: 6 },
  { q: 'Q3', a: 3, b: -2 },
];
const rects = (d: ReturnType<typeof drawPlot>) => d.marks.flatMap((m) => (m.kind === 'rect' ? [m] : []));
/** Each rect's low and high value read back through the y scale, rounded to 0.001. */
const ends = (d: ReturnType<typeof drawPlot>) => {
  const y = d.layout.y();
  const per = y(1) - y(0);
  const v = (px: number): number => Math.round(((px - y(0)) / per) * 1000) / 1000 || 0;
  return rects(d).map((r) => [v(r.y + r.height), v(r.y)]);
};
const draw = (list: readonly Series<never>[], r: readonly unknown[] = mix, axes = {}) =>
  drawPlot(prepare(list as never, r, { x: [{ field: 'q' }], ...axes }, number, DEFAULT_PLOT_MESSAGES), size);

test('stacked bars follow the diverging offset', () => {
  const d = draw([bar<Mix>({ value: 'a', stack: 's', label: 'A' }), bar<Mix>({ value: 'b', stack: 's', label: 'B' })]);
  assert.deepEqual(
    ends(d),
    [
      [0, 10],
      [-4, 0],
      [0, 3],
      [10, 15],
      [0, 6],
      [-2, 0],
    ],
    'positive values stack up from 0 and negative values down from 0',
  );
  const { area } = d.layout;
  const band = bandScale({ domain: ['Q1', 'Q2', 'Q3'], range: [area.x, area.x + area.width] });
  rects(d).forEach((r) => assert.equal(r.width, band.bandwidth, 'one stack takes the whole band'));
  assert.deepEqual(rects(d).filter((r) => r.item!.series === 1).map((r) => r.x), ['Q1', 'Q2', 'Q3'].map((q) => band.map(q)));
  const [, b] = d.shown.map((s) => s.points);
  assert.deepEqual([b!.values(0), b!.values(2), b!.say(1)], [[5], [-2], 'Q2, B: 6'], 'points keep the values, not the stacked ends');
  const [table] = tablesOf(d.shown, 'Mix', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(table!.rows.row(1), ['Q2', '-4', '6']);

  const none = draw([bar<Mix>({ value: 'a', stack: 's', stackOffset: 'none' }), bar<Mix>({ value: 'b', stack: 's' })]);
  assert.deepEqual(ends(none).slice(3), [[10, 15], [-4, 2], [1, 3]], 'none: each series starts where the one below ends');
  const expand = draw([bar<Mix>({ value: 'a', stack: 's', stackOffset: 'expand' }), bar<Mix>({ value: 'b', stack: 's' })]);
  assert.deepEqual(ends(expand).slice(0, 1).concat(ends(expand).slice(3, 4)), [[0, 0.667], [0.667, 1]], 'expand: each category spans 1');
  const reverse = draw([bar<Mix>({ value: 'a', stack: 's', stackOrder: 'reverse' }), bar<Mix>({ value: 'b', stack: 's' })]);
  assert.deepEqual(ends(reverse)[0], [5, 15], 'reverse: the last series is at the base');

  const two = draw([bar<Mix>({ value: 'a', stack: 's' }), bar<Mix>({ value: 'b', stack: 's' }), bar<Mix>({ value: 'b', label: 'Alone' })]);
  const widths = new Set(rects(two).map((r) => Math.round(r.width * 1000)));
  assert.equal(widths.size, 1, 'a stack and a lone series take one slot each');
  assert.equal(rects(two)[0]!.width, band.bandwidth / 2.1);

  assert.throws(() => draw([bar<Mix>({ value: 'a', stack: 's' }), bar<Mix>({ value: 'b', stack: 's', stackOffset: 'expand' })]), /bar bar-2 gives stack s another offset or order than its first series/);
  assert.throws(
    () => draw([bar<Mix>({ value: 'a', stack: 's' }), bar<Mix>({ value: 'b', stack: 's', y: 'right' })], mix, { y: [{}, { id: 'right', position: 'end' }] }),
    /bar bar-2 stacks on another value axis than stack s/,
  );
});

test('horizontal bars swap the band and value axes', () => {
  const d = draw([bar<Mix>({ value: 'a', label: 'A' }), bar<Mix>({ value: 'b', label: 'B' })], mix, { x: [{ scale: 'linear' }], y: [{ scale: 'band', field: 'q', label: 'Quarter' }] });
  const { area } = d.layout;
  const band = bandScale({ domain: ['Q1', 'Q2', 'Q3'], range: [area.y + area.height, area.y] });
  const x = d.layout.x();
  const height = band.bandwidth / 2.1;
  assert.deepEqual(
    rects(d).map((r) => [r.x, r.y, r.width, r.height]),
    [
      [x(0), band.map('Q1'), x(10) - x(0), height],
      [x(-4), band.map('Q2'), x(0) - x(-4), height],
      [x(0), band.map('Q3'), x(3) - x(0), height],
      [x(0), band.map('Q1')! + height * 1.1, x(5) - x(0), height],
      [x(0), band.map('Q2')! + height * 1.1, x(6) - x(0), height],
      [x(-2), band.map('Q3')! + height * 1.1, x(0) - x(-2), height],
    ],
    'bars run along x from 0 in their slot of the y band',
  );
  const [table] = tablesOf(d.shown, 'Mix', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(table!.rows.head, ['Quarter', 'A', 'B'], 'the band y axis names the rows of the wide table');
  assert.deepEqual(d.shown[0]!.points.box(1), { x: x(-4), y: band.map('Q2'), width: x(0) - x(-4), height });
  const stacked = draw([bar<Mix>({ value: 'a', stack: 's' }), bar<Mix>({ value: 'b', stack: 's' })], mix, { x: [{ scale: 'linear' }], y: [{ scale: 'band', field: 'q' }] });
  const sx = stacked.layout.x();
  const read = (px: number): number => Math.round(((px - sx(0)) / (sx(1) - sx(0))) * 1000) / 1000 || 0;
  assert.deepEqual(
    rects(stacked).map((r) => [read(r.x), read(r.x + r.width)]),
    [
      [0, 10],
      [-4, 0],
      [0, 3],
      [10, 15],
      [0, 6],
      [-2, 0],
    ],
    'a horizontal stack diverges along x',
  );
  assert.throws(() => draw([bar<Mix>({ value: 'a' })], mix, { x: [{ field: 'q' }], y: [{ scale: 'band', field: 'q' }] }), /bar bar-1 needs a band axis and a number axis/, 'two band axes');
});

interface Span {
  readonly q: string;
  readonly s: number | null;
  readonly e: number;
}
const spans: Span[] = [
  { q: 'Q1', s: 20, e: 30 },
  { q: 'Q2', s: null, e: 35 },
  { q: 'Q3', s: 25, e: 40 },
];

test('a range bar spans its start and end values', () => {
  const d = draw([rangeBar<Span>({ start: 's', end: 'e', label: 'R' })], spans);
  assert.deepEqual(
    ends(d),
    [
      [20, 30],
      [25, 40],
    ],
    'no bar without a start, and no 0 base',
  );
  const { area } = d.layout;
  assert.ok(d.layout.y()(0) > area.y + area.height, 'the value axis does not reach down to 0');
  const p = d.shown[0]!.points;
  assert.deepEqual([p.length, p.head, p.values(1), p.text(1), p.say(0)], [2, ['Start', 'End'], [25, 40], ['25', '40'], 'Q1, R: 20 to 30']);
  const [table] = tablesOf(d.shown, 'Spans', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(table!.rows.head, ['Category', 'R: Start', 'R: End']);
  assert.deepEqual(table!.rows.row(1), ['Q2', 'No value', 'No value']);
  assert.equal(d.shown[0]!.entry.kind.describe(d.shown[0]!.entry.state), 'R: 2 values, first 20, last 40, lowest 20, highest 40');
  const beside = draw([bar<Span>({ value: 'e' }), rangeBar<Span>({ start: 's', end: 'e' })], spans);
  assert.equal(rects(beside)[3]!.x - rects(beside)[0]!.x, rects(beside)[0]!.width * 1.1, 'a range bar takes the next slot beside a bar');
  assert.throws(() => draw([rangeBar<Span>({ start: 'e', end: 's' })], spans), /bar bar-1 starts after it ends at category Q1/);
});

/** The value labels of `list`: the marks it draws past those of the same list without labels, as [text, x, y, anchor, fill]. */
const labelsOf = (list: readonly Series<never>[], r: readonly unknown[], axes = {}) => {
  const all = draw(list, r, axes).marks;
  const bare = draw(list.map((s) => bar({ ...made(s).options, labels: undefined } as never)), r, axes).marks;
  return all.slice(bare.length).map((t) => t.kind === 'text' && [t.text, t.x, t.y, t.anchor, t.fill]);
};
const TEXT = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#fff))';
const rows3 = [
  { q: 'Q1', a: 20, b: 2 },
  { q: 'Q2', a: 2, b: 3 },
  { q: 'Q3', a: -10, b: 3 },
];
const strict = { y: [{ min: -20, max: 20, domainLimit: 'strict' as const }] };

test('an outside label that does not fit moves inside', () => {
  const [q1, q2, q3] = rects(draw([bar({ value: 'a' })], rows3, strict));
  assert.deepEqual(
    labelsOf([bar({ value: 'a', labels: 'value', labelPlacement: 'outside' })], rows3, strict),
    [
      ['20', q1!.x + q1!.width / 2, q1!.y + 4 + 6.5, 'middle', SURFACE],
      ['2', q2!.x + q2!.width / 2, q2!.y - 4 - 6.5, 'middle', TEXT],
      ['-10', q3!.x + q3!.width / 2, q3!.y + q3!.height + 4 + 6.5, 'middle', TEXT],
    ],
    'the top bar reaches the plot edge, so its label moves inside; a negative label goes below',
  );
  assert.deepEqual(
    labelsOf([bar({ value: 'a', labels: 'value' })], rows3, strict),
    [
      ['20', q1!.x + q1!.width / 2, q1!.y + q1!.height / 2, 'middle', SURFACE],
      ['-10', q3!.x + q3!.width / 2, q3!.y + q3!.height / 2, 'middle', SURFACE],
    ],
    'a centered label that does not fit its bar is not drawn',
  );
  assert.deepEqual(
    labelsOf([bar({ value: 'a', labels: (v, c) => (v > 5 ? `${c} up` : null) })], rows3, strict).map((l) => l && l[0]),
    ['Q1 up'],
    'a label function names the text and null draws none',
  );
});

test('stack totals sit past the stack end and range labels by both ends', () => {
  const stacked = [bar<Mix>({ value: 'a', stack: 's' }), bar<Mix>({ value: 'b', stack: 's', labels: 'total' })];
  const r = rects(draw(stacked));
  const [top1, top2, top3] = [r[3]!, r[4]!, r[2]!];
  assert.deepEqual(
    labelsOf(stacked, mix),
    [
      ['15', top1.x + top1.width / 2, top1.y - 10.5, 'middle', TEXT],
      ['2', top2.x + top2.width / 2, top2.y - 10.5, 'middle', TEXT],
      ['1', top3.x + top3.width / 2, top3.y - 10.5, 'middle', TEXT],
    ],
    'the sum of each category, above the highest end of its stack',
  );
  const room = { y: [{ min: 0 }] };
  const [b1] = rects(draw([rangeBar<Span>({ start: 's', end: 'e' })], spans, room));
  assert.deepEqual(
    labelsOf([rangeBar<Span>({ start: 's', end: 'e', labels: 'value', labelPlacement: 'outside' })], spans, room).slice(0, 2),
    [
      ['20', b1!.x + b1!.width / 2, b1!.y + b1!.height + 10.5, 'middle', TEXT],
      ['30', b1!.x + b1!.width / 2, b1!.y - 10.5, 'middle', TEXT],
    ],
    'the start below the bar and the end above it',
  );
  const h = { x: [{ scale: 'linear' as const }], y: [{ scale: 'band' as const, field: 'q' }] };
  const [hb] = rects(draw([bar<Mix>({ value: 'b' })], mix, h));
  assert.deepEqual(labelsOf([bar<Mix>({ value: 'b', labels: 'value', labelPlacement: 'outside' })], mix, h)[0], ['5', hb!.x + hb!.width + 4, hb!.y + hb!.height / 2, 'start', TEXT], 'a horizontal label starts past the bar end');
});

test('a value color map, rounded value ends, and a minimum bar size', () => {
  const colorMap = { type: 'piecewise' as const, thresholds: [-Infinity, 0, Infinity], colors: ['#c00', '#00c'] };
  assert.deepEqual(rects(draw([bar<Mix>({ value: 'a', colorMap })])).map((m) => m.fill), ['#00c', '#c00', '#00c'], 'negative values take the first color');
  const round = draw([bar<Mix>({ value: 'a', stack: 's', radius: 4 }), bar<Mix>({ value: 'b', stack: 's', radius: 4 })]);
  assert.deepEqual(
    round.marks.flatMap((m) => (m.kind === 'rect' || m.kind === 'path' ? [[m.kind, m.item?.series, m.item?.index]] : [])),
    [
      ['rect', 0, 0],
      ['path', 0, 1],
      ['path', 0, 2],
      ['path', 1, 0],
      ['path', 1, 1],
      ['path', 1, 2],
    ],
    'only the outer end of each stack side rounds',
  );
  const top = round.marks.find((m) => m.kind === 'path' && m.item?.series === 1 && m.item.index === 0);
  const box = round.shown[1]!.points.box(0);
  assert.deepEqual(top?.kind === 'path' && top.d.slice(0, 6), ['M', box.x + 4, box.y, 'L', box.x + box.width - 4, box.y], 'the top corners round and the bottom ones stay square');
  const small = [
    { q: 'Q1', a: 10, b: 0 },
    { q: 'Q2', a: 0.01, b: 0 },
    { q: 'Q3', a: -0.01, b: 0 },
    { q: 'Q4', a: 0, b: 0 },
  ];
  const d = draw([bar({ value: 'a', minSize: 5 })], small);
  const zero = d.layout.y()(0);
  assert.deepEqual(
    rects(d).slice(1).map((m) => [Math.round(m.y * 100) / 100, Math.round(m.height * 100) / 100]),
    [
      [Math.round((zero - 5) * 100) / 100, 5],
      [Math.round(zero * 100) / 100, 5],
      [Math.round(zero * 100) / 100, 0],
    ],
    'a small value grows away from 0 to 5 px, and 0 stays empty',
  );
});

test('10,000 bars draw at most one rect per px column per series', () => {
  const many = Array.from({ length: 10_000 }, (_, i) => ({ q: `c${i}`, a: Math.sin(i) * 100, b: (i % 7) - 3 }));
  const d = draw([bar({ value: 'a', labels: 'value' }), bar({ value: 'b', color: '#123456' })], many);
  const { area } = d.layout;
  const mine = (fill: string) => rects(d).filter((r) => r.fill === fill);
  for (const fill of [d.shown[0]!.entry.kind.legend(d.shown[0]!.entry.state)[0]!.fill!, '#123456']) {
    const cols = mine(fill);
    assert.ok(cols.length > 0 && cols.length <= area.width, `${fill}: ${cols.length} rects in ${area.width} px`);
    assert.equal(new Set(cols.map((r) => r.x)).size, cols.length, `${fill}: one rect per column`);
    assert.ok(cols.every((r) => r.width === 1 && Number.isInteger(r.x - area.x)), `${fill}: 1 px wide on whole px`);
  }
  const y = d.layout.y();
  const first = mine('#123456').find((r) => r.x === area.x)!;
  assert.ok(Math.abs(first.y - y(3)) < 1e-9 && Math.abs(first.y + first.height - y(-3)) < 1e-9, 'a column spans its bars from the lowest to the highest end');
  assert.equal(d.marks.filter((m) => m.kind === 'text' && m.fill === SURFACE).length, 0, 'no labels on sampled bars');
  assert.equal(d.shown[0]!.points.length, 10_000, 'every bar stays a point for the keyboard and the table');
});
