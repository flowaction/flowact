import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bar } from '../../src/kinds/bar.ts';
import { pie } from '../../src/kinds/pie.ts';
import type { Box, PathData, SeriesPoints } from '../../src/plot/draw.ts';
import { hitIndex, insidePath, type HitSeries } from '../../src/plot/hit.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';

/** Points with the given boxes, and outlines when given. */
const points = (boxes: readonly Box[], shapes?: readonly PathData[]): SeriesPoints => ({
  length: boxes.length,
  head: ['v'],
  label: (i) => `#${i}`,
  values: () => [0],
  text: () => ['0'],
  say: (i) => `#${i}`,
  box: (i) => boxes[i]!,
  ...(shapes && { shape: (i: number) => shapes[i]! }),
});
/** A dot of radius 4 at each center. */
const dots = (...centers: [number, number][]): SeriesPoints => points(centers.map(([x, y]) => ({ x: x - 4, y: y - 4, width: 8, height: 8 })));

test('the hit index finds the nearest mark within the radius', () => {
  const index = hitIndex([{ points: dots([100, 100], [130, 100], [300, 50]), hit: 'nearest' }], 400, false);
  assert.deepEqual(index.find(104, 103), { series: 0, index: 0 }, 'the closer of two dots');
  assert.deepEqual(index.find(120, 100), { series: 0, index: 1 }, '10 px from the second, 20 from the first');
  assert.deepEqual(index.find(300, 61.9), { series: 0, index: 2 }, 'inside the default radius: 4 px of dot and 8 more');
  assert.equal(index.find(300, 62.1), null, 'just past the radius');
  assert.equal(index.find(200, 100), null, 'between dots, out of reach of both');
  const wide = hitIndex([{ points: dots([300, 50]), hit: 'nearest', radius: 30 }], 400, false);
  assert.deepEqual(wide.find(300, 79), { series: 0, index: 0 }, 'a series radius replaces the default');
  const two = hitIndex([{ points: dots([50, 50]), hit: 'nearest' }, { points: dots([50, 50]), hit: 'nearest' }], 400, false);
  assert.deepEqual(two.find(52, 52), { series: 1, index: 0 }, 'a tie goes to the later series, drawn on top');
});

test('a shape hit needs the pointer inside the box or outline and takes the topmost', () => {
  const boxes = [
    { x: 10, y: 10, width: 40, height: 100 },
    { x: 30, y: 60, width: 40, height: 100 },
  ];
  const index = hitIndex([{ points: points(boxes), hit: 'shape' }], 200, false);
  assert.deepEqual(index.find(20, 20), { series: 0, index: 0 });
  assert.deepEqual(index.find(40, 80), { series: 0, index: 1 }, 'where boxes overlap, the later one');
  assert.equal(index.find(60, 20), null, 'outside both, however close');
  // A triangle in its box: the box's top right corner is outside the outline.
  const triangle: PathData = ['M', 100, 100, 'L', 200, 100, 'L', 100, 200, 'Z'];
  const tri = hitIndex([{ points: points([{ x: 100, y: 100, width: 100, height: 100 }], [triangle]), hit: 'shape' }], 400, false);
  assert.deepEqual(tri.find(120, 120), { series: 0, index: 0 });
  assert.equal(tri.find(190, 190), null, 'in the box, outside the outline');
});

test('an outline with curves holds the points svg fills and not the hole of a ring', () => {
  // A quarter disc of radius 100 at (0, 0), its arc one cubic.
  const k = 0.5523 * 100;
  const quarter: PathData = ['M', 0, 0, 'L', 100, 0, 'C', 100, k, k, 100, 0, 100, 'Z'];
  assert.ok(insidePath(quarter, 60, 60), 'r 85, inside the arc');
  assert.ok(!insidePath(quarter, 75, 75), 'r 106, outside the arc');
  // Two squares one inside the other, wound opposite ways: the nonzero rule leaves the inner one empty.
  const ring: PathData = ['M', 0, 0, 'L', 100, 0, 'L', 100, 100, 'L', 0, 100, 'Z', 'M', 25, 25, 'L', 25, 75, 'L', 75, 75, 'L', 75, 25, 'Z'];
  assert.ok(insidePath(ring, 10, 50));
  assert.ok(!insidePath(ring, 50, 50), 'the hole');
  assert.ok(insidePath(['M', 0, 0, 100, 0, 100, 100, 0, 100, 'Z'], 50, 50), 'numbers past M repeat as L');
});

test('an x series answers at any height with its point closest in x, and the series closest in y wins', () => {
  const lineA = dots([0, 100], [100, 50], [200, 80]);
  const lineB = dots([0, 10], [100, 20], [200, 30]);
  const index = hitIndex(
    [
      { points: lineA, hit: 'x' },
      { points: lineB, hit: 'x' },
    ],
    400,
    false,
  );
  assert.deepEqual(index.find(140, 60), { series: 0, index: 1 }, 'x 140 is nearest 100; series 0 is 10 px off in y there');
  assert.deepEqual(index.find(160, 0), { series: 1, index: 2 }, 'x 160 is nearest 200; series 1 is closer in y');
  assert.deepEqual(index.find(-50, 95), { series: 0, index: 0 }, 'past the first point');
  const mixed = hitIndex([{ points: dots([100, 50]), hit: 'x' }, { points: dots([300, 300]), hit: 'nearest' }], 400, false);
  assert.deepEqual(mixed.find(302, 300), { series: 1, index: 0 }, 'a nearest point in reach comes before an x series');
  assert.deepEqual(mixed.find(250, 250), { series: 0, index: 0 }, 'out of its reach, the x series answers');
  const over = hitIndex([{ points: points([{ x: 0, y: 0, width: 50, height: 50 }]), hit: 'shape' }, { points: dots([55, 25]), hit: 'nearest' }], 400, false);
  assert.deepEqual(over.find(48, 25), { series: 0, index: 0 }, 'the shape holding the pointer comes before a nearer dot in reach');
});

