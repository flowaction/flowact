import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Id } from '@flowact/data';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import { assignmentLanes, valueLanes, type LaneField } from '@flowact/timeline';
import { assignmentField, type Assignment, type Minute, type Predecessor } from '@flowact/scheduling';
import { bandItems, bandMove, itemBox, itemTimes, laneItems, laneLinks, placeLanes, stackRows, type Item, type ItemTimes, type LaneSize, type TimelineFields } from '../src/layout.ts';
import { readLinks } from '@flowact/timeline/internal';

const DAY = 1440;
const at = (iso: string): number => Date.parse(`${iso}Z`) / 60_000;

interface Rec {
  readonly id: string;
  readonly start?: string | null;
  readonly end?: string | null;
}
const dated: TimelineFields<Rec> = { start: keyField('start', isoDate), end: keyField('end', isoDate) };
const timed: TimelineFields<Rec> = { start: keyField('start', isoDateTime), end: keyField('end', isoDateTime) };
const shape = (t: ItemTimes | undefined) => t && { start: t.start, end: t.end, shape: t.shape, dateOnly: t.dateOnly };

test('item shapes: a span is a bar, date-only through its end day; equal exclusive ends are a milestone; one value is a point; no value is undated', () => {
  const day = itemTimes(dated, 'UTC');
  const time = itemTimes(timed, 'Asia/Tokyo');
  assert.deepEqual(shape(day({ id: 'a', start: '2026-03-02', end: '2026-03-04' })), { start: at('2026-03-02T00:00'), end: at('2026-03-05T00:00'), shape: 'bar', dateOnly: true });
  assert.deepEqual(shape(day({ id: 'a', start: '2026-03-02', end: '2026-03-02' })), { start: at('2026-03-02T00:00'), end: at('2026-03-03T00:00'), shape: 'bar', dateOnly: true }, 'same date-only day is a one-day bar');
  assert.deepEqual(shape(itemTimes({ ...dated, endInclusive: false }, 'UTC')({ id: 'a', start: '2026-03-02', end: '2026-03-02' }))?.shape, 'milestone', 'exclusive ends: the same date is length 0');
  assert.deepEqual(shape(time({ id: 'm', start: '2026-03-02T00:00:00Z', end: '2026-03-02T00:00:00Z' })), { start: at('2026-03-02T09:00'), end: at('2026-03-02T09:00'), shape: 'milestone', dateOnly: false }, 'read in the view zone');
  assert.deepEqual(shape(time({ id: 'b', start: '2026-03-02T00:00:00Z', end: '2026-03-02T01:30:00Z' }))?.shape, 'bar');
});

test('item shapes: one readable value is a point, a day when date-only, zero-length when timed (Scheduler times.ts cases)', () => {
  const day = itemTimes(dated, 'UTC');
  const time = itemTimes(timed, 'UTC');
  const point = (start: string, end: string, dateOnly: boolean) => ({ start: at(start), end: at(end), shape: 'point', dateOnly });
  assert.deepEqual(shape(day({ id: 'due', start: null, end: '2026-11-16' })), point('2026-11-16T00:00', '2026-11-17T00:00', true));
  assert.deepEqual(shape(day({ id: 'begins', start: '2026-11-17' })), point('2026-11-17T00:00', '2026-11-18T00:00', true));
  assert.deepEqual(shape(day({ id: 'bad-start', start: 'soon', end: '2026-11-18' })), point('2026-11-18T00:00', '2026-11-19T00:00', true));
  assert.deepEqual(shape(itemTimes({ ...dated, endInclusive: false }, 'UTC')({ id: 'due', end: '2026-11-16' })), point('2026-11-15T00:00', '2026-11-16T00:00', true));
  assert.deepEqual(shape(time({ id: 'due', end: '2026-11-16T09:30:00Z' })), point('2026-11-16T09:30', '2026-11-16T09:30', false));
  assert.deepEqual(shape(time({ id: 'begins', start: '2026-11-17T14:00:00Z', end: '' })), point('2026-11-17T14:00', '2026-11-17T14:00', false));
  assert.deepEqual(shape(itemTimes({ start: keyField('start', isoDate) }, 'UTC')({ id: 'a', start: '2026-11-17', end: '2026-11-20' }))?.shape, 'point', 'fields without an end');
  assert.equal(day({ id: 'none', start: null, end: null }), undefined);
  assert.equal(day({ id: 'unreadable', start: 'soon', end: 'later' }), undefined);
});

