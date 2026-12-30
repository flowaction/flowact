import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseRule, wallTime, type WallTime } from '@flowact/recurrence';
import { draftOf, exceptionAt, keptParts, readRecurrence, type Draft, type Series } from '../src/recurrence.ts';

/** The recurring VEVENTs and VTODOs of the fixtures: DTSTART as the series reads it, RRULE and EXDATE as written. */
function fixtureSeries() {
  const out = [];
  for (const file of ['events.ics', 'todos.ics']) {
    const text = readFileSync(new URL(`../../../fixtures/contracts/icalendar/${file}`, import.meta.url), 'utf8').replace(/\r?\n[ \t]/g, '');
    for (const [, body] of text.matchAll(/^BEGIN:(?:VEVENT|VTODO)\r?\n([\s\S]*?)^END:(?:VEVENT|VTODO)/gm)) {
      const line = (name: string) => new RegExp(`^${name}((?:;[^:\\r\\n]*)?):(.*)$`, 'm').exec(body!);
      const rrule = line('RRULE')?.[2]?.trim();
      const dtstart = line('DTSTART');
      if (!rrule || !dtstart) continue;
      const params = dtstart[1]!;
      const zone = /TZID=([^;]+)/.exec(params)?.[1];
      const value = dtstart[2]!.trim();
      // The fixtures' EXDATEs are in DTSTART's TZID, the series zone, so their wall clocks are as written.
      const exdate = (line('EXDATE')?.[2]?.trim().split(',') ?? []).map(wallOf);
      const series: Series = { start: wallOf(value), form: params.includes('VALUE=DATE') ? 'date' : zone ? 'zoned' : value.endsWith('Z') ? 'zoned' : 'floating', zone: zone ?? 'UTC' };
      out.push({ uid: /^UID:(.*)$/m.exec(body!)![1]!.trim(), rrule, exdate, series });
    }
  }
  return out;
}

function wallOf(text: string): WallTime {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d))?/.exec(text)!;
  return wallTime(+m[1]!, +m[2]!, +m[3]!, +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
}

const day = (y: number, m: number, d: number) => wallTime(y, m, d);
const fixtures = fixtureSeries();
const fixture = (uid: string) => fixtures.find((f) => f.uid === uid)!;
const edit = (f: (typeof fixtures)[number], change: (d: Draft) => Draft) =>
  readRecurrence(change(draftOf(parseRule(f.rrule), f.series)), f.exdate, { rrule: f.rrule, exdate: f.exdate }, f.series);

test('every recurring fixture series reads back as written when nothing is edited', () => {
  assert.deepEqual(fixtures.map((f) => f.uid), [
    'weekly-review@contract.example',
    'year-end-freeze@contract.example',
    'monthly-demo@contract.example',
    'timesheet@contract.example',
  ]);
  for (const f of fixtures) {
    const given = { rrule: f.rrule, exdate: f.exdate };
    const read = readRecurrence(draftOf(parseRule(f.rrule), f.series), [...f.exdate].reverse(), given, f.series);
    assert.equal(read.rrule, f.rrule, `${f.uid}: the RRULE text as written, not in canonical part order`);
    assert.equal(read.exdate, given.exdate, `${f.uid}: the same EXDATE set is the given list`);
  }
});

test('an edited fixture rule saves as RFC 5545 text with every part it does not edit', () => {
  const expected: Record<string, string> = {
    'weekly-review@contract.example': 'FREQ=WEEKLY;INTERVAL=3;UNTIL=20261118T083000Z;BYDAY=MO,WE',
    'year-end-freeze@contract.example': 'FREQ=YEARLY;INTERVAL=3',
    'monthly-demo@contract.example': 'FREQ=MONTHLY;INTERVAL=3;COUNT=4;BYDAY=-1FR',
    'timesheet@contract.example': 'FREQ=WEEKLY;INTERVAL=3;COUNT=6;BYDAY=FR',
  };
  for (const f of fixtures) {
    const { rrule } = edit(f, (d) => ({ ...d, interval: 3 }));
    assert.equal(rrule, expected[f.uid], f.uid);
    assert.doesNotThrow(() => parseRule(rrule!), `${f.uid} parses as an RRULE`);
  }
});

