import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TimeValue } from '@flowact/time';
import { dayMarks } from '../src/date-grid.ts';
import type { DayMark } from '../src/index.ts';

const DAY = 86_400_000;
const NOV_10 = Date.UTC(2026, 10, 10) / DAY;
/** A promise of a mark with its resolve and reject, and a tick that lets its `then` callbacks run. */
function later() {
  let resolve!: (mark: DayMark | undefined) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<DayMark | undefined>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
}
const tick = () => new Promise((r) => setTimeout(r));

test('decorate is called once a day with the date-only value of its UTC midnight, however often the day is read', () => {
  const calls: TimeValue[] = [];
  const marks = dayMarks((day) => (calls.push(day), day.wall === NOV_10 * DAY ? { className: 'has-events', label: 'Has events' } : undefined), () => {});
  assert.deepEqual(marks.of(NOV_10), { className: 'has-events', label: 'Has events' });
  assert.equal(marks.of(NOV_10 + 1), undefined);
  marks.of(NOV_10);
  marks.of(NOV_10 + 1);
  assert.deepEqual(calls, [
    { wall: NOV_10 * DAY, dateOnly: true },
    { wall: (NOV_10 + 1) * DAY, dateOnly: true },
  ]);
  marks.clear();
  marks.of(NOV_10);
  assert.equal(calls.length, 3, 'the next opening calls again');
});

test('a day whose decorator throws has no mark and is not called again in the opening', () => {
  let calls = 0;
  const marks = dayMarks(() => {
    calls++;
    throw new Error('no data');
  }, () => assert.fail('nothing settles'));
  assert.equal(marks.of(NOV_10), undefined);
  assert.equal(marks.of(NOV_10), undefined);
  assert.equal(calls, 1);
});

test('a promised mark is pending until it comes, then is the mark and settles once; a rejection settles with no mark', async () => {
  const loads = new Map([NOV_10, NOV_10 + 1].map((day) => [day, later()]));
  let settled = 0;
  const marks = dayMarks((day) => loads.get(day.wall / DAY)!.promise, () => settled++);
  assert.equal(marks.of(NOV_10), loads.get(NOV_10)!.promise, 'the promise while it loads');
  marks.of(NOV_10 + 1);
  await tick();
  assert.equal(settled, 0);
  loads.get(NOV_10)!.resolve({ label: 'Loaded events' });
  await tick();
  assert.deepEqual(marks.of(NOV_10), { label: 'Loaded events' });
  assert.equal(settled, 1);
  loads.get(NOV_10 + 1)!.reject(new Error('offline'));
  await tick();
  assert.equal(marks.of(NOV_10 + 1), undefined);
  assert.equal(settled, 2);
});

test('a mark promised in the last opening and coming after clear is dropped, in either order with the new one', async () => {
  const loads = [later(), later(), later(), later(), later()];
  const [first, second, third, fourth, fifth] = loads;
  let settled = 0;
  const marks = dayMarks(() => loads.shift()!.promise, () => settled++);
  marks.of(NOV_10);
  marks.clear();
  first!.resolve({ label: 'Old' });
  await tick();
  assert.equal(settled, 0, 'a result for a day the new opening has not read yet is dropped');
  assert.equal(marks.of(NOV_10), second!.promise, 'and the day is called again');

  marks.clear();
  marks.of(NOV_10);
  second!.resolve({ label: 'Old' });
  await tick();
  assert.equal(marks.of(NOV_10), third!.promise, 'the old result does not replace the pending new one');
  third!.resolve({ label: 'New' });
  await tick();
  assert.deepEqual(marks.of(NOV_10), { label: 'New' });
  assert.equal(settled, 1);

  marks.clear();
  marks.of(NOV_10);
  marks.clear();
  marks.of(NOV_10);
  fifth!.resolve({ label: 'New' });
  await tick();
  fourth!.resolve({ label: 'Old' });
  await tick();
  assert.deepEqual(marks.of(NOV_10), { label: 'New' }, 'an old result coming after the new one does not replace it');
  assert.equal(settled, 2);
});
