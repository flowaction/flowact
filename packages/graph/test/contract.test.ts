import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Id, type Relation, type RelationField, type Store } from '@flowact/data';
import { layered, listEdges, readGraph, storeEdges, type GraphEdge } from '@flowact/graph';
import { pointOf, sizeOf, withSize } from '../src/contract.ts';
import { sceneOf } from '../src/view/scene.ts';

interface Task {
  readonly id: Id;
  readonly name?: string;
  readonly after?: readonly Relation[];
  readonly up?: Id;
}
interface Link {
  readonly id: number;
  readonly from?: Id;
  readonly to?: Id;
  readonly label?: string;
  readonly note?: string;
}

const tasks = (...records: Task[]): Store<Task> => createStore({ getId: (t) => t.id, records });
const links = (...records: Link[]): Store<Link> => createStore({ getId: (l) => l.id, records });
const ends = (edges: readonly GraphEdge[]) => edges.map((e) => [e.id, e.source, e.target, e.kind]);

test('listEdges reads each list entry as one edge in store order, owner as target for in and as source for out', () => {
  const store = tasks({ id: 'a' }, { id: 'b', after: [{ source: 'a' }, { source: 'x', kind: 'SS' }] }, { id: 'c', after: [{ source: 'b' }] });
  assert.deepEqual(ends(listEdges(store, (t) => t.id, 'after').read()), [
    ['b:0', 'a', 'b', undefined],
    ['b:1', 'x', 'b', 'SS'],
    ['c:0', 'b', 'c', undefined],
  ]);
  assert.deepEqual(ends(listEdges(store, (t) => t.id, 'after', { points: 'out' }).read()), [
    ['b:0', 'b', 'a', undefined],
    ['b:1', 'b', 'x', 'SS'],
    ['c:0', 'c', 'b', undefined],
  ]);
});

test('listEdges connect appends one entry to the owner list in one undoable user transaction', () => {
  const store = tasks({ id: 'a', name: 'A' }, { id: 'b', name: 'B', after: [{ source: 'z', kind: 'keep' }] });
  const before = store.get('b')!.after!;
  const edges = listEdges(store, (t) => t.id, 'after');
  const seen: string[] = [];
  store.subscribe((tx) => seen.push(tx.origin));
  assert.equal(edges.writable, true);
  assert.equal(edges.connect('a', 'b', 'SS'), null);
  assert.deepEqual(store.get('b'), { id: 'b', name: 'B', after: [{ source: 'z', kind: 'keep' }, { source: 'a', kind: 'SS' }] });
  assert.equal(store.get('b')!.after![0], before[0], 'the other entry is the same object');
  assert.equal(edges.connect('b', 'a'), null);
  assert.deepEqual(store.get('a'), { id: 'a', name: 'A', after: [{ source: 'b' }] }, 'a record without a list gets a new one');
  assert.deepEqual(seen, ['user', 'user']);
  store.undo();
  assert.deepEqual(store.get('a'), { id: 'a', name: 'A' });
  const out = listEdges(store, (t) => t.id, 'after', { points: 'out' });
  assert.equal(out.connect('a', 'b'), null);
  assert.deepEqual(store.get('a')!.after, [{ source: 'b' }], 'out writes into the source record');
});

test('a refused connect leaves the store as it was: self, duplicate of the same kind, cycle on an acyclic accessor', () => {
  const store = tasks({ id: 'a' }, { id: 'b', after: [{ source: 'a' }] }, { id: 'c', after: [{ source: 'b', kind: 'FS' }] });
  const edges = listEdges(store, (t) => t.id, 'after');
  const acyclic = listEdges(store, (t) => t.id, 'after', { acyclic: true });
  const version = store.version;
  assert.deepEqual(edges.connect('a', 'a'), { kind: 'self' });
  assert.deepEqual(edges.connect('a', 'b'), { kind: 'duplicate' });
  assert.deepEqual(edges.connect('b', 'c', 'FS'), { kind: 'duplicate' });
  assert.deepEqual(acyclic.connect('c', 'a'), { kind: 'cycle', path: ['a', 'b', 'c'] });
  assert.equal(store.version, version);
  assert.equal(edges.connect('a', 'b', 'SS'), null, 'another kind between the same ends is saved');
  assert.equal(edges.connect('c', 'a'), null, 'a cycle is saved when the accessor is not acyclic');
});

