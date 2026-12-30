// Server-computed dates (fixtures/server-computed): the Timeline view reads every time a server sends as it is, from a
// full load or period loads, and drawing writes nothing. It has no scheduling, so nothing it reads is recomputed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, createStore, type Id, type RowSource } from '@flowact/data';
import type { WallRange, WallTime } from '@flowact/recurrence';
import { asMinute } from '@flowact/scheduling';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import { parentLanes } from '@flowact/timeline';
import { inRange, itemTimes, LANE_SIZE, laneItems, MIN_ITEM_PX, placeLanes, stackRows, type TimelineFields } from '../src/layout.ts';
import { assertAsSent, either, extent, fullServer, getId, load, periodServer, spanOf, VARIANTS, ZONE, type Item } from '../../../fixtures/server-computed/harness.ts';

const MINUTE = 60_000;
const DAY = 86_400_000;
const time = either(isoDate, isoDateTime);
const fields: TimelineFields<Item> = { start: keyField('start', time), end: keyField('end', time) };
const times = itemTimes(fields, ZONE);
/** The view's period test (view.ts `overlaps`): the item, read as drawn, is in the range. */
const overlaps = (r: Item, w: WallRange): boolean => {
  const t = times(r);
  return t !== undefined && inRange(t, w.from / MINUTE, w.to / MINUTE);
};

/** The lanes of the demo page: one per summary, its children in it; summaries in None. */
function laneSetup(store: RowSource<Item>) {
  const summaries = store.ids().filter((id) => store.get(id)!.parent === undefined);
  const index = new Map<Id, number>(summaries.map((id, i) => [id, i + 1]));
  return { field: parentLanes<Item, Id>('parent', store, getId), index };
}

for (const variant of VARIANTS) {
  test(`${variant}: a full load keeps all 1,000 records; laying them out writes nothing and puts each once at its server times`, async () => {
    const records = load(variant);
    const store = createStore<Item>({ getId });
    const connection = connect(store, fullServer(records).provider, { getId });
    await connection.ready;
    assertAsSent(records, store.get, 'after load');
    const version = store.version;
    const { field, index } = laneSetup(store);
    const items = laneItems(store, field, index, times);
    const e = extent(records);
    const pxPerMinute = 32 / 1440;
    const start = asMinute(Math.floor(e.from / MINUTE));
    const layout = placeLanes(items, stackRows(items, (t) => t * pxPerMinute, MIN_ITEM_PX), index.size + 1, { start, end: asMinute(Math.ceil((e.to + DAY) / MINUTE)), x: (t) => (t - start) * pxPerMinute, minWidth: MIN_ITEM_PX, maxStack: Infinity, size: LANE_SIZE });
    assert.equal(store.version, version, 'laying out commits nothing');
    assertAsSent(records, store.get, 'after laying out');
    assert.deepEqual(items.map((i) => i.id).sort(), records.map(getId).sort(), 'each record once');
    const off = items.filter((i) => {
      const s = spanOf(i.record);
      return i.times.start !== s.start / MINUTE || i.times.end !== s.end / MINUTE || i.times.dateOnly !== s.allDay || i.times.shape !== (s.end > s.start ? 'bar' : 'milestone');
    });
    assert.deepEqual(off.map((i) => i.id), [], 'items at the server times');
    const placed = layout.flatMap((l) => l.items);
    assert.equal(placed.length, records.length, 'every item has a box');
    const misplaced = placed.filter((p) => Math.abs(p.x - (spanOf(p.item.record).start / MINUTE - Math.floor(e.from / MINUTE)) * pxPerMinute) > 1e-6);
    assert.deepEqual(misplaced.map((p) => p.item.id), [], 'boxes start at the server start');
    connection.dispose();
  });

  test(`${variant}: period loads across the whole project, asked as the view asks, keep every record as sent`, async () => {
    const records = load(variant);
    const store = createStore<Item>({ getId });
    const server = periodServer(records);
    const connection = connect(store, server.provider, { getId });
    const all = extent(records);
    for (let from = all.from; from < all.to; from += 28 * DAY) await connection.period!({ from: from as WallTime, to: Math.min(from + 28 * DAY, all.to) as WallTime }, ZONE, overlaps);
    assert.equal(store.size, records.length);
    assertAsSent(records, store.get, 'after period loads');
    await connection.idle();
    assert.deepEqual(server.saves, [], 'nothing is saved');
    connection.dispose();
  });
}

test('a server end before its start is drawn as a point at the start, and the record stays as sent', () => {
  const sent = load('date-only-mix').find((r) => r.id === 'r0508')!;
  const swapped = { ...sent, start: sent.end, end: sent.start };
  const store = createStore<Item>({ getId, records: [swapped] });
  const [item] = laneItems(store, laneSetup(store).field, new Map(), times);
  const s = spanOf(swapped);
  assert.ok(s.end < s.start, 'the swapped record ends before it starts');
  assert.deepEqual(item!.times, { start: s.start / MINUTE, end: s.start / MINUTE + (s.allDay ? 1440 : 0), shape: 'point', dateOnly: s.allDay });
  assert.deepEqual(store.get('r0508'), swapped);
});
