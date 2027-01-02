// What leveling says of the overloads it leaves (`explainLevel`), leveling within the slack, and who could take a task over.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Id } from '@flowact/data';
import {
  autoSchedule,
  explainLevel,
  minuteFromCivil,
  suggestAssignees,
  WorkCalendar,
  type Assignment,
  type AutoScheduleOptions,
  type Constraint,
  type LevelReason,
  type LevelRequest,
  type Predecessor,
  type Segment,
  type TaskFieldMap,
} from '@flowact/scheduling';
import { int, office, pick, rng, type Minute } from './projects.ts';

interface Rec {
  readonly id: string;
  readonly start?: number;
  readonly end?: number;
  readonly duration?: number;
  readonly constraint?: Constraint;
  readonly preds?: readonly Predecessor[];
  readonly team?: readonly Assignment[];
  readonly segments?: readonly Segment[];
  readonly actualStart?: number;
  readonly rank?: number;
}
interface Person {
  readonly id: string;
  readonly capacity?: number;
  readonly calendar?: string;
  readonly skill?: string;
}

const D = 480;
/** Day `day` of the plan, in calendar days from Monday 2026-11-02. */
const at = (day: number, hour = 8) => (minuteFromCivil({ year: 2026, month: 11, day: 2, hour }) + day * 1440) as Minute;
const days = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ start: at(from + i, 0), end: at(from + i + 1, 0) }));
const fields: TaskFieldMap<Rec> = { start: 'start', end: 'end', duration: 'duration', constraint: 'constraint', predecessors: 'preds', assignments: 'team', segments: 'segments', actualStart: 'actualStart' };
const ann: readonly Assignment[] = [{ resource: 'ann' }];
const task = (id: string, day: number, length: number, team: readonly Assignment[] = ann, more: Partial<Rec> = {}): Rec => ({ id, start: at(day), end: office.add(at(day), length * D), duration: length * D, team, ...more });
const mornings = new WorkCalendar({ week: [[], [[480, 720]], [[480, 720]], [[480, 720]], [[480, 720]], [[480, 720]], []] });
const calendars = new Map([['mornings', mornings]]);

function open(records: Rec[], people: Person[] = [{ id: 'ann' }, { id: 'ben' }], options: Partial<AutoScheduleOptions<Person>> = {}) {
  const store = createStore<Rec>({ getId: (r) => r.id, records });
  const resources = { records: createStore<Person>({ getId: (p) => p.id, records: people }), capacity: (p: Person) => p.capacity, calendar: (p: Person) => p.calendar };
  return { store, resources, auto: autoSchedule(store, fields, { project: { start: at(0) }, calendar: office, calendars, resources, zone: 'UTC', ...options }) };
}
const reasons = (records: Rec[], request: Partial<LevelRequest<Rec>> = {}, people?: Person[]): Record<string, LevelReason> => {
  const result = open(records, people).auto.planLevel({ periods: days(5), explain: explainLevel, ...request });
  assert.ok(result.ok);
  return Object.fromEntries(result.reasons!) as Record<string, LevelReason>;
};

test('each overload left says who is booked, how much there is, and why its tasks stay', () => {
  const { auto, store } = open([task('S', 0, 1, ann, { actualStart: at(0) }), task('P', 0, 1, ann, { constraint: { type: 'MSO', date: at(0) } }), task('A', 0, 1)]);
  const result = auto.level({ periods: days(5), explain: explainLevel });
  assert.ok(result.ok);
  assert.deepEqual(result.moved, ['A']);
  assert.deepEqual(result.unresolved, [], 'the two that stay are none leveling could have moved, so only the overload tells of them');
  assert.deepEqual(result.overloads, [{ resource: 'ann', start: at(0, 0), end: at(1, 0), load: 2 * D, available: D, tasks: ['S', 'P'] }]);
  assert.deepEqual([...result.reasons!], [['S', 'started'], ['P', 'pinned']]);
  assert.equal(store.get('A')!.start, at(1));
});

test('with nothing left, both lists are empty, and without `explain` neither is there', () => {
  const records = [task('A', 0, 1), task('B', 0, 1)];
  const told = open(records).auto.planLevel({ periods: days(5), explain: explainLevel });
  assert.ok(told.ok && told.overloads!.length === 0 && told.reasons!.size === 0);
  assert.deepEqual(Object.keys(open(records).auto.planLevel({ periods: days(5) })), ['ok', 'tasks', 'unresolved']);
});

