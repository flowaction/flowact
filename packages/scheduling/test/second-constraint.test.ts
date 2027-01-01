// A second dated constraint beside the first: the calculation, refused edits, and leveling hold the task to both.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { autoSchedule, minuteFromCivil, schedule, ScheduleRefusal, type Constraint, type Predecessor } from '@flowact/scheduling';
import { office, type Task } from './projects.ts';

const D = 480;
const at = (day: number, hour = 8) => minuteFromCivil({ year: 2026, month: 10, day, hour });
const no = (type: 'SNET' | 'FNLT' | 'SNLT' | 'FNET', date: ReturnType<typeof at>): Constraint => ({ type, date });

const plan = (length: number, first?: Constraint, second?: Constraint, more: Partial<Task> = {}, anchor: { start: ReturnType<typeof at> } | { end: ReturnType<typeof at> } = { start: at(1) }) => {
  const r = schedule<string>({
    project: anchor,
    calendar: office,
    tasks: [{ id: 'a', kind: 'task', duration: length, ...(first && { constraint: first }), ...(second && { secondConstraint: second }), ...more } as Task],
    links: [],
  });
  assert.ok(r.ok);
  return { start: r.tasks.get('a')!.start, end: r.tasks.get('a')!.end, conflicts: r.conflicts.length, slack: r.tasks.get('a')!.totalSlack, cause: r.tasks.get('a')!.cause.kind };
};

test('start no earlier and finish no later hold together, in either order', () => {
  const [snet, fnlt] = [no('SNET', at(8)), no('FNLT', at(9, 17))];
  const fits = { start: at(8), end: at(9, 17), conflicts: 0, slack: 0, cause: 'constraint' };
  assert.deepEqual(plan(2 * D, snet, fnlt), fits);
  assert.deepEqual(plan(2 * D, fnlt, snet), fits);
  assert.deepEqual(plan(2 * D, undefined, snet).start, at(8), 'the second alone holds the task as the first does');
  const over = plan(3 * D, snet, fnlt);
  assert.deepEqual([over.start, over.conflicts, over.slack], [at(8), 1, -D]);
});

test('planning from the end, and a task under way, hold both too', () => {
  assert.deepEqual(plan(D, no('SNET', at(7)), no('FNLT', at(8, 17)), {}, { end: at(30, 17) }).start, at(8));
  const started = plan(3 * D, no('SNLT', at(1)), no('FNET', at(9, 17)), { actual: { start: at(1), remaining: D } });
  assert.equal(started.end, at(9, 17));
});

interface Rec { id: string; start: number; duration: number; preds?: readonly Predecessor[]; early?: Constraint; late?: Constraint }
const open = (records: Rec[]) => {
  const store = createStore<Rec>({ getId: (r) => r.id, records });
  autoSchedule(store, { start: 'start', duration: 'duration', predecessors: 'preds', constraint: 'early', secondConstraint: 'late' }, { project: { start: at(1) }, calendar: office });
  return store;
};

test('autoSchedule reads the second field, reschedules on it, and refuses an edit that breaks it', () => {
  const store = open([
    { id: 'a', start: at(1), duration: 2 * D },
    { id: 'b', start: at(8), duration: D, preds: [{ source: 'a' }], early: no('SNET', at(8)), late: no('FNLT', at(9, 17)) },
  ]);
  store.transact((d) => d.update('b', (r) => ({ ...r, early: no('SNET', at(9)) })));
  assert.equal(store.get('b')!.start, at(9));
  assert.throws(() => store.transact((d) => d.update('a', (r) => ({ ...r, duration: 7 * D }))), ScheduleRefusal);
  store.transact((d) => d.update('b', (r) => ({ ...r, late: no('FNLT', at(15, 17)) })));
  store.transact((d) => d.update('a', (r) => ({ ...r, duration: 7 * D })));
  assert.equal(store.get('b')!.start, at(12));
});
