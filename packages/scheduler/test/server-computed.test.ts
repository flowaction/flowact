// Server-computed dates (fixtures/server-computed): the Scheduler shows every time a server sends as it is, from a full
// load or period loads, and a moved event rewrites only that event's times.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, createStore } from '@flowact/data';
import type { WallRange, WallTime } from '@flowact/recurrence';
import { agenda, applyPatch, editOccurrence, eventOccurrences, type EventFields, type EventSource, type EventWriter } from '@flowact/scheduler';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import { eventTimes } from '../src/times.ts';
import { assertAsSent, either, extent, fullServer, getId, load, overlaps, periodServer, spanOf, VARIANTS, ZONE, type Item } from '../../../fixtures/server-computed/harness.ts';

const HOUR = 3_600_000;
const DAY = 86_400_000;
const time = either(isoDate, isoDateTime);
const fields: EventFields<Item> = { start: keyField('start', time), end: keyField('end', time) };
const writer: EventWriter<Item> = { write: () => assert.fail('every time goes through its field'), newId: () => assert.fail('no record is added') };
/** Group 25's seventh and eighth children: a date-only and a timed event in `date-only-mix`. */
const EDITED = ['r0507', 'r0508'];
const window = (records: readonly Item[]): WallRange => {
  const e = extent(records);
  return { from: e.from as WallTime, to: e.to as WallTime };
};

for (const variant of VARIANTS) {
  test(`${variant}: a full load keeps all 1,000 records, and each shows once at its server times`, async () => {
    const records = load(variant);
    const store = createStore<Item>({ getId });
    const server = fullServer(records);
    const connection = connect(store, server.provider, { getId });
    await connection.ready;
    assertAsSent(records, store.get, 'after load');
    const version = store.version;
    const source: EventSource<Item> = { records: store, fields, zone: ZONE };
    const shown = eventOccurrences(source, window(records));
    agenda(shown, window(records));
    assert.equal(store.version, version, 'drawing commits nothing');
    assertAsSent(records, store.get, 'after drawing');
    assert.deepEqual(shown.map((o) => o.id).sort(), records.map(getId).sort(), 'each record once');
    const off = shown.filter((o) => {
      const s = spanOf(store.get(o.id)!);
      return o.start !== s.start || o.end !== s.end || o.allDay !== s.allDay;
    });
    assert.deepEqual(off.map((o) => o.id), [], 'events at the server times');
    connection.dispose();
  });

  test(`${variant}: period loads across the whole project keep every record as sent`, async () => {
    const records = load(variant);
    const store = createStore<Item>({ getId });
    const connection = connect(store, periodServer(records).provider, { getId });
    const all = extent(records);
    for (let from = all.from; from < all.to; from += 28 * DAY) await connection.period!({ from: from as WallTime, to: Math.min(from + 28 * DAY, all.to) as WallTime }, ZONE, overlaps);
    assert.equal(store.size, records.length);
    assertAsSent(records, store.get, 'after period loads');
    connection.dispose();
  });

  test(`${variant}: moving one event rewrites only its start and end`, async () => {
    const records = load(variant);
    const store = createStore<Item>({ getId });
    const server = fullServer(records);
    const connection = connect(store, server.provider, { getId });
    await connection.ready;
    const source: EventSource<Item> = { records: store, fields, zone: ZONE };
    for (const id of EDITED) {
      const occurrence = eventOccurrences(source, window(records)).find((o) => o.id === id)!;
      const step = occurrence.allDay ? DAY : HOUR;
      const ops = editOccurrence(source, writer, occurrence, 'this', (r) => eventTimes(source).write(r, { start: (occurrence.start + step) as WallTime, end: (occurrence.end + step) as WallTime }, writer));
      assert.ok(Array.isArray(ops));
      const tx = store.transact((d) => applyPatch(d, ops));
      assert.deepEqual(tx?.changes.map((c) => c.id), [id]);
      const before = records.find((r) => r.id === id)!;
      const after = store.get(id)!;
      assert.deepEqual({ ...after, start: before.start, end: before.end }, before, 'the duration and every other field stay as sent');
      const s = spanOf(after);
      assert.deepEqual([s.start, s.end, s.allDay], [occurrence.start + step, occurrence.end + step, occurrence.allDay], 'the new times are the moved ones');
    }
    assertAsSent(records.filter((r) => !EDITED.includes(r.id)), store.get, 'records the edits leave');
    await connection.idle();
    assert.deepEqual(server.saves, EDITED.map((id) => [id]));
    connection.dispose();
  });
}
