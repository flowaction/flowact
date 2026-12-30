import assert from 'node:assert/strict';
import { test } from 'node:test';
import { funnel, type FunnelOptions } from '../../src/kinds/funnel.ts';
import { pie } from '../../src/kinds/pie.ts';
import type { PathData } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';

interface Row {
  readonly stage: string;
  readonly people: number | null;
}
const rows: Row[] = [
  { stage: 'Visit', people: 100 },
  { stage: 'Sign up', people: 60 },
  { stage: 'Trial', people: 30 },
  { stage: 'Buy', people: 10 },
];
// 400 x 200 less 4 px each side: sections run 192 px down and the widest is 392 px across, centered on x = 200.
const size = { width: 400, height: 200, rtl: false, measure: (t: string) => t.length * 6 };
const [CX, TOP, LONG, WIDE] = [200, 4, 192, 392];
const draw = (o: Partial<FunnelOptions<Row>> = {}, r: readonly Row[] = rows, s = size) =>
  drawPlot(prepare([funnel<Row>({ category: 'stage', value: 'people', label: 'People', labels: false, ...o })], r, {}, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES), s);
const paths = (d: ReturnType<typeof draw>) => d.marks.flatMap((m) => (m.kind === 'path' ? [m] : []));
const texts = (d: ReturnType<typeof draw>) => d.marks.flatMap((m) => (m.kind === 'text' ? [m] : []));
const round = (v: number): number => Math.round(v * 1e6) / 1e6;

/** A path's on-curve points with the command that reaches each, rounded to 1e-6 px. */
function vertices(d: PathData): [string, number, number][] {
  const out: [string, number, number][] = [];
  for (let i = 0; i < d.length; ) {
    const cmd = d[i] as string;
    const n = cmd === 'C' ? 6 : cmd === 'Z' ? 0 : 2;
    if (n) out.push([cmd, round(d[i + n - 1] as number), round(d[i + n] as number)]);
    i += n + 1;
  }
  return out;
}
/** The plain trapezoid from width `a` at y0 to width `b` at y1, in drawing order. */
const trapezoid = (y0: number, y1: number, a: number, b: number): [string, number, number][] => [
  ['M', round(CX - a / 2), round(y0)],
  ['L', round(CX + a / 2), round(y0)],
  ['L', round(CX + b / 2), round(y1)],
  ['L', round(CX - b / 2), round(y1)],
];
const widths = rows.map((r) => (r.people! / 100) * WIDE);

test('section widths follow the values in order', () => {
  const linear = paths(draw());
  assert.equal(linear.length, 4);
  linear.forEach((p, i) => {
    assert.deepEqual(vertices(p.d), trapezoid(TOP + 48 * i, TOP + 48 * (i + 1), widths[i]!, widths[i + 1] ?? widths[i]!), `section ${i} narrows to the next value, the last stays flat`);
    assert.deepEqual(p.item, { series: 0, index: i });
    assert.equal(p.fill, `var(--fs-chart-series-${i + 1},var(--fs-chart-${i + 1},${['#257de0', '#f47230', '#00b894', '#f2a600'][i]}))`, 'colored by category slot');
  });
  const step = paths(draw({ curve: 'step' }));
  step.forEach((p, i) => assert.deepEqual(vertices(p.d), trapezoid(TOP + 48 * i, TOP + 48 * (i + 1), widths[i]!, widths[i]!), `step ${i} is its value's width`));
  const sharp = paths(draw({ curve: 'linear-sharp' }));
  assert.deepEqual(vertices(sharp[2]!.d), vertices(linear[2]!.d), 'linear-sharp keeps the middle sections');
  assert.deepEqual(vertices(sharp[3]!.d), [['M', round(CX - widths[3]! / 2), 148], ['L', round(CX + widths[3]! / 2), 148], ['L', CX, 196]], 'and ends in a point');
  const up = paths(draw({}, [...rows].reverse()));
  assert.deepEqual(vertices(up[0]!.d), trapezoid(TOP, TOP + 48, widths[3]!, widths[2]!), 'increasing data widens down the page');
});

