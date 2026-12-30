import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bar } from '../../src/kinds/bar.ts';
import { radar, type RadarOptions } from '../../src/kinds/radar.ts';
import { RULE } from '../../src/plot/axes.ts';
import type { Mark, PathData, Series } from '../../src/plot/draw.ts';
import { drawPlot, prepare, type PlotAxes } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { moveAt, tablesOf } from '../../src/plot/points.ts';
import { polarHit } from '../../src/plot/polar.ts';
import { polar } from '../../src/plot/shape.ts';

interface Row {
  readonly metric: string;
  readonly a: number | null;
  readonly b: number | null;
  readonly lo?: number;
  readonly hi?: number;
}
// Four metrics on a whole-turn point axis: A at 0 degrees, B at 90, C at 180, D at 270.
const rows: Row[] = [
  { metric: 'A', a: 50, b: 37, hi: 100 },
  { metric: 'B', a: 3, b: 5, lo: 1, hi: 5 },
  { metric: 'C', a: 30, b: null, hi: 40 },
  { metric: 'D', a: -2, b: 8, lo: -4, hi: 12 },
];
// 400 x 400 with one-letter labels: the outer radius is 200 - 24 = 176 around (200, 200). Five radius ticks over the
// domain 0 to 1 put rings every 35.2 px.
const size = { width: 400, height: 400, rtl: false, measure: (t: string) => t.length * 6 };
const [CX, CY, OUTER] = [200, 200, 176];
const axes: PlotAxes<Row> = { rotation: [{ field: 'metric', scale: 'point' }], radius: [{ tickCount: 5 }] };
const number = new Intl.NumberFormat('en-US');
const draw = (list: RadarOptions<Row>[], ax: PlotAxes<Row> = axes, r: readonly Row[] = rows, rtl = false) =>
  drawPlot(prepare(list.map((o) => radar<Row>(o)) as readonly Series<never>[], r, ax as unknown as PlotAxes<never>, number, DEFAULT_PLOT_MESSAGES), { ...size, rtl });
const at = (share: number, angle: number): [number, number] => polar(CX, CY, share * OUTER, angle);
const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) <= eps;
const pairs = (d: PathData): [number, number][] => {
  const nums = d.filter((v): v is number => typeof v === 'number');
  return Array.from({ length: nums.length / 2 }, (_, i) => [nums[2 * i]!, nums[2 * i + 1]!]);
};
const outlines = (marks: readonly Mark[]) => marks.flatMap((m) => (m.kind === 'path' && m.strokeWidth === 2 ? [m] : []));
const assertAt = (got: [number, number], want: [number, number], what: string): void => assert.ok(near(got[0], want[0]) && near(got[1], want[1]), `${what}: ${got} is ${want}`);

test('each metric scales to its own min and max', () => {
  const [line] = outlines(draw([{ value: 'a', min: 'lo', max: 'hi' }]).marks);
  // A 50 of 0..100, B 3 of 1..5, C 30 of 0..40, D -2 of -4..12.
  const want = [0.5, 0.5, 0.75, 2 / 16];
  assert.deepEqual(line!.d.filter((v) => typeof v === 'string'), ['M', 'L', 'L', 'L', 'Z']);
  pairs(line!.d).forEach((p, i) => assertAt(p, at(want[i]!, 90 * i), `metric ${i}`));

  // Without a range each metric runs from 0 (or its lowest value below 0) to its highest value of every series, made round.
  const both = outlines(draw([{ value: 'a' }, { value: 'b' }]).marks);
  // A: 0..50, B: 0..5, C: 0..30, D: -2..8, each already round for five intervals.
  pairs(both[0]!.d).forEach((p, i) => assertAt(p, at([1, 3 / 5, 1, 0][i]!, 90 * i), `a ${i}`));
  pairs(both[1]!.d).forEach((p, i) => assertAt(p, at([37 / 50, 1, 1][i]!, [0, 90, 270][i]!), `b ${i}: C has no value and is skipped`));
  const round = outlines(draw([{ value: 'a' }], axes, [{ metric: 'A', a: 52, b: null }, { metric: 'B', a: 7, b: null }]).marks);
  pairs(round[0]!.d).forEach((p, i) => assertAt(p, at([52 / 60, 7 / 8][i]!, 180 * i), `a highest value ${i} rounds up to 60 and 8`));

  // Series on one rotation axis share each range: the lowest min and the highest max any of them gives.
  const shared = outlines(draw([{ value: 'a', max: 80 }, { value: 'b', max: 100, min: -10 }]).marks);
  assertAt(pairs(shared[0]!.d)[0]!, at(60 / 110, 0), 'A of a: 50 on -10..100');
  // A value outside its range sits at the nearer end.
  const clamped = outlines(draw([{ value: 'a', min: 0, max: 20 }]).marks);
  assertAt(pairs(clamped[0]!.d)[0]!, at(1, 0), 'A 50 above 20 sits on the outer circle');
  assertAt(pairs(clamped[0]!.d)[3]!, at(0, 270), 'D -2 below 0 sits at the center');
});