test('an end before the start draws a point at the start', () => {
  assert.deepEqual(shape(itemTimes(timed, 'UTC')({ id: 'x', start: '2026-03-05T10:00:00Z', end: '2026-03-04T10:00:00Z' })), { start: at('2026-03-05T10:00'), end: at('2026-03-05T10:00'), shape: 'point', dateOnly: false });
});

interface Task {
  readonly id: string;
  readonly start: string;
  readonly end: string;
  readonly who?: readonly Assignment[];
  readonly status?: string;
}
const taskFields: TimelineFields<Task> = { start: keyField('start', isoDate), end: keyField('end', isoDate) };

test('laneItems: one item per known lane, unknown keys dropped, the "none" lane for empty values and unknown keys only, undated records left out', () => {
  const store = createStore<Task>({
    getId: (t) => t.id,
    records: [
      { id: 'two', start: '2026-03-02', end: '2026-03-03', who: [{ resource: 'p1' }, { resource: 'p0' }, { resource: 'p1' }] },
      { id: 'stranger', start: '2026-03-02', end: '2026-03-03', who: [{ resource: 'nobody' }] },
      { id: 'mixed', start: '2026-03-02', end: '2026-03-03', who: [{ resource: 'nobody' }, { resource: 'p0' }] },
      { id: 'empty', start: '2026-03-02', end: '2026-03-03' },
      { id: 'undated', start: '', end: '' },
    ],
  });
  const index = new Map<Id, number>([['p0', 1], ['p1', 2]]);
  const items = laneItems(store, assignmentLanes(assignmentField<Task>('who')), index, itemTimes(taskFields, 'UTC'));
  assert.deepEqual(items.map((i) => [i.id, i.lane]), [['two', 2], ['two', 1], ['stranger', 0], ['mixed', 1], ['empty', 0]]);
  assert.equal(items[0]!.record, items[1]!.record, 'both items of "two" carry the one record');
  const byStatus = laneItems(store, valueLanes<Task, Id>('status'), new Map(), itemTimes(taskFields, 'UTC'));
  assert.deepEqual(byStatus.map((i) => i.lane), [0, 0, 0, 0]);
});

const item = (id: string, lane: number, start: number, end: number, shape: ItemTimes['shape'] = 'bar'): Item<null> => ({ id, record: null, lane, times: { start: start as Minute, end: end as Minute, shape, dateOnly: false } });
const size: LaneSize = { itemHeight: 22, gap: 1, padding: 5, minHeight: 50 };
const place = (items: readonly Item<null>[], lanes: number, o: { start: number; end: number; maxStack?: number; minWidth?: number; size?: LaneSize }) =>
  placeLanes(items, stackRows(items, (t) => t, o.minWidth ?? 1), lanes, { start: o.start as Minute, end: o.end as Minute, x: (t) => t - o.start, minWidth: o.minWidth ?? 1, maxStack: o.maxStack ?? 100, size: o.size ?? size });

test('each lane is as high as its own rows, never stretched by other lanes', () => {
  const lanes = [[[0, 10]], [[0, 10], [5, 15]], [[0, 10], [5, 15], [8, 20]], []];
  const items = lanes.flatMap((spans, lane) => spans.map(([s, e], k) => item(`${lane}.${k}`, lane, s!, e!)));
  assert.deepEqual(place(items, 4, { start: 0, end: 100 }).map((l) => l.height), [50, 50, 73, 50]);
  const v2 = [[[0, 10], [5, 15], [8, 20]], [[0, 10]], [[30, 40]], []].flatMap((spans, lane) => spans.map(([s, e], k) => item(`${lane}.${k}`, lane, s!, e!)));
  assert.deepEqual(place(v2, 4, { start: 0, end: 100 }).map((l) => l.height), [73, 50, 50, 50]);
});

