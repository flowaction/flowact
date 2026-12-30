// Server-computed dates (fixtures/server-computed): the Grid shows every time and duration a server sends as it is,
// from a full load or row windows, totals the sent values, and a cell edit rewrites only that cell.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, createStore, deriveRows } from '@flowact/data';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import { normalizeState, queryOf, resolveColumn, type ColumnDef } from '../src/columns.ts';
import { assertAsSent, either, fullServer, getId, load, rowServer, settle, VARIANTS, wallOf, ZONE, type Item } from '../../../fixtures/server-computed/harness.ts';

const time = either(isoDate, isoDateTime);
const defs: ColumnDef<Item>[] = [
  { id: 'name', header: 'Name', value: (r) => r.name },
  { id: 'start', header: 'Start', time: keyField('start', time), aggregate: 'min' },
  { id: 'end', header: 'End', time: keyField('end', time), aggregate: 'max' },
  { id: 'duration', header: 'Duration', type: 'number', value: (r) => r.duration, aggregate: 'sum' },
];
const [, start, end, duration] = defs.map((d) => resolveColumn(d, ZONE));
/** The cell text of a raw time: the zone's wall date, or wall date and time to the second. */
const cell = (raw: string) => {
  const w = wallOf(raw);
  return new Date(w.wall).toISOString().slice(0, w.dateOnly ? 10 : 19);
};
/** Group 25's seventh and eighth children: a date-only and a timed value in `date-only-mix`. */
const EDITED = ['r0507', 'r0508'];

for (const variant of VARIANTS) {
  test(`${variant}: a full load keeps all 1,000 records; cells and totals show the sent values`, async () => {
    const records = load(variant);
    const store = createStore<Item>({ getId });
    const server = fullServer(records);
    const connection = connect(store, server.provider, { getId });
    await connection.ready;
    assertAsSent(records, store.get, 'after load');
    const version = store.version;
    const derived = deriveRows(store, queryOf(defs, normalizeState(defs), { parent: (r) => r.parent }, ZONE));
    assert.equal(store.version, version, 'drawing commits nothing');
    assertAsSent(records, store.get, 'after drawing');
    const shown = derived.rows.flatMap((row) => (row.kind === 'record' ? [store.get(row.id)!] : []));
    assert.equal(shown.length, records.length);
    const off = shown.filter((r) => start!.value(r) !== cell(r.start) || end!.value(r) !== cell(r.end) || duration!.value(r) !== r.duration);
    assert.deepEqual(off.map(getId), [], 'cells show the sent times and durations');
    assert.equal(derived.totals.duration, records.reduce((n, r) => n + r.duration, 0), 'the duration total adds the sent durations');
    assert.equal(derived.totals.start, Math.min(...records.map((r) => wallOf(r.start).wall)));
    assert.equal(derived.totals.end, Math.max(...records.map((r) => wallOf(r.end).wall)));
    connection.dispose();
  });

  test(`${variant}: a row window over all 1,000 rows keeps every record as sent, in server order`, async () => {
    const records = load(variant);
    const store = createStore<Item>({ getId });
    const connection = connect(store, rowServer(records).provider, { getId });
    const rows = connection.rows!({ sort: [], filters: {}, zone: ZONE });
    rows.show(0, records.length);
    for (let i = 0; i < 100 && !rows.end; i++) await settle();
    assert.ok(rows.end);
    assert.deepEqual(Array.from({ length: rows.length }, (_, i) => rows.id(i)), records.map(getId));
    assertAsSent(records, store.get, 'after row loads');
    connection.dispose();
  });

  test(`${variant}: editing a start cell rewrites only that start`, async () => {
    const records = load(variant);
    const store = createStore<Item>({ getId });
    const server = fullServer(records);
    const connection = connect(store, server.provider, { getId });
    await connection.ready;
    for (const id of EDITED) {
      const before = store.get(id)!;
      const w = wallOf(before.start);
      const text = new Date(w.wall + (w.dateOnly ? 86_400_000 : 3_600_000)).toISOString().slice(0, w.dateOnly ? 10 : 19);
      const tx = store.transact((d) => d.update(id, (r) => start!.set!(r, text)));
      assert.deepEqual(tx?.changes.map((c) => c.id), [id]);
      const after = store.get(id)!;
      assert.equal(start!.value(after), text);
      assert.deepEqual({ ...after, start: before.start }, before, 'end, duration and every other field stay as sent');
    }
    assertAsSent(records.filter((r) => !EDITED.includes(r.id)), store.get, 'records the edits leave');
    await connection.idle();
    assert.deepEqual(server.saves, EDITED.map((id) => [id]));
    connection.dispose();
  });
}