test('listEdges disconnect and setKind find the entry through read(), so a numeric owner id is not parsed from the edge id', () => {
  const store = tasks({ id: 1 }, { id: 2, after: [{ source: 1 }, { source: 9, kind: 'SS' }, { source: 3, kind: 'FF', lag: 5 } as Relation] }, { id: 3 });
  const edges = listEdges(store, (t) => t.id, 'after');
  const kept = store.get(2)!.after![1];
  assert.equal(edges.disconnect('2:0'), null);
  assert.deepEqual(store.get(2)!.after, [{ source: 9, kind: 'SS' }, { source: 3, kind: 'FF', lag: 5 }]);
  assert.equal(store.get(2)!.after![0], kept, 'the entries left are the same objects');
  assert.deepEqual(ends(edges.read()), [
    ['2:0', 9, 2, 'SS'],
    ['2:1', 3, 2, 'FF'],
  ]);
  assert.equal(edges.setKind('2:1', 'SF'), null);
  assert.deepEqual(store.get(2)!.after![1], { source: 3, kind: 'SF', lag: 5 }, 'the other keys of the entry stay');
  assert.equal(edges.setKind('2:1', undefined), null);
  assert.deepEqual(store.get(2)!.after![1], { source: 3, lag: 5 }, 'no kind removes the key');
  store.transact((d) => d.update(2, { after: [...store.get(2)!.after!, { source: 3, kind: 'SS' }] }));
  assert.deepEqual(edges.setKind('2:1', 'SS'), { kind: 'duplicate' });
  assert.throws(() => edges.disconnect('7:0'), RangeError);
  const colon = tasks({ id: 'a:1', after: [{ source: 'b' }, { source: 'c' }] }, { id: 'b' }, { id: 'c' });
  assert.equal(listEdges(colon, (t) => t.id, 'after').disconnect('a:1:1'), null, 'an owner id with a colon');
  assert.deepEqual(colon.get('a:1')!.after, [{ source: 'b' }]);
});

test('listEdges writes through a RelationField and lets a beforeCommit refusal throw with the store unchanged', () => {
  const field: RelationField<Task> = { read: (t) => t.after, write: (t, after) => ({ ...t, after, name: 'written' }) };
  const store = tasks({ id: 'a' }, { id: 'b' });
  const edges = listEdges(store, (t) => t.id, field);
  assert.equal(edges.connect('a', 'b'), null);
  assert.deepEqual(store.get('b'), { id: 'b', after: [{ source: 'a' }], name: 'written' });
  store.beforeCommit(() => {
    throw new Error('refused by hook');
  });
  const version = store.version;
  assert.throws(() => edges.connect('b', 'a'), /refused by hook/);
  assert.equal(store.version, version);
});

test('storeEdges reads one edge per record with both ends, and writes the edge store', () => {
  const store = links({ id: 1, from: 'a', to: 'b', note: 'n' }, { id: 2, to: 'b' }, { id: 3, from: 'b', to: 'c', label: 'yes' });
  let next = 10;
  const edges = storeEdges(store, { id: (l) => l.id, source: 'from', target: 'to', kind: 'label', create: (e) => ({ id: next++, from: e.source, to: e.target, ...(e.kind === undefined ? {} : { label: e.kind }) }) });
  assert.deepEqual(ends(edges.read()), [
    ['1', 'a', 'b', undefined],
    ['3', 'b', 'c', 'yes'],
  ]);
  assert.equal(edges.writable, true);
  assert.deepEqual(edges.connect('a', 'b'), { kind: 'duplicate' });
  assert.equal(edges.connect('c', 'a', 'no'), null);
  assert.deepEqual(store.get(10), { id: 10, from: 'c', to: 'a', label: 'no' });
  assert.equal(edges.setKind('1', 'maybe'), null);
  assert.deepEqual(store.get(1), { id: 1, from: 'a', to: 'b', note: 'n', label: 'maybe' });
  assert.equal(edges.disconnect('3'), null);
  assert.equal(store.has(3), false);
  store.undo();
  assert.equal(store.has(3), true);
  assert.deepEqual(storeEdges(store, { id: (l) => l.id, source: 'from', target: 'to' }, { acyclic: true }).read().length, 3);
});