test('rows come from the unclipped drawn spans; a short item widened to minWidth takes its own row', () => {
  const clipped = [item('a', 0, -100, 50), item('b', 0, -50, 60)];
  const [lane] = place(clipped, 1, { start: 0, end: 100 });
  assert.deepEqual(lane!.items.map((p) => [p.item.id, p.row, p.x, p.width]), [['a', 0, 0, 50], ['b', 1, 0, 60]]);
  const short = [item('a', 0, 0, 10), item('b', 0, 10, 20)];
  assert.deepEqual(place(short, 1, { start: 0, end: 100, minWidth: 15 })[0]!.items.map((p) => p.row), [0, 1]);
  assert.deepEqual(place(short, 1, { start: 0, end: 100, minWidth: 10 })[0]!.items.map((p) => p.row), [0, 0]);
});

test('rows past maxStack become one "+K" per overlapping group and one more row; lane height counts only rows the shown range uses', () => {
  const items = [item('a', 0, 0, 30), item('b', 0, 5, 30), item('c', 0, 10, 30), item('d', 0, 12, 40), item('e', 0, 60, 70), item('f', 0, 60, 70), item('g', 0, 61, 62)];
  const [lane] = place(items, 1, { start: 0, end: 100, maxStack: 2 });
  assert.deepEqual(lane!.items.map((p) => p.item.id), ['a', 'b', 'e', 'f']);
  assert.deepEqual(lane!.more.map((m) => [m.x, m.width, m.top, m.items.map((i) => i.id)]), [[10, 30, 2.5 + 2 * 23, ['c', 'd']], [61, 1, 2.5 + 2 * 23, ['g']]]);
  assert.equal(lane!.rows, 3);
  assert.equal(lane!.height, 3 * 22 + 2 * 1 + 5);
  const [later] = place(items, 1, { start: 50, end: 100, maxStack: 10 });
  assert.deepEqual([later!.rows, later!.height], [3, 73], 'e, f, g use rows 0..2');
  const [empty] = place(items, 1, { start: 200, end: 300 });
  assert.deepEqual([empty!.rows, empty!.height, empty!.items.length], [0, 50, 0]);
});

test('a zero-length item is in the range from its start to just before the end; drawn at least minWidth wide inside the axis', () => {
  const items = [item('first', 0, 0, 0, 'milestone'), item('last', 0, 99, 99, 'milestone'), item('end', 0, 100, 100, 'milestone'), item('before', 0, -1, -1, 'point')];
  const [lane] = place(items, 1, { start: 0, end: 100, minWidth: 12 });
  assert.deepEqual(lane!.items.map((p) => [p.item.id, p.x, p.width]), [['first', 0, 12], ['last', 88, 12]]);
});

/** Same-row drawn spans in one lane, from the item times: overlapping at px per minute `ppm` with `minWidth`. */
const overlaps = (a: ItemTimes, b: ItemTimes, ppm: number, minWidth: number) => {
  const span = (t: ItemTimes) => [t.start * ppm, Math.max(t.end * ppm, t.start * ppm + minWidth)] as const;
  const [as, ae] = span(a);
  const [bs, be] = span(b);
  return as < be && bs < ae;
};

