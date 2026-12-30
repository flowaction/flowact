import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bar } from '../../src/kinds/bar.ts';
import { roundedSector } from '../../src/plot/shape.ts';
import { pie, type PieOptions } from '../../src/kinds/pie.ts';
import type { PathData } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';
import { arc, polar } from '../../src/plot/shape.ts';

interface Row {
  readonly team: string;
  readonly hours: number | null;
  readonly last?: number;
}
const rows: Row[] = [
  { team: 'Design', hours: 10, last: 20 },
  { team: 'Build', hours: 30, last: 30 },
  { team: 'Test', hours: 60, last: 50 },
];
// 400 x 200: the center is (200, 100) and the largest radius 100 - 4.
const size = { width: 400, height: 200, rtl: false, measure: (t: string) => t.length * 6 };
const [CX, CY, MAX] = [200, 100, 96];
const draw = (list: PieOptions<Row>[], r: readonly Row[] = rows, locale = 'en-US') =>
  drawPlot(prepare(list.map((o) => pie<Row>(o)), r, {}, new Intl.NumberFormat(locale), DEFAULT_PLOT_MESSAGES), size);
const base: PieOptions<Row> = { category: 'team', value: 'hours', label: 'Hours' };

/** A path's on-curve points: each `M` and `L` point and each `C` end, with the command that reaches it. */
function vertices(d: PathData): { cmd: string; x: number; y: number }[] {
  const out: { cmd: string; x: number; y: number }[] = [];
  for (let i = 0; i < d.length; ) {
    const cmd = d[i] as string;
    const n = cmd === 'C' ? 6 : cmd === 'Z' ? 0 : 2;
    if (n) out.push({ cmd, x: d[i + n - 1] as number, y: d[i + n] as number });
    i += n + 1;
  }
  return out;
}
/** The cubics of a path, each with its start point. */
function cubics(d: PathData): number[][] {
  const out: number[][] = [];
  let [x, y] = [0, 0];
  for (let i = 0; i < d.length; ) {
    const cmd = d[i];
    if (cmd === 'C') {
      const c = d.slice(i + 1, i + 7) as number[];
      out.push([x, y, ...c]);
      [x, y] = [c[4]!, c[5]!];
      i += 7;
    } else if (cmd === 'Z') i += 1;
    else {
      [x, y] = [d[i + 1] as number, d[i + 2] as number];
      i += 3;
    }
  }
  return out;
}
const dist = (x: number, y: number): number => Math.hypot(x - CX, y - CY);
/** The angle of (x, y) around the center: 0 at 12 o'clock, clockwise, in [0, 360). */
const angle = (x: number, y: number): number => ((Math.atan2(x - CX, CY - y) * 180) / Math.PI + 360) % 360;
const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) <= eps;
const paths = (d: ReturnType<typeof draw>) => d.marks.flatMap((m) => (m.kind === 'path' ? [m] : []));

test('arc angles are proportional to values and fill the span', () => {
  const full = paths(draw([base]));
  const want = [[0, 36], [36, 144], [144, 360]];
  assert.equal(full.length, 3);
  full.forEach((p, i) => {
    const v = vertices(p.d);
    const [a0, a1] = want[i]!;
    assert.ok(near(dist(v[0]!.x, v[0]!.y), MAX) && near(angle(v[0]!.x, v[0]!.y), a0!), `slice ${i} starts at ${a0} on the outer radius`);
    const end = v.findLast((p) => p.cmd === 'C')!;
    assert.ok(near(angle(end.x, end.y) || 360, a1!), `slice ${i} ends at ${a1}`);
    assert.ok(v.some((p) => p.cmd === 'L' && near(p.x, CX) && near(p.y, CY)), `slice ${i} closes at the center`);
    assert.deepEqual(p.item, { series: 0, index: i });
  });
  // A half turn from 9 to 3 o'clock: the same shares of 180 degrees.
  const half = paths(draw([{ ...base, startAngle: -90, endAngle: 90 }]));
  const ends = half.map((p) => {
    const v = vertices(p.d);
    const e = v.findLast((q) => q.cmd === 'C')!;
    return [angle(v[0]!.x, v[0]!.y), angle(e.x, e.y)];
  });
  [[270, 288], [288, 342], [342, 90]].forEach(([a, b], i) => assert.ok(near(ends[i]![0]!, a!) && near(ends[i]![1]!, b!), `half slice ${i}: ${ends[i]}`));
  // An end before the start runs counter-clockwise.
  const back = paths(draw([{ ...base, endAngle: -360 }]));
  const first = vertices(back[0]!.d).findLast((q) => q.cmd === 'C')!;
  assert.ok(near(angle(first.x, first.y), 0), 'the first slice runs back from 0');
  assert.ok(near(angle(vertices(back[0]!.d)[0]!.x, vertices(back[0]!.d)[0]!.y), 324), 'to 324');
});

