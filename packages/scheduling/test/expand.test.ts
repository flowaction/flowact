// expandCalendar: a cycle longer than a week, and hours kept in another time zone, as one CalendarSpec.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { epochDayOf, expandCalendar, minuteFromCivil, startOfEpochDay, WorkCalendar, type DayHours } from '@flowact/scheduling';

const at = (month: number, day: number, hour = 0) => minuteFromCivil({ year: 2026, month, day, hour });
const hoursOn = (c: WorkCalendar, month: number, day: number) => c.dayHours(epochDayOf(at(month, day)));
const work = (c: WorkCalendar, month: number, day: number) => c.workBetween(at(month, day), startOfEpochDay(epochDayOf(at(month, day)) + 1));
const nine: DayHours = [[540, 1020]];
const london = { week: [[], nine, nine, nine, nine, nine, []] as DayHours[] };

test('London hours in New York follow both clocks, also in the week they change apart', () => {
  const c = new WorkCalendar(expandCalendar({ calendar: london, zone: 'Europe/London', to: 'America/New_York' }, { start: at(10, 5), end: at(12, 1) }));
  assert.deepEqual(hoursOn(c, 10, 23), [[240, 720]]);
  for (const day of [26, 27, 28, 29, 30]) assert.deepEqual(hoursOn(c, 10, day), [[300, 780]], `10-${day}`);
  assert.deepEqual(hoursOn(c, 11, 2), [[240, 720]]);
  assert.deepEqual([24, 25, 26, 31].map((d) => work(c, 10, d)), [0, 0, 480, 0]);
  assert.equal(c.workBetween(at(10, 5), at(12, 1)), 41 * 480);
});

test('hours that cross midnight in the target zone land on both days, and an exception goes with them', () => {
  const day = epochDayOf(at(10, 7));
  const c = new WorkCalendar(expandCalendar({ calendar: { ...london, exceptions: [[day, []]] }, zone: 'Europe/London', to: 'Asia/Tokyo' }, { start: at(10, 1), end: at(10, 20) }));
  assert.deepEqual(hoursOn(c, 10, 6), [[0, 60], [1020, 1440]]);
  assert.deepEqual(hoursOn(c, 10, 7), [[0, 60]]);
  assert.deepEqual(hoursOn(c, 10, 8), [[1020, 1440]]);
});

test('an eight-day cycle holds over its edge, and past the period the first week repeats', () => {
  const night: DayHours = [[0, 360], [1320, 1440]];
  const cycle = [nine, nine, nine, nine, night, night, [], []];
  const c = new WorkCalendar(expandCalendar({ cycle, start: at(11, 2) }, { start: at(11, 2), end: at(12, 14) }));
  for (let i = 0; i < 42; i++) assert.deepEqual(c.dayHours(epochDayOf(at(11, 2)) + i), cycle[i % 8], `day ${i}`);
  const [monday, later] = [epochDayOf(at(11, 2)), epochDayOf(at(12, 14))];
  for (let i = 0; i < 7; i++) assert.deepEqual(c.dayHours(later + i), c.dayHours(monday + i));
  assert.equal(c.workBetween(at(11, 2), at(11, 18)), 2 * 6 * 480);
});

test('an empty cycle or period is refused', () => {
  assert.throws(() => expandCalendar({ cycle: [], start: at(11, 2) }, { start: at(11, 2), end: at(11, 9) }), { code: 'invalid-calendar' });
  assert.throws(() => expandCalendar({ cycle: [nine], start: at(11, 2) }, { start: at(11, 9), end: at(11, 9) }), { code: 'invalid-calendar' });
});
