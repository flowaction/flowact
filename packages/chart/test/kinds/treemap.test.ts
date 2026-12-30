import assert from 'node:assert/strict';
import { test } from 'node:test';
import { squarify } from '../../src/kinds/treemap-layout.ts';
import { treemap, type TreemapOptions } from '../../src/kinds/treemap.ts';
import type { Box } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { keepAt, tablesOf } from '../../src/plot/points.ts';

const number = new Intl.NumberFormat('en-US');
const size = { width: 400, height: 200, rtl: false, measure: (t: string) => t.length * 6 };
interface Row {
  readonly id: string | number;
  readonly up?: string | number | null;
  readonly hours?: number | null;
  readonly name?: string;
}
// Build (60) holds API 30, UI 20, Docs 10; Test (30) holds Unit 18, E2E 12; Ops 10 is a top-level leaf.
const rows: Row[] = [
  { id: 'build', name: 'Build' },
  { id: 'api', up: 'build', hours: 30, name: 'API' },
  { id: 'ui', up: 'build', hours: 20, name: 'UI' },
  { id: 'docs', up: 'build', hours: 10, name: 'Docs' },
  { id: 'test', name: 'Test', hours: 999 },
  { id: 'e2e', up: 'test', hours: 12, name: 'E2E' },
  { id: 'unit', up: 'test', hours: 18, name: 'Unit' },
  { id: 'ops', hours: 10, name: 'Ops' },
];
const plot = (o: Partial<TreemapOptions<Row>> = {}, r: readonly Row[] = rows, s: Partial<typeof size> = {}) =>
  drawPlot(prepare([treemap<Row>({ node: 'id', parent: 'up', value: 'hours', category: 'name', label: 'Hours', ...o })], r, {}, number, DEFAULT_PLOT_MESSAGES), { ...size, ...s });
const rects = (d: ReturnType<typeof plot>) => d.marks.flatMap((m) => (m.kind === 'rect' && m.item ? [m] : []));
const close = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;
const area = (b: Box) => b.width * b.height;
const aspect = (b: Box) => Math.max(b.width / b.height, b.height / b.width);
const within = (inner: Box, outer: Box, by = 0) =>
  inner.x >= outer.x + by - 1e-9 && inner.y >= outer.y + by - 1e-9 && inner.x + inner.width <= outer.x + outer.width - by + 1e-9 && inner.y + inner.height <= outer.y + outer.height - by + 1e-9;
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
/** Park-Miller, so random fixtures repeat. */
const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('the paper example lays out rows by hand', () => {
  // Bruls, Huizing and van Wijk (2000), figure 4: 6, 6, 4, 3, 2, 2, 1 in a 6 x 4 box. Column 6, 6 (3 wide), row 4, 3
  // (7/3 high), then 2, 2, and 1 in columns of the 3 x 5/3 that is left (1.2, 1.2, and 0.6 wide).
  const got = squarify([6, 6, 4, 3, 2, 2, 1], { x: 0, y: 0, width: 6, height: 4 });
  const want = [
    [0, 0, 3, 2],
    [0, 2, 3, 2],
    [3, 0, 12 / 7, 7 / 3],
    [3 + 12 / 7, 0, 9 / 7, 7 / 3],
    [3, 7 / 3, 1.2, 5 / 3],
    [4.2, 7 / 3, 1.2, 5 / 3],
    [5.4, 7 / 3, 0.6, 5 / 3],
  ];
  got.forEach((b, i) => assert.ok([b.x, b.y, b.width, b.height].every((v, k) => close(v, want[i]![k]!)), `box ${i}: ${JSON.stringify(b)}`));
});

