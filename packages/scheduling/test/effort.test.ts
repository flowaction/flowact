import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Id, type Store } from '@flowact/data';
import {
  asMinute,
  autoSchedule,
  loadItems,
  minuteFromCivil,
  ScheduleRefusal,
  type Assignment,
  type AutoScheduleOptions,
  type Constraint,
  type FixedValue,
  type Predecessor,
  type ResourceSource,
  type Segment,
  type TaskFieldMap,
  type TaskKind,
} from '@flowact/scheduling';
import { office, type Minute } from './projects.ts';
import { int, rng } from './rng.ts';

interface Job {
  readonly id: string;
  readonly name?: string;
  readonly kind?: TaskKind;
  readonly start?: number;
  readonly end?: number;
  readonly duration?: number;
  readonly preds?: readonly Predecessor[];
  readonly constraint?: Constraint;
  readonly assignments?: readonly Assignment[];
  readonly segments?: readonly Segment[];
  readonly work?: number;
  readonly fixed?: FixedValue;
  readonly actualStart?: number;
  readonly actualEnd?: number;
  readonly remaining?: number;
}

const plain: TaskFieldMap<Job> = {
  start: 'start',
  end: 'end',
  duration: 'duration',
  kind: 'kind',
  predecessors: 'preds',
  constraint: 'constraint',
  assignments: 'assignments',
  segments: 'segments',
  actualStart: 'actualStart',
  actualEnd: 'actualEnd',
  remaining: 'remaining',
};
const effortFields: TaskFieldMap<Job> = { ...plain, work: 'work', fixed: 'fixed' };

const staff = new Map<Id, { id: string }>([['ann', { id: 'ann' }], ['bob', { id: 'bob' }], ['cid', { id: 'cid' }]]);
const crew: ResourceSource<{ id: string }> = { records: { ids: () => [...staff.keys()], get: (id) => staff.get(id) } };

const at = (month: number, day: number, hour = 0, minute = 0) => minuteFromCivil({ year: 2026, month, day, hour, minute });
const D = 480;
const T0 = at(11, 2, 8);
const on = (...names: string[]): Assignment[] => names.map((resource) => ({ resource }));

/** A store holding `records`, with the effort fields mapped unless `map` says otherwise. */
function project(records: readonly Job[], options: Partial<AutoScheduleOptions<{ id: string }>> = {}, map: TaskFieldMap<Job> = effortFields) {
  const store = createStore<Job>({ getId: (r) => r.id, records });
  const auto = autoSchedule(store, map, { project: { start: T0 }, calendar: office, resources: crew, ...options });
  return { store, auto };
}

/** One 960 minute task on ann from Monday 08:00, with 960 minutes of work booked. */
const task = (over: Partial<Job> = {}): Job => ({ id: 'A', start: T0, end: office.add(asMinute(T0), 2 * D), duration: 2 * D, assignments: on('ann'), work: 2 * D, ...over });

const shape = (s: Store<Job>, id = 'A') => {
  const r = s.get(id)!;
  return { duration: r.duration, work: r.work, units: r.assignments?.map((a) => a.units ?? 1) };
};

// 4.1 of the design: which value one edited value makes the solver work out, per fixed value.
const EDITS = {
  'a second resource': { assignments: on('ann', 'bob') },
  'half units': { assignments: [{ resource: 'ann', units: 0.5 }] },
  'half the length': { duration: D },
  'twice the work': { work: 4 * D },
} as const;

const TABLE: Record<string, Record<keyof typeof EDITS, { duration: number; work: number; units: number[] }>> = {
  // No fixed value: the record commits as written, the stored work left alone.
  none: {
    'a second resource': { duration: 2 * D, work: 2 * D, units: [1, 1] },
    'half units': { duration: 2 * D, work: 2 * D, units: [0.5] },
    'half the length': { duration: D, work: 2 * D, units: [1] },
    'twice the work': { duration: 2 * D, work: 4 * D, units: [1] },
  },
  duration: {
    'a second resource': { duration: 2 * D, work: 4 * D, units: [1, 1] },
    'half units': { duration: 2 * D, work: D, units: [0.5] },
    'half the length': { duration: D, work: D, units: [1] },
    'twice the work': { duration: 2 * D, work: 4 * D, units: [2] },
  },
  units: {
    'a second resource': { duration: D, work: 2 * D, units: [1, 1] },
    'half units': { duration: 4 * D, work: 2 * D, units: [0.5] },
    'half the length': { duration: D, work: D, units: [1] },
    'twice the work': { duration: 4 * D, work: 4 * D, units: [1] },
  },
  work: {
    'a second resource': { duration: D, work: 2 * D, units: [1, 1] },
    'half units': { duration: 4 * D, work: 2 * D, units: [0.5] },
    'half the length': { duration: D, work: 2 * D, units: [2] },
    'twice the work': { duration: 4 * D, work: 4 * D, units: [1] },
  },
};

