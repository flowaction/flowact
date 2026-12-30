import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bar } from '../../src/kinds/bar.ts';
import type { Mark } from '../../src/plot/draw.ts';
import { drawPlot, prepare, type Drawn } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { referenceArea, referenceLine, referencePoint, type PlotReference } from '../../src/plot/reference.ts';
import type { ReferencePlug } from '../../src/plot/reference.ts';

const number = new Intl.NumberFormat('en-US');
const measure = (text: string): number => text.length * 6;
const rows = [
  { m: 'Jan', v: 10 },
  { m: 'Feb', v: 25 },
  { m: 'Mar', v: 40 },
  { m: 'Apr', v: 20 },
];
const prepared = prepare([bar<(typeof rows)[number]>({ value: 'v' })], rows, { x: [{ field: 'm' }], y: [{ tickCount: 5 }] }, number, DEFAULT_PLOT_MESSAGES);
const plug = (r: PlotReference): ReferencePlug => r as unknown as ReferencePlug;
const draw = (references: readonly PlotReference[], rtl = false): Drawn => drawPlot(prepared, { width: 400, height: 200, rtl, measure, references: references.map(plug) });
const texts = (marks: readonly Mark[]) => marks.flatMap((m) => (m.kind === 'text' && m.size === 12 ? [m] : []));
const near = (a: number, b: number, msg: string, eps = 1): void => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);

test('a reference line sits at its value within 1 px', () => {
  const d = draw([referenceLine({ y: 30, label: 'Goal' }), referenceLine({ x: 'Feb', dash: [4, 2], color: 'red' })]);
  const { area } = d.layout;
  const [h, v] = d.marks.filter((m) => m.kind === 'line' && m.strokeWidth === 1 && !m.stroke?.includes('rule') && !m.stroke?.includes('axis'));
  assert.ok(h?.kind === 'line' && v?.kind === 'line');
  near(h.y1, d.layout.y()(30), 'the horizontal line is at y 30');
  assert.deepEqual([h.y1, h.x1, h.x2], [h.y2, area.x, area.x + area.width], 'across the whole area');
  near(v.x1, d.layout.x()('Feb'), 'the vertical line is at the middle of the Feb band');
  assert.deepEqual([v.x1, v.y1, v.y2, v.stroke, v.dash], [v.x2, area.y, area.y + area.height, 'red', [4, 2]]);
  const [goal] = texts(d.marks);
  assert.deepEqual([goal?.text, goal?.anchor, goal?.x, goal?.y], ['Goal', 'end', area.x + area.width - 5, h.y1 - 5], 'the label ends 5 px before the right end, 5 px above the line');
  const lines = d.marks.findIndex((m) => m === h);
  const bars = d.marks.findIndex((m) => m.kind === 'rect');
  const axis = d.marks.findIndex((m) => m.kind === 'text' && m.text === 'Jan');
  assert.ok(bars < lines && lines < axis, 'over the series, under the axes');
});

test('a label sits at its start, middle, or end, beside the line, and is left out where it does not fit', () => {
  const at = (labelAt: 'start' | 'middle' | 'end', o: { y: number } | { x: string } = { y: 30 }) => texts(draw([referenceLine({ ...o, label: 'Goal', labelAt })]).marks)[0];
  const { area } = draw([]).layout;
  assert.deepEqual(['start', 'middle', 'end'].map((a) => [at(a as 'start')?.x, at(a as 'start')?.anchor]), [
    [area.x + 5, 'start'],
    [area.x + area.width / 2, 'middle'],
    [area.x + area.width - 5, 'end'],
  ]);
  const x = draw([]).layout.x()('Feb');
  const v = ['start', 'middle', 'end'].map((a) => at(a as 'start', { x: 'Feb' }));
  for (const t of v) near(t!.x, x + 5, 'right of a vertical line', 0.01);
  assert.deepEqual(v.map((t) => t?.anchor), ['start', 'start', 'start']);
  assert.deepEqual(v.map((t) => t?.y), [area.y + 5 + 6, area.y + area.height / 2, area.y + area.height - 5], 'at its top, middle, and bottom');
  const edge = texts(draw([referenceLine({ x: 'Apr', label: 'A long label' })]).marks)[0];
  assert.equal(edge?.anchor, 'end');
  near(edge!.x, draw([]).layout.x()('Apr') - 5, 'left of a vertical line at the right edge', 0.01);
  const top = draw([]).layout.y()(40);
  assert.equal(texts(draw([referenceLine({ y: 40, label: 'Max' })]).marks)[0]?.y, top + 5 + 12, 'below a line at the top of the area');
  assert.deepEqual(texts(draw([referenceLine({ y: 30, label: 'x'.repeat(80) })]).marks), [], 'no label wider than the area');
});