test('random items: each (record, lane) pair in range is drawn or in a "+K" exactly once, rows never overlap, rows are the same in every window', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
  const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
  for (let k = 0; k < 300; k++) {
    const lanes = int(1, 5);
    const ppm = [0.05, 0.5, 2][k % 3]!;
    const minWidth = int(1, 20);
    const maxStack = int(1, 4);
    const items: Item<null>[] = [];
    const records = int(0, 40);
    for (let r = 0; r < records; r++) {
      const s = int(0, 3000);
      const e = random() < 0.15 ? s : s + int(1, 600);
      for (const lane of new Set(Array.from({ length: int(1, 2) }, () => int(0, lanes - 1)))) items.push(item(`r${r}`, lane, s, e, e === s ? 'milestone' : 'bar'));
    }
    const rows = stackRows(items, (t) => t * ppm, minWidth);
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (items[i]!.lane !== items[j]!.lane || rows[i] !== rows[j]) continue;
        assert.ok(!overlaps(items[i]!.times, items[j]!.times, ppm, minWidth), `case ${k}: ${items[i]!.id} and ${items[j]!.id} share row ${rows[i]}`);
      }
    }
    const seen = new Map<string, number>();
    for (const [start, end] of [[0, 1500], [700, 2200], [1500, 3600]] as const) {
      const out = placeLanes(items, rows, lanes, { start: start as Minute, end: end as Minute, x: (t) => (t - start) * ppm, minWidth, maxStack, size });
      const shown = out.flatMap((lane, l) => [...lane.items.map((p) => ({ key: `${p.item.id}/${l}`, row: p.row })), ...lane.more.flatMap((m) => m.items.map((i) => ({ key: `${i.id}/${l}`, row: -1 })))]);
      const want = items.filter((i) => i.times.start < end && (i.times.end > start || i.times.start >= start)).map((i) => `${i.id}/${i.lane}`);
      assert.deepEqual(shown.map((s) => s.key).sort(), want.sort(), `case ${k} window ${start}`);
      for (const s of shown) {
        if (s.row < 0) continue;
        assert.ok(s.row < maxStack);
        assert.equal(seen.get(s.key) ?? s.row, s.row, `case ${k}: ${s.key} row moved with the window`);
        seen.set(s.key, s.row);
      }
    }
  }
});

interface Period {
  readonly id: string;
  readonly start?: string;
  readonly end?: string;
}

test('bands: a period reads like an item, its date-only end the last day it covers; one readable end or an end before the start is no band', () => {
  const periods = createStore<Period>({
    getId: (p) => p.id,
    records: [
      { id: 'first', start: '2026-03-02', end: '2026-03-13' },
      { id: 'one-day', start: '2026-03-16', end: '2026-03-16' },
      { id: 'no-end', start: '2026-03-02' },
      { id: 'no-start', end: '2026-03-13' },
      { id: 'unreadable', start: 'soon', end: '2026-03-13' },
      { id: 'backwards', start: '2026-03-13', end: '2026-03-02' },
    ],
  });
  const bands = bandItems(periods, keyField('start', isoDate), keyField('end', isoDate), 'UTC');
  assert.deepEqual(bands.map((b) => [b.id, b.lane, b.times.start, b.times.end, b.times.dateOnly]), [
    ['first', 0, at('2026-03-02T00:00'), at('2026-03-14T00:00'), true],
    ['one-day', 0, at('2026-03-16T00:00'), at('2026-03-17T00:00'), true],
  ]);
  assert.equal(bands[0]!.record, periods.get('first'));
  const timed = bandItems(createStore<Period>({ getId: (p) => p.id, records: [{ id: 't', start: '2026-03-02T00:00:00Z', end: '2026-03-02T06:00:00Z' }] }), keyField('start', isoDateTime), keyField('end', isoDateTime), 'Asia/Tokyo');
  assert.deepEqual(timed.map((b) => [b.times.start, b.times.end]), [[at('2026-03-02T09:00'), at('2026-03-02T15:00')]], 'a timed end is exclusive, read in the view zone');
});