test('each fixed value works the right one of the length, the units and the work out again, and one undo puts the record back', () => {
  for (const [fixed, row] of Object.entries(TABLE)) {
    for (const [name, edit] of Object.entries(EDITS) as [keyof typeof EDITS, Partial<Job>][]) {
      const { store } = project([task(fixed === 'none' ? {} : { fixed: fixed as FixedValue })]);
      const before = store.get('A');
      store.transact((d) => d.update('A', edit));
      assert.deepEqual(shape(store), row[name], `fixed ${fixed}, ${name}`);
      store.undo();
      assert.deepEqual(store.get('A'), before, `fixed ${fixed}, ${name}: one undo`);
    }
  }
});

test('a record with no fixed value commits exactly as it does without the work and fixed fields mapped', () => {
  for (const edit of Object.values(EDITS)) {
    const mapped = project([task()]);
    const bare = project([task()], {}, plain);
    mapped.store.transact((d) => d.update('A', edit));
    bare.store.transact((d) => d.update('A', edit));
    assert.deepEqual(mapped.store.get('A'), bare.store.get('A'), JSON.stringify(edit));
  }
});

test('the length is worked out from the stored work, so swapping between three resources and one is exact both ways', () => {
  const { store } = project([{ id: 'A', start: T0, end: office.add(asMinute(T0), 500), duration: 500, assignments: on('ann'), work: 500, fixed: 'units' }]);
  const lengths: number[] = [];
  for (const names of [['ann', 'bob', 'cid'], ['ann'], ['ann', 'bob', 'cid'], ['ann']]) {
    store.transact((d) => d.update('A', { assignments: on(...names) }));
    lengths.push(store.get('A')!.duration!);
  }
  assert.deepEqual(lengths, [167, 500, 167, 500], 'the stored work keeps the length exact');
  const loose = project([{ id: 'A', start: T0, end: office.add(asMinute(T0), 500), duration: 500, assignments: on('ann'), fixed: 'units' }], {}, { ...plain, fixed: 'fixed' });
  const drift: number[] = [];
  for (const names of [['ann', 'bob', 'cid'], ['ann'], ['ann', 'bob', 'cid'], ['ann']]) {
    loose.store.transact((d) => d.update('A', { assignments: on(...names) }));
    drift.push(loose.store.get('A')!.duration!);
  }
  assert.deepEqual(drift, [167, 501, 167, 501], 'counted again each time, the rounded length drifts by a minute');
});

test('a phase of no units pauses the work, and the load booked over the new length is the work', () => {
  const { store, auto } = project([task({ fixed: 'units' })]);
  store.transact((d) => d.update('A', { assignments: [{ resource: 'ann', phases: [{ duration: 240, units: 0 }] }] }));
  const a = store.get('A')!;
  assert.equal(a.duration, 1200, '960 minutes of work with a 240 minute pause takes 1,200 minutes');
  assert.equal(a.work, 2 * D, 'the work is unchanged');
  const booked = loadItems({ start: asMinute(a.start!), end: asMinute(a.end!) }, a.assignments![0]!, auto.calendarOf(a)).reduce((sum, x) => sum + x.units * x.calendar.workBetween(x.start, x.end), 0);
  assert.equal(booked, 2 * D, 'the load the task books is the work');
});

test('a split task is cut back segment by segment: a second resource on two half-day segments leaves the first', () => {
  const segments = [
    { start: T0, end: at(11, 2, 12) },
    { start: at(11, 3, 8), end: at(11, 3, 12) },
  ];
  const { store } = project([{ id: 'A', start: T0, end: at(11, 3, 12), duration: D, segments, assignments: on('ann'), work: D, fixed: 'units' }]);
  store.transact((d) => d.update('A', { assignments: on('ann', 'bob') }));
  const a = store.get('A')!;
  assert.deepEqual(a.segments, [{ start: T0, end: at(11, 2, 12) }], 'the second segment goes, the first stays whole');
  assert.deepEqual([a.duration, a.end, a.work], [240, at(11, 2, 12), D], 'half the length, the same work');
});

