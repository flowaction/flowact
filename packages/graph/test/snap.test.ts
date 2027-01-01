import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Id } from '@flowact/data';
import type { NodeBox } from '@flowact/graph';
import { lineOf, lineUp, spread } from '../src/view/snap.ts';

const box = (x: number, y: number, width = 100, height = 40): NodeBox => ({ x, y, width, height });
const all = (...list: NodeBox[]) => new Map<Id, NodeBox>(list.map((b, i) => [i, b]));

test('a node lines up edge to edge and center to center, at the nearest line within reach', () => {
  const others = all(box(0, 0), box(300, 200, 60, 40));
  assert.deepEqual(lineOf(box(4, 100), others, 'x', -6, 6), { at: 0, stop: 0, id: 0, d: -4 });
  assert.equal(lineOf(box(7, 100), others, 'x', -6, 6), undefined);
  assert.deepEqual(lineOf(box(102, 100), others, 'x', -6, 6), { at: 100, stop: 0, id: 0, d: -2 }, 'a start at an end');
  assert.deepEqual(lineOf(box(281, 100), others, 'x', -6, 6), { at: 330, stop: 1, id: 1, d: -1 }, 'centers');
  assert.equal(lineOf(box(48, 100), others, 'x', -3, 3), undefined, 'an edge at a center is no line');
  assert.equal(lineOf(box(0, 190), all(box(0, 0), box(0, 200)), 'x', -6, 6)!.id, 1, 'of two on the same line the nearer');
  assert.equal(lineOf(box(-10, 100), others, 'x', 0.5, 9.5), undefined, 'only what lies within the step');
});

test('align uses the box around the nodes, and distribute keeps the first and the last', () => {
  const nodes = all(box(10, 0), box(200, 90, 50, 20), box(60, 300, 80, 100));
  assert.deepEqual([...lineUp(nodes, 'start').at.values()], [10, 10, 10]);
  assert.deepEqual([...lineUp(nodes, 'end').at.values()], [150, 200, 170]);
  assert.deepEqual([...lineUp(nodes, 'center').at.values()], [80, 105, 90]);
  assert.deepEqual(lineUp(nodes, 'bottom'), { axis: 'y', at: new Map([[0, 360], [1, 380], [2, 300]]) });
  assert.deepEqual(spread(nodes, 'y'), new Map([[0, 0], [1, 160], [2, 300]]), 'gaps of 120');
  assert.deepEqual(spread(all(box(0, 0), box(10, 0), box(50, 0)), 'x'), new Map([[0, 0], [1, 25], [2, 50]]), 'nodes that overlap do so evenly');
});
