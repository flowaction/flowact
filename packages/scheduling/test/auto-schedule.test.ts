import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Draft, type Id, type RecordField, type Store } from '@flowact/data';
import {
  assignmentField,
  autoSchedule,
  minuteFromCivil,
  schedule,
  ScheduleError,
  ScheduleRefusal,
  taskTimes,
  WorkCalendar,
  type Assignment,
  type AutoScheduleOptions,
  type AutoScheduler,
  type Constraint,
  type DayHours,
  type Predecessor,
  type Preview,
  type ResourceSource,
  type TaskFieldMap,
  type TaskKind,
} from '@flowact/scheduling';
import { isoDateTime, keyField } from '@flowact/time';
import { DAY, int, office, pick, randomProject, rng, type Input, type Minute } from './projects.ts';

interface Rec {
  readonly id: string;
  readonly name?: string;
  readonly kind?: TaskKind;
  readonly start?: number;
  readonly end?: number;
  readonly duration?: number;
  readonly parent?: string;
  readonly calendar?: string;
  readonly constraint?: Constraint;
  readonly preds?: readonly Predecessor[];
  readonly assignments?: readonly Assignment[];
  readonly manual?: boolean;
  readonly active?: boolean;
  readonly unit?: 'work' | 'elapsed';
}

const fields: TaskFieldMap<Rec> = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', calendar: 'calendar', constraint: 'constraint', predecessors: 'preds' };
const at = (month: number, day: number, hour = 0, minute = 0) => minuteFromCivil({ year: 2026, month, day, hour, minute });
const D = 480;
const make = (records: Rec[]) => createStore<Rec>({ getId: (r) => r.id, records });
const snapshot = (s: Store<Rec>) => s.ids().map((id) => s.get(id));

/** `r` starting at the project start with an end from its duration, as a new task is added: an undated one stays unscheduled. */
const dated = (r: Rec): Rec => ({ start: at(11, 2, 8), end: office.add(at(11, 2, 8) as Minute, r.duration ?? 0), ...r });

/** A FS chain A -> B -> C and an unrelated D, scheduled on the office calendar from Monday 2026-11-02. */
function chain(options: Partial<AutoScheduleOptions> = {}, c: Partial<Rec> = {}) {
  const store = make([]);
  const auto = autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office, ...options });
  store.transact((d) => {
    d.add(dated({ id: 'A', duration: 2 * D }));
    d.add(dated({ id: 'B', duration: D, preds: [{ source: 'A' }] }));
    d.add(dated({ id: 'C', duration: D, preds: [{ source: 'B' }], ...c }));
    d.add(dated({ id: 'D', duration: D }));
  });
  return { store, auto };
}

test('a null date or duration reads as empty, the same as a missing key', () => {
  for (const keys of [['start'], ['end'], ['duration'], ['start', 'end']] as const) {
    const run = (value: null | undefined) => {
      const { store } = chain();
      store.transact((d) => d.update('B', Object.fromEntries(keys.map((k) => [k, value])) as Partial<Rec>));
      return snapshot(store).map((r) => ({ ...r, ...Object.fromEntries(keys.map((k) => [k, r?.[k] ?? undefined])) }));
    };
    assert.deepEqual(run(null), run(undefined), `${keys.join(', ')}: null clears like a missing key`);
  }
});

test('moving a predecessor shifts its successors in the same transaction, and one undo restores all', () => {
  const { store } = chain();
  assert.deepEqual(
    store.ids().map((id) => [id, store.get(id)!.start, store.get(id)!.end]),
    [['A', at(11, 2, 8), at(11, 3, 17)], ['B', at(11, 4, 8), at(11, 4, 17)], ['C', at(11, 5, 8), at(11, 5, 17)], ['D', at(11, 2, 8), at(11, 2, 17)]],
    'added tasks are scheduled in the transaction that adds them',
  );
  const before = snapshot(store);
  const txs: string[][] = [];
  store.subscribe((tx) => txs.push(tx.changes.map((c) => c.id as string)));
  store.transact((d) => d.update('A', { start: at(11, 3, 8) }));
  assert.deepEqual(txs, [['A', 'B', 'C']], 'one transaction carries the edit and what it moved');
  assert.equal(store.get('A')!.end, at(11, 4, 17));
  assert.equal(store.get('B')!.start, at(11, 5, 8));
  assert.equal(store.get('C')!.start, at(11, 6, 8));
  assert.equal(store.get('D'), before[3], 'an unrelated task is untouched');
  store.undo();
  assert.deepEqual(snapshot(store), before, 'one undo restores the edit and its propagation');
  store.redo();
  assert.equal(store.get('C')!.start, at(11, 6, 8));
});

test('gaps: a successor dragged later stays; dragged before its predecessor it snaps to the link', () => {
  const { store } = chain();
  store.transact((d) => d.update('C', { start: at(11, 9, 8) }));
  assert.equal(store.get('C')!.start, at(11, 9, 8));
  assert.equal(store.get('C')!.end, at(11, 9, 17), 'end follows the kept start');
  store.transact((d) => d.update('C', { start: at(11, 2, 8) }));
  assert.equal(store.get('C')!.start, at(11, 5, 8));
  const compress = chain({ gaps: 'compress' }).store;
  compress.transact((d) => d.update('C', { start: at(11, 9, 8) }));
  assert.equal(compress.get('C')!.start, at(11, 5, 8), 'compress pulls it back to its predecessor');
});

test('a resize writes the duration from the new end and moves successors', () => {
  const { store } = chain();
  store.transact((d) => d.update('A', { end: at(11, 4, 12) }));
  assert.equal(store.get('A')!.duration, 2 * D + 240);
  assert.equal(store.get('B')!.start, at(11, 4, 13));
  store.transact((d) => d.update('A', { duration: D }));
  assert.equal(store.get('A')!.end, at(11, 2, 17), 'a duration edit moves the end');
  const endOnly = make([]);
  autoSchedule(endOnly, { start: 'start', end: 'end', predecessors: 'preds' }, { project: { start: at(11, 2, 8) }, calendar: office });
  endOnly.transact((d) => {
    d.add({ id: 'A', start: at(11, 2, 8), end: at(11, 3, 17) });
    d.add({ id: 'B', start: at(11, 2, 8), end: at(11, 2, 17), preds: [{ source: 'A' }] });
  });
  assert.equal(endOnly.get('B')!.start, at(11, 4, 8), 'with only an end field the length comes from start and end');
  assert.equal(endOnly.get('B')!.end, at(11, 4, 17));
  assert.equal(endOnly.get('B')!.duration, undefined, 'an unmapped duration is not written');
});

test('a resize that puts the end before the start is refused with end-before-start, in preview and commit', () => {
  const refused = (e: unknown) => e instanceof ScheduleRefusal && e.refusal.kind === 'end-before-start' && e.refusal.tasks.join() === 'A';
  const { store, auto } = chain();
  const before = snapshot(store);
  const early = (d: Pick<Draft<Rec>, 'get' | 'update'>) => d.update('A', { end: d.get('A')!.start! - 60 });
  assert.deepEqual(auto.preview(early), { ok: false, refusal: { kind: 'end-before-start', tasks: ['A'] } });
  assert.throws(() => store.transact(early), refused);
  assert.deepEqual(snapshot(store), before);
  store.transact((d) => d.update('A', { end: d.get('A')!.start! }));
  assert.equal(store.get('A')!.duration, 0, 'an end at the start is a zero-length task');

  const endOnly = make([]);
  autoSchedule(endOnly, { start: 'start', end: 'end' }, { project: { start: at(11, 2, 8) }, calendar: office });
  endOnly.transact((d) => d.add({ id: 'A', start: at(11, 2, 8), end: at(11, 3, 17) }));
  assert.throws(() => endOnly.transact((d) => d.update('A', { end: at(11, 2, 7) })), refused);
  assert.throws(() => endOnly.transact((d) => d.update('A', { start: at(11, 4, 8) })), refused, 'with only an end field, a start moved past the end is refused too');
  assert.equal(endOnly.get('A')!.end, at(11, 3, 17));
  endOnly.transact((d) => d.add({ id: 'X', start: at(11, 3, 8), end: at(11, 2, 17) }), { origin: 'load' });
  endOnly.transact((d) => d.update('X', { start: at(11, 3, 9) }));
  assert.equal(endOnly.get('X')!.start, at(11, 3, 9), 'an end the store already had before the start does not block an edit');
});

test('an edit that creates a cycle is refused and the store is unchanged', () => {
  const { store } = chain();
  const before = snapshot(store);
  const version = store.version;
  let refusal: unknown;
  assert.throws(
    () => store.transact((d) => d.update('A', { preds: [{ source: 'C', type: 'SS' }] })),
    (e) => ((refusal = e), e instanceof ScheduleRefusal),
  );
  const reason = (refusal as ScheduleRefusal).refusal;
  assert.equal(reason.kind, 'cycle');
  assert.deepEqual(reason.kind === 'cycle' && new Set(reason.cycles[0]!.tasks), new Set(['A', 'B', 'C']));
  assert.deepEqual(snapshot(store), before);
  assert.equal(store.version, version);
  store.undo();
  assert.equal(store.size, 0, 'history still ends at the last committed edit');
});

test('an edit that adds a conflict is refused; one that keeps an existing conflict is not', () => {
  const fnlt: Partial<Rec> = { constraint: { type: 'FNLT', date: at(11, 5, 17) as Minute } };
  const { store } = chain({}, fnlt);
  const before = snapshot(store);
  assert.throws(
    () => store.transact((d) => d.update('A', { start: at(11, 3, 8) })),
    (e) => e instanceof ScheduleRefusal && e.refusal.kind === 'conflict' && e.refusal.conflicts[0]!.task === 'C' && e.refusal.conflicts[0]!.violated.kind === 'constraint',
  );
  assert.deepEqual(snapshot(store), before);
  const accepting = chain({ onConflict: 'accept' }, fnlt).store;
  accepting.transact((d) => d.update('A', { start: at(11, 3, 8) }));
  assert.equal(accepting.get('C')!.end, at(11, 6, 17), 'accept commits and the link wins (flexible)');
  accepting.transact((d) => d.update('D', { start: at(11, 4, 8) }));
  assert.equal(accepting.get('D')!.start, at(11, 4, 8));

  store.transact((d) => d.update('C', { constraint: { type: 'FNLT', date: at(11, 4, 17) as Minute } }), { origin: 'load' });
  store.transact((d) => d.update('D', { start: at(11, 4, 8) }));
  assert.equal(store.get('D')!.start, at(11, 4, 8), 'a conflict the store already had does not block other edits');
});

