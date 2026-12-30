// Server-computed dates (fixtures/server-computed): Gantt with autoSchedule on the store takes every date a server
// sends as it is, draws it as it is, and an edit rewrites only what it moves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, createStore, type Connection } from '@flowact/data';
import { asMinute, autoSchedule, WorkCalendar, type AutoScheduler } from '@flowact/scheduling';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import { datesToFix, readLinks, readSpans, scheduleStore, taskReader, type GanttFields, type TaskSpan } from '../src/tasks.ts';
import { assertAsSent, either, extent, fullServer, getId, HOLIDAYS, load, spanOf, VARIANTS, WORK_HOURS, ZONE, type Item, type Variant } from '../../../fixtures/server-computed/harness.ts';

const DAY_MS = 86_400_000;
const calendar = new WorkCalendar({ week: [[], WORK_HOURS, WORK_HOURS, WORK_HOURS, WORK_HOURS, WORK_HOURS, []], exceptions: HOLIDAYS.map((d) => [Date.parse(d) / DAY_MS, []] as const) });
const time = either(isoDate, isoDateTime);
const fields: GanttFields<Item> = { start: keyField('start', time), end: keyField('end', time), duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'predecessors', name: 'name' };
const reader = taskReader(fields, calendar, undefined, ZONE);
const minute = (ms: number) => Math.floor(ms / 60_000);
/** Group 25's eighth child: a task with an FS predecessor and successor in every variant. */
const EDITED = 'r0508';

async function open(variant: Variant) {
  const records = load(variant);
  const project = { start: asMinute(minute(extent(records).from)) };
  const store = createStore<Item>({ getId });
  const auto = autoSchedule(store, fields, { project, calendar, zone: ZONE });
  const server = fullServer(records);
  const connection = connect(store, server.provider, { getId });
  await connection.ready;
  return { records, store, auto, connection, saves: server.saves, project };
}

const close = (o: { auto: AutoScheduler<Item>; connection: Connection<Item> }) => {
  o.auto.dispose();
  o.connection.dispose();
};

/** Ids of the records that `keep` selects whose bar is not at their server dates. */
const misplaced = (records: readonly Item[], spans: ReadonlyMap<string | number, TaskSpan>, keep: (r: Item) => boolean) =>
  records.filter((r) => {
    if (!keep(r)) return false;
    const s = spanOf(r);
    const bar = spans.get(r.id);
    return bar?.start !== minute(s.start) || bar.end !== minute(s.end);
  }).map(getId);

