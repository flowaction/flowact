import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Id } from '@flowact/data';
import { nodeSizes } from '../src/view/sizes.ts';

const taken = (height: number, ...ids: Id[]) => new Map(ids.map((id) => [id, { width: 160, height }] as const));

test('a node not measured counts with the estimate, which follows the measured ones only when it is far off', () => {
  const sizes = nodeSizes({ width: 160, height: 48 });
  assert.equal(sizes.set(taken(48, 1, 2)), false, 'nothing changed');
  assert.equal(sizes.set(taken(56, 1)), true);
  assert.deepEqual([sizes.of(1).height, sizes.of(3).height], [56, 48], 'a mean of 52 is near 48');
  assert.equal(sizes.set(taken(120, 1, 2)), true);
  assert.deepEqual(sizes.of(3), { width: 160, height: 120 });
  sizes.prune((id) => id === 2);
  sizes.set(taken(30, 2));
  assert.equal(sizes.of(1).height, 30, 'a removed node is forgotten, and counts no more');
});