test('a preview says which bounds the edit would break, and nothing when it breaks none', () => {
  const fnlt: Partial<Rec> = { constraint: { type: 'FNLT', date: at(11, 5, 17) as Minute } };
  const { auto } = chain({ onConflict: 'accept' }, fnlt);
  const clean = auto.preview((d) => d.update('A', { start: at(11, 2, 8) }));
  assert.ok(clean.ok);
  assert.deepEqual(clean.conflicts, [], 'an edit that moves nothing breaks nothing');
  const broken = auto.preview((d) => d.update('A', { start: at(11, 3, 8) }));
  assert.ok(broken.ok);
  assert.deepEqual(broken.conflicts, [{ task: 'C', violated: { kind: 'constraint' }, by: { kind: 'link', link: 'C:0' } }], 'the same list the edit would commit');
  const refusing = chain({}, fnlt).auto.preview((d) => d.update('A', { start: at(11, 3, 8) }));
  assert.deepEqual(refusing, { ok: false, refusal: { kind: 'conflict', conflicts: broken.conflicts! } }, 'with refuse the same list comes back as the refusal');
});

test('a manual task keeps its start when its predecessor moves; the edit commits under refuse', () => {
  const store = make([]);
  autoSchedule(store, { ...fields, manual: 'manual' }, { project: { start: at(11, 2, 8) }, calendar: office });
  store.transact((d) => {
    d.add(dated({ id: 'A', duration: 2 * D }));
    d.add(dated({ id: 'B', duration: D, preds: [{ source: 'A' }] }));
    d.add(dated({ id: 'C', duration: D, preds: [{ source: 'B' }] }));
  });
  store.transact((d) => d.update('C', { manual: true }));
  store.transact((d) => d.update('A', { duration: 3 * D }));
  assert.deepEqual(
    ['B', 'C'].map((id) => [store.get(id)!.start, store.get(id)!.end]),
    [[at(11, 5, 8), at(11, 5, 17)], [at(11, 5, 8), at(11, 5, 17)]],
    'B follows A; C, manual, stays before B ends, and the conflict does not refuse the edit',
  );
  store.transact((d) => d.update('C', { start: at(11, 4, 8), end: at(11, 4, 17) }));
  assert.equal(store.get('C')!.start, at(11, 4, 8), 'moving a manual task further from its bound commits too');
  store.transact((d) => d.update('C', { manual: false }));
  assert.equal(store.get('C')!.start, at(11, 6, 8), 'cleared, it follows its predecessor again');
  const done = taskTimes({ ...fields, manual: (r: Rec) => r.name === 'done' }, 'UTC');
  assert.deepEqual([done.manual({ id: 'x', name: 'done' }), done.manual({ id: 'y' })], [true, false], 'an accessor reads it too');
});

test('an inactive task keeps its dates and its successors schedule as if its links were absent', () => {
  const flagged = { ...fields, active: 'active' } as const;
  const options = { project: { start: at(11, 2, 8) }, calendar: office, gaps: 'compress' } as const;
  const store = make([
    dated({ id: 'A', duration: 2 * D }),
    { id: 'B', start: at(11, 4, 8), end: at(11, 4, 17), duration: D, preds: [{ source: 'A' }] },
    { id: 'C', start: at(11, 5, 8), end: at(11, 5, 17), duration: D, preds: [{ source: 'B' }] },
    { id: 'S', kind: 'summary', start: at(11, 2, 8), end: at(11, 3, 17) },
    { id: 'X', parent: 'S', start: at(11, 2, 8), end: at(11, 3, 17), duration: 2 * D },
    { id: 'Y', start: at(11, 4, 8), end: at(11, 4, 17), duration: D, preds: [{ source: 'X' }] },
  ]);
  autoSchedule(store, flagged, options);
  const dates = (ids: string[]) => ids.map((id) => [id, store.get(id)!.start, store.get(id)!.end]);
  store.transact((d) => {
    d.update('B', { active: false });
    d.update('S', { active: false });
  });
  assert.deepEqual(dates(['C', 'Y']), [['C', at(11, 2, 8), at(11, 2, 17)], ['Y', at(11, 2, 8), at(11, 2, 17)]], 'C and Y lose the bounds of B and of X, under the inactive summary S, and start with the project');
  assert.deepEqual(dates(['B', 'S', 'X']), [['B', at(11, 4, 8), at(11, 4, 17)], ['S', at(11, 2, 8), at(11, 3, 17)], ['X', at(11, 2, 8), at(11, 3, 17)]], 'inactive records keep their dates');
  const others = () => snapshot(store).filter((r) => r!.id !== 'B');
  const before = others();
  store.transact((d) => d.update('B', { start: at(11, 9, 8), end: at(11, 10, 17), duration: 2 * D }));
  assert.deepEqual([store.get('B')!.start, store.get('B')!.end], [at(11, 9, 8), at(11, 10, 17)], 'its own edit commits as written');
  assert.deepEqual(others(), before, 'and moves no other task');
  store.transact((d) => d.update('A', { duration: 3 * D }));
  assert.equal(store.get('C')!.start, at(11, 2, 8), 'moving its predecessor moves nothing through it');
  store.transact((d) => d.update('B', { active: true }));
  assert.deepEqual(dates(['B', 'C']), [['B', at(11, 5, 8), at(11, 6, 17)], ['C', at(11, 9, 8), at(11, 9, 17)]], 'active again, it and its successor follow the links');
  const times = taskTimes({ ...fields, active: (r: Rec) => r.name !== 'cut' }, 'UTC');
  const tree = new Map<Id, Rec>([['S', { id: 'S', kind: 'summary', name: 'cut' }], ['X', { id: 'X', parent: 'S' }]]);
  assert.deepEqual(
    [times.active({ id: 'x', name: 'cut' }), times.active({ id: 'y' }), times.active(tree.get('X')!), times.active(tree.get('X')!, (id) => tree.get(id))],
    [false, true, true, false],
    'an accessor reads it; with a lookup, an inactive ancestor makes it inactive',
  );
});

test('refuse commits a milestone that meets its FNLT at the finish it follows, and refuses one work minute later', () => {
  const store = make([]);
  autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  store.transact((d) => {
    d.add(dated({ id: 'A', duration: 2 * D }));
    d.add(dated({ id: 'M', kind: 'milestone', constraint: { type: 'FNLT', date: at(11, 3, 17) as Minute }, preds: [{ source: 'A' }] }));
  });
  assert.deepEqual([store.get('M')!.start, store.get('M')!.end], [at(11, 3, 17), at(11, 3, 17)]);
  const before = snapshot(store);
  assert.throws(
    () => store.transact((d) => d.update('A', { duration: 2 * D + 1 })),
    (e) => e instanceof ScheduleRefusal && e.refusal.kind === 'conflict' && e.refusal.conflicts.map((c) => c.task).join() === 'M',
  );
  assert.deepEqual(snapshot(store), before);
});

test('reordering or removing predecessors keeps a conflict that does not grow', () => {
  const { store } = chain();
  store.transact((d) => d.update('C', { preds: [{ source: 'D' }, { source: 'B' }], constraint: { type: 'FNLT', date: at(11, 4, 17) as Minute } }), { origin: 'load' });
  store.transact((d) => d.update('C', { preds: [{ source: 'B' }, { source: 'D' }] }));
  assert.deepEqual(store.get('C')!.preds, [{ source: 'B' }, { source: 'D' }], 'reordering keeps the existing conflict, so it commits');
  store.transact((d) => d.update('C', { preds: [{ source: 'B' }] }));
  assert.deepEqual(store.get('C')!.preds, [{ source: 'B' }], 'removing another predecessor commits');
  assert.throws(
    () => store.transact((d) => d.update('C', { preds: [{ source: 'B', type: 'SS', lag: 2 * D }] })),
    (e) => e instanceof ScheduleRefusal && e.refusal.kind === 'conflict',
    'an SS link with a two-day lag ends C later than the FS link did, so the conflict grows',
  );
});

test('a duplicate link with a longer lag makes the conflict worse; an exact duplicate does not', () => {
  const { store } = chain();
  store.transact((d) => d.update('C', { constraint: { type: 'FNLT', date: at(11, 4, 17) as Minute } }), { origin: 'load' });
  assert.throws(
    () => store.transact((d) => d.update('C', { preds: [{ source: 'B' }, { source: 'B', lag: D }] })),
    (e) => e instanceof ScheduleRefusal && e.refusal.kind === 'conflict' && e.refusal.conflicts.some((c) => c.by.kind === 'link' && c.by.link === 'C:1'),
  );
  store.transact((d) => d.update('C', { preds: [{ source: 'B' }, { source: 'B' }] }));
  assert.equal(store.get('C')!.preds!.length, 2, 'an exact duplicate binds no later than the link it repeats, so the conflict stays the same size');
});

test('removing, reordering or repeating links keeps a conflict that does not grow; making it later is refused', () => {
  const B = { source: 'B' };
  const late = { source: 'B', lag: D };
  const edits: [Predecessor[], Predecessor[]][] = [
    [[B, late], [late]],
    [[B, late], [B]],
    [[B, late], [late, B]],
    [[B, late], [late, B, B]],
    [[B, B], [B]],
  ];
  for (const [loaded, edited] of edits) {
    const { store } = chain();
    store.transact((d) => d.update('C', { preds: loaded, constraint: { type: 'FNLT', date: at(11, 4, 17) as Minute } }), { origin: 'load' });
    store.transact((d) => d.update('C', { preds: edited }));
    assert.deepEqual(store.get('C')!.preds, edited, `${JSON.stringify(loaded)} to ${JSON.stringify(edited)} commits`);
  }
  const { store } = chain();
  store.transact((d) => d.update('C', { preds: [B, late], constraint: { type: 'FNLT', date: at(11, 4, 17) as Minute } }), { origin: 'load' });
  assert.throws(
    () => store.transact((d) => d.update('C', { preds: [B, { source: 'B', lag: 2 * D }] })),
    (e) => e instanceof ScheduleRefusal && e.refusal.kind === 'conflict',
    'a longer lag on the binding link makes the conflict grow',
  );
  store.transact((d) => d.update('C', { preds: [B, { source: 'D' }] }), { origin: 'load' });
  assert.throws(
    () => store.transact((d) => d.update('D', { start: at(11, 6, 8) })),
    (e) => e instanceof ScheduleRefusal && e.refusal.kind === 'conflict' && e.refusal.conflicts.some((c) => c.by.kind === 'link' && c.by.link === 'C:1'),
    'a link the task already had binds it later because its source moved, so the conflict grows',
  );
});

