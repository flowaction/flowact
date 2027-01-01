import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Store } from '@flowact/data';
import {
  autoSchedule,
  loadItems,
  minuteFromCivil,
  overAllocated,
  resourceLoad,
  WorkCalendar,
  type Assignment,
  type AutoScheduleOptions,
  type Constraint,
  type LevelRequest,
  type Predecessor,
  type Segment,
  type TaskFieldMap,
} from '@flowact/scheduling';
import { int, office, pick, rng, type Minute } from './projects.ts';

interface Rec {
  readonly id: string;
  readonly kind?: 'task' | 'summary';
  readonly parent?: string;
  readonly start?: number;
  readonly end?: number;
  readonly duration?: number;
  readonly constraint?: Constraint;
  readonly preds?: readonly Predecessor[];
  readonly team?: readonly Assignment[];
  readonly segments?: readonly Segment[];
  readonly rank?: number;
}
interface Person {
  readonly id: string;
  readonly capacity?: number;
}

const D = 480;
const at = (day: number, hour = 8) => (minuteFromCivil({ year: 2026, month: 11, day: 1, hour }) + (day - 1) * 1440) as Minute;
const fields: TaskFieldMap<Rec> = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', constraint: 'constraint', predecessors: 'preds', assignments: 'team', segments: 'segments' };
/** Weekdays from Monday 2026-11-02, one cell a day, for `n` days. */
const days = (n: number) => Array.from({ length: n }, (_, i) => ({ start: at(2 + i, 0), end: at(3 + i, 0) }));
const task = (id: string, day: number, length: number, team: readonly Assignment[], more: Partial<Rec> = {}): Rec => ({
  id,
  start: at(day),
  end: office.add(at(day), length),
  duration: length,
  team,
  ...more,
});
const people = (list: Person[] = [{ id: 'ann' }, { id: 'ben' }]) => ({ records: createStore<Person>({ getId: (p) => p.id, records: list }), capacity: (p: Person) => p.capacity });

function open(records: Rec[], options: Partial<AutoScheduleOptions<Person>> = {}, map: TaskFieldMap<Rec> = fields) {
  const store = createStore<Rec>({ getId: (r) => r.id, records });
  const auto = autoSchedule(store, map, { project: { start: at(2) }, calendar: office, resources: people(), ...options });
  return { store, auto };
}
function bare(records: Rec[]) {
  const store = createStore<Rec>({ getId: (r) => r.id, records });
  return { store, auto: autoSchedule(store, fields, { project: { start: at(2) }, calendar: office }) };
}
const snapshot = (s: Store<Rec>) => s.ids().map((id) => s.get(id));

/** Over-allocated cells of `resource` with `units` of capacity, and the tasks loading each. */
function overCells(store: Store<Rec>, periods: readonly { readonly start: Minute; readonly end: Minute }[], resource: string, capacity = 1) {
  const items = store.ids().flatMap((id) => {
    const r = store.get(id)!;
    return (r.team ?? []).filter((a) => a.resource === resource).flatMap((a) => loadItems({ start: r.start as Minute, end: r.end as Minute }, a, office).map((x) => ({ id, x })));
  });
  const cells = resourceLoad(items.map((i) => i.x), periods, office, capacity);
  return cells.flatMap((c, k) => (overAllocated(c.load, c.available) ? [items.filter((i) => i.x.start < periods[k]!.end && i.x.end > periods[k]!.start).map((i) => i.id)] : []));
}

/** Keys whose values differ between two records. */
const diffKeys = (a: Rec | undefined, b: Rec | undefined) =>
  [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].filter((k) => JSON.stringify(a?.[k as keyof Rec]) !== JSON.stringify(b?.[k as keyof Rec]));