test('every reason', async (t) => {
  const full = (id: string) => task(id, 0, 5, ann, { actualStart: at(0) });
  const split: Rec = { id: 'X', start: at(0), end: at(2, 17), team: ann, segments: [{ start: at(0), end: at(0, 17) }, { start: at(2), end: at(2, 17) }] };
  const cases: [name: string, got: Record<string, LevelReason>, want: Record<string, LevelReason>][] = [
    ['split', reasons([split, task('M', 0, 1, ann, { constraint: { type: 'SNLT', date: at(0) } })]), { X: 'split', M: 'pinned' }],
    ['early', reasons([task('E', 0, 3), task('M', 1, 1, ann, { constraint: { type: 'MSO', date: at(1) } })], { periods: days(4, 1) }), { E: 'early', M: 'pinned' }],
    ['capacity', reasons([task('A', 0, 1, [{ resource: 'ann', units: 2 }])]), { A: 'capacity' }],
    ['range', reasons([full('S'), task('A', 0, 1)]), { S: 'started', A: 'range' }],
    ['schedule', reasons([task('S', 0, 1, ann, { actualStart: at(0) }), task('A', 0, 1), task('B', 1, 1, [], { preds: [{ source: 'A' }], constraint: { type: 'SNLT', date: at(1) } })]), { S: 'started', A: 'schedule' }],
    ['slack', reasons([task('A', 0, 1), task('B', 0, 1)], { withinSlack: true }), { B: 'slack' }],
    // A goes first, so B waits a day, and C after it goes past the last period.
    ['pushed', reasons([task('A', 0, 1), task('B', 0, 1), task('C', 1, 4, [{ resource: 'ben' }], { preds: [{ source: 'B' }] })], { priority: (r) => (r.id === 'A' ? 1 : 0) }), { C: 'pushed' }],
  ];
  for (const [name, got, want] of cases) await t.test(name, () => assert.deepEqual(got, want));
});

test('within the slack: the finish stays, what the slack allows is moved, and the rest says so', () => {
  const records = [task('long', 0, 3, [{ resource: 'ben' }]), task('A', 0, 1), task('B', 0, 1), task('C', 0, 2)];
  const free = open(records).auto.planLevel({ periods: days(5) });
  assert.ok(free.ok && Math.max(...[...free.tasks.values()].map((s) => s.end)) === at(3, 17), 'without it the plan ends a day later');
  const { auto, store } = open(records);
  const held = auto.level({ periods: days(5), withinSlack: true, explain: explainLevel });
  assert.ok(held.ok);
  assert.ok(store.ids().every((id) => store.get(id)!.end! <= at(2, 17)));
  assert.ok(held.moved.length > 0 && held.unresolved.length > 0);
  for (const id of held.unresolved) assert.equal(held.reasons!.get(id), 'slack');
});

