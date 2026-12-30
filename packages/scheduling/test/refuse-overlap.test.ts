import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Store } from '@flowact/data';
import { OverlapRefusal, refuseOverlap, WorkCalendar, type Assignment, type Minute, type OverlapOptions } from '@flowact/scheduling';

interface Task {
  readonly id: string;
  readonly start?: number;
  readonly end?: number;
  readonly who?: readonly Assignment[];
}
interface Person {
  readonly id: string;
  readonly capacity?: number;
  readonly calendar?: string;
}

const H = 60;
/** 2026-03-02, a Monday, 00:00. */
const MONDAY = Date.UTC(2026, 2, 2) / 60_000;
const at = (hour: number) => MONDAY + hour * H;
const office = new WorkCalendar({ week: Array.from({ length: 7 }, () => [[540, 1020]] as const) });

function setup(tasks: Task[], people: Person[] = [{ id: 'p' }, { id: 'q', capacity: 2 }, { id: 'o', calendar: 'office' }], extra: Partial<OverlapOptions<Task, Person>> = {}) {
  const store = createStore<Task>({ getId: (t) => t.id, records: tasks });
  const staff = createStore<Person>({ getId: (p) => p.id, records: people });
  const stop = refuseOverlap(store, {
    resources: { records: staff, capacity: (p) => p.capacity, calendar: (p) => p.calendar },
    calendars: new Map([['office', office]]),
    assignments: 'who',
    span: (t) => (t.start === undefined || t.end === undefined ? undefined : { start: t.start as Minute, end: t.end as Minute }),
    ...extra,
  });
  return { store, stop };
}

/** The refusal `write` raises, after checking it left the store as it was. */
function refused(store: Store<Task>, write: Parameters<Store<Task>['transact']>[0]): OverlapRefusal {
  const version = store.version;
  const before = store.ids().map((id) => store.get(id));
  let error: unknown;
  try {
    store.transact(write);
  } catch (err) {
    error = err;
  }
  assert.ok(error instanceof OverlapRefusal, `refused with OverlapRefusal, got ${String(error)}`);
  assert.equal(store.version, version, 'no write');
  assert.deepEqual(store.ids().map((id) => store.get(id)), before, 'records unchanged');
  return error;
}

test('an API transaction that double-books a resource throws OverlapRefusal naming the record, resource, and first overlap, and writes nothing', () => {
  const { store } = setup([{ id: 'a', start: at(9), end: at(11), who: [{ resource: 'p' }] }, { id: 'b', start: at(13), end: at(14), who: [{ resource: 'p' }] }]);
  const err = refused(store, (d) => d.update('b', { start: at(10), end: at(12) }));
  assert.deepEqual([err.record, err.resource, err.start, err.end, err.code], ['b', 'p', at(10), at(11), 'overlap']);
  assert.equal(store.canUndo, false);
  refused(store, (d) => d.add({ id: 'c', start: at(8), end: at(9.5), who: [{ resource: 'p' }] }));
  refused(store, (d) => d.update('b', { who: [{ resource: 'p' }], start: at(10.5), end: at(10.75) }));
});

test('touching ends, half units, capacity 2, and other resources are written; a third booking at capacity 2 is refused', () => {
  const { store } = setup([{ id: 'a', start: at(9), end: at(11), who: [{ resource: 'p', units: 0.5 }, { resource: 'q' }] }]);
  store.transact((d) => d.add({ id: 'b', start: at(11), end: at(12), who: [{ resource: 'p' }] }));
  store.transact((d) => d.add({ id: 'c', start: at(9), end: at(11), who: [{ resource: 'p', units: 0.5 }, { resource: 'q' }] }));
  assert.equal(store.size, 3);
  const err = refused(store, (d) => d.add({ id: 'd', start: at(10), end: at(10.5), who: [{ resource: 'q' }] }));
  assert.deepEqual([err.resource, err.start, err.end], ['q', at(10), at(10.5)]);
});

test('the resource calendar limits the check: an overlap outside its working time is written', () => {
  const { store } = setup([{ id: 'a', start: at(6), end: at(8), who: [{ resource: 'o' }] }]);
  store.transact((d) => d.add({ id: 'b', start: at(7), end: at(10), who: [{ resource: 'o' }] }));
  assert.equal(store.size, 2, 'a and b overlap only from 7:00 to 8:00, before office hours start at 9:00');
  const err = refused(store, (d) => d.add({ id: 'c', start: at(9.5), end: at(11), who: [{ resource: 'o' }] }));
  assert.deepEqual([err.start, err.end], [at(9.5), at(10)]);
});

test('a task calendar books only its working minutes; without one an all-day record books the whole day', () => {
  const tasks = [{ id: 'a', start: at(0), end: at(24), who: [{ resource: 'p' }] }];
  const { store } = setup(tasks, undefined, { calendar: (t) => (t.id === 'a' ? office : undefined) });
  store.transact((d) => d.add({ id: 'b', start: at(17), end: at(18), who: [{ resource: 'p' }] }));
  refused(store, (d) => d.add({ id: 'c', start: at(16), end: at(17), who: [{ resource: 'p' }] }));
  const plain = setup(tasks).store;
  refused(plain, (d) => d.add({ id: 'b', start: at(17), end: at(18), who: [{ resource: 'p' }] }));
});

test('an overlap the store already holds does not block an edit that leaves that booking as it was; moving into it is refused', () => {
  const { store } = setup([
    { id: 'a', start: at(9), end: at(11), who: [{ resource: 'p' }] },
    { id: 'b', start: at(10), end: at(12), who: [{ resource: 'p' }] },
  ]);
  store.transact((d) => d.update('b', { who: [{ resource: 'p' }, { resource: 'q' }] }));
  store.transact((d) => d.update('a', { end: at(10) }));
  refused(store, (d) => d.update('a', { end: at(10.5) }));
});

test('two records changed in one transaction are checked against each other', () => {
  const { store } = setup([{ id: 'a', start: at(9), end: at(10), who: [{ resource: 'p' }] }, { id: 'b', start: at(13), end: at(14), who: [{ resource: 'p' }] }]);
  refused(store, (d) => {
    d.update('a', { start: at(15), end: at(16) });
    d.update('b', { start: at(15.5), end: at(16.5) });
  });
  store.transact((d) => {
    d.update('a', { start: at(13), end: at(14) });
    d.update('b', { start: at(9), end: at(10) });
  });
  assert.deepEqual([store.get('a')!.start, store.get('b')!.start], [at(13), at(9)], 'a swap is written');
});

test('loads, undated records, unknown resources, and removals are not refused; the returned function removes the hook', () => {
  const { store, stop } = setup([{ id: 'a', start: at(9), end: at(11), who: [{ resource: 'p' }] }]);
  store.transact((d) => d.add({ id: 'l', start: at(9), end: at(11), who: [{ resource: 'p' }] }), { origin: 'load' });
  store.transact((d) => d.add({ id: 'u', who: [{ resource: 'p' }] }));
  store.transact((d) => d.add({ id: 'x', start: at(9), end: at(11), who: [{ resource: 'nobody' }] }));
  store.transact((d) => d.remove('l'));
  refused(store, (d) => d.update('u', { start: at(10), end: at(10.5) }));
  stop();
  store.transact((d) => d.update('u', { start: at(10), end: at(10.5) }));
  assert.equal(store.get('u')!.start, at(10));
});