test('a reference area clips to the plot', () => {
  const d = draw([referenceArea({ y: [30, 1000], label: 'High' }), referenceArea({ x: ['Mar', 'Feb'] }), referenceArea({ y: [500, 900] })]);
  const { area } = d.layout;
  const rects = d.marks.filter((m) => m.kind === 'rect' && m.fill?.includes('--fs-chart-area'));
  assert.equal(rects.length, 2, 'an area wholly outside the domain draws nothing');
  const [high, band] = rects;
  assert.ok(high?.kind === 'rect' && band?.kind === 'rect');
  assert.deepEqual([high.x, high.width, high.y], [area.x, area.width, area.y], 'cut at the top of the area');
  near(high.y + high.height, d.layout.y()(30), 'from y 30');
  const x = d.layout.x();
  const step = x('Feb') - x('Jan');
  near(band.x, x('Feb') - step / 2, 'from the start of the Feb step', 0.01);
  near(band.x + band.width, x('Mar') + step / 2, 'to the end of the Mar step, ends in either order', 0.01);
  assert.deepEqual([band.y, band.height], [area.y, area.height]);
  assert.equal(d.marks[0], high, 'under the grid');
  assert.equal(d.marks[1], band);
  const [label] = texts(d.marks);
  assert.deepEqual([label?.text, label?.anchor, label?.baseline, label?.y], ['High', 'end', 'central', high.y + high.height / 2], 'centered in the band');
});

test('a reference point sits at its x and y, its label centered above it', () => {
  const d = draw([referencePoint({ x: 'Mar', y: 25, label: 'Peak' }), referencePoint({ x: 'Mar', y: 900 }), referencePoint({ x: 'May', y: 10 })]);
  const dots = d.marks.filter((m) => m.kind === 'circle');
  assert.equal(dots.length, 1, 'none outside the area or off the axis');
  const [dot] = dots;
  assert.ok(dot?.kind === 'circle');
  near(dot.cx, d.layout.x()('Mar'), 'x');
  near(dot.cy, d.layout.y()(25), 'y');
  const [label] = texts(d.marks);
  assert.deepEqual([label?.text, label?.anchor, label?.x, label?.y], ['Peak', 'middle', dot.cx, dot.cy - 10]);
});

test('rtl mirrors references with the plot', () => {
  const refs = [referenceLine({ x: 'Feb', label: 'Due' }), referenceArea({ y: [10, 20] })];
  const [l, r] = [draw(refs), draw(refs, true)];
  const pick = (d: Drawn) => d.marks.filter((m) => (m.kind === 'line' && m.strokeWidth === 1 && m.stroke?.includes('text')) || (m.kind === 'rect' && m.fill?.includes('area')) || (m.kind === 'text' && m.size === 12));
  const [lm, rm] = [pick(l), pick(r)];
  assert.equal(rm.length, 3);
  lm.forEach((m, i) => {
    const o = rm[i]!;
    if (m.kind === 'line' && o.kind === 'line') assert.equal(o.x1, 400 - m.x1);
    if (m.kind === 'rect' && o.kind === 'rect') assert.equal(o.x, 400 - m.x - m.width);
    if (m.kind === 'text' && o.kind === 'text') assert.deepEqual([o.x, o.anchor], [400 - m.x, 'end']);
  });
});

test('a reference on an axis not there throws when the plot reads it', () => {
  assert.throws(() => plug(referenceLine({ y: 1, axis: 'right' })).check(prepared.axes), /no y axis right for a reference/);
  assert.throws(() => plug(referencePoint({ x: 'Jan', y: 1, xAxis: 'top' })).check(prepared.axes), /no x axis top/);
  assert.doesNotThrow(() => plug(referenceArea({ x: ['Jan', 'Feb'] })).check(prepared.axes));
  assert.doesNotThrow(() => plug(referenceLine({ y: 1, axis: 'right' })).check([]), 'a plot without axes draws nothing');
});
