import assert from 'node:assert/strict';
import { test } from 'node:test';
import { padded } from '../src/view/animation.ts';

const line = (...xs: number[]) => xs.map((x) => ({ x, y: 0 }));

test('a path gets more points in its middle, and its ends stay its ends', () => {
  assert.deepEqual(padded(line(0, 9), 4), line(0, 9, 9, 9));
  assert.deepEqual(padded(line(0, 3, 6, 9), 6), line(0, 3, 6, 6, 6, 9));
  const path = line(0, 3, 6, 9);
  assert.equal(padded(path, 4), path);
  assert.equal(padded(path, 2), path);
});
