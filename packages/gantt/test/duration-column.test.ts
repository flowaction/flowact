// The duration column's text and writes: a work length in the task's units, a clock length in Microsoft Project's
// elapsed notation (1ed, 24eh), the unit field written with the length, and the refusal where nothing holds the unit.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Scalar } from '@flowact/data';
import type { TaskDurationUnit, TaskKind } from '@flowact/scheduling';
import { durationColumn, type GanttFields } from '../src/index.ts';

interface T {
  readonly id: string;
  readonly kind?: TaskKind;
  readonly duration?: number;
  readonly durationUnit?: TaskDurationUnit;
}

const withUnit = { duration: 'duration', durationUnit: 'durationUnit', kind: 'kind' } as unknown as GanttFields<T>;
const noUnit = { duration: 'duration', kind: 'kind' } as unknown as GanttFields<T>;

/** The column's text for `r`. */
const shown = (r: T, fields = withUnit): string => String(durationColumn(fields).value!(r));
/** A cell commit as the grid makes it: parse, then set. Returns the record, or the message that stopped the edit. */
function commit(r: T, text: string, fields = withUnit): T | string {
  const col = durationColumn(fields);
  const value = col.parse!(text, r);
  if (value instanceof Error) return value.message;
  try {
    return col.set!(r, value as Scalar);
  } catch (err) {
    return (err as Error).message;
  }
}

test('a work length shows in work units and a clock length in elapsed units', () => {
  assert.equal(shown({ id: 'a', duration: 720 }), '1d 4h');
  assert.equal(shown({ id: 'a', duration: 1440, durationUnit: 'elapsed' }), '1ed');
  assert.equal(shown({ id: 'a', duration: 90, durationUnit: 'elapsed' }), '1eh 30em');
  assert.equal(shown({ id: 'a', duration: 1440, durationUnit: 'work' }), '3d');
  assert.equal(shown({ id: 'a' }), '');
  // Only a task has a length to measure, so a milestone and a summary carry no unit.
  assert.equal(shown({ id: 'a', kind: 'summary', duration: 1440, durationUnit: 'elapsed' }), '3d');
});

test('typing an elapsed length writes the unit with it, and a work length writes it back', () => {
  assert.deepEqual(commit({ id: 'a', duration: 480 }, '24eh'), { id: 'a', duration: 1440, durationUnit: 'elapsed' });
  assert.deepEqual(commit({ id: 'a', duration: 480 }, '1ed'), { id: 'a', duration: 1440, durationUnit: 'elapsed' });
  assert.deepEqual(commit({ id: 'a', duration: 1440, durationUnit: 'elapsed' }, '1d'), { id: 'a', duration: 480, durationUnit: 'work' });
  // The same text writes nothing, so a commit that changes no length leaves the record as it was.
  const was: T = { id: 'a', duration: 1440, durationUnit: 'elapsed' };
  assert.equal(commit(was, '1ed'), was);
  // Blank clears the length and leaves the unit, as a cleared duration cell does.
  assert.deepEqual(commit({ id: 'a', duration: 480 }, ''), { id: 'a' });
});

test('with no unit field an elapsed length is refused and nothing is written', () => {
  const r: T = { id: 'a', duration: 480 };
  const refused = commit(r, '24eh', noUnit);
  assert.equal(refused, '24eh is elapsed time, which this task cannot hold');
  // The work length still writes, so the column is not simply read-only there.
  assert.deepEqual(commit(r, '2d', noUnit), { id: 'a', duration: 960 });
  // A milestone and a summary hold no unit even where the field is mapped.
  assert.equal(commit({ id: 'a', kind: 'milestone' }, '24eh'), '24eh is elapsed time, which this task cannot hold');
  assert.equal(commit({ id: 'a', kind: 'summary', duration: 480 }, '24eh'), '24eh is elapsed time, which this task cannot hold');
});

test('text that is no length at all is refused with its own message', () => {
  assert.equal(commit({ id: 'a' }, 'soon'), 'soon is not a length such as 1d 4h');
  assert.equal(commit({ id: 'a' }, '1d 12eh'), '1d 12eh is not a length such as 1d 4h');
  assert.equal(commit({ id: 'a' }, '12'), '12 is not a length such as 1d 4h');
});

test('the unit letters and the elapsed mark follow the messages', () => {
  const fields = withUnit;
  const messages = { units: { w: 'W', d: 'T', h: 'S', m: 'M' }, elapsed: 'v' };
  const col = durationColumn(fields, { messages });
  assert.equal(col.value!({ id: 'a', duration: 720 }), '1T 4S');
  assert.equal(col.value!({ id: 'a', duration: 1440, durationUnit: 'elapsed' }), '1vT');
  // The table's mark reads, and so does English `e` with the English letters, as a lag does.
  assert.deepEqual(col.set!({ id: 'a' }, col.parse!('2vT', { id: 'a' }) as Scalar), { id: 'a', duration: 2880, durationUnit: 'elapsed' });
  assert.deepEqual(col.set!({ id: 'a' }, col.parse!('2ed', { id: 'a' }) as Scalar), { id: 'a', duration: 2880, durationUnit: 'elapsed' });
  assert.equal(col.header, 'Duration');
  assert.equal(durationColumn(fields, { messages: { durationColumn: 'Length' } }).header, 'Length');
});

test('a work length counts the column work day, and sorting goes by the stored minutes', () => {
  const col = durationColumn(withUnit, { workDay: { hoursPerDay: 6, daysPerWeek: 5 } });
  assert.equal(col.value!({ id: 'a', duration: 360 }), '1d');
  assert.deepEqual(col.set!({ id: 'a' }, col.parse!('1d', { id: 'a' }) as Scalar), { id: 'a', duration: 360 });
  assert.equal(col.sortValue({ id: 'a', duration: 1440, durationUnit: 'elapsed' }), 1440);
  assert.equal(col.sortValue({ id: 'a' }), null);
});

test('the column needs a duration field', () => {
  assert.throws(() => durationColumn({} as GanttFields<T>), /durationColumn needs fields.duration/);
});
