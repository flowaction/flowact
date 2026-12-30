import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pie } from '../../src/kinds/pie.ts';
import { sankey, type SankeyOptions } from '../../src/kinds/sankey.ts';
import type { Mark, PathData } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';

interface Row {
  readonly from: string | null;
  readonly to: string;
  readonly hours: number | null;
}
const link = (from: string, to: string, hours: number): Row => ({ from, to, hours });
// Hours from two projects through three teams to three kinds of work. Test takes in 25 and gives out 30; Beacon to
// Upkeep crosses the team column.
const rows: Row[] = [
  link('Atlas', 'Design', 20),
  link('Atlas', 'Build', 40),
  link('Atlas', 'Test', 10),
  link('Beacon', 'Build', 30),
  link('Beacon', 'Test', 15),
  link('Beacon', 'Upkeep', 12),
  link('Design', 'Features', 18),
  link('Design', 'Fixes', 2),
  link('Build', 'Features', 45),
  link('Build', 'Fixes', 15),
  link('Build', 'Upkeep', 10),
  link('Test', 'Fixes', 22),
  link('Test', 'Upkeep', 8),
];
/** Each node's totals in and out, counted by hand from `rows`. */
const FLOWS: Record<string, [number, number]> = {
  Atlas: [0, 70],
  Beacon: [0, 57],
  Design: [20, 20],
  Build: [70, 70],
  Test: [25, 30],
  Features: [63, 0],
  Fixes: [39, 0],
  Upkeep: [30, 0],
};
const size = { width: 400, height: 300, rtl: false, measure: (t: string) => t.length * 6 };
const draw = (o: Partial<SankeyOptions<Row>> = {}, r: readonly Row[] = rows, s = size) =>
  drawPlot(prepare([sankey<Row>({ source: 'from', target: 'to', value: 'hours', label: 'Hours', ...o })], r, {}, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES), s);
type Drawn = ReturnType<typeof draw>;

/** A path's on-curve points: each `M` and `L` point and each `C` end. */
function vertices(d: PathData): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < d.length; ) {
    const n = d[i] === 'C' ? 6 : d[i] === 'Z' ? 0 : 2;
    if (n) out.push([d[i + n - 1] as number, d[i + n] as number]);
    i += n + 1;
  }
  return out;
}
/** The drawn nodes by name. */
const nodes = (d: Drawn) => {
  const points = d.shown[0]!.points;
  return new Map(d.marks.flatMap((m) => (m.kind === 'rect' && m.item ? [[points.label(m.item.index), m] as const] : [])));
};
/**
 * The drawn links in link table order, each with its source and target from the table and its top and bottom edges
 * read from its band: the top edge left to right, then the bottom edge back.
 */
function links(d: Drawn) {
  const [, table] = tablesOf(d.shown, 'Flow', DEFAULT_PLOT_MESSAGES);
  const count = nodes(d).size;
  const bands = new Map(d.marks.flatMap((m) => (m.kind === 'path' && m.item ? [[m.item.index, m] as const] : [])));
  return Array.from({ length: table!.rows.length }, (_, k) => {
    const [from, to, value] = table!.rows.row(k);
    const band = bands.get(count + k)! as Mark & { kind: 'path' };
    const v = vertices(band.d);
    const top = v.slice(0, v.length / 2);
    const bottom = v.slice(v.length / 2).reverse();
    return { from: from!, to: to!, value: Number(value), band, top, bottom };
  });
}
/** Links crossing in each gap between two columns: two stretches cross when their ends swap heights. */
function crossings(d: Drawn): number {
  const stretches = links(d).flatMap(({ top }) => top.flatMap((p, i) => (i % 2 === 1 ? [[top[i - 1]!, p] as const] : [])));
  let count = 0;
  for (const [i, a] of stretches.entries()) {
    for (const b of stretches.slice(i + 1)) if (Math.abs(a[0][0] - b[0][0]) < 1e-9 && (a[0][1] - b[0][1]) * (a[1][1] - b[1][1]) < -1e-9) count++;
  }
  return count;
}
const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) <= eps;

