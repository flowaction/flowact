import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bar } from '../../src/kinds/bar.ts';
import { gauge, type GaugeOptions } from '../../src/kinds/gauge.ts';
import type { PathData, PlotText } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';
import { polar, roundedSector } from '../../src/plot/shape.ts';

const number = new Intl.NumberFormat('en-US');
const size = { width: 400, height: 200, rtl: false, measure: (t: string, px = 11) => t.length * px * 0.6 };
const draw = (o: GaugeOptions, s = size) => drawPlot(prepare([gauge(o)], [], {}, number, DEFAULT_PLOT_MESSAGES), s);
const paths = (d: ReturnType<typeof draw>): PathData[] => d.marks.flatMap((m) => (m.kind === 'path' ? [m.d] : []));
/** The points `d` passes through: each command's last pair. Control points of a curve lie off the circle. */
const pointsOf = (d: PathData): [number, number][] => {
  const out: [number, number][] = [];
  let n: number[] = [];
  for (const v of [...d, 'M']) {
    if (typeof v === 'number') n.push(v);
    else {
      if (n.length >= 2) out.push([n.at(-2)!, n.at(-1)!]);
      n = [];
    }
  }
  return out;
};
const near = (a: readonly number[], b: readonly number[], msg: string, eps = 1e-6): void =>
  assert.ok(a.length === b.length && a.every((v, i) => Math.abs(v - b[i]!) <= eps), `${msg}: ${a} vs ${b}`);

// A half gauge in 400 x 200: its box is 2 radii wide and 1 high, so the radius is (200 - 2 x 4 px pad) and the center sits on the bottom pad.
const HALF = { cx: 200, cy: 196, outer: 192, inner: 192 * 0.8 };

test('the value arc ends at the value angle', () => {
  const d = draw({ value: 25, startAngle: -90, endAngle: 90, label: 'Score' });
  const [track, value] = paths(d);
  assert.ok(track && value, 'a track and a value arc');
  // A sector: M at the outer start, C to the outer end, L to the inner end, C back, Z.
  near(value.slice(1, 3) as number[], polar(HALF.cx, HALF.cy, HALF.outer, -90), 'the arc starts at the start angle');
  const at = value.indexOf('L');
  near(value.slice(at - 2, at) as number[], polar(HALF.cx, HALF.cy, HALF.outer, -45), 'the outer edge ends at 25% of 180 degrees');
  near(value.slice(at + 1, at + 3) as number[], polar(HALF.cx, HALF.cy, HALF.inner, -45), 'the inner edge starts there');
  const t = track.indexOf('L');
  near(track.slice(t - 2, t) as number[], polar(HALF.cx, HALF.cy, HALF.outer, 90), 'the track runs to the end angle');
  assert.deepEqual(d.marks.find((m) => m.kind === 'path' && m.item), { ...d.marks[1], item: { series: 0, index: 0 } }, 'the value arc is the point');
  const text = d.marks.find((m) => m.kind === 'text') as PlotText;
  assert.deepEqual([text.x, text.y], [HALF.cx, 200 - 4 - 28 / 2], 'the 28 px text rises from the bottom edge to stay inside the pad');
  for (const p of pointsOf(value)) assert.ok(Math.hypot(p[0] - HALF.cx, p[1] - HALF.cy) <= HALF.outer + 0.1, 'within the outer radius');
});

test('the value arc runs counterclockwise when the end angle is below the start', () => {
  const [, value] = paths(draw({ value: 50, startAngle: 90, endAngle: -90 }));
  const pts = pointsOf(value!);
  const has = (p: readonly number[]) => pts.some((q) => Math.hypot(q[0] - p[0]!, q[1] - p[1]!) < 1e-6);
  assert.ok(has(polar(HALF.cx, HALF.cy, HALF.outer, 90)) && has(polar(HALF.cx, HALF.cy, HALF.outer, 0)), 'from 3 o clock to 12 o clock');
  assert.ok(pts.every(([x, y]) => x >= HALF.cx - 1e-6 && y <= HALF.cy + 1e-6), 'only the quarter between them');
});

