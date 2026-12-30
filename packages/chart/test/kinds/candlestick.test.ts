import assert from 'node:assert/strict';
import { test } from 'node:test';
import { candlestick, type CandlePart } from '../../src/kinds/candlestick.ts';
import type { Mark } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';
import { bandScale } from '../../src/plot/scale.ts';

const number = new Intl.NumberFormat('en-US');
const size = { width: 400, height: 200, rtl: false, measure: (t: string) => t.length * 6 };
interface Row {
  readonly d: string;
  readonly s: number | null;
  readonly hi: number;
  readonly lo: number;
  readonly e: number;
}
const rows: Row[] = [
  { d: 'D1', s: 10, hi: 14, lo: 8, e: 12 },
  { d: 'D2', s: 12, hi: 13, lo: 6, e: 7 },
  { d: 'D3', s: null, hi: 9, lo: 5, e: 6 },
  { d: 'D4', s: 9, hi: 11, lo: 9, e: 9 },
];
const fields = { start: 's', max: 'hi', min: 'lo', end: 'e' } as const;
const plot = (o: Partial<Parameters<typeof candlestick<Row>>[0]> = {}, r: readonly Row[] = rows, width = size.width) =>
  drawPlot(prepare([candlestick<Row>({ ...fields, label: 'P', ...o })], r, { x: [{ field: 'd' }], y: [{}] }, number, DEFAULT_PLOT_MESSAGES), { ...size, width });
const lines = (ms: readonly Mark[]) => ms.flatMap((m) => (m.kind === 'line' && m.item ? [m] : []));
const rects = (ms: readonly Mark[]) => ms.flatMap((m) => (m.kind === 'rect' ? [m] : []));

test('the body spans start and end and the wick spans min and max', () => {
  const d = plot();
  const { area } = d.layout;
  const y = d.layout.y();
  const band = bandScale({ domain: ['D1', 'D2', 'D3', 'D4'], range: [area.x, area.x + area.width] });
  const body = band.bandwidth * 0.6;
  const [wick1] = lines(d.marks);
  const [body1, body2] = rects(d.marks);
  const mid = band.map('D1')! + band.bandwidth / 2;
  assert.deepEqual([wick1!.x1, wick1!.x2, wick1!.y1, wick1!.y2], [mid, mid, y(14), y(8)], 'the wick spans min and max at the band middle');
  assert.deepEqual([body1!.x, body1!.width, body1!.y, body1!.y + body1!.height], [mid - body / 2, body, y(12), y(10)], 'the body spans start and end, 0.6 of the band');
  assert.deepEqual([body2!.y, body2!.y + body2!.height], [y(12), y(7)]);
  assert.equal(lines(d.marks).length, 3, 'no candle for a row with an empty value');
  assert.deepEqual(rects(d.marks).map((r) => r.item), [0, 1, 2].map((index) => ({ series: 0, index })));
  assert.deepEqual(d.shown[0]!.points.box(0), { x: mid - body / 2, y: y(14), width: body, height: y(8) - y(14) }, 'the cursor outlines wick and body');
});

test('a falling candle takes the fall color and a rising one a hollow body', () => {
  const [rise, fall] = rects(plot().marks);
  assert.deepEqual([rise!.fill, rise!.stroke], ['var(--fs-chart-surface,var(--fs-bg,#fff))', 'var(--fs-chart-rise,var(--fs-success,#008a17))']);
  assert.deepEqual([fall!.fill, fall!.stroke], ['var(--fs-chart-fall,var(--fs-danger,#ec4647))', 'var(--fs-chart-fall,var(--fs-danger,#ec4647))']);
  assert.equal(lines(plot().marks)[1]!.stroke, 'var(--fs-chart-fall,var(--fs-danger,#ec4647))', 'the wick too');
  assert.deepEqual(plot().shown[0]!.entry.kind.legend(plot().shown[0]!.entry.state), [
    { text: 'P, rising', fill: 'var(--fs-chart-rise,var(--fs-success,#008a17))' },
    { text: 'P, falling', fill: 'var(--fs-chart-fall,var(--fs-danger,#ec4647))' },
  ]);
});

test('equal start and end rise and draw a 1 px body centred on the value', () => {
  const d = plot();
  const flat = rects(d.marks)[2]!;
  const y9 = d.layout.y()(9);
  assert.deepEqual([flat.height, flat.y + 0.5, flat.stroke], [1, y9, 'var(--fs-chart-rise,var(--fs-success,#008a17))']);
});