test('nodes only in links are made after the listed ones, in the order they first appear', () => {
  const d = draw({ nodes: ['Test', 'Idle'] });
  const [table] = tablesOf(d.shown, 'Flow', DEFAULT_PLOT_MESSAGES);
  const listed = Array.from({ length: table!.rows.length }, (_, i) => table!.rows.row(i));
  assert.deepEqual(listed.map((r) => r[0]).sort(), [...Object.keys(FLOWS), 'Idle'].sort(), 'every node in a link, and the listed node without links');
  for (const [name, inOut] of Object.entries(FLOWS)) assert.deepEqual(listed.find((r) => r[0] === name)!.slice(1), inOut.map(String), name);
  assert.deepEqual(listed.find((r) => r[0] === 'Idle'), ['Idle', '0', '0']);
  // Node slots follow the order nodes are made: Test, Idle, then Atlas, Design, Build, Beacon, Upkeep, Features, Fixes.
  const fills = nodes(d);
  const made = ['Test', 'Idle', 'Atlas', 'Design', 'Build', 'Beacon', 'Upkeep', 'Features', 'Fixes'];
  made.forEach((name, k) => assert.equal(fills.get(name)!.fill, `var(--fs-chart-series-${(k % 8) + 1},var(--fs-chart-${(k % 8) + 1},${['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'][k % 8]}))`, name));
});

test('a node height is proportional to the larger of its in and out totals', () => {
  const drawn = nodes(draw());
  const per = [...drawn].map(([name, r]) => r.height / Math.max(...FLOWS[name]!));
  per.forEach((k, i) => assert.ok(near(k, per[0]!), `${[...drawn.keys()][i]}: ${k} px per hour`));
  assert.ok(near(drawn.get('Test')!.height, (drawn.get('Features')!.height * 30) / 63), 'Test is as tall as its 30 out, not its 25 in');
  // The fullest column, the teams and Beacon's link to Upkeep crossing them (132 hours and three 8 px gaps), fills the
  // 292 px between the 4 px pads.
  assert.ok(near(per[0]!, (300 - 8 - 3 * 8) / 132), 'one scale for all nodes');
});

test('flow is kept at every node, and links leaving one node do not overlap', () => {
  const d = draw();
  const drawn = nodes(d);
  const all = links(d);
  const scale = drawn.get('Atlas')!.height / 70;
  for (const [name, r] of drawn) {
    for (const [side, mine] of [['out', all.filter((l) => l.from === name)], ['in', all.filter((l) => l.to === name)]] as const) {
      const ends = mine.map((l) => (side === 'out' ? [l.top[0]!, l.bottom[0]!] : [l.top.at(-1)!, l.bottom.at(-1)!]).map(([, y]) => y) as [number, number]).sort((a, b) => a[0] - b[0]);
      ends.forEach(([top, bottom], i) => {
        assert.ok(near(bottom - top, mine.find((l) => near((side === 'out' ? l.top[0]! : l.top.at(-1)!)[1], top))!.value * scale), `${name} ${side} ${i}: as thick as its value`);
        assert.ok(near(top, i === 0 ? r.y : ends[i - 1]![1]), `${name} ${side} ${i}: starts where the one above ends`);
      });
      const total = FLOWS[name]![side === 'in' ? 0 : 1];
      assert.ok(near(ends.reduce((a, [t, b]) => a + b - t, 0), total * scale), `${name} ${side}: the links carry ${total}`);
      assert.ok(ends.length === 0 || ends.at(-1)![1] <= r.y + r.height + 1e-6, `${name} ${side}: inside the node`);
      for (const l of mine) assert.ok(near((side === 'out' ? l.top[0]! : l.top.at(-1)!)[0], side === 'out' ? r.x + r.width : r.x), `${l.from} to ${l.to} meets ${name}'s edge`);
    }
  }
});

test('a link across a column holds a place there, level, clear of the nodes', () => {
  const d = draw();
  const long = links(d).find((l) => l.from === 'Beacon' && l.to === 'Upkeep')!;
  const team = nodes(d).get('Build')!;
  assert.equal(long.top.length, 4, 'leaves, enters the team column, leaves it, arrives');
  const [, enter, leave] = long.top;
  assert.deepEqual([enter![0], leave![0], enter![1]], [team.x, team.x + team.width, leave![1]]);
  const thick = 12 * (team.height / 70);
  assert.ok(enter![1] >= 4 - 1e-6 && enter![1] + thick <= 300 - 4 + 1e-6, 'inside the plot');
  for (const name of ['Design', 'Build', 'Test']) {
    const r = nodes(d).get(name)!;
    assert.ok(enter![1] + thick <= r.y + 1e-6 || enter![1] >= r.y + r.height - 1e-6, `clear of ${name}`);
  }
});

