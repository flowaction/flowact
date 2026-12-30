import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wallTime } from '@flowact/recurrence';
import { dateText, type DateFields, type DateTextOptions } from '@flowact/time';

const walls = [wallTime(2024, 6, 15, 13, 5), wallTime(2026, 3, 20, 0, 30), wallTime(1999, 12, 31, 23, 59)];
const fieldSets: DateFields[] = [
  { year: 'numeric', month: 'long', day: 'numeric' },
  { hour: 'numeric', minute: '2-digit' },
  { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' },
  { era: 'short', year: 'numeric', month: 'numeric' },
  { dateStyle: 'full', timeStyle: 'short' },
];

test('text for each locale, hour cycle and calendar system equals Intl.DateTimeFormat on the WallTime axis', () => {
  for (const locale of ['en-US', 'de-DE'])
    for (const hourCycle of [undefined, 'h12', 'h23'] as const)
      for (const calendarSystem of [undefined, 'persian', 'japanese'])
        for (const fields of fieldSets) {
          const expected = new Intl.DateTimeFormat(locale, { ...fields, hourCycle, calendar: calendarSystem, timeZone: 'UTC' });
          const options: DateTextOptions = { locale, ...(hourCycle && { hourCycle }), ...(calendarSystem && { calendarSystem }) };
          for (const w of walls) assert.equal(dateText(options, fields).format(w), expected.format(w), JSON.stringify([options, fields, w]));
        }
});

test('hourCycle, calendarSystem and locale reach the text', () => {
  const at = wallTime(2024, 6, 15, 13, 0);
  const part = (o: DateTextOptions, f: DateFields, type: Intl.DateTimeFormatPartTypes) => dateText(o, f).formatToParts(at).find((p) => p.type === type)?.value;
  assert.equal(part({ locale: 'en-US', hourCycle: 'h23' }, { hour: 'numeric' }, 'hour'), '13');
  assert.equal(part({ locale: 'en-US', hourCycle: 'h12' }, { hour: 'numeric' }, 'hour'), '1');
  assert.equal(part({ locale: 'de-DE', hourCycle: 'h12' }, { hour: 'numeric' }, 'dayPeriod'), 'PM');
  assert.equal(part({ locale: 'en-US', calendarSystem: 'persian' }, { year: 'numeric' }, 'year'), '1403');
  assert.equal(part({ locale: 'en-US', calendarSystem: 'japanese' }, { year: 'numeric' }, 'year'), '6');
  assert.equal(part({ locale: 'de-DE' }, { month: 'long' }, 'month'), 'Juni');
});

test('an hour12 in the fields does not override hourCycle', () => {
  const fields: Intl.DateTimeFormatOptions = { hour: 'numeric', hour12: true };
  assert.equal(dateText({ locale: 'en-US', hourCycle: 'h23' }, fields).format(wallTime(2024, 6, 15, 13, 0)), '13');
});

test('a wall time shows as it is; timeZone shows an instant in that zone', () => {
  const wall = wallTime(2024, 6, 15, 13, 0);
  const o = { locale: 'en-US', hourCycle: 'h23' } as const;
  assert.equal(dateText(o, { hour: 'numeric' }).format(wall), '13');
  assert.equal(dateText(o, { hour: 'numeric' }).resolvedOptions().timeZone, 'UTC');
  assert.equal(dateText({ ...o, timeZone: 'Asia/Tokyo' }, { hour: 'numeric' }).format(Date.UTC(2024, 5, 15, 4, 0)), '13');
});

test('the same options and fields reuse one formatter, whatever the key order', () => {
  const a = dateText({ locale: 'de-DE', hourCycle: 'h23', calendarSystem: 'persian' }, { year: 'numeric', month: 'long' });
  assert.equal(dateText({ calendarSystem: 'persian', hourCycle: 'h23', locale: 'de-DE' }, { month: 'long', year: 'numeric' }), a);
  assert.equal(dateText({ locale: 'de-DE', calendarSystem: 'persian', hourCycle: 'h23', timeZone: 'UTC' }, { year: 'numeric', month: 'long' }), a);
  assert.notEqual(dateText({ locale: 'de-DE', hourCycle: 'h12', calendarSystem: 'persian' }, { year: 'numeric', month: 'long' }), a);
  assert.notEqual(dateText({ locale: 'en-US', hourCycle: 'h23', calendarSystem: 'persian' }, { year: 'numeric', month: 'long' }), a);
  assert.notEqual(dateText({ locale: 'de-DE', hourCycle: 'h23' }, { year: 'numeric', month: 'long' }), a);
  assert.equal(dateText({ locale: 'de-DE', hourCycle: 'h23', calendarSystem: 'persian' }, { year: 'numeric', month: 'long', day: undefined }), a);
});

test('a malformed locale, calendar id or zone throws RangeError as Intl does; an unknown calendar id is the locale default', () => {
  assert.throws(() => dateText({ locale: 'not a tag' }, { year: 'numeric' }), RangeError);
  assert.throws(() => dateText({ locale: 'en-US', calendarSystem: 'not a cal' }, { year: 'numeric' }), RangeError);
  assert.throws(() => dateText({ locale: 'en-US', timeZone: 'Mars/Base' }, { year: 'numeric' }), RangeError);
  assert.equal(dateText({ locale: 'en-US', calendarSystem: 'foobar' }, { year: 'numeric' }).resolvedOptions().calendar, 'gregory');
});