test('on random plans: the finish never moves within the slack, and every overload has a task with a reason', () => {
  const random = rng(20270101);
  let moved = 0;
  let left = 0;
  const seen = new Set<LevelReason>();
  for (let p = 0; p < 150; p++) {
    const n = int(random, 3, 14);
    const people: Person[] = [{ id: 'ann' }, { id: 'ben', capacity: 2 }, { id: 'cy', calendar: 'mornings' }];
    const records = Array.from({ length: n }, (_, i) => {
      const team = [...new Set([pick(random, people).id, pick(random, people).id])].map((resource) => ({ resource, ...(random() < 0.2 && { units: pick(random, [0.5, 1.5]) }) }));
      const c = random();
      const day = int(random, 0, 4);
      return task(`t${i}`, day, int(random, 1, 6) / 2, team, {
        rank: int(random, 0, 2),
        ...(i > 0 && random() < 0.5 && { preds: [{ source: `t${int(random, 0, i - 1)}`, ...(random() < 0.3 && { lag: int(random, 0, 2) * D }) }] }),
        ...(c < 0.1 ? { constraint: { type: pick(random, ['MSO', 'SNLT', 'FNLT', 'SNET'] as const), date: at(day + int(random, 0, 5)) } } : c < 0.2 && { actualStart: at(day) }),
      });
    });
    const { store, auto } = open([], people, { onConflict: 'accept' });
    store.transact((d) => records.forEach((r) => d.add(r)));
    const finish = () => Math.max(...store.ids().map((id) => store.get(id)!.end!));
    const before = finish();
    const withinSlack = p % 3 > 0;
    const request: LevelRequest<Rec> = { periods: days(int(random, 5, 20)), priority: (r) => r.rank, withinSlack, explain: explainLevel };
    const plain = open(store.ids().map((id) => store.get(id)!), people, { onConflict: 'accept' }).auto.planLevel({ ...request, explain: undefined as never });
    const result = auto.level(request);
    assert.ok(result.ok && plain.ok, `plan ${p}`);
    if (withinSlack) assert.ok(finish() <= before, `plan ${p} ends later: ${finish() - before} minutes`);
    assert.deepEqual(result.unresolved, plain.unresolved, `plan ${p}: saying why changes nothing`);
    for (const one of result.overloads!) assert.ok(one.load > one.available && one.tasks.some((id) => result.reasons!.has(id)), `plan ${p}: ${JSON.stringify(one)}`);
    for (const id of result.unresolved) assert.ok(result.reasons!.has(id), `plan ${p}: ${id}`);
    for (const why of result.reasons!.values()) seen.add(why);
    moved += result.moved.length;
    left += result.overloads!.length;
  }
  assert.ok(moved > 50 && left > 50 && seen.size >= 6, `${moved} moved, ${left} left, ${[...seen]}`);
});

test('who could take a task over: the ones who fit first, then the earliest end, and nothing is written', () => {
  const people: Person[] = [
    { id: 'ann', skill: 'paint' },
    { id: 'busy', skill: 'paint' },
    { id: 'half', skill: 'paint', calendar: 'mornings' },
    { id: 'free', skill: 'paint' },
    { id: 'other', skill: 'wire' },
  ];
  const { store, auto, resources } = open([task('A', 0, 2), task('B', 0, 2), task('N', 2, 1, [], { preds: [{ source: 'B' }] }), task('X', 1, 1, [{ resource: 'busy' }])], people);
  const version = store.version;
  const request = { store, fields, scheduler: auto, resources, calendar: office, calendars, zone: 'UTC', task: 'B' as Id, from: 'ann' as Id, periods: days(5), eligible: (p: Person) => p.skill === 'paint' };
  const list = suggestAssignees(request);
  assert.equal(store.version, version);
  assert.deepEqual(list.map((one) => one.resource), ['free', 'half', 'busy']);
  assert.deepEqual(list[0], { resource: 'free', start: at(0), end: at(1, 17), over: 0, free: 3 * D, moved: [] });
  assert.deepEqual([list[1]!.end, list[1]!.over, list[1]!.free, list[1]!.moved], [at(3, 12), 0, D / 2, ['N']], 'half days make it twice as long, and N waits');
  assert.equal(list[2]!.over, D);

  assert.deepEqual(suggestAssignees({ ...request, score: (_, p) => (p.id === 'busy' ? 1 : 0) }).map((one) => one.resource), ['busy', 'free', 'half'], 'the order of the app, then the default one');
  assert.deepEqual(suggestAssignees({ ...request, eligible: () => true }).map((one) => one.resource).includes('other'), true);
  assert.deepEqual(suggestAssignees({ ...request, from: 'free' }), [], 'nobody to take over from');
  assert.deepEqual(suggestAssignees({ ...request, task: 'gone' }), []);

  // What the list said is what taking one gives.
  store.transact((d) => d.update('B', { team: [{ resource: 'half' }] }));
  assert.equal(store.get('B')!.end, at(3, 12));
});

test('a resource the schedule refuses is not in the list', () => {
  const { store, auto, resources } = open([task('B', 0, 2), task('N', 2, 1, [], { preds: [{ source: 'B' }], constraint: { type: 'SNLT', date: at(2) } })], [{ id: 'ann' }, { id: 'half', calendar: 'mornings' }, { id: 'ben' }]);
  assert.deepEqual(suggestAssignees({ store, fields, scheduler: auto, resources, calendar: office, calendars, zone: 'UTC', task: 'B', from: 'ann', periods: days(5) }).map((one) => one.resource), ['ben']);
});