test('padding keeps an even gap and the values share what is left', () => {
  const pad = 6;
  const drawn = paths(draw([{ ...base, padAngle: pad }]));
  // (360 - 3 x 6) / 100 degrees per hour; each slice also takes its pad.
  const per = (360 - 3 * pad) / 100;
  const starts = [0, 10 * per + pad, 40 * per + 2 * pad];
  // Inner radius 0: the pad radius is the outer one, and each edge sits that far times sin(3 degrees) from its radius.
  const d = MAX * Math.sin((pad / 2 / 180) * Math.PI);
  drawn.forEach((p, i) => {
    const a = (starts[i]! * Math.PI) / 180;
    const off = (x: number, y: number): number => (x - CX) * Math.cos(a) + (y - CY) * Math.sin(a);
    const v = vertices(p.d);
    assert.ok(near(off(v[0]!.x, v[0]!.y), d), `slice ${i}: the outer corner is ${d} px off its radius`);
    const last = v.findLast((q) => q.cmd === 'L')!;
    assert.ok(near(off(last.x, last.y), d), `slice ${i}: the edge stays ${d} px off along its length`);
  });
  const table = tablesOf(draw([{ ...base, padAngle: pad }]).shown, 'Pie', DEFAULT_PLOT_MESSAGES)[0]!;
  assert.deepEqual(Array.from({ length: 3 }, (_, i) => table.rows.row(i)[2]), ['10%', '30%', '60%'], 'padding does not change the shares');
  assert.deepEqual(paths(draw([{ ...base, padAngle: 200 }])).length, 0, 'a pad that swallows every slice draws none');
});

test('labels under the minimum angle are hidden and still in the table', () => {
  const small: Row[] = [
    { team: 'Design', hours: 2 },
    { team: 'Build', hours: 18 },
    { team: 'Test', hours: 80 },
  ];
  const d = draw([{ ...base, labels: 'percent' }], small);
  const texts = d.marks.flatMap((m) => (m.kind === 'text' ? [m] : []));
  assert.deepEqual(texts.map((t) => t.text), ['18%', '80%'], 'the 7.2 degree slice is under the default 10');
  const mid = (18 / 2 / 100) * 360 + 7.2;
  const [x, y] = polar(CX, CY, MAX / 2, mid);
  assert.ok(near(texts[0]!.x, x) && near(texts[0]!.y, y) && texts[0]!.anchor === 'middle', 'a label sits mid radius, mid angle');
  assert.equal(texts[0]!.fill, '#000', 'black on the orange slot color contrasts more than white');
  const table = tablesOf(d.shown, 'Pie', DEFAULT_PLOT_MESSAGES)[0]!;
  assert.deepEqual(table.rows.head, ['Category', 'Hours', 'Share']);
  assert.deepEqual(Array.from({ length: table.rows.length }, (_, i) => table.rows.row(i)), [['Design', '2', '2%'], ['Build', '18', '18%'], ['Test', '80', '80%']]);
  const looser = draw([{ ...base, labels: 'category', minLabelAngle: 0 }], small).marks.flatMap((m) => (m.kind === 'text' ? [m.text] : []));
  assert.deepEqual(looser, ['Design', 'Build', 'Test']);
  const own = draw([{ ...base, labels: (s) => `${s.category} ${s.value}/${s.share}` }]).marks.flatMap((m) => (m.kind === 'text' ? [m.text] : []));
  assert.deepEqual(own, ['Design 10/0.1', 'Build 30/0.3', 'Test 60/0.6']);
});

