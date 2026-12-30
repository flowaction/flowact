import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bar } from '../../src/kinds/bar.ts';
import { isoDate, keyField } from '@flowact/time';
import { mirror, mirrorPath, series, type Kind, type Mark, type SeriesOptions } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { keepAt, moveAt, tablesOf } from '../../src/plot/points.ts';
import { arc, marker, roundedRect, sector } from '../../src/plot/shape.ts';
import { timeAxis } from '../../src/plot/time-axis.ts';

const number = new Intl.NumberFormat('en-US');
const measure = (text: string): number => text.length * 6;
const size = { width: 400, height: 200, rtl: false, measure };

// The smallest kind: one circle a row, sized by its value, along the svg.
const dots: Kind<SeriesOptions & { readonly value: string }, { readonly values: number[]; readonly color: string; readonly label: string }> = {
  name: 'dots',
  coords: 'none',
  hit: 'nearest',
  prepare: (specs, rows) => specs.map((s) => ({ values: rows.map((r) => (r as Record<string, number>)[s.options.value]!), color: s.color, label: s.label })),
  extent: () => null,
  draw: (s, f) => s.values.map((v, i) => ({ kind: 'circle', cx: f.area.width * ((i + 1) / (s.values.length + 1)), cy: f.area.height / 2, r: v, fill: s.color })),
  labels: () => [],
  points: (s, f) => ({
    length: s.values.length,
    head: [s.label],
    label: (i) => `#${i + 1}`,
    values: (i) => [s.values[i]!],
    text: (i) => [String(s.values[i])],
    say: (i) => `#${i + 1} ${s.values[i]}`,
    box: (i) => ({ x: f.area.width * ((i + 1) / (s.values.length + 1)) - s.values[i]!, y: 100 - s.values[i]!, width: 2 * s.values[i]!, height: 2 * s.values[i]! }),
  }),
  legend: (s) => [{ text: s.label, fill: s.color }],
  describe: (s) => `${s.label}: ${s.values.length}`,
};