test('values outside min and max clamp and say so', () => {
  const read = (value: number) => {
    const d = draw({ value, min: 0, max: 100, startAngle: -90, endAngle: 90, label: 'Score' });
    const p = d.shown[0]!.points;
    const v = paths(d)[1];
    const at = v?.indexOf('L') ?? 0;
    return { values: p.values(0), text: p.text(0), say: p.say(0), end: v?.slice(at - 2, at) as number[], label: (d.marks.find((m) => m.kind === 'text') as PlotText).text };
  };
  const high = read(120);
  assert.deepEqual(high.values, [100, 0, 100], 'the meter value stays in the range');
  assert.deepEqual(high.text, ['120, above the maximum 100', '0', '100']);
  assert.equal(high.say, 'Score: 120, above the maximum 100, from 0 to 100');
  assert.equal(high.label, '120', 'the middle text keeps the value');
  near(high.end, polar(HALF.cx, HALF.cy, HALF.outer, 90), 'the arc stops at the end angle');
  const low = read(-5);
  assert.deepEqual(low.values, [0, 0, 100]);
  assert.equal(low.text[0], '-5, below the minimum 0');
  assert.equal(paths(draw({ value: -5 })).length, 1, 'at the minimum only the track is drawn');
  assert.equal(read(40).text[0], '40', 'a value in range says only the value');
});

test('the meter role carries the value', () => {
  const d = draw({ value: 72, min: 50, max: 90, label: 'Load' });
  assert.equal(d.shown[0]!.entry.kind.role, 'meter');
  const p = d.shown[0]!.points;
  assert.deepEqual([p.length, p.values(0), p.text(0)[0], p.label(0)], [1, [72, 50, 90], '72', 'Load'], 'values are now, min, max; the first text is the value text');
  assert.equal(d.shown[0]!.entry.kind.describe(d.shown[0]!.entry.state), 'Load: 72, from 50 to 90');
  assert.deepEqual(d.shown[0]!.entry.kind.legend(d.shown[0]!.entry.state), [], 'no legend');
  const [table] = tablesOf(d.shown, 'Server', DEFAULT_PLOT_MESSAGES);
  assert.equal(table?.caption, 'Load');
  assert.deepEqual(table?.rows.head, ['Measure', 'Load']);
  assert.deepEqual(Array.from({ length: table!.rows.length }, (_, i) => table!.rows.row(i)), [['Value', '72'], ['Minimum', '50'], ['Maximum', '90']]);
});

test('a null value draws an empty plot', () => {
  const d = draw({ value: null });
  assert.equal(d.empty, true);
  assert.deepEqual(d.marks, []);
  assert.deepEqual(tablesOf(d.shown, 'Server', DEFAULT_PLOT_MESSAGES), []);
  assert.equal(draw({ value: Number.NaN }).empty, true, 'NaN is no value');
});

test('a full circle fits the shorter side and centers the text in the hole', () => {
  const d = draw({ value: 30, format: (v) => `${v}%` });
  const [track] = paths(d);
  near(track!.slice(1, 3) as number[], [200, 4], 'the track starts at 12 o clock, the box 192 px across in the middle');
  const text = d.marks.find((m) => m.kind === 'text') as PlotText;
  assert.deepEqual([text.text, text.x, text.y, text.anchor, text.baseline, text.size], ['30%', 200, 100, 'middle', 'central', 28]);
});

test('radii take px or a share of the largest radius, and the text function', () => {
  const d = draw({ value: 10, innerRadius: 50, outerRadius: '50%', text: (v, min, max) => `${v} of ${min}-${max}` });
  const [track] = paths(d);
  assert.deepEqual(track, [], 'the inner radius is cut to the outer, leaving no ring');
  assert.equal((d.marks.find((m) => m.kind === 'text') as PlotText).text, '10 of 0-100');
  assert.equal(draw({ value: 1, text: () => '' }).marks.filter((m) => m.kind === 'text').length, 0, 'an empty text draws none');
  const fit = (t: string, s = size) => (draw({ value: 1, text: () => t }, s).marks.find((m) => m.kind === 'text') as PlotText).size;
  // The hole is 0.8 x 96 px in radius; text may take 1.6 of it, 122.88 px. 'abcdefgh' at 28 px is 134.4 px wide.
  near([fit('abcdefgh')!], [25.6], 'a wide text shrinks to the hole');
  assert.equal(fit('a long middle text', { ...size, width: 100, height: 100 }), 11, 'but not below 11 px');
});

