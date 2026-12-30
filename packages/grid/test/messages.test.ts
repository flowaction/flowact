import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_MESSAGES, type GridMessages, type GridOptions } from '../src/index.ts';

test('a partial table type-checks as the messages option; a member of the wrong type does not', () => {
  const partial: Partial<GridMessages> = { retry: 'Erneut', filled: (n) => `${n} Zellen gefüllt` };
  const options: Pick<GridOptions<unknown>, 'messages'> = { messages: partial };
  // @ts-expect-error a function member takes no string
  const wrong: Partial<GridMessages> = { filled: 'gefüllt' };
  assert.equal(options.messages?.retry, 'Erneut');
  assert.equal(typeof wrong.filled, 'string');
});

test('undo and redo announce the wording Gantt and Kanban use', () => {
  assert.deepEqual([DEFAULT_MESSAGES.history('undo'), DEFAULT_MESSAGES.history('redo')], ['Undone', 'Redone']);
});

test('English counts take the singular for 1 and the plural otherwise', () => {
  const m = DEFAULT_MESSAGES;
  assert.deepEqual([m.rowsSelected(1), m.rowsSelected(2), m.rowsSelected(0)], ['1 row selected', '2 rows selected', '0 rows selected']);
  assert.deepEqual([m.rangeSelected(1, 1), m.rangeSelected(2, 2)], ['1 row by 1 column selected', '2 rows by 2 columns selected']);
  assert.deepEqual([m.rangesSelected(2, 1), m.rangesSelected(2, 2)], ['2 ranges, 1 cell selected', '2 ranges, 2 cells selected']);
  assert.deepEqual([m.filled(1), m.filled(2)], ['Filled 1 cell', 'Filled 2 cells']);
  assert.match(m.fillMode(1, 1), /^Fill mode from 1 row by 1 column\. /);
  assert.match(m.fillMode(2, 2), /^Fill mode from 2 rows by 2 columns\. /);
  assert.deepEqual(
    [m.fillTarget(1, true), m.fillTarget(2, true), m.fillTarget(1, false), m.fillTarget(2, false)],
    ['Fill 1 row down', 'Fill 2 rows down', 'Fill 1 column right', 'Fill 2 columns right'],
  );
  assert.deepEqual([m.copied(1, 1), m.copied(2, 2)], ['Copied 1 row by 1 column', 'Copied 2 rows by 2 columns']);
  assert.deepEqual([m.maxSort(1), m.maxSort(2)], ['The server sorts by at most 1 column', 'The server sorts by at most 2 columns']);
  assert.deepEqual(
    [m.pasted(1, [], 1, 0), m.pasted(2, [], 0, 2), m.pasted(2, [], 1, 1)],
    [
      'Pasted 1 cell; 1 row did not fit and was left out',
      'Pasted 2 cells; 2 columns did not fit and were left out',
      'Pasted 2 cells; 1 row and 1 column did not fit and were left out',
    ],
  );
});

test('in a right-to-left grid the fill wording names the arrows and the side as the user sees them', () => {
  const m = DEFAULT_MESSAGES;
  assert.equal(
    m.fillMode(2, 2, true),
    'Fill mode from 2 rows by 2 columns. Shift with ArrowDown or ArrowLeft extends the fill, Shift with ArrowUp or ArrowRight shrinks it, Enter fills, Escape cancels.',
  );
  assert.match(m.fillMode(2, 2, false), /ArrowDown or ArrowRight extends the fill, Shift with ArrowUp or ArrowLeft shrinks/);
  assert.deepEqual(
    [m.fillTarget(1, false, true), m.fillTarget(2, false, true), m.fillTarget(2, true, true), m.fillTarget(0, false, true)],
    ['Fill 1 column left', 'Fill 2 columns left', 'Fill 2 rows down', 'Nothing to fill'],
  );
});
