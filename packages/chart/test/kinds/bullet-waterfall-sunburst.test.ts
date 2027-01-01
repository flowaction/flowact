import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bullet } from '../../src/kinds/bullet.ts';
import { sunburst } from '../../src/kinds/sunburst.ts';
import { waterfall } from '../../src/kinds/waterfall.ts';
import type { Series } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';

const number = new Intl.NumberFormat('en-US');
const none = DEFAULT_PLOT_MESSAGES.noValue;
const size = { width: 400, height: 400, rtl: false, measure: (t: string) => t.length * 6 };
const plot = <R>(series: Series<R>, rows: readonly R[], axes = {}) => drawPlot(prepare([series] as never, rows, axes, number, DEFAULT_PLOT_MESSAGES), size);
const table = (d: ReturnType<typeof plot>) => {
  const { rows } = tablesOf(d.shown, 'Plot', DEFAULT_PLOT_MESSAGES)[0]!;
  return Array.from({ length: rows.length }, (_, i) => rows.row(i));
};
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} is not ${b}`);

test('waterfall: each bar starts where the last one ended, in the order of the axis, and a total stands on 0', () => {
  const rows = [
    { k: 'Start', v: 100 },
    { k: 'Costs', v: -30 },
    { k: 'Lost', v: null },
    { k: 'Sales', v: 50 },
    { k: 'End', v: null, all: true },
  ];
  const d = plot(waterfall<(typeof rows)[number]>({ value: 'v', total: 'all', label: 'Cash' }), rows, { x: [{ field: 'k' }] });
  const [start, costs, sales, end] = d.marks.flatMap((m) => (m.kind === 'rect' && m.item ? [m] : [])) as never as { y: number; height: number; fill: string }[];
  near(start!.y, costs!.y);
  near(costs!.y + costs!.height, sales!.y + sales!.height);
  near(sales!.y, end!.y);
  near(end!.y + end!.height, start!.y + start!.height);
  near(start!.height / 100, sales!.height / 50);
  assert.equal(new Set([start!.fill, costs!.fill, end!.fill]).size, 3);
  assert.deepEqual(table(d), [['Start', '100', '100'], ['Costs', '-30', '70'], ['Lost', none, none], ['Sales', '50', '120'], ['End', none, '120']]);
  assert.deepEqual([d.shown[0]!.points.say(1), d.shown[0]!.points.say(3)], [DEFAULT_PLOT_MESSAGES.point('Cash', 'Costs', ['-30, sum 70']), DEFAULT_PLOT_MESSAGES.point('Cash', 'End', ['total 120'])]);
});

test('waterfall: changes that cancel out sum to 0, not to a rest of the addition', () => {
  const rows = [{ k: 'a', v: 0.3 }, { k: 'b', v: -0.1 }, { k: 'c', v: -0.2 }, { k: 'd', v: null, all: true }];
  const d = plot(waterfall<(typeof rows)[number]>({ value: 'v', total: 'all', label: 'Cash' }), rows, { x: [{ field: 'k' }] });
  assert.deepEqual(table(d).slice(2), [['c', '-0.2', '0'], ['d', none, '0']]);
});

test('bullet: the grades follow each other, and the target and the grades are in the table', () => {
  const rows = [{ k: 'A', v: 60, goal: 80, low: 40, high: 100 }, { k: 'B', v: 90, goal: null, low: 40, high: 100 }];
  const d = plot(bullet<(typeof rows)[number]>({ value: 'v', target: 'goal', ranges: [{ to: 'low', label: 'Low' }, { to: 'high', label: 'High' }], label: 'Done' }), rows, { x: [{ scale: 'linear' }], y: [{ scale: 'band', field: 'k' }] });
  const marks = d.marks.filter((m) => m.item?.index === 0) as never as { kind: string; x: number; width: number; x1: number }[];
  assert.deepEqual(marks.map((m) => m.kind), ['rect', 'rect', 'rect', 'line']);
  const [low, high, bar, goal] = marks as [never, never, never, never] as { x: number; width: number; x1: number }[];
  near(low!.x + low!.width, high!.x);
  near(low!.width / 40, bar!.width / 60);
  near(goal!.x1 - low!.x, bar!.width * (80 / 60));
  assert.deepEqual(table(d), [['A', '60', '80', '40', '100'], ['B', '90', none, '40', '100']]);
  assert.deepEqual(d.shown[0]!.points.head, ['Value', 'Target', 'Low', 'High']);
  const alone = plot(bullet<(typeof rows)[number]>({ value: 'v', label: 'Done' }), rows, { x: [{ scale: 'linear' }], y: [{ scale: 'band', field: 'k' }] });
  assert.deepEqual(alone.shown[0]!.points.head, ['Done']);
});

test('sunburst: a node takes the angle of its share, inside its parent, and a ring for its depth', () => {
  const rows = [{ id: 'a' }, { id: 'b', up: 'a', v: 30 }, { id: 'c', up: 'a', v: 45 }, { id: 'd', v: 25 }, { id: 'e', up: 'a', v: null }] as { id: string; up?: string; v?: number | null }[];
  const d = plot(sunburst<(typeof rows)[number]>({ node: 'id', parent: 'up', value: 'v', label: 'Hours' }), rows);
  const { points } = d.shown[0]!;
  assert.deepEqual(table(d).map((r) => r.join(' ')), ['a 75', 'a / c 45', 'a / b 30', `a / e ${none}`, 'd 25']);
  assert.equal(d.marks.filter((m) => m.item).length, 4, 'a node without a value draws nothing');
  // `a` runs clockwise from the top over three quarters, and its children keep the outer half of the radius.
  const [a, c, last] = [points.box(0), points.box(1), points.box(4)];
  near(a.width, a.height);
  near(c.x + c.width - (a.x + a.width / 2), a.width);
  near(last.x + last.width, a.x + a.width / 2);
  assert.ok(points.shape!(3).length > 0, 'the cursor still has a place for it');
});