test('an UNTIL date saves in the form of DTSTART: DATE, floating local time, or UTC through the series zone', () => {
  const until = (series: Series) =>
    readRecurrence({ freq: 'DAILY', interval: 1, weekdays: [], monthly: { kind: 'day', day: 2 }, month: 11, end: { kind: 'until', date: day(2026, 12, 2) } }, [], { rrule: null, exdate: [] }, series).rrule;
  const start = wallTime(2026, 11, 2, 9, 30);
  assert.equal(until({ start: day(2026, 11, 2), form: 'date', zone: 'UTC' }), 'FREQ=DAILY;UNTIL=20261202');
  assert.equal(until({ start, form: 'floating', zone: 'Asia/Seoul' }), 'FREQ=DAILY;UNTIL=20261202T235959', 'the last second of the day, no zone');
  assert.equal(until({ start, form: 'zoned', zone: 'Europe/Berlin' }), 'FREQ=DAILY;UNTIL=20261202T225959Z', '23:59:59 CET');
  assert.equal(until({ start, form: 'zoned', zone: 'America/New_York' }), 'FREQ=DAILY;UNTIL=20261203T045959Z', '23:59:59 EST');
  assert.equal(until({ start, form: 'zoned', zone: 'UTC' }), 'FREQ=DAILY;UNTIL=20261202T235959Z', 'a UTC DTSTART');
});

test('a last date of 9999-12-31 writes, in every form, an UNTIL that parseRule reads back to the same day', () => {
  // West of UTC the end of 9999-12-31 is in year 10000; the serializer writes the last UTC value of 9999 instead.
  const start = wallTime(2026, 11, 2, 9, 30);
  const cases: readonly [Series, WallTime, string][] = [
    [{ start, form: 'zoned', zone: 'America/Los_Angeles' }, day(9999, 12, 31), 'UNTIL=99991231T235959Z'],
    [{ start, form: 'zoned', zone: 'America/Los_Angeles' }, day(9999, 12, 30), 'UNTIL=99991231T075959Z'],
    [{ start, form: 'zoned', zone: 'Asia/Tokyo' }, day(9999, 12, 31), 'UNTIL=99991231T145959Z'],
    [{ start, form: 'floating', zone: 'America/Los_Angeles' }, day(9999, 12, 31), 'UNTIL=99991231T235959'],
    [{ start: day(2026, 11, 2), form: 'date', zone: 'America/Los_Angeles' }, day(9999, 12, 31), 'UNTIL=99991231'],
  ];
  for (const [series, last, until] of cases) {
    const draft: Draft = { freq: 'DAILY', interval: 1, weekdays: [], monthly: { kind: 'day', day: 2 }, month: 11, end: { kind: 'until', date: last } };
    const rrule = readRecurrence(draft, [], { rrule: null, exdate: [] }, series).rrule!;
    assert.equal(rrule, `FREQ=DAILY;${until}`, `${series.form} ${series.zone}`);
    assert.deepEqual(draftOf(parseRule(rrule), series).end, draft.end, `${series.form} ${series.zone}: read back as the same last date`);
  }
});

test('a given UNTIL shows as its day in the series zone and is kept until that day changes', () => {
  const f = fixture('weekly-review@contract.example');
  const draft = draftOf(parseRule(f.rrule), f.series);
  assert.deepEqual(draft.end, { kind: 'until', date: day(2026, 11, 18) }, '08:30Z is 09:30 in Berlin');
  assert.equal(edit(f, (d) => ({ ...d, end: { kind: 'until', date: day(2026, 11, 25) } })).rrule, 'FREQ=WEEKLY;UNTIL=20261125T225959Z;BYDAY=MO,WE');
});

test('an UNTIL the Scheduler cut just before an instance shows the day of the last instance it keeps', () => {
  // A following cut at the 2026-11-17 09:30 Berlin instance writes 09:29:59, one second before it.
  const rrule = 'FREQ=WEEKLY;UNTIL=20261117T082959Z;BYDAY=TU';
  const series: Series = { start: wallTime(2026, 11, 3, 9, 30), form: 'zoned', zone: 'Europe/Berlin' };
  const draft = draftOf(parseRule(rrule), series);
  assert.deepEqual(draft.end, { kind: 'until', date: day(2026, 11, 10) }, 'not 2026-11-17, the day of the instance the cut removed');
  const given = { rrule, exdate: [] };
  assert.equal(readRecurrence(draft, [], given, series).rrule, rrule, 'the shown date left as is keeps the given UNTIL');
  const picked = readRecurrence({ ...draft, end: { kind: 'until', date: day(2026, 11, 17) } }, [], given, series).rrule;
  assert.equal(picked, 'FREQ=WEEKLY;UNTIL=20261117T225959Z;BYDAY=TU', 'a last date picked on the cut day takes that day in');
  const monday = readRecurrence({ ...draft, weekdays: ['MO', 'TU'] }, [], given, series).rrule;
  assert.equal(monday, 'FREQ=WEEKLY;UNTIL=20261110T225959Z;BYDAY=MO,TU', 'an added Monday does not reach 2026-11-16, past the shown last date');
});