test('storeEdges without create is read-only, and setKind without a kind field is read-only', () => {
  const store = links({ id: 1, from: 'a', to: 'b' });
  const version = store.version;
  const ro = storeEdges(store, { id: (l) => l.id, source: 'from', target: 'to', kind: 'label' });
  assert.equal(ro.writable, false);
  assert.deepEqual(ro.connect('b', 'c'), { kind: 'read-only' });
  assert.deepEqual(ro.disconnect('1'), { kind: 'read-only' });
  assert.deepEqual(ro.setKind('1', 'x'), { kind: 'read-only' });
  const noKind = storeEdges(store, { id: (l) => l.id, source: 'from', target: 'to', create: (e) => ({ id: 2, from: e.source, to: e.target }) });
  assert.deepEqual(noKind.setKind('1', 'x'), { kind: 'read-only' });
  assert.equal(store.version, version);
  const acyclic = storeEdges(store, { id: (l) => l.id, source: 'from', target: 'to', create: (e) => ({ id: 2, from: e.source, to: e.target }) }, { acyclic: true });
  assert.deepEqual(acyclic.connect('b', 'a'), { kind: 'cycle', path: ['a', 'b'] });
});

test('subscribe calls back on every transaction of the edge store until removed', () => {
  const store = tasks({ id: 'a' }, { id: 'b' });
  const edges = listEdges(store, (t) => t.id, 'after');
  let calls = 0;
  const off = edges.subscribe(() => calls++);
  edges.connect('a', 'b');
  off();
  edges.connect('b', 'a');
  assert.equal(calls, 1);
});

test('readGraph lists nodes in source order, splits outside edges, and roots a missing parent and a parent cycle', () => {
  const store = tasks(
    { id: 'r' },
    { id: 'a', up: 'r', after: [{ source: 'gone' }] },
    { id: 'b', up: 'a', after: [{ source: 'a' }] },
    { id: 'm', up: 'missing' },
    { id: 'x', up: 'y' },
    { id: 'y', up: 'x' },
    { id: 'z', up: 'y' },
    { id: 's', up: 's' },
  );
  const read = readGraph(store, { id: (t) => t.id, parent: 'up', edges: listEdges(store, (t) => t.id, 'after') });
  assert.deepEqual(read.nodes, ['r', 'a', 'b', 'm', 'x', 'y', 'z', 's']);
  assert.deepEqual(ends(read.edges), [['b:0', 'a', 'b', undefined]]);
  assert.deepEqual(ends(read.outside), [['a:0', 'gone', 'a', undefined]]);
  assert.deepEqual([...read.parent], [
    ['a', 'r'],
    ['b', 'a'],
    ['z', 'y'],
  ]);
  const childFirst = tasks({ id: 'z', up: 'y' }, { id: 'x', up: 'y' }, { id: 'y', up: 'x' });
  assert.deepEqual([...readGraph(childFirst, { id: (t) => t.id, parent: 'up' }).parent], [['z', 'y']], 'a walk entering a cycle from its child still parents the child');
  const none = readGraph({ ids: () => ['a'], get: (id) => store.get(id) }, { id: (t) => t.id });
  assert.deepEqual(none, { nodes: ['a'], edges: [], outside: [], parent: new Map() });
});

test('a point or size has a value only when both numbers are finite, through keys or one accessor', () => {
  type Box = { x?: number; y?: number; w?: number; h?: number; at?: { x: number; y: number } };
  const keys = { x: 'x', y: 'y' } as const;
  assert.deepEqual(pointOf<Box>({ x: 1, y: 2 }, keys), { x: 1, y: 2 });
  assert.equal(pointOf<Box>({ x: 1 }, keys), undefined);
  assert.equal(pointOf<Box>({ x: 1, y: Number.NaN }, keys), undefined);
  assert.deepEqual(pointOf<Box>({ at: { x: 0, y: -3 } }, { read: (b) => b.at, write: (b) => b }), { x: 0, y: -3 });
  assert.deepEqual(sizeOf<Box>({ w: 10, h: 20 }, { width: 'w', height: 'h' }), { width: 10, height: 20 });
  assert.equal(sizeOf<Box>({ w: 10, h: Infinity }, { width: 'w', height: 'h' }), undefined);
});

