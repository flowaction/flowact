import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minuteFromCivil } from '@flowact/scheduling';
import { ZOOM_LEVELS, type TimeUnit, type ZoomLevel } from '@flowact/timeline';
import { scaleText, zoomLevelsOn } from '../src/tasks.ts';

const UNITS = ['year', 'quarter', 'month', 'week', 'day', 'hour', 'minute'] as const satisfies readonly TimeUnit[];
const t = minuteFromCivil({ year: 2026, month: 11, day: 2, hour: 9, minute: 15 });
const at = Date.UTC(2026, 10, 2, 9, 15);

test('scale text is the Intl text of the cell start in the locale, hour cycle and calendar; Gregorian when none is given', () => {
  // 2026-11-02 is in Gregorian quarter 4, and in Persian month 8 (Aban 1405), quarter 3.
  const sets = [
    [{ locale: 'de-DE' }, 4],
    [{ locale: 'en-US', hourCycle: 'h12' }, 4],
    [{ locale: 'en-US', hourCycle: 'h23' }, 4],
    [{ locale: 'fa-IR' }, 4],
    [{ locale: 'fa-IR', calendarSystem: 'persian' }, 3],
    [{ locale: 'ja-JP', calendarSystem: 'japanese' }, 4],
  ] as const;
  for (const [o, quarter] of sets) {
    const intl = (fields: Intl.DateTimeFormatOptions): string =>
      new Intl.DateTimeFormat(o.locale, { ...fields, timeZone: 'UTC', calendar: 'calendarSystem' in o ? o.calendarSystem : 'gregory', ...('hourCycle' in o && { hourCycle: o.hourCycle }) }).format(at);
    const want = [
      intl({ year: 'numeric' }),
      `${intl({ year: 'numeric' })} Q${new Intl.NumberFormat(o.locale).format(quarter)}`,
      intl({ year: 'numeric', month: 'short' }),
      intl({ month: 'numeric', day: 'numeric' }),
      intl({ day: 'numeric' }),
      intl({ hour: 'numeric' }),
      intl({ hour: 'numeric', minute: '2-digit' }),
    ];
    const text = scaleText(o);
    assert.deepEqual(UNITS.map((u) => text(u, t)), want, JSON.stringify(o));
  }
  assert.equal(scaleText({ locale: 'en-US', hourCycle: 'h12' })('hour', t), '9 AM');
  assert.equal(scaleText({ locale: 'en-US', hourCycle: 'h23' })('hour', t), '09');
});

test('a calendar without quarters drops the default quarter zoom level, and a quarter level given there throws at creation', () => {
  const names = (levels: readonly ZoomLevel[]): string[] => levels.map((z) => z.name);
  const all = names(ZOOM_LEVELS);
  assert.deepEqual(names(zoomLevelsOn(undefined, undefined)), all);
  for (const id of ['persian', 'japanese', 'islamic-umalqura']) assert.deepEqual(names(zoomLevelsOn(undefined, id)), all, id);
  for (const id of ['hebrew', 'chinese', 'dangi', 'ethiopic', 'coptic']) assert.deepEqual(names(zoomLevelsOn(undefined, id)), all.filter((n) => n !== 'quarter'), id);
  const quarter: ZoomLevel = { name: 'q', rows: [{ unit: 'year' }, { unit: 'quarter' }], pxPerDay: 2 };
  const month: ZoomLevel = { name: 'm', rows: [{ unit: 'month' }, { unit: 'day' }], pxPerDay: 40 };
  assert.throws(() => zoomLevelsOn([month, quarter], 'hebrew'), RangeError);
  assert.deepEqual(names(zoomLevelsOn([month, quarter], 'persian')), ['m', 'q']);
  assert.throws(() => zoomLevelsOn([{ name: 'two', rows: [{ unit: 'month', step: 2 }], pxPerDay: 4 }], 'persian'), RangeError, 'calendar rows take step 1 only');
  assert.throws(() => zoomLevelsOn(undefined, 'foo'), RangeError, 'an id Intl does not know');
});
