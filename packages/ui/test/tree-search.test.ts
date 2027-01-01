import assert from 'node:assert/strict';
import { test } from 'node:test';
import { treeSearch, treeSelectMerge } from '../src/tree-select.ts';

const ITEMS = [
  { value: 'eu', label: 'Europe', children: [{ value: 'fr', label: 'France', children: [{ value: 'ly', label: 'Lyon' }, { value: 'or', label: 'Orléans' }] }, { value: 'mt', label: 'Malta' }] },
  { value: 'mn', label: 'Moon' },
];

test('a search leaves what it finds, all below a found branch, and the branches above', () => {
  assert.deepEqual(treeSearch(ITEMS, ' orleans '), { items: [{ ...ITEMS[0], children: [{ ...ITEMS[0]!.children![0], children: [{ value: 'or', label: 'Orléans' }] }] }], expanded: ['fr', 'eu'], count: 1 });
  assert.deepEqual(treeSearch(ITEMS, 'france').items, [{ ...ITEMS[0], children: [ITEMS[0]!.children![0]] }]);
  assert.equal(treeSearch(ITEMS, 'x').count, 0);
});

test('a press in a searched tree keeps what the search hides', () => {
  const shown = treeSearch(ITEMS, 'lyon').items;
  assert.deepEqual(treeSelectMerge(ITEMS, shown, ['or', 'mn', 'gone'], ['ly'], 'leaf'), ['gone', 'ly', 'or', 'mn']);
  assert.deepEqual(treeSelectMerge(ITEMS, shown, ['or', 'mn'], ['ly'], 'trunk'), ['fr', 'mn']);
  assert.deepEqual(treeSelectMerge(ITEMS, shown, ['mt', 'or'], ['ly'], 'trunk'), ['eu']);
  assert.deepEqual(treeSelectMerge(ITEMS, shown, ['mt', 'or'], ['ly'], 'branch'), ['eu', 'fr', 'ly', 'or', 'mt']);
  assert.deepEqual(treeSelectMerge(ITEMS, shown, ['eu'], [], 'trunk'), ['or', 'mt']);
});