test('two tasks on one person the same day: the one with slack waits a day, its successor with it', () => {
  const { store, auto } = open([
    task('A', 2, D, [{ resource: 'ann' }]),
    task('B', 2, D, [{ resource: 'ann' }]),
    task('C', 3, D, [{ resource: 'ben' }], { preds: [{ source: 'B' }] }),
    task('D', 3, 5 * D, [], { preds: [{ source: 'A' }] }),
  ]);
  const before = snapshot(store);
  const version = store.version;
  const request: LevelRequest<Rec> = { periods: days(10) };
  const plan = auto.planLevel(request);
  assert.equal(store.version, version, 'planLevel writes nothing');
  assert.ok(plan.ok);
  assert.deepEqual([...plan.tasks], [['B', { start: at(3), end: at(3, 17) }], ['C', { start: at(4), end: at(4, 17) }]]);
  assert.deepEqual(plan.unresolved, []);

  const result = auto.level(request);
  assert.deepEqual(result, { ok: true, moved: ['B', 'C'], unresolved: [] });
  assert.equal(store.version, version + 1, 'one transaction');
  assert.deepEqual(overCells(store, request.periods, 'ann'), []);
  for (const [id, span] of plan.tasks) assert.deepEqual({ start: store.get(id)!.start, end: store.get(id)!.end }, span, `${id} where the plan put it`);
  store.ids().forEach((id, i) => assert.deepEqual(diffKeys(before[i], store.get(id)).filter((k) => k !== 'start' && k !== 'end'), [], `${id}: only start and end change`));
  store.undo();
  assert.deepEqual(snapshot(store), before, 'one undo restores every date');
});

test('fractional units that add up to the capacity do not overload the day: nothing moves', () => {
  const tasks = (units: number[]) => units.map((u, i) => task(String.fromCharCode(65 + i), 2, D, [{ resource: 'ann', units: u }]));
  const exact = open(tasks([0.01, 0.2, 0.79]));
  assert.deepEqual(exact.auto.level({ periods: days(10) }), { ok: true, moved: [], unresolved: [] }, 'the three units book 480.00000000000006 minutes of an 8-hour day');
  assert.equal(exact.store.canUndo, false);
  const over = open(tasks([0.01, 0.2, 0.8]));
  assert.deepEqual(over.auto.level({ periods: days(10) }), { ok: true, moved: ['C'], unresolved: [] }, '1.01 units is over the day');
  assert.equal(over.store.get('C')!.start, at(3));
});

test('priority, then less slack, takes the place first', () => {
  const records = [task('A', 2, D, [{ resource: 'ann' }]), task('B', 2, D, [{ resource: 'ann' }], { rank: 5 })];
  const { store, auto } = open(records);
  assert.deepEqual(auto.level({ periods: days(10), priority: (r) => r.rank }), { ok: true, moved: ['A'], unresolved: [] });
  assert.equal(store.get('B')!.start, at(2));

  // A has a successor ending the project, so B has slack and waits.
  const chained = open([...records.map(({ rank: _, ...r }) => r), task('Z', 6, 4 * D, [{ resource: 'ben' }], { preds: [{ source: 'A' }] })]);
  const out = chained.auto.level({ periods: days(10) });
  assert.ok(out.ok);
  assert.equal(chained.store.get('A')!.start, at(2));
  assert.equal(chained.store.get('B')!.start, at(3));
});

test('a delay that would push a successor past its finish-no-later-than is not taken: the task is unresolved', () => {
  const { store, auto } = open([
    task('A', 2, D, [{ resource: 'ann' }]),
    task('B', 2, D, [{ resource: 'ann' }]),
    task('C', 3, D, [{ resource: 'ben' }], { preds: [{ source: 'B' }], constraint: { type: 'FNLT', date: at(3, 17) } }),
  ]);
  const before = snapshot(store);
  assert.deepEqual(auto.level({ periods: days(10), priority: (r) => (r.id === 'A' ? 1 : 0) }), { ok: true, moved: [], unresolved: ['B'] });
  assert.deepEqual(snapshot(store), before, 'nothing to move, no transaction');
  assert.equal(store.canUndo, false);
  assert.deepEqual(overCells(store, days(10), 'ann'), [['A', 'B']]);
});

test('a place that ends past the range is no place: the task stays and is unresolved', () => {
  const friday = open([task('A', 6, D, [{ resource: 'ann' }]), task('B', 6, D, [{ resource: 'ann' }])]);
  assert.deepEqual(friday.auto.level({ periods: days(6) }), { ok: true, moved: [], unresolved: ['B'] }, 'the last cell, Saturday, has no work; Monday is past it');
  assert.equal(friday.store.get('B')!.start, at(6));
});