for (const variant of VARIANTS) {
  test(`${variant}: a full scheduling pass would move records, so keeping them is the mode under test`, () => {
    const records = load(variant);
    const store = createStore<Item>({ getId, records });
    const result = scheduleStore(store, reader, readLinks(store, reader), { calendar, project: { start: asMinute(minute(extent(records).from)) } });
    assert.ok(result?.ok);
    const differ = records.filter((r) => {
      const s = spanOf(r);
      const t = result.tasks.get(r.id)!;
      return t.start !== minute(s.start) || t.end !== minute(s.end);
    });
    assert.ok(differ.length >= 50, `${differ.length} records the engine would place elsewhere`);
  });

  test(`${variant}: a full load under autoSchedule keeps all 1,000 records, and drawing them writes nothing`, async () => {
    const o = await open(variant);
    assertAsSent(o.records, o.store.get, 'after load');
    const version = o.store.version;
    const spans = readSpans(o.store, reader, 'stored');
    const links = readLinks(o.store, reader);
    assert.ok(scheduleStore(o.store, reader, links, { calendar, project: o.project })?.ok);
    assert.deepEqual(o.auto.preview(() => {}), { ok: true, tasks: new Map(), conflicts: [] });
    assert.equal(o.store.version, version, 'drawing commits nothing');
    assertAsSent(o.records, o.store.get, 'after drawing');
    await o.connection.idle();
    assert.deepEqual(o.saves, [], 'nothing is saved');
    assert.deepEqual(misplaced(o.records, spans, (r) => r.kind !== 'summary'), [], 'task and milestone bars at the server dates');
    close(o);
  });

  test(`${variant}: summary bars at the server's summary dates`, async () => {
    const o = await open(variant);
    assert.deepEqual(misplaced(o.records, readSpans(o.store, reader, 'stored'), (r) => r.kind === 'summary'), [], 'summary bars at the server dates');
    close(o);
  });

  test(`${variant}: one edit rewrites the edited task and only the tasks the edit moves`, async () => {
    const o = await open(variant);
    const target = o.store.get(EDITED)!;
    const start = calendar.add(calendar.next(reader.times.start(target)!), 480);
    const options = { calendar, project: o.project };
    const before = scheduleStore(o.store, reader, readLinks(o.store, reader), options);
    const alone = createStore<Item>({ getId, records: o.records.map((r) => (r.id === EDITED ? reader.times.write(r, { start }) : r)) });
    const after = scheduleStore(alone, reader, readLinks(alone, reader), options);
    assert.ok(before?.ok && after?.ok);
    const moved = new Set(o.records.map(getId).filter((id) => before.tasks.get(id)!.start !== after.tasks.get(id)!.start || before.tasks.get(id)!.end !== after.tasks.get(id)!.end));

    const tx = o.store.transact((d) => d.update(EDITED, (r) => reader.times.write(r, { start })));
    const ids = tx?.changes.map((c) => String(c.id)) ?? [];
    assert.ok(ids.includes(EDITED), 'the edited task is written');
    assert.deepEqual(ids.filter((id) => id !== EDITED && !moved.has(id)), [], 'records written that the edit does not move');
    assertAsSent(o.records.filter((r) => !ids.includes(r.id)), o.store.get, 'records the edit leaves');
    await o.connection.idle();
    assert.deepEqual(o.saves, [ids], 'the save carries the same records');
    close(o);
  });

  test(`${variant}: the full pass writes exactly the records it places elsewhere, at its dates, and one undo restores them`, async () => {
    const o = await open(variant);
    const full = scheduleStore(o.store, reader, readLinks(o.store, reader), { calendar, project: o.project });
    assert.ok(full?.ok);
    const differ = o.records.filter((r) => reader.times.differs(r, { start: full.tasks.get(r.id)!.start, end: full.tasks.get(r.id)!.end })).map(getId);
    const patches = datesToFix(o.store, reader, full);
    assert.deepEqual([...patches.keys()].sort(), differ.sort());
    const tx = o.store.transact((d) => patches.forEach((at, id) => d.update(id, (r) => reader.times.write(r, at))));
    assert.deepEqual(tx?.changes.map((c) => String(c.id)).sort() ?? [], differ, 'autoSchedule adds nothing to the full pass');
    for (const id of differ) assert.ok(!reader.times.differs(o.store.get(id)!, patches.get(id)!), `${id} at the full pass dates`);
    o.store.undo();
    assertAsSent(o.records, o.store.get, 'after undo');
    close(o);
  });
}

test("summary-rollup: a child drag that moves the children's span rewrites the summary, and its bar follows the record", async () => {
  const o = await open('summary-rollup');
  const summary = o.store.get(EDITED)!.parent!;
  const bar = () => readSpans(o.store, reader, 'stored').get(summary)!;
  const server = spanOf(o.records.find((r) => r.id === summary)!);
  assert.deepEqual([bar().start, bar().end], [minute(server.start), minute(server.end)], 'before: the server dates');

  const target = o.store.get(EDITED)!;
  const start = calendar.add(calendar.next(reader.times.start(target)!), 480);
  const tx = o.store.transact((d) => d.update(EDITED, (r) => reader.times.write(r, { start, end: calendar.add(start, 480), duration: 480 })));
  assert.ok(tx?.changes.some((c) => c.id === summary), 'the summary record is rewritten');
  const record = o.store.get(summary)!;
  assert.deepEqual([bar().start, bar().end], [reader.times.start(record), reader.times.end(record)], 'after: the bar is the stored summary');
  const scheduled = scheduleStore(o.store, reader, readLinks(o.store, reader), { calendar, project: o.project });
  assert.ok(scheduled?.ok);
  const rolled = scheduled.tasks.get(summary)!;
  assert.deepEqual([bar().start, bar().end], [rolled.start, rolled.end], "after: the summary spans its children's schedule");
  close(o);
});
