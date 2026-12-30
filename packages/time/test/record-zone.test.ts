// The original zone: a value whose wall clock is in a zone the record keeps. Reads show it in the display
// zone; writes put the instant back as that zone's wall clock in the value's own notation, and never touch the zone.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AmbiguousTimeError, epochMs, isoDate, isoDateTime, isoLocalDateTime, keyField, minutes, type TimeFormat, type TimeValue, type WallTime } from '@flowact/time';

const at = (iso: string): TimeValue => ({ wall: Date.parse(`${iso}Z`) as WallTime, dateOnly: false });
const text = (v: TimeValue | null | undefined) => (v ? new Date(v.wall).toISOString().slice(0, 16) : v);
const NY = 'America/New_York';
const LONDON = 'Europe/London';

type Meeting = { start: string | null; zone?: string | null };
const start = keyField<Meeting>('start', isoLocalDateTime, { zone: 'zone' });

test('a wall clock kept in New York reads in London and writes back as New York wall clock, zone untouched', () => {
  const m: Meeting = { start: '2026-03-10T09:00', zone: NY };
  assert.equal(text(start.read(m, LONDON)), '2026-03-10T13:00');
  assert.equal(start.zone?.(m), NY);
  const w = start.write(m, at('2026-03-10T14:00'), LONDON);
  assert.deepEqual(w, { start: '2026-03-10T10:00', zone: NY });
  assert.deepEqual(m, { start: '2026-03-10T09:00', zone: NY });
});

test('writing back an unedited value gives the raw it was read from, in every format', () => {
  const cases: [TimeFormat<any>, unknown][] = [
    [isoLocalDateTime, '2026-03-10T09:00'],
    [isoLocalDateTime, '2026-07-01T23:59:59'],
    [isoDateTime, '2026-03-10T09:00:00.250-04:00'],
    [isoDateTime, '2026-03-10T13:00Z'],
    [minutes, 29_550_420],
    [epochMs, '1773147600000'],
    [isoDate, '2026-03-10'],
  ];
  for (const [format, raw] of cases) {
    const f = keyField<{ v: unknown; z: string }>('v', format, { zone: 'z' });
    for (const display of [LONDON, NY, 'Asia/Tokyo']) {
      const r = { v: raw, z: NY };
      assert.equal(f.write(r, f.read(r, display)!, display).v, raw, `${String(raw)} via ${display}`);
    }
  }
});

test('an offset date-time writes the original zone wall clock and offset; a Z value stays UTC', () => {
  const f = keyField<{ at: string; tz: string }>('at', isoDateTime, { zone: 'tz' });
  const r = { at: '2026-03-10T09:00:00-04:00', tz: NY };
  assert.equal(text(f.read(r, LONDON)), '2026-03-10T13:00');
  assert.equal(f.write(r, at('2026-03-10T14:00'), LONDON).at, '2026-03-10T10:00:00-04:00');
  assert.equal(f.write({ at: '2026-03-10T13:00:00Z', tz: NY }, at('2026-03-10T14:00'), LONDON).at, '2026-03-10T14:00:00Z');
  // Without a zone kept, the display zone's offset, as before.
  assert.equal(keyField<{ at: string }>('at', isoDateTime).write({ at: '2026-03-10T09:00:00-04:00' }, at('2026-03-10T14:00'), LONDON).at, '2026-03-10T14:00:00+00:00');
});

test('minutes read and write in the original zone; date-only and epoch values ignore it', () => {
  const f = keyField<{ m: number; z: string }>('m', minutes, { zone: 'z' });
  const r = { m: Date.UTC(2026, 2, 10, 9) / 60_000, z: NY };
  assert.equal(text(f.read(r, LONDON)), '2026-03-10T13:00');
  assert.equal(f.write(r, at('2026-03-10T14:00'), LONDON).m, Date.UTC(2026, 2, 10, 10) / 60_000);
  const d = keyField<{ d: string; z: string }>('d', isoDate, { zone: 'z' });
  assert.equal(text(d.read({ d: '2026-03-10', z: 'Asia/Tokyo' }, 'Pacific/Honolulu')), '2026-03-10T00:00');
  const e = keyField<{ e: number; z: string }>('e', epochMs, { zone: 'z' });
  assert.equal(text(e.read({ e: Date.UTC(2026, 2, 10, 13), z: 'Asia/Tokyo' }, LONDON)), '2026-03-10T13:00');
});

test('when the display and original zones match, the notation stays and the zone is kept', () => {
  const m: Meeting = { start: '2026-03-10T09:00', zone: NY };
  assert.deepEqual(start.write(m, at('2026-03-10T11:30'), NY), { start: '2026-03-10T11:30', zone: NY });
});

test('a missing, null or empty zone is none: the value is floating, as without the option', () => {
  for (const m of [{ start: '2026-03-10T09:00' }, { start: '2026-03-10T09:00', zone: null }, { start: '2026-03-10T09:00', zone: '' }] as Meeting[]) {
    assert.equal(text(start.read(m, LONDON)), '2026-03-10T09:00');
    assert.equal(start.zone?.(m), undefined);
    assert.equal(start.write(m, at('2026-03-10T14:00'), LONDON).start, '2026-03-10T14:00');
  }
});

test('the zone is the runtime canonical name; the record keeps the name as written', () => {
  assert.equal(start.zone?.({ start: null, zone: 'america/new_york' }), NY);
  assert.equal(start.zone?.({ start: null, zone: 'US/Eastern' }), NY);
  const m: Meeting = { start: '2026-03-10T09:00', zone: 'us/eastern' };
  assert.equal(text(start.read(m, LONDON)), '2026-03-10T13:00');
  assert.deepEqual(start.write(m, at('2026-03-10T14:00'), LONDON), { start: '2026-03-10T10:00', zone: 'us/eastern' });
});