test('a conflict is compared by task and broken bound, and refused only when it is new or grows', () => {
  const deadline = { type: 'FNLT', date: at(11, 4, 17) as Minute } as const;
  const loaded = (preds: Predecessor[]) => {
    const { store } = chain();
    store.transact((d) => d.update('C', { preds, constraint: deadline }), { origin: 'load' });
    return store;
  };
  const refused = (store: Store<Rec>, write: (d: Draft<Rec>) => void, message: string, task = 'C') =>
    assert.throws(() => store.transact(write), (e) => e instanceof ScheduleRefusal && e.refusal.kind === 'conflict' && e.refusal.conflicts.map((c) => c.task).join() === task, message);

  let store = loaded([{ source: 'B', lag: D }]);
  store.transact((d) => d.update('C', { preds: [{ source: 'B', lag: D / 2 }] }));
  assert.equal(store.get('C')!.end, at(11, 6, 12), 'a shorter lag on the binding link shrinks the conflict, so it commits');
  refused(store, (d) => d.update('C', { preds: [{ source: 'B', lag: D }] }), 'a longer lag on the binding link makes the conflict grow');
  refused(store, (d) => d.update('C', { duration: 2 * D }), 'a longer conflicted task ends later past its deadline');
  store.transact((d) => d.update('C', { duration: D / 2 }));
  assert.equal(store.get('C')!.end, at(11, 5, 17), 'a shorter conflicted task shrinks the conflict, so it commits');

  store = loaded([{ source: 'B' }]);
  store.transact((d) => d.update('C', { preds: [{ source: 'B' }, { source: 'A', type: 'SS', lag: D }] }));
  assert.equal(store.get('C')!.preds!.length, 2, 'a new link that binds no later leaves the conflict as it was');
  refused(store, (d) => d.update('C', { preds: [{ source: 'B' }, { source: 'A', lag: 3 * D }] }), 'a new link that binds later makes the conflict grow');
  refused(store, (d) => d.update('D', { constraint: { type: 'FNLT', date: at(11, 2, 12) as Minute } }), 'a conflict on a task that had none is new', 'D');
  store.transact((d) => d.update('C', { constraint: { type: 'FNLT', date: at(11, 5, 12) as Minute } }));
  assert.equal(store.get('C')!.end, at(11, 5, 17), 'a later deadline shrinks the conflict, so it commits');
});

const allDay: DayHours = [[0, DAY]];
const allDayCalendars = new Map([['all-day', new WorkCalendar({ week: [allDay, allDay, allDay, allDay, allDay, allDay, allDay] })]]);
// On the office calendar C starts Thursday 8:00 for a latest start of Tuesday 8:00: 960 work minutes, 2880 real.
// All day, C starts Wednesday 17:00 for a latest start of Tuesday 9:00: 1920 work minutes, 1920 real.
const tuesdayDeadline = { type: 'FNLT', date: at(11, 3, 17) as Minute } as const;

test('moving a conflicted task to a calendar that shrinks the conflict in real time commits', () => {
  const { store } = chain({ calendars: allDayCalendars });
  store.transact((d) => d.update('C', { constraint: tuesdayDeadline }), { origin: 'load' });
  store.transact((d) => d.update('C', { calendar: 'all-day' }));
  assert.equal(store.get('C')!.end, at(11, 5, 1), 'C ends 16 hours earlier, so the conflict shrinks and commits');
});

test('moving a conflicted task to a calendar that grows the conflict in real time is refused', () => {
  const { store } = chain({ calendars: allDayCalendars });
  store.transact((d) => d.update('C', { constraint: tuesdayDeadline, calendar: 'all-day' }), { origin: 'load' });
  assert.throws(
    () => store.transact((d) => d.update('C', ({ calendar: _, ...rest }) => rest)),
    (e) => e instanceof ScheduleRefusal && e.refusal.kind === 'conflict' && e.refusal.conflicts.map((c) => c.task).join() === 'C',
    'back on the office calendar C ends 16 hours later past its deadline, so the conflict grows',
  );
});

test('edits to fields the engine does not read are not rescheduled', () => {
  const { store } = chain();
  store.transact((d) => d.update('C', { start: at(11, 2, 8) }), { origin: 'load' });
  store.transact((d) => d.update('A', { name: 'renamed' }));
  assert.equal(store.get('C')!.start, at(11, 2, 8));
});

/** Store records for a scheduled random project, links as predecessor lists on their targets. */
function recordsOf(input: Input): Rec[] {
  const r = schedule(input);
  assert.ok(r.ok);
  const preds = new Map<string, Predecessor[]>();
  for (const l of input.links) preds.set(l.target, [...(preds.get(l.target) ?? []), { source: l.source, type: l.type, ...(l.lag !== undefined && { lag: l.lag }) }]);
  return [...input.tasks].map((t) => ({
    ...(r.tasks.has(t.id) && { start: r.tasks.get(t.id)!.start, end: r.tasks.get(t.id)!.end }),
    id: t.id,
    kind: t.kind,
    ...(t.kind === 'task' && t.duration !== undefined && { duration: t.duration }),
    ...(t.parent !== undefined && { parent: t.parent }),
    ...(t.calendar !== undefined && { calendar: t.calendar }),
    ...(t.constraint !== undefined && { constraint: t.constraint }),
    ...(preds.has(t.id) && { preds: preds.get(t.id)! }),
  }));
}

test('preview equals the committed result for random drags, resizes and new links', (ctx) => {
  const random = rng(37);
  const seen = { committed: 0, cycles: 0, conflicts: 0, moved: 0 };
  for (let g = 0; g < 150; g++) {
    const { input } = randomProject(random, { tasks: [8, 40], links: int(random, 4, 40), calendars: true, constraints: true, summaries: true, backward: random() < 0.3, strict: random() < 0.3 });
    const store = make(recordsOf(input));
    const auto: AutoScheduler<Rec> = autoSchedule(store, fields, {
      project: input.project,
      calendar: input.calendar,
      ...(input.calendars && { calendars: input.calendars }),
      ...(input.conflicts && { conflicts: input.conflicts }),
      onConflict: random() < 0.5 ? 'refuse' : 'accept',
    });
    const leaves = store.ids().filter((id) => store.get(id)!.kind !== 'summary');
    for (let e = 0; e < 12; e++) {
      const label = `seed 37 graph ${g} edit ${e}`;
      const id = pick(random, leaves);
      const roll = random();
      const r = store.get(id)!;
      const patch: Partial<Rec> =
        roll < 0.6
          ? { start: r.start! + int(random, -3 * DAY, 3 * DAY) }
          : roll < 0.75 && r.kind === 'task'
            ? { end: Math.max(r.start!, r.end! + int(random, -DAY, 2 * DAY)) }
            : { preds: [...(r.preds ?? []), { source: pick(random, store.ids()) as string, type: pick(random, ['FS', 'SS', 'FF', 'SF'] as const) }] };
      const write = (d: Pick<Draft<Rec>, 'get' | 'update'>) => d.update(id, patch);
      const preview: Preview = auto.preview(write);
      const before = new Map(store.ids().map((x) => [x, store.get(x)]));
      if (!preview.ok) {
        assert.throws(() => store.transact(write), (err) => err instanceof ScheduleRefusal && err.refusal.kind === preview.refusal.kind, label);
        assert.deepEqual(new Map(store.ids().map((x) => [x, store.get(x)])), before, `${label}: refused edit left the store unchanged`);
        seen[preview.refusal.kind === 'cycle' ? 'cycles' : 'conflicts']++;
        continue;
      }
      store.transact(write);
      seen.committed++;
      for (const x of store.ids()) {
        const want = preview.tasks.get(x);
        if (!want) {
          assert.deepEqual(store.get(x), before.get(x), `${label}: ${x} not in the preview keeps its values`);
          continue;
        }
        assert.equal(store.get(x)!.start, want.start, `${label}: ${x} start`);
        assert.equal(store.get(x)!.end, want.end, `${label}: ${x} end`);
        if (x !== id) seen.moved++;
      }
    }
    auto.dispose();
  }
  ctx.diagnostic(JSON.stringify(seen));
  assert.ok(seen.committed > 800 && seen.cycles > 30 && seen.conflicts > 20 && seen.moved > 500, JSON.stringify(seen));
});