test('a successor the delay pushes from inside the range to end past it is unresolved, at its pushed place', () => {
  const records = [
    task('A', 2, D, [{ resource: 'ann' }]),
    task('B', 2, D, [{ resource: 'ann' }]),
    task('C', 3, 3 * D, [{ resource: 'ben', units: 0.5 }], { preds: [{ source: 'B' }] }),
    task('N', 3, 3 * D, [], { preds: [{ source: 'B' }] }),
    task('L', 3, 4 * D, [{ resource: 'ben', units: 0.5 }], { preds: [{ source: 'B' }] }),
  ];
  const request: LevelRequest<Rec> = { periods: days(4), priority: (r) => (r.id === 'A' ? 1 : 0) };
  const { store, auto } = open(records);
  const plan = auto.planLevel(request);
  assert.ok(plan.ok);
  assert.deepEqual(plan.tasks.get('C'), { start: at(4), end: at(6, 17) }, 'C ended Thursday, inside the range; it now ends Friday, past it');
  assert.deepEqual(plan.unresolved, ['C'], 'N loads no target resource; L ended past the range before');
  assert.deepEqual(auto.level(request), { ok: true, moved: ['B', 'C', 'N', 'L'], unresolved: ['C'] });
  assert.deepEqual(overCells(store, request.periods, 'ann'), []);
});

test('with no capacity, every place in the range overloads: nothing moves past it', () => {
  const none = open([task('A', 2, D, [{ resource: 'ann' }]), task('B', 2, D, [{ resource: 'ann' }])], { resources: people([{ id: 'ann', capacity: 0 }]) });
  assert.deepEqual(none.auto.level({ periods: days(6) }), { ok: true, moved: [], unresolved: ['A', 'B'] });
  assert.equal(none.store.canUndo, false);
});

test('a resource whose calendar shares no work time with the dates loads nothing: nothing to level', () => {
  const weekend = new WorkCalendar({ week: [[[480, 1020]], [], [], [], [], [], [[480, 1020]]] });
  const { store, auto } = open([task('A', 2, D, [{ resource: 'ann' }]), task('B', 2, D, [{ resource: 'ann' }])], {
    calendars: new Map([['weekend', weekend]]),
    resources: { ...people(), calendar: (p) => (p.id === 'ann' ? 'weekend' : undefined) },
  });
  assert.deepEqual(auto.level({ periods: days(10) }), { ok: true, moved: [], unresolved: [] });
  assert.equal(store.canUndo, false);
});

test('tasks leveling leaves alone: split, bounded constraint, started before the range, other resources', () => {
  const split: Rec = { id: 'S', start: at(4), end: at(5, 17), team: [{ resource: 'ann' }], segments: [{ start: at(4), end: at(4, 17) }, { start: at(5), end: at(5, 17) }] };
  const { store, auto } = open([
    task('A', 4, D, [{ resource: 'ann' }], { rank: 9 }),
    split,
    task('M', 4, D, [{ resource: 'ann' }], { constraint: { type: 'MSO', date: at(4) } }),
    task('L', 4, D, [{ resource: 'ann' }], { constraint: { type: 'SNLT', date: at(9) } }),
    task('E', 3, 2 * D, [{ resource: 'ann' }]),
    task('O', 4, D, [{ resource: 'ben' }]),
    task('P', 4, D, [{ resource: 'ben' }]),
  ]);
  const periods = days(20).slice(2);
  const result = auto.level({ periods, resources: ['ann'], priority: (r) => r.rank });
  assert.ok(result.ok);
  assert.deepEqual(result.moved, ['A']);
  assert.equal(store.get('A')!.start, at(6), 'past both days of the split task');
  assert.equal(store.get('O')!.start, store.get('P')!.start, 'ben is not a target');
  assert.deepEqual(store.get('S')!.segments, split.segments);
  assert.deepEqual(['S', 'M', 'L', 'E'].map((id) => store.get(id)!.start), [at(4), at(4), at(4), at(3)]);
});

test('with only an end mapped, the end moves with the start and the length stays', () => {
  const map: TaskFieldMap<Rec> = { start: 'start', end: 'end', predecessors: 'preds', assignments: 'team' };
  const strip = ({ duration: _, ...r }: Rec): Rec => r;
  const { store, auto } = open([strip(task('A', 2, 2 * D, [{ resource: 'ann' }])), strip(task('B', 2, D, [{ resource: 'ann', units: 0.5 }]))], {}, map);
  assert.deepEqual(auto.level({ periods: days(10) }), { ok: true, moved: ['B'], unresolved: [] });
  assert.deepEqual([store.get('B')!.start, store.get('B')!.end], [at(4), at(4, 17)]);
  assert.equal(Object.hasOwn(store.get('B')!, 'duration'), false);
});