test('a sharp grid draws polygons at the radius ticks', () => {
  const d = draw([{ value: 'a', min: 'lo', max: 'hi' }], { ...axes, radius: [{ tickCount: 5, grid: 'polygon' }] });
  const rings = d.marks.flatMap((m) => (m.kind === 'path' && m.stroke === RULE ? [m.d] : []));
  assert.equal(rings.length, 5);
  rings.forEach((p, k) => {
    assert.deepEqual(p.filter((v) => typeof v === 'string'), ['M', 'L', 'L', 'L', 'Z'], `ring ${k} is a polygon through the metrics`);
    pairs(p).forEach((q, i) => assertAt(q, at(0.2 * (k + 1), 90 * i), `ring ${k} vertex ${i}`));
  });
  // A and B are at half their range: on the polygon between rings 2 and 3, at the spoke.
  const [line] = outlines(d.marks);
  assert.ok(near(Math.hypot(pairs(line!.d)[0]![0] - CX, pairs(line!.d)[0]![1] - CY), 0.5 * OUTER));
  const round = draw([{ value: 'a' }], { ...axes, radius: [{ tickCount: 5, grid: 'circle' }] });
  assert.ok(round.marks.filter((m) => m.kind === 'path' && m.stroke === RULE).every((m) => m.kind === 'path' && m.d.includes('C')), 'a circle grid draws arcs');
});

test('fills sit under every outline, and marks follow the series shape', () => {
  const d = draw([{ value: 'a', fill: true, min: 'lo', max: 'hi' }, { value: 'b', fill: true, marks: false, min: 'lo', max: 'hi' }]);
  const series = d.marks.filter((m) => m.kind === 'path' && (m.opacity !== undefined || m.strokeWidth === 2 || m.item));
  const kinds = series.map((m) => (m.kind === 'path' && m.opacity !== undefined ? 'fill' : m.item ? 'mark' : 'outline'));
  assert.deepEqual(kinds, ['fill', 'fill', 'outline', 'mark', 'mark', 'mark', 'mark', 'outline'], 'both fills, then a outline and marks, then b outline without marks');
  assert.deepEqual(series.slice(3, 7).map((m) => m.item), [0, 1, 2, 3].map((index) => ({ series: 0, index })));
  const fill = series[0]!;
  const color = d.shown[0]!.entry.kind.legend(d.shown[0]!.entry.state)[0]!.fill;
  assert.ok(fill.kind === 'path' && fill.opacity === 0.2 && fill.fill === color && series[2]!.kind === 'path' && series[2]!.stroke === color, 'the fill is the series color, see-through');
  // A series with one value draws its mark even without marks.
  const lone = draw([{ value: 'b', marks: false }], axes, [{ metric: 'A', a: null, b: 4 }]);
  assert.deepEqual(lone.marks.filter((m) => m.item).map((m) => m.item), [{ series: 0, index: 0 }]);
  assert.equal(outlines(lone.marks).length, 0);
});

test('points, the wide table, the keyboard path, and the name are the drawn values', () => {
  const d = draw([{ value: 'a', label: 'Alpha', min: 'lo', max: 'hi' }, { value: 'b', label: 'Beta', min: 'lo', max: 'hi' }]);
  const [alpha, beta] = d.shown.map((s) => s.points);
  assert.deepEqual([alpha!.length, beta!.length], [4, 3]);
  assert.deepEqual(Array.from({ length: 3 }, (_, i) => [beta!.label(i), beta!.category!(i), beta!.text(i)[0]]), [['A', 0, '37'], ['B', 1, '5'], ['D', 3, '8']]);
  assert.equal(alpha!.say(1), 'B, Alpha: 3');
  const [table] = tablesOf(d.shown, 'Chart', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(table!.rows.head, ['Category', 'Alpha', 'Beta']);
  assert.deepEqual(Array.from({ length: table!.rows.length }, (_, i) => table!.rows.row(i)), [['A', '50', '37'], ['B', '3', '5'], ['C', '30', 'No value'], ['D', '-2', '8']]);
  // Left and right step through the metrics, down goes to the other series at the nearest metric.
  const lists = d.shown.map((s) => s.points);
  let cursor = moveAt('ArrowRight', null, lists)!;
  const path = [cursor];
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'End', 'ArrowUp']) path.push((cursor = moveAt(key, cursor, lists)!));
  assert.deepEqual(path.map((c) => lists[c.series]!.say(c.index)), ['A, Alpha: 50', 'B, Alpha: 3', 'C, Alpha: 30', 'B, Beta: 5', 'D, Beta: 8', 'D, Alpha: -2']);
  const name = d.shown.map((s) => s.entry.kind.describe(s.entry.state));
  assert.deepEqual(name, ['Alpha: 4 metrics, highest C at 30 of 40', 'Beta: 3 metrics, highest B at 5 of 5']);
  assert.deepEqual(d.shown.map((s) => s.entry.kind.legend(s.entry.state).map((e) => e.text)), [['Alpha'], ['Beta']]);
});

