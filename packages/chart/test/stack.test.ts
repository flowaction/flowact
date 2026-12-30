import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import type { FieldChange } from '@flowact/data';
import type { Instant, WallTime } from '@flowact/recurrence';
import { cellsOf, checkUnit, MAX_BUCKETS, stackOf, type ChangeData } from '../src/stack.ts';

const ny = 'America/New_York';
const gregory = { weekStart: 1, calendarSystem: 'gregory' };
const at = (iso: string) => Date.parse(iso) as Instant;
const wall = (iso: string) => Date.parse(`${iso}Z`) as WallTime;
const day = (iso: string) => ({ from: wall(`${iso}T00:00`), to: (wall(`${iso}T00:00`) + 86_400_000) as WallTime });
const status = (id: string, iso: string, after: unknown, before?: unknown): FieldChange => ({ id, field: 'status', at: at(iso), ...(before !== undefined && { before }), after });
const data = (changes: readonly FieldChange[], more: Partial<ChangeData> = {}): ChangeData => ({ kind: 'changes', changes, field: 'status', ...more });

// Hand count of each record's status at each day's end on the New York wall clock:
//            a       b       c      d      e
// Nov 2      todo    doing   todo   -      -        b and c held todo before their first change
// Nov 3      doing   doing   done   (null) -        c changed at 00:00 Nov 3, so in Nov 3, not Nov 2
// Nov 4      doing   -       done   (null) blocked  b removed; e's series is not in `order`
const changes = [
  status('a', '2026-11-02T10:00-05:00', 'todo'),
  status('b', '2026-11-02T12:00-05:00', 'doing', 'todo'),
  { id: 'a', field: 'due', at: at('2026-11-02T13:00-05:00'), after: '2026-11-30' },
  status('c', '2026-11-03T00:00-05:00', 'done', 'todo'),
  status('a', '2026-11-03T09:00-05:00', 'doing', 'todo'),
  status('d', '2026-11-03T15:00-05:00', null),
  status('e', '2026-11-04T08:00-05:00', 'blocked'),
  status('b', '2026-11-04T18:00-05:00', undefined, 'doing'),
];
const order = ['todo', 'doing', 'done'];

test('each day counts the records holding each value at its end, from the changes of one field', () => {
  const stack = stackOf(data(changes, { order }), ny, gregory)!;
  assert.deepEqual(stack.buckets, [day('2026-11-02'), day('2026-11-03'), day('2026-11-04')]);
  assert.deepEqual(stack.series, ['todo', 'doing', 'done', 'blocked'], 'a series not in order goes below the listed ones');
  assert.deepEqual(stack.counts, [
    [2, 1, 0, 0],
    [0, 2, 1, 0],
    [0, 1, 1, 1],
  ]);
});

test('a range gives its buckets and keeps the series; values carry in from before it', () => {
  const range = (from: string, to: string) => ({ from: wall(from), to: wall(to) });
  const shown = (from: string, to: string) => stackOf(data(changes, { order }), ny, gregory, range(from, to))!;
  assert.deepEqual(shown('2026-11-03T06:00', '2026-11-03T18:00').counts, [[0, 2, 1, 0]]);
  assert.deepEqual(shown('2026-10-30T00:00', '2026-10-31T00:00').counts, [[2, 0, 0, 0]], 'before every change: the befores of the first changes');
  assert.deepEqual(shown('2026-11-10T00:00', '2026-11-11T00:00').counts, [[0, 1, 1, 1]], 'after every change: the last values');
  assert.deepEqual(shown('2026-10-30T00:00', '2026-10-31T00:00').series, ['todo', 'doing', 'done', 'blocked']);
});

test('series reads opaque values; without order a series stacks in the order the list first meets it', () => {
  const s = (id: string, name: string) => ({ id, name });
  const list = [status('x', '2026-11-02T10:00Z', s('3', 'In Progress'), s('1', 'To Do')), status('y', '2026-11-02T11:00Z', s('9', 'Archived'), s('1', 'To Do'))];
  const stack = stackOf(data(list, { series: (v) => ((v as { id: string }).id === '9' ? null : (v as { id: string }).id) }), 'UTC', gregory)!;
  assert.deepEqual([stack.series, stack.counts], [['1', '3'], [[0, 1]]], 'y left To Do for a value that counts in no series');
  assert.equal(stackOf(data(list), 'UTC', gregory)!.counts[0]!.length, 0, 'by default only strings are series');
  const met = [status('a', '2026-11-02T10:00Z', 'A'), status('b', '2026-11-02T11:00Z', 'C', 'B')];
  assert.deepEqual(stackOf(data(met), 'UTC', gregory)!.series, ['A', 'B', 'C'], "b's before comes after a's after in the list");
});