test('bands: overlapping bands stack into rows, never past into a "+K"; a band row is as high as the rows its range uses', () => {
  const bands = [item('a', 0, 0, 30), item('b', 0, 10, 40), item('c', 0, 20, 50), item('d', 0, 25, 60), item('e', 0, 40, 70)];
  const [band] = place(bands, 1, { start: 0, end: 100, maxStack: Infinity });
  assert.deepEqual(band!.items.map((p) => [p.item.id, p.row]), [['a', 0], ['b', 1], ['c', 2], ['d', 3], ['e', 0]]);
  assert.deepEqual([band!.more.length, band!.rows, band!.height], [0, 4, 4 * 22 + 3 * 1 + 5]);
});

test('band move: from the one drawn period the record is in, or added from none; the record itself when already in; refused in two or more drawn periods or when the field refuses', () => {
  interface Mem {
    readonly id: string;
    readonly title: string;
    readonly in: readonly Id[];
  }
  const member: LaneField<Mem, Id> = {
    read: (r) => r.in,
    move: (r, from, to) => (to === 'closed' ? undefined : { ...r, in: [...r.in.filter((k) => k !== from), ...(to === null ? [] : [to])] }),
  };
  const drawn = new Set<Id>(['p1', 'p2', 'p3', 'closed']);
  const rec = (...keys: Id[]): Mem => ({ id: 'a', title: 'A', in: keys });
  assert.deepEqual(bandMove(rec('p1'), member, drawn, 'p2'), rec('p2'), 'moved from its one period');
  assert.deepEqual(bandMove(rec(), member, drawn, 'p2'), rec('p2'), 'added from none');
  assert.deepEqual(bandMove(rec('undrawn', 'p1'), member, drawn, 'p2'), rec('undrawn', 'p2'), 'a period with no band is not a from and stays');
  const already = rec('p1', 'p3');
  assert.equal(bandMove(already, member, drawn, 'p3'), already, 'already in it: the same record, no write');
  assert.equal(bandMove(rec('p1', 'p3'), member, drawn, 'p2'), undefined, 'in two drawn periods: refused');
  assert.equal(bandMove(rec('p1'), member, drawn, 'closed'), undefined, 'the field refuses');
  assert.equal(bandMove(rec('p1'), { read: member.read }, drawn, 'p2'), undefined, 'a field without move refuses');
});

test('links: every predecessor in the store, FS by default, id `${target}:${index}`; one not in the store has none; a key or an accessor', () => {
  interface Dep {
    readonly id: string;
    readonly preds?: readonly Predecessor[];
  }
  const records = createStore<Dep>({
    getId: (r) => r.id,
    records: [{ id: 'a' }, { id: 'b', preds: [{ source: 'a' }, { source: 'gone' }, { source: 'a', type: 'SS', lag: 60 }] }, { id: 'c', preds: [] }],
  });
  const want = [
    { id: 'b:0', source: 'a', target: 'b', type: 'FS' },
    { id: 'b:2', source: 'a', target: 'b', type: 'SS' },
  ];
  assert.deepEqual(readLinks(records, 'preds'), want);
  assert.deepEqual(readLinks(records, (r) => r.preds), want);
});

test('link lines: between the first drawn boxes in lane order, routed from the source end to the target start for FS; none when an end has no box', () => {
  const lanes = place([item('a', 0, 0, 10), item('b', 1, 20, 30), item('b', 2, 40, 50), item('c', 2, 0, 10)], 3, { start: 0, end: 100 });
  const top = (lane: number) => lane * 100;
  const links = [
    { id: 'b:0', source: 'a', target: 'b', type: 'FS' as const },
    { id: 'c:0', source: 'gone', target: 'c', type: 'FS' as const },
  ];
  const [line, ...rest] = laneLinks(links, lanes, top, size);
  assert.deepEqual(rest, [], 'an end with no box draws nothing');
  const mid = (lane: number) => top(lane) + size.padding / 2 + size.itemHeight / 2;
  assert.deepEqual([line!.points.slice(0, 2), line!.points.slice(-2)], [[10, mid(0)], [20, mid(1)]], 'from the end of a to the start of b in its first lane');
  assert.deepEqual([line!.left, line!.right, line!.top, line!.bottom], [10, 20, mid(0), mid(1)]);
});