test('rounded corners are tangent to the radial edges and the arcs', () => {
  const [cx, cy, r0, r1, rc] = [100, 100, 60, 90, 10];
  const d = roundedSector(cx, cy, r0, r1, 0, 90, rc);
  const pts = pointsOf(d);
  for (const [x, y] of pts) {
    const r = Math.hypot(x - cx, y - cy);
    assert.ok(r >= r0 - 0.01 && r <= r1 + 0.01, `point ${x},${y} in the ring`);
    assert.ok(x >= cx - 0.01 && y <= cy + 0.01, 'point in the quarter');
  }
  const has = (p: readonly number[]) => pts.some((q) => Math.abs(q[0] - p[0]!) < 1e-9 && Math.abs(q[1] - p[1]!) < 1e-9);
  assert.ok(has([cx, cy - Math.sqrt((r1 - rc) ** 2 - rc ** 2)]), 'outer corner meets the start edge');
  const d1 = (Math.asin(rc / (r1 - rc)) * 180) / Math.PI;
  assert.ok(pts.some((p) => Math.abs(p[0] - polar(cx, cy, r1, d1)[0]) < 1e-9 && Math.abs(p[1] - polar(cx, cy, r1, d1)[1]) < 1e-9), 'outer corner meets the outer arc');
  assert.equal(roundedSector(cx, cy, r0, r1, 0, 90, 0).filter((v) => v === 'C').length, 2, 'no corner draws only the two arcs');
  const big = pointsOf(roundedSector(cx, cy, r0, r1, 0, 90, 100));
  assert.ok(big.some((q) => Math.abs(q[0] - cx) < 1e-9 && Math.abs(q[1] - (cy - Math.sqrt((r1 - 15) ** 2 - 15 ** 2))) < 1e-9), 'the corner shrinks to half the thickness');
  for (const [x, y] of pointsOf(roundedSector(cx, cy, r0, r1, 0, 2, 15))) assert.ok(Math.atan2(x - cx, cy - y) * (180 / Math.PI) >= -0.01 && Math.atan2(x - cx, cy - y) * (180 / Math.PI) <= 2.01, 'a narrow span keeps its corners inside it');
  assert.ok(d.every((v) => typeof v === 'number' || ['M', 'L', 'C', 'Z'].includes(v)), 'only M, L, C, Z');
});

test('a gauge refuses options it cannot draw', () => {
  const bad = (o: Partial<GaugeOptions>) => assert.throws(() => draw({ value: 1, ...o }), RangeError, JSON.stringify(o));
  bad({ min: 10, max: 10 });
  bad({ max: Number.NaN });
  bad({ startAngle: 30, endAngle: 30 });
  bad({ startAngle: 0, endAngle: 400 });
  bad({ innerRadius: -1 });
  bad({ cornerRadius: 'ten' as `${number}%` });
  assert.throws(() => prepare([gauge({ value: 1 }), gauge({ value: 2 })], [], {}, number, DEFAULT_PLOT_MESSAGES), /one gauge/);
  assert.throws(() => prepare([gauge({ value: 1 }), bar({ value: 'v' })], [], {}, number, DEFAULT_PLOT_MESSAGES), RangeError);
});

test('rtl mirrors the arc direction', () => {
  const l = draw({ value: 25, startAngle: -90, endAngle: 90 });
  const r = draw({ value: 25, startAngle: -90, endAngle: 90 }, { ...size, rtl: true });
  const [lv, rv] = [paths(l)[1]!, paths(r)[1]!];
  const at = rv.indexOf('L');
  near(rv.slice(at - 2, at) as number[], [400 - polar(HALF.cx, HALF.cy, HALF.outer, -45)[0], polar(HALF.cx, HALF.cy, HALF.outer, -45)[1]], 'the value end mirrors to the right');
  assert.equal(lv.length, rv.length);
});
