import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WallTime } from '@flowact/recurrence';
import { resourceRows, type Occurrence } from '@flowact/scheduler';
import { HOUR, MINUTE, int, prng } from './helpers.ts';

const occ = (id: string, start: number, end: number): Occurrence => ({ id, start: start as WallTime, end: end as WallTime, allDay: false });
/** One px per minute from 0, so spans read as minutes. */
const x = (t: number) => t / MINUTE;

test('resourceRows draws an event in every row it is in, stacks overlaps into lanes, and puts lanes past maxLanes in "+K" clusters', () => {
  const occs = [occ('a', 0, 60 * MINUTE), occ('b', 30 * MINUTE, 90 * MINUTE), occ('c', 40 * MINUTE, 50 * MINUTE), occ('d', 60 * MINUTE, 120 * MINUTE), occ('e', 200 * MINUTE, 200 * MINUTE)];
  const rowsOf = (o: Occurrence) => (o.id === 'a' ? [0, 2] : o.id === 'e' ? [] : [0]);
  const rows = resourceRows(occs, { rows: 3, rowsOf, x, width: 1440, minWidth: 10, maxLanes: 2 });
  const shown = rows.map((r) => r.items.map((i) => `${i.occurrence.id}:${i.lane}@${i.x}+${i.width}`));
  assert.deepEqual(shown, [['a:0@0+60', 'b:1@30+60', 'd:0@60+60'], [], ['a:0@0+60']]);
  assert.deepEqual(rows[0]!.more, [{ x: 40, width: 10, items: [occs[2]] }]);
  assert.equal(rows[0]!.lanes, 3);
  assert.deepEqual([rows[1]!.lanes, rows[2]!.lanes], [0, 1]);
});

test('resourceRows clips spans to the axis and widens short ones to minWidth', () => {
  const [row] = resourceRows([occ('early', -60 * MINUTE, 30 * MINUTE), occ('late', 1430 * MINUTE, 1500 * MINUTE), occ('point', 600 * MINUTE, 600 * MINUTE)], {
    rows: 1,
    rowsOf: () => [0],
    x,
    width: 1440,
    minWidth: 12,
    maxLanes: 3,
  });
  assert.deepEqual(
    row!.items.map((i) => [i.occurrence.id, i.x, i.width]),
    [
      ['early', 0, 30],
      ['point', 600, 12],
      ['late', 1428, 12],
    ],
  );
});

/** Whether the axis `[0, 1440)` holds any of `o`; an event outside it has no bar, only the buffer strips it reaches in with. */
const onAxis = (o: Occurrence): boolean => x(o.start) < 1440 && (x(o.end) > 0 || (o.start === o.end && o.start >= 0));

test('random rows: every (event, row) pair on the axis is drawn once or held by one "+K"; drawn bars in a lane and "+K" clusters never overlap (seed 7)', () => {
  const rand = prng(7);
  for (let k = 0; k < 300; k++) {
    const n = int(rand, 0, 80);
    const rowCount = int(rand, 1, 6);
    const occs = Array.from({ length: n }, (_, i) => {
      const s = int(rand, -120, 1500) * MINUTE;
      return occ(`o${i}`, s, s + int(rand, 0, 8) * 15 * MINUTE);
    }).sort((a, b) => a.start - b.start || b.end - a.end);
    const assigned = new Map(occs.map((o) => [o.id, [...new Set(Array.from({ length: int(rand, 0, 3) }, () => int(rand, 0, rowCount - 1)))]]));
    const maxLanes = int(rand, 1, 4);
    const rows = resourceRows(occs, { rows: rowCount, rowsOf: (o) => assigned.get(o.id)!, x, width: 1440, minWidth: 8, maxLanes });
    rows.forEach((row, r) => {
      const expected = occs.filter((o) => assigned.get(o.id)!.includes(r) && onAxis(o)).map((o) => o.id).sort();
      const got = [...row.items.map((i) => i.occurrence.id), ...row.more.flatMap((m) => m.items.map((o) => o.id))].sort();
      assert.deepEqual(got, expected, `case ${k} row ${r}`);
      for (const a of row.items) {
        assert.ok(a.lane < maxLanes && a.x >= 0 && a.x + a.width <= 1440 && a.width >= 8, `case ${k}: ${a.occurrence.id} geometry`);
        for (const b of row.items) if (a !== b && a.lane === b.lane) assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x, `case ${k}: ${a.occurrence.id} and ${b.occurrence.id} overlap in lane ${a.lane}`);
      }
      for (let i = 1; i < row.more.length; i++) assert.ok(row.more[i - 1]!.x + row.more[i - 1]!.width <= row.more[i]!.x, `case ${k}: "+K" clusters overlap`);
      assert.equal(row.items.length > 0 || row.more.length > 0, row.lanes > 0);
    });
  }
});

test('an hour-long event at 9:00 sits at 9 hours of a 40 px per hour axis', () => {
  const day = 20_000 * 24 * HOUR;
  const [row] = resourceRows([occ('a', day + 9 * HOUR, day + 10 * HOUR)], { rows: 1, rowsOf: () => [0], x: (t) => ((t - day) / HOUR) * 40, width: 960, minWidth: 12, maxLanes: 3 });
  assert.deepEqual(row!.items.map((i) => [i.x, i.width, i.lane]), [[360, 40, 0]]);
});

test('fill draws each event over the whole cells it touches: midnight ends, points, spans over the edge, and lanes by day', () => {
  const day = 24 * HOUR;
  const rows = (occs: Occurrence[]) => resourceRows(occs, { rows: 1, rowsOf: () => [0], x: (t) => (t / day) * 100, width: 300, minWidth: 12, maxLanes: 3, fill: day })[0]!;
  const box = (occs: Occurrence[]) => rows(occs).items.map((i) => [i.occurrence.id, i.x, i.width, i.lane]);
  assert.deepEqual(box([occ('hours', 9 * HOUR, 17 * HOUR), occ('evening', 18 * HOUR, day), occ('night', day + 22 * HOUR, 2 * day + HOUR)]), [['hours', 0, 100, 0], ['evening', 0, 100, 1], ['night', 100, 200, 0]]);
  assert.deepEqual(box([occ('point', day, day), occ('over', 2 * day + HOUR, 5 * day)]), [['point', 100, 100, 0], ['over', 200, 100, 0]]);
  assert.deepEqual(box([occ('before', -5 * HOUR, 0)]), [], 'one that ended at the first midnight is not in the range');
});
