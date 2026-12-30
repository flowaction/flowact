// mspdiCalendars over the contract fixtures (fixtures/contracts/mspdi) and
// over calendars written here for the exception kinds the fixtures do not hold. Expected hours are written by hand.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import { mspdiCalendars, mspdiFields, readMspdi } from '@flowact/mspdi';
import { asMinute, type WorkCalendar } from '@flowact/scheduling';

const dir = new URL('../../../fixtures/contracts/mspdi/', import.meta.url);
const text = (file: string) => readFileSync(new URL(file, dir), 'utf8');

const dayStart = (iso: string) => asMinute(Date.parse(`${iso}T00:00Z`) / 60_000);
/** Work hours of each day from `first`, a Sunday, one string of seven per week. */
function weeks(cal: WorkCalendar, first: string, count: number): string[] {
  return Array.from({ length: count }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const start = dayStart(first) + (w * 7 + d) * 1440;
      return cal.workBetween(asMinute(start), asMinute(start + 1440)) / 60;
    }).join(' '),
  );
}
const MIN = 60_000;

test('calendar exceptions read into the work calendar', () => {
  const file = readMspdi(text('calendar.xml'));
  const { calendar, calendars } = mspdiCalendars(file);
  assert.deepEqual([...calendars.keys()], ['1', '2']);
  assert.equal(calendar, calendars.get('1'), 'the project CalendarUID');
  assert.deepEqual(calendar.week, [[], [[480, 720], [780, 1020]], [[480, 720], [780, 1020]], [[480, 720], [780, 1020]], [[480, 720], [780, 1020]], [[480, 720], [780, 1020]], []]);
  // Sunday to Saturday. 11-06, 11-20 and 12-04 are the alternate Friday half days, 11-07 the Saturday 09:00-13:00,
  // 11-26 the holiday, 11-27 the old-form (DayType 0) exception, 12-25 the yearly closure.
  assert.deepEqual(weeks(calendar, '2026-11-01', 8), [
    '0 8 8 8 8 4 4',
    '0 8 8 8 8 8 0',
    '0 8 8 8 8 4 0',
    '0 8 8 8 0 0 0',
    '0 8 8 8 8 4 0',
    '0 8 8 8 8 8 0',
    '0 8 8 8 8 8 0',
    '0 8 8 8 8 0 0',
  ]);
  assert.deepEqual(calendar.dayHours(dayStart('2026-11-07') / 1440), [[540, 780]]);
  assert.deepEqual(calendar.dayHours(dayStart('2026-11-06') / 1440), [[480, 720]]);
  const closure = ['2026-12-25', '2027-12-25', '2028-12-25', '2029-12-25'].map((d) => calendar.dayHours(dayStart(d) / 1440));
  assert.deepEqual(closure, [[], [], [], [[480, 720], [780, 1020]]], 'three occurrences, then the week day again');
  assert.equal(calendar.exceptionDays.length, 9);

  // Calendar 2 inherits calendar 1 and takes Wednesdays off.
  assert.deepEqual(weeks(calendars.get('2')!, '2026-11-01', 4), ['0 8 8 0 8 4 4', '0 8 8 0 8 8 0', '0 8 8 0 8 4 0', '0 8 8 0 0 0 0']);

  // The fixture table's durations come out of the task's calendar.
  const f = mspdiFields(file);
  const work = (id: string) => {
    const t = file.tasks.find((r) => r.id === id)!;
    const cal = calendars.get(f.calendar.read(t) ?? '') ?? calendar;
    return cal.workBetween(asMinute(f.start.read(t, 'UTC')!.wall / MIN), asMinute(f.end.read(t, 'UTC')!.wall / MIN)) / 60;
  };
  assert.deepEqual(['1', '2', '3'].map(work), [16, 12, 16]);
  assert.deepEqual(['1', '2', '3'].map((id) => f.duration.read(file.tasks.find((r) => r.id === id)!)! / 60), [16, 12, 16]);
});

const calendarXml = (uid: string, body: string, extra = '') => `<Calendar><UID>${uid}</UID>${extra}${body}</Calendar>`;
const weekDay = (type: number, ...times: [string, string][]) =>
  `<WeekDay><DayType>${type}</DayType><DayWorking>${times.length ? 1 : 0}</DayWorking>${times.length ? `<WorkingTimes>${times.map(([a, b]) => `<WorkingTime><FromTime>${a}</FromTime><ToTime>${b}</ToTime></WorkingTime>`).join('')}</WorkingTimes>` : ''}</WeekDay>`;
const exception = (fields: string, from: string, to?: string, ...times: [string, string][]) =>
  `<Exception><TimePeriod><FromDate>${from}T00:00:00</FromDate>${to ? `<ToDate>${to}T23:59:00</ToDate>` : ''}</TimePeriod>${fields}<DayWorking>${times.length ? 1 : 0}</DayWorking>${times.length ? `<WorkingTimes>${times.map(([a, b]) => `<WorkingTime><FromTime>${a}</FromTime><ToTime>${b}</ToTime></WorkingTime>`).join('')}</WorkingTimes>` : ''}</Exception>`;