test('performance: preview and commit of a drag on 10,000 tasks and 15,000 links', (ctx) => {
  const random = rng(35);
  const nineToFive: DayHours = [[540, 1020]];
  const start = at(1, 5, 9);
  const holidays = new Map<number, DayHours>();
  while (holidays.size < 100) holidays.set(Math.floor(start / DAY) + int(random, 0, 1500), []);
  const calendar = new WorkCalendar({ week: [[], nineToFive, nineToFive, nineToFive, nineToFive, nineToFive, []], exceptions: holidays });
  const records: Rec[] = [];
  const preds = new Map<string, Predecessor[]>();
  const types = ['FS', 'FS', 'FS', 'SS', 'FF', 'SF'] as const;
  for (let k = 0; k < 15000; k++) {
    const a = int(random, 0, 8998);
    const b = Math.min(8999, a + int(random, 1, 30));
    preds.set(`t${b}`, [...(preds.get(`t${b}`) ?? []), { source: `t${a}`, type: types[int(random, 0, 5)]!, lag: random() < 0.7 ? 0 : int(random, -240, 960) }]);
  }
  for (let p = 0; p < 1000; p++) {
    records.push({ id: `s${p}`, kind: 'summary', ...(p % 7 === 1 && { preds: [{ source: `s${p - 1}` }] }) });
    for (let k = 0; k < 9; k++) {
      const id = `t${p * 9 + k}`;
      records.push({ id, start, duration: int(random, 1, 10) * 120, parent: `s${p}`, ...(preds.has(id) && { preds: preds.get(id)! }) });
    }
  }
  const store = make([]);
  const auto = autoSchedule(store, fields, { project: { start }, calendar });
  store.transact((d) => records.forEach((r) => d.add(r)));
  const median = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const previews: number[] = [];
  const commits: number[] = [];
  let moved = 0;
  for (let i = 0; i < 9; i++) {
    const id = `t${int(random, 0, 200)}`;
    const write = (d: Pick<Draft<Rec>, 'get' | 'update'>) => d.update(id, { start: d.get(id)!.start! + 2 * DAY });
    let t0 = performance.now();
    const p = auto.preview(write);
    previews.push(performance.now() - t0);
    assert.ok(p.ok);
    moved = Math.max(moved, p.tasks.size);
    t0 = performance.now();
    store.transact(write);
    commits.push(performance.now() - t0);
  }
  ctx.diagnostic(`preview median ${median(previews).toFixed(1)} ms, commit median ${median(commits).toFixed(1)} ms over 9 drags; up to ${moved} tasks moved per drag`);
});

test('an edit rewrites the edited task and the tasks it moves, not unrelated tasks off their calendar', () => {
  const X: Rec = { id: 'X', start: at(11, 2, 8), end: at(11, 9, 17), duration: D };
  const store = make([{ id: 'A', start: at(11, 2, 8), end: at(11, 2, 17), duration: D }, { id: 'B', start: at(11, 3, 8), end: at(11, 3, 17), duration: D, preds: [{ source: 'A' }] }, X]);
  autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  const txs: string[][] = [];
  store.subscribe((tx) => txs.push(tx.changes.map((c) => c.id as string)));
  store.transact((d) => d.update('A', { start: at(11, 3, 8) }));
  store.transact((d) => d.update('A', { start: at(11, 4, 8) }));
  assert.deepEqual(txs, [['A', 'B'], ['A', 'B']]);
  assert.equal(store.get('X'), X);
});

test('a structural edit (adding a task) leaves unrelated off-calendar tasks as loaded', () => {
  const X: Rec = { id: 'X', start: at(11, 2, 8), end: at(11, 9, 17), duration: D };
  const store = make([{ id: 'A', start: at(11, 2, 8), end: at(11, 2, 17), duration: D }, X]);
  autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  const txs: string[][] = [];
  store.subscribe((tx) => txs.push(tx.changes.map((c) => c.id as string)));
  store.transact((d) => d.add({ id: 'N', duration: D, preds: [{ source: 'A' }] }));
  store.transact((d) => d.remove('A'));
  assert.deepEqual(txs, [['N'], ['A']], 'N keeps its start once A is gone');
  assert.equal(store.get('X'), X);
});

interface Nested {
  readonly id: string;
  readonly dates?: { readonly start?: string; readonly end?: string };
  readonly duration?: number;
  readonly preds?: readonly Predecessor[];
}
const nested: TaskFieldMap<Nested> = { start: keyField(['dates', 'start'], isoDateTime), end: keyField(['dates', 'end'], isoDateTime), duration: 'duration', predecessors: 'preds' };

function pulledBack<R extends { readonly id: string }>(name: string, map: TaskFieldMap<R>) {
  const store = createStore<R>({ getId: (r) => r.id });
  autoSchedule(store, map, { project: { start: at(11, 2, 8) }, calendar: office, zone: 'UTC' });
  const times = taskTimes(map, 'UTC');
  const rec = (r: Pick<Rec, 'id' | 'duration' | 'preds'>) => times.write(r as unknown as R, { start: at(11, 2, 8), end: office.add(at(11, 2, 8) as Minute, r.duration!) });
  store.transact((d) => {
    d.add(rec({ id: 'A', duration: 2 * D }));
    d.add(rec({ id: 'B', duration: D, preds: [{ source: 'A' }] }));
    d.add(rec({ id: 'C', duration: D }));
  });
  const B = store.get('B')!;
  const C = store.get('C')!;
  const early = (d: Draft<R>) => d.update('B', (r) => times.write(r, { start: at(11, 2, 8), end: at(11, 2, 17) }));
  const version = store.version;
  assert.equal(store.transact(early), null, `${name}: an edit pulled back entirely commits nothing`);
  assert.equal(store.version, version, name);
  assert.equal(store.get('B'), B, `${name}: B keeps its stored object`);
  const tx = store.transact((d) => {
    early(d);
    d.update('C', (r) => times.write(r, { start: at(11, 3, 8), end: at(11, 3, 17) }));
  });
  assert.deepEqual(tx?.changes.map((c) => c.id), ['C'], `${name}: only the record the edit moved is written`);
  assert.equal(store.get('B'), B, name);
  assert.notEqual(store.get('C'), C, name);
  store.transact((d) => d.update('A', (r) => ({ ...r, duration: D })));
  assert.equal(store.get('B'), B, `${name}: the next edit schedules B from its stored start, not the pulled-back one`);
  store.transact((d) => d.update('A', (r) => times.write(r, { start: at(11, 5, 8) })));
  assert.equal(times.start(store.get('B')!), at(11, 6, 8), name);
}

test('an edit the schedule pulls back to the stored times writes nothing for that record', () => {
  pulledBack('Minute keys', fields);
  pulledBack('nested TimeFields', nested);
});

test('an edit pulled back to the stored times that also renames the task schedules later edits from the stored start', () => {
  const { store } = chain();
  store.transact((d) => d.update('B', { start: at(11, 2, 8), name: 'b' }));
  assert.deepEqual([store.get('B')!.name, store.get('B')!.start], ['b', at(11, 4, 8)], 'the rename commits, the start is pulled back');
  store.transact((d) => d.update('A', { duration: D }));
  assert.equal(store.get('B')!.start, at(11, 4, 8), 'B keeps its stored start, not the dragged one');
});

const every = (hours: DayHours) => new WorkCalendar({ week: Array(7).fill(hours) });
const shifts = new Map([['early', every([[360, 840]])], ['late', every([[720, 1200]])], ['night', every([[1200, 1440]])]]);
interface Person {
  readonly calendar?: string;
}
const staff = new Map<Id, Person>([['ann', { calendar: 'early' }], ['eve', { calendar: 'early' }], ['bob', { calendar: 'late' }], ['cat', { calendar: 'night' }], ['dan', {}]]);
const crewOf: ResourceSource<Person> = { records: { ids: () => [...staff.keys()], get: (id) => staff.get(id) }, calendar: (p) => p.calendar };
const assigned: TaskFieldMap<Rec> = { ...fields, assignments: 'assignments' };
const on = (...resources: string[]): Assignment[] => resources.map((resource) => ({ resource }));
const dates = (s: Store<Rec>) => s.ids().map((id) => [id, s.get(id)!.start, s.get(id)!.end]);

/** A on ann's early shift (06:00-14:00 every day) and B after it on the office calendar, from Monday 2026-11-02 08:00. */
function crew() {
  const store = make([]);
  const auto = autoSchedule(store, assigned, { project: { start: at(11, 2, 8) }, calendar: office, calendars: shifts, resources: crewOf });
  store.transact((d) => {
    d.add(dated({ id: 'A', duration: D, assignments: on('ann') }));
    d.add(dated({ id: 'B', duration: D, preds: [{ source: 'A' }] }));
  });
  return { store, auto };
}

test('a reassignment schedules on the intersection of the resource calendars and moves successors, in one undo step', () => {
  const { store } = crew();
  assert.deepEqual(dates(store), [['A', at(11, 2, 8), at(11, 3, 8)], ['B', at(11, 3, 8), at(11, 3, 17)]], 'A on the early shift');
  const version = store.version;
  store.transact((d) => d.update('A', { assignments: on('ann', 'bob') }));
  assert.deepEqual(dates(store), [['A', at(11, 2, 12), at(11, 5, 14)], ['B', at(11, 5, 14), at(11, 6, 14)]], 'A on 12:00-14:00, where early and late meet');
  assert.equal(store.version, version + 1, 'one transaction');
  store.undo();
  assert.deepEqual(dates(store), [['A', at(11, 2, 8), at(11, 3, 8)], ['B', at(11, 3, 8), at(11, 3, 17)]]);
  assert.deepEqual(store.get('A')!.assignments, on('ann'));
});

test('an edit that keeps every resolved calendar writes no dates', () => {
  const { store, auto } = crew();
  const B = store.get('B');
  for (const assignments of [[{ resource: 'ann', units: 0.5 }], on('eve'), on('ann', 'dan', 'ghost')]) {
    assert.deepEqual(auto.preview((d) => d.update('A', { assignments })), { ok: true, tasks: new Map(), conflicts: [] }, JSON.stringify(assignments));
    const was = store.get('A')!;
    const tx = store.transact((d) => d.update('A', { assignments }));
    assert.deepEqual(tx?.changes.map((c) => c.id), ['A'], JSON.stringify(assignments));
    assert.deepEqual(store.get('A'), { ...was, assignments }, 'only the assignments change');
    assert.equal(store.get('B'), B);
  }
});