test('a pyramid points up for increasing data unless the direction is given', () => {
  const rising = [...rows].reverse();
  const cut = (y: number, apex: number): number => (WIDE * Math.abs(y - apex)) / LONG;
  const up = paths(draw({ curve: 'pyramid' }, rising));
  up.forEach((p, i) => {
    const [y0, y1] = [TOP + 48 * i, TOP + 48 * (i + 1)];
    const want = trapezoid(y0, y1, cut(y0, TOP), cut(y1, TOP));
    assert.deepEqual(vertices(p.d), i === 0 ? [['M', CX, TOP], ...want.slice(2).map(([, x, y]) => ['L', x, y] as [string, number, number])] : want, `section ${i} is a slice of one triangle from the top`);
  });
  const down = paths(draw({ curve: 'pyramid' }));
  assert.deepEqual(vertices(down[3]!.d), [['M', round(CX - cut(148, 196) / 2), 148], ['L', round(CX + cut(148, 196) / 2), 148], ['L', CX, 196]], 'decreasing data points down');
  const forced = paths(draw({ curve: 'pyramid', direction: 'increasing' }));
  assert.deepEqual(forced.map((p) => vertices(p.d)), up.map((p) => vertices(p.d)), 'a given direction wins over the data order');
  assert.deepEqual(paths(draw({ curve: 'pyramid', direction: 'decreasing' }, rising)).map((p) => vertices(p.d)), down.map((p) => vertices(p.d)));
  const steps = paths(draw({ curve: 'step-pyramid' }, rising));
  steps.forEach((p, i) => assert.deepEqual(vertices(p.d), trapezoid(TOP + 48 * i, TOP + 48 * (i + 1), (WIDE * (i + 1)) / 4, (WIDE * (i + 1)) / 4), `step ${i} is ${i + 1} quarters wide`));
  assert.deepEqual(vertices(paths(draw({ curve: 'step-pyramid' }))[0]!.d), trapezoid(TOP, TOP + 48, WIDE, WIDE), 'and widest first for decreasing data');
});

test('a gap splits the length and horizontal sections run across', () => {
  const gapped = paths(draw({ gap: 8 }));
  // (192 - 3 x 8) / 4 = 42 px a section, 50 px apart.
  gapped.forEach((p, i) => assert.deepEqual(vertices(p.d), trapezoid(TOP + 50 * i, TOP + 50 * i + 42, widths[i]!, widths[i + 1] ?? widths[i]!), `section ${i}`));
  assert.equal(round(gapped[0]!.d.at(-2) as number), 46);
  const huge = paths(draw({ gap: 1000 }));
  assert.ok(huge.every((p) => vertices(p.d).every(([, , y]) => y >= TOP && y <= TOP + LONG)), 'a gap too large leaves no section past the area');
  // Horizontal: 392 px across from x = 4, 192 px high at most, centered on y = 100.
  const across = paths(draw({ orientation: 'horizontal', curve: 'step' }));
  across.forEach((p, i) => {
    const h = ((rows[i]!.people! / 100) * LONG) / 2;
    const [x0, x1] = [4 + 98 * i, 4 + 98 * (i + 1)];
    assert.deepEqual(vertices(p.d), [['M', round(x0), round(100 - h)], ['L', round(x0), round(100 + h)], ['L', round(x1), round(100 + h)], ['L', round(x1), round(100 - h)]], `section ${i} runs across`);
  });
});