test('link lines keep their run across rows off boxes: one free column in the span, else at most two steps toward the target, else as routed', () => {
  const top = (lane: number) => lane * 50;
  const links = [{ id: 'b:0', source: 'a', target: 'b', type: 'FS' as const }];
  const route = (blockers: readonly Item<null>[]) => laneLinks(links, place([item('a', 0, 0, 40), ...blockers, item('b', 3, 140, 160)], 4, { start: 0, end: 300 }), top, size)[0]!.points;
  // Box middles at lane top + 13.5; lane 0 ends at 50.5 and lane 3 starts at 149.5 (the lane lines).
  assert.deepEqual(route([item('x', 1, 40, 100)]), [40, 13.5, 50, 13.5, 50, 50.5, 110, 50.5, 110, 149.5, 130, 149.5, 130, 163.5, 140, 163.5], 'a stub from the box edge in the free column');
  assert.deepEqual(route([item('x', 1, 40, 80), item('y', 1, 115, 200), item('z', 2, 0, 110)]), [40, 13.5, 50, 13.5, 50, 50.5, 90, 50.5, 90, 99.5, 120, 99.5, 120, 149.5, 130, 149.5, 130, 163.5, 140, 163.5], 'steps along the gaps above the rows that block it');
  assert.deepEqual(route([item('x', 1, 0, 200)]), [40, 13.5, 50, 13.5, 50, 149.5, 130, 149.5, 130, 163.5, 140, 163.5], 'no free x in the span: the route stays');
});

test('rtl: each box and "+K" is the ltr one mirrored in the range width, in time order, with the same rows', () => {
  const items = [item('a', 0, 0, 30), item('b', 0, 5, 30), item('c', 0, 10, 30), item('d', 0, 12, 40), item('first', 1, 0, 0, 'milestone'), item('clip', 1, 85, 130)];
  const o = { start: 0 as Minute, end: 100 as Minute, x: (t: number) => t, minWidth: 12, maxStack: 2, size };
  const rows = stackRows(items, o.x, o.minWidth);
  const ltr = placeLanes(items, rows, 2, o);
  const rtl = placeLanes(items, rows, 2, { ...o, direction: 'rtl' });
  const mirror = <B extends { x: number; width: number }>(b: B): B => ({ ...b, x: 100 - b.x - b.width });
  assert.deepEqual(rtl, ltr.map((l) => ({ ...l, items: l.items.map(mirror), more: l.more.map(mirror) })));
  assert.deepEqual(rtl[1]!.items.map((p) => [p.item.id, p.x, p.width]), [['first', 88, 12], ['clip', 0, 15]], 'a milestone at the range start sits at the right edge');
  assert.deepEqual(itemBox({ start: 0 as Minute, end: 0 as Minute }, { ...o, direction: 'rtl' }), { x: 88, width: 12 }, 'the drop box is placed as a box');
});

test('rtl link lines: the ltr route mirrored, so FS leaves the source end on its left side', () => {
  const items = [item('a', 0, 0, 10), item('b', 1, 20, 30)];
  const o = { start: 0 as Minute, end: 100 as Minute, x: (t: number) => t, minWidth: 1, maxStack: 9, size };
  const rows = stackRows(items, o.x, 1);
  const links = [{ id: 'b:0', source: 'a', target: 'b', type: 'FS' as const }];
  const top = (lane: number) => lane * 100;
  const [ltr] = laneLinks(links, placeLanes(items, rows, 2, o), top, size);
  const [rtl] = laneLinks(links, placeLanes(items, rows, 2, { ...o, direction: 'rtl' }), top, size, 100);
  assert.deepEqual(rtl!.points, ltr!.points.map((v, k) => (k % 2 === 0 ? 100 - v : v)));
  assert.deepEqual([rtl!.points[0], rtl!.points.at(-2), rtl!.left, rtl!.right], [90, 80, 100 - ltr!.right, 100 - ltr!.left]);
});
