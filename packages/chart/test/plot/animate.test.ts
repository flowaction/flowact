import assert from 'node:assert/strict';
import { test } from 'node:test';
import { animate, identities, keyframes, MAX_ANIMATED, type Drawing } from '../../src/plot/animate.ts';
import type { Mark, PlotMark, SeriesPoints } from '../../src/plot/draw.ts';

const points = (key?: (i: number) => number): SeriesPoints => ({
  length: 3,
  head: ['v'],
  label: String,
  values: () => [1],
  text: () => ['1'],
  say: String,
  box: () => ({ x: 0, y: 0, width: 1, height: 1 }),
  ...(key && { key }),
});
const bar = (series: number, index: number, x: number, height: number): Mark => ({ kind: 'rect', x, y: 100 - height, width: 10, height, fill: '#257de0', item: { series, index } });
const px = (v: number): string => `${v}px`;

test('the last frame equals the unanimated draw list', () => {
  const pairs: [Mark, Mark][] = [
    [bar(0, 0, 10, 40), bar(0, 0, 12, 60)],
    [
      { kind: 'circle', cx: 1, cy: 2, r: 3 },
      { kind: 'circle', cx: 4, cy: 5, r: 6, opacity: 0.5 },
    ],
    [
      { kind: 'path', d: ['M', 0, 0, 'L', 10, 10] },
      { kind: 'path', d: ['M', 0, 5, 'L', 10, 20] },
    ],
  ];
  const last = pairs.map(([a, b]) => keyframes(a, b)![1]);
  assert.deepEqual(last, [
    { y: px(40), height: px(60), x: px(12) },
    { cx: px(4), cy: px(5), r: px(6), opacity: 0.5 },
    { d: 'path("M 0 5 L 10 20")' },
  ]);
  // A line moves by a transform, so its own attributes are the last frame.
  const line = keyframes({ kind: 'line', x1: 0, y1: 10, x2: 100, y2: 10 }, { kind: 'line', x1: 0, y1: 20, x2: 50, y2: 20 })!;
  assert.deepEqual(line, [{ transform: 'translate(0px, -10px) scale(2, 1)' }, { transform: 'none' }]);
});

test('a new shape fades in to its opacity, and an unchanged one does not move', () => {
  assert.deepEqual(keyframes(undefined, { kind: 'path', d: ['M', 0, 0], opacity: 0.4 }), [{ opacity: 0 }, { opacity: 0.4 }]);
  assert.deepEqual(keyframes(undefined, bar(0, 0, 0, 1)), [{ opacity: 0 }, { opacity: 1 }]);
  assert.equal(keyframes(bar(0, 0, 10, 40), bar(0, 0, 10, 40)), null);
  assert.equal(keyframes(undefined, { kind: 'text', x: 0, y: 0, text: 'a', anchor: 'start' }), null, 'text appears at once');
});

test('a path of another command structure jumps', () => {
  assert.equal(keyframes({ kind: 'path', d: ['M', 0, 0, 'L', 1, 1] }, { kind: 'path', d: ['M', 0, 0, 'C', 1, 1, 2, 2, 3, 3] }), null);
  assert.equal(keyframes({ kind: 'path', d: ['M', 0, 0, 'L', 1, 1] }, { kind: 'path', d: ['M', 0, 0, 'L', 1, 1, 'L', 2, 2] }), null);
});

test('a point keeps its identity by series id and data key, other shapes by kind, paint, and order', () => {
  const grid: Mark = { kind: 'line', x1: 0, y1: 0, x2: 1, y2: 0, stroke: '#ccc' };
  const before: Drawing = {
    marks: [grid, grid, bar(0, 0, 0, 1), bar(0, 1, 10, 2), { kind: 'text', x: 0, y: 0, text: 'a', anchor: 'start' }],
    shown: [{ id: 'hours', points: points((i) => [7, 9][i]!) }],
  };
  // The same rows in the other order, under a clip (zoom puts the series layer in one): point 0 is now row 9.
  const after: Drawing = {
    marks: [grid, { kind: 'clip', x: 0, y: 0, width: 1, height: 1, items: [bar(0, 0, 0, 2), bar(0, 1, 10, 1)] as PlotMark[] }],
    shown: [{ id: 'hours', points: points((i) => [9, 7][i]!) }],
  };
  const a = identities(before);
  const b = identities(after);
  assert.equal(a.length, 5);
  assert.equal(a[4], undefined, 'text has no identity');
  assert.equal(b[1], undefined, 'a clip has no identity');
  assert.equal(b[0], a[0], 'the first grid line pairs with the first');
  assert.notEqual(a[1], a[0], 'the second grid line is another shape');
  assert.equal(b[2], a[3], 'row 9 pairs across the reorder');
  assert.equal(b[3], a[2], 'row 7 pairs across the reorder');
  const other = identities({ ...after, shown: [{ id: 'other', points: points((i) => [9, 7][i]!) }] });
  assert.ok(!a.includes(other[2]), 'another series id is another point');
  assert.equal(identities({ marks: [bar(0, 2, 0, 1)], shown: [{ id: 'hours', points: points() }] })[0], identities({ marks: [bar(0, 2, 5, 3)], shown: [{ id: 'hours', points: points() }] })[0], 'without key, the index');
});

test('a drawing of more than MAX_ANIMATED marks draws at once; one of that many fades in', () => {
  let played = 0;
  const el = { animate: () => played++, ownerDocument: { defaultView: { CSS: { supports: () => true } } } } as unknown as Element;
  const drawing = (n: number): Drawing => ({ marks: Array.from({ length: n }, (_, i) => bar(0, i, i, 10)), shown: [{ id: 'a', points: points() }] });
  const none: Drawing = { marks: [], shown: [] };
  animate(Array.from({ length: MAX_ANIMATED + 1 }, () => el), drawing(MAX_ANIMATED + 1), none);
  assert.equal(played, 0);
  animate(Array.from({ length: MAX_ANIMATED }, () => el), drawing(MAX_ANIMATED), none);
  assert.equal(played, MAX_ANIMATED);
});
