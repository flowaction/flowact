import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placeTooltip } from '@flowact/dom/internal';
import { bar } from '../../src/kinds/bar.ts';
import { line } from '../../src/kinds/line.ts';
import { pie } from '../../src/kinds/pie.ts';
import { radar } from '../../src/kinds/radar.ts';
import { radialBar } from '../../src/kinds/radial.ts';
import { mirrorBox, type Box, type Series } from '../../src/plot/draw.ts';
import { pointFinder, sharedFinder, type PointerSearch } from '../../src/plot/hit.ts';
import { drawPlot, prepare, type Drawn, type PlotAxes } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { categoryAt, pointsAt, sharedAxis } from '../../src/plot/pointer.ts';
import type { At } from '../../src/plot/points.ts';
import { plotTooltip, tooltipContext, type TooltipOptions } from '../../src/plot/tooltip.ts';

const number = new Intl.NumberFormat('en-US');
const measure = (text: string): number => text.length * 6;
const msgs = DEFAULT_PLOT_MESSAGES;
interface Week {
  readonly week: string;
  readonly design: number | null;
  readonly build: number;
  readonly test: number;
}
const weeks: Week[] = [
  { week: 'Week 1', design: 12, build: 30, test: 6 },
  { week: 'Week 2', design: 9, build: 34, test: 10 },
  { week: 'Week 3', design: null, build: 28, test: 8 },
];
const teams = [bar<Week>({ id: 'design', value: 'design', label: 'Design' }), bar<Week>({ id: 'build', value: 'build', label: 'Build' }), bar<Week>({ id: 'test', value: 'test', label: 'Test', format: (v) => `${v} h` })];
/** Each draw's `pointFinder`, as the plot makes one per draw. */
const finders = new WeakMap<Drawn, (x: number, y: number) => At | null>();
const draw = (list: readonly Series<never>[], rows: readonly unknown[], axes: PlotAxes<never>, rtl = false): Drawn => {
  const p = prepare(list, rows, axes, number, msgs);
  const d = drawPlot(p, { width: 400, height: 200, rtl, measure });
  finders.set(d, pointFinder(p, d, d.width));
  return d;
};
const itemAt = (d: Drawn, x: number, y: number): At | null => finders.get(d)!(x, y);
const plotOf = (rtl = false): Drawn => draw(teams as Series<never>[], weeks, { x: [{ field: 'week' }] } as PlotAxes<never>, rtl);
const middle = (b: Box): [number, number] => [b.x + b.width / 2, b.y + b.height / 2];
const shown = (d: Drawn, s: number, i: number): Box => (d.layout.rtl ? mirrorBox(d.shown[s]!.points.box(i), d.width) : d.shown[s]!.points.box(i));
const context = (d: Drawn, x: number, y: number, o: TooltipOptions = {}) => {
  const axis = sharedAxis(d);
  const c = axis && categoryAt(d, axis, x, y, finders.get(d)!);
  const s = c === null || c === undefined ? -1 : pointsAt(d, c).findIndex((i) => i !== null);
  return s < 0 ? null : tooltipContext(d, { series: s, index: pointsAt(d, c!)[s]! }, axis, o, msgs);
};

test('the highlight and the tooltip share one search a draw through the plug host', () => {
  const p = prepare(teams as Series<never>[], weeks, { x: [{ field: 'week' }] } as PlotAxes<never>, number, msgs);
  const [one, two] = [drawPlot(p, { width: 400, height: 200, rtl: false, measure }), drawPlot(p, { width: 400, height: 200, rtl: false, measure })];
  const slot: PointerSearch = {};
  const find = sharedFinder(slot, p, one, 400);
  assert.equal(sharedFinder(slot, p, one, 400), find, 'the second plug gets the first one\'s search');
  assert.notEqual(sharedFinder(slot, p, two, 400), find, 'a new draw makes a new search');
  const at = middle(one.shown[1]!.points.box(2));
  assert.deepEqual(sharedFinder(slot, p, two, 400)(...at), { series: 1, index: 2 });
});

