// Server-computed dates with assignments: resources and their
// calendars attached to the fixtures/server-computed projects change nothing on load, and a reassignment rewrites the
// edited task and only the tasks it moves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, createStore } from '@flowact/data';
import { asMinute, autoSchedule, taskCalendars, WorkCalendar, type Assignment, type DayHours, type TaskFieldMap } from '@flowact/scheduling';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import { assertAsSent, either, extent, fullServer, getId, HOLIDAYS, load, overlaps, periodServer, spanOf, VARIANTS, WORK_HOURS, ZONE, type Item, type Variant } from '../../../fixtures/server-computed/harness.ts';

type Task = Item & { readonly team?: readonly Assignment[] };
interface Resource {
  readonly id: string;
  readonly calendar?: string;
}

const DAY_MS = 86_400_000;
const weekdays = (hours: DayHours) => [[], hours, hours, hours, hours, hours, []];
const calendar = new WorkCalendar({ week: weekdays(WORK_HOURS), exceptions: HOLIDAYS.map((d) => [Date.parse(d) / DAY_MS, []] as const) });
const calendars = new Map([
  ['mornings', new WorkCalendar({ week: weekdays([WORK_HOURS[0]!]) })],
  ['afternoons', new WorkCalendar({ week: weekdays([WORK_HOURS[1]!]) })],
]);
const resourceList: Resource[] = [{ id: 'ann', calendar: 'mornings' }, { id: 'ben' }, { id: 'cy', calendar: 'afternoons' }];
const resources = { records: createStore<Resource>({ getId: (r) => r.id, records: resourceList }), calendar: (r: Resource) => r.calendar };
const time = either(isoDate, isoDateTime);
const fields: TaskFieldMap<Task> = { start: keyField('start', time), end: keyField('end', time), duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'predecessors', assignments: 'team' };
const minute = (ms: number) => asMinute(Math.floor(ms / 60_000));
/** Group 25's eighth child: a task with an FS predecessor and successor in every variant. */
const EDITED = 'r0508';

/** The server's records with every task assigned: a third to `ben` (no calendar), the rest to `ann` (mornings), at half or full units. */
const withTeams = (records: readonly Item[]): Task[] =>
  records.map((r, i) => (r.kind !== 'task' ? r : { ...r, team: i % 3 === 0 ? [{ resource: 'ben' }] : [{ resource: 'ann', units: i % 2 ? 0.5 : 1 }] }));

async function open(variant: Variant) {
  const records = withTeams(load(variant));
  const store = createStore<Task>({ getId });
  const auto = autoSchedule(store, fields, { project: { start: minute(extent(records).from) }, calendar, calendars, resources, zone: ZONE });
  const server = fullServer(records);
  const connection = connect(store, server.provider, { getId });
  await connection.ready;
  const close = () => (auto.dispose(), connection.dispose());
  return { records, store, auto, connection, saves: server.saves, close };
}

/** `id`, the tasks after it through links, and the summaries above any of them: every record an edit to `id` could move. */
function reach(records: readonly Task[], id: string): Set<string> {
  const out = new Set([id]);
  for (const x of out) {
    for (const r of records) if (r.predecessors?.some((p) => p.source === x)) out.add(r.id);
    const parent = records.find((r) => r.id === x)?.parent;
    if (parent !== undefined) out.add(parent);
  }
  return out;
}

const sameDates = (a: Task, b: Task) => a.start === b.start && a.end === b.end && a.duration === b.duration;

