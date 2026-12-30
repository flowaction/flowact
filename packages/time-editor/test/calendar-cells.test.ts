import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calendarCells } from '../src/date-grid.ts';

const DAY = 86_400_000;
const dayOf = (y: number, m: number, d: number) => Math.round(new Date(0).setUTCFullYear(y, m, d) / DAY);
const FIRST_DAY = dayOf(1, 0, 1);
const LAST_DAY = dayOf(9999, 11, 31);
/** The Gregorian month move the grid had before calendars: the same date `months` later, cut to the month's last day. */
function gregorianMonths(day: number, months: number): number {
  const d = new Date(day * DAY);
  const [y, m] = [d.getUTCFullYear(), d.getUTCMonth()];
  const last = new Date(dayOf(y, m + months + 1, 0) * DAY).getUTCDate();
  return Math.max(FIRST_DAY, Math.min(LAST_DAY, dayOf(y, m + months, Math.min(d.getUTCDate(), last))));
}
const parts = (calendar: string, day: number) =>
  Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { calendar, timeZone: 'UTC', numberingSystem: 'latn', year: 'numeric', month: 'numeric', day: 'numeric' })
      .formatToParts(day * DAY)
      .map((p) => [p.type, p.value]),
  );

test('Gregorian months and years move as the grid did before calendars, at the first and last days too', () => {
  const cells = calendarCells('gregory');
  const days = [...Array.from({ length: 3 * 366 }, (_, i) => dayOf(2023, 0, 1) + i), ...[0, 15, 40, 340].map((i) => FIRST_DAY + i), ...[0, 15, 40, 340].map((i) => LAST_DAY - i)];
  for (const day of days) {
    for (const n of [-1, 1]) {
      assert.equal(cells.addMonths(day, n), gregorianMonths(day, n), `${day} by ${n} month`);
      assert.equal(cells.addYears(day, n), gregorianMonths(day, 12 * n), `${day} by ${n} year`);
    }
  }
  assert.deepEqual([cells.start('month', dayOf(2026, 2, 16)), cells.end('month', dayOf(2026, 2, 16))], [dayOf(2026, 2, 1), dayOf(2026, 3, 1)]);
  assert.equal(cells.end('year', LAST_DAY), LAST_DAY + 1, 'cut after 9999-12-31');
});

test('persian month cells start where the Intl day part is 1 and move by Persian months and years', () => {
  const cells = calendarCells('persian');
  for (let day = dayOf(2025, 0, 1); day < dayOf(2027, 0, 1); day++) {
    const start = cells.start('month', day);
    assert.equal(parts('persian', start).day, '1', `month of ${day}`);
    assert.equal(parts('persian', start).month, parts('persian', day).month);
    assert.notEqual(parts('persian', cells.end('month', day)).month, parts('persian', day).month);
  }
  const azar15 = dayOf(2026, 11, 6);
  assert.deepEqual([parts('persian', azar15).month, parts('persian', azar15).day], ['9', '15']);
  assert.deepEqual(parts('persian', cells.addMonths(azar15, 1)), { ...parts('persian', azar15), month: '10' });
  assert.deepEqual(parts('persian', cells.addYears(azar15, -1)), { ...parts('persian', azar15), year: String(Number(parts('persian', azar15).year) - 1) });
  assert.equal(parts('persian', cells.start('year', azar15)).month, '1');
  assert.equal(cells.start('month', FIRST_DAY + 3), FIRST_DAY, 'a month starting before year 1 is cut there');
  assert.equal(cells.addMonths(FIRST_DAY + 3, -1), FIRST_DAY);
  assert.equal(cells.addMonths(LAST_DAY - 3, 1), LAST_DAY);
});

test('a year move keeps the place in a year of 13 months, and an id Intl does not know throws RangeError', () => {
  const cells = calendarCells('ethiopic');
  const day = dayOf(2026, 8, 7);
  assert.equal(parts('ethiopic', day).month, '13');
  assert.equal(parts('ethiopic', cells.addYears(day, 1)).month, '13');
  assert.equal(parts('ethiopic', cells.addMonths(day, 12)).month, '12', 'twelve months is not a year');
  assert.throws(() => calendarCells('foo'), RangeError);
});