test('a Last date looks back as far as the last instance of the rule, and an UNTIL before the start shows its own day', () => {
  const leap: Series = { start: day(2028, 2, 29), form: 'date', zone: 'UTC' };
  assert.deepEqual(draftOf(parseRule('FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29;UNTIL=20351231'), leap).end, { kind: 'until', date: day(2032, 2, 29) });
  const series: Series = { start: wallTime(2026, 11, 3, 9, 30), form: 'zoned', zone: 'Europe/Berlin' };
  assert.deepEqual(draftOf(parseRule('FREQ=DAILY;UNTIL=20261001T000000Z'), series).end, { kind: 'until', date: day(2026, 10, 1) });
});

test('COUNT and UNTIL replace each other, and never drops both', () => {
  const f = fixture('weekly-review@contract.example');
  assert.equal(edit(f, (d) => ({ ...d, end: { kind: 'count', count: 5 } })).rrule, 'FREQ=WEEKLY;COUNT=5;BYDAY=MO,WE');
  assert.equal(edit(f, (d) => ({ ...d, end: { kind: 'never' } })).rrule, 'FREQ=WEEKLY;BYDAY=MO,WE');
  const t = fixture('timesheet@contract.example');
  assert.equal(edit(t, (d) => ({ ...d, end: { kind: 'until', date: day(2026, 12, 18) } })).rrule, 'FREQ=WEEKLY;INTERVAL=2;UNTIL=20261218;BYDAY=FR');
});

test('weekdays edit a weekly BYDAY; the same set keeps its order, and the start weekday alone stays implied', () => {
  const f = fixture('weekly-review@contract.example');
  assert.deepEqual(draftOf(parseRule(f.rrule), f.series).weekdays, ['MO', 'WE']);
  assert.equal(edit(f, (d) => ({ ...d, weekdays: ['FR', 'MO'] })).rrule, 'FREQ=WEEKLY;UNTIL=20261118T083000Z;BYDAY=FR,MO');
  assert.equal(edit(f, (d) => ({ ...d, weekdays: ['WE', 'MO'] })).rrule, f.rrule, 'unchecked and checked again');

  const series: Series = { start: wallTime(2026, 11, 4, 9), form: 'floating', zone: 'UTC' };
  const draft = draftOf(parseRule('FREQ=WEEKLY'), series);
  assert.deepEqual(draft.weekdays, ['WE'], 'a WEEKLY rule without BYDAY repeats on the start weekday, 2026-11-04');
  const read = (weekdays: Draft['weekdays']) => readRecurrence({ ...draft, weekdays }, [], { rrule: 'FREQ=WEEKLY', exdate: [] }, series).rrule;
  assert.equal(read(['WE']), 'FREQ=WEEKLY');
  assert.equal(read(['WE', 'TH']), 'FREQ=WEEKLY;BYDAY=WE,TH');
});

test('a new rule starts weekly on the start weekday and writes no BYDAY for it', () => {
  const series: Series = { start: day(2026, 11, 6), form: 'date', zone: 'UTC' };
  const draft = draftOf(undefined, series);
  assert.deepEqual(draft, { freq: 'WEEKLY', interval: 1, weekdays: ['FR'], monthly: { kind: 'day', day: 6 }, month: 11, end: { kind: 'never' } });
  assert.equal(readRecurrence(draft, [], { rrule: null, exdate: [] }, series).rrule, 'FREQ=WEEKLY');
  assert.equal(readRecurrence({ ...draft, freq: 'MONTHLY' }, [], { rrule: null, exdate: [] }, series).rrule, 'FREQ=MONTHLY', 'weekdays belong to WEEKLY');
});