test('the axis highlight slot: a metric points of every series sit on its spoke', () => {
  const d = draw([{ value: 'a', min: 'lo', max: 'hi' }, { value: 'b', min: 'lo', max: 'hi' }]);
  for (const [c, metric] of ['A', 'B', 'C', 'D'].entries()) {
    const angle = d.layout.rotation()(metric);
    assert.equal(angle, 90 * c);
    for (const s of d.shown) {
      const i = Array.from({ length: s.points.length }, (_, k) => k).find((k) => s.points.category!(k) === c);
      if (i === undefined) continue;
      const b = s.points.box(i);
      const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
      assert.ok(near(((Math.atan2(x - CX, CY - y) * 180) / Math.PI + 360) % 360, angle) || near(Math.hypot(x - CX, y - CY), 0), `${s.id} ${metric} on its spoke`);
    }
  }
  assert.deepEqual(polarHit(d, ...at(0.5, 5)), { series: 0, index: 0 }, 'a pointer near A at half its range finds Alpha A');
});

test('ticks write each metric range at the radius ticks along its spoke', () => {
  const d = draw([{ value: 'a', min: 'lo', max: 'hi', ticks: true }, { value: 'b', ticks: true }], { ...axes, radius: [{ tickCount: 2, position: 'none' }] });
  // Ticks at 0.5 and 1. The center tick is not written, nor the outer one, where each spoke's metric label sits. Labels sit
  // on each spoke's counter-clockwise side: right of C (start), below D (middle). A's 50 and B's 3 would sit on Alpha's
  // marks at half their range, so they are left out.
  const texts = d.marks.flatMap((m) => (m.kind === 'text' && m.size === 10 ? [m] : []));
  assert.deepEqual(texts.map((t) => t.text), ['20', '4'], 'once per metric, by the first series that sets ticks');
  const [c20, d4] = texts;
  assert.deepEqual([c20!.anchor, c20!.x, c20!.y, c20!.halo], ['start', CX + 4, CY + 0.5 * OUTER, true]);
  assert.ok(d4!.anchor === 'middle' && near(d4!.x, CX - 0.5 * OUTER) && near(d4!.y, CY + 10), 'D writes below its spoke');
  const marks = d.marks.flatMap((m) => (m.kind === 'path' && m.fill?.includes('surface') ? [pairs(m.d)] : []));
  assert.ok(marks.length > 0);
  for (const t of texts) {
    const w = t.text.length * 6;
    const xs = t.anchor === 'end' ? [t.x - w, t.x] : t.anchor === 'start' ? [t.x, t.x + w] : [t.x - w / 2, t.x + w / 2];
    const far = Math.max(...xs.flatMap((x) => [t.y - 6, t.y + 6].map((y) => Math.hypot(x - CX, y - CY))));
    assert.ok(far <= OUTER + 1e-6, `${t.text} stays inside the outer circle (${far})`);
    for (const m of marks) {
      const [mx, my] = [m.map(([x]) => x), m.map(([, y]) => y)];
      const apart = xs[1]! <= Math.min(...mx) || xs[0]! >= Math.max(...mx) || t.y + 6 <= Math.min(...my) || t.y - 6 >= Math.max(...my);
      assert.ok(apart, `${t.text} stays off the marks`);
    }
  }
  assert.equal(draw([{ value: 'a' }]).marks.filter((m) => m.kind === 'text' && m.size === 10).length, 0, 'no ticks by default');
});

test('rtl mirrors every vertex', () => {
  const [l, r] = [false, true].map((rtl) => outlines(draw([{ value: 'a', min: 'lo', max: 'hi' }], axes, rows, rtl).marks)[0]!) as [Mark & { kind: 'path' }, Mark & { kind: 'path' }];
  pairs(r.d).forEach(([x, y], i) => assertAt([x, y], [size.width - pairs(l.d)[i]![0], pairs(l.d)[i]![1]], `vertex ${i}`));
});

test('radar options a plot cannot draw throw before drawing', () => {
  const bad = (list: RadarOptions<Row>[], ax: PlotAxes<Row> = axes, r: readonly Row[] = rows) => () => draw(list, ax, r);
  assert.throws(bad([{ value: 'a' }], { rotation: [{ field: 'metric', scale: 'linear' }] }), /radar radar-1 needs a band or point rotation axis/);
  assert.throws(bad([{ value: 'a' }], { rotation: [{ field: 'metric' }], radius: [{ scale: 'band' }] }), /radar radar-1 needs a number radius axis/);
  assert.throws(bad([{ value: 'a' }], axes, [...rows, { metric: 'A', a: 1, b: 1 }]), /radar radar-1 has two rows for metric A/);
  assert.throws(bad([{ value: 'a', min: 10, max: 5 }]), /radar metric A has min 10 above max 5/);
  assert.throws(bad([{ value: 'a', max: -5 }]), /radar metric A has min 0 above max -5/);
  assert.throws(bad([{ value: 'a', max: Number.NaN }]), /radar radar-1 max is not finite/);
  assert.throws(() => prepare([radar({ value: 'a' }), bar({ value: 'a' })] as readonly Series<never>[], rows, {}, number, DEFAULT_PLOT_MESSAGES), /polar and cartesian/);
});