test('a started task keeps the work it has done and works out only what is left, and does not become finished', () => {
  const { store } = project([task({ fixed: 'units', actualStart: T0, remaining: D })]);
  store.transact((d) => d.update('A', { assignments: on('ann', 'bob') }));
  const a = store.get('A')!;
  assert.deepEqual([a.duration, a.remaining, a.work], [720, 240, 2 * D], 'the 480 done stays, the 480 left takes 240 with two on it');
  assert.equal(a.end, office.add(asMinute(T0), 720), 'the end follows the new length');
  assert.equal(a.actualEnd, undefined, 'it has not finished');
  store.undo();
  assert.deepEqual([store.get('A')!.duration, store.get('A')!.remaining], [2 * D, D], 'one undo puts both back');
});

test('each change of people on a started task reads what is left off the record, not off the whole work', () => {
  const { store } = project([task({ fixed: 'units', actualStart: T0, remaining: D })]);
  const steps: [number, number][] = [];
  for (const names of [['ann', 'bob'], ['ann', 'bob', 'cid'], ['ann']]) {
    store.transact((d) => d.update('A', { assignments: on(...names) }));
    steps.push([store.get('A')!.duration!, store.get('A')!.remaining!]);
  }
  assert.deepEqual(steps, [[720, 240], [640, 160], [2 * D, D]], 'the 480 left takes 240, 160 and 480 minutes as the people change');
  // The work an edit adds goes to what is left: 240 more over two people is 120 minutes more.
  store.transact((d) => d.update('A', { assignments: on('ann', 'bob') }));
  store.transact((d) => d.update('A', { work: 2 * D + 240 }));
  assert.deepEqual([store.get('A')!.duration, store.get('A')!.remaining], [840, 360], 'the work added lands on the 480 left, over two');
});

test('a started task that keeps its work puts the units over the rest of the length, not over the whole of it', () => {
  const { store } = project([task({ fixed: 'work', actualStart: T0, remaining: D })]);
  store.transact((d) => d.update('A', { duration: D + 240 }));
  assert.deepEqual(shape(store), { duration: 720, work: 2 * D, units: [2] }, '480 of work left in the 240 minutes left is two units');
});

test('nobody on the task leaves it as written, and the stored work works the length out again when someone comes back', () => {
  const { store } = project([task({ fixed: 'units' })]);
  const lengths: number[] = [];
  for (const names of [['ann', 'bob'], [], ['ann']]) {
    store.transact((d) => d.update('A', { assignments: on(...names) }));
    lengths.push(store.get('A')!.duration!);
  }
  assert.deepEqual(lengths, [D, D, 2 * D], 'two halve it, nobody leaves it, one puts it back');
  store.transact((d) => d.update('A', ({ work: _, ...rest }) => rest));
  assert.equal(store.get('A')!.work, undefined, 'clearing the work does not fill it in again in the same transaction');
});

test('the first resource on a task that only had a length fills the work in; the second changes the length', () => {
  const { store } = project([{ id: 'A', start: T0, end: office.add(asMinute(T0), 2 * D), duration: 2 * D, fixed: 'units' }]);
  store.transact((d) => d.update('A', { assignments: on('ann') }));
  assert.deepEqual(shape(store), { duration: 2 * D, work: 2 * D, units: [1] }, 'the length is kept and the work filled in');
  store.transact((d) => d.update('A', { assignments: on('ann', 'bob') }));
  assert.deepEqual(shape(store), { duration: D, work: 2 * D, units: [1, 1] }, 'the second resource halves the length');
});

test('a finished task is left alone, whatever the fixed value asks for', () => {
  for (const fixed of ['duration', 'units', 'work'] as const) {
    const { store } = project([task({ fixed, actualStart: T0, actualEnd: office.add(asMinute(T0), 2 * D) })]);
    const before = store.get('A');
    store.transact((d) => d.update('A', { assignments: on('ann', 'bob') }));
    const a = store.get('A')!;
    assert.deepEqual([a.duration, a.work, a.start, a.end], [before!.duration, before!.work, before!.start, before!.end], fixed);
  }
});

test('a started task cut to what it has done or less ends there, the solver leaving the finished task alone', () => {
  for (const [edit, end, duration] of [
    [{ duration: D / 2 }, at(11, 2, 12), D / 2],
    [{ end: at(11, 2, 12) }, at(11, 2, 12), D / 2],
    [{ duration: D }, at(11, 2, 17), D],
  ] as const) {
    const { store } = project([task({ duration: 3 * D, end: office.add(asMinute(T0), 3 * D), work: 3 * D, fixed: 'units', actualStart: T0, remaining: 2 * D })]);
    store.transact((d) => d.update('A', edit));
    const a = store.get('A')!;
    assert.deepEqual([a.start, a.end, a.duration, a.remaining], [T0, end, duration, 0], JSON.stringify(edit));
  }
});

