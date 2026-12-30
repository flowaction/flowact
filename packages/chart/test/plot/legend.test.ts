import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bar } from '../../src/kinds/bar.ts';
import { funnel } from '../../src/kinds/funnel.ts';
import { line } from '../../src/kinds/line.ts';
import { pie } from '../../src/kinds/pie.ts';
import { colorLegend } from '../../src/parts/legend.ts';
import { colorScale } from '../../src/plot/color.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { legendClasses } from '../../src/plot/legend.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import type { Series } from '../../src/plot/draw.ts';
import { atOf, itemOf, type PlotItem } from '../../src/plot/points.ts';

const number = new Intl.NumberFormat('en-US');
const size = { width: 400, height: 200, rtl: false, measure: (t: string) => t.length * 6 };
type Row = { m: string; small: number; big: number };
const rows: Row[] = [
  { m: 'Jan', small: 2, big: 40 },
  { m: 'Feb', small: 5, big: 90 },
];
const axes = { x: [{ field: 'm' }] } as never;
const read = (list: readonly Series<Row>[], hidden: readonly (string | PlotItem)[] = [], r: readonly unknown[] = rows) =>
  prepare(list as readonly Series<never>[], r, axes, number, DEFAULT_PLOT_MESSAGES, hidden);
const yTicks = (p: ReturnType<typeof read>) =>
  drawPlot(p, size)
    .marks.flatMap((m) => (m.kind === 'text' && m.anchor === 'end' ? [m.text] : []));

test('hiding a series refits the value axis to the visible series', () => {
  const list = [bar<Row>({ id: 'small', value: 'small' }), bar<Row>({ id: 'big', value: 'big' })];
  assert.deepEqual(read(list).domains.get('y y'), { min: 0, max: 90 }, 'both series: the big one sets the top');
  const p = read(list, ['big']);
  assert.deepEqual(p.domains.get('y y'), { min: 0, max: 5 }, 'the small series alone');
  assert.deepEqual([yTicks(read(list)).at(-1), yTicks(p).at(-1)], ['100', '6'], 'the top tick follows');
  assert.deepEqual(p.entries.map((e) => e.id), ['small'], 'a hidden series is not drawn, tabled, or named');
  assert.deepEqual(
    p.legend.map((l) => [l.entry.text, l.series, l.shown, l.toggle]),
    [
      ['Series 1', 'small', true, true],
      ['Series 2', 'big', false, true],
    ],
    'the hidden series keeps its legend item',
  );
  assert.deepEqual(read(list, ['nope']).entries.length, 2, 'an id that names no series hides nothing');
});

test('a hidden series leaves the stack, so the rest stack from 0', () => {
  const list = [bar<Row>({ id: 'small', value: 'small', stack: 's' }), bar<Row>({ id: 'big', value: 'big', stack: 's' })];
  assert.deepEqual(read(list).domains.get('y y'), { min: 0, max: 95 });
  assert.deepEqual(read(list, ['small']).domains.get('y y'), { min: 0, max: 90 });
});

test('hiding the last line series keeps the other lines drawn', () => {
  const list = [line<Row>({ id: 'a', value: 'small' }), line<Row>({ id: 'b', value: 'big' })];
  const strokes = (hidden: string[]) => drawPlot(read(list, hidden), size).marks.filter((m) => m.kind === 'path' && m.stroke !== undefined && m.fill === undefined).length;
  assert.equal(strokes([]), 2);
  assert.equal(strokes(['b']), 1, 'the first line still draws when the last is hidden');
  assert.equal(strokes(['a']), 1);
});

test('a line series has a line swatch, an area series a square one', () => {
  const p = read([line<Row>({ value: 'small' }), line<Row>({ value: 'big', area: true })]);
  assert.deepEqual(p.legend.map((l) => l.entry.swatch), ['line', undefined]);
});

test('a hidden pie slice leaves the total, in every ring, and keeps its legend item', () => {
  type Slice = { c: string; a: number; b: number };
  const slices: Slice[] = [
    { c: 'Design', a: 1, b: 2 },
    { c: 'Build', a: 3, b: 2 },
  ];
  const list = [pie<Slice>({ id: 'in', category: 'c', value: 'a' }), pie<Slice>({ id: 'out', category: 'c', value: 'b' })];
  const p = prepare(list as readonly Series<never>[], slices, {}, number, DEFAULT_PLOT_MESSAGES, [{ series: 'in', index: 0 }]);
  const d = drawPlot(p, size);
  assert.deepEqual(
    d.shown.map((s) => [s.points.length, s.points.label(0), s.points.values(0)]),
    [
      [1, 'Build', [3, 1]],
      [1, 'Build', [2, 1]],
    ],
    'Build is the whole of each ring',
  );
  assert.deepEqual(
    p.legend.map((l) => [l.entry.text, l.series, l.point, l.shown]),
    [
      ['Design', 'in', 0, false],
      ['Build', 'in', 1, true],
    ],
  );
});

