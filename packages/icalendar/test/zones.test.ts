// The fixture fixtures/contracts/icalendar/vtimezone.ics: a TZID that is not an IANA name reads through its
// VTIMEZONE, and a DURATION series gives each instance the same nominal length. Expected values are worked out by hand
// from the fixture's offsets: W. Europe Standard Time is +2 until 2026-10-25 03:00 and +1 after, as Berlin; Studio is -4
// until 2026-11-01 02:00, -5 until 2027-03-14 02:00, -4 until 2027-11-07 02:00 (its RDATE), then -5.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { occurrences, parseRule, toInstant, wallTime } from '@flowact/recurrence';
import { icsFields, icsWriter, readIcs, writeIcs, type IcsRecord } from '@flowact/icalendar';
import { AmbiguousTimeError, type TimeValue, type WallTime } from '@flowact/time';

const raw = readFileSync(new URL('../../../fixtures/contracts/icalendar/vtimezone.ics', import.meta.url));
const file = readIcs(new Uint8Array(raw));
const byUid = (uid: string) => file.records.find((r) => r.id === `${uid}@contract.example`)!;
const unfolded = (text: string) => text.replace(/\r\n[ \t]/g, '').split('\r\n').filter(Boolean);
const shown = (v: TimeValue | WallTime | null | undefined) =>
  v == null ? v : typeof v === 'number' ? new Date(v).toISOString().slice(0, 16).replace('T', ' ') : new Date(v.wall).toISOString().slice(0, v.dateOnly ? 10 : 16).replace('T', ' ');
const at = (text: string): TimeValue => ({ wall: Date.parse(`${text.replace(' ', 'T')}Z`) as WallTime, dateOnly: false });
const wall = (text: string) => at(text).wall;
const withLine = (r: IcsRecord, name: string, line: string): IcsRecord => ({ ...r, properties: r.properties.map((l) => (l.startsWith(name) ? line : l)) });
const SEOUL = 'Asia/Seoul';

test('a TZID defined only by its VTIMEZONE reads through the VTIMEZONE rules, and core gets no zone name for it', () => {
  const call = byUid('board-call');
  const visit = byUid('site-visit');
  assert.deepEqual([icsFields.start.read(call, 'UTC'), icsFields.end.read(call, 'UTC')].map(shown), ['2026-10-19 07:30', '2026-10-19 08:30']);
  assert.deepEqual([icsFields.start.read(call, SEOUL), icsFields.end.read(call, SEOUL)].map(shown), ['2026-10-19 16:30', '2026-10-19 17:30']);
  assert.deepEqual([icsFields.start.read(visit, 'UTC'), icsFields.end.read(visit, 'UTC')].map(shown), ['2026-11-06 14:00', '2026-11-06 16:00'], 'DURATION from a VTIMEZONE start');
  assert.deepEqual([call, visit, byUid('on-call')].map((r) => icsFields.start.zone(r)), [undefined, undefined, 'Europe/Berlin']);
  assert.deepEqual([call, visit].map((r) => icsFields.end.zone(r)), [undefined, undefined]);
});

test('VTIMEZONE offsets match tzdb for a definition with yearly rules from 1601, at every half hour of two years', () => {
  const call = byUid('board-call');
  const fmt = (w: number) => new Date(w).toISOString().replace(/[-:]|\.\d+Z/g, '');
  for (let w = Date.UTC(2026, 0, 1); w < Date.UTC(2028, 0, 1); w += 1_800_000) {
    const own = withLine(call, 'DTSTART', `DTSTART;TZID=W. Europe Standard Time:${fmt(w)}`);
    const iana = withLine(call, 'DTSTART', `DTSTART;TZID=Europe/Berlin:${fmt(w)}`);
    assert.equal(icsFields.start.read(own, 'UTC')?.wall, icsFields.start.read(iana, 'UTC')?.wall, fmt(w));
  }
});

