import assert from 'node:assert/strict';
import { test } from 'node:test';
import { civilFromMinute, epochDayOf, minuteFromCivil, weekdayOf, WorkCalendar, type DayHours, type Minute } from '@flowact/scheduling';
import { addUnits, fitZoom, nonWorkingRuns, roundTo, scaleWidth, ticks, timeAt, timeScale, unitStart, xOf, ZOOM_LEVELS, type TickCell, type UnitStep, type ZoomLevel } from '@flowact/timeline';
import { int, rng } from './rng.ts';

const at = (year: number, month: number, day: number, hour = 0, minute = 0) => minuteFromCivil({ year, month, day, hour, minute });

test('xOf and timeAt are inverse within one pixel at every zoom level', () => {
  const r = rng(1);
  for (const zoom of ZOOM_LEVELS) {
    const scale = timeScale({ start: at(2025, 3, 7, 13, 21), end: at(2028, 1, 1), zoom });
    const span = scale.end - scale.origin;
    for (let k = 0; k < 2000; k++) {
      const t = (scale.origin + int(r, 0, span)) as Minute;
      assert.equal(timeAt(scale, xOf(scale, t)), t, `${zoom.name}: timeAt(xOf(${t}))`);
      const x = r() * scaleWidth(scale);
      const back = timeAt(scale, x);
      assert.ok(xOf(scale, back) <= x && x < xOf(scale, (back + 1) as Minute), `${zoom.name}: x ${x} lies in the pixel span of minute ${back}`);
      assert.ok(x - xOf(scale, back) < 1, `${zoom.name}: within one pixel`);
    }
  }
});

const UNITS: readonly UnitStep[] = [
  { unit: 'minute', step: 15 },
  { unit: 'minute', step: 20 },
  { unit: 'hour' },
  { unit: 'hour', step: 6 },
  { unit: 'day' },
  { unit: 'day', step: 3 },
  { unit: 'week' },
  { unit: 'week', step: 2 },
  { unit: 'month' },
  { unit: 'month', step: 2 },
  { unit: 'quarter' },
  { unit: 'year' },
  { unit: 'year', step: 5 },
];

/** The cell start a unit implies, checked on civil fields rather than through unitStart. */
function onBoundary(u: UnitStep, t: Minute, weekStart: number): boolean {
  const c = civilFromMinute(t);
  const step = u.step ?? 1;
  const midnight = c.hour === 0 && c.minute === 0;
  switch (u.unit) {
    case 'minute':
      return c.minute % step === 0;
    case 'hour':
      return c.minute === 0 && c.hour % step === 0;
    case 'day':
      return midnight && epochDayOf(t) % step === 0;
    case 'week':
      return midnight && weekdayOf(epochDayOf(t)) === weekStart;
    case 'month':
      return midnight && c.day === 1 && (c.month - 1) % step === 0;
    case 'quarter':
      return midnight && c.day === 1 && (c.month - 1) % (3 * step) === 0;
    case 'year':
      return midnight && c.day === 1 && c.month === 1 && c.year % step === 0;
  }
}

function checkRow(cells: readonly TickCell[], u: UnitStep, lo: number, hi: number, weekStart: number, scale: ReturnType<typeof timeScale>, label: string) {
  assert.ok(cells.length > 0, `${label}: empty row`);
  assert.ok(cells[0]!.x <= lo, `${label}: first cell starts inside the window`);
  assert.ok(cells.at(-1)!.x + cells.at(-1)!.width >= hi, `${label}: last cell ends inside the window`);
  cells.forEach((c, i) => {
    assert.ok(onBoundary(u, c.start, weekStart) && onBoundary(u, c.end, weekStart), `${label}: cell ${c.start}..${c.end} off its unit boundary`);
    assert.ok(c.end > c.start && c.x === xOf(scale, c.start) && c.width === xOf(scale, c.end) - c.x, `${label}: geometry`);
    assert.ok(c.x < hi && c.x + c.width > lo, `${label}: cell outside the window`);
    if (i > 0) assert.equal(cells[i - 1]!.end, c.start, `${label}: gap or overlap before cell ${i}`);
  });
  for (let i = 1; i < cells.length; i++) assert.equal(cells[i - 1]!.end, cells[i]!.start);
  // No boundary strictly inside a cell: the next boundary after the start is the end.
  for (const c of cells) assert.equal(addUnits(u, unitStart(u, c.start, weekStart), 1), c.end, `${label}: cell holds an inner boundary`);
}