for (const variant of VARIANTS) {
  test(`${variant}: loading 1,000 records with assignments and resource calendars changes no date, duration or assignment`, async () => {
    const o = await open(variant);
    const cals = taskCalendars(calendar, calendars, resources);
    const offCalendar = o.records.filter((r) => {
      if (!r.team) return false;
      const key = cals.key(undefined, r.team);
      const cal = key === undefined ? calendar : cals.calendars.get(key)!;
      const s = spanOf(r);
      return !cal.isWorking(minute(s.start)) || cal.workBetween(minute(s.start), minute(s.end)) !== r.duration;
    });
    assert.ok(offCalendar.length >= 50, `${offCalendar.length} tasks whose server dates disagree with their resource calendar`);
    assertAsSent(o.records, o.store.get, 'after load');
    await o.connection.idle();
    assert.deepEqual(o.saves, [], 'nothing is saved');
    o.close();
  });

  test(`${variant}: a reassignment rewrites the edited task and only the tasks it moves, and keeps its duration`, async () => {
    const o = await open(variant);
    const before = o.store.get(EDITED)!;
    assert.deepEqual(before.team, [{ resource: 'ann', units: 1 }]);
    const tx = o.store.transact((d) => d.update(EDITED, (r) => ({ ...r, team: [{ resource: 'cy' }] })));
    const ids = tx?.changes.map((c) => String(c.id)) ?? [];
    const after = o.store.get(EDITED)!;
    assert.ok(ids.includes(EDITED));
    assert.ok(!sameDates(after, before), 'the edited task moves onto the new calendar');
    assert.ok(calendars.get('afternoons')!.isWorking(minute(spanOf(after).start)), `${after.start} starts in cy's afternoons`);
    assert.equal(after.duration, before.duration, 'assignments do not rewrite the duration');
    const reachable = reach(o.records, EDITED);
    assert.deepEqual(ids.filter((id) => !reachable.has(id)), [], 'written records the edit cannot move');
    const byId = new Map(o.records.map((r) => [r.id, r]));
    assert.deepEqual(ids.filter((id) => id !== EDITED && sameDates(byId.get(id)!, o.store.get(id)!)), [], 'records written without moving');
    assertAsSent(o.records.filter((r) => !ids.includes(r.id)), o.store.get, 'records the edit leaves');
    await o.connection.idle();
    assert.deepEqual(o.saves, [ids], 'the save carries the same records');
    o.close();
  });

  test(`${variant}: an edit that changes only units writes that record's units and no date`, async () => {
    const o = await open(variant);
    const tx = o.store.transact((d) => d.update(EDITED, (r) => ({ ...r, team: [{ resource: 'ann', units: 0.25 }] })));
    assert.deepEqual(tx?.changes.map((c) => c.id), [EDITED]);
    assert.ok(sameDates(o.store.get(EDITED)!, o.records.find((r) => r.id === EDITED)!));
    assertAsSent(o.records.filter((r) => r.id !== EDITED), o.store.get, 'other records');
    o.close();
  });

  test(`${variant}: leveling on period-loaded data is refused with partial-data and writes and saves nothing`, async () => {
    const records = withTeams(load(variant));
    const store = createStore<Task>({ getId });
    const all = extent(records);
    const auto = autoSchedule(store, fields, { project: { start: minute(all.from) }, calendar, calendars, resources, zone: ZONE });
    const server = periodServer(records);
    const connection = connect(store, server.provider, { getId });
    await connection.period!({ from: all.from, to: all.from + 28 * DAY_MS } as never, ZONE, overlaps);
    assert.ok(store.size > 0 && !connection.complete);
    const version = store.version;
    const periods = Array.from({ length: 28 }, (_, i) => ({ start: minute(all.from + i * DAY_MS), end: minute(all.from + (i + 1) * DAY_MS) }));
    const refusal = { ok: false, refusal: { kind: 'partial-data' } };
    assert.deepEqual(auto.planLevel({ periods, connection }), refusal);
    assert.deepEqual(auto.level({ periods, connection }), refusal);
    assert.equal(store.version, version);
    assert.equal(store.canUndo, false);
    await connection.idle();
    assert.deepEqual(server.saves, [], 'nothing is saved');
    auto.dispose();
    connection.dispose();
  });
}

test('fully loaded server data: leveling saves the tasks it moves, with only their dates changed', async () => {
  const o = await open('date-only-mix');
  const from = extent(o.records).from;
  const periods = Array.from({ length: 60 }, (_, i) => ({ start: minute(from + i * DAY_MS), end: minute(from + (i + 1) * DAY_MS) }));
  const result = o.auto.level({ periods, resources: ['ann'], connection: o.connection });
  assert.ok(result.ok && result.moved.length > 0, 'ann is over-allocated in the sent data');
  const byId = new Map(o.records.map((r) => [r.id, r]));
  const written = (kind: string) =>
    new Set(result.moved.flatMap((id) => {
      const a = byId.get(String(id))!;
      const b = o.store.get(id)!;
      return a.kind !== kind ? [] : Object.keys({ ...a, ...b }).filter((k) => JSON.stringify(a[k as keyof Task]) !== JSON.stringify(b[k as keyof Task]));
    }));
  assert.deepEqual([...written('task')].sort(), ['end', 'start'], 'tasks: start and end only');
  assert.deepEqual([...written('summary')].sort(), ['duration', 'end', 'start'], 'summaries: their rolled-up span, as for every edit that moves them');
  assertAsSent(o.records.filter((r) => !result.moved.includes(r.id)), o.store.get, 'records leveling leaves');
  await o.connection.idle();
  assert.deepEqual(o.saves, [result.moved], 'one save with the moved records');
  o.close();
});