test('RDATE onsets, the offset before the first onset, a repeated hour and a gap (RFC 5545 3.3.5)', () => {
  const visit = byUid('site-visit');
  const read = (local: string) => shown(icsFields.start.read(withLine(visit, 'DTSTART', `DTSTART;TZID=/example.org/Studio:${local}`), 'UTC'));
  assert.equal(read('20260601T120000'), '2026-06-01 16:00', 'before the first onset: the offset it turns from');
  assert.equal(read('20261101T013000'), '2026-11-01 05:30', 'a repeated hour is its first occurrence');
  assert.equal(read('20261101T023000'), '2026-11-01 07:30');
  assert.equal(read('20270314T023000'), '2027-03-14 07:30', 'a time in the gap takes the offset before the gap');
  assert.equal(read('20270601T120000'), '2027-06-01 16:00');
  assert.equal(read('20271107T013000'), '2027-11-07 05:30', 'the RDATE onset repeats an hour too');
  assert.equal(read('20271201T120000'), '2027-12-01 17:00');
});

test('a time a TZID wall clock repeats: the first writes, the second throws AmbiguousTimeError, UTC and DURATION keep it', () => {
  // Berlin falls back 2026-10-25 03:00 to 02:00: 02:30 is 00:30Z, then 01:30Z. Studio falls back 2026-11-01 02:00 to 01:00.
  const iana = withLine(byUid('on-call'), 'DTSTART', 'DTSTART;TZID=Europe/Berlin:20261020T093000');
  assert.ok(icsFields.start.write(iana, at('2026-10-25 00:30'), 'UTC').properties.includes('DTSTART;TZID=Europe/Berlin:20261025T023000'));
  assert.throws(() => icsFields.start.write(iana, at('2026-10-25 01:30'), 'UTC'), (e) => e instanceof AmbiguousTimeError && e instanceof RangeError && e.zone === 'Europe/Berlin');
  const own = withLine(byUid('site-visit'), 'DTSTART', 'DTSTART;TZID=/example.org/Studio:20261020T120000');
  assert.throws(() => icsFields.start.write(own, at('2026-11-01 06:30'), 'UTC'), (e) => e instanceof AmbiguousTimeError && e.zone === '/example.org/Studio');
  const utc = withLine(iana, 'DTSTART', 'DTSTART:20261020T073000Z');
  assert.ok(icsFields.start.write(utc, at('2026-10-25 01:30'), 'UTC').properties.includes('DTSTART:20261025T013000Z'));
  const span = icsFields.end.write(own, at('2026-11-01 06:30'), 'UTC');
  assert.equal(shown(icsFields.end.read(span, 'UTC')), '2026-11-01 06:30', 'a DURATION end is elapsed time, so the second keeps');
});

test('a TZID with neither tzdb nor a usable VTIMEZONE stays unreadable, and its write throws', () => {
  const call = byUid('board-call');
  const unknown = withLine(call, 'DTSTART', 'DTSTART;TZID=Nowhere Time:20261019T093000');
  assert.equal(icsFields.start.read(unknown, 'UTC'), undefined);
  assert.throws(() => icsFields.start.write(unknown, at('2026-10-19 08:00'), 'UTC'), RangeError);
  const empty = { ...call, timezones: [{ name: 'VTIMEZONE', properties: ['TZID:W. Europe Standard Time'], components: [] }] };
  assert.equal(icsFields.start.read(empty, 'UTC'), undefined, 'a VTIMEZONE without STANDARD or DAYLIGHT');
  const { timezones: _, ...bare } = call;
  assert.equal(icsFields.start.read(bare, 'UTC'), undefined, 'a copy without the calendar VTIMEZONEs');
});