test('the two instants of the repeated DST hour fall in the same day, and the later one gives the value', () => {
  const stack = stackOf(
    data(
      [
        status('r', '2026-11-01T01:30-04:00', 'x'),
        status('s', '2026-11-01T01:45-04:00', 'x', 'y'),
        status('s', '2026-11-01T01:10-05:00', 'z', 'x'),
        status('r', '2026-11-01T01:15-05:00', 'y', 'x'),
      ],
      { order: ['x', 'y', 'z'] },
    ),
    ny,
    gregory,
  )!;
  assert.deepEqual([stack.buckets, stack.counts], [[day('2026-11-01')], [[0, 1, 1]]]);
});

test('where the clock turns back across 00:00, a change never counts before an earlier one', () => {
  // Goose Bay fell back at 00:01 ADT on 2009-11-01 to 23:01 AST on Oct 31: the second change is on the Oct 31 wall clock.
  const stack = stackOf(
    data(
      [
        status('r', '2009-11-01T00:00:30-03:00', 'y', 'x'),
        status('r', '2009-10-31T23:30:00-04:00', 'z', 'y'),
      ],
      { order: ['x', 'y', 'z'] },
    ),
    'America/Goose_Bay',
    gregory,
  )!;
  assert.deepEqual(stack.buckets, [day('2009-10-31'), day('2009-11-01')]);
  assert.deepEqual(stack.start, [1, 0, 0], 'the line point on Oct 31 00:00 holds the before of the first change');
  assert.deepEqual(stack.counts, [
    [1, 0, 0],
    [0, 0, 1],
  ]);
});

test('persian month buckets start on day 1 of the month in the chart zone, and count by the wall clock there', () => {
  const list = [
    status('p', '2026-11-10T10:00+03:30', 'todo'),
    status('q', '2026-11-21T22:00+03:30', 'todo'),
    status('q', '2026-11-22T01:00+03:30', 'done', 'todo'),
    status('p', '2026-12-25T10:00+03:30', 'doing', 'todo'),
  ];
  const months = (zone: string, calendarSystem: string) => stackOf(data(list, { unit: 'month', order: ['todo', 'doing', 'done'] }), zone, { weekStart: 6, calendarSystem })!;
  const persian = months('Asia/Tehran', 'persian');
  assert.deepEqual(
    persian.buckets.map((b) => [b.from, b.to]),
    [
      [wall('2026-10-23T00:00'), wall('2026-11-22T00:00')],
      [wall('2026-11-22T00:00'), wall('2026-12-22T00:00')],
      [wall('2026-12-22T00:00'), wall('2027-01-21T00:00')],
    ],
    '1 Aban, 1 Azar, 1 Dey, 1 Bahman 1405',
  );
  assert.deepEqual(persian.counts, [
    [2, 0, 0],
    [1, 0, 1],
    [0, 1, 1],
  ]);
  assert.deepEqual(months('UTC', 'persian').counts[0], [1, 0, 1], 'in UTC the 01:00 Tehran change is still in Aban');
  const azar = stackOf(data(list, { unit: 'month', order: ['todo', 'doing', 'done'], range: { from: wall('2026-11-25T00:00'), to: wall('2026-12-30T00:00') } }), 'Asia/Tehran', { weekStart: 6, calendarSystem: 'persian' })!;
  assert.deepEqual(
    [azar.buckets[0]!.from, azar.start, azar.counts],
    [
      wall('2026-11-22T00:00'),
      [2, 0, 0],
      [
        [1, 0, 1],
        [0, 1, 1],
      ],
    ],
    'a range in Azar starts the line on 1 Azar with the values at the end of Aban',
  );
  assert.deepEqual(months('Asia/Tehran', 'gregory').counts, [
    [1, 0, 1],
    [0, 1, 1],
  ]);
});