test('refusals write nothing', async (t) => {
  const records = [task('A', 2, D, [{ resource: 'ann' }]), task('B', 2, D, [{ resource: 'ann' }])];
  const cases: [string, ReturnType<typeof open>, LevelRequest<Rec>, unknown][] = [
    ['partial data', open(records), { periods: days(5), connection: { complete: false } }, { kind: 'partial-data' }],
    ['no assignments mapped', open(records, {}, { start: 'start', end: 'end', duration: 'duration', predecessors: 'preds' }), { periods: days(5) }, { kind: 'unsupported', need: 'resources' }],
    ['no resources', bare(records), { periods: days(5) }, { kind: 'unsupported', need: 'resources' }],
    ['planned backward', open(records, { project: { end: at(20) } }), { periods: days(5) }, { kind: 'unsupported', need: 'forward' }],
    ['gaps compressed', open(records, { gaps: 'compress' }), { periods: days(5) }, { kind: 'unsupported', need: 'gaps-preserve' }],
    ['no periods', open(records), { periods: [] }, { kind: 'periods' }],
    ['an empty period', open(records), { periods: [{ start: at(2), end: at(2) }] }, { kind: 'periods' }],
    ['overlapping periods', open(records), { periods: [{ start: at(2), end: at(4) }, { start: at(3), end: at(5) }] }, { kind: 'periods' }],
    ['an unknown resource', open(records), { periods: days(5), resources: ['ann', 'zed'] }, { kind: 'unknown-resources', resources: ['zed'] }],
  ];
  for (const [name, { store, auto }, request, refusal] of cases) {
    await t.test(name, () => {
      const before = snapshot(store);
      const version = store.version;
      assert.deepEqual(auto.planLevel(request), { ok: false, refusal });
      assert.deepEqual(auto.level(request), { ok: false, refusal });
      assert.equal(store.version, version);
      assert.deepEqual(snapshot(store), before);
      assert.equal(store.canUndo, false);
    });
  }
  await t.test('a cycle', () => {
    const { store, auto } = open([task('A', 2, D, [{ resource: 'ann' }], { preds: [{ source: 'B' }] }), task('B', 2, D, [{ resource: 'ann' }], { preds: [{ source: 'A' }] })]);
    const result = auto.level({ periods: days(5) });
    assert.ok(!result.ok && result.refusal.kind === 'schedule' && result.refusal.refusal.kind === 'cycle');
    assert.equal(store.version, 0);
  });
});

test('oracle: on random projects, no over-allocated cell is left that no unresolved task loads, and plan = write', () => {
  const seed = 20261125;
  const random = rng(seed);
  const tally = { moved: 0, unresolved: 0, clean: 0 };
  for (let p = 0; p < 60; p++) {
    const label = `seed ${seed} project ${p}`;
    const periods = days(int(random, 5, 30));
    const team = [{ id: 'ann' }, { id: 'ben', capacity: 2 }, { id: 'cy' }];
    const summaries = random() < 0.5;
    const records: Rec[] = summaries ? [{ id: 's0', kind: 'summary' }, { id: 's1', kind: 'summary', preds: [{ source: 's0' }] }] : [];
    const parents: (string | undefined)[] = [];
    const n = int(random, 3, 14);
    for (let i = 0; i < n; i++) {
      const parent = summaries ? pick(random, [undefined, 's0', 's1']) : undefined;
      parents.push(parent);
      const assignments = [...new Set(Array.from({ length: int(random, 1, 2) }, () => pick(random, team).id))].map((resource) => ({ resource, ...(random() < 0.3 && { units: 0.5 }) }));
      const source = i > 0 && random() < 0.35 ? int(random, 0, i - 1) : undefined;
      const preds = source !== undefined && !(parents[source] === 's1' && parent === 's0') ? [{ source: `t${source}`, ...(random() < 0.3 && { lag: int(random, 0, 2) * D }) }] : undefined;
      records.push(task(`t${i}`, 2 + int(random, 0, 4), int(random, 1, 6) * (D / 2), assignments, { ...(preds && { preds }), ...(parent && { parent }), rank: int(random, 0, 2) }));
    }
    const { store, auto } = open([], { resources: people(team) });
    store.transact((d) => records.forEach((r) => d.add(r)));
    const before = snapshot(store);
    const request: LevelRequest<Rec> = { periods, priority: (r) => r.rank };
    const plan = auto.planLevel(request);
    assert.ok(plan.ok, label);
    const result = auto.level(request);
    assert.ok(result.ok, label);
    assert.deepEqual(result.unresolved, plan.unresolved, label);
    for (const [id, span] of plan.tasks) assert.deepEqual({ start: store.get(id)!.start, end: store.get(id)!.end }, span, `${label}: ${id} where the plan put it`);
    for (const person of team) {
      for (const loaders of overCells(store, periods, person.id, person.capacity)) {
        assert.ok(loaders.some((id) => result.unresolved.includes(id)), `${label}: ${person.id} over-allocated by ${loaders.join(', ')}, none unresolved`);
      }
    }
    store.ids().forEach((id, i) => assert.deepEqual(diffKeys(before[i], store.get(id)).filter((k) => k !== 'start' && k !== 'end' && !(k === 'duration' && String(id).startsWith('s'))), [], `${label}: ${id}`));
    if (result.moved.length > 0) {
      store.undo();
      assert.deepEqual(snapshot(store), before, `${label}: one undo`);
    }
    tally.moved += result.moved.length;
    tally.unresolved += result.unresolved.length;
    if (result.moved.length === 0 && result.unresolved.length === 0) tally.clean++;
  }
  assert.ok(tally.moved > 50 && tally.unresolved > 0 && tally.clean > 0, `cases spread: ${JSON.stringify(tally)}`);
});