test('a donut ring keeps its inner radius', () => {
  for (const extra of [{}, { padAngle: 4 }, { cornerRadius: 6 }, { padAngle: 4, cornerRadius: 6 }]) {
    const drawn = paths(draw([{ ...base, innerRadius: '50%', ...extra }]));
    for (const p of drawn) {
      const r = vertices(p.d).map((v) => dist(v.x, v.y));
      assert.ok(Math.min(...r) >= MAX / 2 - 1e-6, `${JSON.stringify(extra)}: nothing inside the inner radius`);
      assert.ok(r.some((x) => near(x, MAX / 2)), `${JSON.stringify(extra)}: the inner arc lies on it`);
      assert.ok(Math.max(...r) <= MAX + 1e-6, `${JSON.stringify(extra)}: nothing outside the outer radius`);
    }
  }
});

test('several pie series are rings, the first innermost, and share category colors and one legend', () => {
  const d = draw([base, { ...base, value: 'last', label: 'Last year' }]);
  const radii = d.shown.map((s) => {
    const r = vertices(s.points.shape!(0)).map((v) => dist(v.x, v.y));
    return [Math.min(...r), Math.max(...r)].map((x) => Math.round(x * 1e6) / 1e6);
  });
  assert.deepEqual(radii, [[0, MAX / 2], [MAX / 2, MAX]]);
  const fills = paths(d).map((p) => p.fill);
  assert.deepEqual(fills.slice(0, 3), fills.slice(3), 'the same category has the same color in both rings');
  const legend = d.shown.flatMap((s) => s.entry.kind.legend(s.entry.state));
  assert.deepEqual(legend.map((e) => e.text), ['Design', 'Build', 'Test'], 'each category once');
  const given = draw([{ ...base, innerRadius: 20, outerRadius: 40 }, { ...base, value: 'last', innerRadius: '50%' }]);
  const r1 = vertices(given.shown[1]!.points.shape!(0)).map((v) => dist(v.x, v.y));
  assert.ok(near(Math.min(...r1), MAX / 2) && near(Math.max(...r1), MAX), 'given radii replace the ring split');
  const tables = tablesOf(d.shown, 'Pie', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(tables.map((t) => t.caption), ['Hours', 'Last year'], 'a table per ring');
});

test('arcs are cubics within 0.03% of the radius', () => {
  const error = (c: number[], cx: number, cy: number, r: number): number => {
    let worst = 0;
    for (let k = 0; k <= 200; k++) {
      const t = k / 200;
      const u = 1 - t;
      const x = u ** 3 * c[0]! + 3 * u * u * t * c[2]! + 3 * u * t * t * c[4]! + t ** 3 * c[6]!;
      const y = u ** 3 * c[1]! + 3 * u * u * t * c[3]! + 3 * u * t * t * c[5]! + t ** 3 * c[7]!;
      worst = Math.max(worst, Math.abs(Math.hypot(x - cx, y - cy) - r) / r);
    }
    return worst;
  };
  const quarter = cubics(arc(0, 0, 100, 0, 90));
  assert.equal(quarter.length, 1, 'a quarter turn is one cubic');
  const worst = error(quarter[0]!, 0, 0, 100);
  assert.ok(worst > 2.5e-4 && worst <= 3e-4, `a quarter turn errs ${worst} of the radius`);
  assert.equal(cubics(arc(0, 0, 100, 0, 91)).length, 2, 'past a quarter turn, two cubics');
  for (const [a0, a1] of [[0, 360], [10, 55], [-30, 200]]) {
    for (const c of cubics(arc(0, 0, 100, a0!, a1!))) assert.ok(error(c, 0, 0, 100) <= 3e-4);
  }
  // A rounded donut slice: its outer and inner arcs stay on their circles within the same bound.
  const slice = roundedSector(CX, CY, 40, 90, 20, 150, 8, 3);
  const onCircle = cubics(slice).filter((c) => [40, 90].some((r) => near(dist(c[0]!, c[1]!), r, 1e-6) && near(dist(c[6]!, c[7]!), r, 1e-6)));
  assert.equal(onCircle.length, 4, 'two cubics on each circle for 130 degrees');
  for (const c of onCircle) assert.ok(error(c, CX, CY, near(dist(c[0]!, c[1]!), 40, 1e-6) ? 40 : 90) <= 3e-4);
});

test('rounded corners touch the edges and the arcs, and shrink to fit a thin slice', () => {
  const r = 10;
  const d = roundedSector(CX, CY, 0, 90, 0, 90, r);
  const v = vertices(d);
  // The start corner circle's center sits r from the 12 o'clock edge and 90 - r from the center.
  const s = Math.sqrt((90 - r) ** 2 - r ** 2);
  const [ox, oy] = [CX + r, CY - s];
  assert.ok(near(Math.hypot(v[0]!.x - ox, v[0]!.y - oy), r) && near(dist(v[0]!.x, v[0]!.y), 90), 'the outer arc starts where the corner circle touches it');
  const edge = v.findLast((p) => p.cmd === 'L')!;
  assert.ok(near(edge.x, CX) && near(edge.y, CY - s), 'the corner leaves the edge level with its center');
  for (const [a0, a1] of [[0, 2], [0, 0.2]]) {
    const thin = vertices(roundedSector(CX, CY, 30, 90, a0!, a1!, 20));
    assert.ok(thin.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && dist(p.x, p.y) <= 90 + 1e-6 && dist(p.x, p.y) >= 30 - 1e-6), `a ${a1} degree slice keeps inside its ring`);
  }
  const ring = roundedSector(CX, CY, 30, 90, 0, 360, 10);
  assert.equal(ring.filter((c) => c === 'M').length, 2, 'a full turn is two circles, without corners');
});