test('an assignment interval edit through AssignmentField.write saves only the interval keys; a move writes no assignment', () => {
  const { store, auto } = crew();
  const field = assignmentField<Rec>('assignments');
  const B = store.get('B');
  const intervals: Assignment[] = [{ resource: 'ann', delay: 120 }, { resource: 'ann', delay: 60, duration: 240 }, { resource: 'ann', start: at(11, 2, 9) as Minute, end: at(11, 2, 11) as Minute }, { resource: 'ann' }];
  for (const next of intervals) {
    const was = store.get('A')!;
    const write = (d: Pick<Draft<Rec>, 'update'>) => d.update('A', (r) => field.write(r, [next]));
    assert.deepEqual(auto.preview(write), { ok: true, tasks: new Map(), conflicts: [] }, JSON.stringify(next));
    const tx = store.transact(write)!;
    assert.deepEqual(tx.changes.map((c) => c.id), ['A'], 'one record');
    assert.deepEqual(store.get('A'), { ...was, assignments: [next] }, 'no dates written');
    assert.equal(store.get('B'), B);
  }
  store.transact((d) => d.update('A', (r) => field.write(r, [intervals[1]!])));
  const list = store.get('A')!.assignments;
  const tx = store.transact((d) => d.update('A', { start: at(11, 3, 8) }))!;
  assert.notEqual(store.get('A')!.start, tx.changes[0]!.before!.start, 'A moved');
  for (const c of tx.changes) assert.equal(c.after!.assignments, c.before!.assignments, `${c.id}: the span is derived`);
  assert.equal(store.get('A')!.assignments, list);
});

test('an edit that leaves a task no working time is refused with no-working-time, in preview and commit', () => {
  const { store, auto } = crew();
  for (const edit of [{ assignments: on('ann', 'cat') }, { calendar: 'night' }]) {
    const write = (d: Pick<Draft<Rec>, 'update'>) => d.update('A', edit);
    assert.deepEqual(auto.preview(write), { ok: false, refusal: { kind: 'no-working-time', tasks: ['A'] } }, JSON.stringify(edit));
    const before = snapshot(store);
    const version = store.version;
    assert.throws(
      () => store.transact(write),
      (err) => err instanceof ScheduleRefusal && err.message === 'Not saved: the task would have no working time' && err.refusal.kind === 'no-working-time',
    );
    assert.deepEqual(snapshot(store), before, 'store unchanged');
    assert.equal(store.version, version, 'version unchanged');
    store.undo();
    assert.deepEqual(store.ids(), [], 'the last undo step is still the add');
    store.redo();
  }
});

test('a task loaded with no working time schedules on its own calendar and is not rewritten', () => {
  for (const [calendar, A] of [
    [undefined, { start: at(11, 2, 8), end: at(11, 2, 17) }],
    ['late', { start: at(11, 2, 12), end: at(11, 2, 20) }],
  ] as const) {
    const loaded: Rec = { id: 'A', duration: D, assignments: on('ann', 'cat'), ...(calendar && { calendar }), ...A };
    const store = make([loaded, { id: 'B', duration: D, preds: [{ source: 'A' }], start: at(11, 3, 8), end: at(11, 3, 17) }]);
    autoSchedule(store, assigned, { project: { start: at(11, 2, 8) }, calendar: office, calendars: shifts, resources: crewOf });
    store.transact((d) => d.update('B', { start: at(11, 2, 8) }));
    assert.equal(store.get('A'), loaded, `${calendar}: A is not rewritten`);
    assert.deepEqual(dates(store)[1], ['B', at(11, 3, 8), at(11, 3, 17)], `${calendar}: B follows A`);
    store.transact((d) => d.update('A', { duration: 2 * D }));
    assert.deepEqual(dates(store)[0], ['A', A.start, calendar ? at(11, 3, 20) : at(11, 3, 17)], `${calendar}: an edit that keeps A without working time schedules it on the fallback`);
    assert.deepEqual(store.get('A')!.assignments, on('ann', 'cat'), 'its assignments stay as loaded');
  }
});

test('autoSchedule without calendars schedules assigned tasks on the default calendar', () => {
  const store = make([]);
  autoSchedule(store, assigned, { project: { start: at(11, 2, 8) }, calendar: office, resources: { records: crewOf.records } });
  store.transact((d) => d.add(dated({ id: 'A', duration: D, assignments: on('ann', 'dan') })));
  assert.deepEqual(dates(store), [['A', at(11, 2, 8), at(11, 2, 17)]]);
});

test('a loaded calendar in the merged key space does not throw out of the load; the next edit throws RangeError', () => {
  const { store } = crew();
  store.transact((d) => d.update('A', { duration: D / 2 }));
  store.transact((d) => d.update('B', { calendar: '\0x' }), { origin: 'load' });
  assert.throws(() => store.transact((d) => d.update('A', { duration: 2 * D })), RangeError);
});

test('an edit from one loaded intersection with no working time to another is not refused and keeps the fallback', () => {
  const loaded: Rec = { id: 'A', duration: D, assignments: on('ann', 'cat'), start: at(11, 2, 8), end: at(11, 2, 17) };
  const store = make([loaded]);
  autoSchedule(store, assigned, { project: { start: at(11, 2, 8) }, calendar: office, calendars: shifts, resources: crewOf });
  store.transact((d) => d.update('A', { assignments: on('bob', 'cat') }));
  assert.deepEqual(store.get('A'), { ...loaded, assignments: on('bob', 'cat') }, 'late and night have no working time either; A stays on the default calendar');
});

test('without an assignments mapping no calendar is resolved: resources are not read and a task calendar key goes to the engine as is', () => {
  let reads = 0;
  const counted: ResourceSource<Person> = { records: crewOf.records, calendar: (p) => (reads++, p.calendar) };
  const store = make([]);
  autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office, calendars: shifts, resources: counted });
  store.transact((d) => {
    d.add(dated({ id: 'A', duration: D, calendar: 'late', assignments: on('ann') }));
    d.add(dated({ id: 'B', duration: D, preds: [{ source: 'A' }], assignments: on('cat') }));
  });
  assert.equal(reads, 0, 'no resource calendar is read');
  assert.deepEqual(dates(store), [['A', at(11, 2, 12), at(11, 2, 20)], ['B', at(11, 3, 8), at(11, 3, 17)]], 'A on its own calendar, B on the default');
  store.transact((d) => d.update('B', { calendar: '\0x' }), { origin: 'load' });
  assert.throws(() => store.transact((d) => d.update('A', { duration: 2 * D })), ScheduleError, 'with no merged calendar a U+0000 key is an unknown key');
});

test('kind, parent and constraint as accessors: an edit at a nested path reschedules like a key, and writes only its path', () => {
  type Issue = { readonly id: string; readonly start?: number; readonly end?: number; readonly duration?: number; readonly preds?: readonly Predecessor[]; readonly f: { readonly parent?: { readonly id: string } | undefined; readonly type?: TaskKind; readonly pin?: Constraint | undefined } };
  const pin: RecordField<Issue, Constraint> = { read: (r) => r.f.pin, write: (r, c) => ({ ...r, f: { ...r.f, pin: c } }) };
  const nested: TaskFieldMap<Issue> = {
    start: 'start',
    end: 'end',
    duration: 'duration',
    predecessors: 'preds',
    kind: { read: (r) => r.f.type, write: (r, type) => ({ ...r, f: { ...r.f, type } }) },
    parent: { read: (r) => r.f.parent?.id, write: (r, p) => ({ ...r, f: { ...r.f, parent: p === undefined ? undefined : { id: String(p) } } }) },
    constraint: pin,
  };
  const store = createStore<Issue>({ getId: (r) => r.id, records: [] });
  autoSchedule(store, nested, { project: { start: at(11, 2, 8) }, calendar: office });
  store.transact((d) => {
    d.add({ id: 'S', f: { type: 'summary' } });
    d.add({ id: 'A', start: at(11, 2, 8), duration: D, f: { parent: { id: 'S' } } });
    d.add({ id: 'B', start: at(11, 2, 8), duration: D, preds: [{ source: 'S' }], f: {} });
  });
  assert.equal(store.get('B')!.start, at(11, 3, 8), 'B follows the summary A is in through the nested parent');
  const a = store.get('A')!;
  store.transact((d) => d.update('A', (r) => pin.write(r, { type: 'SNET', date: at(11, 4, 8) as Minute })));
  assert.equal(store.get('A')!.start, at(11, 4, 8), 'a nested constraint edit is watched');
  assert.equal(store.get('B')!.start, at(11, 5, 8), 'and moves the summary successor');
  assert.equal(store.get('A')!.f.parent, a.f.parent, 'the nested parent object is kept');
});

test('a summary whose rolled-up dates move gets their work time as its duration, only where its duration holds one', () => {
  const store = make([]);
  autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  store.transact((d) => {
    d.add({ id: 'S', kind: 'summary', duration: D });
    d.add({ id: 'T', kind: 'summary', parent: 'S' });
    d.add(dated({ id: 'A', duration: D, parent: 'T' }));
    d.add(dated({ id: 'B', duration: D, parent: 'T', preds: [{ source: 'A' }] }));
  });
  assert.equal(store.get('S')!.duration, 2 * D, 'added: the rolled-up span');
  const before = snapshot(store);
  store.transact((d) => d.update('A', { duration: 3 * D }));
  assert.equal(store.get('S')!.end, at(11, 5, 17));
  assert.equal(store.get('S')!.duration, 4 * D, 'the summary duration follows its moved end');
  assert.ok(!('duration' in store.get('T')!), 'a summary with no duration gets none');
  store.undo();
  assert.deepEqual(snapshot(store), before, 'one undo restores the edit, the dates and the duration');
});

test('a childless summary with no start is unscheduled like a milestone with none: no dates are made up and its links are ignored', () => {
  const store = make([]);
  autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  store.transact((d) => {
    d.add(dated({ id: 'A', duration: 2 * D }));
    d.add({ id: 'E', kind: 'summary', duration: D, preds: [{ source: 'A' }] });
    d.add(dated({ id: 'X', duration: D, preds: [{ source: 'E' }] }));
  });
  assert.deepEqual(store.get('E'), { id: 'E', kind: 'summary', duration: D, preds: [{ source: 'A' }] }, 'added: no dates');
  assert.equal(store.get('X')!.start, at(11, 2, 8), 'X is not pushed through E');
  store.transact((d) => d.update('E', { duration: 2 * D }));
  assert.equal(store.get('E')!.start, undefined, 'edited: still no dates');
  store.transact((d) => d.update('E', { start: at(11, 2, 8) }));
  assert.deepEqual([store.get('E')!.start, store.get('E')!.end, store.get('E')!.duration], [at(11, 4, 8), undefined, 2 * D], 'given a start, it is placed after A as long as its duration, with no end made up');
  assert.equal(store.get('X')!.start, at(11, 6, 8), 'and pushes X past it');
  store.transact((d) => d.update('E', ({ start: _s, end: _e, ...rest }) => rest));
  assert.equal(store.get('X')!.start, at(11, 6, 8), 'a start taken away again leaves X where it is');
  store.transact((d) => d.update('X', { start: at(11, 2, 8), end: at(11, 2, 17) }));
  assert.equal(store.get('X')!.start, at(11, 2, 8), 'and no longer holds it back');
  assert.equal(store.get('E')!.start, undefined);
  store.transact((d) => d.add(dated({ id: 'C', duration: D })));
  store.transact((d) => d.update('C', { parent: 'E' }));
  assert.deepEqual([store.get('E')!.start, store.get('E')!.end], [at(11, 4, 8), at(11, 4, 17)], 'given a dated child, it spans the child, after A');
  assert.equal(store.get('X')!.start, at(11, 5, 8), 'and holds X back again');
});

