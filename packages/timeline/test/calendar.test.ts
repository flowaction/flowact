// Calendar system cells: timeline scales take their month, quarter and year edges from @flowact/data bucketStart.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bucketEnd, bucketStart, type BucketUnit } from '@flowact/data';
import { minuteFromCivil, type Minute } from '@flowact/scheduling';
import { addUnits, roundTo, scaleWidth, ticks, timeScale, unitStart, ZOOM_LEVELS, type ZoomLevel } from '@flowact/timeline';
import { int, rng } from './rng.ts';

const MS = 60_000;
type Wall = Parameters<typeof bucketStart>[1];
const at = (year: number, month: number, day: number) => minuteFromCivil({ year, month, day });
const iso = (m: number): string => new Date(m * MS).toISOString().slice(0, 10);

test('Gregorian bucketStart and bucketEnd equal unitStart and addUnits x 60,000 across years 1 through 9999', () => {
  const r = rng(28);
  const lo = at(1, 1, 1);
  const hi = at(9999, 12, 31) + 1439;
  const units: readonly BucketUnit[] = ['day', 'week', 'month', 'quarter', 'year'];
  for (let k = 0; k < 3000; k++) {
    const t = (k < 2 ? [lo, hi][k] : int(r, lo, hi)) as Minute;
    for (const unit of units) {
      for (let weekStart = 0; weekStart < 7; weekStart++) {
        const s = unitStart({ unit }, t, weekStart);
        assert.equal(bucketStart(unit, (t * MS) as Wall, { weekStart }), s * MS, `${unit} ${weekStart} start ${t}`);
        assert.equal(bucketEnd(unit, (t * MS) as Wall, { weekStart }), addUnits({ unit }, s, 1) * MS, `${unit} ${weekStart} end ${t}`);
        if (unit !== 'week') break;
      }
    }
  }
});

test('a persian scale draws month, quarter and year cells on bucketStart edges with no gaps or overlaps', () => {
  const calendarSystem = 'persian';
  const zoom: ZoomLevel = { name: 'p', rows: [{ unit: 'year' }, { unit: 'quarter' }, { unit: 'month' }], pxPerDay: 2 };
  const scale = timeScale({ start: at(2024, 1, 1), end: at(2027, 6, 1), zoom, calendarSystem });
  assert.equal(scale.calendarSystem, calendarSystem);
  for (const row of ticks(scale, 0, scaleWidth(scale))) {
    const unit = row.unit as 'year' | 'quarter' | 'month';
    for (const [i, c] of row.cells.entries()) {
      assert.equal(c.start * MS, bucketStart(unit, (c.start * MS) as Wall, { calendarSystem }), `${unit} cell ${iso(c.start)}`);
      assert.equal(c.end * MS, bucketEnd(unit, (c.start * MS) as Wall, { calendarSystem }), `${unit} cell ${iso(c.start)}`);
      if (i > 0) assert.equal(row.cells[i - 1]!.end, c.start, `${unit} cells tile`);
    }
  }
  const months = ticks(scale, 0, scaleWidth(scale))[2]!.cells;
  assert.deepEqual(
    months.slice(0, 3).map((c) => [iso(c.start), iso(c.end)]),
    [
      ['2023-12-22', '2024-01-21'],
      ['2024-01-21', '2024-02-20'],
      ['2024-02-20', '2024-03-20'],
    ],
  );
});

test('calendar addUnits follows cells n times either way; roundTo picks the nearer edge', () => {
  const o = 'persian';
  const t = (at(2026, 1, 1) + 600) as Minute;
  const month = { unit: 'month' } as const;
  assert.equal(iso(unitStart(month, t, 1, o)), '2025-12-22');
  assert.deepEqual(
    [-2, -1, 1, 2].map((n) => iso(addUnits(month, t, n, o))),
    ['2025-10-23', '2025-11-22', '2026-01-21', '2026-02-20'],
  );
  assert.equal(addUnits(month, t, 0, o), t);
  assert.equal(iso(addUnits({ unit: 'year' }, t, 1, o)), '2026-03-21');
  assert.equal(iso(roundTo(month, at(2026, 1, 1), 1, o)), '2025-12-22');
  assert.equal(iso(roundTo(month, at(2026, 1, 10), 1, o)), '2026-01-21');
  assert.equal(unitStart({ unit: 'day' }, t, 1, o), at(2026, 1, 1), 'days ignore the calendar');
});

test('timeScale rejects a quarter row in a calendar without quarters, a stepped calendar row and an unknown id', () => {
  const span = { start: at(2026, 1, 1), end: at(2027, 1, 1) };
  const quarter = ZOOM_LEVELS.find((z) => z.name === 'quarter')!;
  for (const calendarSystem of ['hebrew', 'chinese', 'dangi', 'ethiopic', 'ethioaa', 'coptic']) {
    assert.throws(() => timeScale({ ...span, zoom: quarter, calendarSystem }), /no quarters/, calendarSystem);
    for (const zoom of ZOOM_LEVELS.filter((z) => z !== quarter)) timeScale({ ...span, zoom, calendarSystem });
  }
  timeScale({ ...span, zoom: quarter, calendarSystem: 'persian' });
  const stepped: ZoomLevel = { name: 's', rows: [{ unit: 'month', step: 3 }], pxPerDay: 4 };
  timeScale({ ...span, zoom: stepped });
  assert.throws(() => timeScale({ ...span, zoom: stepped, calendarSystem: 'persian' }), RangeError);
  assert.throws(() => addUnits({ unit: 'year', step: 5 }, span.start, 1, 'persian'), RangeError);
  assert.throws(() => timeScale({ ...span, zoom: quarter, calendarSystem: 'foo' }), RangeError);
});