test('parts the editor does not show are listed and kept, and WKST stays', () => {
  const series: Series = { start: wallTime(2026, 11, 2, 9), form: 'floating', zone: 'UTC' };
  assert.equal(keptParts(parseRule('FREQ=MONTHLY;BYDAY=-2FR'), series), 'BYDAY=-2FR');
  assert.equal(keptParts(parseRule('FREQ=YEARLY;BYDAY=-1SU'), series), 'BYDAY=-1SU', 'the last Sunday of the year');
  assert.equal(keptParts(parseRule('FREQ=WEEKLY;BYDAY=MO;BYHOUR=9,15;WKST=SU'), series), 'BYHOUR=9,15');
  assert.equal(keptParts(parseRule('FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261118T083000Z'), series), '');
  const given = 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO;BYHOUR=9,15;WKST=SU';
  const draft = draftOf(parseRule(given), series);
  assert.equal(readRecurrence({ ...draft, end: { kind: 'count', count: 8 } }, [], { rrule: given, exdate: [] }, series).rrule, 'FREQ=WEEKLY;INTERVAL=2;COUNT=8;BYDAY=MO;BYHOUR=9,15;WKST=SU');
});

test('a series that stops repeating writes no rule and no exceptions', () => {
  const f = fixture('weekly-review@contract.example');
  assert.deepEqual(readRecurrence(null, f.exdate, { rrule: f.rrule, exdate: f.exdate }, f.series), { rrule: null, exdate: [] });
  const given = { rrule: null, exdate: [day(2026, 11, 6)] };
  assert.equal(readRecurrence(null, [], given, f.series), given, 'a record read without a rule reads as given');
});

test('an exception falls on the start time of its day, and a changed set saves in date order', () => {
  const f = fixture('weekly-review@contract.example');
  assert.equal(exceptionAt(day(2026, 11, 4), f.series), wallTime(2026, 11, 4, 9, 30));
  const t = fixture('year-end-freeze@contract.example');
  assert.equal(exceptionAt(day(2028, 12, 25), t.series), day(2028, 12, 25), 'a date series takes the date');
  const list = [wallTime(2026, 11, 11, 9, 30), wallTime(2026, 11, 4, 9, 30)];
  assert.deepEqual(edit(f, (d) => d).exdate, f.exdate);
  assert.deepEqual(readRecurrence(draftOf(parseRule(f.rrule), f.series), list, { rrule: f.rrule, exdate: f.exdate }, f.series).exdate, [...list].reverse());
});

test('monthly on the 2nd Tuesday writes BYDAY=2TU; BYDAY=TU;BYSETPOS=2 shows the same pattern and stays as read when unedited', () => {
  const series: Series = { start: wallTime(2026, 11, 10, 9), form: 'floating', zone: 'UTC' };
  const second = { kind: 'weekday', nth: 2, weekday: 'TU' } as const;
  const fresh = draftOf(undefined, series);
  assert.deepEqual(fresh.monthly, { kind: 'day', day: 10 }, 'a new rule starts on the start day of the month');
  assert.equal(readRecurrence({ ...fresh, freq: 'MONTHLY', monthly: second }, [], { rrule: null, exdate: [] }, series).rrule, 'FREQ=MONTHLY;BYDAY=2TU');

  for (const rrule of ['FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2', 'FREQ=MONTHLY;BYSETPOS=2;BYDAY=TU;COUNT=3', 'FREQ=MONTHLY;BYDAY=+2TU']) {
    const draft = draftOf(parseRule(rrule), series);
    assert.deepEqual(draft.monthly, second, rrule);
    assert.equal(keptParts(parseRule(rrule), series), '', `${rrule}: no part is kept unshown`);
    const given = { rrule, exdate: [] };
    assert.equal(readRecurrence(draft, [], given, series).rrule, rrule, `${rrule}: unedited, the text as read`);
  }
  const setPos = draftOf(parseRule('FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2'), series);
  const edited = (monthly: Draft['monthly']) => readRecurrence({ ...setPos, monthly }, [], { rrule: 'FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2', exdate: [] }, series).rrule;
  assert.equal(edited({ kind: 'weekday', nth: -1, weekday: 'TU' }), 'FREQ=MONTHLY;BYDAY=-1TU');
  assert.equal(edited({ kind: 'day', day: 31 }), 'FREQ=MONTHLY;BYMONTHDAY=31');
  assert.equal(readRecurrence({ ...setPos, interval: 2 }, [], { rrule: 'FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2', exdate: [] }, series).rrule, 'FREQ=MONTHLY;INTERVAL=2;BYDAY=TU;BYSETPOS=2', 'another edit keeps the form read');
  assert.deepEqual(draftOf(parseRule('FREQ=MONTHLY;BYSETPOS=-1;BYDAY=FR'), series).monthly, { kind: 'weekday', nth: -1, weekday: 'FR' });
});