test('a childless summary with stored dates keeps its span through edits, moves whole when pushed, and rolls up once it has a child', () => {
  const records: Rec[] = [
    { id: 'A', start: at(11, 2, 8), end: at(11, 2, 17), duration: D },
    { id: 'E', kind: 'summary', start: at(11, 3, 8), end: at(11, 5, 17), duration: 3 * D, preds: [{ source: 'A' }] },
    { id: 'X', start: at(11, 6, 8), end: at(11, 6, 17), duration: D, preds: [{ source: 'E' }] },
    { id: 'Z', start: at(11, 2, 8), end: at(11, 2, 17), duration: D },
  ];
  const store = make(records);
  autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  store.transact((d) => d.update('Z', { duration: 2 * D }));
  assert.deepEqual(snapshot(store).slice(0, 3), records.slice(0, 3), 'an edit elsewhere leaves E and X as stored');
  store.transact((d) => d.update('A', { duration: 2 * D }));
  assert.deepEqual(store.get('E'), { ...records[1], start: at(11, 4, 8), end: at(11, 6, 17) }, 'a longer A moves E whole, its duration kept');
  assert.deepEqual([store.get('X')!.start, store.get('X')!.end], [at(11, 9, 8), at(11, 9, 17)], 'and X follows its end');
  store.undo();
  assert.deepEqual(snapshot(store).slice(0, 3), records.slice(0, 3), 'one undo restores them');
  store.transact((d) => d.update('E', { end: at(11, 4, 17) }));
  assert.deepEqual(store.get('E'), { ...records[1], end: at(11, 4, 17), duration: 2 * D }, 'a resize of E writes the work between its dates as its duration');
  assert.equal(store.get('X')!.start, at(11, 6, 8), 'and X keeps its place, as preserve does');
  store.transact((d) => d.add({ id: 'C', parent: 'E', start: at(11, 3, 8), end: at(11, 3, 17), duration: D }));
  assert.deepEqual(store.get('E'), { ...records[1], end: at(11, 3, 17), duration: D }, 'its first child makes it the rollup of that child');
  store.transact((d) => d.update('C', { start: at(11, 4, 8), end: at(11, 4, 17) }));
  store.transact((d) => d.remove('C'));
  assert.deepEqual(store.get('E'), { ...records[1], start: at(11, 4, 8), end: at(11, 4, 17), duration: D }, 'with its last child gone it keeps the span it last rolled up');
  store.transact((d) => d.update('A', { duration: 3 * D }));
  assert.deepEqual(store.get('E'), { ...records[1], start: at(11, 5, 8), end: at(11, 5, 17), duration: D }, 'and moves with that span');
});

test('an edit that puts a childless summary end before its start is refused with end-before-start, as for a task; its end wins over a start', () => {
  const E: Rec = { id: 'E', kind: 'summary', start: at(11, 3, 8), end: at(11, 5, 17), duration: 3 * D };
  const store = make([E, { id: 'S', kind: 'summary', start: at(11, 2, 8), end: at(11, 2, 17) }, { id: 'C', parent: 'S', start: at(11, 2, 8), end: at(11, 2, 17), duration: D }]);
  const auto = autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  const before = snapshot(store);
  const refused = { ok: false, refusal: { kind: 'end-before-start', tasks: ['E'] } };
  const isRefused = (err: unknown) => err instanceof ScheduleRefusal && (assert.deepEqual(err.refusal, refused.refusal), true);
  for (const edit of [{ end: at(11, 2, 17) }, { start: at(11, 6, 8) }, { start: at(11, 6, 8), end: at(11, 5, 8) }]) {
    assert.deepEqual(auto.preview((d) => d.update('E', edit)), refused, JSON.stringify(edit));
    assert.throws(() => store.transact((d) => d.update('E', edit)), isRefused, JSON.stringify(edit));
    assert.deepEqual(snapshot(store), before, 'the store is unchanged');
  }
  store.transact((d) => d.update('E', { start: at(11, 4, 8) }));
  assert.deepEqual(store.get('E'), { ...E, start: at(11, 4, 8), duration: 2 * D }, 'a start alone keeps the end, as a task whose length comes from its dates');
  store.transact((d) => d.update('S', { end: at(11, 2, 8) }));
  assert.deepEqual(store.get('S'), before[1], 'a summary with a child takes the span of its child');
  store.transact((d) => d.add({ id: 'X', kind: 'summary', start: at(11, 3, 8), end: at(11, 2, 17) }), { origin: 'load' });
  store.transact((d) => d.update('X', { start: at(11, 3, 9) }));
  assert.equal(store.get('X')!.start, at(11, 3, 9), 'an end the store already had before the start does not block an edit');
});

/** A -> U -> B and A -> C, where U has a duration and no dates. */
function undatedChain() {
  const store = make([
    { id: 'A', start: at(11, 2, 8), duration: 2 * D },
    { id: 'U', duration: 3 * D, preds: [{ source: 'A' }] },
    { id: 'B', start: at(11, 4, 8), duration: D, preds: [{ source: 'U' }] },
    { id: 'C', start: at(11, 4, 8), duration: D, preds: [{ source: 'A' }] },
  ]);
  const auto = autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  const txs: string[][] = [];
  store.subscribe((tx) => txs.push(tx.changes.map((c) => c.id as string)));
  return { store, auto, txs };
}

test('a task with no dates is unscheduled: no pass dates it, and links through it move nothing', () => {
  const { store, txs } = undatedChain();
  const U = store.get('U');
  const B = store.get('B');
  store.transact((d) => d.update('A', { start: at(11, 3, 8) }));
  assert.deepEqual(txs, [['A', 'C']], 'only A and its dated successor C are written');
  assert.equal(store.get('U'), U, 'U gets no dates');
  assert.equal(store.get('B'), B, 'B is not bound to A through U');
  assert.equal(store.get('C')!.start, at(11, 5, 8));
  store.transact((d) => d.update('U', { duration: 2 * D }));
  assert.deepEqual(store.get('U'), { ...U, duration: 2 * D }, 'a duration alone leaves it unscheduled');
  store.transact((d) => {
    d.add({ id: 'N', duration: D, preds: [{ source: 'A' }] });
    d.add({ id: 'M', kind: 'milestone' });
  });
  assert.deepEqual([store.get('N'), store.get('M')], [{ id: 'N', duration: D, preds: [{ source: 'A' }] }, { id: 'M', kind: 'milestone' }], 'added undated records stay undated');
});

test('an undated task given a start is scheduled in that transaction, and clearing both dates unschedules it again', () => {
  const { store, auto, txs } = undatedChain();
  const before = snapshot(store);
  const give = (d: Pick<Draft<Rec>, 'update'>) => d.update('U', { start: at(11, 2, 8) });
  const preview = auto.preview(give);
  assert.ok(preview.ok);
  assert.deepEqual(preview.tasks.get('U'), { start: at(11, 4, 8), end: at(11, 6, 17) }, 'the preview places it after A');
  store.transact(give);
  assert.deepEqual(store.get('U'), { id: 'U', start: at(11, 4, 8), duration: 3 * D, preds: [{ source: 'A' }] }, 'pushed to the bound, and given no end');
  assert.equal(store.get('B')!.start, at(11, 9, 8), 'its successor moves after it');
  assert.deepEqual(txs, [['U', 'B']], 'in one transaction');
  store.undo();
  assert.deepEqual(snapshot(store), before, 'one undo reverts the start and what it moved');
  store.redo();
  store.transact((d) => d.update('U', ({ start: _, ...r }) => r));
  assert.deepEqual(store.get('U'), { id: 'U', duration: 3 * D, preds: [{ source: 'A' }] }, 'with no dates it keeps its duration');
  store.transact((d) => d.update('A', { start: at(11, 3, 8) }));
  assert.equal(store.get('U')!.start, undefined, 'and is unscheduled again');
});

test('a task with only an end is unscheduled: its edit writes only the end, and links to and from it move nothing', () => {
  const E: Rec = { id: 'E', end: at(11, 4, 17), preds: [{ source: 'A' }] };
  const F: Rec = { id: 'F', start: at(11, 3, 8), end: at(11, 3, 17), duration: D, preds: [{ source: 'E' }] };
  const store = make([{ id: 'A', start: at(11, 2, 8), end: at(11, 2, 17), duration: D }, E, F]);
  const auto = autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  const txs: string[][] = [];
  store.subscribe((tx) => txs.push(tx.changes.map((c) => c.id as string)));
  const late = (d: Pick<Draft<Rec>, 'update'>) => d.update('E', { end: at(11, 10, 17) });
  const preview = auto.preview(late);
  assert.ok(preview.ok);
  assert.deepEqual([...preview.tasks.keys()], [], 'the preview moves nothing');
  store.transact(late);
  assert.deepEqual(store.get('E'), { ...E, end: at(11, 10, 17) }, 'only the end is written, no start is made');
  store.transact((d) => d.update('A', { start: at(11, 9, 8) }));
  assert.equal(store.get('E')!.end, at(11, 10, 17), 'a later predecessor does not push it');
  assert.equal(store.get('F'), F, 'its successor stays');
  assert.deepEqual(txs, [['E'], ['A']]);
  store.transact((d) => d.update('E', { start: at(11, 2, 8) }));
  assert.equal(store.get('E')!.start, at(11, 10, 8), 'given a start, it is scheduled after its predecessor');
});

