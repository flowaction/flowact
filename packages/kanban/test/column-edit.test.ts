import assert from 'node:assert/strict';
import test from 'node:test';
import { moved } from '../src/column-edit.ts';
import { DEFAULT_COLUMN_MESSAGES } from '../src/column-messages.ts';

test('a column goes to its place among the others', () => {
  const list = ['a', 'b', 'c', 'd'];
  assert.deepEqual(moved(list, 0, 3), ['b', 'c', 'd', 'a']);
  assert.deepEqual(moved(list, 3, 0), ['d', 'a', 'b', 'c']);
  assert.deepEqual(moved(list, 1, 2), ['a', 'c', 'b', 'd']);
  assert.deepEqual(moved(list, 2, 2), list);
});

test('a refusal says the reason of the app, or that there is one', () => {
  assert.equal(DEFAULT_COLUMN_MESSAGES.columnRefused('Done', 'Done stays last'), 'Done stays last');
  assert.match(DEFAULT_COLUMN_MESSAGES.columnRefused('Done', ''), /Done/);
});
