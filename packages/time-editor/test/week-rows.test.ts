import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weekRows } from '../src/date-grid.ts';

const DAY = 86_400_000;
const dayOf = (y: number, m: number, d: number) => Math.round(new Date(0).setUTCFullYear(y, m, d) / DAY);
const yearOf = (day: number) => new Date(day * DAY).getUTCFullYear();
const weekday = (day: number) => new Date(day * DAY).getUTCDay();

/**
 * The numbered week holding `day` by the definition, not the grid's formula: weeks start on `firstDay`, and week 1 of a
 * year is the first week with at least `minimalDays` of its days in that year.
 */
function byDefinition(day: number, firstDay: number, minimalDays: number) {
  let start = day;
  while (weekday(start) !== firstDay) start--;
  const weekOne = (year: number) => {
    let s = dayOf(year, 0, 1) - 6;
    while (weekday(s) !== firstDay || Array.from({ length: 7 }, (_, i) => s + i).filter((d) => yearOf(d) === year).length < minimalDays) s++;
    return s;
  };
  let year = yearOf(start + 6);
  if (start < weekOne(year)) year--;
  return { start, number: (start - weekOne(year)) / 7 + 1, year };
}

test('every first day and fewest days of week 1 numbers each day as the definition does, across year ends and at years 1 and 9999', () => {
  const days = [
    ...Array.from({ length: 4 * 366 }, (_, i) => dayOf(2025, 11, 1) + i),
    ...Array.from({ length: 14 }, (_, i) => dayOf(1, 0, 1) + i),
    ...Array.from({ length: 14 }, (_, i) => dayOf(9999, 11, 31) - i),
  ];
  for (let firstDay = 0; firstDay < 7; firstDay++) {
    for (let minimalDays = 1; minimalDays <= 7; minimalDays++) {
      const { week } = weekRows(0, { firstDay, minimalDays });
      for (const day of days) assert.deepEqual(week(day), byDefinition(day, firstDay, minimalDays), `${day} by ${firstDay}, ${minimalDays}`);
    }
  }
});

test('the default numbers ISO 8601 weeks in Monday rows, and the US rule numbers the week of January 1 as week 1', () => {
  const iso = weekRows();
  assert.deepEqual(iso.week(dayOf(2026, 11, 29)), { start: dayOf(2026, 11, 28), number: 53, year: 2026 }, 'ISO 2026-W53');
  assert.deepEqual(iso.week(dayOf(2027, 0, 3)), { start: dayOf(2026, 11, 28), number: 53, year: 2026 }, 'its Sunday');
  assert.deepEqual(iso.week(dayOf(2021, 0, 1)), { start: dayOf(2020, 11, 28), number: 53, year: 2020 }, '2021-01-01 is in 2020-W53');
  assert.equal(iso.row(dayOf(2026, 11, 29)), dayOf(2026, 11, 28), 'a row starts on Monday, as the other views do');
  const us = weekRows(0, { firstDay: 0, minimalDays: 1 });
  assert.deepEqual(us.week(dayOf(2026, 11, 31)), { start: dayOf(2026, 11, 27), number: 1, year: 2027 });
  assert.deepEqual(us.week(dayOf(2026, 11, 26)), { start: dayOf(2026, 11, 20), number: 52, year: 2026 });
});

test('a row starts on weekStart, and the week a row shows, the one holding its fourth day, holds at least 4 of its days', () => {
  for (let weekStart = 0; weekStart < 7; weekStart++) {
    for (let firstDay = 0; firstDay < 7; firstDay++) {
      const { row, week } = weekRows(weekStart, { firstDay, minimalDays: 4 });
      for (let day = dayOf(2026, 2, 1); day < dayOf(2026, 2, 15); day++) {
        const r = row(day);
        assert.ok(weekday(r) === weekStart && r <= day && day < r + 7, `row of ${day} from ${weekStart}`);
        const shown = week(r + 3).start;
        assert.ok(weekday(shown) === firstDay && shown > r - 4 && shown <= r + 3, `week of row ${r}`);
      }
    }
  }
});

test('weekStart and the rule outside their ranges throw RangeError', () => {
  for (const weekStart of [-1, 7, 1.5, Number.NaN]) assert.throws(() => weekRows(weekStart), { name: 'RangeError', message: /weekStart/ });
  assert.throws(() => weekRows(1, { firstDay: 7, minimalDays: 4 }), { name: 'RangeError', message: /firstDay/ });
  for (const minimalDays of [0, 8, 2.5]) assert.throws(() => weekRows(1, { firstDay: 1, minimalDays }), { name: 'RangeError', message: /minimalDays/ });
});