test('every exception kind, base calendars and the project calendar choice', () => {
  const nine: [string, string] = ['09:00:00', '13:00:00'];
  const xml = `<Project><CalendarUID>99</CalendarUID><WeekStartDay>1</WeekStartDay><Calendars>
    ${calendarXml('12', `<WeekDays>${weekDay(2, ['08:00:00', '09:00:00'])}</WeekDays>`, '<IsBaseCalendar>0</IsBaseCalendar><BaseCalendarUID>13</BaseCalendarUID>')}
    ${calendarXml('13', `<WeekDays>${weekDay(3, ['08:00:00', '09:00:00'])}</WeekDays>`, '<BaseCalendarUID>12</BaseCalendarUID>')}
    ${calendarXml(
      '10',
      `<WeekDays>${weekDay(1)}${[2, 3, 4, 5, 6].map((d) => weekDay(d, ['13:00:00', '17:00:00'], ['08:00:00', '12:00:00'], ['11:00:00', '12:30:00'])).join('')}</WeekDays><Exceptions>
        ${exception('<EnteredByOccurrences>1</EnteredByOccurrences><Occurrences>2</Occurrences><Type>3</Type><MonthPosition>3</MonthPosition><MonthItem>7</MonthItem><Month>10</Month>', '2026-01-01')}
        ${exception('<Type>4</Type><Period>2</Period><MonthDay>15</MonthDay>', '2026-01-01', '2026-06-30')}
        ${exception('<Type>5</Type><Period>1</Period><MonthPosition>4</MonthPosition><MonthItem>1</MonthItem>', '2026-01-01', '2026-03-31')}
        ${exception('<Type>1</Type><Period>3</Period>', '2026-07-01', '2026-07-10')}
        ${exception('<EnteredByOccurrences>1</EnteredByOccurrences><Occurrences>3</Occurrences><Type>6</Type><Period>2</Period><DaysOfWeek>10</DaysOfWeek>', '2026-08-05', undefined, nine)}
        ${exception('<Type>8</Type>', '2026-09-01', '2026-09-02')}
        ${exception('<Type>1</Type>', '2026-10-03', '2026-10-03', ['22:00:00', '00:00:00'])}
      </Exceptions>`,
      '<IsBaseCalendar>1</IsBaseCalendar><BaseCalendarUID>-1</BaseCalendarUID>',
    )}
    ${calendarXml('11', `<WeekDays>${weekDay(2)}</WeekDays>`, '<BaseCalendarUID>10</BaseCalendarUID>')}
    ${calendarXml('14', `<WeekDays>${weekDay(2, nine)}</WeekDays>`, '<BaseCalendarUID>77</BaseCalendarUID>')}
  </Calendars></Project>`;
  const { calendar, calendars } = mspdiCalendars(readMspdi(xml));
  assert.equal(calendar, calendars.get('10'), 'CalendarUID 99 is no calendar, so the first base calendar');
  assert.deepEqual(calendar.week[1], [[480, 750], [780, 1020]], 'unsorted, overlapping working times merge');
  assert.deepEqual(calendar.week[0], [], 'Sunday has DayWorking 0');
  assert.deepEqual(calendar.week[6], [], 'Saturday is defined nowhere: a day off');
  const days = (cal: WorkCalendar) => cal.exceptionDays.map((d) => new Date(d * 86_400_000).toISOString().slice(0, 10));
  assert.deepEqual(days(calendar), [
    '2026-01-15', // monthly on the 15th, every second month
    '2026-01-30', // the last weekday of each month
    '2026-02-27',
    '2026-03-15',
    '2026-03-31',
    '2026-05-15',
    '2026-07-01', // every third day
    '2026-07-04',
    '2026-07-07',
    '2026-07-10',
    '2026-08-05', // Mondays and Wednesdays every second week from Monday 08-03, three times
    '2026-08-17',
    '2026-08-19',
    '2026-09-01', // Type 8 is the plain date range
    '2026-09-02',
    '2026-10-03', // 22:00 to midnight
    '2026-11-26', // the fourth Thursday of November, twice
    '2027-11-25',
  ]);
  assert.deepEqual(calendar.dayHours(dayStart('2026-08-17') / 1440), [[540, 780]]);
  assert.deepEqual(calendar.dayHours(dayStart('2026-10-03') / 1440), [[1320, 1440]]);

  const child = calendars.get('11')!;
  assert.deepEqual(child.week.slice(1, 3), [[], [[480, 750], [780, 1020]]], 'its own Monday, Tuesday from the base');
  assert.deepEqual(child.exceptionDays, calendar.exceptionDays, 'base exceptions carry over');
  assert.deepEqual(calendars.get('12')!.week.slice(1, 3), [[[480, 540]], []], 'a base cycle is no base');
  assert.deepEqual(calendars.get('13')!.week.slice(1, 3), [[], [[480, 540]]]);
  assert.deepEqual(calendars.get('14')!.week.slice(0, 3), [[], [[540, 780]], []], 'a missing base is no base');

  const none = mspdiCalendars(readMspdi('<Project><Name>none</Name></Project>'));
  assert.deepEqual([none.calendars.size, none.calendar.week[3]], [0, [[0, 1440]]], 'no calendar: all day every day');
  const first = mspdiCalendars(readMspdi(`<Project><Calendars>${calendarXml('5', `<WeekDays>${weekDay(2, nine)}</WeekDays>`, '<IsBaseCalendar>0</IsBaseCalendar>')}</Calendars></Project>`));
  assert.equal(first.calendar, first.calendars.get('5'), 'no base calendar: the first');
});