test('editing a VTIMEZONE value writes the original TZID wall clock; the rest of the file is written as read', () => {
  const call = byUid('board-call');
  const visit = byUid('site-visit');
  // 2026-10-26 is after the change to +1: 17:30 in Seoul is 08:30Z, 09:30 on the W. Europe wall clock.
  const moved = icsFields.end.write(icsFields.start.write(call, at('2026-10-26 17:30'), SEOUL), at('2026-10-26 18:45'), SEOUL);
  const longer = icsFields.end.write(icsFields.start.write(visit, at('2026-11-06 15:00'), 'UTC'), at('2026-11-06 18:00'), 'UTC');
  const text = writeIcs(file, file.records.map((r) => (r === call ? moved : r === visit ? longer : r)));
  const expected = unfolded(raw.toString('latin1'))
    .map((l) => l.replace('DTSTART;TZID=W. Europe Standard Time:20261019T093000', 'DTSTART;TZID=W. Europe Standard Time:20261026T093000'))
    .map((l) => l.replace('DTEND;TZID=W. Europe Standard Time:20261019T103000', 'DTEND;TZID=W. Europe Standard Time:20261026T104500'))
    .map((l) => l.replace('DTSTART;TZID=/example.org/Studio:20261106T090000', 'DTSTART;TZID=/example.org/Studio:20261106T100000'))
    .map((l) => (l === 'DURATION:PT2H' ? 'DURATION:PT3H' : l));
  assert.deepEqual(unfolded(text), expected);
  const back = readIcs(text).records;
  assert.deepEqual([icsFields.start.read(back[0]!, SEOUL), icsFields.end.read(back[0]!, SEOUL)].map(shown), ['2026-10-26 17:30', '2026-10-26 18:45']);
  assert.deepEqual(icsFields.end.read(back[1]!, 'UTC') && shown(icsFields.end.read(back[1]!, 'UTC')), '2026-11-06 18:00');
});

test('without edits the export is the input, content line for content line', () => {
  assert.deepEqual(unfolded(writeIcs(file, file.records)), unfolded(raw.toString('latin1')));
});

test('a new record with a VTIMEZONE-only TZID goes to the calendar that defines it, and is refused without one', () => {
  const fresh = { ...withLine(byUid('board-call'), 'UID', 'UID:fresh@contract.example'), id: 'fresh@contract.example' };
  assert.deepEqual(unfolded(writeIcs(file, [...file.records, fresh])).slice(-8, -1), ['BEGIN:VEVENT', ...fresh.properties, 'END:VEVENT']);
  assert.throws(() => writeIcs({ calendars: [] }, [fresh]), (e: Error) => e instanceof RangeError && e.message.includes('W. Europe Standard Time'));
});

const BERLIN = 'Europe/Berlin';
const series = byUid('on-call');
const starts = [...occurrences({ start: wallTime(2026, 10, 23, 9, 30), rule: parseRule(icsFields.rrule(series)!) }, { from: wallTime(2026, 10, 1), to: wallTime(2026, 11, 1) })];

test('each instance of a DURATION series lasts the nominal DURATION: P1D is 25 hours over the change to winter time', () => {
  assert.deepEqual(starts.map(shown), ['2026-10-23 09:30', '2026-10-24 09:30', '2026-10-25 09:30']);
  assert.deepEqual(starts.map((s) => shown(icsFields.instanceEnd(series, s, BERLIN))), ['2026-10-24 09:30', '2026-10-25 09:30', '2026-10-26 09:30']);
  const hours = starts.map((s) => (toInstant(icsFields.instanceEnd(series, s, BERLIN)!, BERLIN) - toInstant(s, BERLIN)) / 3_600_000);
  assert.deepEqual(hours, [24, 25, 24]);
  assert.equal(shown(icsFields.instanceEnd(series, wall('2026-10-24 07:30'), 'UTC')), '2026-10-25 08:30', 'in another zone, the same instant');
  const custom = { ...series, properties: series.properties.map((l) => l.replace('TZID=Europe/Berlin', 'TZID=W. Europe Standard Time')) };
  assert.equal(shown(icsFields.instanceEnd(custom, wall('2026-10-24 07:30'), 'UTC')), '2026-10-25 08:30', 'a VTIMEZONE-only TZID counts days on its own wall clock');
  const days = { ...series, properties: ['UID:d', 'DTSTART;VALUE=DATE:20261023', 'DURATION:P2D', 'RRULE:FREQ=DAILY'] };
  assert.equal(shown(icsFields.instanceEnd(days, wall('2026-10-24 00:00'), 'UTC')), '2026-10-26 00:00', 'a date series: the exclusive end');
  const floating = { ...series, properties: ['UID:f', 'DTSTART:20261024T093000', 'DURATION:P1DT1H', 'RRULE:FREQ=DAILY'] };
  assert.equal(shown(icsFields.instanceEnd(floating, wall('2026-10-24 09:30'), BERLIN)), '2026-10-25 10:30');
  const exact = withLine(series, 'DURATION', 'DTEND;TZID=Europe/Berlin:20261024T093000');
  assert.equal(icsFields.instanceEnd(exact, starts[1]!, BERLIN), undefined, 'with DTEND each instance lasts the elapsed time of the first');
});

