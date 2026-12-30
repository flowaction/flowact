// Load panel model and assignment column, without a DOM.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { asMinute, autoSchedule, loadItems, resourceLoad, WorkCalendar, type Assignment, type Segment } from '@flowact/scheduling';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import { assignmentColumn, assignmentListColumn, fillLoad, loadIn, loadRows, type GanttResources } from '../src/load.ts';
import { readSpans, taskReader, type GanttFields } from '../src/tasks.ts';
import { assertAsSent, either, extent, getId, HOLIDAYS, load, spanOf, WORK_HOURS, ZONE, type Item } from '../../../fixtures/server-computed/harness.ts';

interface Res {
  readonly id: string;
  readonly name: string;
  readonly calendar?: string;
  readonly capacity?: number;
}
interface T {
  readonly id: string;
  readonly kind?: 'task' | 'summary' | 'milestone';
  readonly start?: number;
  readonly end?: number;
  readonly calendar?: string;
  readonly team?: readonly Assignment[];
}

const day = (h0: number, h1: number) => [[h0 * 60, h1 * 60]] as const;
const office = new WorkCalendar({ week: [[], day(9, 17), day(9, 17), day(9, 17), day(9, 17), day(9, 17), []] });
const mornings = new WorkCalendar({ week: [[], day(9, 12), day(9, 12), day(9, 12), day(9, 12), day(9, 12), []] });
const calendars = new Map([['mornings', mornings]]);
const resources: GanttResources<Res> = {
  records: createStore<Res>({ getId: (r) => r.id, records: [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Bo', calendar: 'mornings', capacity: 2 }] }),
  name: (r) => r.name,
  calendar: (r) => r.calendar,
  capacity: (r) => r.capacity,
};
const fields: GanttFields<T> = { start: 'start', end: 'end', kind: 'kind', calendar: 'calendar', assignments: 'team' };
const MON = asMinute(Date.UTC(2026, 10, 2) / 60_000);
const H = 60;

test('a task schedules on its resources calendars intersected with its own, as autoSchedule resolves it', () => {
  const reader = taskReader(fields, office, calendars, 'UTC', resources);
  const r = (team: Assignment[]): T => ({ id: 'x', team });
  assert.equal(reader.calendarOf(r([])), office);
  assert.equal(reader.calendarOf(r([{ resource: 'a' }])), office, 'a resource without a calendar does not limit');
  assert.equal(reader.calendarOf(r([{ resource: 'b' }])).workBetween(MON, asMinute(MON + 24 * H)), 3 * H, 'Bo works mornings');
  assert.equal(reader.calendarOf(r([{ resource: 'zz' }])), office, 'an unknown resource is ignored');
});

test('load rows hold each resource capacity and calendar, and their items are the bars of assigned tasks', () => {
  const store = createStore<T>({
    getId: (r) => r.id,
    records: [
      { id: '1', start: MON + 9 * H, end: MON + 17 * H, team: [{ resource: 'a' }, { resource: 'b', units: 0.5 }] },
      { id: '2', start: MON + 9 * H, end: MON + 41 * H, team: [{ resource: 'a' }] },
      { id: 'm', kind: 'milestone', start: MON + 9 * H, team: [{ resource: 'a' }] },
      { id: 's', kind: 'summary', start: MON, end: MON + 48 * H, team: [{ resource: 'a' }] },
    ],
  });
  const reader = taskReader(fields, office, calendars, 'UTC', resources);
  const rows = loadRows(resources, office, calendars);
  fillLoad(rows, store, reader, readSpans(store, reader, 'stored'));
  assert.deepEqual(rows.map((r) => [r.id, r.name, r.capacity, r.items.length]), [['a', 'Ann', 1, 2], ['b', 'Bo', 2, 1]], 'milestones and summaries carry no load');
  const days = [0, 1, 2].map((d) => ({ start: asMinute(MON + d * 24 * H), end: asMinute(MON + (d + 1) * 24 * H) }));
  // Task 1 schedules on office ∩ mornings, so Ann's share of it is 3 h too; task 2 is 8 h on each of two days.
  assert.deepEqual(loadIn(rows[0]!, days), [{ load: 11 * H, available: 8 * H }, { load: 8 * H, available: 8 * H }, { load: 0, available: 8 * H }]);
  // Bo books half of task 1's 3 h and gives 2 × 3 h a day.
  assert.deepEqual(loadIn(rows[1]!, days), [{ load: 1.5 * H, available: 6 * H }, { load: 0, available: 6 * H }, { load: 0, available: 6 * H }]);
  assert.deepEqual(loadIn(rows[0]!, days.slice(1)), resourceLoad(rows[0]!.items, days.slice(1), office), 'the index picks the same items as a full scan');
});

test('the assignment column shows and replaces the first resource through the assignments field', () => {
  const col = assignmentColumn(fields, resources);
  assert.deepEqual([col.type, col.options], ['set', [null, 'a', 'b']]);
  const two: T = { id: 'x', team: [{ resource: 'a', units: 0.5 }, { resource: 'b' }] };
  assert.equal(col.value!(two), 'a');
  assert.equal(col.format!('a', two), 'Ann +1');
  assert.equal(col.format!('b', two), 'Bo', 'an option label names only its resource');
  assert.deepEqual(col.set!(two, 'b').team, [{ resource: 'b', units: 0.5 }], 'the first is replaced, keeping its units, and not listed twice');
  assert.deepEqual(col.set!(two, null).team, [{ resource: 'b' }]);
  const timed: T = { id: 'z', team: [{ resource: 'a', delay: 60, duration: 120 }, { resource: 'b', start: asMinute(MON), end: asMinute(MON + H) }] };
  assert.deepEqual(col.set!(timed, 'b').team, [{ resource: 'b', delay: 60, duration: 120 }], 'the replaced resource keeps its interval');
  assert.deepEqual(col.set!(timed, null).team, [{ resource: 'b', start: MON, end: MON + H }], 'the others keep theirs');
  assert.equal(col.set!({ id: 'y' }, null).team, undefined, 'none written where the key was missing leaves the record as is');
  assert.deepEqual(col.set!({ id: 'y' }, 'a').team, [{ resource: 'a' }]);
  assert.throws(() => assignmentColumn({ start: 'start', end: 'end' }, resources), RangeError);
});

test('the assignment list column shows every resource and edits them as text', () => {
  const col = assignmentListColumn(fields, resources);
  const two: T = { id: 'x', team: [{ resource: 'a', units: 0.5, delay: 60 }, { resource: 'b' }] };
  assert.equal(col.value!(two), 'Ann 50%, Bo');
  assert.equal(col.value!({ id: 'y' }), '', 'no assignment is empty text');
  assert.equal(col.value!({ id: 'z', team: [{ resource: 'a', phases: [{ duration: 60, units: 0 }] }] }), 'Ann*', 'phases are marked');
  assert.deepEqual(col.set!(two, 'Ann 50%, Bo').team, two.team, 'the same text writes nothing');
  assert.equal(col.set!(two, 'Ann 50%, Bo'), two, 'and returns the record itself');
  assert.deepEqual(col.set!({ id: 'q', team: [{ resource: 'a', delay: 60 }] }, 'Ann 50%, Bo').team, [{ resource: 'a', delay: 60, units: 0.5 }, { resource: 'b' }], 'the resource already there keeps its delay and takes the new units');
  assert.deepEqual(col.set!(two, 'Bo').team, [{ resource: 'b' }], 'a resource left out goes');
  assert.deepEqual(col.set!(two, '').team, [], 'empty text clears the list');
  assert.deepEqual(col.set!(two, 'Ann').team, [{ resource: 'a', units: 1, delay: 60 }], 'no percentage is full time');
  assert.deepEqual(col.set!({ id: 'z', team: [{ resource: 'a', phases: [{ duration: 60, units: 0 }] }] }, 'Ann*, Bo').team, [{ resource: 'a', phases: [{ duration: 60, units: 0 }] }, { resource: 'b' }], 'the phase mark is read back and the phases kept');
  assert.deepEqual(col.set!({ id: 'u', team: [{ resource: 'zz' }] }, 'Ann').team, [{ resource: 'a' }, { resource: 'zz' }], 'an assignment to a resource that is not listed is kept');
  assert.equal((col.parse!('Cid', two) as Error).message, 'No resource is called Cid');
  assert.equal((col.parse!('Ann 5x%', two) as Error).message, '5x% is not units such as 50%');
  assert.equal(col.parse!('a', two), 'Ann', 'an id names the resource too');
  assert.equal(col.parse!('Ann 50%, Bo', two), 'Ann 50%, Bo', 'text equal to the cell comes back as it is');
  assert.equal(col.parse!('Bo,Ann 33.33%', two), 'Bo, Ann 33.33%');
  assert.throws(() => assignmentListColumn({}, resources), RangeError);
});

test('the assignment list column names a resource by id where its name is not its own', () => {
  const twins: GanttResources<Res> = {
    records: createStore<Res>({ getId: (r) => r.id, records: [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ann' }, { id: 'c', name: 'Lee, K' }] }),
    name: (r) => r.name,
  };
  const col = assignmentListColumn(fields, twins);
  assert.equal(col.value!({ id: 'x', team: [{ resource: 'a' }, { resource: 'c' }] }), 'a, c', 'a shared name and a name with a comma are written as ids');
  assert.deepEqual(col.set!({ id: 'x' }, 'b').team, [{ resource: 'b' }]);
  assert.equal((col.parse!('Ann', { id: 'x' }) as Error).message, 'No resource is called Ann');
});

test('the assignment list column writes a name only where that name reads back as itself, and no two the same', () => {
  const odd: GanttResources<Res> = {
    records: createStore<Res>({
      getId: (r) => r.id,
      records: [{ id: 'a', name: 'Team 50%' }, { id: 'b', name: 'Star*' }, { id: 'c', name: ' Pad ' }, { id: '7', name: 'A, B' }, { id: 'y', name: '7' }],
    }),
    name: (r) => r.name,
  };
  const col = assignmentListColumn(fields, odd);
  const all = { id: 'x', team: [{ resource: 'a' }, { resource: 'b' }, { resource: 'c' }] };
  assert.equal(col.value!(all), 'a, b, c', 'a name that reads as units, as a phase mark, or with padding is written as its id');
  assert.equal((col.parse!('Team 50%', all) as Error).message, 'No resource is called Team');
  // Both of these would be written `7`, so each falls back to its own id.
  assert.equal(col.value!({ id: 'x', team: [{ resource: '7' }, { resource: 'y' }] }), '7, y');
  assert.deepEqual(col.set!({ id: 'x' }, '7').team, [{ resource: '7' }], 'the id names its own resource, not the one called 7');
  assert.deepEqual(col.set!({ id: 'x' }, 'y').team, [{ resource: 'y' }]);
});

test('the assignment list column keeps units that the text rounds', () => {
  const col = assignmentListColumn(fields, resources);
  const third: T = { id: 'x', team: [{ resource: 'a', units: 2 / 3 }] };
  assert.equal(col.value!(third), 'Ann 66.6667%');
  assert.equal(col.set!(third, 'Ann 66.6667%'), third, 'the text as written writes nothing');
  assert.deepEqual(col.set!(third, 'Ann 66.6667%, Bo').team, [{ resource: 'a', units: 2 / 3 }, { resource: 'b' }], 'adding a resource leaves the rounded units alone');
  assert.deepEqual(col.set!(third, 'Ann 66.67%').team, [{ resource: 'a', units: 66.67 / 100 }], 'units that write other text are the new units');
});

test('server-computed: load reads the stored dates, and building it writes nothing', () => {
  const records = load('link-violation');
  type A = Item & { readonly who?: readonly Assignment[] };
  const assigned: A[] = records.map((r, i) => (r.kind === 'task' ? { ...r, who: [{ resource: i % 2 ? 'a' : 'b' }] } : r));
  const DAY_MS = 86_400_000;
  const cal = new WorkCalendar({ week: [[], WORK_HOURS, WORK_HOURS, WORK_HOURS, WORK_HOURS, WORK_HOURS, []], exceptions: HOLIDAYS.map((d) => [Date.parse(d) / DAY_MS, []] as const) });
  const time = either(isoDate, isoDateTime);
  const f: GanttFields<A> = { start: keyField('start', time), end: keyField('end', time), duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'predecessors', assignments: 'who' };
  const store = createStore<A>({ getId });
  const auto = autoSchedule(store, f, { project: { start: asMinute(Math.floor(extent(records).from / 60_000)) }, calendar: cal, zone: ZONE, resources });
  store.transact((d) => assigned.forEach((r) => d.add(r)), { origin: 'load' });
  const version = store.version;
  const reader = taskReader(f, cal, undefined, ZONE, resources);
  const rows = loadRows(resources, cal, undefined);
  fillLoad(rows, store, reader, readSpans(store, reader, 'stored'));
  const items = rows.flatMap((r) => r.items);
  assert.equal(items.length, assigned.filter((r) => r.kind === 'task' && spanOf(r).end > spanOf(r).start).length);
  const stored = new Set(assigned.filter((r) => r.kind === 'task').map((r) => `${Math.floor(spanOf(r).start / 60_000)}:${Math.floor(spanOf(r).end / 60_000)}`));
  assert.ok(items.every((it) => stored.has(`${it.start}:${it.end}`)), 'every item spans a record as the server sent it');
  assert.equal(store.version, version);
  assertAsSent(assigned, (id) => store.get(id), 'after building load');
  auto.dispose();
});

test('a split task loads its resources in each segment and not in the gaps', () => {
  type S = T & { readonly parts?: readonly Segment[] };
  const seg = (d: number): Segment => ({ start: asMinute(MON + d * 24 * H + 9 * H), end: asMinute(MON + d * 24 * H + 17 * H) });
  const store = createStore<S>({ getId: (r) => r.id, records: [{ id: 's', start: MON + 9 * H, parts: [seg(0), seg(2)], team: [{ resource: 'a' }] }] });
  const reader = taskReader<S>({ ...fields, segments: 'parts' }, office, calendars, 'UTC', resources);
  const rows = loadRows(resources, office, calendars);
  fillLoad(rows, store, reader, readSpans(store, reader, 'stored'));
  assert.deepEqual(rows[0]!.items.map((it) => [it.start, it.end]), [[seg(0).start, seg(0).end], [seg(2).start, seg(2).end]]);
  const days = [0, 1, 2].map((d) => ({ start: asMinute(MON + d * 24 * H), end: asMinute(MON + (d + 1) * 24 * H) }));
  assert.deepEqual(loadIn(rows[0]!, days).map((c) => c.load), [8 * H, 0, 8 * H], 'Tuesday is a gap');
});

test('each assignment loads its resource only over its own interval, as loadItems and resourceLoad count it', () => {
  type S = T & { readonly parts?: readonly Segment[] };
  const at = (d: number, h: number) => asMinute(MON + d * 24 * H + h * H);
  const seg = (d: number): Segment => ({ start: at(d, 9), end: at(d, 17) });
  const records: S[] = [
    { id: 'delay', start: at(0, 9), end: at(2, 17), team: [{ resource: 'a', delay: 8 * H }, { resource: 'b', units: 0.5 }] },
    { id: 'length', start: at(0, 9), end: at(2, 17), team: [{ resource: 'a', delay: 4 * H, duration: 6 * H }] },
    { id: 'dates', start: at(0, 9), end: at(0, 17), team: [{ resource: 'a', start: at(3, 13), end: at(4, 11) }, { resource: 'a', units: 0.25 }] },
    { id: 'past-end', start: at(0, 9), end: at(0, 17), team: [{ resource: 'b', delay: 20 * H }] },
    { id: 'split', start: at(0, 9), parts: [seg(0), seg(2)], team: [{ resource: 'b', delay: 4 * H, duration: 10 * H }] },
    { id: 'm', kind: 'milestone', start: at(1, 9), team: [{ resource: 'a', start: at(1, 9), end: at(1, 17) }] },
  ];
  const store = createStore<S>({ getId: (r) => r.id, records });
  const reader = taskReader<S>({ ...fields, segments: 'parts' }, office, calendars, 'UTC', resources);
  const rows = loadRows(resources, office, calendars);
  fillLoad(rows, store, reader, readSpans(store, reader, 'stored'));
  const days = [0, 1, 2, 3, 4].map((d) => ({ start: at(d, 0), end: at(d + 1, 0) }));
  for (const row of rows) {
    const items = records
      .filter((r) => r.kind === undefined)
      .flatMap((r) => {
        const span = r.parts ? { start: r.parts[0]!.start, end: r.parts.at(-1)!.end, segments: r.parts } : { start: asMinute(r.start!), end: asMinute(r.end!) };
        return r.team!.filter((a) => a.resource === row.id).flatMap((a) => loadItems(span, a, reader.calendarOf(r)));
      });
    assert.deepEqual(loadIn(row, days), resourceLoad(items, days, row.calendar, row.capacity), `${row.id}: the panel counts each assignment interval`);
  }
  // Bo makes delay's calendar mornings, so Ann starts on it Wednesday 11:00, 8 h after it does. length is Monday 13:00 to Tuesday
  // 11:00, dates Thursday 13:00 to Friday 11:00, and its plain quarter share falls on Monday.
  assert.deepEqual(loadIn(rows[0]!, days).map((c) => c.load / H), [4 + 2, 2, 1, 4, 2]);
  // Bo: half of delay's 3 h mornings, nothing past the end, and split's Tuesday 10:00 to Friday 11:00 cut to its segments.
  assert.deepEqual(loadIn(rows[1]!, days).map((c) => c.load / H), [1.5, 1.5, 1.5 + 3, 0, 0]);
});

test('an inactive task, or one under an inactive summary, carries no load and is left out of its summary span', () => {
  type A = T & { readonly parent?: string; readonly active?: boolean };
  const store = createStore<A>({
    getId: (r) => r.id,
    records: [
      { id: 'p', kind: 'summary', start: MON, end: MON + 48 * H },
      { id: '1', parent: 'p', start: MON + 9 * H, end: MON + 17 * H, team: [{ resource: 'a' }] },
      { id: '2', parent: 'p', start: MON + 33 * H, end: MON + 41 * H, team: [{ resource: 'a' }], active: false },
      { id: 'q', kind: 'summary', active: false },
      { id: '3', parent: 'q', start: MON + 9 * H, end: MON + 17 * H, team: [{ resource: 'a' }] },
    ],
  });
  const reader = taskReader<A>({ ...fields, parent: 'parent', active: 'active' }, office, calendars, 'UTC', resources);
  const rows = loadRows(resources, office, calendars);
  const spans = readSpans(store, reader, 'rollup');
  fillLoad(rows, store, reader, spans);
  const days = [0, 1].map((d) => ({ start: asMinute(MON + d * 24 * H), end: asMinute(MON + (d + 1) * 24 * H) }));
  assert.deepEqual(loadIn(rows[0]!, days).map((b) => b.load), [8 * H, 0], 'only task 1 loads Ann');
  assert.deepEqual([spans.get('p'), spans.get('2'), spans.get('q')], [
    { kind: 'summary', start: MON + 9 * H, end: MON + 17 * H },
    { kind: 'task', start: MON + 33 * H, end: MON + 41 * H },
    { kind: 'summary', start: MON + 9 * H, end: MON + 17 * H },
  ], 'p spans task 1 alone; 2 keeps its own bar; the inactive q spans its inactive child');
});