test('corner radius rounds the outer corners, and every corner past a gap', () => {
  const count = (d: PathData): number => d.filter((c) => c === 'C').length;
  const flush = paths(draw({ curve: 'step', cornerRadius: 6 }));
  assert.deepEqual(flush.map((p) => count(p.d)), [2, 0, 0, 2], 'without a gap only corners no neighbour touches');
  const [first] = flush;
  const v = vertices(first!.d);
  assert.deepEqual(v.slice(0, 3), [['M', 4, 10], ['C', 10, 4], ['L', 390, 4]], 'the top left corner is a quarter circle 6 px each way');
  assert.deepEqual(v.slice(-2), [['L', 396, 52], ['L', 4, 52]], 'the bottom corners stay square');
  const spaced = paths(draw({ curve: 'step', cornerRadius: 6, gap: 4 }));
  assert.deepEqual(spaced.map((p) => count(p.d)), [4, 4, 4, 4], 'with a gap every corner');
  const big = paths(draw({ curve: 'step', cornerRadius: 1000, gap: 4 }));
  const last = vertices(big[3]!.d);
  const half = Math.min(widths[3]!, (LONG - 12) / 4) / 2;
  assert.equal(round(last[1]![1] - last[0]![1]), round(half), 'a radius past half the shorter side shrinks to it');
  const slanted = paths(draw({ cornerRadius: 6, gap: 4 }));
  slanted.forEach((p) => assert.ok(vertices(p.d).every(([, x, y]) => Number.isFinite(x) && Number.isFinite(y))));
  // The first section's top left corner at (4, 4), between the top edge and the slanted edge down to (200 - w/2, 49): 45 px sections.
  const d = slanted[0]!.d as number[];
  const [sx, sy, c1x, c1y, c2x, c2y, ex, ey] = [d[1]!, d[2]!, d[4]!, d[5]!, d[6]!, d[7]!, d[8]!, d[9]!];
  const [bx, by] = [CX - widths[1]! / 2, 49];
  const t = Math.hypot(sx - 4, sy - 4);
  assert.ok(Math.abs(Math.hypot(ex - 4, ey - 4) - t) < 1e-9 && ey === 4, 'the arc leaves both edges the same distance from the corner');
  assert.ok(Math.abs((sx - 4) * (by - 4) - (sy - 4) * (bx - 4)) < 1e-9, 'and starts on the slanted edge');
  const bisect = Math.atan2(by - 4, bx - 4) / 2;
  const [ox, oy] = [4 + (6 / Math.sin(bisect)) * Math.cos(bisect), 4 + (6 / Math.sin(bisect)) * Math.sin(bisect)];
  const mid = [(sx + 3 * c1x + 3 * c2x + ex) / 8, (sy + 3 * c1y + 3 * c2y + ey) / 8] as const;
  assert.ok(Math.abs(Math.hypot(mid[0] - ox, mid[1] - oy) - 6) < 6 * 3e-4, 'its middle lies on the 6 px circle touching both edges');
  const tip = paths(draw({ curve: 'linear-sharp', cornerRadius: 6, gap: 4 }))[3]!;
  assert.equal(count(tip.d), 3, 'a pointed section has three corners');
});

test('labels sit at section middles, drop where they do not fit, and go outside on request', () => {
  const inside = texts(draw({ labels: 'value' }));
  assert.deepEqual(inside.map((t) => [t.text, round(t.x), round(t.y), t.anchor, t.baseline]), [
    ['100', 200, 28, 'middle', 'central'],
    ['60', 200, 76, 'middle', 'central'],
    ['30', 200, 124, 'middle', 'central'],
    ['10', 200, 172, 'middle', 'central'],
  ]);
  assert.equal(inside[0]!.fill, '#000', 'black contrasts more with the first slot blue');
  const share = texts(draw({ labels: 'percent' }));
  assert.deepEqual(share.map((t) => t.text), ['100%', '60%', '30%', '10%'], 'shares of the first value');
  const narrow = texts(draw({ labels: (s) => `${s.category} ${s.value}`, curve: 'step' }, rows, { ...size, width: 100 }));
  // 92 px wide: 'Visit 100' needs 58 px of 92; 'Sign up 60' needs 64 px of 55.2, so it and the narrower ones drop.
  assert.deepEqual(narrow.map((t) => t.text), ['Visit 100']);
  const beside = draw({ labels: 'category', labelPlacement: 'outside', curve: 'step' });
  // The widest label, 'Sign up', is 42 px, so the funnel narrows by 2 x 48 px to 296 px.
  const p = paths(beside);
  assert.deepEqual(vertices(p[0]!.d)[0], ['M', 52, TOP]);
  assert.deepEqual(texts(beside).map((t) => [t.text, round(t.x), t.anchor]), rows.map((r) => [r.stage, round(CX + (r.people! / 100) * 148 + 6), 'start']), 'each beside its section');
  const below = texts(draw({ labels: 'value', labelPlacement: 'outside', orientation: 'horizontal', curve: 'step' }));
  assert.deepEqual(below.map((t) => [t.text, t.anchor]), [['100', 'middle'], ['60', 'middle'], ['30', 'middle'], ['10', 'middle']]);
  assert.ok(below.every((t, i) => t.y > 100 + ((rows[i]!.people! / 100) * (LONG - 36)) / 2), 'under each section');
});