test('leaf areas are proportional to values and tile their parent', () => {
  const d = plot({ padding: 0, labels: false });
  const boxes = d.shown[0]!.points;
  const at = Object.fromEntries(Array.from({ length: boxes.length }, (_, i) => [boxes.label(i), boxes.box(i)]));
  const whole = { x: 2, y: 2, width: 396, height: 196 };
  const total = 100;
  // Top-level nodes tile the area less its 2 px rim.
  for (const [name, v] of [['Build', 60], ['Test', 30], ['Ops', 10]] as const) assert.ok(close(area(at[name]!), (area(whole) * v) / total, 1e-6), `${name}: ${area(at[name]!)}`);
  const family = { Build: [['API', 30], ['UI', 20], ['Docs', 10]], Test: [['Unit', 18], ['E2E', 12]] } as const;
  for (const [parent, kids] of Object.entries(family)) {
    const p = at[parent]!;
    const sum = kids.reduce((s, [, v]) => s + v, 0);
    const boxesOf = kids.map(([k]) => at[`${parent} / ${k}`]!);
    kids.forEach(([k, v], j) => {
      assert.ok(close(area(boxesOf[j]!) / area(p), v / sum, 1e-9), `${parent} / ${k}: area share`);
      assert.ok(within(boxesOf[j]!, p), `${parent} / ${k}: inside its parent`);
    });
    assert.ok(close(boxesOf.reduce((s, b) => s + area(b), 0), area(p), 1e-6), `${parent}: children cover it`);
    for (let a = 0; a < boxesOf.length; a++) for (let b = a + 1; b < boxesOf.length; b++) assert.ok(overlap(boxesOf[a]!, boxesOf[b]!) < 1e-9, `${parent}: no overlap`);
  }
  // Drawn rects are the point boxes, parents before their children.
  const drawn = rects(d);
  assert.deepEqual(drawn.map((r) => r.item!.index), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(Array.from({ length: boxes.length }, (_, i) => boxes.label(i)), ['Build', 'Build / API', 'Build / UI', 'Build / Docs', 'Test', 'Test / Unit', 'Test / E2E', 'Ops'], 'depth first, largest first');
});

/**
 * The rows of `boxes` as the paper lays them: each along the shorter side of what is left of `box`, from its corner,
 * taking boxes until their long sides fill that side.
 */
function rowsOf(boxes: readonly Box[], box: Box): { row: Box[]; side: number }[] {
  const out: { row: Box[]; side: number }[] = [];
  let left = box;
  for (let k = 0; k < boxes.length; ) {
    const across = left.width <= left.height;
    const side = across ? left.width : left.height;
    const row: Box[] = [];
    for (let len = 0; k < boxes.length && len < side - 1e-6; k++) {
      const b = boxes[k]!;
      assert.ok(close(across ? b.y : b.x, across ? left.y : left.x, 1e-6), `box ${k} starts its row at the corner`);
      row.push(b);
      len += across ? b.width : b.height;
    }
    const t = across ? row[0]!.height : row[0]!.width;
    left = across ? { ...left, y: left.y + t, height: left.height - t } : { ...left, x: left.x + t, width: left.width - t };
    out.push({ row, side });
  }
  return out;
}

/** The worst aspect ratio of a row of `areas` laid along a side `side` long. */
const worst = (areas: readonly number[], side: number) => {
  const s = areas.reduce((a, b) => a + b, 0);
  return Math.max(...areas.map((a) => Math.max((side * side * a) / (s * s), (s * s) / (side * side * a))));
};

/** Slice and dice: every value a strip across the longer side. */
const sliceDice = (values: readonly number[], b: Box): Box[] => {
  const total = values.reduce((a, c) => a + c, 0);
  let at = 0;
  return values.map((v) => {
    const share = v / total;
    const out = b.width >= b.height ? { x: b.x + at * b.width, y: b.y, width: share * b.width, height: b.height } : { x: b.x, y: b.y + at * b.height, width: b.width, height: share * b.height };
    at += share;
    return out;
  });
};

test('aspect ratios stay under the squarified bound', () => {
  const next = random(11);
  for (const [n, w, h] of [[7, 600, 400], [40, 600, 400], [300, 400, 600], [1000, 900, 300]] as const) {
    const values = Array.from({ length: n }, () => Math.floor(next() * 100) + 1).sort((a, b) => b - a);
    const box = { x: 0, y: 0, width: w, height: h };
    const boxes = squarify(values, box);
    const rows = rowsOf(boxes, box);
    // The bound: a row took each value that did not raise its worst ratio, and stopped at the first that would have.
    let k = 0;
    rows.forEach(({ row, side }, r) => {
      const areas = row.map(area);
      for (let m = 1; m < areas.length; m++) assert.ok(worst(areas.slice(0, m + 1), side) <= worst(areas.slice(0, m), side) + 1e-9, `n ${n} row ${r}: value ${m} did not raise its worst ratio`);
      k += row.length;
      if (r < rows.length - 1) assert.ok(worst([...areas, area(boxes[k]!)], side) > worst(areas, side) - 1e-9, `n ${n} row ${r}: the next value would have raised it`);
    });
    const mean = (bs: readonly Box[]) => bs.reduce((s, b) => s + aspect(b), 0) / bs.length;
    const dice = sliceDice(values, box);
    assert.ok(mean(boxes) < mean(dice), `n ${n}: mean ratio ${mean(boxes)} under slice-and-dice ${mean(dice)}`);
    assert.ok(Math.max(...boxes.map(aspect)) <= Math.max(...dice.map(aspect)), `n ${n}: worst ratio under slice-and-dice`);
  }
});

test('padding keeps siblings and their parent edge apart, per depth', () => {
  for (const [padding, top, inner] of [[4, 4, 4], [[6, 2], 6, 2]] as const) {
    const points = plot({ padding, labels: false }).shown[0]!.points;
    const at = Object.fromEntries(Array.from({ length: points.length }, (_, i) => [points.label(i), points.box(i)]));
    const tops = ['Build', 'Test', 'Ops'].map((n) => at[n]!);
    for (const b of tops) assert.ok(within(b, { x: 2, y: 2, width: 396, height: 196 }, top), `${padding}: top level ${top} px in from the rim`);
    const gap = (a: Box, b: Box) => Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width), b.y - (a.y + a.height), a.y - (b.y + b.height));
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) assert.ok(gap(tops[a]!, tops[b]!) >= top - 1e-9, `${padding}: top-level gap`);
    const api = at['Build / API']!;
    const ui = at['Build / UI']!;
    assert.ok(within(api, at.Build!, inner) && within(ui, at.Build!, inner), `${padding}: children ${inner} px inside Build`);
    assert.ok(close(gap(api, ui), inner, 1e-9), `${padding}: siblings ${inner} px apart`);
  }
});