test('alignment puts nodes in the left, right, justify, and center columns', () => {
  // a > b > c > d, e > c, b > f. Longest paths from a start: a 0, b 1, c 2, d 3, e 0, f 2; to an end: a 3, b 2, c 1, d 0, e 2, f 0.
  const chain = [['a', 'b'], ['b', 'c'], ['c', 'd'], ['e', 'c'], ['b', 'f']].map(([f, t]) => link(f!, t!, 1));
  const expected = {
    left: { a: 0, b: 1, c: 2, d: 3, e: 0, f: 2 },
    right: { a: 0, b: 1, c: 2, d: 3, e: 1, f: 3 },
    justify: { a: 0, b: 1, c: 2, d: 3, e: 0, f: 3 },
    center: { a: 0, b: 1, c: 2, d: 3, e: 1, f: 2 },
  } as const;
  for (const [align, columns] of Object.entries(expected)) {
    const drawn = nodes(draw({ align: align as keyof typeof expected }, chain));
    const [x0, x3] = [drawn.get('a')!.x, drawn.get('d')!.x];
    for (const [name, c] of Object.entries(columns)) assert.ok(near(drawn.get(name)!.x, x0 + ((x3 - x0) * c) / 3), `${align}: ${name} in column ${c}`);
  }
});

test('node width and gap set the node boxes', () => {
  const d = draw({ nodeWidth: 24, nodeGap: 20 });
  const drawn = nodes(d);
  for (const r of drawn.values()) assert.equal(r.width, 24);
  const column = [...drawn.values()].filter((r) => r.x === drawn.get('Features')!.x).sort((a, b) => a.y - b.y);
  for (let i = 1; i < column.length; i++) assert.ok(column[i]!.y - (column[i - 1]!.y + column[i - 1]!.height) >= 20 - 1e-6, `gap ${i}`);
  // Twelve nodes in one column of a 100 px plot: the gaps shrink to share half the height.
  const fan = Array.from({ length: 12 }, (_, k) => link('Hub', `Leaf ${k}`, 1));
  const leaves = [...nodes(draw({ nodeGap: 20 }, fan, { ...size, height: 100 })).values()].filter((r) => r.height < 20).sort((a, b) => a.y - b.y);
  for (let i = 1; i < leaves.length; i++) assert.ok(near(leaves[i]!.y - (leaves[i - 1]!.y + leaves[i - 1]!.height), 92 / 2 / 11), `shared gap ${i}`);
});

test('the order crosses fewer links than the data order', () => {
  // In data order (A, B, C over X, Y, Z) the links A > Z, B > Y, C > X cross pairwise: 3 crossings.
  const swapped = [link('A', 'Z', 1), link('B', 'Y', 1), link('C', 'X', 1)];
  const d = draw({ nodes: ['A', 'B', 'C', 'X', 'Y', 'Z'] }, swapped);
  assert.equal(crossings(d), 0);
  // In data order S1 > M2 crosses S2 > M1, and S1 > E, holding the last place in the middle column, crosses S2 > M1 too.
  const long = [link('S1', 'M2', 1), link('S2', 'M1', 1), link('S1', 'E', 1), link('M1', 'E', 1), link('M2', 'E', 1)];
  assert.equal(crossings(draw({ nodes: ['S1', 'S2', 'M1', 'M2'] }, long)), 0);
});

