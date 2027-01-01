// The row order a move writes: which records get a new key, and when a whole list is keyed again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ORDER_KEYS } from '@flowact/dom/internal';
import { planRowMove, rankedIds, rankingOf } from '../src/order.ts';

interface Item { readonly id: string; readonly rank?: string; readonly parent?: string | null }
const source = (items: readonly Item[]) => ({ ids: () => items.map((r) => r.id), get: (id: string | number) => items.find((r) => r.id === id) });
const ranking = rankingOf<Item>({ field: 'rank', parent: 'parent' });
const plan = (items: readonly Item[], moved: readonly string[], target: string, place: 'before' | 'after' | 'into') => {
  const s = source(items);
  const by = (id: string | number) => s.get(id) as Item;
  return planRowMove(rankedIds(s, ranking), moved, target, place, (id) => by(id).parent ?? null, (id) => ranking.rank(by(id)), ORDER_KEYS);
};

test('ids follow the key by code unit, those without one last in source order', () => {
  assert.deepEqual(rankedIds(source([{ id: 'x' }, { id: 'a', rank: 'a0' }, { id: 'y' }, { id: 'z', rank: 'Zz' }]), ranking), ['z', 'a', 'x', 'y']);
});

test('a move writes the moved records alone, between their new neighbors', () => {
  const items = [{ id: 'a', rank: 'a0' }, { id: 'b', rank: 'a1' }, { id: 'c', rank: 'a2' }, { id: 'd', rank: 'a3' }];
  const move = plan(items, ['c', 'd'], 'a', 'after');
  assert.deepEqual([...(move?.ranks.keys() ?? [])], ['c', 'd']);
  const [c, d] = [...(move?.ranks.values() ?? [])] as [string, string];
  assert.ok('a0' < c && c < d && d < 'a1');
  assert.equal(plan(items, ['b'], 'a', 'after'), null, 'the row is there already');
});

test('records without keys get even keys on the first move, and a new parent holds the row first', () => {
  const items: Item[] = [{ id: 'a' }, { id: 'b' }, { id: 'c', parent: 'a' }];
  assert.deepEqual([...(plan(items, ['b'], 'a', 'before')?.ranks ?? [])], [['b', 'a0'], ['a', 'a1']]);
  const into = plan(items, ['b'], 'a', 'into');
  assert.equal(into?.parent, 'a');
  assert.deepEqual([...(into?.ranks ?? [])], [['b', 'a0'], ['c', 'a1']]);
});