test('pie points read values and shares in row order, and the image name', () => {
  const blank: Row[] = [...rows, { team: 'Ops', hours: null }];
  const d = draw([base], blank, 'de-DE');
  const p = d.shown[0]!.points;
  assert.deepEqual([p.length, p.label(1), p.values(1), p.text(1), p.category!(1), p.key!(1)], [4, 'Build', [30, 0.3], ['30', '30\u00a0%'], 1, 1]);
  assert.deepEqual(p.text(3), ['No value', 'No value'], 'a row without a value is a table row');
  assert.equal(p.say(2), 'Test, Hours: 60, 60\u00a0%');
  assert.equal(paths(d).length, 3, 'and no slice');
  assert.equal(vertices(p.shape!(3)).length, 2, 'its cursor is a spoke');
  const box = p.box(2);
  assert.deepEqual([box.x, box.y, box.x + box.width, box.y + box.height].map((v) => Math.round(v * 1e6) / 1e6), [CX - MAX, CY - MAX, Math.round((CX + MAX * Math.sin(0.8 * Math.PI)) * 1e6) / 1e6, CY + MAX], 'a box from 144 degrees past 6 o\'clock round to 12');
  assert.equal(d.shown[0]!.entry.kind.describe(d.shown[0]!.entry.state), 'Hours: 3 slices, total 100, largest Test at 60\u00a0%');
  const none = draw([base], [{ team: 'A', hours: 0 }, { team: 'B', hours: null }]);
  assert.equal(none.empty, true, 'no total draws as empty');
  assert.equal(none.shown[0]!.entry.kind.describe(none.shown[0]!.entry.state), 'Hours: no values');
});