test('week buckets start on weekStart; a unit the calendar has no cells of throws without changes', () => {
  const weeks = (weekStart: number) => stackOf(data(changes, { unit: 'week' }), ny, { weekStart, calendarSystem: 'gregory' })!.buckets;
  assert.deepEqual([weeks(1)[0]!.from, weeks(0)[0]!.from], [wall('2026-11-02T00:00'), wall('2026-11-01T00:00')]);
  assert.throws(() => checkUnit(data([], { unit: 'quarter' }), { weekStart: 1, calendarSystem: 'hebrew' }), RangeError);
  assert.throws(() => checkUnit(data([], { unit: 'hour' as 'day' }), { weekStart: 1, calendarSystem: 'persian' }), /unknown unit: hour/);
  assert.throws(() => stackOf(data([status('a', '2026-11-02T10:00Z', 'x'), { ...status('b', '2026-11-02T11:00Z', 'x'), at: Number.NaN as Instant }]), 'UTC', gregory), RangeError);
  assert.doesNotThrow(() => checkUnit(data([], { unit: 'quarter' }), { weekStart: 1, calendarSystem: 'persian' }));
  assert.equal(stackOf(data(changes, { field: 'priority' }), ny, gregory), undefined, 'no change of the field');
});

// The hand count above weighted by an amount per record: a 3, b 5, c 2, d 7 (counts in no series), e 1.
const amounts: Record<string, number> = { a: 3, b: 5, c: 2, d: 7, e: 1 };

test("amount sums each record's amount instead of counting it; start holds the values at the first bucket's start", () => {
  const stack = stackOf(data(changes, { order, amount: (id) => amounts[id]! }), ny, gregory)!;
  assert.deepEqual(stack.start, [7, 0, 0, 0], 'b and c held todo at Nov 2 00:00; a did not exist yet');
  assert.deepEqual(stack.counts, [
    [5, 5, 0, 0],
    [0, 8, 2, 0],
    [0, 3, 2, 1],
  ]);
  assert.deepEqual(stackOf(data(changes, { order }), ny, gregory)!.start, [2, 0, 0, 0], 'without amount, a count');
});

test('a series that empties sums to exactly 0, whatever the rounding of its amounts', () => {
  const list = [status('x', '2026-11-02T10:00Z', 'p'), status('y', '2026-11-02T11:00Z', 'p'), status('x', '2026-11-03T10:00Z', 'q', 'p'), status('y', '2026-11-03T11:00Z', 'q', 'p')];
  const weights: Record<string, number> = { x: 0.1, y: 0.2 };
  const stack = stackOf(data(list, { order: ['p', 'q'], amount: (id) => weights[id]! }), 'UTC', gregory)!;
  assert.deepEqual(
    stack.counts.map((c) => c[0]),
    [0.1 + 0.2, 0],
  );
});

test('range sets the buckets the change list covers, and a pressed range replaces it', () => {
  const range = { from: wall('2026-11-03T00:00'), to: wall('2026-11-05T00:00') };
  const stack = stackOf(data(changes, { order, range }), ny, gregory)!;
  assert.deepEqual(stack.buckets, [day('2026-11-03'), day('2026-11-04')]);
  assert.deepEqual([stack.start, stack.counts], [
    [2, 1, 0, 0],
    [
      [0, 2, 1, 0],
      [0, 1, 1, 1],
    ],
  ]);
  const wide = stackOf(data(changes, { order, range: { from: wall('2026-10-30T00:00'), to: wall('2026-11-01T00:00') } }), ny, gregory)!;
  assert.deepEqual([wide.start, wide.counts.at(-1)], [[2, 0, 0, 0], [2, 0, 0, 0]], 'a range before every change: the befores of the first changes');
  assert.deepEqual(stackOf(data(changes, { order, range }), ny, gregory, day('2026-11-02'))!.buckets, [day('2026-11-02')]);
});

test('line points sit on bucket edges, so the repeated DST hour holds none and its changes apply in list order', () => {
  const list = [
    status('r', '2026-11-01T01:30-04:00', 'x'),
    status('s', '2026-11-01T01:45-04:00', 'x', 'y'),
    status('s', '2026-11-01T01:10-05:00', 'z', 'x'),
    status('r', '2026-11-01T01:15-05:00', 'y', 'x'),
  ];
  const weights: Record<string, number> = { r: 2, s: 3 };
  const stack = stackOf(data(list, { order: ['x', 'y', 'z'], amount: (id) => weights[id]!, range: { from: wall('2026-10-31T00:00'), to: wall('2026-11-02T00:00') } }), ny, gregory)!;
  assert.deepEqual(stack.buckets, [day('2026-10-31'), day('2026-11-01')]);
  assert.deepEqual(
    [stack.start, ...stack.counts],
    [
      [0, 3, 0],
      [0, 3, 0],
      [0, 2, 3],
    ],
    'Oct 31 00:00, Nov 1 00:00 and Nov 2 00:00: r did not exist before 01:30 EDT, and the later 01:xx EST changes win',
  );
});