test('a raw wall clock in the original zone gap reads past the gap, even where the display zone is the same', () => {
  // New York springs forward 2026-03-08 02:00 to 03:00.
  assert.equal(text(start.read({ start: '2026-03-08T02:30', zone: NY }, NY)), '2026-03-08T03:30');
  assert.equal(text(start.read({ start: '2026-03-08T01:30', zone: NY }, NY)), '2026-03-08T01:30');
});

test('a display zone gap time writes the instant past the gap', () => {
  // 02:30 shown in New York on 2026-03-08 is 07:30Z, which is 07:30 in London.
  assert.equal(start.write({ start: '2026-03-08T00:00', zone: LONDON }, at('2026-03-08T02:30'), NY).start, '2026-03-08T07:30');
});

test('the second instant of an original zone repeated hour: a wall clock notation refuses it, an offset keeps it', () => {
  // New York falls back 2026-11-01 02:00 to 01:00: 01:30 is 05:30Z, then 06:30Z. Shown in UTC, 06:30 is the second.
  const first = at('2026-11-01T05:30');
  const second = at('2026-11-01T06:30');
  const r: Meeting = { start: '2026-11-01T00:00', zone: NY };
  assert.equal(start.write(r, first, 'UTC').start, '2026-11-01T01:30');
  assert.throws(() => start.write(r, second, 'UTC'), (e) => e instanceof AmbiguousTimeError && e instanceof RangeError && e.zone === NY);
  const m = keyField<{ m: number; z: string }>('m', minutes, { zone: 'z' });
  assert.throws(() => m.write({ m: 0, z: 'US/Eastern' }, second, 'UTC'), (e) => e instanceof AmbiguousTimeError && e.zone === NY);
  assert.throws(() => start.write(r, { wall: Date.UTC(2026, 10, 1) as WallTime, dateOnly: true }, 'Etc/GMT+6'), AmbiguousTimeError, 'a date-only value, its midnight');
  const f = keyField<{ at: string; tz: string }>('at', isoDateTime, { zone: 'tz' });
  const o = f.write({ at: '2026-11-01T00:00:00-04:00', tz: NY }, second, 'UTC');
  assert.equal(o.at, '2026-11-01T01:30:00-05:00');
  assert.equal(text(f.read(o, 'UTC')), '2026-11-01T06:30');
});

test('a display zone repeated hour keeps the second instant when the value being replaced was the second', () => {
  // New York 2026-11-01 01:30 is 05:30Z, then 06:30Z. Tokyo shows 06:30Z as 15:30, the raw being replaced.
  const r: Meeting = { start: '2026-11-01T15:30', zone: 'Asia/Tokyo' };
  assert.equal(start.write(r, at('2026-11-01T01:45'), NY).start, '2026-11-01T15:45');
  assert.equal(start.write({ ...r, start: '2026-11-01T14:30' }, at('2026-11-01T01:45'), NY).start, '2026-11-01T14:45');
});

test('a date-only value written to a timed field is the display zone midnight as the original zone wall clock', () => {
  const v: TimeValue = { wall: Date.UTC(2026, 2, 10) as WallTime, dateOnly: true };
  assert.equal(start.write({ start: '2026-03-10T09:00', zone: NY }, v, LONDON).start, '2026-03-09T20:00');
  assert.equal(keyField<{ d: string; z: string }>('d', isoDate, { zone: 'z' }).zone?.({ d: '2026-03-10', z: NY }), undefined);
});

test('a zone the runtime does not take: wall clock reads undefined and writes throw RangeError; instants still read', () => {
  const bad: Meeting = { start: '2026-03-10T09:00', zone: 'Mars/Olympus_Mons' };
  assert.equal(start.read(bad, LONDON), undefined);
  assert.equal(start.zone?.(bad), undefined);
  assert.throws(() => start.write(bad, at('2026-03-10T14:00'), LONDON), RangeError);
  assert.deepEqual(start.write(bad, null, LONDON), { start: null, zone: 'Mars/Olympus_Mons' });
  const m = keyField<{ m: number; z: string }>('m', minutes, { zone: 'z' });
  assert.equal(m.read({ m: 1, z: 'GMT+5' }, LONDON), undefined);
  assert.throws(() => m.write({ m: 1, z: 'GMT+5' }, at('2026-03-10T14:00'), LONDON), RangeError);
  const f = keyField<{ at: string; tz: string }>('at', isoDateTime, { zone: 'tz' });
  const r = { at: '2026-03-10T09:00:00-04:00', tz: 'GMT+5' };
  assert.equal(text(f.read(r, LONDON)), '2026-03-10T13:00');
  assert.equal(f.write(r, at('2026-03-10T14:00'), LONDON).at, '2026-03-10T14:00:00+00:00');
  assert.equal(text(keyField<{ d: string; z: string }>('d', isoDate, { zone: 'z' }).read({ d: '2026-03-10', z: 'GMT+5' }, LONDON)), '2026-03-10T00:00');
});

test('a zone option with a format that does not declare recordZone throws TypeError when the field is made', () => {
  const plain: TimeFormat<string> = { parse: isoLocalDateTime.parse, format: isoLocalDateTime.format };
  assert.throws(() => keyField('at', plain, { zone: 'zone' }), TypeError);
  assert.doesNotThrow(() => keyField('at', plain));
  assert.equal(keyField('at', plain).zone, undefined);
});