test('a task with only a start is unscheduled: its edit writes only the start, and links to and from it move nothing', () => {
  const S: Rec = { id: 'S', start: at(11, 3, 8), preds: [{ source: 'A' }] };
  const F: Rec = { id: 'F', start: at(11, 3, 8), end: at(11, 3, 17), duration: D, preds: [{ source: 'S' }] };
  const store = make([{ id: 'A', start: at(11, 2, 8), end: at(11, 2, 17), duration: D }, S, F]);
  const auto = autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  const txs: string[][] = [];
  store.subscribe((tx) => txs.push(tx.changes.map((c) => c.id as string)));
  const later = (d: Pick<Draft<Rec>, 'update'>) => d.update('S', { start: at(11, 10, 8) });
  const preview = auto.preview(later);
  assert.ok(preview.ok);
  assert.deepEqual([...preview.tasks.keys()], [], 'the preview moves nothing');
  store.transact(later);
  assert.deepEqual(store.get('S'), { ...S, start: at(11, 10, 8) }, 'only the start is written, no end or duration is made');
  store.transact((d) => d.update('A', { start: at(11, 12, 8) }));
  assert.equal(store.get('S')!.start, at(11, 10, 8), 'a later predecessor does not push it');
  assert.equal(store.get('F'), F, 'its successor stays');
  assert.deepEqual(txs, [['S'], ['A']]);
  store.transact((d) => d.update('S', { duration: D }));
  assert.equal(store.get('S')!.start, at(11, 13, 8), 'given a duration, it is scheduled after its predecessor');
});

test('a record with one date given the other before it is refused by name', () => {
  const store = make([{ id: 'S', start: at(11, 10, 8) }, { id: 'E', end: at(11, 4, 17) }]);
  autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  const refusedFor = (id: string) => (err: unknown) => err instanceof ScheduleRefusal && (assert.deepEqual(err.refusal, { kind: 'end-before-start', tasks: [id] }), true);
  assert.throws(() => store.transact((d) => d.update('S', { end: at(11, 9, 17) })), refusedFor('S'));
  assert.throws(() => store.transact((d) => d.update('E', { start: at(11, 5, 8) })), refusedFor('E'));
});

test('a milestone with only a start is scheduled, and a pass that moves it writes only its start', () => {
  const M: Rec = { id: 'M', kind: 'milestone', start: at(11, 3, 8), preds: [{ source: 'A' }] };
  const F: Rec = { id: 'F', start: at(11, 3, 8), end: at(11, 3, 17), duration: D, preds: [{ source: 'M' }] };
  const store = make([{ id: 'A', start: at(11, 2, 8), end: at(11, 2, 17), duration: D }, M, F]);
  autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  store.transact((d) => d.update('A', { start: at(11, 4, 8) }));
  assert.deepEqual(store.get('M'), { ...M, start: at(11, 4, 17) }, 'pushed by its predecessor, it gets no end');
  assert.equal(store.get('F')!.start, at(11, 5, 8), 'it still pushes its successor');
  store.transact((d) => d.update('M', { start: at(11, 10, 8) }));
  assert.deepEqual(store.get('M'), { ...M, start: at(11, 10, 8) }, 'its own edit writes only its start');
  assert.equal(store.get('F')!.start, at(11, 10, 8));
});

test('a task with a start and a duration but no end is scheduled, and a pass that moves it writes no end', () => {
  const T: Rec = { id: 'T', start: at(11, 3, 8), duration: D, preds: [{ source: 'A' }] };
  const F: Rec = { id: 'F', start: at(11, 4, 8), end: at(11, 4, 17), duration: D, preds: [{ source: 'T' }] };
  const store = make([{ id: 'A', start: at(11, 2, 8), end: at(11, 2, 17), duration: D }, T, F]);
  autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  store.transact((d) => d.update('A', { start: at(11, 4, 8) }));
  assert.deepEqual(store.get('T'), { ...T, start: at(11, 5, 8) }, 'pushed by its predecessor, it gets no end');
  assert.equal(store.get('F')!.start, at(11, 6, 8), 'its duration still pushes its successor');
  store.transact((d) => d.update('T', { start: at(11, 10, 8) }));
  assert.deepEqual(store.get('T'), { ...T, start: at(11, 10, 8) }, 'its own edit writes only its start');
  assert.equal(store.get('F')!.start, at(11, 11, 8));
  store.transact((d) => d.update('T', { duration: 2 * D }));
  assert.deepEqual(store.get('T'), { ...T, start: at(11, 10, 8), duration: 2 * D }, 'a longer duration writes no end');
  assert.equal(store.get('F')!.start, at(11, 12, 8));
});

test('a task with a start and an end but no duration is scheduled from its dates, and a pass that moves it writes no duration', () => {
  const T: Rec = { id: 'T', start: at(11, 3, 8), end: at(11, 3, 17), preds: [{ source: 'A' }] };
  const F: Rec = { id: 'F', start: at(11, 4, 8), end: at(11, 4, 17), duration: D, preds: [{ source: 'T' }] };
  const store = make([{ id: 'A', start: at(11, 2, 8), end: at(11, 2, 17), duration: D }, T, F]);
  autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  store.transact((d) => d.update('A', { start: at(11, 4, 8) }));
  assert.deepEqual(store.get('T'), { ...T, start: at(11, 5, 8), end: at(11, 5, 17) }, 'pushed by its predecessor, it gets no duration');
  assert.equal(store.get('F')!.start, at(11, 6, 8), 'its dates still push its successor');
  store.transact((d) => d.update('T', { start: at(11, 10, 8), end: at(11, 10, 17) }));
  assert.deepEqual(store.get('T'), { ...T, start: at(11, 10, 8), end: at(11, 10, 17) }, 'its own move writes only its dates');
  assert.equal(store.get('F')!.start, at(11, 11, 8));
  store.transact((d) => d.update('T', { end: at(11, 11, 17) }));
  assert.deepEqual(store.get('T'), { ...T, start: at(11, 10, 8), end: at(11, 11, 17) }, 'a later end writes no duration');
  assert.equal(store.get('F')!.start, at(11, 12, 8));
});

test('a percent lag follows the predecessor duration in the same transaction, and the stored lag stays a percentage', () => {
  const store = make([]);
  autoSchedule(store, fields, { project: { start: at(11, 2, 8) }, calendar: office });
  const preds: readonly Predecessor[] = [{ source: 'A', lag: 50, lagUnit: 'percent' }];
  store.transact((d) => {
    d.add(dated({ id: 'A', duration: 2 * D }));
    d.add(dated({ id: 'B', duration: D, preds }));
  });
  const where = () => [store.get('A')!.end, store.get('B')!.start];
  assert.deepEqual(where(), [at(11, 3, 17), at(11, 5, 8)], 'half of two days of work');
  const before = snapshot(store);
  store.transact((d) => d.update('A', { duration: 4 * D }));
  assert.deepEqual(where(), [at(11, 5, 17), at(11, 10, 8)], 'half of four days of work');
  assert.deepEqual(store.get('B')!.preds, preds, 'the stored lag is still the percentage');
  store.undo();
  assert.deepEqual(snapshot(store), before, 'one undo restores the predecessor and the successor');
});

test('a predecessor list that differs only in its lag unit is a relink', () => {
  const { store } = chain();
  store.transact((d) => d.update('B', { preds: [{ source: 'A', lag: D, lagUnit: 'elapsed' }] }));
  assert.equal(store.get('B')!.start, at(11, 4, 8), 'eight clock hours after A ends is still the same night');
  // The same `lag` with another unit: the successor moves only if the comparison that decides a relink reads the unit.
  store.transact((d) => d.update('B', { preds: [{ source: 'A', lag: D }] }));
  assert.equal(store.get('B')!.start, at(11, 5, 8), 'one working day after A ends');
});

// Actual dates and the status date in the store.
interface Done extends Rec {
  readonly actualStart?: number | undefined;
  readonly actualEnd?: number | undefined;
  readonly remaining?: number;
  readonly progress?: number;
}
const doneFields: TaskFieldMap<Done> = { ...(fields as TaskFieldMap<Done>), actualStart: 'actualStart', actualEnd: 'actualEnd', remaining: 'remaining' };

/** A one-day A, a finished B after it, and C after B, with the actual fields mapped. */
function worked(options: Partial<AutoScheduleOptions> = {}, b: Partial<Done> = {}) {
  const store = createStore<Done>({ getId: (r) => r.id, records: [] });
  const auto = autoSchedule(store, doneFields, { project: { start: at(12, 7, 8) }, calendar: office, ...options });
  store.transact((d) => {
    d.add({ id: 'A', duration: D, start: at(12, 7, 8), end: at(12, 7, 17) });
    d.add({ id: 'B', duration: D, start: at(12, 8, 8), end: at(12, 8, 17), preds: [{ source: 'A' }], actualStart: at(12, 8, 8), actualEnd: at(12, 8, 17), ...b });
    d.add({ id: 'C', duration: D, start: at(12, 9, 8), end: at(12, 9, 17), preds: [{ source: 'B' }] });
  });
  return { store, auto };
}

test('a finished task is not moved by its predecessor, and moving it by hand is refused', () => {
  const { store } = worked();
  store.transact((d) => d.update('A', { duration: 3 * D, end: at(12, 9, 17) }));
  assert.deepEqual([store.get('B')!.start, store.get('B')!.end], [at(12, 8, 8), at(12, 8, 17)], 'B stays on its actual dates');
  assert.deepEqual([store.get('C')!.start, store.get('C')!.end], [at(12, 9, 8), at(12, 9, 17)], 'C follows the actual end');
  const version = store.version;
  let refusal: unknown;
  assert.throws(
    () => store.transact((d) => d.update('B', { start: at(12, 9, 8), end: at(12, 9, 17) })),
    (e) => ((refusal = e), e instanceof ScheduleRefusal),
  );
  assert.deepEqual((refusal as ScheduleRefusal).refusal, { kind: 'actual', tasks: ['B'] });
  assert.equal(store.version, version, 'the refused edit wrote nothing');
  store.transact((d) => d.update('B', { actualEnd: at(12, 9, 17) }));
  assert.deepEqual([store.get('B')!.end, store.get('B')!.duration], [at(12, 9, 17), 2 * D], 'a later actual end is the end, and the duration is the work between the actual dates');
  assert.equal(store.get('C')!.start, at(12, 10, 8), 'and the successor follows it');
});

