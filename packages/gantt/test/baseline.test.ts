import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createStore, type Id } from '@flowact/data';
import { epochDayOf, minuteFromCivil, WorkCalendar, type DayHours, type Minute, type TaskKind } from '@flowact/scheduling';
import { isoDateTime, keyField } from '@flowact/time';
import { baselineBarHeight, baselineColumn, baselineHeight, baselineLimit, baselineReader, baselineTop, type GanttBaseline, type TaskBaseline } from '../src/baseline.ts';
import { taskReader, type GanttFields } from '../src/tasks.ts';

const hours: DayHours = [[480, 720], [780, 1020]];
/** Monday 2026-11-02 08:00. */
const mon = minuteFromCivil({ year: 2026, month: 11, day: 2, hour: 8 });
const office = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []] });
const open: DayHours = [[0, 1440]];
const allDay = new WorkCalendar({ week: [open, open, open, open, open, open, open] });
const calendars = new Map([['all-day', allDay]]);
const DAY = 1440;

interface Rec {
  id: string;
  kind?: TaskKind;
  parent?: string;
  calendar?: string;
  start?: number;
  end?: number;
  baseStart?: number;
  baseEnd?: number;
  plans?: readonly TaskBaseline[];
}

const fields: GanttFields<Rec> = { start: 'start', end: 'end', kind: 'kind', parent: 'parent', calendar: 'calendar', baselineStart: 'baseStart', baselineEnd: 'baseEnd', baselines: 'plans' };
const zone = 'UTC';
const read = baselineReader(taskReader(fields, office, calendars, zone), zone);
const at = (day: number, hour = 8): Minute => (mon + day * DAY + (hour - 8) * 60) as Minute;

describe('baselineReader', () => {
  const plan = (key: Id, from: number, to: number): TaskBaseline => ({ key, start: at(from), end: at(to) });

  test('a baseline without a key is the date pair, and with a key an entry of the list', () => {
    const r: Rec = { id: 't', baseStart: at(0), baseEnd: at(2), plans: [plan(1, 1, 3), plan(2, 4, 6)] };
    assert.deepEqual(read(r, {}), { start: at(0), end: at(2) });
    assert.deepEqual(read(r, { key: 1 }), { start: at(1), end: at(3) });
    assert.deepEqual(read(r, { key: 2, name: 'Plan 2' }), { start: at(4), end: at(6) });
  });

  test('a key no entry has, a record with no list, and a task with one date of the pair give nothing', () => {
    assert.equal(read({ id: 't', plans: [plan(1, 0, 2)] }, { key: 9 }), undefined);
    assert.equal(read({ id: 't', baseStart: at(0), baseEnd: at(2) }, { key: 1 }), undefined);
    assert.equal(read({ id: 't', baseStart: at(0) }, {}), undefined);
    assert.equal(read({ id: 't', baseEnd: at(2) }, {}), undefined);
  });

  test('an entry that ends before it starts, or holds one date, or no whole minute, is left out', () => {
    const bad = [
      { key: 'backwards', start: at(4), end: at(1) },
      { key: 'half', start: at(1) },
      { key: 'fraction', start: at(1) + 0.5, end: at(3) },
      { key: 'text', start: '2026-11-02', end: '2026-11-04' },
    ] as unknown as readonly TaskBaseline[];
    for (const b of bad) assert.equal(read({ id: 't', plans: bad }, { key: b.key }), undefined, String(b.key));
  });

  test('an entry of length 0 is kept, as a milestone baseline', () => {
    assert.deepEqual(read({ id: 't', plans: [plan(1, 2, 2)] }, { key: 1 }), { start: at(2), end: at(2) });
  });

  test('two entries with one key read as the first one that holds dates', () => {
    const r: Rec = { id: 't', plans: [plan(1, 1, 3), plan(1, 5, 7)] };
    assert.deepEqual(read(r, { key: 1 }), { start: at(1), end: at(3) });
    const first: Rec = { id: 't', plans: [{ key: 1, start: at(4), end: at(1) }, plan(1, 5, 7)] };
    assert.deepEqual(read(first, { key: 1 }), { start: at(5), end: at(7) }, 'the entry left out is skipped, not the whole key');
  });

  test('the pair is read as it always was, dates that run backwards included', () => {
    assert.deepEqual(read({ id: 't', baseStart: at(4), baseEnd: at(1) }, {}), { start: at(4), end: at(1) });
  });

  test('a list read by a function gets the zone, and one read through a RecordField works too', () => {
    const zones: string[] = [];
    const byFn = baselineReader(taskReader({ ...fields, baselines: (r: Rec, z: string) => (zones.push(z), r.plans) }, office, calendars, zone), zone);
    assert.deepEqual(byFn({ id: 't', plans: [plan(1, 1, 3)] }, { key: 1 }), { start: at(1), end: at(3) });
    assert.deepEqual(zones, [zone]);
    const byField = baselineReader(taskReader({ ...fields, baselines: { read: (r: Rec) => r.plans, write: (r: Rec, plans: readonly TaskBaseline[]) => ({ ...r, plans }) } }, office, calendars, zone), zone);
    assert.deepEqual(byField({ id: 't', plans: [plan(1, 1, 3)] }, { key: 1 }), { start: at(1), end: at(3) });
  });

  test('a Gantt with no baselines field reads nothing but the pair', () => {
    const bare = baselineReader<Rec>(taskReader<Rec>({ start: 'start', end: 'end' }, office), zone);
    assert.equal(bare({ id: 't', baseStart: at(0), baseEnd: at(2), plans: [plan(1, 1, 3)] }, {}), undefined);
    assert.equal(bare({ id: 't', plans: [plan(1, 1, 3)] }, { key: 1 }), undefined);
  });

  test('a time field reads the pair in the zone it is given', () => {
    const iso = baselineReader(taskReader({ baselineStart: keyField<{ b?: string }>('b', isoDateTime), baselineEnd: keyField<{ b?: string }>('e', isoDateTime) } as GanttFields<{ b?: string; e?: string }>, office, undefined, 'Asia/Seoul'), 'Asia/Seoul');
    const dates = iso({ b: '2026-11-02T08:00:00+09:00', e: '2026-11-04T17:00:00+09:00' } as { b?: string }, {});
    assert.deepEqual(dates, { start: at(0), end: at(2, 17) });
  });
});