test('a hidden funnel section leaves the shares of the rest', () => {
  type Step = { c: string; v: number };
  const steps: Step[] = [
    { c: 'Visit', v: 100 },
    { c: 'Sign up', v: 40 },
    { c: 'Buy', v: 10 },
  ];
  const p = prepare([funnel<Step>({ id: 'f', category: 'c', value: 'v' })] as readonly Series<never>[], steps, {}, number, DEFAULT_PLOT_MESSAGES, [{ series: 'f', index: 0 }]);
  const pts = drawPlot(p, size).shown[0]!.points;
  assert.deepEqual([pts.length, pts.label(0), pts.values(0), pts.key?.(0)], [2, 'Sign up', [40, 1], 1], 'the first shown section is the base of the shares');
  assert.deepEqual(p.legend.map((l) => l.shown), [false, true, true]);
});

test('a pie or funnel point keeps its PlotItem index after an earlier point is hidden', () => {
  type Step = { c: string; v: number };
  const steps: Step[] = [
    { c: 'Visit', v: 100 },
    { c: 'Sign up', v: 40 },
    { c: 'Buy', v: 10 },
  ];
  for (const kind of [pie, funnel]) {
    const p = prepare([kind<Step>({ id: 'k', category: 'c', value: 'v' })] as readonly Series<never>[], steps, {}, number, DEFAULT_PLOT_MESSAGES, [{ series: 'k', index: 1 }]);
    const { shown } = drawPlot(p, size);
    assert.equal(shown[0]!.points.label(1), 'Buy', `${kind.name}: Buy is the second point drawn`);
    assert.deepEqual(itemOf(shown, { series: 0, index: 1 }), { series: 'k', index: 2 }, `${kind.name}: its item is its row, as hidden counts`);
    assert.deepEqual(atOf(shown, { series: 'k', index: 2 }), { series: 0, index: 1 }, `${kind.name}: item 2 names Buy`);
    assert.equal(atOf(shown, { series: 'k', index: 1 }), null, `${kind.name}: the hidden point names nothing`);
  }
});

test('the continuous legend ticks equal the color map stops', () => {
  const map = { type: 'continuous', min: 0, max: 90, colors: ['#ffffff', '#88aacc', '#003366'] } as const;
  const msgs = { step: (a: string, b: string) => `${a} to ${b}`, below: (b: string) => `< ${b}`, above: (a: string) => `> ${a}` };
  const [ramp, ...rest] = colorLegend(map, colorScale(map), (v) => number.format(v), msgs);
  assert.equal(rest.length, 0, 'one ramp entry');
  assert.deepEqual(ramp!.ramp!.ticks, ['0', '45', '90'], 'a tick at each color');
  assert.equal(ramp!.ramp!.colors[0], '#ffffff');
  assert.equal(ramp!.ramp!.colors[4], '#88aacc', 'the middle sample is the middle color');
  assert.equal(ramp!.text, '0 to 90');
  assert.equal(ramp!.fixed, true, 'a color map hides nothing');
  const steps = colorLegend({ type: 'piecewise', thresholds: [0, 10, 20], colors: ['#eee', '#333'] }, () => undefined, (v) => String(v), msgs);
  assert.deepEqual(steps.map((e) => [e.text, e.fill, e.fixed]), [['0 to 10', '#eee', true], ['10 to 20', '#333', true]]);
});

test('a bar series with a color map shows the map in place of its swatch', () => {
  const p = read([bar<Row>({ value: 'big', colorMap: { type: 'piecewise', thresholds: [0, 50, 100], colors: ['#eee', '#333'] } })]);
  assert.deepEqual(p.legend.map((l) => [l.entry.text, l.toggle]), [['0 to 50', false], ['50 to 100', false]]);
});

test('the legend position places the list and picks its direction', () => {
  assert.deepEqual(legendClasses({}), { root: '', list: '' });
  assert.deepEqual(legendClasses({ position: 'bottom' }), { root: 'fs-plot-bottom', list: '' });
  assert.deepEqual(legendClasses({ position: 'end' }), { root: 'fs-plot-end', list: 'fs-plot-column' });
  assert.deepEqual(legendClasses({ position: 'start', direction: 'row' }), { root: 'fs-plot-start', list: '' });
  assert.deepEqual(legendClasses({ direction: 'column' }), { root: '', list: 'fs-plot-column' });
});
