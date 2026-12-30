// The worked example of the README's "adding a kind" section, kept here so it compiles and runs. The README shows it as
// src/kinds/dot.ts and src/kinds/dot-messages.ts, importing '../plot/draw.ts'.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { numberOf, numeric, numericScale, read, series, type AxisInfo, type CartesianOptions, type Field, type Frame, type Kind, type Series, type Spec } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES, type PlotMessages } from '../../src/plot/messages.ts';

// --- src/kinds/dot-messages.ts
interface DotMessages {
  describe(series: string, count: number): string;
}
const DEFAULT_DOT_MESSAGES: DotMessages = { describe: (series, count) => `${series}: ${count} dots` };

// --- src/kinds/dot.ts
interface DotOptions<R> extends CartesianOptions {
  readonly value: Field<R, number>;
  readonly messages?: Partial<DotMessages>;
}

interface DotSeries {
  readonly spec: Spec<DotOptions<unknown>>;
  readonly x: AxisInfo;
  readonly y: AxisInfo;
  /** Each point's category index and value, in category order. */
  readonly at: readonly number[];
  readonly values: readonly number[];
  readonly messages: DotMessages;
  readonly plot: PlotMessages;
}

const R = 4;

/** Point `i`'s center in px. */
function centers(s: DotSeries, f: Frame): (i: number) => [number, number] {
  const [xs, ys] = [f.x(s.x.id), f.y(s.y.id)];
  if (xs.type !== 'band' || !numericScale(ys)) throw new TypeError('dot axes changed after prepare');
  return (i) => [xs.map(s.x.categories[s.at[i]!]!)! + xs.bandwidth / 2, ys.map(s.values[i]!)];
}

const DOT: Kind<DotOptions<unknown>, DotSeries> = {
  name: 'dot',
  coords: 'cartesian',
  hit: 'nearest',
  prepare: (specs, rows, ctx) =>
    specs.map((spec) => {
      const x = ctx.axis('x', spec.options.x);
      const y = ctx.axis('y', spec.options.y);
      if (x.scale !== 'band' || !numeric(y.scale)) throw new RangeError(`dot ${spec.id} needs a band x axis and a number y axis`);
      const points = rows.flatMap((row, i) => {
        const v = numberOf(read(spec.options.value, row, i));
        return v === null || x.category(i) < 0 ? [] : [[x.category(i), v] as const];
      });
      points.sort((a, b) => a[0] - b[0]);
      return { spec, x, y, at: points.map((p) => p[0]), values: points.map((p) => p[1]), messages: { ...DEFAULT_DOT_MESSAGES, ...spec.options.messages }, plot: ctx.messages };
    }),
  extent: (s, dir) => (dir === 'y' && s.values.length > 0 ? { min: Math.min(...s.values), max: Math.max(...s.values) } : null),
  draw: (s, f) => {
    const at = centers(s, f);
    return s.values.map((_, i) => ({ kind: 'circle', cx: at(i)[0], cy: at(i)[1], r: R, fill: s.spec.color, item: { series: s.spec.slot, index: i } }));
  },
  labels: () => [],
  points: (s, f) => {
    const at = centers(s, f);
    const label = (i: number): string => s.x.text(s.x.categories[s.at[i]!]!);
    const text = (i: number): string[] => [s.spec.format(s.values[i]!)];
    return {
      length: s.values.length,
      head: [s.spec.label],
      label,
      values: (i) => [s.values[i]!],
      text,
      say: (i) => s.plot.point(s.spec.label, label(i), text(i)),
      box: (i) => ({ x: at(i)[0] - R, y: at(i)[1] - R, width: 2 * R, height: 2 * R }),
      category: (i) => s.at[i]!,
      key: (i) => s.at[i]!,
    };
  },
  legend: (s) => [{ text: s.spec.label, fill: s.spec.color }],
  describe: (s) => s.messages.describe(s.spec.label, s.values.length),
};

/** A dot per category at its value. */
const dot = <R>(options: DotOptions<R>): Series<R> => series(DOT, options as DotOptions<unknown>);
// ---

test('the README example kind draws a dot per category through the container', () => {
  const rows = [
    { day: 'Mon', open: 3 },
    { day: 'Tue', open: null },
    { day: 'Wed', open: 7 },
  ];
  const p = prepare([dot({ value: 'open', label: 'Open' })], rows, { x: [{ field: 'day' }] }, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES);
  const d = drawPlot(p, { width: 300, height: 200, rtl: false, measure: (t) => t.length * 6 });
  const circles = d.marks.flatMap((m) => (m.kind === 'circle' ? [[m.cx, m.cy]] : []));
  assert.deepEqual(circles, [
    [d.layout.x()('Mon'), d.layout.y()(3)],
    [d.layout.x()('Wed'), d.layout.y()(7)],
  ]);
  const [s] = d.shown;
  assert.equal(s!.points.say(1), 'Wed, Open: 7');
  assert.equal(s!.entry.kind.describe(s!.entry.state), 'Open: 2 dots');
});