describe('baseline geometry', () => {
  test('a 32 px row holds four baselines, a 40 px row six, a 70 px row eleven, and a tiny row one', () => {
    assert.equal(baselineLimit(32), 4);
    assert.equal(baselineLimit(40), 6);
    assert.equal(baselineLimit(70), 11);
    assert.equal(baselineLimit(8), 1);
  });

  // The table of the design's baseline behaviour section: one baseline keeps the bar and the bar top it has today.
  test('one to four baselines in a 32 px row take the heights and tops of the design table', () => {
    const table = [
      { count: 1, bar: 16, height: 4, tops: [25] },
      { count: 2, bar: 16, height: 3, tops: [25, 29] },
      { count: 3, bar: 14, height: 2, tops: [24, 27, 30] },
      { count: 4, bar: 8, height: 2, tops: [21, 24, 27, 30] },
    ];
    for (const row of table) {
      const bar = baselineBarHeight(32, row.count);
      const height = baselineHeight(row.count);
      const barTop = Math.round((32 - bar) / 2);
      assert.equal(bar, row.bar, `bar height of ${row.count}`);
      assert.equal(height, row.height, `baseline height of ${row.count}`);
      assert.deepEqual(
        row.tops.map((_, i) => baselineTop(barTop, bar, height, i)),
        row.tops,
        `tops of ${row.count}`,
      );
      assert.ok(row.tops.at(-1)! + height <= 32, `${row.count} baselines stay in the row`);
    }
  });

  test('the bars of a compact 24 px row shrink so the baselines still fit', () => {
    for (const count of [1, 2, 3]) {
      const bar = baselineBarHeight(24, count);
      const height = baselineHeight(count);
      const barTop = Math.round((24 - bar) / 2);
      assert.ok(bar >= 4, `bar of ${count} is drawable`);
      assert.ok(baselineTop(barTop, bar, height, count - 1) + height <= 24, `${count} baselines stay in a 24 px row`);
    }
  });

  test('a row with no baseline keeps the taller bar it has today', () => {
    assert.equal(baselineBarHeight(32, 0), 20);
    assert.equal(baselineBarHeight(24, 0), 15);
  });
});