test('zero and missing leaves keep their points and rows and draw nothing', () => {
  const r = [...rows, { id: 'idle', up: 'test', hours: 0, name: 'Idle' }, { id: 'tbd', up: 'test', hours: null, name: 'TBD' }];
  const d = plot({ padding: 0, labels: false }, r);
  const points = d.shown[0]!.points;
  const names = Array.from({ length: points.length }, (_, i) => points.label(i));
  assert.deepEqual(names.slice(4, 9), ['Test', 'Test / Unit', 'Test / E2E', 'Test / Idle', 'Test / TBD'], 'empty leaves come last among their siblings, in row order');
  for (const i of [7, 8]) {
    assert.equal(area(points.box(i)), 0, `${names[i]}: an empty box`);
    assert.ok(!rects(d).some((m) => m.item!.index === i), `${names[i]}: no rect`);
  }
  assert.deepEqual([points.text(7), points.text(8), points.values(8)], [['0'], ['No value'], [null]]);
  assert.equal(points.say(8), 'Test / TBD, Hours: No value');
  const before = plot({ padding: 0, labels: false }).shown[0]!.points;
  assert.ok(close(area(points.box(5)), area(before.box(5))), 'the other leaves keep their area');
  const [table] = tablesOf(d.shown, 'Hours', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(table!.rows.head, ['Path', 'Hours']);
  assert.deepEqual(Array.from({ length: table!.rows.length }, (_, i) => table!.rows.row(i)), [
    ['Build', '60'],
    ['Build / API', '30'],
    ['Build / UI', '20'],
    ['Build / Docs', '10'],
    ['Test', '30'],
    ['Test / Unit', '18'],
    ['Test / E2E', '12'],
    ['Test / Idle', '0'],
    ['Test / TBD', 'No value'],
    ['Ops', '10'],
  ]);
  const all = plot({}, [{ id: 'a', hours: 0 }, { id: 'b', hours: null }]);
  assert.equal(all.empty, true, 'a treemap without a total reads as empty');
});

test('labels fit their box or are left out, and a parent head pushes its children down', () => {
  const d = plot({ padding: 0 });
  const points = d.shown[0]!.points;
  const texts = d.marks.flatMap((m) => (m.kind === 'text' ? [m] : []));
  const at = (name: string) => texts.find((t) => t.text === name);
  for (const parent of ['Build', 'Test']) {
    const i = Array.from({ length: points.length }, (_, k) => k).find((k) => points.label(k) === parent)!;
    const b = points.box(i);
    assert.deepEqual([at(parent)?.x, at(parent)?.y, at(parent)?.fill], [b.x + 4, b.y + 12, undefined], `${parent}: head text in the text color`);
    const kids = Array.from({ length: points.length }, (_, k) => k).filter((k) => points.label(k).startsWith(`${parent} /`));
    for (const k of kids) assert.ok(points.box(k).y >= b.y + 16 - 1e-9, `${points.label(k)} sits under the 16 px head`);
    const kidsArea = kids.reduce((s, k) => s + area(points.box(k)), 0);
    assert.ok(close(kidsArea, b.width * (b.height - 16), 1e-6), `${parent}: the children tile the box below the head`);
  }
  for (const t of texts) {
    const i = Array.from({ length: points.length }, (_, k) => k).find((k) => points.label(k).split(' / ').at(-1) === t.text)!;
    const b = points.box(i);
    assert.ok(t.text.length * 6 + 8 <= b.width && b.height >= 16, `${t.text} fits its box`);
  }
  // At 160 px wide every leaf is too narrow for "Docs" (4 x 6 + 8 = 32 px) or shorter than a line.
  const narrow = plot({ padding: 0 }, rows, { width: 160, height: 120 });
  const leafTexts = narrow.marks.flatMap((m) => (m.kind === 'text' && m.fill !== undefined ? [m.text] : []));
  const np = narrow.shown[0]!.points;
  for (let i = 0; i < np.length; i++) {
    const name = np.label(i).split(' / ').at(-1)!;
    const fits = name.length * 6 + 8 <= np.box(i).width && np.box(i).height >= 16;
    if (np.label(i).includes(' / ') || name === 'Ops') assert.equal(leafTexts.includes(name), fits, `${name} drawn only where it fits`);
  }
  assert.deepEqual(plot({ labels: false }).marks.filter((m) => m.kind === 'text'), [], 'labels: false draws no text');
  const byDepth = plot({ padding: 0, labels: (n) => (n.depth === 0 ? '' : `${n.name} ${n.value}`) });
  const words = byDepth.marks.flatMap((m) => (m.kind === 'text' ? [m.text] : []));
  assert.ok(words.includes('API 30') && !words.includes('Build'), 'a function picks text per depth; an empty text has no head');
  assert.ok(byDepth.shown[0]!.points.box(1).y < 2 + 16, 'without a head the children start at the parent top');
});

test('leaves take their top-level slot color, a single color, or the color map', () => {
  const fills = (o: Partial<TreemapOptions<Row>>) => Object.fromEntries(rects(plot(o)).map((r) => [r.item!.index, r.fill]));
  const slot = fills({});
  assert.deepEqual([slot[1], slot[3], slot[5], slot[7]], ['var(--fs-chart-series-1,var(--fs-chart-1,#257de0))', 'var(--fs-chart-series-1,var(--fs-chart-1,#257de0))', 'var(--fs-chart-series-2,var(--fs-chart-2,#f47230))', 'var(--fs-chart-series-3,var(--fs-chart-3,#00b894))']);
  assert.deepEqual([slot[0], slot[4]], ['var(--fs-chart-surface,var(--fs-bg,#fff))', 'var(--fs-chart-surface,var(--fs-bg,#fff))'], 'parents are outlines');
  assert.deepEqual(fills({ color: '#123456' })[6], '#123456');
  const map = { type: 'piecewise' as const, thresholds: [0, 15, 40], colors: ['#eee', '#333'] };
  const mapped = fills({ colorMap: map });
  assert.deepEqual([mapped[1], mapped[2], mapped[3], mapped[7]], ['#333', '#333', '#eee', '#eee']);
  const legend = (o: Partial<TreemapOptions<Row>>) => { const p = prepare([treemap<Row>({ node: 'id', parent: 'up', value: 'hours', category: 'name', ...o })], rows, {}, number, DEFAULT_PLOT_MESSAGES); return p.entries[0]!.kind.legend(p.entries[0]!.state); };
  assert.deepEqual(legend({}).map((e) => e.text), ['Build', 'Test', 'Ops']);
  assert.deepEqual(legend({ colorMap: map }).map((e) => [e.text, e.fill]), [['0 to 15', '#eee'], ['15 to 40', '#333']]);
  const labels = plot({ padding: 0 }).marks.flatMap((m) => (m.kind === 'text' && m.fill !== undefined ? [[m.text, m.fill]] : []));
  assert.deepEqual(labels.find(([t]) => t === 'API'), ['API', '#000'], 'black on #257de0: contrast 5.1 against 4.1 for white');
  // Ops outgrows Build: the order changes, the colors stay with the nodes.
  const grown = rects(plot({}, rows.map((r) => (r.id === 'ops' ? { ...r, hours: 500 } : r))));
  assert.deepEqual([grown[0]!.fill, grown[1]!.fill], ['var(--fs-chart-series-3,var(--fs-chart-3,#00b894))', 'var(--fs-chart-surface,var(--fs-bg,#fff))'], 'Ops is drawn first and keeps the third slot');
  assert.equal(grown.find((m) => m.item!.index === 2)!.fill, 'var(--fs-chart-series-1,var(--fs-chart-1,#257de0))', 'Build / API keeps the first slot');
});

test('arrow keys move to siblings, the parent, and the first child', () => {
  const d = plot();
  const { entry } = d.shown[0]!;
  const move = (from: number, key: string) => entry.kind.move!(entry.state, from, key);
  // 0 Build, 1 API, 2 UI, 3 Docs, 4 Test, 5 Unit, 6 E2E, 7 Ops.
  assert.deepEqual([move(0, 'ArrowRight'), move(4, 'ArrowRight'), move(7, 'ArrowRight')], [4, 7, 7], 'next top-level sibling, staying at the last');
  assert.deepEqual([move(7, 'ArrowLeft'), move(4, 'ArrowLeft'), move(0, 'ArrowLeft')], [4, 0, 0]);
  assert.deepEqual([move(1, 'ArrowRight'), move(3, 'ArrowRight'), move(2, 'ArrowLeft'), move(1, 'ArrowLeft')], [2, 3, 1, 1], 'siblings stay among siblings');
  assert.deepEqual([move(0, 'ArrowDown'), move(4, 'ArrowDown'), move(2, 'ArrowDown')], [1, 5, 2], 'first child; a leaf stays');
  assert.deepEqual([move(6, 'ArrowUp'), move(3, 'ArrowUp'), move(0, 'ArrowUp')], [4, 0, 0], 'parent; a top-level node stays');
  assert.equal(move(0, 'Home'), undefined, 'Home and End are the default');
  const points = d.shown[0]!.points;
  assert.equal(points.say(5), 'Test / Unit, Hours: 18');
  assert.equal(entry.kind.describe(entry.state), 'Hours: 6 leaves, total 100, largest Build');
});

test('rows it cannot draw are refused', () => {
  const refuse = (r: Row[], message: string) => assert.throws(() => plot({}, r), { name: 'RangeError', message });
  refuse([{ id: 'a', hours: 1 }, { id: 'a', hours: 2 }], 'treemap treemap-1 has two rows for node a');
  refuse([{ id: 'a', up: 'nobody', hours: 1 }], 'treemap treemap-1 node a has no parent nobody');
  refuse([{ id: 'r', hours: 1 }, { id: 'a', up: 'b' }, { id: 'b', up: 'a', hours: 1 }], 'treemap treemap-1 node a has no top-level ancestor: its parents form a cycle');
  refuse([{ id: 'a', up: 'a', hours: 1 }], 'treemap treemap-1 node a has no top-level ancestor: its parents form a cycle');
  refuse([{ id: 'a', hours: -1 }], 'treemap treemap-1 has a negative value for node a');
  refuse([{ id: 1, hours: 1 }, { id: '1', hours: 2 }], 'treemap treemap-1 has two rows for node 1');
  const two = () => prepare([treemap<Row>({ node: 'id', parent: 'up', value: 'hours' }), treemap<Row>({ node: 'id', parent: 'up', value: 'hours' })], rows, {}, number, DEFAULT_PLOT_MESSAGES);
  assert.throws(two, { name: 'RangeError', message: 'a plot draws one treemap, not 2' });
  // A negative value on a parent row is not read: its value is its leaves' total.
  assert.doesNotThrow(() => plot({}, [{ id: 'p', hours: -5 }, { id: 'c', up: 'p', hours: 1 }]));
  // Number ids and an empty parent text work; a name that is a number is written in the plot's locale.
  const p = plot({ category: (r) => (r.id === 1 ? 1234.5 : undefined) }, [{ id: 1, up: '', hours: 1 }, { id: 2, up: 1, hours: 2 }, { id: 3, up: '1', hours: 3 }]).shown[0]!.points;
  assert.deepEqual([p.label(0), p.label(1), p.label(2)], ['1,234.5', '1,234.5 / 3', '1,234.5 / 2'], 'parent text "1" finds node 1');
  // A parent whose leaves have no value has none either.
  const blank = plot({}, [...rows, { id: 'later' }, { id: 'tbd2', up: 'later', hours: null }]).shown[0]!.points;
  assert.deepEqual([blank.label(8), blank.text(8), blank.values(8)], ['later', ['No value'], [null]]);
  // Padding that is not a finite number is 0.
  assert.deepEqual(plot({ padding: Number.NaN, labels: false }).shown[0]!.points.box(1), plot({ padding: 0, labels: false }).shown[0]!.points.box(1));
});

test('rtl mirrors every rect and label', () => {
  const l = plot();
  const r = plot({}, rows, { rtl: true });
  const lr = rects(l);
  assert.equal(rects(r).length, lr.length);
  rects(r).forEach((m, i) => assert.deepEqual([m.x, m.y, m.width, m.height], [400 - lr[i]!.x - lr[i]!.width, lr[i]!.y, lr[i]!.width, lr[i]!.height], `rect ${i}`));
  const [lt, rt] = [l, r].map((d) => d.marks.flatMap((m) => (m.kind === 'text' ? [m] : [])));
  assert.ok(lt!.length > 0 && rt!.length === lt!.length);
  rt!.forEach((t, i) => assert.deepEqual([t.x, t.anchor], [400 - lt![i]!.x, 'end'], t.text));
});

test('10,000 leaves draw one rect each with their point, and tile the area', () => {
  const big: Row[] = [];
  const next = random(5);
  for (let g = 0; g < 100; g++) {
    big.push({ id: `g${g}` });
    for (let k = 0; k < 100; k++) big.push({ id: `g${g}-${k}`, up: `g${g}`, hours: Math.floor(next() * 100) + 1 });
  }
  const d = plot({ padding: 0, labels: false }, big, { width: 1200, height: 600 });
  const drawn = rects(d);
  assert.equal(drawn.length, 10_100, 'every leaf and group, each an item rect, past the 10,000 canvas threshold');
  assert.equal(d.shown[0]!.points.length, 10_100);
  const leaves = drawn.filter((m) => m.fill !== 'var(--fs-chart-surface,var(--fs-bg,#fff))');
  assert.ok(close(leaves.reduce((s, m) => s + m.width * m.height, 0), 1196 * 596, 1e-3), 'leaves cover the area');
  const total = big.reduce((s, r) => s + (r.hours ?? 0), 0);
  const points = d.shown[0]!.points;
  for (const i of [1, 2, 5050, 10_099]) {
    if (points.label(i).includes(' / ')) assert.ok(close(area(points.box(i)) / (1196 * 596), points.values(i)[0]! / total, 1e-9), `${points.label(i)}: its share`);
  }
});

test('the cursor stays on its node when new values reorder the preorder', () => {
  const before = plot();
  const now = plot({}, rows.map((r) => (r.id === 'e2e' ? { ...r, hours: 40 } : r)));
  const name = (d: ReturnType<typeof plot>, i: number) => d.shown[0]!.points.label(i);
  const unit = Array.from({ length: before.shown[0]!.points.length }, (_, i) => i).find((i) => name(before, i) === 'Test / Unit')!;
  const kept = keepAt({ series: 0, index: unit }, before.shown, now.shown)!;
  assert.notEqual(kept.index, unit, 'E2E now comes before Unit in the preorder');
  assert.equal(name(now, kept.index), 'Test / Unit', 'the cursor is on the same node');
});
