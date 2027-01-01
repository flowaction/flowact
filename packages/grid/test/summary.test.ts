import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_MESSAGES } from '../src/index.ts';
import { summaryOf } from '../src/parts/summary.ts';

const show = (n: number): string => String(n);

test('only numbers are added up, and the text says how many cells were none', () => {
  const s = summaryOf([1, 'a', null, 4, true, Number.NaN, '7']);
  assert.deepEqual(s, { cells: 7, numbers: 2, sum: 5, average: 2.5, min: 1, max: 4 });
  assert.equal(DEFAULT_MESSAGES.selectionSummary(s, show), 'Count 2 of 7 cells · Sum 5 · Average 2.5 · Min 1 · Max 4');
  assert.equal(summaryOf([0.1, 0.2]).sum, 0.3);
});

test('cells without a number have no average, minimum or maximum', () => {
  const s = summaryOf(['a']);
  assert.deepEqual(s, { cells: 1, numbers: 0, sum: 0, average: null, min: null, max: null });
  assert.equal(DEFAULT_MESSAGES.selectionSummary(s, show), '1 cell, no numbers');
  assert.equal(DEFAULT_MESSAGES.selectionSummary(summaryOf([-3, -1]), show), 'Count 2 · Sum -4 · Average -2 · Min -3 · Max -1');
});
