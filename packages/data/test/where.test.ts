// `refuseWhere`: what a server takes of a filter tree. A tree is all or nothing, so the first part the server cannot
// apply refuses the whole of it, and a caller that gets a refusal sends no tree at all.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { refuseWhere, type FilterNode, type QuerySupport } from '@flowact/data';

const support = (where?: QuerySupport['where']): QuerySupport => ({
  sort: ['name'],
  maxSort: 1,
  filter: { name: ['contains', 'equals'], cost: ['number'], due: ['date', 'blank'] },
  ...(where && { where }),
});
const full = support({ groups: ['and', 'or'], depth: 2, not: true });
const name: FilterNode = { kind: 'condition', key: 'name', filter: { kind: 'text', op: 'contains', value: 'kim' } };
const cost: FilterNode = { kind: 'condition', key: 'cost', filter: { kind: 'number', min: 10 } };
const due: FilterNode = { kind: 'condition', key: 'due', filter: { kind: 'date', from: '2026-01-01' } };

test('a server that declares no tree refuses every tree', () => {
  assert.deepEqual(refuseWhere(name, undefined), { reason: 'where' });
  assert.deepEqual(refuseWhere(name, support()), { reason: 'where' });
  assert.deepEqual(refuseWhere({ kind: 'and', nodes: [] }, support()), { reason: 'where' });
});

test('a tree of declared keys, operators, groups and depth is taken whole', () => {
  assert.equal(refuseWhere(name, full), null);
  assert.equal(refuseWhere({ kind: 'or', nodes: [name, { kind: 'and', nodes: [cost, due] }] }, full), null);
  assert.equal(refuseWhere({ ...name, not: true } as FilterNode, full), null);
  assert.equal(refuseWhere({ kind: 'and', nodes: [] }, full), null, 'an empty group asks the server for nothing');
});

test('a condition names the key the server cannot filter by', () => {
  const region: FilterNode = { kind: 'condition', key: 'region', filter: { kind: 'set', values: ['North'] } };
  assert.deepEqual(refuseWhere(region, full), { reason: 'key', key: 'region' });
  assert.deepEqual(refuseWhere({ kind: 'or', nodes: [name, region] }, full), { reason: 'key', key: 'region' });
  const inherited: FilterNode = { kind: 'condition', key: 'constructor', filter: { kind: 'blank', blank: true } };
  assert.deepEqual(refuseWhere(inherited, full), { reason: 'key', key: 'constructor' }, 'own keys of `filter` only');
});

test('an operator or kind outside the key list refuses the tree', () => {
  const startsWith: FilterNode = { kind: 'condition', key: 'name', filter: { kind: 'text', op: 'startsWith', value: 'k' } };
  assert.deepEqual(refuseWhere(startsWith, full), { reason: 'filter', key: 'name' });
  const blankCost: FilterNode = { kind: 'condition', key: 'cost', filter: { kind: 'blank', blank: true } };
  assert.deepEqual(refuseWhere(blankCost, full), { reason: 'filter', key: 'cost' });
});

test('not, group kind and depth are refused on their own', () => {
  const noNot = support({ groups: ['and', 'or'], depth: 2 });
  assert.deepEqual(refuseWhere({ ...name, not: true } as FilterNode, noNot), { reason: 'not', key: 'name' });
  const andOnly = support({ groups: ['and'], depth: 2, not: true });
  assert.deepEqual(refuseWhere({ kind: 'or', nodes: [name] }, andOnly), { reason: 'group' });
  assert.equal(refuseWhere({ kind: 'and', nodes: [name] }, andOnly), null);
  const flat = support({ groups: ['and', 'or'], depth: 1, not: true });
  assert.equal(refuseWhere({ kind: 'or', nodes: [name, cost] }, flat), null, 'one group fits depth 1');
  assert.deepEqual(refuseWhere({ kind: 'or', nodes: [name, { kind: 'and', nodes: [cost, due] }] }, flat), { reason: 'depth' });
  assert.deepEqual(refuseWhere({ kind: 'and', nodes: [{ kind: 'or', nodes: [{ kind: 'and', nodes: [name] }] }] }, full), { reason: 'depth' }, 'depth 2 takes two groups, not three');
});