test('an amount that is not a finite number of at least 0 throws, for every record of the field, whatever the range', () => {
  const range = day('2026-11-02');
  for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => stackOf(data(changes, { order, range, amount: (id) => (id === 'e' ? bad : 1) }), ny, gregory), RangeError, `e is ${bad}, though e first changes on Nov 4`);
  }
});

// Entries into each series per day, from the hand count above: a is created into todo and b moves to doing on Nov 2;
// c moves to done at 00:00 Nov 3 and a to doing on Nov 3; e is created into blocked on Nov 4. d's null counts in no
// series, and b's removal enters none.
test('entered sums the changes that move a record into each series from outside it, in the bucket the change is in', () => {
  const stack = stackOf(data(changes, { order }), ny, gregory)!;
  assert.deepEqual(stack.entered, [
    [1, 1, 0, 0],
    [0, 1, 1, 0],
    [0, 0, 0, 1],
  ]);
  assert.deepEqual(stackOf(data(changes, { order, amount: (id) => amounts[id]! }), ny, gregory)!.entered, [
    [3, 5, 0, 0],
    [0, 3, 2, 0],
    [0, 0, 0, 1],
  ]);
  const range = { from: wall('2026-11-03T00:00'), to: wall('2026-11-05T00:00') };
  assert.deepEqual(
    stackOf(data(changes, { order, range }), ny, gregory)!.entered,
    [
      [0, 1, 1, 0],
      [0, 0, 0, 1],
    ],
    'changes before the range set what records hold but enter nothing in it',
  );
});

test('a record that leaves and comes back enters again; a change within one series enters nothing', () => {
  const list = [status('x', '2026-11-02T10:00Z', 'p1'), status('x', '2026-11-02T11:00Z', 'q1', 'p1'), status('x', '2026-11-02T12:00Z', 'p1', 'q1'), status('x', '2026-11-02T13:00Z', 'p2', 'p1')];
  const stack = stackOf(data(list, { order: ['p', 'q'], series: (v) => (v as string).slice(0, 1) }), 'UTC', gregory)!;
  assert.deepEqual([stack.counts, stack.entered], [[[1, 0]], [[2, 1]]]);
});

test('entries in the repeated DST hour fall in its day, in list order', () => {
  const list = [
    status('r', '2026-11-01T01:30-04:00', 'x'),
    status('s', '2026-11-01T01:45-04:00', 'x', 'y'),
    status('s', '2026-11-01T01:10-05:00', 'z', 'x'),
    status('r', '2026-11-01T01:15-05:00', 'y', 'x'),
  ];
  const stack = stackOf(data(list, { order: ['x', 'y', 'z'], range: { from: wall('2026-10-31T00:00'), to: wall('2026-11-02T00:00') } }), ny, gregory)!;
  assert.deepEqual(stack.entered, [
    [0, 0, 0],
    [2, 1, 1],
  ]);
});

test('more than 100,000 buckets throw before they are made; 100,000 day buckets do not', () => {
  const span = (days: number) => ({ from: wall('1900-01-01T00:00'), to: (wall('1900-01-01T00:00') + days * 86_400_000) as WallTime });
  assert.equal(MAX_BUCKETS, 100_000);
  assert.equal(stackOf(data(changes, { order, range: span(100_000) }), ny, gregory)!.buckets.length, 100_000);
  assert.throws(() => stackOf(data(changes, { order, range: span(100_001) }), ny, gregory), /day buckets over .* are more than 100000/);
  const years = { from: wall('0001-01-01T00:00'), to: wall('9999-12-31T00:00') };
  const t = performance.now();
  assert.throws(() => stackOf(data(changes, { order, range: years }), ny, gregory), RangeError, 'years 1 to 9999 in days, about 3.65 million buckets');
  timing.ok(performance.now() - t < 2_000, 'it stops counting at the cap instead of making every day');
  assert.equal(stackOf(data(changes, { order, unit: 'year', range: years }), ny, gregory)!.buckets.length, 9_999, 'year buckets over the same range are few');
  assert.equal(cellsOf(data(changes, { unit: 'week' }), gregory, span(7 * 100_001)), null, 'week buckets count the same way');
});
