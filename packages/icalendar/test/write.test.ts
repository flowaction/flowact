// Export of the contract fixtures (fixtures/contracts/icalendar) back to .ics text, and the writer the Scheduler
// edits series with. Expected lines are worked out by hand from the fixture lines, not read back through the adapter.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { icsFields, icsText, icsWriter, readIcs, writeIcs, type IcsComponent, type IcsRecord } from '@flowact/icalendar';
import type { TimeValue, WallTime } from '@flowact/time';

const dir = new URL('../../../fixtures/contracts/icalendar/', import.meta.url);
const raw = (file: string) => readFileSync(new URL(file, dir));
/** Content lines of `bytes`, unfolded on octets independently of the adapter. */
const unfolded = (bytes: Buffer) => Buffer.from(bytes.toString('latin1').replace(/\r\n[ \t]/g, ''), 'latin1').toString('utf8').split('\r\n').filter(Boolean);
const lines = (text: string) => unfolded(Buffer.from(text, 'utf8'));
const events = readIcs(new Uint8Array(raw('events.ics')));
const todos = readIcs(new Uint8Array(raw('todos.ics')));
const id = (uid: string) => `${uid}@contract.example`;
const byId = (rid: string) => [...events.records, ...todos.records].find((r) => r.id === rid)!;
const at = (text: string, dateOnly = false): TimeValue => ({ wall: Date.parse(`${dateOnly ? `${text}T00:00` : text.replace(' ', 'T')}Z`) as WallTime, dateOnly });
const SEOUL = 'Asia/Seoul';
const BERLIN = 'Europe/Berlin';

/** `lines` with `from` (which must occur once) replaced, or removed for null. */
function swap(list: readonly string[], from: string, to: string | null): string[] {
  assert.equal(list.indexOf(from), list.lastIndexOf(from), `${from} occurs once`);
  assert.ok(list.includes(from), `has ${from}`);
  return list.toSpliced(list.indexOf(from), 1, ...(to === null ? [] : [to]));
}

test('each fixture imported and exported without an edit gives the same unfolded content lines', () => {
  for (const [name, file] of [['events.ics', events], ['todos.ics', todos]] as const) {
    assert.deepEqual(lines(writeIcs(file, file.records)), unfolded(raw(name)), name);
  }
  const both = { calendars: [...events.calendars, ...todos.calendars] };
  assert.deepEqual(lines(writeIcs(both, [...todos.records, ...events.records])), [...unfolded(raw('events.ics')), ...unfolded(raw('todos.ics'))]);
});

test('lines end in CRLF and fold at 75 octets between UTF-8 characters, and unfold back to the content line', () => {
  const long = ['SUMMARY:' + 'a'.repeat(66) + '\uC9D1\uC911'.repeat(30), 'DESCRIPTION:' + '😀'.repeat(40), 'X-A:' + 'b'.repeat(71), 'X-B:' + 'c'.repeat(70) + 'é'];
  const text = writeIcs({ calendars: [{ name: 'VCALENDAR', properties: long, components: [] }] }, []);
  assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n|\r[^\n]/.test(text), 'every line end is CRLF');
  const physical = text.slice(0, -2).split('\r\n');
  for (const p of physical) {
    assert.ok(Buffer.byteLength(p) <= 75, `${Buffer.byteLength(p)} octets: ${p}`);
    assert.equal(Buffer.from(p, 'utf8').toString('utf8'), p, `no character is split: ${p}`);
  }
  assert.deepEqual(lines(text), ['BEGIN:VCALENDAR', ...long, 'END:VCALENDAR']);
  const x = physical.indexOf('X-A:' + 'b'.repeat(71));
  assert.deepEqual(physical.slice(x, x + 3), ['X-A:' + 'b'.repeat(71), 'X-B:' + 'c'.repeat(70), ' é']);
});