test('iterations converge: each round moves the nodes less, and lowers how steep the links run', () => {
  const tops = (iterations: number) => [...nodes(draw({ iterations })).values()].map((r) => r.y);
  const slope = (iterations: number) => links(draw({ iterations })).reduce((sum, l) => sum + l.value * l.top.reduce((s, p, i) => (i % 2 === 1 ? s + (p[1] - l.top[i - 1]![1]) ** 2 : s), 0), 0);
  const runs = Array.from({ length: 7 }, (_, k) => tops(k));
  const moves = runs.slice(1).map((now, k) => Math.max(...now.map((y, i) => Math.abs(y - runs[k]![i]!))));
  for (let k = 1; k < moves.length; k++) assert.ok(moves[k]! <= moves[k - 1]! + 1e-9, `round ${k + 1} moves ${moves[k]} px, round ${k} ${moves[k - 1]} px`);
  assert.ok(moves[0]! > 1, 'the first round moves');
  assert.deepEqual(tops(200).map((y) => Math.round(y * 1000)), tops(32).map((y) => Math.round(y * 1000)), 'rounds past 32 move nothing');
  assert.ok(slope(32) < slope(0), `${slope(32)} below ${slope(0)}`);
});

test('a cycle is refused with a RangeError that names it', () => {
  const cycle = [link('Plan', 'Build', 5), link('Build', 'Review', 4), link('Review', 'Plan', 1), link('Start', 'Plan', 2)];
  assert.throws(() => draw({}, cycle), (e: unknown) => e instanceof RangeError && e.message === 'sankey sankey-1 has a cycle: Plan -> Build -> Review -> Plan');
  assert.throws(() => draw({}, [link('Loop', 'Loop', 1)]), (e: unknown) => e instanceof RangeError && /cycle: Loop -> Loop$/.test(e.message));
  assert.throws(() => draw({ nodeLabel: (n) => `#${n}` }, cycle), /cycle: #Plan -> #Build -> #Review -> #Plan$/);
});

test('rows are read as links: negatives refused, rows without an end or a value skipped', () => {
  assert.throws(() => draw({}, [...rows, link('Atlas', 'Ops', -1)]), (e: unknown) => e instanceof RangeError && /negative value for the link from Atlas to Ops/.test(e.message));
  const d = draw({}, [...rows, { from: null, to: 'Ghost', hours: 3 }, link('Atlas', 'Void', Number.NaN), { from: 'Atlas', to: 'Gap', hours: null }]);
  assert.equal(nodes(d).size, 8, 'no node from a skipped row');
  assert.equal(links(d).length, 13);
  assert.throws(() => draw({ nodeWidth: 0 }), RangeError);
  assert.throws(() => draw({ iterations: 1.5 }), RangeError);
  assert.throws(() => drawPlot(prepare([sankey<Row>({ source: 'from', target: 'to', value: 'hours' }), sankey<Row>({ source: 'from', target: 'to', value: 'hours' })], rows, {}, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES), size), RangeError);
  assert.throws(() => prepare([sankey<Row>({ source: 'from', target: 'to', value: 'hours' }), pie({ category: 'to', value: 'hours' })], rows, {}, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES), RangeError);
});

test('the same input gives the same layout', () => {
  assert.deepEqual(draw().marks, draw().marks);
  assert.deepEqual(draw({ align: 'center', iterations: 7 }).marks, draw({ align: 'center', iterations: 7 }).marks);
});

test('a link takes the color of its source or its target', () => {
  for (const linkColor of ['source', 'target'] as const) {
    const d = draw({ linkColor });
    const drawn = nodes(d);
    for (const l of links(d)) {
      assert.equal(l.band.fill, drawn.get(linkColor === 'source' ? l.from : l.to)!.fill, `${linkColor}: ${l.from} to ${l.to}`);
      assert.equal(l.band.opacity, 0.4);
    }
  }
  assert.ok([...nodes(draw({ color: '#123456' })).values()].every((r) => r.fill === '#123456'), 'one color for every node');
});

test('labels name each node or give its value beside it, and are dropped where they do not fit', () => {
  const texts = (o: Partial<SankeyOptions<Row>>, s = size) => draw(o, rows, s).marks.flatMap((m) => (m.kind === 'text' ? [m] : []));
  const named = texts({});
  const drawn = nodes(draw());
  assert.deepEqual(named.map((t) => t.text).sort(), Object.keys(FLOWS).sort());
  for (const t of named) {
    const r = drawn.get(t.text)!;
    assert.ok(near(t.y, r.y + r.height / 2), `${t.text}: centered on its node`);
    assert.equal(t.baseline, 'central');
    if (r.x + r.width / 2 < 200) assert.deepEqual([t.anchor, t.x], ['start', r.x + r.width + 6], `${t.text}: right of a node in the left half`);
    else assert.deepEqual([t.anchor, t.x], ['end', r.x - 6], `${t.text}: left of a node in the right half`);
  }
  assert.deepEqual(texts({ labels: 'value' }).map((t) => t.text).sort(), ['20', '30', '30', '39', '57', '63', '70', '70']);
  assert.ok(texts({ labels: 'both' }).some((t) => t.text === 'Test 30'));
  assert.ok(texts({ labels: (n) => `${n.name}: ${n.incoming}/${n.outgoing}` }).some((t) => t.text === 'Test: 25/30'));
  assert.deepEqual(texts({ labels: false }), []);
  // 120 px wide: 6 px a letter leaves room for no name beside the 16 px nodes.
  assert.deepEqual(texts({}, { ...size, width: 120 }), []);
  // 40 px tall: nodes sit closer than a label's 12 px, so some labels go and the rest keep 12 px apart in each column.
  const short = texts({}, { ...size, height: 40 });
  assert.ok(short.length > 0 && short.length < 8, `${short.length} labels`);
  for (const [i, a] of short.entries()) for (const b of short.slice(i + 1)) if (a.x === b.x) assert.ok(Math.abs(a.y - b.y) >= 12, `${a.text} and ${b.text}`);
});

test('points: nodes column by column, top to bottom, then links by source; two tables; the name counts the flow', () => {
  const d = draw();
  const points = d.shown[0]!.points;
  const drawn = nodes(d);
  assert.equal(points.length, 8 + 13);
  const boxes = Array.from({ length: 8 }, (_, i) => points.box(i));
  for (let i = 1; i < 8; i++) assert.ok(boxes[i]!.x > boxes[i - 1]!.x || (boxes[i]!.x === boxes[i - 1]!.x && boxes[i]!.y > boxes[i - 1]!.y), `node point ${i} follows ${i - 1}`);
  const names = boxes.map((_, i) => points.label(i));
  for (const [i, name] of names.entries()) {
    assert.deepEqual(points.box(i), { x: drawn.get(name)!.x, y: drawn.get(name)!.y, width: drawn.get(name)!.width, height: drawn.get(name)!.height });
    assert.deepEqual(points.values(i), [Math.max(...FLOWS[name]!)]);
  }
  assert.equal(points.say(names.indexOf('Test')), 'Test, Hours: in 25, out 30');
  const all = links(d);
  all.forEach((l, k) => {
    assert.equal(points.label(8 + k), `${l.from} to ${l.to}`);
    assert.equal(points.say(8 + k), `${l.from} to ${l.to}, Hours: ${l.value}`);
    assert.deepEqual(points.shape!(8 + k), l.band.d, 'the cursor outlines the band');
    if (k > 0) assert.ok(names.indexOf(l.from) >= names.indexOf(all[k - 1]!.from), `link ${k} by source`);
  });
  const [nodeTable, linkTable] = tablesOf(d.shown, 'Flow', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual([nodeTable!.caption, nodeTable!.rows.head], ['Hours: nodes', ['Node', 'In', 'Out']]);
  assert.deepEqual([linkTable!.caption, linkTable!.rows.head], ['Hours: links', ['Source', 'Target', 'Hours']]);
  assert.deepEqual(Array.from({ length: 8 }, (_, i) => nodeTable!.rows.row(i)[0]), names, 'node rows in point order');
  assert.deepEqual(all.map((l) => [l.from, l.to, l.value]).sort(), rows.map((r) => [r.from, r.to, r.hours]).sort());
  assert.equal(d.shown[0]!.entry.kind.describe(d.shown[0]!.entry.state), 'Hours: 8 nodes, 13 links, total flow 127');
  assert.deepEqual(d.shown[0]!.entry.kind.legend(d.shown[0]!.entry.state), []);
});

test('links that carry nothing read as an empty plot', () => {
  const d = draw({}, [link('A', 'B', 0)]);
  assert.equal(d.empty, true);
  assert.deepEqual(d.marks, []);
  assert.deepEqual(tablesOf(d.shown, 'Flow', DEFAULT_PLOT_MESSAGES), []);
});
