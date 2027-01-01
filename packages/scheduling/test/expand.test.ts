// expandCalendar: a cycle longer than a week, and hours kept in another time zone, as one CalendarSpec.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { epochDayOf, expandCalendar, minuteFromCivil, startOfEpochDay, WorkCalendar, type DayHours } from '@flowact/scheduling';
import { asMinute, int, pick, rng } from './projects.ts';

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

test('hours in another zone match both clocks read a quarter of an hour at a time, over every clock change', () => {
  const zones = ['America/New_York', 'Europe/London', 'Asia/Seoul', 'Australia/Lord_Howe', 'Pacific/Apia', 'Asia/Kolkata', 'UTC', 'America/St_Johns', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'];
  const random = rng(5);
  const clocks = new Map(zones.map((zone) => [zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })]));
  const seen = new Map<string, number>();
  /** What the clock of `zone` shows at minute `t` of UTC, from `Intl` alone. */
  const shown = (t: number, zone: string): number => {
    const key = `${zone} ${t}`;
    let at = seen.get(key);
    if (at === undefined) {
      const part = Object.fromEntries(clocks.get(zone)!.formatToParts(t * 60_000).map((p) => [p.type, Number(p.value)]));
      seen.set(key, (at = Date.UTC(part['year']!, part['month']! - 1, part['day'], part['hour'], part['minute']) / 60_000));
    }
    return at;
  };
  const hours = (): DayHours => {
    if (random() < 0.2) return [];
    if (random() < 0.2) return [[0, 1440]];
    const a = int(random, 0, 40) * 15;
    const b = a + int(random, 1, 32) * 15;
    const c = b + int(random, 1, 8) * 15;
    return c < 1380 ? [[a, b], [c, random() < 0.5 ? 1440 : c + 30]] : [[a, b]];
  };
  for (let k = 0; k < 150; k++) {
    const [zone, to] = [pick(random, zones), pick(random, zones)];
    const start = at(random() < 0.5 ? 3 : 10, int(random, 1, 6));
    const end = startOfEpochDay(epochDayOf(start) + 35);
    const calendar = { week: Array.from({ length: 7 }, hours) };
    const source = new WorkCalendar(calendar);
    const got = new WorkCalendar(expandCalendar({ calendar, zone, to }, { start, end }));
    const want = new Set<number>();
    for (let t = start - 2880; t < end + 2880; t += 15) if (source.isWorking(asMinute(shown(t, zone)))) want.add(shown(t, to));
    for (let t: number = start; t < end; t += 15) assert.equal(got.isWorking(asMinute(t)), want.has(t), `${k}: ${zone} to ${to} at ${new Date(t * 60_000).toISOString()}`);
  }
});