test('an edited DTSTART keeps its date, TZID, floating or UTC form, and every other line stays as read', () => {
  const cases: [string, TimeValue, string, string][] = [
    ['offsite', at('2026-11-24', true), 'DTSTART;VALUE=DATE:20261123', 'DTSTART;VALUE=DATE:20261124'],
    ['weekly-review', at('2026-10-19 17:30'), 'DTSTART;TZID=Europe/Berlin:20261019T093000', 'DTSTART;TZID=Europe/Berlin:20261019T103000'],
    ['focus-block', at('2026-11-10 13:00'), 'DTSTART:20261110T120000', 'DTSTART:20261110T130000'],
    ['release-cut', at('2026-11-13 01:00'), 'DTSTART:20261112T150000Z', 'DTSTART:20261112T160000Z'],
  ];
  for (const [uid, value, from, to] of cases) {
    const records = events.records.map((r) => (r.id === id(uid) ? icsFields.start.write(r, value, SEOUL) : r));
    assert.deepEqual(lines(writeIcs(events, records)), swap(unfolded(raw('events.ics')), from, to), uid);
  }
});

test('a removed record is left out; a new one goes into the calendar of its UID, else the first with a VTIMEZONE for each TZID it names', () => {
  const both = { calendars: [...todos.calendars, ...events.calendars] };
  const override = icsWriter.write(byId(id('weekly-review')), { rrule: null, exdate: null, recurrenceId: { series: id('weekly-review'), start: at('2026-10-21 09:30').wall } }, BERLIN);
  const component = (name: string, ...properties: string[]): IcsRecord => ({ id: properties[0]!.slice(4), name, properties, components: [] });
  const stray = component('VEVENT', 'UID:stray', 'DTSTART;TZID=America/New_York:20261201T090000');
  const plain = component('VTODO', 'UID:plain', 'DUE;VALUE=DATE:20261201');
  const records = [...todos.records.filter((r) => r.id !== id('desk-move')), ...events.records, override, stray, plain];
  const out = lines(writeIcs(both, records));
  const [first, second] = [out.slice(0, out.indexOf('END:VCALENDAR') + 1), out.slice(out.indexOf('END:VCALENDAR') + 1)];
  const block = (c: IcsComponent): string[] => [`BEGIN:${c.name}`, ...c.properties, ...c.components.flatMap(block), `END:${c.name}`];
  const kept = unfolded(raw('todos.ics')).join('\n').replace(`${block(byId(id('desk-move'))).join('\n')}\n`, '').split('\n');
  assert.deepEqual(first, [...kept.slice(0, -1), ...block(plain), 'END:VCALENDAR']);
  assert.deepEqual(second, [...unfolded(raw('events.ics')).slice(0, -1), ...block(override), ...block(stray), 'END:VCALENDAR']);
  assert.deepEqual(lines(writeIcs({ calendars: [] }, [plain])), ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//flowact//icalendar//EN', ...block(plain), 'END:VCALENDAR']);
  assert.equal(writeIcs({ calendars: [] }, []), '');
});

test('a new record naming a TZID that no calendar has a VTIMEZONE for is refused with the TZID name (RFC 5545 3.2.19)', () => {
  const stray = { id: 'stray', name: 'VEVENT', properties: ['UID:stray', 'DTSTART;TZID=America/New_York:20261201T090000'], components: [] };
  const named = (e: unknown) => e instanceof RangeError && e.message.includes('America/New_York');
  assert.throws(() => writeIcs(todos, [...todos.records, stray]), named, 'todos.ics has a VTIMEZONE for Europe/Berlin only');
  assert.throws(() => writeIcs({ calendars: [] }, [stray]), named, 'the VCALENDAR made for new records has no VTIMEZONE');
});

test('an edited record whose end comes before its start is refused, and a move that writes the start first is not', () => {
  const review = byId(id('weekly-review'));
  const late = icsFields.start.write(review, at('2026-10-19 11:00'), BERLIN);
  assert.throws(() => writeIcs(events, events.records.map((r) => (r === review ? late : r))), RangeError);
  const moved = icsFields.end.write(late, at('2026-10-19 12:00'), BERLIN);
  assert.ok(lines(writeIcs(events, events.records.map((r) => (r === review ? moved : r)))).includes('DTEND;TZID=Europe/Berlin:20261019T120000'));
  const offsite = byId(id('offsite'));
  const after = icsFields.start.write(offsite, at('2026-11-26', true), SEOUL);
  assert.throws(() => writeIcs({ calendars: [] }, [after]), RangeError, 'DTEND;VALUE=DATE:20261126 does not come after DTSTART 20261126');
  assert.doesNotThrow(() => writeIcs({ calendars: [] }, [icsFields.start.write(offsite, at('2026-11-25', true), SEOUL)]));
});

test('the Scheduler writer: an instance override keeps the UID, takes RECURRENCE-ID in the DTSTART form and drops the rule', () => {
  const series = byId(id('weekly-review'));
  const out = icsWriter.write(series, { id: 'unused', rrule: null, exdate: null, recurrenceId: { series: id('weekly-review'), start: at('2026-10-21 09:30').wall } }, BERLIN);
  assert.equal(out.id, `${id('weekly-review')} 20261021T093000`);
  assert.deepEqual(out.properties, [
    `UID:${id('weekly-review')}`,
    'DTSTAMP:20261101T080000Z',
    'DTSTART;TZID=Europe/Berlin:20261019T093000',
    'DTEND;TZID=Europe/Berlin:20261019T103000',
    'SUMMARY:Weekly design review',
    'RECURRENCE-ID;TZID=Europe/Berlin:20261021T093000',
  ]);
  assert.equal(out.components, series.components);
  const freeze = icsWriter.write(byId(id('year-end-freeze')), { rrule: null, exdate: null, recurrenceId: { series: id('year-end-freeze'), start: at('2028-12-25', true).wall } }, SEOUL);
  assert.equal(freeze.id, `${id('year-end-freeze')} 20281225`);
  assert.equal(freeze.properties.at(-1), 'RECURRENCE-ID;VALUE=DATE:20281225');
  const moved = byId(`${id('weekly-review')} 20261104T093000`);
  assert.equal(icsWriter.write(moved, { recurrenceId: null }, BERLIN).id, id('weekly-review'));
});

test('the Scheduler writer: EXDATE is written in the DTSTART form where the first one was', () => {
  const series = byId(id('weekly-review'));
  const added = icsWriter.write(series, { exdate: [...icsFields.exdate(series, BERLIN)!, at('2026-11-04 09:30').wall] }, BERLIN);
  const was = 'EXDATE;TZID=Europe/Berlin:20261028T093000,20261111T093000';
  assert.deepEqual(added.properties, swap(series.properties, was, `${was},20261104T093000`));
  const freeze = byId(id('year-end-freeze'));
  assert.deepEqual(icsWriter.write(freeze, { exdate: [at('2027-12-25', true).wall, at('2028-12-25', true).wall] }, SEOUL).properties, swap(freeze.properties, 'EXDATE;VALUE=DATE:20271225', 'EXDATE;VALUE=DATE:20271225,20281225'));
  const demo = byId(id('monthly-demo'));
  assert.deepEqual(icsWriter.write(demo, { exdate: [at('2026-11-27 16:00').wall] }, 'America/New_York').properties, [...demo.properties, 'EXDATE;TZID=America/New_York:20261127T160000']);
  assert.deepEqual(icsWriter.write(series, { exdate: null }, BERLIN).properties, swap(series.properties, was, null));
});

test('the Scheduler writer drops a skip date whose DTSTART form is past 9999, as no instance is there', () => {
  // 9999-12-31 20:00 in Los Angeles is 10000-01-01T04:00Z; a whole-day move takes a DATE skip date to 10000-01-01.
  const release = byId(id('release-cut'));
  const kept = at('2026-12-01 07:00').wall;
  const utc = icsWriter.write(release, { exdate: [kept, at('9999-12-31 20:00').wall] }, 'America/Los_Angeles');
  assert.deepEqual(utc.properties.filter((l) => l.startsWith('EXDATE')), ['EXDATE:20261201T150000Z']);
  assert.deepEqual(icsFields.exdate(utc, 'America/Los_Angeles'), [kept]);
  const freeze = byId(id('year-end-freeze'));
  assert.equal(icsWriter.write(freeze, { exdate: [Date.UTC(10000, 0, 1) as WallTime] }, SEOUL).properties.find((l) => l.startsWith('EXDATE')), undefined);
});

test('the Scheduler writer: a split series gets the new UID and the new RRULE in place; RRULE null drops RDATE too', () => {
  const series = byId(id('weekly-review'));
  const next = icsWriter.write(series, { id: 'next', rrule: 'FREQ=WEEKLY;UNTIL=20261118T083000Z;BYDAY=TU,TH', exdate: null, recurrenceId: null }, BERLIN);
  assert.equal(next.id, 'next');
  assert.deepEqual(next.properties, ['UID:next', 'DTSTAMP:20261101T080000Z', 'DTSTART;TZID=Europe/Berlin:20261019T093000', 'DTEND;TZID=Europe/Berlin:20261019T103000', 'RRULE:FREQ=WEEKLY;UNTIL=20261118T083000Z;BYDAY=TU,TH', 'SUMMARY:Weekly design review']);
  const rotation = byId(id('support-rotation'));
  assert.ok(!icsWriter.write(rotation, { rrule: null }, 'UTC').properties.some((l) => l.startsWith('RDATE')));
});

test('the Scheduler writer moves RDATE values in place: each keeps its line and form, a PERIOD its end or duration; another count is one line in the DTSTART form', () => {
  const rotation = byId(id('support-rotation'));
  const was = 'RDATE;VALUE=PERIOD:20261215T130000Z/20261215T150000Z,20261222T090000Z/PT3H';
  assert.equal(icsWriter.write(rotation, { rdate: icsFields.rdate(rotation, SEOUL)! }, SEOUL), rotation, 'the same starts');
  const later = icsFields.rdate(rotation, SEOUL)!.map((w) => (w + 26 * 3_600_000) as WallTime);
  const moved = icsWriter.write(rotation, { rdate: later }, SEOUL);
  assert.deepEqual(moved.properties, swap(rotation.properties, was, 'RDATE;VALUE=PERIOD:20261216T150000Z/20261216T170000Z,20261223T110000Z/PT3H'));
  assert.deepEqual(icsFields.rdate(moved, SEOUL), later);
  const zoned = { ...rotation, properties: [...rotation.properties.filter((l) => !l.startsWith('RDATE')), 'RDATE;TZID=Europe/Berlin:20261215T090000', 'RDATE;VALUE=DATE:20261224'] };
  const back = icsWriter.write(zoned, { rdate: icsFields.rdate(zoned, 'UTC')!.map((w) => (w + 86_400_000) as WallTime) }, 'UTC');
  assert.deepEqual(back.properties.slice(-2), ['RDATE;TZID=Europe/Berlin:20261216T090000', 'RDATE;VALUE=DATE:20261225']);
  assert.deepEqual(icsWriter.write(rotation, { rdate: [at('2026-12-30 09:00').wall] }, 'UTC').properties, swap(rotation.properties, was, 'RDATE:20261230T090000Z'));
});

test('icsFields.instanceEnd: an RDATE PERIOD instance ends at its end or after its duration; the DTSTART instance keeps DURATION', () => {
  const rotation = byId(id('support-rotation'));
  const [a, b] = icsFields.rdate(rotation, SEOUL)!;
  assert.deepEqual([icsFields.instanceEnd(rotation, a!, SEOUL), icsFields.instanceEnd(rotation, b!, SEOUL)].map((w) => new Date(w!).toISOString().slice(0, 16)), ['2026-12-16T00:00', '2026-12-22T21:00']);
  assert.equal(new Date(icsFields.instanceEnd(rotation, at('2026-12-01 18:00').wall, SEOUL)!).toISOString().slice(0, 16), '2026-12-01T20:00', 'DTSTART plus PT2H');
  const twice = { ...rotation, properties: [...rotation.properties, 'RDATE;VALUE=PERIOD:20261201T090000Z/PT9H'] };
  assert.equal(new Date(icsFields.instanceEnd(twice, at('2026-12-01 18:00').wall, SEOUL)!).toISOString().slice(0, 16), '2026-12-01T20:00', 'a PERIOD at DTSTART does not change the first instance');
  const exact = { ...rotation, properties: rotation.properties.map((l) => (l === 'DURATION:PT2H' ? 'DTEND:20261201T110000Z' : l)) };
  assert.equal(icsFields.instanceEnd(exact, at('2026-12-08 18:00').wall, SEOUL), undefined, 'with DTEND another instance lasts as the series');
  assert.equal(new Date(icsFields.instanceEnd(exact, b!, SEOUL)!).toISOString().slice(0, 16), '2026-12-22T21:00');
});

test('icsFields.instanceEnd: an RDATE PERIOD that does not end after its start, or past year 9999, lasts the DURATION; an unreadable DURATION is no end', () => {
  const rotation = byId(id('support-rotation'));
  const start = at('2026-12-29 09:00').wall;
  for (const period of ['P999999999W', 'PT999999999999H', '-P1D', 'PT0S', '20261228T090000Z', '20261229T090000Z', '100000101T000000Z']) {
    const bad = { ...rotation, properties: [...rotation.properties, `RDATE;VALUE=PERIOD:20261229T090000Z/${period}`] };
    for (const zone of ['UTC', SEOUL]) {
      const shown = icsFields.rdate(bad, zone)!.at(-1)!;
      assert.equal(icsFields.instanceEnd(bad, shown, zone)! - shown, 2 * 3_600_000, `${period} in ${zone}: DTSTART's PT2H`);
    }
  }
  const huge = { ...rotation, properties: rotation.properties.map((l) => (l === 'DURATION:PT2H' ? 'DURATION:P999999999W' : l)) };
  assert.equal(icsFields.instanceEnd(huge, start, 'UTC'), undefined);
  assert.equal(icsFields.end.read(huge, 'UTC'), undefined);
});

test('the Scheduler writer leaves a record as it was when the rule, EXDATE, UID and title it gets are the ones it has', () => {
  const series = byId(id('weekly-review'));
  const same = { id: id('weekly-review'), rrule: 'FREQ=WEEKLY;UNTIL=20261118T083000Z;BYDAY=MO,WE', exdate: icsFields.exdate(series, 'UTC')!, title: 'Weekly design review' };
  assert.equal(icsWriter.write(series, same, 'UTC'), series);
});

test('the Scheduler writer escapes a title as TEXT, writeIcs refuses a UID with a line break, and new ids are 128 random bits', () => {
  const offsite = byId(id('offsite'));
  const title = 'Plan, review; ship\\now\nday 2';
  const out = icsWriter.write(offsite, { title }, SEOUL);
  assert.deepEqual(out.properties, swap(offsite.properties, 'SUMMARY:Planning offsite', 'SUMMARY:Plan\\, review\\; ship\\\\now\\nday 2'));
  assert.equal(icsText(out, 'SUMMARY'), title);
  for (const w of [{ id: 'next\nX-A:1' }, { recurrenceId: { series: 'next\r\nX-A:1', start: at('2026-11-25', true).wall } }]) {
    assert.throws(() => writeIcs({ calendars: [] }, [icsWriter.write(offsite, w, SEOUL)]), RangeError, JSON.stringify(w));
  }
  const ids = new Set(Array.from({ length: 100 }, icsWriter.newId));
  assert.equal(ids.size, 100);
  for (const x of ids) assert.match(x, /^[0-9a-f]{32}$/);
});