test('leveling books the load of a started task but moves the other one off it', () => {
  interface Started extends Rec {
    readonly actualStart?: number;
  }
  const store = createStore<Started>({ getId: (r) => r.id, records: [task('A', 2, D, [{ resource: 'ann' }]), { ...task('B', 2, D, [{ resource: 'ann' }]), actualStart: at(2) }] });
  const auto = autoSchedule(store, { ...(fields as TaskFieldMap<Started>), actualStart: 'actualStart' }, { project: { start: at(2) }, calendar: office, resources: people() });
  const request: LevelRequest<Started> = { periods: days(10) };
  assert.deepEqual(auto.level(request), { ok: true, moved: ['A'], unresolved: [] }, 'the started task holds the day, so the other one waits');
  assert.deepEqual([store.get('B')!.start, store.get('A')!.start], [at(2), at(3)]);
  assert.deepEqual(overCells(store as Store<Rec>, request.periods, 'ann'), []);
  auto.dispose();
});

test('leveling books the phases of an assignment, on a started task too', () => {
  const idle = open([task('A', 2, 2 * D, [{ resource: 'ann', phases: [{ duration: D, units: 0 }] }]), task('B', 2, D, [{ resource: 'ann' }])]);
  assert.deepEqual(idle.auto.level({ periods: days(10) }), { ok: true, moved: [], unresolved: [] }, 'A works nothing on its first day, so B has that day to itself');
  assert.equal(idle.store.canUndo, false);
  idle.auto.dispose();

  interface Started extends Rec {
    readonly actualStart?: number;
  }
  // S started this morning and its phase books only the afternoon.
  const beside = (units: number) => {
    const store = createStore<Started>({
      getId: (r) => r.id,
      records: [{ ...task('S', 2, D, [{ resource: 'ann', phases: [{ duration: D / 2, units: 0 }] }]), actualStart: at(2) }, task('B', 2, D, [{ resource: 'ann', units }])],
    });
    const auto = autoSchedule(store, { ...(fields as TaskFieldMap<Started>), actualStart: 'actualStart' }, { project: { start: at(2) }, calendar: office, resources: people() });
    return { store, auto };
  };
  const tight = beside(1);
  assert.deepEqual(tight.auto.level({ periods: days(10) }), { ok: true, moved: ['B'], unresolved: [] }, 'a full day does not fit beside the booked afternoon');
  assert.deepEqual([tight.store.get('S')!.start, tight.store.get('B')!.start], [at(2), at(3)]);
  tight.auto.dispose();
  const fits = beside(0.5);
  assert.deepEqual(fits.auto.level({ periods: days(10) }), { ok: true, moved: [], unresolved: [] }, 'half time fits beside it');
  fits.auto.dispose();
});
