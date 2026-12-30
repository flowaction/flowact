// Import of the contract fixtures (fixtures/contracts/icalendar).
// Expected values are worked out by hand from the fixture lines and the zones' offsets on those dates, not read back
// through the adapter.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { icsFields, icsText, readIcs, writeIcs, type IcsComponent, type IcsRecord } from '@flowact/icalendar';
import type { TimeValue, WallTime } from '@flowact/time';

const dir = new URL('../../../fixtures/contracts/icalendar/', import.meta.url);
const bytes = (file: string) => new Uint8Array(readFileSync(new URL(file, dir)));
const events = readIcs(bytes('events.ics'));
const todos = readIcs(bytes('todos.ics'));
const records = [...events.records, ...todos.records];
const byId = (id: string) => records.find((r) => r.id === id)!;
const SEOUL = 'Asia/Seoul';
const shown = (v: TimeValue | null | undefined) => (v ? new Date(v.wall).toISOString().slice(0, v.dateOnly ? 10 : 16).replace('T', ' ') : v);
const at = (text: string, dateOnly = false): TimeValue => ({ wall: Date.parse(`${dateOnly ? `${text}T00:00` : text.replace(' ', 'T')}Z`) as WallTime, dateOnly });
const id = (uid: string) => `${uid}@contract.example`;

// Seoul is UTC+9 all year. Berlin is UTC+2 until 2026-10-25 and UTC+1 after; New York UTC-4 until 2026-11-01.
const EXPECTED: [string, string | null, string | null][] = [
  [id('weekly-review'), '2026-10-19 16:30', '2026-10-19 17:30'],
  [`${id('weekly-review')} 20261104T093000`, '2026-11-05 22:00', '2026-11-05 23:00'],
  [id('offsite'), '2026-11-23', '2026-11-25'],
  [id('year-end-freeze'), '2026-12-25', null],
  [id('focus-block'), '2026-11-10 12:00', '2026-11-10 13:30'],
  [id('release-cut'), '2026-11-13 00:00', null],
  [id('monthly-demo'), '2026-10-31 05:00', '2026-10-31 06:00'],
  [id('support-rotation'), '2026-12-01 18:00', '2026-12-01 20:00'],
  [id('spec-draft'), '2026-11-16', '2026-11-26'],
  [id('vendor-reply'), null, '2026-11-21 01:00'],
  [id('review-pass'), '2026-11-23 17:00', '2026-11-25 17:00'],
  [id('inbox-cleanup'), null, null],
  [id('timesheet'), '2026-11-06', '2026-11-06'],
  [id('desk-move'), null, '2026-11-30 17:00'],
];

test('every VEVENT and VTODO of both fixtures is a record, the override keyed by UID and RECURRENCE-ID', () => {
  assert.deepEqual(records.map((r) => r.id), EXPECTED.map(([i]) => i));
  assert.deepEqual(records.map((r) => r.name), [...Array(8).fill('VEVENT'), ...Array(6).fill('VTODO')]);
});

test('start and end read in the display zone: TZID, UTC and floating times, inclusive date ends, DURATION ends', () => {
  for (const [rid, start, end] of EXPECTED) {
    const r = byId(rid);
    assert.equal(shown(icsFields.start.read(r, SEOUL)), start, `${rid} start`);
    assert.equal(shown(icsFields.end.read(r, SEOUL)), end, `${rid} end`);
  }
});

test('a floating time is the same wall clock in every zone; a TZID time is not', () => {
  for (const zone of ['UTC', 'America/New_York', SEOUL]) assert.equal(shown(icsFields.start.read(byId(id('focus-block')), zone)), '2026-11-10 12:00');
  assert.equal(shown(icsFields.start.read(byId(id('weekly-review')), 'UTC')), '2026-10-19 07:30');
});

test('the original zone of a start: the TZID zone, UTC for the Z form, none for floating and dates', () => {
  const zone = (uid: string) => icsFields.start.zone(byId(id(uid)));
  assert.deepEqual(['weekly-review', 'monthly-demo', 'release-cut', 'focus-block', 'offsite'].map(zone), ['Europe/Berlin', 'America/New_York', 'UTC', undefined, undefined]);
});