test('yearly takes a month with the day of the month or the nth weekday, and the start day writes no part', () => {
  const series: Series = { start: day(2026, 3, 15), form: 'date', zone: 'UTC' };
  const draft = draftOf(parseRule('FREQ=YEARLY'), series);
  assert.deepEqual([draft.monthly, draft.month], [{ kind: 'day', day: 15 }, 3], 'implied by DTSTART (RFC 5545 3.3.10)');
  const read = (d: Partial<Draft>, rrule = 'FREQ=YEARLY') => readRecurrence({ ...draft, ...d }, [], { rrule, exdate: [] }, series).rrule;
  assert.equal(read({}), 'FREQ=YEARLY');
  assert.equal(read({ month: 11 }), 'FREQ=YEARLY;BYMONTH=11;BYMONTHDAY=15');
  assert.equal(read({ month: 11, monthly: { kind: 'weekday', nth: 4, weekday: 'TH' } }), 'FREQ=YEARLY;BYMONTH=11;BYDAY=4TH');
  assert.equal(read({ freq: 'MONTHLY', monthly: { kind: 'day', day: 15 } }), 'FREQ=MONTHLY', 'the start day of a month is implied');
  for (const rrule of ['FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'FREQ=YEARLY;BYMONTH=11;BYDAY=TH;BYSETPOS=4', 'FREQ=YEARLY;BYMONTH=2', 'FREQ=YEARLY;BYMONTHDAY=1;BYMONTH=7']) {
    const d = draftOf(parseRule(rrule), series);
    assert.equal(keptParts(parseRule(rrule), series), '', rrule);
    assert.equal(readRecurrence(d, [], { rrule, exdate: [] }, series).rrule, rrule, `${rrule}: unedited, the text as read`);
  }
  assert.deepEqual(draftOf(parseRule('FREQ=YEARLY;BYMONTH=11;BYDAY=TH;BYSETPOS=4'), series).monthly, { kind: 'weekday', nth: 4, weekday: 'TH' });
  assert.deepEqual(draftOf(parseRule('FREQ=YEARLY;BYMONTH=2'), series).month, 2);
});

test('rules that are not one day of one month stay kept parts', () => {
  const series: Series = { start: day(2026, 3, 15), form: 'date', zone: 'UTC' };
  for (const [rrule, kept] of [
    ['FREQ=MONTHLY;BYDAY=-2FR', 'BYDAY=-2FR'],
    ['FREQ=MONTHLY;BYDAY=5MO', 'BYDAY=5MO'],
    ['FREQ=MONTHLY;BYDAY=TU', 'BYDAY=TU'],
    ['FREQ=MONTHLY;BYMONTHDAY=-1', 'BYMONTHDAY=-1'],
    ['FREQ=MONTHLY;BYMONTHDAY=1,15', 'BYMONTHDAY=1,15'],
    ['FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1', 'BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1'],
    ['FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2;BYHOUR=9,15', 'BYDAY=TU;BYHOUR=9,15;BYSETPOS=2'],
    ['FREQ=YEARLY;BYDAY=-1FR', 'BYDAY=-1FR'],
    ['FREQ=YEARLY;BYMONTHDAY=5', 'BYMONTHDAY=5'],
    ['FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30', 'BYMONTH=2;BYMONTHDAY=30'],
    ['FREQ=YEARLY;BYMONTH=3,9;BYDAY=1MO', 'BYMONTH=3,9;BYDAY=1MO'],
  ] as const) {
    assert.equal(keptParts(parseRule(rrule), series), kept, rrule);
    const d = draftOf(parseRule(rrule), series);
    assert.equal(readRecurrence({ ...d, interval: 2 }, [], { rrule, exdate: [] }, series).rrule, `${rrule.split(';')[0]};INTERVAL=2;${kept}`, rrule);
  }
});