describe('baselineColumn', () => {
  const records: Rec[] = [
    // Monday to Wednesday, planned Monday to Wednesday: on plan.
    { id: 'on', kind: 'task', start: at(0), end: at(2), baseStart: at(0), baseEnd: at(2), plans: [{ key: 1, start: at(0), end: at(2) }] },
    // Two working days late and two days longer.
    { id: 'late', kind: 'task', start: at(2), end: at(6), baseStart: at(0), baseEnd: at(2), plans: [{ key: 1, start: at(0), end: at(2) }] },
    // Two working days early.
    { id: 'early', kind: 'task', start: at(0), end: at(2), baseStart: at(2), baseEnd: at(4), plans: [{ key: 1, start: at(2), end: at(4) }] },
    // Friday 17:00 to the next Monday 08:00 is no working time at all.
    { id: 'weekend', kind: 'task', start: at(7), end: at(7), baseStart: at(4, 17), baseEnd: at(4, 17) },
    { id: 'milestone', kind: 'milestone', start: at(2), end: at(2), baseStart: at(0), baseEnd: at(0) },
    { id: 'none', kind: 'task', start: at(0), end: at(2) },
    { id: 'undated', kind: 'task', baseStart: at(0), baseEnd: at(2) },
  ];
  const store = createStore<Rec>({ getId: (r) => r.id, records });
  const column = (side: 'start' | 'end' | 'duration', baseline?: GanttBaseline) =>
    baselineColumn(store, fields, { side, calendar: office, calendars, zone, ...(baseline && { baseline }) });
  const cells = (side: 'start' | 'end' | 'duration', baseline?: GanttBaseline) => {
    const c = column(side, baseline);
    return Object.fromEntries(records.map((r) => [r.id, [c.value!(r), c.format!(c.value!(r), r)] as const]));
  };

  test('a task two working days late reads 2d on both dates, and one two days early -2d', () => {
    assert.deepEqual(cells('start')['late'], [960, '2d']);
    assert.deepEqual(cells('end')['late'], [1440, '3d']);
    assert.deepEqual(cells('start')['early'], [-960, '-2d']);
    assert.deepEqual(cells('end')['early'], [-960, '-2d']);
  });

  test('a task that kept its plan reads 0m, and one moved over the weekend alone 0m too', () => {
    assert.deepEqual(cells('start')['on'], [0, '0m']);
    assert.deepEqual(cells('end')['weekend'], [0, '0m']);
    assert.deepEqual(cells('start')['weekend'], [0, '0m']);
  });

  test('the duration side counts how much longer the task is, in work minutes', () => {
    assert.deepEqual(cells('duration')['late'], [480, '1d']);
    assert.deepEqual(cells('duration')['on'], [0, '0m']);
    assert.deepEqual(cells('duration')['milestone'], [0, '0m']);
  });

  test('a task without that baseline, or without the date the side compares, has an empty cell', () => {
    for (const side of ['start', 'end', 'duration'] as const) assert.deepEqual(cells(side)['none'], [null, ''], side);
    assert.deepEqual(cells('start')['undated'], [null, '']);
    assert.deepEqual(cells('end', { key: 1 })['weekend'], [null, ''], 'the weekend task holds no plan 1');
  });

  test('it compares with the baseline it is given, not with the pair', () => {
    const r: Rec = { id: 'x', kind: 'task', start: at(2), end: at(4), baseStart: at(2), baseEnd: at(4), plans: [{ key: 1, start: at(0), end: at(2) }] };
    assert.equal(column('start').value!(r), 0);
    assert.equal(column('start', { key: 1 }).value!(r), 960);
  });

  test('the cells sort and add up as numbers, and the column is read only', () => {
    const c = column('start');
    assert.equal(c.type, 'number');
    assert.equal(c.aggregate, 'sum');
    assert.equal(c.set, undefined);
    const values = records.map((r) => c.value!(r)).filter((v): v is number => v !== null);
    assert.deepEqual([...values].sort((a, b) => a - b), [-960, 0, 0, 960, 960]);
  });

  test('its header says the side, and the baseline name when one is given', () => {
    assert.equal(column('start').header, 'Start variance');
    assert.equal(column('duration').header, 'Duration variance');
    assert.equal(column('end', { key: 1, name: 'Plan 1' }).header, 'Plan 1 end variance');
    assert.equal(baselineColumn(store, fields, { side: 'end', calendar: office, zone, header: 'Slip' }).header, 'Slip');
    const ids = [undefined, 0, 1, '1b'].map((key) => baselineColumn(store, fields, { side: 'end', calendar: office, zone, ...(key !== undefined && { baseline: { key } }) }).id);
    assert.deepEqual(ids, ['baseline-end', 'baseline-end-0', 'baseline-end-1', 'baseline-end-1b'], 'columns of several baselines have ids of their own');
  });

  test('a task on another calendar is counted on that calendar', () => {
    const around: Rec = { id: 'a', kind: 'task', calendar: 'all-day', start: at(4, 17), end: at(7), baseStart: at(4, 17), baseEnd: at(4, 17) };
    // Friday 17:00 to the next Monday 08:00 is 3,780 clock minutes, every one of them working on the all-day calendar.
    assert.equal(column('end').value!(around), 3780);
    const { calendar: _on, ...own } = around;
    assert.equal(column('end').value!(own), 0);
  });

  test('its text takes the work day and the unit letters it is given', () => {
    const c = baselineColumn(store, fields, { side: 'start', calendar: office, calendars, zone, workDay: { hoursPerDay: 4, daysPerWeek: 5 }, messages: { units: { w: 'W', d: 'T', h: 'S', m: 'M' } } });
    assert.equal(c.format!(960, records[1]!), '4T');
  });
});