test('the axis trigger lists every series value at the hovered category', () => {
  for (const rtl of [false, true]) {
    const d = plotOf(rtl);
    const axis = sharedAxis(d);
    assert.equal(axis?.dir, 'x', 'bars on one band x axis share it');
    // Over the gap left of Week 2's Design bar: the band, not a bar, finds the category.
    const b = shown(d, 0, 1);
    const ctx = context(d, rtl ? b.x + b.width + 1 : b.x - 1, d.layout.area.y + 2);
    assert.deepEqual(
      ctx && [ctx.label, ctx.item, ctx.rows.map((r) => [r.series, r.index, r.text[0]])],
      [
        'Week 2',
        { series: 'design', index: 1 },
        [
          ['design', 1, '9'],
          ['build', 1, '34'],
          ['test', 1, '10 h'],
        ],
      ],
      `rtl ${rtl}: the table row of Week 2, with the series format`,
    );
    assert.equal(categoryAt(d, axis!, rtl ? d.width - d.layout.area.x + 4 : d.layout.area.x - 4, 100, finders.get(d)!), null, 'over the y axis there is no category');
  }
  const missing = context(plotOf(), ...middle(plotOf().shown[1]!.points.box(2)));
  assert.deepEqual(
    missing && [missing.item, missing.rows.map((r) => [r.index, r.values[0], r.text[0]])],
    [
      { series: 'build', index: 2 },
      [
        [null, null, 'No value'],
        [2, 28, '28'],
        [2, 8, '8 h'],
      ],
    ],
    'a series without a value there reads as the table does, and the item is the first point there',
  );
  const w = plotOf();
  const axis = sharedAxis(w)!;
  assert.deepEqual(tooltipContext(w, { series: 2, index: 1 }, axis, {}, msgs)?.item, { series: 'test', index: 1 }, 'a point at the category stays the item, as the highlight names it');
  assert.deepEqual(tooltipContext(w, { series: 2, index: 1 }, axis, { exclude: ['test'] }, msgs)?.item, { series: 'design', index: 1 }, 'an excluded point gives way to the first row');
});

test('the tooltip sorts its rows by value and leaves out excluded series', () => {
  const d = plotOf();
  const at = middle(d.shown[0]!.points.box(1));
  assert.deepEqual(context(d, ...at, { sort: 'descending' })?.rows.map((r) => r.series), ['build', 'test', 'design']);
  assert.deepEqual(context(d, ...at, { sort: 'ascending' })?.rows.map((r) => r.series), ['design', 'test', 'build']);
  const out = context(d, ...at, { exclude: ['design'] });
  assert.deepEqual([out?.item, out?.rows.map((r) => r.series)], [{ series: 'build', index: 1 }, ['build', 'test']], 'the item is the first listed point');
  const week3 = middle(d.shown[1]!.points.box(2));
  assert.deepEqual(context(d, ...week3, { sort: 'ascending' })?.rows.map((r) => r.values[0]), [8, 28, null], 'no value goes last');
});

test('the item trigger shows the hit mark only', () => {
  for (const rtl of [false, true]) {
    const d = plotOf(rtl);
    const at = itemAt(d, ...middle(shown(d, 1, 2)));
    assert.deepEqual(at, { series: 1, index: 2 }, `rtl ${rtl}: the Build bar of Week 3`);
    const ctx = tooltipContext(d, at!, undefined, {}, msgs);
    assert.deepEqual([ctx?.label, ctx?.rows.map((r) => [r.label, r.text[0], r.color])], ['Week 3', [['Build', '28', 'var(--fs-chart-series-2,var(--fs-chart-2,#f47230))']]]);
    assert.equal(tooltipContext(d, at!, undefined, { exclude: ['build'] }, msgs), null, 'an excluded series opens none');
    assert.equal(itemAt(d, 2, 2), null, 'nothing in the corner');
  }
});

test('horizontal bars find the category by y, a line on a point axis by its nearest point', () => {
  const h = draw([bar<Week>({ value: 'build' })] as Series<never>[], weeks, { y: [{ field: 'week', scale: 'band' }], x: [{ scale: 'linear' }] } as PlotAxes<never>);
  const axis = sharedAxis(h)!;
  assert.equal(axis.dir, 'y');
  assert.equal(categoryAt(h, axis, h.layout.area.x + 1, middle(h.shown[0]!.points.box(2))[1], finders.get(h)!), 2);
  const l = draw([line<Week>({ value: 'build' }), line<Week>({ value: 'test' })] as Series<never>[], weeks, { x: [{ field: 'week', scale: 'point' }] } as PlotAxes<never>);
  const la = sharedAxis(l)!;
  assert.equal(la.scale.type, 'point');
  const x2 = l.layout.x()('Week 2');
  assert.deepEqual([categoryAt(l, la, x2 + 30, 100, finders.get(l)!), categoryAt(l, la, x2 - 30, 100, finders.get(l)!)], [1, 1], 'either side of Week 2, nearer it than its neighbours');
  const ctx = tooltipContext(l, { series: 1, index: 1 }, la, {}, msgs);
  assert.deepEqual(ctx?.rows.map((r) => r.color), ['var(--fs-chart-series-1,var(--fs-chart-1,#257de0))', 'var(--fs-chart-series-2,var(--fs-chart-2,#f47230))'], 'a line point without a marker takes its series color');
});

