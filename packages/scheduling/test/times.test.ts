import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minuteFromCivil, taskTimes, type Minute } from '@flowact/scheduling';
import { isoDate, isoDateTime, keyField, type TimeFormat } from '@flowact/time';
import { office } from './projects.ts';

const m = (y: number, mo: number, d: number, h = 0, mi = 0) => minuteFromCivil({ year: y, month: mo, day: d, hour: h, minute: mi });
type Iso = { id: string; s?: string | null; e?: string | null; d?: number };
const iso = taskTimes<Iso>({ start: keyField('s', isoDate), end: keyField('e', isoDate), duration: 'd' }, 'UTC');
const r: Iso = { id: 'a', s: '2026-11-16', e: '2026-11-27', d: 480 };

test('date-only start is 00:00 and end is inclusive', () => {
  assert.equal(iso.start(r), m(2026, 11, 16));
  assert.equal(iso.end(r), m(2026, 11, 28));
});

test('write keeps the same object when only the time of day differs', () => {
  assert.equal(iso.write(r, { start: m(2026, 11, 16, 9), end: m(2026, 11, 27, 17), duration: 480 }), r);
});

test('write changes only the field whose day moved; a midnight end is the day before', () => {
  assert.deepEqual(iso.write(r, { end: m(2026, 11, 30, 17) }), { ...r, e: '2026-11-30' });
  assert.equal(iso.write(r, { end: m(2026, 11, 30) }).e, '2026-11-29');
});

test('an empty date-only field takes a date from the field mark', () => {
  assert.equal(iso.write({ id: 'b', e: null }, { end: m(2026, 12, 2, 17) }).e, '2026-12-02');
  assert.equal(iso.write({ id: 'b' }, { start: m(2026, 12, 2, 9) }).s, '2026-12-02');
});

test('key fields read and write Minute numbers as before', () => {
  const k = taskTimes<{ id: string; start?: number; end: number }>({ start: 'start', end: 'end' }, 'UTC');
  const rec = { id: 'k', start: 100, end: 200 };
  assert.equal(k.start(rec), 100);
  assert.equal(k.start({ id: 'k', end: 1 }), undefined);
  assert.equal(k.write(rec, { start: 100 as Minute, end: 200 as Minute }), rec);
  assert.deepEqual(k.write(rec, { end: 260 as Minute }), { id: 'k', start: 100, end: 260 });
});

test('timed fields read in the zone, across a DST change', () => {
  type T = { id: string; s: string };
  const ny = taskTimes<T>({ start: keyField('s', isoDateTime), end: keyField('s', isoDateTime) }, 'America/New_York');
  assert.equal(ny.start({ id: 'x', s: '2026-03-08T07:30:00Z' }), m(2026, 3, 8, 3, 30));
  assert.equal(ny.start({ id: 'x', s: '2026-03-08T06:30:00Z' }), m(2026, 3, 8, 1, 30));
  const w = ny.write({ id: 'x', s: '2026-03-08T06:30:00Z' }, { start: m(2026, 3, 8, 3, 30) });
  assert.equal(w.s, '2026-03-08T07:30:00Z');
});

test('changed compares days for date-only fields and ignores other keys', () => {
  assert.equal(iso.changed(r, { ...r, s: '2026-11-16' }), false);
  assert.equal(iso.changed(r, { ...r, s: '2026-11-17' }), true);
  assert.equal(iso.changed(r, { ...r, d: 960 }), true);
  assert.equal(iso.changed(r, { ...r, id: 'z' }), false);
});

test('reading the same record object twice parses once', () => {
  let calls = 0;
  const counted: TimeFormat<string> = { ...isoDate, parse: (raw, zone) => (calls++, isoDate.parse(raw, zone)) };
  const t = taskTimes<Iso>({ start: keyField('s', counted), duration: 'd' }, 'UTC');
  t.start(r);
  t.start(r);
  t.end(r);
  assert.equal(calls, 1);
});

test('minute reads another field without the end rule; predecessors read a key or a function', () => {
  assert.equal(iso.minute(keyField<Iso>('e', isoDate), r), m(2026, 11, 27));
  assert.equal(iso.minute(keyField<Iso>('e', isoDate), r, true), m(2026, 11, 28));
  assert.equal(iso.minute(undefined, r), undefined);
  const f = taskTimes<{ id: string; s: number; p: string[] }>({ start: 's', end: 's', predecessors: (x) => x.p.map((source) => ({ source })) }, 'UTC');
  assert.deepEqual(f.predecessors({ id: 'a', s: 0, p: ['b'] }), [{ source: 'b' }]);
});

test('differs tells whether write would change the record, without formatting', () => {
  let calls = 0;
  const counted: TimeFormat<string> = { ...isoDate, format: (v, z, p) => (calls++, isoDate.format(v, z, p)) };
  const t = taskTimes<Iso>({ start: keyField('s', counted), end: keyField('e', counted), duration: 'd' }, 'UTC');
  assert.equal(t.differs(r, { start: m(2026, 11, 16, 9), end: m(2026, 11, 27, 17), duration: 480 }), false);
  assert.equal(t.differs(r, { end: m(2026, 11, 30, 17) }), true);
  assert.equal(t.differs(r, { duration: 960 }), true);
  assert.equal(t.differs({ id: 'b', e: null }, { end: m(2026, 12, 2) }), true);
  assert.equal(calls, 0);
});

test('actual dates: a date alone is that day of work, and a count of work left says what is left', () => {
  const cal = office;
  type A = { id: string; s?: string; e?: string; d?: number; as?: string; ae?: string; left?: number };
  const times = taskTimes<A>({ start: keyField('s', isoDate), end: keyField('e', isoDate), duration: 'd', actualStart: keyField('as', isoDate), actualEnd: keyField('ae', isoDate), remaining: 'left' }, 'UTC', () => cal);
  const base: A = { id: 'a', s: '2026-12-07', e: '2026-12-08', d: 960 };
  assert.equal(times.actual(base), undefined, 'no actual date reads as nothing happened');
  assert.deepEqual(times.actual({ ...base, as: '2026-12-07' }), { start: m(2026, 12, 7, 8) }, 'a date alone starts at the first working minute of the day');
  assert.deepEqual(times.actual({ ...base, as: '2026-12-07', ae: '2026-12-08' }), { start: m(2026, 12, 7, 8), end: m(2026, 12, 8, 17) }, 'an actual end is the last working minute of its day');
  assert.deepEqual(times.actual({ ...base, as: '2026-12-05' }), { start: m(2026, 12, 5) }, 'a day with no working time is the day itself');
  assert.deepEqual(times.actual({ ...base, as: '2026-12-07', left: 480 }), { start: m(2026, 12, 7, 8), remaining: 480 }, 'the work left is read as it is');
  assert.deepEqual(times.actual({ ...base, as: '2026-12-07', left: 0 }), { start: m(2026, 12, 7, 8), end: m(2026, 12, 9) }, 'nothing left is finished at the stored end');
  assert.deepEqual(times.actual({ ...base, ae: '2026-12-08' }), { start: m(2026, 12, 7), end: m(2026, 12, 8, 17) }, 'an actual end alone starts where the record says the task starts');
});