test('funnel points read values and shares of the first in row order, and the image name', () => {
  const blank: Row[] = [rows[0]!, { stage: 'Lost', people: null }, ...rows.slice(1)];
  const d = draw({}, blank);
  const p = d.shown[0]!.points;
  assert.deepEqual([p.length, p.head, p.label(2), p.values(2), p.text(2), p.category!(2), p.key!(2)], [5, ['People', 'Share of first'], 'Sign up', [60, 0.6], ['60', '60%'], 2, 2]);
  assert.deepEqual([p.values(1), p.text(1), p.say(1)], [[null, null], ['No value', 'No value'], 'Lost, People: No value, No value'], 'a row without a value keeps its place');
  assert.equal(paths(d).length, 4, 'and no section');
  // Five places 38.4 px long: Lost's box spans its whole place.
  assert.deepEqual(Object.values(p.box(1)).map(round), [4, 42.4, 392, 38.4]);
  assert.deepEqual(p.box(0), { x: 4, y: 4, width: 392, height: 38.4 });
  assert.equal(p.shape!(0), paths(d)[0]!.d, 'the cursor outlines the section');
  assert.equal(p.say(4), 'Buy, People: 10, 10%');
  const { kind, state } = d.shown[0]!.entry;
  assert.equal(kind.describe(state), 'People: 4 sections, first 100, last 10');
  assert.deepEqual(kind.legend(state).map((l) => l.text), ['Visit', 'Lost', 'Sign up', 'Trial', 'Buy']);
  const none = draw({}, [{ stage: 'A', people: 0 }, { stage: 'B', people: null }]);
  assert.equal(none.empty, true, 'no positive value draws as empty');
  assert.equal(none.shown[0]!.entry.kind.describe(none.shown[0]!.entry.state), 'People: no values');
});

test('the outlined variant strokes each section over a light fill', () => {
  const d = paths(draw({ variant: 'outlined' }));
  assert.equal(d.length, 8);
  assert.deepEqual([d[0]!.opacity, d[0]!.item, d[1]!.fill, d[1]!.strokeWidth, d[1]!.stroke === d[0]!.fill], [0.2, { series: 0, index: 0 }, undefined, 1.5, true]);
});

test('a funnel rejects negative values, a repeated category, an unknown curve, a second funnel, and other kinds', () => {
  assert.throws(() => draw({}, [{ stage: 'A', people: -1 }]), /funnel funnel-1 has a negative value for category A/);
  assert.throws(() => draw({}, [rows[0]!, rows[0]!]), /funnel funnel-1 has two rows for category Visit/);
  assert.throws(() => draw({ curve: 'bump' as never }), /funnel funnel-1 has an unknown curve bump/);
  const two = [funnel<Row>({ category: 'stage', value: 'people' }), funnel<Row>({ category: 'stage', value: 'people' })];
  assert.throws(() => prepare(two, rows, {}, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES), /a plot holds one funnel series/);
  const mixed = [funnel<Row>({ category: 'stage', value: 'people' }), pie<Row>({ category: 'stage', value: 'people' })];
  assert.throws(() => prepare(mixed, rows, {}, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES), /funnel and pie series cannot share a plot/);
});

test('rtl mirrors the sections and labels', () => {
  const ltr = draw({ labels: 'category', labelPlacement: 'outside' });
  const rtl = draw({ labels: 'category', labelPlacement: 'outside' }, rows, { ...size, rtl: true });
  paths(rtl).forEach((p, i) => {
    const [l, r] = [vertices(paths(ltr)[i]!.d), vertices(p.d)];
    r.forEach(([c, x, y], k) => assert.deepEqual([c, round(x), y], [l[k]![0], round(size.width - l[k]![1]), l[k]![2]], `section ${i} point ${k}`));
  });
  texts(rtl).forEach((t, i) => assert.deepEqual([round(t.x), t.anchor], [round(size.width - texts(ltr)[i]!.x), 'end'], `${t.text} mirrored`));
});