test('an edit whose new length breaks a deadline is refused and the store is unchanged', () => {
  const { store } = project([task({ fixed: 'units', constraint: { type: 'FNLT', date: office.add(asMinute(T0), 2 * D) } })]);
  const version = store.version;
  let refusal: unknown;
  assert.throws(
    () => store.transact((d) => d.update('A', { assignments: [{ resource: 'ann', units: 0.5 }] })),
    (e) => ((refusal = e), e instanceof ScheduleRefusal),
  );
  assert.equal((refusal as ScheduleRefusal).refusal.kind, 'conflict');
  assert.equal(store.version, version, 'the refused edit wrote nothing');
  store.transact((d) => d.update('A', { assignments: on('ann', 'bob') }));
  assert.equal(store.get('A')!.duration, D, 'a shorter length meets the same deadline');
});

test('the preview dates match the commit, and loaded records and undo are not worked out again', () => {
  const records = [task({ fixed: 'units' }), { id: 'B', start: T0, end: office.add(asMinute(T0), D), duration: D, preds: [{ source: 'A' }] }];
  const { store, auto } = project(records);
  const edit = (d: { update(id: Id, patch: Partial<Job>): void }) => d.update('A', { assignments: on('ann', 'bob') });
  const p = auto.preview(edit);
  assert.ok(p.ok);
  store.transact(edit);
  for (const id of store.ids()) assert.deepEqual(p.tasks.get(id), { start: asMinute(store.get(id)!.start!), end: asMinute(store.get(id)!.end!) }, `${String(id)}: preview equals commit`);
  store.undo();
  assert.deepEqual(store.get('A')!.duration, 2 * D, 'undo is not worked out again');
  const loaded = project(records);
  loaded.store.transact((d) => d.update('A', { assignments: on('ann', 'bob'), duration: 3 * D, end: office.add(asMinute(T0), 3 * D) }), { origin: 'load' });
  assert.deepEqual(shape(loaded.store), { duration: 3 * D, work: 2 * D, units: [1, 1] }, 'a loaded record keeps the values the server sent');
});

/**
 * The work the assignments of `job` book on a task `length` work minutes long, counting only what lands at or after
 * work minute `from`. An assignment with a length or dates of its own books all of its own time, whatever the task
 * does after it, as the solver counts it; one that runs to the task end is cut with the task.
 */
const bookedFrom = (job: Job, length: number, from = 0): number => {
  const span = { start: asMinute(job.start!), end: office.add(asMinute(job.start!), Math.max(0, length)) };
  const lo = office.add(asMinute(job.start!), from);
  return (job.assignments ?? []).reduce(
    (sum, a) => sum + loadItems(span, a, office).reduce((s, x) => s + (x.end > lo ? x.units * x.calendar.workBetween(x.start > lo ? x.start : lo, x.end) : 0), 0),
    0,
  );
};

/** The work they book below work minute `to`: what a started task had already done when the edit came in. */
const bookedBelow = (job: Job, length: number, to: number): number => {
  const span = { start: asMinute(job.start!), end: office.add(asMinute(job.start!), Math.max(0, length)) };
  const hi = office.add(asMinute(job.start!), to);
  return (job.assignments ?? []).reduce(
    (sum, a) => sum + loadItems(span, a, office).reduce((s, x) => s + (x.start < hi ? x.units * x.calendar.workBetween(x.start, x.end < hi ? x.end : hi) : 0), 0),
    0,
  );
};