test('a negative size reads as no size', () => {
  type Box = { id: number; w?: number; h?: number; size?: { width: number; height: number } };
  const keys = { width: 'w', height: 'h' } as const;
  assert.equal(sizeOf<Box>({ id: 0, w: -1, h: 20 }, keys), undefined);
  assert.equal(sizeOf<Box>({ id: 0, size: { width: 10, height: -0.5 } }, { read: (b) => b.size, write: (b) => b }), undefined);
  assert.deepEqual(sizeOf<Box>({ id: 0, w: 0, h: 0 }, keys), { width: 0, height: 0 }, 'zero is a size');
  const store = createStore<Box>({ getId: (b) => b.id, records: [{ id: 1, w: -40, h: 30 }, { id: 2 }] });
  const scene = sceneOf(store, { id: (b) => b.id, size: keys }, { width: 160, height: 48 });
  assert.deepEqual([scene.layout.nodes.get(1)!.width, scene.layout.nodes.get(1)!.height], [160, 48], 'the view lays the node out at the default size');
});

test("a store with ids 1 and '1' and an edge each lays out and disconnects each edge separately", () => {
  const store = tasks({ id: 1, after: [{ source: 2 }] }, { id: '1', after: [{ source: 2, kind: 'SS' }] }, { id: 2 });
  const edges = listEdges(store, (t) => t.id, 'after');
  assert.deepEqual(ends(edges.read()), [
    ['1:0', 2, 1, undefined],
    ['1:0#1', 2, '1', 'SS'],
  ]);
  const read = readGraph(store, { id: (t) => t.id, edges });
  const laid = layered({ nodes: read.nodes.map((id) => ({ id, width: 40, height: 20 })), edges: read.edges });
  assert.deepEqual([...laid.edges.keys()], ['1:0', '1:0#1'], 'layered places both edges');
  assert.equal(edges.setKind('1:0#1', 'FF'), null);
  assert.deepEqual([store.get(1)!.after, store.get('1')!.after], [[{ source: 2 }], [{ source: 2, kind: 'FF' }]], 'setKind reaches the string owner alone');
  assert.equal(edges.disconnect('1:0'), null);
  assert.deepEqual([store.get(1)!.after, store.get('1')!.after], [[], [{ source: 2, kind: 'FF' }]], 'disconnect removes the number owner entry alone');
  assert.deepEqual(ends(edges.read()), [['1:0', 2, '1', 'FF']], 'with no collision left the id is the Gantt link id');
});

test("storeEdges ids that String() makes equal take the listEdges #1 suffix and layered places both", () => {
  const store = createStore<{ readonly id: Id; readonly from: Id; readonly to: Id; readonly label?: string }>({
    getId: (l) => l.id,
    records: [{ id: 1, from: 'a', to: 'b' }, { id: '1', from: 'b', to: 'c', label: 'SS' }],
  });
  const edges = storeEdges(store, { id: (l) => l.id, source: 'from', target: 'to', kind: 'label', create: (e) => ({ id: 9, from: e.source, to: e.target }) });
  const laid = layered({ nodes: ['a', 'b', 'c'].map((id) => ({ id, width: 40, height: 20 })), edges: edges.read() });
  assert.deepEqual(ends(edges.read()), [
    ['1', 'a', 'b', undefined],
    ['1#1', 'b', 'c', 'SS'],
  ]);
  assert.deepEqual([...laid.edges.keys()], ['1', '1#1'], 'layered places both edges');
  assert.equal(edges.setKind('1#1', 'FF'), null);
  assert.deepEqual([store.get(1)!.label, store.get('1')!.label], [undefined, 'FF'], 'setKind reaches the string id record alone');
  assert.equal(edges.disconnect('1'), null);
  assert.deepEqual(ends(edges.read()), [['1', 'b', 'c', 'FF']], 'disconnect removes the number id record alone, and the id is plain again');
});

test('withSize writes the size field alone, through keys or an accessor', () => {
  const r: { id: number; title: string; w?: number; h?: number; extra: boolean } = { id: 1, title: 'A', w: 10, extra: true };
  assert.deepEqual(withSize(r, { width: 'w', height: 'h' }, { width: 30, height: 40 }), { id: 1, title: 'A', w: 30, h: 40, extra: true });
  const box = { id: 2, box: { width: 1, height: 2 } };
  const field = { read: (b: typeof box) => b.box, write: (b: typeof box, s: { width: number; height: number } | undefined) => ({ ...b, box: s! }) };
  assert.deepEqual(withSize(box, field, { width: 5, height: 6 }), { id: 2, box: { width: 5, height: 6 } });
});
