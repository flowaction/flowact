import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import { minuteFromCivil, type Minute } from '@flowact/scheduling';
import { fixedAxis, measuredAxis } from '@flowact/virtual';
import { barsInView, indexItems, scaleWidth, timeScale, xOf, ZOOM_LEVELS, type ItemAccess } from '@flowact/timeline';
import { int, rng } from './rng.ts';

/** A user record shape the timeline knows nothing about. */
interface Booking {
  readonly key: string;
  readonly from: number;
  readonly to: number;
  readonly lane: number;
}

const access: ItemAccess<Booking, string> = {
  id: (b) => b.key,
  start: (b) => b.from as Minute,
  end: (b) => b.to as Minute,
  row: (b) => b.lane,
};

const origin = minuteFromCivil({ year: 2026, month: 1, day: 1 });

function randomItems(r: () => number, n: number, rows: number, days: number): Booking[] {
  return Array.from({ length: n }, (_, i) => {
    const from = origin + int(r, -2 * 1440, days * 1440);
    const milestone = r() < 0.1;
    return { key: `b${i}`, from, to: milestone ? from : from + int(r, 1, 20 * 1440), lane: r() < 0.03 ? -1 : int(r, 0, rows - 1) };
  });
}

test('the frame holds exactly the items in the visible rows whose bar meets the x window (oracle: brute force)', () => {
  const r = rng(11);
  for (let k = 0; k < 1000; k++) {
    const rows = int(r, 1, 40);
    const items = randomItems(r, int(r, 0, 300), rows, 120);
    const zoom = ZOOM_LEVELS[int(r, 0, ZOOM_LEVELS.length - 1)]!;
    const scale = timeScale({ start: origin, end: (origin + 120 * 1440) as Minute, zoom });
    const axis = k % 2 ? fixedAxis(rows, 32) : measuredAxis(Array.from({ length: rows }, () => int(r, 20, 90)));
    const index = indexItems(items, access);
    const w = scaleWidth(scale);
    // Every other case puts the window edges within two minutes of item edges, where off-by-one-minute bugs live.
    const near = (t: number) => xOf(scale, t as Minute) + (r() - 0.5) * 4 * scale.pxPerMinute;
    const pick = () => items[int(r, 0, items.length - 1)];
    const a = k % 2 ? pick() : undefined;
    const b = k % 2 ? pick() : undefined;
    const left = a ? near(a.to) : r() * w * 1.2 - w * 0.1;
    const right = b && near(b.from) > left ? near(b.from) : left + r() * 2500;
    const viewport = { rows: { start: int(r, -2, rows), end: int(r, 0, rows + 3) }, left, right };
    const got = barsInView(index, scale, axis, viewport);
    const expected = items.filter((b) => {
      if (b.lane < Math.max(viewport.rows.start, 0) || b.lane >= Math.min(viewport.rows.end, rows)) return false;
      const x0 = xOf(scale, b.from as Minute);
      const x1 = xOf(scale, b.to as Minute);
      return b.from === b.to ? viewport.left <= x0 && x0 <= viewport.right : x0 < viewport.right && x1 > viewport.left;
    });
    const key = (b: { row: number; id: string }) => `${b.row}:${b.id}`;
    assert.deepEqual(got.map(key).sort(), expected.map((b) => key({ row: b.lane, id: b.key })).sort(), `seed 11 case ${k}`);
    for (const bar of got) {
      const rowTop = axis.kind === 'fixed' ? bar.row * axis.size : axis.offsets[bar.row]!;
      assert.equal(bar.y, rowTop);
      assert.equal(bar.x, xOf(scale, access.start(bar.item)));
    }
  }
});

test('frame cost: 10,000 items, 2,000 px window', () => {
  const r = rng(12);
  const scale = timeScale({ start: origin, end: (origin + 400 * 1440) as Minute, zoom: ZOOM_LEVELS[1]! });
  const cases = [
    { name: 'gantt, one bar per row, 10,000 rows, 30 rows visible', rows: 10_000, visible: 30 },
    { name: 'resource timeline, 50 rows, all visible', rows: 50, visible: 50 },
  ];
  for (const c of cases) {
    const items = randomItems(r, 10_000, c.rows, 365).map((b, i) => (c.rows === 10_000 ? { ...b, lane: i } : b));
    const index = indexItems(items, access);
    const axis = fixedAxis(c.rows, 32);
    const runs = 500;
    let found = 0;
    for (let i = 0; i < 50; i++) found += barsInView(index, scale, axis, { rows: { start: 0, end: c.visible }, left: 0, right: 2000 }).length;
    const t0 = performance.now();
    for (let i = 0; i < runs; i++) {
      const first = int(r, 0, c.rows - c.visible);
      const left = r() * (scaleWidth(scale) - 2000);
      found += barsInView(index, scale, axis, { rows: { start: first, end: first + c.visible }, left, right: left + 2000 }).length;
    }
    const perFrame = (performance.now() - t0) / runs;
    console.log(`frame ${c.name}: ${perFrame.toFixed(4)} ms per frame, ${(found / (runs + 50)).toFixed(0)} bars per frame`);
    // At most about 0.06 ms idle. The bound catches only an order-of-magnitude regression under any load.
    timing.ok(perFrame < 5, `${c.name}: ${perFrame} ms`);
  }
});

test('an item ending before it starts is rejected at index time', () => {
  assert.throws(() => indexItems([{ key: 'x', from: 10, to: 5, lane: 0 }], access), /ends before it starts/);
});