test('a series of a kind with no axes draws in the whole svg and gives its points to the table and keyboard', () => {
  const p = prepare([series(dots, { value: 'v' })], [{ v: 4 }, { v: 8 }], {}, number, DEFAULT_PLOT_MESSAGES);
  assert.equal(p.axes.length, 0, 'no axes for a kind without coordinates');
  const d = drawPlot(p, size);
  assert.deepEqual(d.layout.area, { x: 0, y: 0, width: 400, height: 200 });
  assert.deepEqual(
    d.marks.map((m) => m.kind === 'circle' && [m.cx, m.r]),
    [
      [400 * (1 / 3), 4],
      [400 * (2 / 3), 8],
    ],
  );
  const [table] = tablesOf(d.shown, 'Chart', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(table?.rows.head, ['Category', 'Series 1'], 'a table per series without a category axis, captioned with the label');
  assert.equal(table?.caption, 'Series 1');
  assert.deepEqual(table?.rows.row(1), ['#2', '8']);
});

test('series of different coordinates, repeated ids, and a missing axis throw before drawing', () => {
  const v = bar<{ v: number }>({ value: 'v' });
  assert.throws(() => prepare([v, bar({ value: 'v', id: 'bar-1' })], [], {}, number, DEFAULT_PLOT_MESSAGES), /two series have the id bar-1/);
  assert.throws(() => prepare([bar({ value: 'v', y: 'right' })], [], {}, number, DEFAULT_PLOT_MESSAGES), /no y axis right/);
  assert.throws(() => prepare([v], [], { y: [{}, {}] }, number, DEFAULT_PLOT_MESSAGES), /y axis 2 needs an id/);
  assert.throws(() => prepare([v], [{ v: 0 }], { y: [{ scale: 'log' }] }, number, DEFAULT_PLOT_MESSAGES), /log scale takes only values above 0/, 'a log axis cannot hold a 0 value');
  assert.throws(() => prepare([v, series(dots, { value: 'v' })], [], {}, number, DEFAULT_PLOT_MESSAGES), /series on cartesian and none coordinates cannot share a plot/);
});

test('axes reserve their size, a y title adds a row above, and number ticks draw grid lines', () => {
  const rows = [
    { m: 'Jan', v: 10 },
    { m: 'Feb', v: 25 },
  ];
  const p = prepare([bar<(typeof rows)[number]>({ value: 'v' })], rows, { x: [{ field: 'm' }], y: [{ label: 'Sales', tickCount: 5 }] }, number, DEFAULT_PLOT_MESSAGES);
  const d = drawPlot(p, size);
  assert.deepEqual(d.layout.area, { x: 48, y: 8 + 16, width: 400 - 48 - 8, height: 200 - 24 - 28 });
  const grid = d.marks.filter((m) => m.kind === 'line' && m.stroke?.includes('rule'));
  assert.deepEqual(
    grid.map((m) => m.kind === 'line' && m.y1),
    [0, 5, 10, 15, 20, 25].map((t) => d.layout.y()(t)),
    'one rule per y tick, under the bars',
  );
  const texts = d.marks.flatMap((m) => (m.kind === 'text' ? [m.text] : []));
  assert.deepEqual(texts, ['Jan', 'Feb', '0', '5', '10', '15', '20', '25', 'Sales']);
  assert.equal(d.marks.findIndex((m) => m.kind === 'rect') > d.marks.findLastIndex((m) => m.kind === 'line' && m.stroke?.includes('rule')), true, 'bars above grid');
});

test('a band axis of 10,000 categories formats only labels that could fit and keeps them evenly spaced apart', () => {
  const rows = Array.from({ length: 10_000 }, (_, i) => ({ d: i, v: 1 }));
  let formatted = 0;
  const format = (c: string | number): string => (formatted++, `Day ${c}`);
  const d = drawPlot(prepare([bar<(typeof rows)[number]>({ value: 'v' })], rows, { x: [{ field: 'd', format }], y: [{}] }, number, DEFAULT_PLOT_MESSAGES), size);
  assert.ok(formatted <= d.layout.area.width / 4 + 1, `${formatted} labels formatted for a ${d.layout.area.width} px axis, at most one per 4 px`);
  const labels = d.marks.flatMap((m) => (m.kind === 'text' && m.text.startsWith('Day') ? [m] : []));
  const days = labels.map((m) => Number(m.text.slice(4)));
  assert.equal(days[0], 0, 'the first category is labelled');
  assert.ok(days.every((c, i) => c === i * days[1]!), `every kth category: ${days.join(', ')}`);
  assert.ok(labels.every((m, i) => i === 0 || m.x - labels[i - 1]!.x >= (measure(m.text) + measure(labels[i - 1]!.text)) / 2 + 4), 'no two labels overlap');
});

test('a right-to-left draw mirrors every x and swaps text anchors, and the layout stays left to right', () => {
  const rows = [{ v: 1 }, { v: 2 }];
  const p = prepare([bar<{ v: number }>({ value: 'v' })], rows, {}, number, DEFAULT_PLOT_MESSAGES);
  const ltr = drawPlot(p, size);
  const rtl = drawPlot(p, { ...size, rtl: true });
  assert.deepEqual(rtl.marks, mirror(ltr.marks, 400));
  assert.deepEqual(rtl.layout.area, ltr.layout.area);
  const yLabel = rtl.marks.find((m): m is Mark & { kind: 'text' } => m.kind === 'text' && m.text === '0');
  assert.equal(yLabel?.anchor, 'start', 'y labels sit right of the mirrored axis');
  assert.deepEqual(mirrorPath(['M', 10, 20, 'C', 1, 2, 3, 4, 5, 6, 'Z'], 100), ['M', 90, 20, 'C', 99, 2, 97, 4, 95, 6, 'Z']);
});

test('a band y label wider than its axis keeps its first letters and an ellipsis, and one that cannot keep a letter is left out', () => {
  const rows = [{ team: 'Ops', v: 1 }, { team: '2nd team, east', v: 2 }];
  const p = prepare([bar<{ team: string; v: number }>({ value: 'v' })], rows, { x: [{ scale: 'linear' }], y: [{ scale: 'band', field: 'team' }] }, number, DEFAULT_PLOT_MESSAGES);
  const texts = (d: { marks: readonly Mark[] }): string[] => d.marks.flatMap((m) => (m.kind === 'text' ? [m.text] : []));
  // 48 px axis less the 6 px tick and gap leaves 42 px, seven 6 px letters.
  assert.deepEqual(texts(drawPlot(p, size)).slice(-2), ['Ops', '2nd te…'], 'the label fits 42 px with its start kept');
  const narrow = prepare([bar<{ team: string; v: number }>({ value: 'v' })], rows, { x: [{ scale: 'linear' }], y: [{ scale: 'band', field: 'team', size: 10 }] }, number, DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(texts(drawPlot(narrow, size)).filter((t) => /[a-z]/i.test(t)), [], 'a 4 px room holds no letter and an ellipsis');
});

test('the overlay draws last in layout px and empty data draws nothing', () => {
  const p = prepare([bar<{ v: number }>({ value: 'v' })], [{ v: 3 }], {}, number, DEFAULT_PLOT_MESSAGES);
  const d = drawPlot(p, { ...size, overlay: (l) => [{ kind: 'line', x1: l.area.x, x2: l.area.x + l.area.width, y1: l.y()(2), y2: l.y()(2), stroke: 'red' }] });
  assert.deepEqual(d.marks.at(-1), { kind: 'line', x1: d.layout.area.x, x2: 392, y1: d.layout.y()(2), y2: d.layout.y()(2), stroke: 'red' });
  const empty = drawPlot(prepare([bar<{ v: number }>({ value: 'v' })], [{ v: null as unknown as number }], {}, number, DEFAULT_PLOT_MESSAGES), size);
  assert.equal(empty.empty, true);
  assert.deepEqual(empty.marks, []);
  assert.deepEqual(tablesOf(empty.shown, 'Chart', DEFAULT_PLOT_MESSAGES), []);
});

test('a series of several values a category heads each wide table column with its part', () => {
  const axis = { id: 'x', categories: ['a', 'b'], text: String } as never;
  const two = { length: 1, head: ['Low', 'High'], label: () => 'b', text: () => ['1', '4'], category: () => 1 } as never;
  const one = { length: 1, head: ['Mean'], label: () => 'a', text: () => ['2'], category: () => 0 } as never;
  const [table] = tablesOf([{ id: 'r', label: 'Range', points: two, axis }, { id: 'm', label: 'Mean', points: one, axis }], 'Spread', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(table?.rows.head, ['Category', 'Range: Low', 'Range: High', 'Mean']);
  assert.deepEqual([table?.rows.row(0), table?.rows.row(1)], [
    ['a', 'No value', 'No value', '2'],
    ['b', '1', '4', 'No value'],
  ], 'a missing value is one No value per column');
  const matrix = { caption: 'Grid', rows: { head: ['', 'a'], length: 1, row: () => ['r', '1'] }, values: () => ['r', 1] };
  const tables = tablesOf([{ id: 'r', label: 'Range', points: two, axis, tables: () => [matrix, matrix] }, { id: 'm', label: 'Mean', points: one, axis }], 'Spread', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(tables.map((t) => t.caption), ['Grid', 'Grid', 'Mean'], 'a kind\'s own tables replace its table and end the wide table');
});

test('the keyboard steps in a series, crosses series at the same category, and stays at the edges', () => {
  const points = (cats: number[]) => ({ length: cats.length, category: (i: number) => cats[i]! }) as never;
  const lists = [points([0, 1, 2]), points([]), points([1, 2])];
  assert.deepEqual(moveAt('ArrowRight', null, lists), { series: 0, index: 0 }, 'a forward key starts at the first point');
  assert.deepEqual(moveAt('ArrowLeft', null, lists), { series: 2, index: 1 }, 'a backward key starts at the last');
  assert.deepEqual(moveAt('ArrowRight', { series: 0, index: 2 }, lists), { series: 0, index: 2 });
  assert.deepEqual(moveAt('ArrowDown', { series: 0, index: 2 }, lists), { series: 2, index: 1 }, 'skips the empty series, lands on category 2');
  assert.deepEqual(moveAt('ArrowUp', { series: 2, index: 0 }, lists), { series: 0, index: 1 });
  assert.deepEqual(moveAt('ArrowUp', { series: 0, index: 1 }, lists), { series: 0, index: 1 });
  assert.deepEqual(moveAt('End', { series: 0, index: 0 }, lists), { series: 0, index: 2 });
  assert.equal(moveAt('Enter', { series: 0, index: 0 }, lists), undefined);
  const before = [{ id: 'a', points: { length: 3, key: (i: number) => [0, 1, 2][i]! } }, { id: 'b', points: { length: 1, key: () => 5 } }] as never;
  const now = [{ id: 'b', points: { length: 2, key: (i: number) => [3, 6][i]! } }] as never;
  assert.deepEqual(keepAt({ series: 1, index: 0 }, before, now), { series: 0, index: 1 }, 'the same series by id, the first point at or after the key');
  assert.equal(keepAt({ series: 0, index: 0 }, before, now), null, 'a removed series drops the cursor');
});

test('PageDown and PageUp move a tenth of the series\' points, at least one, and Ctrl+Home and Ctrl+End go to the plot\'s ends', () => {
  const points = (n: number) => ({ length: n, category: (i: number) => i }) as never;
  const lists = [points(3), points(25), points(0)];
  assert.deepEqual(moveAt('PageDown', { series: 0, index: 0 }, lists), { series: 0, index: 1 }, 'three points: a step of one');
  assert.deepEqual(moveAt('PageDown', { series: 1, index: 3 }, lists), { series: 1, index: 5 }, '25 points: a step of two');
  assert.deepEqual(moveAt('PageDown', { series: 1, index: 24 }, lists), { series: 1, index: 24 }, 'stays at the end');
  assert.deepEqual(moveAt('PageUp', { series: 1, index: 1 }, lists), { series: 1, index: 0 }, 'stops at the start');
  assert.deepEqual(moveAt('PageUp', null, lists), { series: 1, index: 24 }, 'a backward key from no point goes to the last');
  assert.deepEqual(moveAt('Ctrl+End', { series: 0, index: 1 }, lists), { series: 1, index: 24 }, 'the last series with points, its last point');
  assert.deepEqual(moveAt('Ctrl+Home', { series: 1, index: 9 }, lists), { series: 0, index: 0 });
});

test('ArrowDown from a point without a category goes to the next series\' point nearest in x', () => {
  const at = (...xs: number[]) => ({ length: xs.length, box: (i: number) => ({ x: xs[i]! - 2, y: 0, width: 4, height: 4 }) }) as never;
  const lists = [at(10, 50, 90), at(95, 12, 48, Number.NaN)];
  assert.deepEqual(moveAt('ArrowDown', { series: 0, index: 1 }, lists), { series: 1, index: 2 }, 'x 50 lands on x 48, not on the same index');
  assert.deepEqual(moveAt('ArrowUp', { series: 1, index: 0 }, lists), { series: 0, index: 2 }, 'x 95 lands on x 90');
});

test('the cursor keeps a point by its text key after a redraw reorders the points', () => {
  const tree = (...ids: string[]) => ({ length: ids.length, key: (i: number) => ids[i]! });
  const before = [{ id: 't', points: tree('root', 'big', 'small') }] as never;
  const now = [{ id: 't', points: tree('root', 'small', 'big') }] as never;
  assert.deepEqual(keepAt({ series: 0, index: 2 }, before, now), { series: 0, index: 1 }, 'the node moved up in the preorder; the cursor moved with it');
  assert.deepEqual(keepAt({ series: 0, index: 1 }, [{ id: 't', points: tree('root', 'gone') }] as never, now), { series: 0, index: 2 }, 'a removed node leaves the cursor at the last point');
});

test('shapes are M, L, C, and Z only: arcs stay on their circle, slices close, markers fill their size', () => {
  // Every point of each cubic, sampled, against the radius.
  const along = (d: readonly (number | string)[], cx: number, cy: number): number[] => {
    const out: number[] = [];
    let at: [number, number] = [0, 0];
    for (let i = 0; i < d.length; ) {
      const c = d[i];
      const n = d.slice(i + 1, i + 7) as number[];
      if (c === 'C') {
        for (let t = 0; t <= 1; t += 0.125) {
          const u = 1 - t;
          const x = u ** 3 * at[0] + 3 * u * u * t * n[0]! + 3 * u * t * t * n[2]! + t ** 3 * n[4]!;
          const y = u ** 3 * at[1] + 3 * u * u * t * n[1]! + 3 * u * t * t * n[3]! + t ** 3 * n[5]!;
          out.push(Math.hypot(x - cx, y - cy));
        }
        at = [n[4]!, n[5]!];
        i += 7;
      } else if (c === 'M' || c === 'L') {
        at = [n[0]!, n[1]!];
        i += 3;
      } else i += 1;
    }
    return out;
  };
  const quarter = arc(50, 50, 40, 0, 90);
  assert.deepEqual(quarter.filter((v) => typeof v === 'string'), ['M', 'C'], 'a quarter turn is one C');
  assert.deepEqual([quarter[1], quarter[2]], [50, 10], '0 degrees is 12 o\'clock');
  assert.ok(Math.abs((quarter.at(-2) as number) - 90) < 1e-9 && Math.abs((quarter.at(-1) as number) - 50) < 1e-9, '90 degrees is 3 o\'clock, clockwise');
  assert.ok(along(arc(0, 0, 100, -30, 250), 0, 0).every((r) => Math.abs(r - 100) < 0.03), 'within 0.03 px of a 100 px circle');
  const donut = sector(0, 0, 20, 40, 0, 120);
  assert.deepEqual(donut.filter((v) => typeof v === 'string'), ['M', 'C', 'C', 'L', 'C', 'C', 'Z'], 'outer arc, line in, inner arc back');
  assert.deepEqual(sector(0, 0, 0, 40, 0, 45).filter((v) => typeof v === 'string'), ['M', 'C', 'L', 'Z'], 'a pie slice meets at the center');
  assert.deepEqual(roundedRect(0, 0, 10, 20, 0).filter((v) => typeof v === 'number'), [0, 0, 10, 0, 10, 0, 10, 0, 10, 0, 10, 20, 10, 20, 10, 20, 10, 20, 0, 20, 0, 20, 0, 20, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0], 'radius 0 is the rectangle');
  const top = roundedRect(0, 0, 10, 20, 50, [true, true, false, false]);
  const text = top.join(' ');
  assert.ok(text.startsWith('M 5 0 L 5 0'), 'the radius stops at half the shorter side');
  assert.ok(text.includes('L 10 20') && text.includes('L 0 20'), 'the bottom corners stay square');
  for (const shape of ['circle', 'square', 'diamond', 'triangle', 'cross', 'star'] as const) {
    const xs = marker(shape, 10, 10, 8).filter((v, i, d) => typeof v === 'number' && typeof d[i - 1] === 'string');
    assert.ok(xs.every((x) => (x as number) >= 6 - 1e-9 && (x as number) <= 14 + 1e-9), `${shape} inside its 8 px box`);
  }
});

test('a time axis gives kinds each row\'s wall time and draws day ticks with a month row under them', () => {
  // A kind that draws a rule at each row's time on its x axis.
  const stamp: Kind<SeriesOptions, { readonly walls: number[]; readonly x: string }> = {
    name: 'stamp',
    coords: 'cartesian',
    hit: 'x',
    prepare: (specs, rows, ctx) => specs.map(() => {
      const x = ctx.axis('x', undefined);
      return { walls: rows.flatMap((_, i) => x.time(i) ?? []), x: x.id };
    }),
    extent: () => null,
    draw: (s, f) => {
      const xs = f.x(s.x);
      return xs.type === 'time' ? s.walls.map((w) => ({ kind: 'line', x1: xs.map(w as never), x2: xs.map(w as never), y1: 0, y2: 10 })) : [];
    },
    labels: () => [],
    points: (s) => ({ length: s.walls.length, head: [], label: String, values: () => [], text: () => [], say: String, box: () => ({ x: 0, y: 0, width: 0, height: 0 }) }),
    legend: () => [],
    describe: () => '',
  };
  const rows = [{ on: '2026-03-02' }, { on: '2026-03-04' }, { on: null }];
  const axes = { x: [timeAxis({ time: keyField<(typeof rows)[number]>('on', isoDate), zone: 'UTC', label: 'Day' })] as never };
  const p = prepare([series(stamp, {})], rows, axes, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES);
  const d = drawPlot(p, size);
  assert.equal(d.layout.area.height, 200 - 8 - (42 + 16), 'two label rows and a title under the area');
  const rules = d.marks.flatMap((m) => (m.kind === 'line' && m.y2 === 10 ? [m.x1] : []));
  const day = Date.UTC(2026, 2, 2);
  assert.deepEqual(rules, [d.layout.x()(day), d.layout.x()(day + 2 * 86_400_000)], 'a rule per row with a time');
  assert.deepEqual([d.layout.x()(day), d.layout.x()(day + 3 * 86_400_000)], [d.layout.area.x, d.layout.area.x + d.layout.area.width], 'whole days from the first value to the last');
  const texts = d.marks.flatMap((m) => (m.kind === 'text' ? [m.text] : []));
  assert.deepEqual(texts, ['2', '3', '4', 'March 2026', 'Day']);
  assert.throws(() => prepare([series(stamp, {})], rows, { y: axes.x }, number, DEFAULT_PLOT_MESSAGES), /time axis y goes in the x list/);
  assert.throws(() => prepare([series(stamp, {})], rows, { x: [timeAxis({ time: keyField('on', isoDate), weekStart: 7 })] as never }, number, DEFAULT_PLOT_MESSAGES), /weekStart must be 0..6/);
});