test('repeating exceptions stop 100 years after FromDate and read in under 1 s', () => {
  const iso = (d: number) => new Date(d * 86_400_000).toISOString().slice(0, 10);
  const timed = (xml: string) => {
    const file = readMspdi(xml);
    const t = performance.now();
    const read = mspdiCalendars(file);
    const ms = performance.now() - t;
    timing.ok(ms < 1000, `read in ${ms.toFixed(0)} ms`);
    return read;
  };
  const count = (fields: string) => exception(`<EnteredByOccurrences>1</EnteredByOccurrences>${fields}`, '2026-01-05');
  const project = (calendars: string) => `<Project><CalendarUID>1</CalendarUID><Calendars>${calendars}</Calendars></Project>`;

  const positions = timed(project(calendarXml('1', `<Exceptions>${[0, 1, 2, 3].map((p) => count(`<Occurrences>999999</Occurrences><Type>5</Type><MonthPosition>${p}</MonthPosition><MonthItem>0</MonthItem>`)).join('')}</Exceptions>`)));
  const monthly = positions.calendar.exceptionDays;
  assert.deepEqual([monthly.length, iso(monthly[0]!), iso(monthly.at(-1)!)], [4800, '2026-02-01', '2126-01-04'], 'the first four days of each month, February 2026 to January 2126');

  const daily = timed(project(
    calendarXml('1', `<Exceptions>${count('<Occurrences>9999999</Occurrences><Type>1</Type>')}</Exceptions>`) +
      [2, 3, 4, 5, 6].map((u) => calendarXml(String(u), '', '<BaseCalendarUID>1</BaseCalendarUID>')).join(''),
  ));
  for (const cal of daily.calendars.values()) {
    assert.deepEqual([cal.exceptionDays.length, iso(cal.exceptionDays[0]!), iso(cal.exceptionDays.at(-1)!)], [36524, '2026-01-05', '2126-01-04']);
  }

  const yearly = timed(project(calendarXml('1', `<Exceptions>${exception('<Type>2</Type><Month>11</Month><MonthDay>25</MonthDay>', '2026-01-01', '9999-12-31')}</Exceptions>`)));
  assert.deepEqual([yearly.calendar.exceptionDays.length, iso(yearly.calendar.exceptionDays.at(-1)!)], [100, '2125-12-25'], 'a ToDate past the bound');
});

test('WorkWeeks period hours apply inside the period', () => {
  const file = readMspdi(text('workweeks.xml'));
  const { calendar } = mspdiCalendars(file);
  assert.deepEqual(calendar.week[1], [[480, 720], [780, 1020]], 'the default week stays');
  // Sunday to Saturday. 11-09..11-13 is the long-day week with Friday off (ToDate 11-13 counts), 11-12 the closure
  // exception winning over it, 11-16 the one-day training week whose FromDate and ToDate are the same day.
  assert.deepEqual(weeks(calendar, '2026-11-01', 3), ['0 8 8 8 8 8 0', '0 9 9 9 0 0 0', '0 3 8 8 8 8 0']);
  assert.deepEqual(calendar.dayHours(dayStart('2026-11-16') / 1440), [[840, 1020]]);
  const f = mspdiFields(file);
  const t = file.tasks[0]!;
  const work = calendar.workBetween(asMinute(f.start.read(t, 'UTC')!.wall / MIN), asMinute(f.end.read(t, 'UTC')!.wall / MIN));
  assert.deepEqual([work / 60, f.duration.read(t)! / 60], [30, 30], 'the fixture task duration comes out of the work weeks');
});

const workWeek = (from: string, to: string | undefined, days: string, wrap = false) =>
  `<WorkWeek><TimePeriod><FromDate>${from}T00:00:00</FromDate>${to ? `<ToDate>${to}T23:59:00</ToDate>` : ''}</TimePeriod>${wrap ? `<WeekDays>${days}</WeekDays>` : days}</WorkWeek>`;