test('a pie rejects negative values, a repeated category, and other kinds beside it', () => {
  assert.throws(() => draw([base], [{ team: 'A', hours: -1 }]), /pie pie-1 has a negative value for category A/);
  assert.throws(() => draw([base], [rows[0]!, rows[0]!]), /pie pie-1 has two rows for category Design/);
  const mixed = [pie<Row>(base), bar<Row>({ value: 'hours' })];
  assert.throws(() => prepare(mixed, rows, {}, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES), /coordinates cannot share a plot/);
  const color = paths(draw([{ ...base, color: '#123456' }])).map((m) => m.fill);
  assert.deepEqual(color, ['#123456', '#123456', '#123456'], 'a series color paints every slice');
});

test('rtl mirrors the slices, so they run counter-clockwise', () => {
  const ltr = paths(draw([base]));
  const rtl = paths(drawPlot(prepare([pie<Row>(base)], rows, {}, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES), { ...size, rtl: true }));
  rtl.forEach((p, i) => {
    const [l, r] = [vertices(ltr[i]!.d)[0]!, vertices(p.d)[0]!];
    assert.ok(near(r.x, size.width - l.x) && near(r.y, l.y), `slice ${i} mirrored`);
    assert.ok(near(angle(r.x, r.y), (360 - angle(l.x, l.y)) % 360), `slice ${i} starts at minus its angle`);
  });
});

test('a slice past a half turn keeps its edges at the center under padding, and a lone slice is a whole circle', () => {
  const big: Row[] = [
    { team: 'Design', hours: 9999 },
    { team: 'Build', hours: 1 },
  ];
  for (const innerRadius of [0, '50%'] as const) {
    const [main] = paths(draw([{ ...base, padAngle: 1, innerRadius }], big));
    assert.ok(main, `inner ${innerRadius}: the large slice is drawn`);
    const r = vertices(main.d).map((v) => dist(v.x, v.y));
    const inner = innerRadius === 0 ? 0 : MAX / 2;
    const d = Math.hypot(inner, MAX) * Math.sin((0.5 / 180) * Math.PI);
    assert.ok(Math.max(...r) <= MAX + 1e-6, `inner ${innerRadius}: inside the outer radius`);
    assert.ok(r.filter((x) => x < MAX - 1e-6).every((x) => x <= Math.max(d, inner) + 1e-6), `inner ${innerRadius}: the edges reach in no farther than their feet, ${d} px out`);
    assert.ok(near(Math.min(...r), inner), `inner ${innerRadius}: it reaches the inner radius`);
  }
  const hole = vertices(roundedSector(CX, CY, 10, 96, 0, 300, 0, 15)).map((v) => dist(v.x, v.y));
  assert.ok(near(Math.min(...hole), 10), 'a wide pad keeps the donut hole');
  for (const hours of [39, 78, 161]) {
    for (const extra of [{}, { cornerRadius: 8 }, { innerRadius: '50%' as const, cornerRadius: 6 }]) {
      const [only] = paths(draw([{ ...base, ...extra }], [{ team: 'A', hours }]));
      assert.equal(only!.d.filter((c) => c === 'M').length, 'innerRadius' in extra ? 2 : 1, `${hours} ${JSON.stringify(extra)}: circles, no seam`);
      assert.equal(only!.d.includes('L'), false, `${hours} ${JSON.stringify(extra)}: no spoke`);
    }
  }
});

test('a slice the padding swallows has no label', () => {
  const thin: Row[] = [
    { team: 'Design', hours: 50 },
    { team: 'Build', hours: 50 },
    { team: 'Test', hours: 0.0001 },
  ];
  const d = draw([{ ...base, padAngle: 20, labels: 'category', minLabelAngle: 0, innerRadius: 90 }], thin);
  const drawn = new Set(paths(d).map((p) => p.item!.index));
  const labelled = d.marks.flatMap((m) => (m.kind === 'text' ? [m.text] : []));
  assert.deepEqual([...drawn], [0, 1], 'the 0.0001 hour slice is all pad, which swallows it');
  assert.deepEqual(labelled, ['Design', 'Build']);
});