test('random assignments: the work lands inside the worked-out length and not one minute sooner', (ctx) => {
  const random = rng(61);
  let solved = 0;
  let started = 0;
  for (let n = 0; n < 4000; n++) {
    const units = () => int(random, 0, 20) / 10;
    const list: Assignment[] = Array.from({ length: int(random, 1, 3) }, (_, i) => {
      const resource = ['ann', 'bob', 'cid'][i]!;
      const kind = int(random, 0, 3);
      const phases = random() < 0.4 ? [{ duration: int(random, 1, 600), units: units() }] : undefined;
      if (kind === 0) return { resource, units: units(), ...(phases && { phases }) };
      if (kind === 1) return { resource, units: units(), delay: int(random, 0, 480), ...(phases && { phases }) };
      if (kind === 2) return { resource, units: units(), delay: int(random, 0, 240), duration: int(random, 1, 960), ...(phases && { phases }) };
      const s = office.add(asMinute(T0), int(random, 0, 240));
      return { resource, units: units(), start: s, end: office.add(s, int(random, 1, 960)), ...(phases && { phases }) };
    });
    const work = int(random, 1, 2400);
    const begun = random() < 0.3;
    const remaining = int(random, 1, 2 * D);
    const job = task({ work, fixed: 'units', assignments: on('ann'), ...(begun && { actualStart: T0, remaining }) });
    const { store } = project([job]);
    store.transact((d) => d.update('A', { assignments: list }));
    const after = store.get('A')!;
    const length = after.duration!;
    if (length === job.duration && after.work === work) continue;
    // What the solver aimed for: the whole work, or, for a started task, what the record said was left to do.
    const from = begun ? Math.max(0, job.duration! - remaining) : 0;
    const aim = begun ? bookedFrom(job, job.duration!, from) : work;
    if (aim <= 0) continue;
    const tag = `${n}: ${JSON.stringify(list)} work ${work}${begun ? ` from ${from}` : ''}`;
    assert.ok(bookedFrom(after, length, from) >= aim - 1e-6, `${tag}: ${bookedFrom(after, length, from)} booked by ${length}, needs ${aim}`);
    assert.ok(bookedFrom(after, length - 1, from) < aim - 1e-6, `${tag}: ${bookedFrom(after, length - 1, from)} already booked by ${length - 1}`);
    if (begun) assert.equal(after.remaining, length - from, `${tag}: the work left is the new length less what was done`);
    solved++;
    if (begun) started++;
  }
  ctx.diagnostic(`${solved} of 4,000 edits worked a length out, ${started} of them on a started task`);
  assert.ok(solved > 1500 && started > 300, `${solved} solved, ${started} started`);
});

/** Work minutes as a field holds them, as the solver rounds them. */
const whole = (w: number) => (w > 0 ? Math.max(1, Math.round(w)) : 0);

test('random edits one after another on a started task: each leaves what the one before it said was left', (ctx) => {
  const random = rng(62);
  const counts = { duration: 0, units: 0, work: 0, nothing: 0 };
  for (let n = 0; n < 400; n++) {
    const fixed = (['duration', 'units', 'work'] as const)[int(random, 0, 2)]!;
    const length = int(random, 2, 8) * 120;
    const { store } = project([
      task({ fixed, duration: length, end: office.add(asMinute(T0), length), work: length, actualStart: T0, remaining: int(random, 1, length - 1) }),
    ]);
    for (let k = int(random, 2, 6); k > 0; k--) {
      const before = store.get('A')!;
      if (!(before.remaining! > 0)) break;
      // What the record says is still to do: what its people book from where it had got to, to where it ended.
      const from = before.duration! - before.remaining!;
      const pick = int(random, 0, 3);
      const edit: Partial<Job> =
        pick === 0 ? { assignments: on(...['ann', 'bob', 'cid'].slice(0, int(random, 1, 3))) }
        : pick === 1 ? { assignments: before.assignments!.map((a) => ({ ...a, units: int(random, 5, 20) / 10 })) }
        : pick === 2 ? { duration: int(random, 1, 10) * 120 }
        : { work: int(random, 1, 20) * 120 };
      store.transact((d) => d.update('A', edit));
      const after = store.get('A')!;
      const tag = `${n}.${k} fixed ${fixed} from ${from} of ${before.duration} work ${before.work}: ${JSON.stringify(edit)}`;
      const aim = bookedFrom(before, before.duration!, from) + (after.work! - before.work!);
      // An edit that cuts it to what it has done finishes it there, and the solver leaves a finished task alone.
      if (!(after.remaining! > 0)) break;
      assert.equal(after.remaining, after.duration! - from, `${tag}: the work left is the length less what was done`);
      if (edit.duration === undefined && after.duration !== before.duration) {
        counts.duration++;
        assert.ok(bookedFrom(after, after.duration!, from) >= aim - 1e-6, `${tag}: ${bookedFrom(after, after.duration!, from)} booked by ${after.duration}, needs ${aim}`);
        assert.ok(bookedFrom(after, after.duration! - 1, from) < aim - 1e-6, `${tag}: already booked by ${after.duration! - 1}`);
      } else if (edit.assignments === undefined && JSON.stringify(after.assignments) !== JSON.stringify(before.assignments)) {
        counts.units++;
        assert.ok(Math.abs(bookedFrom(after, after.duration!, from) - aim) < 1e-6, `${tag}: ${bookedFrom(after, after.duration!, from)} left over, needs ${aim}`);
      } else if (edit.work === undefined && after.work !== before.work) {
        counts.work++;
        assert.equal(after.work, whole(bookedFrom(after, after.duration!, 0)), `${tag}: the work is what the task books`);
      } else counts.nothing++;
    }
  }
  ctx.diagnostic(JSON.stringify(counts));
  assert.ok(counts.duration > 200 && counts.units > 50 && counts.work > 100, JSON.stringify(counts));
});
