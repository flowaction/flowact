// A resource whose capacity changes over time: the load, the free time, the overlap refusal, and leveling follow it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { autoSchedule, freeRuns, minuteFromCivil, overAllocated, overlapOf, OverlapRefusal, refuseOverlap, resourceLoad, type Assignment, type Capacity, type LoadItem, type Minute } from '@flowact/scheduling';
import { office } from './projects.ts';

const at = (day: number, hour = 8) => minuteFromCivil({ year: 2026, month: 11, day, hour });
/** Two people in the week of Monday 2026-11-02, one from the next week on. */
const crew: Capacity = [{ end: at(9, 0), units: 2 }, { start: at(9, 0), units: 1 }];
const weeks = [{ start: at(2, 0), end: at(9, 0) }, { start: at(9, 0), end: at(16, 0) }];
const both: LoadItem[] = [{ units: 2, start: at(2), end: at(13, 17), calendar: office }];
const WEEK = 5 * 480;

test('two assigned over two weeks overbook only the week with one', () => {
  const load = resourceLoad(both, weeks, office, crew);
  assert.deepEqual(load, [{ load: 2 * WEEK, available: 2 * WEEK }, { load: 2 * WEEK, available: WEEK }]);
  assert.deepEqual(load.map((w) => overAllocated(w.load, w.available)), [false, true]);
});

test('a period across the change adds both stretches, and time in no interval has no units', () => {
  const span = [{ start: at(5, 0), end: at(11, 0) }];
  assert.equal(resourceLoad([], span, office, crew)[0]!.available, (2 * 2 + 2) * 480);
  assert.equal(resourceLoad([], span, office, [{ start: at(6, 0), end: at(7, 0), units: 3 }])[0]!.available, 3 * 480);
});

test('free time and the first overlap are cut where the capacity changes', () => {
  const one: LoadItem[] = [{ units: 1, start: at(2), end: at(13, 17), calendar: office }];
  const free = freeRuns(one, office, crew, 1, { start: at(6, 0), end: at(10, 0) });
  assert.deepEqual(free, [{ start: at(6), end: at(6, 12) }, { start: at(6, 13), end: at(6, 17) }]);
  assert.deepEqual(overlapOf([], both, office, crew), { start: at(9), end: at(9, 12) });
  assert.equal(overlapOf(one, one, office, 2), undefined);
});

interface Rec { id: string; start: Minute; end: Minute; team: readonly Assignment[] }
const resources = { records: createStore<{ id: string }>({ getId: (r) => r.id, records: [{ id: 'crew' }] }), capacity: () => crew };
const open = (records: Rec[]) => createStore<Rec>({ getId: (r) => r.id, records });
const team = [{ resource: 'crew' }];

test('refuseOverlap lets two share the first week and refuses the second', () => {
  const store = open([{ id: 'a', start: at(2), end: at(13, 17), team }, { id: 'b', start: at(3), end: at(3, 17), team: [] }]);
  refuseOverlap(store, { resources, assignments: 'team', span: (r) => r, calendar: () => office });
  store.transact((d) => d.update('b', (r) => ({ ...r, team })));
  assert.throws(() => store.transact((d) => d.update('b', (r) => ({ ...r, start: at(10), end: at(10, 17) }))), OverlapRefusal);
});

test('leveling clears the week with one and leaves the week with two', () => {
  const store = open([
    { id: 'a', start: at(2), end: at(3, 17), team },
    { id: 'b', start: at(2), end: at(3, 17), team },
    { id: 'c', start: at(9), end: at(9, 17), team },
    { id: 'd', start: at(9), end: at(9, 17), team },
  ]);
  const auto = autoSchedule(store, { start: 'start', end: 'end', assignments: 'team' }, { project: { start: at(2) }, calendar: office, resources });
  const days = Array.from({ length: 14 }, (_, i) => ({ start: at(2 + i, 0), end: at(3 + i, 0) }));
  const result = auto.level({ periods: days });
  assert.ok(result.ok);
  assert.deepEqual(store.ids().map((id) => store.get(id)!.start), [at(2), at(2), at(9), at(10)]);
});