test('tick rows cover random windows with no gaps or overlaps, cells on unit boundaries (property)', () => {
  const r = rng(2);
  for (let k = 0; k < 600; k++) {
    const start = (at(2020, 1, 1) + int(r, 0, 10 * 365 * 1440)) as Minute;
    const end = (start + int(r, 60, 3 * 365 * 1440)) as Minute;
    const rows = [UNITS[int(r, 0, UNITS.length - 1)]!, UNITS[int(r, 0, UNITS.length - 1)]!];
    const zoom: ZoomLevel = k % 2 ? ZOOM_LEVELS[int(r, 0, ZOOM_LEVELS.length - 1)]! : { name: 'random', rows, pxPerDay: 0.2 + r() * 2000 };
    const weekStart = int(r, 0, 6);
    const scale = timeScale({ start, end, zoom, weekStart });
    const w = scaleWidth(scale);
    const left = r() * w * 1.1 - w * 0.05;
    const right = left + 1 + r() * 2000;
    const lo = Math.max(left, 0);
    const hi = Math.min(right, w);
    const result = ticks(scale, left, right);
    assert.equal(result.length, zoom.rows.length);
    result.forEach((row, i) => {
      const label = `seed 2 case ${k} row ${i} ${row.unit}/${row.step ?? 1}`;
      if (hi <= lo) assert.equal(row.cells.length, 0, label);
      else checkRow(row.cells, row, lo, hi, weekStart, scale, label);
    });
  }
});

test('week cells start on the configured week start', () => {
  for (let weekStart = 0; weekStart < 7; weekStart++) {
    const scale = timeScale({ start: at(2026, 1, 1), end: at(2026, 4, 1), zoom: ZOOM_LEVELS[2]!, weekStart });
    const [, weeks] = ticks(scale, 0, scaleWidth(scale));
    assert.ok(weeks!.cells.length >= 13);
    for (const c of weeks!.cells) assert.equal(weekdayOf(epochDayOf(c.start)), weekStart);
  }
  assert.throws(() => timeScale({ start: at(2026, 1, 1), end: at(2026, 2, 1), zoom: ZOOM_LEVELS[1]!, weekStart: 7 }), RangeError);
  assert.throws(() => timeScale({ start: at(2026, 1, 1), end: at(2026, 2, 1), zoom: { name: 'x', rows: [{ unit: 'minute', step: 7 }], pxPerDay: 40 } }), /must divide 60/);
});

test('addUnits clamps to the month end; roundTo picks the nearest boundary, ties later', () => {
  assert.equal(addUnits({ unit: 'month' }, at(2024, 1, 31, 9), 1), at(2024, 2, 29, 9));
  assert.equal(addUnits({ unit: 'quarter' }, at(2025, 11, 30), 1), at(2026, 2, 28));
  assert.equal(addUnits({ unit: 'year' }, at(2024, 2, 29), -1), at(2023, 2, 28));
  assert.equal(roundTo({ unit: 'day' }, at(2026, 3, 4, 11, 59)), at(2026, 3, 4));
  assert.equal(roundTo({ unit: 'day' }, at(2026, 3, 4, 12)), at(2026, 3, 5));
  assert.equal(roundTo({ unit: 'minute', step: 15 }, at(2026, 3, 4, 9, 7)), at(2026, 3, 4, 9, 0));
  assert.equal(roundTo({ unit: 'minute', step: 15 }, at(2026, 3, 4, 9, 8)), at(2026, 3, 4, 9, 15));
});

const office: DayHours = [
  [480, 720],
  [780, 1020],
];