test('an instance on the second instant of a repeated hour ends its DURATION after that instant, not after the first', () => {
  // Studio repeats 01:00-02:00 on 2026-11-01. A daily 02:30 -04:00 series shown in UTC is 06:30 each day, and the
  // 2026-11-01 instance is Studio's second 01:30 (-05:00).
  const studio = withLine(withLine(byUid('site-visit'), 'DTSTART', 'DTSTART;TZID=/example.org/Studio:20261028T023000'), 'DURATION', 'DURATION:PT30M');
  const standup = { ...studio, properties: [...studio.properties, 'RRULE:FREQ=DAILY;COUNT=7'] };
  assert.equal(shown(icsFields.instanceEnd(standup, wall('2026-11-01 06:30'), 'UTC')), '2026-11-01 07:00', 'a VTIMEZONE-only TZID');
  assert.equal(shown(icsFields.instanceEnd(standup, wall('2026-10-31 06:30'), 'UTC')), '2026-10-31 07:00');
  const days = withLine(standup, 'DURATION', 'DURATION:P1D');
  assert.equal(shown(icsFields.instanceEnd(days, wall('2026-11-01 06:30'), 'UTC')), '2026-11-02 06:30', 'a day later on the Studio wall clock, 01:30 -05:00');
  // Berlin repeats 02:00-03:00 on 2026-10-25: 01:30 UTC is the second 02:30.
  const berlin = withLine(withLine(series, 'DTSTART', 'DTSTART;TZID=Europe/Berlin:20261024T023000'), 'DURATION', 'DURATION:PT30M');
  assert.equal(shown(icsFields.instanceEnd(berlin, wall('2026-10-25 01:30'), 'UTC')), '2026-10-25 02:00', 'an IANA TZID shown in another zone');
});

test('an instance override written with its nominal end keeps DURATION:P1D, and exports with only its own lines', () => {
  const inst = starts[1]!;
  // As Scheduler "Only this event" builds it: the series moved to the instance, then made an override of it.
  const view = icsFields.end.write(icsFields.start.write(series, { wall: inst, dateOnly: false }, BERLIN), { wall: icsFields.instanceEnd(series, inst, BERLIN)!, dateOnly: false }, BERLIN);
  assert.ok(view.properties.includes('DURATION:P1D'));
  const override = icsWriter.write(view, { rrule: null, exdate: null, recurrenceId: { series: 'on-call@contract.example', start: inst } }, BERLIN);
  assert.equal(override.id, 'on-call@contract.example 20261024T093000');
  const text = writeIcs(file, [...file.records, override]);
  assert.deepEqual(unfolded(text), [
    ...unfolded(raw.toString('latin1')).slice(0, -1),
    'BEGIN:VEVENT',
    'UID:on-call@contract.example',
    'DTSTAMP:20261101T080000Z',
    'DTSTART;TZID=Europe/Berlin:20261024T093000',
    'DURATION:P1D',
    'SUMMARY:On-call handover',
    'RECURRENCE-ID;TZID=Europe/Berlin:20261024T093000',
    'END:VEVENT',
    'END:VCALENDAR',
  ]);
  const back = readIcs(text).records.at(-1)!;
  assert.deepEqual([icsFields.start.read(back, 'UTC'), icsFields.end.read(back, 'UTC')].map(shown), ['2026-10-24 07:30', '2026-10-25 08:30']);
});