test('overlapping, inherited and odd WorkWeeks read without throwing', () => {
  const nine: [string, string] = ['09:00:00', '13:00:00'];
  const eight: [string, string] = ['08:00:00', '16:00:00'];
  const base = `<WeekDays>${[2, 3, 4, 5, 6].map((d) => weekDay(d, eight)).join('')}</WeekDays>`;
  const xml = `<Project><CalendarUID>1</CalendarUID><Calendars>
    ${calendarXml('1', `${base}<WorkWeeks>
      ${workWeek('2026-11-02', '2026-11-13', weekDay(2, nine) + weekDay(3, nine))}
      ${workWeek('2026-11-09', '2026-11-10', weekDay(2), true)}
      ${workWeek('2026-11-16', undefined, weekDay(2))}
      ${workWeek('2026-11-20', '2026-11-19', weekDay(6))}
      ${workWeek('2026-11-23', '2026-11-27', '<WeekDay><DayType>2</DayType><DayWorking>1</DayWorking></WeekDay>' + weekDay(3))}
    </WorkWeeks>`)}
    ${calendarXml('2', `<WorkWeeks>${workWeek('2026-11-03', '2026-11-03', weekDay(3, ['10:00:00', '12:00:00']))}</WorkWeeks>`, '<BaseCalendarUID>1</BaseCalendarUID>')}
  </Calendars></Project>`;
  const { calendars } = mspdiCalendars(readMspdi(xml));
  // 11-02..11-13 Monday and Tuesday 4 h; the later WorkWeek on 11-09..11-10 (inside WeekDays) wins there and takes Monday
  // off. No ToDate and ToDate before FromDate are not read. A working day with no WorkingTimes keeps the week's hours.
  assert.deepEqual(weeks(calendars.get('1')!, '2026-11-01', 4), ['0 4 4 8 8 8 0', '0 0 8 8 8 8 0', '0 8 8 8 8 8 0', '0 8 0 8 8 8 0']);
  // Calendar 2 inherits calendar 1's week and work weeks; its own one-day week replaces 11-03 only.
  assert.deepEqual(weeks(calendars.get('2')!, '2026-11-01', 2), ['0 4 2 8 8 8 0', '0 0 8 8 8 8 0']);

  const far = mspdiCalendars(readMspdi(`<Project><Calendars>${calendarXml('1', `${base}<WorkWeeks>${workWeek('2026-01-01', '9999-12-31', weekDay(2))}</WorkWeeks>`)}</Calendars></Project>`));
  const days = far.calendar.exceptionDays;
  assert.deepEqual([days.length, new Date(days.at(-1)! * 86_400_000).toISOString().slice(0, 10)], [36524, '2125-12-31'], 'stops 100 years after FromDate');
});

test('any ToDate time of day counts its whole day', () => {
  const eight: [string, string] = ['08:00:00', '16:00:00'];
  const base = `<WeekDays>${[2, 3, 4, 5, 6].map((d) => weekDay(d, eight)).join('')}</WeekDays>`;
  // A WorkWeek ending 11-03 at midnight and an Exception ending 11-12 at noon both still cover that day.
  const week = workWeek('2026-11-02', '2026-11-03', weekDay(2) + weekDay(3)).replace('T23:59:00', 'T00:00:00');
  const off = exception('<Type>1</Type>', '2026-11-11', '2026-11-12').replace('T23:59:00', 'T12:00:00');
  const xml = `<Project><Calendars>${calendarXml('1', `${base}<WorkWeeks>${week}</WorkWeeks><Exceptions>${off}</Exceptions>`)}</Calendars></Project>`;
  assert.deepEqual(weeks(mspdiCalendars(readMspdi(xml)).calendar, '2026-11-01', 2), ['0 0 0 8 8 8 0', '0 8 8 0 0 8 0']);
});

test('resource calendars and max units', () => {
  const xml = text('assignments.xml')
    .replace('<MaxUnits>1</MaxUnits>', '<MaxUnits>1</MaxUnits><CalendarUID>1</CalendarUID>')
    .replace('<MaxUnits>0.5</MaxUnits>', '<MaxUnits>0.5</MaxUnits><CalendarUID>-1</CalendarUID>')
    .replace('<MaterialLabel>m3</MaterialLabel>', '<MaterialLabel>m3</MaterialLabel><CalendarUID>7</CalendarUID>');
  const file = readMspdi(xml);
  const { resources } = mspdiCalendars(file);
  assert.deepEqual(file.resources.map((r) => [r.id, resources.calendar(r), resources.capacity(r)]), [
    ['1', '1', 1],
    ['2', undefined, 0.5],
    ['3', undefined, undefined],
  ]);
});