test('non-working runs: the merged cells with no working minute (oracle: minute scan)', () => {
  const r = rng(3);
  for (let k = 0; k < 40; k++) {
    const week = Array.from({ length: 7 }, () => (r() < 0.3 ? [] : r() < 0.5 ? office : [[int(r, 0, 600), int(r, 700, 1440)] as const]));
    const base = at(2026, 1, 1);
    const exceptions = Array.from({ length: 6 }, (_, i) => [epochDayOf(base) + i * 5 + int(r, 0, 4), r() < 0.5 ? [] : office] as const);
    const calendar = new WorkCalendar({ week, exceptions });
    const zoom = k % 2 ? ZOOM_LEVELS[0]! : ZOOM_LEVELS[1]!;
    const scale = timeScale({ start: base, end: (base + 40 * 1440) as Minute, zoom });
    const left = r() * scaleWidth(scale) * 0.5;
    const right = left + 200 + r() * 2000;
    const cell = zoom.rows.at(-1)!;
    const runs = nonWorkingRuns(scale, calendar, left, right);
    const expected: [number, number][] = [];
    for (const c of ticks(scale, left, right).at(-1)!.cells) {
      let working = false;
      for (let t = c.start; t < c.end && !working; t++) working = calendar.isWorking(t as Minute);
      if (working) continue;
      const last = expected.at(-1);
      if (last && last[1] === c.start) last[1] = c.end;
      else expected.push([c.start, c.end]);
    }
    assert.deepEqual(runs.map((s) => [s.start, s.end]), expected, `case ${k} ${cell.unit}`);
    for (const s of runs) assert.ok(s.x === xOf(scale, s.start) && Math.abs(s.x + s.width - xOf(scale, s.end)) < 1e-9);
  }
});

test('a fiscal year starts quarters, years and stepped months at its first month', () => {
  const start = (u: UnitStep, t: Minute) => civilFromMinute(unitStart(u, t));
  const ym = (u: UnitStep, t: Minute) => [start(u, t).year, start(u, t).month, start(u, t).day];
  assert.deepEqual(ym({ unit: 'year', fiscalYearStart: 10 }, at(2026, 9, 30, 23)), [2025, 10, 1]);
  assert.deepEqual(ym({ unit: 'year', fiscalYearStart: 10 }, at(2026, 10, 1)), [2026, 10, 1]);
  assert.deepEqual(ym({ unit: 'quarter', fiscalYearStart: 2 }, at(2026, 1, 31)), [2025, 11, 1]);
  assert.deepEqual(ym({ unit: 'month', step: 6, fiscalYearStart: 4 }, at(2026, 2, 1)), [2025, 10, 1]);
  assert.deepEqual(ym({ unit: 'year', step: 5, fiscalYearStart: 4 }, at(2026, 2, 1)), [2025, 4, 1]);
  // 1 is the calendar year, before year 0 too.
  for (const unit of ['month', 'quarter', 'year'] as const) for (const t of [at(2026, 2, 28), at(-3, 12, 31)]) assert.equal(unitStart({ unit, fiscalYearStart: 1 }, t), unitStart({ unit }, t));
  const zoom: ZoomLevel = { name: 'y', rows: [{ unit: 'year', fiscalYearStart: 4 }, { unit: 'quarter', fiscalYearStart: 4 }], pxPerDay: 2 };
  const [years, quarters] = ticks(timeScale({ start: at(2026, 1, 1), end: at(2027, 1, 1), zoom }), 0, 730);
  assert.deepEqual(years!.cells.map((c) => civilFromMinute(c.start).month), [4, 4]);
  assert.equal(quarters!.cells.length, 4);
  for (const fiscalYearStart of [0, 13, 1.5]) assert.throws(() => timeScale({ start: at(2026, 1, 1), end: at(2027, 1, 1), zoom: { ...zoom, rows: [{ unit: 'year', fiscalYearStart }] } }), RangeError);
  assert.throws(() => unitStart({ unit: 'year', fiscalYearStart: 4 }, at(2026, 1, 1), 1, 'persian'), RangeError);
});

test('fitZoom fits the days into the pane, and keeps a cell at its least width past it', () => {
  const rows = [{ unit: 'day' }] as const;
  assert.deepEqual(fitZoom('two', rows, 48, 14, 1400), { name: 'two', rows, pxPerDay: 100 });
  assert.equal(fitZoom('two', rows, 48, 14, 300).pxPerDay, 48, 'scrolls across');
  assert.equal(fitZoom('q', [{ unit: 'month' }, { unit: 'week' }], 70, 91, 0).pxPerDay, 10);
  assert.equal(fitZoom('h', [{ unit: 'hour', step: 6 }], 40, 7, 0).pxPerDay, 160);
  assert.equal(fitZoom('w', rows, 10, 7, 1000, 2).pxPerDay, 200, 'hidden days take no room');
});
