// WBS codes on the spec's vector data, without a DOM.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Id, type Store } from '@flowact/data';
import { wbsCodes, wbsColumn } from '../src/index.ts';

interface T {
  readonly id: string;
  readonly parent?: string;
  readonly kind?: 'task' | 'summary' | 'milestone';
}

const fields = { parent: 'parent' } as const;
const DATA: T[] = [
  { id: '1', kind: 'summary' },
  { id: '11', parent: '1' },
  { id: '12', parent: '1' },
  { id: '13', parent: '1', kind: 'milestone' },
  { id: '2', kind: 'summary' },
  { id: '21', parent: '2', kind: 'summary' },
  { id: '211', parent: '21' },
  { id: '3' },
];
const make = (records = DATA): Store<T> => createStore<T>({ getId: (r) => r.id, records });
const codes = (s: Store<T>): Record<string, string> => Object.fromEntries(wbsCodes(s, fields));
const byWbs = (s: Store<T>, code: string): Id | undefined => [...wbsCodes(s, fields)].find(([, c]) => c === code)?.[0];
const move = (s: Store<T>, id: string, parent: string | undefined, index: number): void =>
  void s.transact((d) => {
    const r = d.get(id)!;
    d.remove(id);
    const { parent: _, ...rest } = r;
    d.add(parent === undefined ? rest : { ...rest, parent }, index);
  });

test('hierarchy codes in store order, summaries and milestones included; lookup by code', () => {
  const s = make();
  assert.deepEqual(codes(s), { 1: '1', 11: '1.1', 12: '1.2', 13: '1.3', 2: '2', 21: '2.1', 211: '2.1.1', 3: '3' });
  assert.deepEqual(['1', '2.1.1', '1.3', '9'].map((c) => byWbs(s, c)), ['1', '211', '13', undefined]);
});

test('insert, insert without a place, move across parents, delete, root reorder renumber with no gap', () => {
  const s = make();
  s.transact((d) => d.add({ id: '14', parent: '1' }, 1));
  assert.deepEqual([codes(s)[14], codes(s)[11], codes(s)[12], codes(s)[13]], ['1.1', '1.2', '1.3', '1.4'], 'insert at a place');
  s.transact((d) => d.add({ id: '15', parent: '1' }));
  assert.equal(codes(s)[15], '1.5', 'insert without a place goes last');
  move(s, '211', '1', s.ids().indexOf('11'));
  assert.deepEqual(['14', '211', '11', '12', '13', '15', '21'].map((id) => codes(s)[id]), ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '2.1'], 'move across parents');
  s.transact((d) => d.remove('11'));
  assert.deepEqual(['14', '211', '12', '13', '15'].map((id) => codes(s)[id]), ['1.1', '1.2', '1.3', '1.4', '1.5'], 'delete');
  move(s, '3', undefined, 0);
  assert.deepEqual(codes(s), { 3: '1', 1: '2', 14: '2.1', 211: '2.2', 12: '2.3', 13: '2.4', 15: '2.5', 2: '3', 21: '3.1' }, 'root reorder');
});

test('siblings follow store order even when a child comes before its parent; a missing parent or a cycle makes a root, as the grid tree does', () => {
  const s = make([{ id: 'b', parent: 'a' }, { id: 'a' }, { id: 'c', parent: 'gone' }, { id: 'x', parent: 'y' }, { id: 'y', parent: 'x' }, { id: 'z', parent: 'x' }]);
  assert.deepEqual(codes(s), { a: '1', b: '1.1', c: '2', x: '3', z: '3.1', y: '4' });
  assert.deepEqual(codes(make([{ id: 'p' }, { id: 'q' }])), { p: '1', q: '2' });
  assert.deepEqual(Object.fromEntries(wbsCodes(make([{ id: 'p' }, { id: 'q', parent: 'p' }]), {})), { p: '1', q: '2' }, 'no parent field: a flat list');
});

test('the column reads the codes after each store change and writes nothing', () => {
  const s = make();
  const col = wbsColumn(s, fields);
  assert.deepEqual([col.id, col.header, col.set], ['wbs', 'WBS', undefined]);
  assert.equal(wbsColumn(s, fields, { header: 'No.' }).header, 'No.');
  const value = (id: string) => col.value!(s.get(id)!);
  assert.equal(value('211'), '2.1.1');
  const before = JSON.stringify(s.ids().map((id) => s.get(id)));
  move(s, '3', undefined, 0);
  assert.deepEqual(['3', '1', '211'].map(value), ['1', '2', '3.1.1']);
  assert.equal(col.value!({ id: 'elsewhere' }), null, 'a record not in the store has no code');
  s.undo();
  assert.equal(value('211'), '2.1.1');
  assert.equal(JSON.stringify(s.ids().map((id) => s.get(id))), before, 'reading the column left the records as they were');
});