test('a pie and a line on a number x axis have no shared axis; a pie slice row takes its slice color', () => {
  const p = draw([pie<{ k: string; v: number }>({ category: 'k', value: 'v' })] as Series<never>[], [{ k: 'A', v: 1 }, { k: 'B', v: 3 }], {});
  assert.equal(sharedAxis(p), undefined);
  const slice = p.marks.find((m) => m.kind === 'path' && m.item?.index === 1);
  const at = itemAt(p, ...middle(p.shown[0]!.points.box(1)));
  assert.equal(at?.index, 1, 'the second slice');
  assert.equal(tooltipContext(p, at!, undefined, {}, msgs)?.rows[0]?.color, slice?.kind === 'path' ? slice.fill : '', 'the slice color, not the series color');
  const n = draw([line<{ x: number; v: number }>({ value: 'v' })] as Series<never>[], [{ x: 1, v: 2 }, { x: 3, v: 4 }], { x: [{ scale: 'linear', field: 'x' }] } as PlotAxes<never>);
  assert.equal(sharedAxis(n), undefined, 'a number x axis has no categories');
});

test('polar: a rotation axis finds the category nearest the angle, radius rings by the ring piece under the pointer', () => {
  const rows = [
    { k: 'A', v: 10, w: 30 },
    { k: 'B', v: 20, w: 10 },
    { k: 'C', v: 30, w: 20 },
    { k: 'D', v: 40, w: 40 },
  ];
  for (const rtl of [false, true]) {
    const r = draw([radar({ value: 'v' }), radar({ value: 'w' })] as Series<never>[], rows, { rotation: [{ field: 'k' }] } as PlotAxes<never>, rtl);
    const axis = sharedAxis(r)!;
    assert.equal(axis.dir, 'rotation');
    const { center } = r.layout;
    // B sits at 3 o'clock, mirrored to 9 o'clock in rtl. A pointer a little off its spoke still reads B.
    const x = center.x + (rtl ? -30 : 30);
    assert.equal(categoryAt(r, axis, x, center.y + 8, finders.get(r)!), 1, `rtl ${rtl}`);
    assert.deepEqual(
      tooltipContext(r, { series: 0, index: 1 }, axis, {}, msgs)?.rows.map((x) => x.values[0]),
      [20, 10],
    );
  }
  const rings = draw([radialBar({ value: 'v' })] as Series<never>[], rows, { rotation: [{ scale: 'linear', max: 100, domainLimit: 'strict' }], radius: [{ field: 'k', scale: 'band' }] } as PlotAxes<never>);
  const axis = sharedAxis(rings)!;
  assert.equal(axis.dir, 'radius', 'the categories are rings');
  const shape = rings.shown[0]!.points.box(3);
  assert.equal(categoryAt(rings, axis, ...middle(shape), finders.get(rings)!), 3, 'inside the outer ring piece');
  assert.equal(categoryAt(rings, axis, rings.layout.center.x - 40, rings.layout.center.y + 40, finders.get(rings)!), null, 'off every ring piece: no category, the known limit of ring hits');
});

test('a tooltip opens after the anchor in reading order, before it where it would cross that edge, and up from the bottom', () => {
  const pointer = (x: number, y: number): Box => ({ x, y, width: 0, height: 0 });
  assert.deepEqual(placeTooltip(pointer(100, 50), 80, 40, 400, 200, false), { x: 108, y: 50 });
  assert.deepEqual(placeTooltip(pointer(350, 50), 80, 40, 400, 200, false), { x: 262, y: 50 }, 'near the right edge it opens to the left');
  assert.deepEqual(placeTooltip(pointer(350, 50), 80, 40, 400, 200, true), { x: 262, y: 50 }, 'rtl opens to the left');
  assert.deepEqual(placeTooltip(pointer(50, 50), 80, 40, 400, 200, true), { x: 58, y: 50 }, 'rtl near the left edge opens to the right');
  assert.deepEqual(placeTooltip(pointer(100, 180), 80, 40, 400, 200, false), { x: 108, y: 140 }, 'near the bottom it opens upward');
  assert.deepEqual(placeTooltip({ x: 100, y: 150, width: 20, height: 40 }, 80, 60, 400, 200, false), { x: 128, y: 130 }, 'a box anchor: its bottom up');
  assert.deepEqual(placeTooltip(pointer(30, 10), 300, 300, 200, 100, false), { x: 0, y: 0 }, 'too big for the box: from its corner');
});

test('plotTooltip refuses an unknown trigger, position, or sort', () => {
  assert.throws(() => plotTooltip({ trigger: 'hover' as 'item' }), /unknown tooltip trigger hover/);
  assert.throws(() => plotTooltip({ position: 'mark' as 'item' }), /unknown tooltip position mark/);
  assert.throws(() => plotTooltip({ sort: 'up' as 'none' }), /unknown tooltip sort up/);
  assert.ok(plotTooltip());
});
