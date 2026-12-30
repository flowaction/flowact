import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sameValue } from '@flowact/data';

test('Dates compare by time, arrays and plain objects by their entries, anything else by Object.is', () => {
  assert.equal(sameValue(new Date(5), new Date(5)), true);
  assert.equal(sameValue(new Date(5), new Date(6)), false);
  assert.equal(sameValue(new Date(Number.NaN), new Date(Number.NaN)), true);
  assert.equal(sameValue([1, [2, { a: new Date(3) }]], [1, [2, { a: new Date(3) }]]), true);
  assert.equal(sameValue([1, 2], [1, 2, 3]), false);
  assert.equal(sameValue({ a: 1, b: undefined }, { a: 1, c: undefined }), false);
  assert.equal(sameValue({ a: 1 }, Object.assign(Object.create(null), { a: 1 })), true);
  assert.equal(sameValue([1], { 0: 1 }), false);
  assert.equal(sameValue(Number.NaN, Number.NaN), true);
  assert.equal(sameValue(0, -0), false);
  assert.equal(sameValue(new Map([[1, 2]]), new Map([[1, 2]])), false, 'a class instance compares by identity');
  assert.equal(sameValue(new Date(5), 5), false);
});

test('cyclic values compare by shape and do not throw', () => {
  const cycle = (n: number) => {
    const o: { n: number; self?: unknown; list: unknown[] } = { n, list: [] };
    o.self = o;
    o.list.push(o, [o]);
    return o;
  };
  assert.equal(sameValue(cycle(1), cycle(1)), true);
  assert.equal(sameValue(cycle(1), cycle(2)), false);
  const a: unknown[] = [];
  a.push(a);
  const b: unknown[] = [[]];
  assert.equal(sameValue(a, b), false, 'a cycle against a finite value');
});