test('DURATION days are nominal: a day across a DST change keeps the wall clock, not 24 hours', () => {
  const [r] = readIcs(['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:x', 'DTSTART;TZID=Europe/Berlin:20261024T090000', 'DURATION:P1D', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')).records;
  assert.equal(shown(icsFields.end.read(r!, 'UTC')), '2026-10-25 08:00');
});

test('recurrence: RRULE as written, EXDATE, RDATE and RECURRENCE-ID as wall clocks in the zone asked for', () => {
  const series = byId(id('weekly-review'));
  assert.equal(icsFields.rrule(series), 'FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261118T083000Z');
  assert.deepEqual(icsFields.exdate(series, 'Europe/Berlin')?.map((w) => shown({ wall: w, dateOnly: false })), ['2026-10-28 09:30', '2026-11-11 09:30']);
  assert.deepEqual(icsFields.exdate(series, 'UTC')?.map((w) => shown({ wall: w, dateOnly: false })), ['2026-10-28 08:30', '2026-11-11 08:30']);
  assert.deepEqual(icsFields.exdate(byId(id('year-end-freeze')), SEOUL)?.map((w) => shown({ wall: w, dateOnly: true })), ['2027-12-25']);
  const rid = icsFields.recurrenceId(byId(`${id('weekly-review')} 20261104T093000`), 'Europe/Berlin');
  assert.deepEqual(rid && { series: rid.series, start: shown({ wall: rid.start, dateOnly: false }) }, { series: id('weekly-review'), start: '2026-11-04 09:30' });
  assert.equal(icsFields.recurrenceId(series, 'UTC'), undefined);
  assert.equal(icsFields.exdate(byId(id('offsite')), 'UTC'), undefined);
  assert.deepEqual(icsFields.rdate(byId(id('support-rotation')), SEOUL)?.map((w) => shown({ wall: w, dateOnly: false })), ['2026-12-15 22:00', '2026-12-22 18:00'], 'a PERIOD reads as its start');
  assert.equal(icsFields.rdate(series, 'UTC'), undefined);
});

test('documented limits: RANGE=THISANDFUTURE reads as a one-instance override, and one instant in Z and TZID form is two ids', () => {
  // A daily 09:00 Berlin series from 11-02 (UTC+1): the 11-03 override says RANGE=THISANDFUTURE; 11-05 is overridden twice.
  const text = [
    ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//flowact//limits//EN'],
    ['BEGIN:VEVENT', 'UID:s', 'DTSTAMP:20261101T000000Z', 'DTSTART;TZID=Europe/Berlin:20261102T090000', 'DTEND;TZID=Europe/Berlin:20261102T100000', 'RRULE:FREQ=DAILY;COUNT=5', 'END:VEVENT'],
    ['BEGIN:VEVENT', 'UID:s', 'DTSTAMP:20261101T000000Z', 'RECURRENCE-ID;RANGE=THISANDFUTURE;TZID=Europe/Berlin:20261103T090000', 'DTSTART;TZID=Europe/Berlin:20261103T110000', 'DTEND;TZID=Europe/Berlin:20261103T120000', 'END:VEVENT'],
    ['BEGIN:VEVENT', 'UID:s', 'DTSTAMP:20261101T000000Z', 'RECURRENCE-ID:20261105T080000Z', 'DTSTART;TZID=Europe/Berlin:20261105T130000', 'DTEND;TZID=Europe/Berlin:20261105T140000', 'END:VEVENT'],
    ['BEGIN:VEVENT', 'UID:s', 'DTSTAMP:20261101T000000Z', 'RECURRENCE-ID;TZID=Europe/Berlin:20261105T090000', 'DTSTART;TZID=Europe/Berlin:20261105T150000', 'DTEND;TZID=Europe/Berlin:20261105T160000', 'END:VEVENT'],
    ['END:VCALENDAR', ''],
  ].flat().join('\r\n');
  const { records } = readIcs(text);
  assert.deepEqual(records.map((r) => r.id), ['s', 's 20261103T090000', 's 20261105T080000Z', 's 20261105T090000']);
  const rid = (r: IcsRecord) => {
    const v = icsFields.recurrenceId(r, 'Europe/Berlin');
    return v && { series: v.series, start: shown({ wall: v.start, dateOnly: false }) };
  };
  assert.deepEqual(records.slice(1).map(rid), [
    { series: 's', start: '2026-11-03 09:00' },
    { series: 's', start: '2026-11-05 09:00' },
    { series: 's', start: '2026-11-05 09:00' },
  ]);
});

test('a cancelled override reads as a removed instance and writes back byte-identical', () => {
  // RFC 5546 3.2.5 cancels one instance with its RECURRENCE-ID; RFC 5545 3.8.1.11 STATUS:CANCELLED marks it, in any case (section 2).
  const text = [
    ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//flowact//cancel//EN'],
    ['BEGIN:VEVENT', 'UID:s', 'DTSTAMP:20261101T000000Z', 'DTSTART;TZID=Europe/Berlin:20261102T090000', 'DTEND;TZID=Europe/Berlin:20261102T100000', 'RRULE:FREQ=DAILY;COUNT=5', 'STATUS:CANCELLED', 'END:VEVENT'],
    ['BEGIN:VEVENT', 'UID:s', 'DTSTAMP:20261101T000000Z', 'RECURRENCE-ID;TZID=Europe/Berlin:20261103T090000', 'DTSTART;TZID=Europe/Berlin:20261103T090000', 'DTEND;TZID=Europe/Berlin:20261103T100000', 'STATUS:CANCELLED', 'END:VEVENT'],
    ['BEGIN:VEVENT', 'UID:s', 'DTSTAMP:20261101T000000Z', 'RECURRENCE-ID;TZID=Europe/Berlin:20261104T090000', 'DTSTART;TZID=Europe/Berlin:20261104T090000', 'DTEND;TZID=Europe/Berlin:20261104T100000', 'status:Cancelled', 'END:VEVENT'],
    ['BEGIN:VEVENT', 'UID:s', 'DTSTAMP:20261101T000000Z', 'RECURRENCE-ID;TZID=Europe/Berlin:20261105T090000', 'DTSTART;TZID=Europe/Berlin:20261105T110000', 'DTEND;TZID=Europe/Berlin:20261105T120000', 'STATUS:CONFIRMED', 'END:VEVENT'],
    ['BEGIN:VEVENT', 'UID:s', 'DTSTAMP:20261101T000000Z', 'RECURRENCE-ID;TZID=Europe/Berlin:20261106T090000', 'DTSTART;TZID=Europe/Berlin:20261106T110000', 'DTEND;TZID=Europe/Berlin:20261106T120000', 'END:VEVENT'],
    ['END:VCALENDAR', ''],
  ].flat().join('\r\n');
  const file = readIcs(text);
  assert.deepEqual(file.records.map(icsFields.instanceRemoved), [false, true, true, false, false], 'a cancelled series without RECURRENCE-ID is not a removed instance');
  assert.equal(writeIcs(file, file.records), text);
});

test('text properties lose their escapes, and a fold inside a UTF-8 character is undone on bytes', () => {
  const r = byId(id('focus-block'));
  assert.equal(icsText(r, 'SUMMARY'), 'Focus block after lunch: no meetings or alerts, 2 hours at the café to tidy the design notes');
  assert.equal(icsText(r, 'LOCATION'), 'Room 4, east wing');
  assert.equal(icsText(r, 'DESCRIPTION'), 'Agenda\n1. Scope, budget; risks\n2. Shared folder C:\\plans\\2026 (open at 12:00)\nThis description is long enough to fold more than once at 75 octets.');
  assert.equal(icsText(r, 'COLOR'), undefined);
});

/** The content lines the tree holds, BEGIN and END around each component. */
const lines = (c: IcsComponent): string[] => [`BEGIN:${c.name}`, ...c.properties, ...c.components.flatMap(lines), `END:${c.name}`];
/** The file's content lines, unfolded on octets independently of the adapter. */
const unfolded = (file: string) => Buffer.from(readFileSync(new URL(file, dir), 'latin1').replace(/\r\n[ \t]/g, ''), 'latin1').toString('utf8').split('\r\n').filter(Boolean);

test('every unfolded content line is kept as written, in file order, VTIMEZONE, VALARM and X- lines included', () => {
  for (const [file, parsed] of [['events.ics', events], ['todos.ics', todos]] as const) {
    assert.deepEqual(parsed.calendars.flatMap(lines), unfolded(file), file);
    assert.ok(parsed.records.every((r) => parsed.calendars[0]!.components.includes(r)), `${file}: records are the calendar's own components`);
  }
  assert.ok(byId(id('focus-block')).properties.includes('X-SAMPLE-NOTE:kept verbatim on export'));
});

/** `r` with one line replaced, for comparing a write against the record it started from. */
const replaced = (r: IcsRecord, from: string, to: string | null) => {
  const i = r.properties.indexOf(from);
  assert.ok(i >= 0, `${r.id} has ${from}`);
  return { ...r, properties: to === null ? r.properties.toSpliced(i, 1) : r.properties.toSpliced(i, 1, to) };
};

test('writing back the value just read changes nothing, for every start and end', () => {
  for (const r of records) {
    for (const f of [icsFields.start, icsFields.end]) {
      const v = f.read(r, SEOUL);
      if (v) assert.deepEqual(f.write(r, v, SEOUL), r, r.id);
    }
  }
});

test('an edited time keeps its form: TZID wall clock, UTC, floating, VALUE=DATE, and only that line changes', () => {
  const cases: [string, 'start' | 'end', TimeValue, string, string][] = [
    [id('weekly-review'), 'start', at('2026-10-19 17:30'), 'DTSTART;TZID=Europe/Berlin:20261019T093000', 'DTSTART;TZID=Europe/Berlin:20261019T103000'],
    [id('monthly-demo'), 'end', at('2026-10-31 07:00'), 'DTEND;TZID=America/New_York:20261030T170000', 'DTEND;TZID=America/New_York:20261030T180000'],
    [id('release-cut'), 'start', at('2026-11-13 01:00'), 'DTSTART:20261112T150000Z', 'DTSTART:20261112T160000Z'],
    [id('focus-block'), 'start', at('2026-11-10 13:00'), 'DTSTART:20261110T120000', 'DTSTART:20261110T130000'],
    [id('desk-move'), 'end', at('2026-11-30 18:00'), 'DUE:20261130T170000', 'DUE:20261130T180000'],
    [id('offsite'), 'start', at('2026-11-24', true), 'DTSTART;VALUE=DATE:20261123', 'DTSTART;VALUE=DATE:20261124'],
    [id('offsite'), 'end', at('2026-11-26', true), 'DTEND;VALUE=DATE:20261126', 'DTEND;VALUE=DATE:20261127'],
    [id('spec-draft'), 'end', at('2026-11-27', true), 'DUE;VALUE=DATE:20261127', 'DUE;VALUE=DATE:20261128'],
    [id('review-pass'), 'end', at('2026-11-26 17:00'), 'DURATION:P2D', 'DURATION:P3D'],
    [id('focus-block'), 'end', at('2026-11-10 14:00'), 'DURATION:PT1H30M', 'DURATION:PT2H'],
    [id('support-rotation'), 'end', at('2026-12-02 20:30'), 'DURATION:PT2H', 'DURATION:P1DT2H30M'],
  ];
  for (const [rid, f, value, from, to] of cases) {
    const r = byId(rid);
    assert.deepEqual(icsFields[f].write(r, value, SEOUL), replaced(r, from, to), `${rid} ${f}`);
  }
});

test('a DTSTART edit on a DURATION record keeps the duration, so the end moves with it', () => {
  const r = icsFields.start.write(byId(id('focus-block')), at('2026-11-10 15:00'), SEOUL);
  assert.equal(shown(icsFields.end.read(r, SEOUL)), '2026-11-10 16:30');
});

test("clearing removes the property; a property added beside its pair takes the pair's form, else UTC or VALUE=DATE", () => {
  const vendor = byId(id('vendor-reply'));
  assert.deepEqual(icsFields.end.write(vendor, null, SEOUL), replaced(vendor, 'DUE;TZID=Europe/Berlin:20261120T170000', null));
  assert.equal(icsFields.start.write(vendor, at('2026-11-20 09:00'), SEOUL).properties.at(-1), 'DTSTART;TZID=Europe/Berlin:20261120T010000');
  const cleanup = byId(id('inbox-cleanup'));
  assert.equal(icsFields.end.write(cleanup, at('2026-11-14', true), SEOUL).properties.at(-1), 'DUE;VALUE=DATE:20261115');
  assert.equal(icsFields.start.write(cleanup, at('2026-11-14 09:00'), SEOUL).properties.at(-1), 'DTSTART:20261114T000000Z');
  assert.equal(icsFields.end.write(cleanup, null, SEOUL), cleanup);
  const added = (uid: string, value: TimeValue) => icsFields.end.write(byId(id(uid)), value, SEOUL).properties.at(-1);
  assert.equal(added('year-end-freeze', at('2026-12-26', true)), 'DTEND;VALUE=DATE:20261227');
  assert.equal(added('release-cut', at('2026-11-13 02:00')), 'DTEND:20261112T170000Z');
});

test('a write that would leave the start and end with different value types throws RangeError (RFC 5545 3.8.2.2)', () => {
  const refused: [string, 'start' | 'end', TimeValue][] = [
    ['offsite', 'start', at('2026-11-23 10:00')],
    ['offsite', 'end', at('2026-11-25 18:00')],
    ['weekly-review', 'end', at('2026-10-19', true)],
    ['monthly-demo', 'start', at('2026-10-31', true)],
    ['focus-block', 'end', at('2026-11-11', true)],
    ['focus-block', 'start', at('2026-11-10', true)],
    ['review-pass', 'end', at('2026-11-26', true)],
    ['spec-draft', 'end', at('2026-11-27 12:00')],
    ['year-end-freeze', 'end', at('2026-12-26 12:00')],
    ['year-end-freeze', 'start', at('2026-12-25 09:00')],
  ];
  for (const [uid, f, value] of refused) assert.throws(() => icsFields[f].write(byId(id(uid)), value, SEOUL), RangeError, `${uid} ${f}`);
});

test('a lone start or end switches between a date and a time, moving VALUE=DATE and TZID with the value', () => {
  const cut = byId(id('release-cut'));
  assert.deepEqual(icsFields.start.write(cut, at('2026-11-13', true), SEOUL), replaced(cut, 'DTSTART:20261112T150000Z', 'DTSTART;VALUE=DATE:20261113'));
  const [day] = readIcs('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:d\r\nDTSTART;VALUE=DATE:20261123\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n').records;
  assert.deepEqual(icsFields.start.write(day!, at('2026-11-23 10:00'), SEOUL), replaced(day!, 'DTSTART;VALUE=DATE:20261123', 'DTSTART:20261123T100000'));
  const vendor = byId(id('vendor-reply'));
  assert.deepEqual(icsFields.end.write(vendor, at('2026-11-20', true), SEOUL), replaced(vendor, 'DUE;TZID=Europe/Berlin:20261120T170000', 'DUE;VALUE=DATE:20261121'));
});

test('a VEVENT keeps its DTSTART, and a DURATION keeps the DTSTART it counts from', () => {
  assert.throws(() => icsFields.start.write(byId(id('offsite')), null, SEOUL), RangeError);
  assert.throws(() => icsFields.start.write(byId(id('review-pass')), null, SEOUL), RangeError);
  const spec = byId(id('spec-draft'));
  assert.deepEqual(icsFields.start.write(spec, null, SEOUL), replaced(spec, 'DTSTART;VALUE=DATE:20261116', null));
});

test('a TZID the runtime does not take reads as unreadable and refuses a write with RangeError', () => {
  const [r] = readIcs('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:m\r\nDTSTART;TZID=Mars/Olympus_Mons:20261019T093000\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n').records;
  assert.equal(icsFields.start.read(r!, SEOUL), undefined);
  assert.equal(icsFields.start.zone(r!), undefined);
  assert.throws(() => icsFields.start.write(r!, at('2026-10-19 10:00'), SEOUL), RangeError);
});

test('an end before a DURATION record start is refused', () => {
  assert.throws(() => icsFields.end.write(byId(id('focus-block')), at('2026-11-10 11:00'), SEOUL), RangeError);
});

test('a string input with LF line ends and a BOM reads the same records', () => {
  const text = `\uFEFF${readFileSync(new URL('todos.ics', dir), 'utf8').replaceAll('\r\n', '\n')}`;
  assert.deepEqual(readIcs(text).records, todos.records);
});

test('malformed input throws SyntaxError', () => {
  const wrap = (...body: string[]) => ['BEGIN:VCALENDAR', ...body, 'END:VCALENDAR'].join('\r\n');
  for (const bad of [
    'BEGIN:VEVENT\r\nUID:a\r\nEND:VEVENT',
    wrap('BEGIN:VEVENT', 'UID:a', 'END:VTODO'),
    wrap('BEGIN:VEVENT', 'DTSTART:20261019T093000', 'END:VEVENT'),
    wrap('BEGIN:VEVENT', 'UID:a', 'END:VEVENT', 'BEGIN:VEVENT', 'UID:a', 'END:VEVENT'),
    'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a\r\nEND:VEVENT',
    'no colon here',
  ]) assert.throws(() => readIcs(bad), SyntaxError, bad);
});

test('two VCALENDAR objects in one input are two calendars holding the records of both, written back as read', () => {
  const joined = new Uint8Array([...bytes('events.ics'), ...bytes('todos.ics')]);
  const both = readIcs(joined);
  assert.deepEqual(both.calendars, [...events.calendars, ...todos.calendars]);
  assert.deepEqual(both.records.map((r) => r.id), records.map((r) => r.id));
  assert.deepEqual(readIcs(writeIcs(both, both.records)), both);
});

test('an empty input, and one that is only a BOM, read as no calendar and no record', () => {
  for (const input of ['', '﻿', new Uint8Array(0), new Uint8Array([0xef, 0xbb, 0xbf])]) {
    assert.deepEqual(readIcs(input), { calendars: [], records: [], unreadable: [] }, JSON.stringify(input));
  }
});

const calendar = (...body: string[]) => ['BEGIN:VCALENDAR', ...body, 'END:VCALENDAR', ''].join('\r\n');
const event = (...body: string[]) => calendar('BEGIN:VEVENT', ...body, 'END:VEVENT');
const only = (input: string | Uint8Array) => readIcs(input).records[0]!;
const toSecond = (v: TimeValue | null | undefined) => (v ? new Date(v.wall).toISOString().slice(0, 19).replace('T', ' ') : v);

// Apple writes an unescaped `\;` in a parameter of X-APPLE-STRUCTURED-LOCATION, so the line is not a content line.
test('a line that is not a content line stays as written, is listed, and does not refuse the file', () => {
  const apple = 'X-APPLE-STRUCTURED-LOCATION;VALUE=URI;X-TITLE=Main 1\\; Linz:geo:48.3,14.2';
  const text = event('UID:loc', 'DTSTART:20261116T090000', apple, 'SUMMARY:After the bad line');
  const file = readIcs(text);
  const r = file.records[0]!;
  assert.deepEqual(file.unreadable, [{ line: 5, text: apple, name: 'X-APPLE-STRUCTURED-LOCATION', component: r }]);
  assert.deepEqual(r.properties, ['UID:loc', 'DTSTART:20261116T090000', apple, 'SUMMARY:After the bad line']);
  assert.equal(toSecond(icsFields.start.read(r, 'UTC')), '2026-11-16 09:00:00');
  assert.equal(icsText(r, 'SUMMARY'), 'After the bad line');
  assert.equal(writeIcs(file, file.records), text, 'an unedited file writes back unchanged');
});

test('an unreadable line that carries a value is reported on its component, and the value is not guessed', () => {
  const file = readIcs(event('UID:bad-start', 'DTSTART;TZID=Europe/Vienna;X=a\\;b:20261116T090000'));
  const r = file.records[0]!;
  assert.equal(icsFields.start.read(r, 'UTC'), null, 'no start is read from a line we did not understand');
  assert.deepEqual(file.unreadable.map((u) => [u.name, u.component === r]), [['DTSTART', true]]);
  assert.equal(readIcs(event('UID:nameless', '=no name:1')).unreadable[0]!.name, undefined);
});

test('a continuation line that starts with HTAB unfolds like one that starts with SPACE, adding no character', () => {
  const text = event('UID:tab', 'DTSTART:20261116T090000', 'SUMMARY:Tab fol', '\tded summary');
  for (const input of [text, text.replaceAll('\r\n', '\n'), new TextEncoder().encode(text)]) {
    const r = only(input);
    assert.equal(icsText(r, 'SUMMARY'), 'Tab folded summary');
    assert.deepEqual(r.properties, ['UID:tab', 'DTSTART:20261116T090000', 'SUMMARY:Tab folded summary']);
  }
});

test('property and param names match in any case, and a line that starts lower case is a content line of its own', () => {
  const r = only(event('uid:low', 'dtstart;tzid=Asia/Seoul:20261116T090000', 'LOCATION:upper room', 'location:lower room', 'x-lower:lower x prop'));
  assert.equal(r.id, 'low');
  assert.equal(shown(icsFields.start.read(r, 'UTC')), '2026-11-16 00:00');
  assert.equal(icsFields.start.zone(r), SEOUL);
  assert.equal(icsText(r, 'LOCATION'), 'upper room');
  assert.deepEqual(r.properties.slice(2), ['LOCATION:upper room', 'location:lower room', 'x-lower:lower x prop']);
  assert.equal(icsText(only(event('UID:a', 'location:lower only')), 'LOCATION'), 'lower only');
  assert.deepEqual(icsFields.start.write(r, at('2026-11-16 01:00'), 'UTC'), replaced(r, 'dtstart;tzid=Asia/Seoul:20261116T090000', 'dtstart;tzid=Asia/Seoul:20261116T100000'));
});

test('seconds read as written in floating, TZID and UTC times and in a DURATION', () => {
  const floating = only(event('UID:f', 'DTSTART:20261116T093015', 'DTEND:20261116T094545'));
  assert.deepEqual([icsFields.start.read(floating, SEOUL), icsFields.end.read(floating, SEOUL)].map(toSecond), ['2026-11-16 09:30:15', '2026-11-16 09:45:45']);
  const zoned = only(event('UID:z', 'DTSTART;TZID=Asia/Seoul:20261116T093015', 'DURATION:PT10M30S'));
  assert.deepEqual([icsFields.start.read(zoned, 'UTC'), icsFields.end.read(zoned, 'UTC')].map(toSecond), ['2026-11-16 00:30:15', '2026-11-16 00:40:45']);
  assert.equal(toSecond(icsFields.start.read(only(event('UID:u', 'DTSTART:20261116T003015Z')), SEOUL)), '2026-11-16 09:30:15');
});

test('a written time keeps its seconds in floating, TZID, UTC and DURATION form, and the export carries them', () => {
  const file = readIcs(event('UID:f', 'DTSTART:20261116T093015', 'DTEND:20261116T094545'));
  const moved = icsFields.end.write(icsFields.start.write(file.records[0]!, at('2026-11-16 10:30:15'), SEOUL), at('2026-11-16 10:45:45'), SEOUL);
  assert.deepEqual(moved.properties, ['UID:f', 'DTSTART:20261116T103015', 'DTEND:20261116T104545']);
  assert.deepEqual(writeIcs(file, [moved]).split('\r\n').slice(3, 5), ['DTSTART:20261116T103015', 'DTEND:20261116T104545']);
  const zoned = icsFields.start.write(only(event('UID:z', 'DTSTART;TZID=Asia/Seoul:20261116T093015', 'DURATION:PT10M30S')), at('2026-11-16 01:30:15'), 'UTC');
  assert.deepEqual(zoned.properties, ['UID:z', 'DTSTART;TZID=Asia/Seoul:20261116T103015', 'DURATION:PT10M30S']);
  assert.equal(icsFields.end.write(zoned, at('2026-11-16 01:41:00'), 'UTC').properties[2], 'DURATION:PT10M45S');
  assert.equal(icsFields.start.write(only(event('UID:u', 'DTSTART:20261116T003015Z')), at('2026-11-16 09:31:16'), SEOUL).properties[1], 'DTSTART:20261116T003116Z');
});

test('DTSTART and DTEND with different TZIDs each read in their own zone, and an edit keeps each its TZID', () => {
  // Seoul is UTC+9; New York is UTC-5 after 2026-11-01, so the end is 2 hours after the start.
  const r = only(event('UID:mixed', 'DTSTART;TZID=Asia/Seoul:20261116T200000', 'DTEND;TZID=America/New_York:20261116T080000'));
  assert.deepEqual([icsFields.start.read(r, 'UTC'), icsFields.end.read(r, 'UTC')].map(shown), ['2026-11-16 11:00', '2026-11-16 13:00']);
  assert.deepEqual([icsFields.start.zone(r), icsFields.end.zone(r)], [SEOUL, 'America/New_York']);
  assert.deepEqual(icsFields.end.write(r, at('2026-11-16 14:00'), 'UTC'), replaced(r, 'DTEND;TZID=America/New_York:20261116T080000', 'DTEND;TZID=America/New_York:20261116T090000'));
  assert.deepEqual(icsFields.start.write(r, at('2026-11-16 12:00'), 'UTC'), replaced(r, 'DTSTART;TZID=Asia/Seoul:20261116T200000', 'DTSTART;TZID=Asia/Seoul:20261116T210000'));
});

test('a component whose end comes before its start reads as written with the rest of the file, and exports only unedited', () => {
  const text = calendar(
    ...['BEGIN:VEVENT', 'UID:back', 'DTSTART:20261116T100000', 'DTEND:20261116T090000', 'END:VEVENT'],
    ...['BEGIN:VTODO', 'UID:due', 'DTSTART;VALUE=DATE:20261120', 'DUE;VALUE=DATE:20261118', 'END:VTODO'],
    ...['BEGIN:VEVENT', 'UID:after', 'DTSTART:20261116T110000', 'END:VEVENT'],
  );
  const file = readIcs(text);
  assert.deepEqual(file.records.map((r) => r.id), ['back', 'due', 'after']);
  const [back, due] = file.records as [IcsRecord, IcsRecord];
  assert.deepEqual([icsFields.start.read(back, SEOUL), icsFields.end.read(back, SEOUL)].map(shown), ['2026-11-16 10:00', '2026-11-16 09:00']);
  assert.deepEqual([icsFields.start.read(due, SEOUL), icsFields.end.read(due, SEOUL)].map(shown), ['2026-11-20', '2026-11-17']);
  assert.equal(writeIcs(file, file.records), text);
  assert.throws(() => writeIcs(file, [icsFields.end.write(back, at('2026-11-16 09:30'), SEOUL), ...file.records.slice(1)]), RangeError);
  assert.ok(writeIcs(file, [icsFields.end.write(back, at('2026-11-16 11:00'), SEOUL), ...file.records.slice(1)]).includes('\r\nDTEND:20261116T110000\r\n'));
});