test('a value outside min and max is refused', () => {
  assert.throws(() => plot({}, [{ d: 'D1', s: 15, hi: 14, lo: 8, e: 12 }]), /candlestick candlestick-1 category D1 has a start or end outside min and max/);
  assert.throws(() => plot({}, [{ d: 'D1', s: 10, hi: 14, lo: 11, e: 12 }]), RangeError);
  assert.throws(() => plot({}, [...rows, rows[0]!]), /candlestick candlestick-1 has two rows for category D1/);
  assert.throws(() => plot({ width: 0 }), /width 0 is not over 0 and at most 1/);
  assert.throws(() => drawPlot(prepare([candlestick<Row>(fields)], rows, { x: [{ scale: 'linear', field: 'hi' }] }, number, DEFAULT_PLOT_MESSAGES), size), /needs a band x axis/);
});

test('points, the wide table, and the name give all four values through a format told which value it writes', () => {
  const parts: CandlePart[] = [];
  const format = (v: number, part: CandlePart) => (parts.push(part), `${part[0]}${v}`);
  const d = plot({ format });
  const p = d.shown[0]!.points;
  assert.deepEqual([p.length, p.head, p.label(1), p.values(1), p.text(1), p.category!(2)], [3, ['Start', 'Max', 'Min', 'End'], 'D2', [12, 13, 6, 7], ['s12', 'm13', 'm6', 'e7'], 3]);
  assert.deepEqual(parts.slice(-4), ['start', 'max', 'min', 'end']);
  assert.equal(p.say(0), 'D1, P: Start s10, Max m14, Min m8, End e12');
  const [table] = tablesOf(d.shown, 'Prices', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(table?.rows.head, ['Category', 'P: Start', 'P: Max', 'P: Min', 'P: End']);
  assert.deepEqual(Array.from({ length: table!.rows.length }, (_, i) => table!.rows.row(i)), [
    ['D1', 's10', 'm14', 'm8', 'e12'],
    ['D2', 's12', 'm13', 'm6', 'e7'],
    ['D3', 'No value', 'No value', 'No value', 'No value'],
    ['D4', 's9', 'm11', 'm9', 'e9'],
  ]);
  const s = d.shown[0]!.entry;
  assert.equal(s.kind.describe(s.state), 'P: 3 candles, first start s10, last end e9, lowest m6, highest m14');
  const renamed = plot({ messages: { start: 'Open', max: 'High', min: 'Low', end: 'Close' } }).shown[0]!.points;
  assert.deepEqual(renamed.head, ['Open', 'High', 'Low', 'Close']);
  assert.equal(renamed.say(0), 'D1, P: Open 10, High 14, Low 8, Close 12');
  assert.ok(d.layout.y()(14) >= d.layout.area.y, 'the value axis holds the highest max');
});

test('bodies under 1 px draw at most one rect per px column per direction, spanning the candles in it', () => {
  const n = 5000;
  const many: Row[] = Array.from({ length: n }, (_, i) => {
    const s = 100 + Math.sin(i / 7) * 20;
    const e = s + (i % 3 === 0 ? -2 : 3);
    return { d: `D${i}`, s, hi: Math.max(s, e) + 1 + (i % 5), lo: Math.min(s, e) - 1 - (i % 4), e };
  });
  const d = plot({}, many, 600);
  const { area } = d.layout;
  const drawn = rects(d.marks);
  const rise = drawn.filter((r) => r.fill === 'var(--fs-chart-rise,var(--fs-success,#008a17))');
  const fall = drawn.filter((r) => r.fill === 'var(--fs-chart-fall,var(--fs-danger,#ec4647))');
  assert.equal(rise.length + fall.length, drawn.length);
  for (const side of [rise, fall]) {
    assert.ok(side.length <= Math.floor(area.width), `${side.length} columns in ${area.width} px`);
    assert.equal(new Set(side.map((r) => r.x)).size, side.length, 'one rect per column');
    assert.ok(side.every((r) => r.width === 1 && Number.isInteger(r.x - area.x)));
  }
  assert.equal(lines(d.marks).length, 0, 'no per-candle wick');
  const y = d.layout.y();
  const band = bandScale({ domain: many.map((r) => r.d), range: [area.x, area.x + area.width] });
  const column = (r: Row) => Math.floor(band.map(r.d)! + band.bandwidth / 2 - area.x);
  const c = column(many[1]!);
  const inColumn = many.filter((r, i) => i % 3 !== 0 && column(r) === c);
  const rect = rise.find((r) => r.x - area.x === c)!;
  assert.ok(Math.abs(rect.y - y(Math.max(...inColumn.map((r) => r.hi)))) < 1e-9 && Math.abs(rect.y + rect.height - y(Math.min(...inColumn.map((r) => r.lo)))) < 1e-9, 'a column spans the highest max to the lowest min of its rising candles');
  assert.equal(d.shown[0]!.points.length, n, 'the keyboard and table still read every candle');
});