test('writing actual dates moves the task and its successors in one transaction, and one undo restores them', () => {
  const { store } = worked({ gaps: 'compress' }, { actualStart: undefined, actualEnd: undefined });
  const before = store.ids().map((id) => store.get(id));
  store.transact((d) => d.update('B', { actualStart: at(12, 5, 10), actualEnd: at(12, 5, 15) }));
  assert.deepEqual([store.get('B')!.start, store.get('B')!.end], [at(12, 5, 10), at(12, 5, 15)], 'a weekend is kept as it happened');
  assert.equal(store.get('B')!.duration, D, 'no working time between them leaves the duration as it was');
  assert.equal(store.get('C')!.start, at(12, 7, 8), 'C follows the actual end, at the next working minute');
  store.undo();
  assert.deepEqual(
    store.ids().map((id) => store.get(id)),
    before,
    'one undo restores the edit and what it moved',
  );
});

test('an actual end before the actual start is refused, like an end before a start', () => {
  const { store } = worked();
  const version = store.version;
  assert.throws(
    () => store.transact((d) => d.update('B', { actualEnd: at(12, 7, 17) })),
    (e) => e instanceof ScheduleRefusal && e.refusal.kind === 'end-before-start' && e.refusal.tasks.join() === 'B',
  );
  assert.equal(store.version, version);
});

test('the end of a started task grows the work it has left, and one undo puts both back', () => {
  const store = createStore<Done>({ getId: (r) => r.id, records: [] });
  autoSchedule(store, doneFields, { project: { start: at(12, 7, 8) }, calendar: office });
  store.transact((d) => d.add({ id: 'A', duration: 2 * D, start: at(12, 7, 8), end: at(12, 8, 17), actualStart: at(12, 7, 8), remaining: D }));
  store.transact((d) => d.update('A', { end: at(12, 9, 17) }));
  assert.equal(store.get('A')!.duration, 3 * D, 'a day on the end is a day of work');
  assert.equal(store.get('A')!.remaining, 2 * D, 'the day added is work left, not work done');
  store.undo();
  assert.equal(store.get('A')!.duration, 2 * D);
  assert.equal(store.get('A')!.remaining, D);
  store.transact((d) => d.update('A', { remaining: 2 * D }));
  assert.equal(store.get('A')!.duration, 2 * D, 'a progress report alone leaves the length, so more is left to do');
  assert.equal(store.get('A')!.remaining, 2 * D, 'the value written stays');
  assert.equal(store.get('A')!.end, at(12, 8, 17));
});

test('a started task cut to what it has done or less ends there, by its duration as by its end', () => {
  for (const [edit, end, duration] of [
    [{ duration: D / 2 }, at(12, 7, 12), D / 2],
    [{ end: at(12, 7, 12) }, at(12, 7, 12), D / 2],
    [{ duration: D }, at(12, 7, 17), D],
  ] as const) {
    const store = createStore<Done>({ getId: (r) => r.id, records: [{ id: 'A', duration: 3 * D, start: at(12, 7, 8), end: at(12, 9, 17), actualStart: at(12, 7, 8), remaining: 2 * D }] });
    autoSchedule(store, doneFields, { project: { start: at(12, 7, 8) }, calendar: office });
    store.transact((d) => d.update('A', edit));
    const a = store.get('A')!;
    assert.deepEqual([a.start, a.end, a.duration, a.remaining], [at(12, 7, 8), end, duration, 0], JSON.stringify(edit));
  }
});

test('progress alone schedules the same whatever it reads, until accessors read it as actual dates', () => {
  const dates = (progress: number, map: TaskFieldMap<Done> = doneFields) => {
    const store = createStore<Done>({ getId: (r) => r.id, records: [] });
    autoSchedule(store, map, { project: { start: at(12, 7, 8) }, calendar: office });
    store.transact((d) => {
      d.add({ id: 'A', duration: 2 * D, start: at(12, 7, 8), end: at(12, 8, 17), progress });
      d.add({ id: 'B', duration: D, start: at(12, 9, 8), end: at(12, 9, 17), preds: [{ source: 'A' }] });
    });
    store.transact((d) => d.update('A', { start: at(12, 4, 8) }));
    return store.ids().map((id) => [store.get(id)!.start, store.get(id)!.end]);
  };
  assert.deepEqual(dates(0.5), dates(1), 'a progress field alone is not read');
  const read: TaskFieldMap<Done> = { ...doneFields, actualStart: (r) => (r.progress ? (r.start as Minute) : undefined), remaining: (r) => (r.duration ?? 0) * (1 - (r.progress ?? 0)) };
  assert.deepEqual(dates(1, read), [[at(12, 4, 8), at(12, 8, 17)], [at(12, 9, 8), at(12, 9, 17)]], 'read as finished, it holds the dates it was dropped on');
  assert.deepEqual(dates(0.5, read), [[at(12, 4, 8), at(12, 7, 17)], [at(12, 9, 8), at(12, 9, 17)]], 'half done, only the half left is placed again, and its successor keeps its start');
});

test('a status date set later places only what the next edit touches, and writes nothing itself', () => {
  const { store, auto } = worked({}, { actualStart: undefined, actualEnd: undefined });
  const before = store.ids().map((id) => store.get(id));
  auto.setStatusDate(at(12, 14, 8));
  assert.deepEqual(store.ids().map((id) => store.get(id)), before, 'setting it writes nothing');
  store.transact((d) => d.update('A', { duration: 2 * D }));
  assert.deepEqual([store.get('A')!.start, store.get('A')!.end], [at(12, 14, 8), at(12, 15, 17)], 'the edited task starts at the status date');
  assert.equal(store.get('C')!.start, at(12, 17, 8), 'its successors follow');
  store.transact((d) => d.update('A', { start: at(12, 7, 8) }));
  assert.equal(store.get('A')!.start, at(12, 14, 8), 'dragged into the past it snaps to the status date');
  auto.setStatusDate(null);
  store.transact((d) => d.update('A', { start: at(12, 7, 8) }));
  assert.equal(store.get('A')!.start, at(12, 7, 8), 'cleared, the same drag lands where it was dropped');
});

// Clock-time lengths. 2026-12-01 is a Tuesday and 2026-12-04 a Friday.
const dec = (day: number, hour = 0) => minuteFromCivil({ year: 2026, month: 12, day, hour });
const clockFields: TaskFieldMap<Rec> = { ...fields, durationUnit: 'unit', calendar: 'calendar', assignments: 'assignments' };

function cureStore(options: Partial<AutoScheduleOptions> = {}, cure: Partial<Rec> = {}) {
  const store = make([]);
  const auto = autoSchedule(store, clockFields, { project: { start: dec(1, 8) }, calendar: office, ...options });
  store.transact((d) => {
    d.add({ id: 'cure', start: dec(1, 8), end: dec(2, 8), duration: 24 * 60, unit: 'elapsed', ...cure });
    d.add({ id: 'strip', start: dec(2, 8), end: dec(2, 12), duration: 240, preds: [{ source: 'cure' }] });
  });
  return { store, auto };
}
const span = (store: Store<Rec>, id: string) => [store.get(id)!.start, store.get(id)!.end, store.get(id)!.duration];

test('a clock-time task moved across a weekend keeps its real length, and one undo puts it back', () => {
  const { store } = cureStore();
  assert.deepEqual(span(store, 'cure'), [dec(1, 8), dec(2, 8), 24 * 60]);
  store.transact((d) => d.update('cure', { start: dec(4, 8) }));
  assert.deepEqual(span(store, 'cure'), [dec(4, 8), dec(5, 8), 24 * 60], 'Friday 08:00 to Saturday 08:00');
  assert.deepEqual(span(store, 'strip'), [dec(7, 8), dec(7, 12), 240], 'the successor waits for Monday');
  store.undo();
  assert.deepEqual([span(store, 'cure'), span(store, 'strip')], [[dec(1, 8), dec(2, 8), 24 * 60], [dec(2, 8), dec(2, 12), 240]]);
  store.redo();
  assert.deepEqual(span(store, 'cure'), [dec(4, 8), dec(5, 8), 24 * 60]);
});

test('an edit of the unit reschedules the task and what follows it in the same transaction', () => {
  const { store } = cureStore();
  store.transact((d) => d.update('cure', ({ unit: _u, ...rest }) => rest));
  assert.deepEqual(span(store, 'cure'), [dec(1, 8), dec(3, 17), 24 * 60], '1440 work minutes is three working days');
  store.undo();
  assert.deepEqual(span(store, 'cure'), [dec(1, 8), dec(2, 8), 24 * 60]);
});

test('a clock-time task takes no calendar: not its own key, not its resources', () => {
  const night = new WorkCalendar({ week: Array.from({ length: 7 }, () => [[0, 240]] as DayHours) });
  const nightShift: ResourceSource<Person> = { records: { ids: () => ['ann'], get: () => ({ id: 'ann', calendar: 'night' }) }, calendar: (p) => p.calendar };
  const { store, auto } = cureStore({ calendars: new Map([['night', night]]), resources: nightShift }, { calendar: 'night', assignments: [{ resource: 'ann' }] });
  assert.deepEqual(span(store, 'cure'), [dec(1, 8), dec(2, 8), 24 * 60]);
  assert.equal(auto.calendarOf(store.get('cure')!).isWorking(dec(5, 3) as Minute), true, 'calendarOf works around the clock');
  assert.equal(auto.calendarOf(store.get('strip')!).isWorking(dec(5, 3) as Minute), false, 'and the other task keeps the office calendar');
});

test('a resize of a clock-time task writes its length in clock minutes', () => {
  const { store } = cureStore();
  store.transact((d) => d.update('cure', { end: dec(2, 20) }));
  assert.deepEqual(span(store, 'cure'), [dec(1, 8), dec(2, 20), 36 * 60], 'start to end is 36 clock hours');
});