test('in a right-to-left plot the index holds the mirrored boxes, so the pointer x needs no flip', () => {
  const index = hitIndex([{ points: dots([100, 100]), hit: 'nearest' }], 400, true);
  assert.deepEqual(index.find(300, 100), { series: 0, index: 0 }, 'drawn at 400 - 100');
  assert.equal(index.find(100, 100), null);
  const triangle: PathData = ['M', 0, 0, 'L', 100, 0, 'L', 0, 100, 'Z'];
  const shaped = hitIndex([{ points: points([{ x: 0, y: 0, width: 100, height: 100 }], [triangle]), hit: 'shape' }], 400, true);
  assert.deepEqual(shaped.find(390, 10), { series: 0, index: 0 }, 'the outline mirrors with the box');
  assert.equal(shaped.find(310, 90), null);
});

test('bars drawn by the container are found where they are drawn, empty series and all', () => {
  const rows = [
    { c: 'a', v: 3, w: 1 },
    { c: 'b', v: 1, w: null },
  ];
  const p = prepare([bar({ value: 'v' }), bar({ value: 'w' })], rows, { x: [{ field: 'c' }] }, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES);
  const d = drawPlot(p, { width: 400, height: 200, rtl: false, measure: () => 10 });
  const series: HitSeries[] = d.shown.map((s) => ({ points: s.points, hit: s.entry.kind.hit }));
  const index = hitIndex(series, 400, false);
  const b = d.shown[1]!.points.box(0);
  assert.deepEqual(index.find(b.x + b.width / 2, b.y + b.height - 1), { series: 1, index: 0 });
  assert.equal(d.shown[1]!.points.length, 1, 'the empty value draws no bar');
  const top = d.shown[0]!.points.box(1);
  assert.equal(index.find(top.x + top.width / 2, top.y - 2), null, 'above a bar is not on it');
});

test('pie slices are found inside their arcs, not in the hole or the box corners, in both directions', () => {
  // Quarter slices from 12 o'clock, clockwise: a (top right), b (bottom right), c (bottom left), d (top left).
  const rows = ['a', 'b', 'c', 'd'].map((c) => ({ c, v: 1 }));
  const p = prepare([pie({ category: 'c', value: 'v', innerRadius: '50%' })], rows, {}, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES);
  for (const rtl of [false, true]) {
    const d = drawPlot(p, { width: 400, height: 400, rtl, measure: () => 10 });
    const index = hitIndex(d.shown.map((s) => ({ points: s.points, hit: s.entry.kind.hit })), 400, rtl);
    const { center } = d.layout;
    const outer = Math.min(d.layout.area.width, d.layout.area.height) / 2;
    const at = (deg: number, r: number): [number, number] => {
      const x = center.x + r * Math.sin((deg * Math.PI) / 180);
      return [rtl ? 400 - x : x, center.y - r * Math.cos((deg * Math.PI) / 180)];
    };
    const ring = outer * 0.75;
    assert.deepEqual([45, 135, 225, 315].map((deg) => index.find(...at(deg, ring))?.index), [0, 1, 2, 3], `rtl ${rtl}: each quarter in the ring`);
    assert.equal(index.find(...at(45, outer * 0.3)), null, 'the hole holds no slice');
    assert.equal(index.find(...at(45, outer * 1.3)), null, 'a box corner outside the arc holds none');
  }
});

test('100,000 points: every find equals a scan of all points', () => {
  let seed = 7;
  const random = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const centers = Array.from({ length: 50_000 }, () => [random() * 960, random() * 540] as [number, number]);
  const series: HitSeries[] = [
    { points: dots(...centers), hit: 'nearest' },
    { points: dots(...centers.map(([x, y]) => [960 - x, y] as [number, number])), hit: 'nearest' },
  ];
  const index = hitIndex(series, 960, false);
  for (let q = 0; q < 2000; q++) {
    const [x, y] = [random() * 1000 - 20, random() * 580 - 20];
    let want: { series: number; index: number } | null = null;
    let best = Infinity;
    series.forEach(({ points: p }, s) => {
      for (let i = 0; i < p.length; i++) {
        const b = p.box(i);
        const d = Math.hypot(b.x + 4 - x, b.y + 4 - y);
        if (d <= 12 && d <= best) [want, best] = [{ series: s, index: i }, d];
      }
    });
    assert.deepEqual(index.find(x, y), want, `find(${x}, ${y})`);
  }
});

test('a bar narrower than 1 px is found anywhere in its 1 px column', () => {
  const thin = (x: number, w: number) => ({ x, y: 50, width: w, height: 100 });
  const index = hitIndex([{ points: points([thin(10, 0.1), thin(10.12, 0.1), thin(40, 0.1)]), hit: 'shape' }], 400, false);
  assert.deepEqual(index.find(10.5, 100), { series: 0, index: 1 }, 'half a px past both bars: the later one, drawn on top');
  assert.deepEqual(index.find(39.6, 60), { series: 0, index: 2 }, 'inside the column around the bar at 40');
  assert.equal(index.find(40.6, 100), null, 'past the column');
  assert.equal(index.find(40, 40), null, 'above the bar');
});
