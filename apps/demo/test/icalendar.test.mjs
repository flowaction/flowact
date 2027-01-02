// iCalendar import: the fixtures read by @flowact/icalendar into one store show the same record with
// the same values in the Grid and the Scheduler (test/icalendar-fixture, both in UTC). The expected screen is worked
// out by hand from the fixture lines: Berlin is UTC+2 until 2026-10-25 and UTC+1 after, New York UTC-4 until
// 2026-11-01 and UTC-5 after; a floating time keeps its wall clock; a date DTEND or DUE is the day after the last day.
// The browser runs in Pacific/Kiritimati, so a view that used the runtime zone would show other dates.
// Export: Scheduler series edits through the edit helpers, and Grid and Scheduler edits on the page, written
// back with writeIcs change only the lines they edit, in each value's original form.
// Builds the fixture into a temp dir. The browser tests need Chrome.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { createStore } from '@flowact/data';
import { icsFields, icsWriter, readIcs, writeIcs } from '@flowact/icalendar';
import { toInstant } from '@flowact/recurrence';
import { applyPatch, deleteOccurrence, editOccurrence, eventOccurrences } from '@flowact/scheduler';
import { assignmentLanes } from '@flowact/timeline';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const id = (uid) => `${uid}@contract.example`;

// [id, title, start, end] as the Grid shows them.
const GRID = [
  [id('weekly-review'), 'Weekly design review', '2026-10-19 07:30:00', '2026-10-19 08:30:00'],
  [`${id('weekly-review')} 20261104T093000`, 'Weekly design review (moved to Thursday)', '2026-11-05 13:00:00', '2026-11-05 14:00:00'],
  [id('offsite'), 'Planning offsite', '2026-11-23', '2026-11-25'],
  [id('year-end-freeze'), 'Year-end freeze', '2026-12-25', ''],
  [id('focus-block'), 'Focus block after lunch: no meetings or alerts, 2 hours at the café to tidy the design notes', '2026-11-10 12:00:00', '2026-11-10 13:30:00'],
  [id('release-cut'), 'Release branch cut', '2026-11-12 15:00:00', ''],
  [id('monthly-demo'), 'Monthly demo', '2026-10-30 20:00:00', '2026-10-30 21:00:00'],
  [id('support-rotation'), 'Support rotation', '2026-12-01 09:00:00', '2026-12-01 11:00:00'],
  [id('spec-draft'), 'Draft the import spec', '2026-11-16', '2026-11-26'],
  [id('vendor-reply'), 'Collect vendor reply', '', '2026-11-20 16:00:00'],
  [id('review-pass'), 'Review pass on the spec', '2026-11-23 08:00:00', '2026-11-25 08:00:00'],
  [id('inbox-cleanup'), 'Clean up the shared inbox', '', ''],
  [id('timesheet'), 'Submit timesheet', '2026-11-06', '2026-11-06'],
  [id('desk-move'), 'Pack the desk before the move', '', '2026-11-30 17:00:00'],
];

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('icalendar-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(search = '') {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1500 }, locale: 'en-US', timezoneId: 'Pacific/Kiritimati', permissions: ['clipboard-read', 'clipboard-write'] });
  const tab = await context.newPage();
  const outside = [];
  await tab.route('**/*', (r) => {
    if (new URL(r.request().url()).hostname === '127.0.0.1') return r.continue();
    outside.push(r.request().url());
    return r.abort();
  });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}${search}`);
  await tab.waitForFunction(() => window.scheduler && window.store.size > 0);
  tab.done = async () => {
    assert.deepEqual(errors, [], 'page errors');
    assert.deepEqual(outside, [], 'requests off the page host');
    await context.close();
  };
  return tab;
}

/** "Friday, November 27" in the year of `key`, the event's start in ms. */
function dayOf(text, key) {
  const m = /^\w+, (\w+) (\d+)$/.exec(text);
  assert.ok(m, `day text ${text}`);
  const start = new Date(key);
  const month = MONTHS.indexOf(m[1]);
  const year = start.getUTCFullYear() + (month < start.getUTCMonth() ? 1 : 0);
  return new Date(Date.UTC(year, month, Number(m[2]))).toISOString().slice(0, 10);
}
/** "9:05 PM" as "21:05". */
function timeOf(text) {
  const m = /^(\d+):(\d\d) ([AP])M$/.exec(text);
  assert.ok(m, `time text ${text}`);
  return `${String((Number(m[1]) % 12) + (m[3] === 'P' ? 12 : 0)).padStart(2, '0')}:${m[2]}`;
}
/** The span an event's accessible name states, as dates or `YYYY-MM-DD HH:mm`. A recurring event's rule text follows it. */
function span(key, name, title) {
  assert.ok(name.startsWith(`${title}, `), `event name ${name} starts with ${title}`);
  const when = name.slice(title.length + 2);
  let m = /^(\w+, \w+ \d+)(?: to (\w+, \w+ \d+))?, all day/.exec(when);
  if (m) return { start: dayOf(m[1], key), end: dayOf(m[2] ?? m[1], key) };
  m = /^(\w+, \w+ \d+), (\d+:\d\d [AP]M)(?: to (?:(\w+, \w+ \d+), )?(\d+:\d\d [AP]M))?/.exec(when);
  assert.ok(m, `event name ${name}`);
  const from = `${dayOf(m[1], key)} ${timeOf(m[2])}`;
  return { start: from, end: m[4] ? `${m[3] ? dayOf(m[3], key) : from.slice(0, 10)} ${timeOf(m[4])}` : from };
}

const gridRows = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('#grid .fs-grid-body > .fs-grid-row:not([hidden])')]
      .sort((a, b) => a.ariaRowIndex - b.ariaRowIndex)
      .map((row) => [...row.querySelectorAll('[aria-colindex]')].sort((a, b) => a.ariaColIndex - b.ariaColIndex).map((c) => c.textContent)),
  );

/** Every event the Scheduler's month view draws in October to December 2026, as [key, accessible name], once per key. */
const events = (tab) =>
  tab.evaluate(async () => {
    const out = new Map();
    for (const month of [9, 10, 11]) {
      window.scheduler.setDate(Date.UTC(2026, month, 1));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      for (const b of document.querySelectorAll('#scheduler .fs-sched-ev[data-key]')) out.set(b.dataset.key, b.querySelector('.fs-sched-sr').textContent);
    }
    return [...out];
  });

/** `${id}@start` splits at the last @, as a UID holds one. */
const keyParts = (key) => [key.slice(0, key.lastIndexOf('@')), Number(key.slice(key.lastIndexOf('@') + 1))];
const ms = (text) => Date.parse(`${text.length === 10 ? `${text}T00:00` : text.replace(' ', 'T')}Z`);
const minute = (text) => text.replace(/:00$/, '');

test('the Grid shows every imported record with its title, start and end in the display zone', { skip }, async () => {
  const tab = await open();
  assert.deepEqual(await gridRows(tab), GRID);
  await tab.done();
});

test('the Scheduler shows each record the Grid shows at the same start and end, and nothing it does not', { skip }, async () => {
  const tab = await open();
  const drawn = new Map((await events(tab)).map(([key, name]) => [key, name]));
  for (const [rid, title, start, end] of GRID) {
    const first = start || end;
    const keys = [...drawn.keys()].filter((k) => keyParts(k)[0] === rid);
    if (!first) {
      assert.deepEqual(keys, [], `${rid} has no time and is not on the calendar`);
      continue;
    }
    const key = `${rid}@${ms(first)}`;
    assert.ok(drawn.has(key), `${rid} drawn at ${first}; drawn keys ${keys.join(' ')}`);
    assert.deepEqual(span(ms(first), drawn.get(key), title), { start: minute(first), end: minute(end || start) }, rid);
  }
  await tab.done();
});

test('series expand in their own zone, without EXDATE instances, with the RECURRENCE-ID override in its place', { skip }, async () => {
  const tab = await open();
  const drawn = (await events(tab)).map(([key]) => keyParts(key));
  const starts = (rid) => drawn.filter(([k]) => k === rid).map(([, at]) => new Date(at).toISOString().slice(0, 16).replace('T', ' ')).sort();
  // Monday and Wednesday 09:30 Berlin until 11-18: 10-28 and 11-11 are EXDATEs, 11-04 moved to 11-05 14:00 Berlin.
  assert.deepEqual(starts(id('weekly-review')), ['2026-10-19 07:30', '2026-10-21 07:30', '2026-10-26 08:30', '2026-11-02 08:30', '2026-11-09 08:30', '2026-11-16 08:30', '2026-11-18 08:30']);
  assert.deepEqual(starts(`${id('weekly-review')} 20261104T093000`), ['2026-11-05 13:00']);
  // The last Friday at 16:00 New York, across the 11-01 DST change.
  assert.deepEqual(starts(id('monthly-demo')), ['2026-10-30 20:00', '2026-11-27 21:00', '2026-12-25 21:00']);
  await tab.done();
});

const fixtures = new URL('../../../fixtures/contracts/icalendar/', import.meta.url);
const raw = (file) => readFileSync(new URL(file, fixtures));
/** Content lines of `bytes`, unfolded on octets independently of the adapter. */
const unfolded = (bytes) => Buffer.from(bytes.toString('latin1').replace(/\r\n[ \t]/g, ''), 'latin1').toString('utf8').split('\r\n').filter(Boolean);
const lines = (text) => unfolded(Buffer.from(text, 'utf8'));
/** `list` with each `[from, to]` line replaced; each `from` occurs once. */
function swap(list, ...pairs) {
  for (const [from, to] of pairs) assert.equal(list.filter((l) => l === from).length, 1, `${from} occurs once`);
  const to = new Map(pairs);
  return list.map((l) => to.get(l) ?? l);
}
/** `list` with `added` before its last END:VCALENDAR. */
const beforeEnd = (list, added) => [...list.slice(0, -1), ...added, list.at(-1)];
/** A UTC wall clock, or a date for `YYYY-MM-DD`. */
const t = (text) => ({ wall: Date.parse(text.length === 10 ? `${text}T00:00Z` : `${text}Z`), dateOnly: text.length === 10 });
const ALARM = ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Design review starts in 15 minutes', 'TRIGGER:-PT15M', 'END:VALARM'];

test('Scheduler series edits on the imported store export RRULE, EXDATE and RECURRENCE-ID in the series form and read back the same', () => {
  const file = readIcs(new Uint8Array(raw('events.ics')));
  const store = createStore({ getId: (r) => r.id, records: file.records });
  const source = { records: store, fields: icsFields, zone: 'UTC' };
  const win = { from: Date.UTC(2026, 9, 1), to: Date.UTC(2029, 0, 1) };
  const at = (rid, iso) => eventOccurrences(source, win).find((o) => o.id === id(rid) && o.start === Date.parse(iso));
  const apply = (ops) => {
    assert.ok(Array.isArray(ops), JSON.stringify(ops));
    store.transact((d) => applyPatch(d, ops));
  };
  const retime = (start, end) => (r) => {
    const out = icsFields.start.write(r, t(start), 'UTC');
    return end ? icsFields.end.write(out, t(end), 'UTC') : out;
  };
  apply(editOccurrence(source, icsWriter, at('weekly-review', '2026-10-21T07:30Z'), 'this', retime('2026-10-21T08:30', '2026-10-21T09:30')));
  apply(deleteOccurrence(source, icsWriter, at('weekly-review', '2026-11-16T08:30Z'), 'this'));
  apply(editOccurrence(source, icsWriter, at('monthly-demo', '2026-11-27T21:00Z'), 'following', retime('2026-11-27T22:00', '2026-11-27T23:00')));
  apply(editOccurrence(source, icsWriter, at('year-end-freeze', '2026-12-25T00:00Z'), 'all', retime('2026-12-26')));
  apply(deleteOccurrence(source, icsWriter, at('year-end-freeze', '2028-12-26T00:00Z'), 'following'));

  const text = writeIcs(file, store.ids().map((x) => store.get(x)));
  const split = store.ids().find((x) => !file.records.some((r) => r.id === x) && !x.includes(' '));
  const expected = swap(
    unfolded(raw('events.ics')),
    ['EXDATE;TZID=Europe/Berlin:20261028T093000,20261111T093000', 'EXDATE;TZID=Europe/Berlin:20261028T093000,20261111T093000,20261116T093000'],
    ['RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=4', 'RRULE:FREQ=MONTHLY;UNTIL=20261127T205959Z;BYDAY=-1FR'],
    ['DTSTART;VALUE=DATE:20261225', 'DTSTART;VALUE=DATE:20261226'],
    ['RRULE:FREQ=YEARLY', 'RRULE:FREQ=YEARLY;UNTIL=20281225'],
    ['EXDATE;VALUE=DATE:20271225', 'EXDATE;VALUE=DATE:20271226'],
  );
  const override = ['BEGIN:VEVENT', `UID:${id('weekly-review')}`, 'DTSTAMP:20261101T080000Z', 'DTSTART;TZID=Europe/Berlin:20261021T103000', 'DTEND;TZID=Europe/Berlin:20261021T113000', 'SUMMARY:Weekly design review', 'RECURRENCE-ID;TZID=Europe/Berlin:20261021T093000', ...ALARM, 'END:VEVENT'];
  const following = ['BEGIN:VEVENT', `UID:${split}`, 'DTSTAMP:20261101T080000Z', 'DTSTART;TZID=America/New_York:20261127T170000', 'DTEND;TZID=America/New_York:20261127T180000', 'RRULE:FREQ=MONTHLY;COUNT=3;BYDAY=-1FR', 'SUMMARY:Monthly demo', 'END:VEVENT'];
  assert.deepEqual(lines(text), beforeEnd(expected, [...override, ...following]));

  const back = createStore({ getId: (r) => r.id, records: readIcs(text).records });
  const shown = (src) => eventOccurrences(src, win).map((o) => `${o.id} ${new Date(o.start).toISOString()} ${new Date(o.end).toISOString()}`).sort();
  assert.deepEqual(shown({ records: back, fields: icsFields, zone: 'UTC' }), shown(source));
});

test('one occurrence on another resource: the override keeps its RESOURCES line through the export, and the series keeps its own', () => {
  // The field the README gives an app that keeps the resources of an event in RFC 5545 3.8.1.10 RESOURCES lines.
  const IS = /^RESOURCES[;:]/i;
  const assignments = {
    read: (r) => r.properties.filter((l) => IS.test(l)).map((l) => ({ resource: l.slice(l.indexOf(':') + 1) })),
    write: (r, list) => ({ ...r, properties: [...r.properties.filter((l) => !IS.test(l)), ...list.map((a) => `RESOURCES:${a.resource}`)] }),
  };
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//example//EN', 'BEGIN:VEVENT', 'UID:standup', 'DTSTAMP:20260301T000000Z', 'DTSTART:20260316T090000Z', 'DTEND:20260316T093000Z', 'RRULE:FREQ=DAILY;COUNT=3', 'SUMMARY:Standup', 'RESOURCES:room-a', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  const file = readIcs(text);
  const store = createStore({ getId: (r) => r.id, records: file.records });
  const source = { records: store, fields: icsFields, zone: 'UTC' };
  const range = { from: Date.UTC(2026, 2, 16), to: Date.UTC(2026, 2, 20) };
  const second = eventOccurrences(source, range)[1];
  store.transact((d) => applyPatch(d, editOccurrence(source, icsWriter, second, 'this', (r) => assignmentLanes(assignments).move(r, 'room-a', 'room-b'))));
  const back = readIcs(writeIcs(file, store.ids().map((i) => store.get(i))));
  assert.deepEqual(back.records.map((r) => [r.id, assignments.read(r)]), [['standup', [{ resource: 'room-a' }]], ['standup 20260317T090000Z', [{ resource: 'room-b' }]]]);
  const again = { ...source, records: createStore({ getId: (r) => r.id, records: back.records }) };
  assert.deepEqual(eventOccurrences(again, range).map((o) => assignments.read(again.records.get(o.id))[0].resource), ['room-a', 'room-b', 'room-a']);
});

test('documented limits in the Scheduler: a THISANDFUTURE override moves one instance, and Z and TZID overrides of one instance both draw', () => {
  // Daily 09:00 Berlin (08:00Z) from 11-02. The 11-03 override says RANGE=THISANDFUTURE; 11-05 is overridden twice.
  const vevent = (...lines) => ['BEGIN:VEVENT', 'UID:s', 'DTSTAMP:20261101T000000Z', ...lines, 'END:VEVENT'];
  const text = [
    ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//flowact//limits//EN'],
    vevent('DTSTART;TZID=Europe/Berlin:20261102T090000', 'DTEND;TZID=Europe/Berlin:20261102T100000', 'RRULE:FREQ=DAILY;COUNT=5'),
    vevent('RECURRENCE-ID;RANGE=THISANDFUTURE;TZID=Europe/Berlin:20261103T090000', 'DTSTART;TZID=Europe/Berlin:20261103T110000', 'DTEND;TZID=Europe/Berlin:20261103T120000'),
    vevent('RECURRENCE-ID:20261105T080000Z', 'DTSTART;TZID=Europe/Berlin:20261105T130000', 'DTEND;TZID=Europe/Berlin:20261105T140000'),
    vevent('RECURRENCE-ID;TZID=Europe/Berlin:20261105T090000', 'DTSTART;TZID=Europe/Berlin:20261105T150000', 'DTEND;TZID=Europe/Berlin:20261105T160000'),
    ['END:VCALENDAR', ''],
  ].flat().join('\r\n');
  const file = readIcs(text);
  const store = createStore({ getId: (r) => r.id, records: file.records });
  const drawn = eventOccurrences({ records: store, fields: icsFields, zone: 'UTC' }, { from: Date.UTC(2026, 10, 1), to: Date.UTC(2026, 10, 10) });
  assert.deepEqual(drawn.map((o) => `${o.id} ${new Date(o.start).toISOString().slice(5, 16)}`), [
    's 11-02T08:00',
    's 20261103T090000 11-03T10:00',
    's 11-04T08:00',
    's 20261105T080000Z 11-05T12:00',
    's 20261105T090000 11-05T14:00',
    's 11-06T08:00',
  ]);
  assert.deepEqual(lines(writeIcs(file, store.ids().map((x) => store.get(x)))), lines(text), 'the RANGE line is written back unchanged');
});

test('a STATUS:CANCELLED override takes its instance out of the Scheduler, and the export keeps its lines', () => {
  // Daily 09:00 Berlin (08:00Z) from 11-02. 11-03 is cancelled where it was; 11-04 is cancelled after a move to 11-05 15:00.
  const vevent = (...lines) => ['BEGIN:VEVENT', 'UID:s', 'DTSTAMP:20261101T000000Z', ...lines, 'END:VEVENT'];
  const text = [
    ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//flowact//cancel//EN'],
    vevent('DTSTART;TZID=Europe/Berlin:20261102T090000', 'DTEND;TZID=Europe/Berlin:20261102T100000', 'RRULE:FREQ=DAILY;COUNT=4'),
    vevent('RECURRENCE-ID;TZID=Europe/Berlin:20261103T090000', 'DTSTART;TZID=Europe/Berlin:20261103T090000', 'DTEND;TZID=Europe/Berlin:20261103T100000', 'STATUS:CANCELLED'),
    vevent('RECURRENCE-ID:20261104T080000Z', 'DTSTART;TZID=Europe/Berlin:20261105T150000', 'DTEND;TZID=Europe/Berlin:20261105T160000', 'STATUS:CANCELLED'),
    ['END:VCALENDAR', ''],
  ].flat().join('\r\n');
  const file = readIcs(text);
  const store = createStore({ getId: (r) => r.id, records: file.records });
  const drawn = eventOccurrences({ records: store, fields: icsFields, zone: 'UTC' }, { from: Date.UTC(2026, 10, 1), to: Date.UTC(2026, 10, 10) });
  assert.deepEqual(drawn.map((o) => `${o.id} ${new Date(o.start).toISOString().slice(5, 16)}`), ['s 11-02T08:00', 's 11-05T08:00']);
  assert.deepEqual(lines(writeIcs(file, store.ids().map((x) => store.get(x)))), lines(text));
});

test('an imported RRULE with RDATE refuses a "This and following" move and delete, writing nothing; "Only this event" adds an override', () => {
  // Mondays 09:00 Berlin (08:00Z) from 11-02 plus Thursday 11-05 by RDATE. A split would rebuild only RRULE and EXDATE,
  // leaving the RDATE on the old series or copying it into the new one.
  const vevent = (...lines) => ['BEGIN:VEVENT', 'UID:r', 'DTSTAMP:20261101T000000Z', ...lines, 'END:VEVENT'];
  const text = [
    ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//flowact//rdate//EN'],
    vevent('DTSTART;TZID=Europe/Berlin:20261102T090000', 'DTEND;TZID=Europe/Berlin:20261102T100000', 'RRULE:FREQ=WEEKLY;COUNT=4', 'RDATE;TZID=Europe/Berlin:20261105T090000'),
    ['END:VCALENDAR', ''],
  ].flat().join('\r\n');
  const file = readIcs(text);
  const store = createStore({ getId: (r) => r.id, records: file.records });
  const source = { records: store, fields: icsFields, zone: 'UTC' };
  const exported = () => lines(writeIcs(file, store.ids().map((x) => store.get(x))));
  const second = eventOccurrences(source, { from: Date.UTC(2026, 10, 1), to: Date.UTC(2026, 11, 1) }).find((o) => o.start === Date.parse('2026-11-09T08:00Z'));
  const later = (r) => icsFields.end.write(icsFields.start.write(r, t('2026-11-09T09:00'), 'UTC'), t('2026-11-09T10:00'), 'UTC');
  assert.deepEqual(editOccurrence(source, icsWriter, second, 'following', later), { kind: 'rdate' });
  assert.deepEqual(deleteOccurrence(source, icsWriter, second, 'following'), { kind: 'rdate' }, 'a cut at 11-09 would keep the 11-05 RDATE');
  assert.deepEqual(exported(), lines(text), 'nothing written');

  store.transact((d) => applyPatch(d, editOccurrence(source, icsWriter, second, 'this', later)));
  const override = ['BEGIN:VEVENT', 'UID:r', 'DTSTAMP:20261101T000000Z', 'DTSTART;TZID=Europe/Berlin:20261109T100000', 'DTEND;TZID=Europe/Berlin:20261109T110000', 'RECURRENCE-ID;TZID=Europe/Berlin:20261109T090000', 'END:VEVENT'];
  assert.deepEqual(exported(), beforeEnd(lines(text), override));
});

/** Each occurrence of `source` in `win` as `id start end`, UTC minutes. */
const drawnIn = (source, win) => eventOccurrences(source, win).map((o) => `${o.id} ${new Date(o.start).toISOString().slice(0, 16)} ${new Date(o.end).toISOString().slice(0, 16)}`);
/** `change` for `editOccurrence` that moves the record's start and end by `ms`, keeping its length as the Scheduler's move does. */
const shiftBy = (ms, zone = 'UTC') => (r) => {
  const [s, e] = [icsFields.start.read(r, zone), icsFields.end.read(r, zone)];
  return icsFields.end.write(icsFields.start.write(r, { ...s, wall: s.wall + ms }, zone), { ...e, wall: e.wall + ms }, zone);
};

test('"All events" on an imported RRULE with DATE-TIME and PERIOD RDATEs, from an RDATE instance: the saved lines move DTSTART, EXDATE and each RDATE by the same wall clock amount, every instance moves by it and reads back the same', () => {
  // Mondays 09:00 Berlin (08:00Z) from 11-02, 11-16 an EXDATE, plus Thursday 11-05 09:00 Berlin and a three-hour PERIOD
  // at 11-19 13:00Z. Moved by a day and an hour from the 11-05 instance; Berlin keeps UTC+1 through, so 25 hours in UTC.
  const text = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//flowact//rdate//EN',
    'BEGIN:VEVENT', 'UID:r', 'DTSTAMP:20261101T000000Z', 'DTSTART;TZID=Europe/Berlin:20261102T090000', 'DTEND;TZID=Europe/Berlin:20261102T100000', 'RRULE:FREQ=WEEKLY;COUNT=4',
    'EXDATE;TZID=Europe/Berlin:20261116T090000', 'RDATE;TZID=Europe/Berlin:20261105T090000', 'RDATE;VALUE=PERIOD:20261119T130000Z/PT3H', 'END:VEVENT',
    'END:VCALENDAR', '',
  ].join('\r\n');
  const file = readIcs(text);
  const store = createStore({ getId: (r) => r.id, records: file.records });
  const source = { records: store, fields: icsFields, zone: 'UTC' };
  const win = { from: Date.UTC(2026, 10, 1), to: Date.UTC(2026, 11, 1) };
  const before = drawnIn(source, win);
  assert.deepEqual(before, ['r 2026-11-02T08:00 2026-11-02T09:00', 'r 2026-11-05T08:00 2026-11-05T09:00', 'r 2026-11-09T08:00 2026-11-09T09:00', 'r 2026-11-19T13:00 2026-11-19T16:00', 'r 2026-11-23T08:00 2026-11-23T09:00']);
  const rd = eventOccurrences(source, win)[1];
  store.transact((d) => applyPatch(d, editOccurrence(source, icsWriter, rd, 'all', shiftBy(25 * 3_600_000))));
  const saved = writeIcs(file, store.ids().map((x) => store.get(x)));
  assert.deepEqual(
    lines(saved),
    swap(
      lines(text),
      ['DTSTART;TZID=Europe/Berlin:20261102T090000', 'DTSTART;TZID=Europe/Berlin:20261103T100000'],
      ['DTEND;TZID=Europe/Berlin:20261102T100000', 'DTEND;TZID=Europe/Berlin:20261103T110000'],
      ['EXDATE;TZID=Europe/Berlin:20261116T090000', 'EXDATE;TZID=Europe/Berlin:20261117T100000'],
      ['RDATE;TZID=Europe/Berlin:20261105T090000', 'RDATE;TZID=Europe/Berlin:20261106T100000'],
      ['RDATE;VALUE=PERIOD:20261119T130000Z/PT3H', 'RDATE;VALUE=PERIOD:20261120T140000Z/PT3H'],
    ),
  );
  const plus25 = (iso) => new Date(Date.parse(`${iso}Z`) + 25 * 3_600_000).toISOString().slice(0, 16);
  assert.deepEqual(drawnIn(source, win), before.map((l) => l.split(' ').map((x, i) => (i ? plus25(x) : x)).join(' ')));
  const back = { records: createStore({ getId: (r) => r.id, records: readIcs(saved).records }), fields: icsFields, zone: 'UTC' };
  assert.deepEqual(drawnIn(back, win), drawnIn(source, win));
});

test('the fixture RDATE PERIOD series draws each PERIOD at its own length; "All events" from a PERIOD instance moves DTSTART and both PERIOD forms, keeps DURATION, and the export reads back the same', () => {
  const file = readIcs(new Uint8Array(raw('events.ics')));
  const store = createStore({ getId: (r) => r.id, records: file.records });
  const source = { records: store, fields: icsFields, zone: 'UTC' };
  const win = { from: Date.UTC(2026, 11, 1), to: Date.UTC(2027, 0, 1) };
  const rotation = () => drawnIn(source, win).filter((l) => l.startsWith(id('support-rotation')));
  assert.deepEqual(rotation(), [`${id('support-rotation')} 2026-12-01T09:00 2026-12-01T11:00`, `${id('support-rotation')} 2026-12-15T13:00 2026-12-15T15:00`, `${id('support-rotation')} 2026-12-22T09:00 2026-12-22T12:00`]);
  const last = eventOccurrences(source, win).find((o) => o.id === id('support-rotation') && o.start === Date.UTC(2026, 11, 22, 9));
  store.transact((d) => applyPatch(d, editOccurrence(source, icsWriter, last, 'all', shiftBy(-2 * 3_600_000))));
  assert.deepEqual(rotation(), [`${id('support-rotation')} 2026-12-01T07:00 2026-12-01T09:00`, `${id('support-rotation')} 2026-12-15T11:00 2026-12-15T13:00`, `${id('support-rotation')} 2026-12-22T07:00 2026-12-22T10:00`]);
  const saved = writeIcs(file, store.ids().map((x) => store.get(x)));
  assert.deepEqual(
    lines(saved),
    swap(unfolded(raw('events.ics')), ['DTSTART:20261201T090000Z', 'DTSTART:20261201T070000Z'], ['RDATE;VALUE=PERIOD:20261215T130000Z/20261215T150000Z,20261222T090000Z/PT3H', 'RDATE;VALUE=PERIOD:20261215T110000Z/20261215T130000Z,20261222T070000Z/PT3H']),
  );
  const back = { records: createStore({ getId: (r) => r.id, records: readIcs(saved).records }), fields: icsFields, zone: 'UTC' };
  assert.deepEqual(drawnIn(back, win), drawnIn(source, win));
});

test('a DURATION:P1D series draws 25 hours over the autumn change and 23 over the spring one; moving an instance keeps DURATION:P1D, not the elapsed PT24H', () => {
  const BERLIN = 'Europe/Berlin';
  const file = readIcs(new Uint8Array(raw('vtimezone.ics')));
  const spring = ['BEGIN:VEVENT', 'UID:spring', 'DTSTAMP:20261101T080000Z', 'DTSTART;TZID=Europe/Berlin:20270326T093000', 'DURATION:P1D', 'RRULE:FREQ=DAILY;COUNT=3', 'END:VEVENT'];
  const springRecord = readIcs(['BEGIN:VCALENDAR', ...spring, 'END:VCALENDAR', ''].join('\r\n')).records[0];
  const store = createStore({ getId: (r) => r.id, records: [...file.records, springRecord] });
  const source = { records: store, fields: icsFields, zone: BERLIN };
  const hours = (uid, win) => eventOccurrences(source, win).filter((o) => o.id === uid).map((o) => (toInstant(o.end, BERLIN) - toInstant(o.start, BERLIN)) / 3_600_000);
  const autumn = { from: Date.UTC(2026, 9, 20), to: Date.UTC(2026, 9, 30) };
  assert.deepEqual(hours(id('on-call'), autumn), [24, 25, 24]);
  assert.deepEqual(hours('spring', { from: Date.UTC(2027, 2, 20), to: Date.UTC(2027, 2, 31) }), [24, 23, 24]);
  const second = eventOccurrences(source, autumn).filter((o) => o.id === id('on-call'))[1];
  assert.deepEqual([second.start, second.end].map((w) => new Date(w).toISOString().slice(0, 16)), ['2026-10-24T09:30', '2026-10-25T09:30'], 'Berlin wall clocks');

  const [override] = editOccurrence(source, icsWriter, second, 'this', shiftBy(3_600_000, BERLIN)).map((op) => op.record);
  assert.deepEqual(override.properties.filter((l) => /^(DTSTART|DURATION|RECURRENCE-ID)/.test(l)), ['DTSTART;TZID=Europe/Berlin:20261024T103000', 'DURATION:P1D', 'RECURRENCE-ID;TZID=Europe/Berlin:20261024T093000']);
  const moved = editOccurrence(source, icsWriter, second, 'all', shiftBy(3_600_000, BERLIN)).at(-1).record;
  assert.deepEqual(moved.properties.filter((l) => /^(DTSTART|DURATION)/.test(l)), ['DTSTART;TZID=Europe/Berlin:20261023T103000', 'DURATION:P1D']);
});

test('a move of an imported series keeps its override: RECURRENCE-ID and the record id follow "All events", the UID too with "This and following events"', () => {
  const win = { from: Date.UTC(2026, 9, 1), to: Date.UTC(2026, 11, 1) };
  for (const scope of ['all', 'following']) {
    const file = readIcs(raw('events.ics'));
    const store = createStore({ getId: (r) => r.id, records: file.records });
    const source = { records: store, fields: icsFields, zone: 'UTC' };
    const before = store.get(`${id('weekly-review')} 20261104T093000`);
    const o = eventOccurrences(source, win).find((x) => x.id === id('weekly-review') && x.start === Date.UTC(2026, 9, 21, 7, 30));
    store.transact((d) => applyPatch(d, editOccurrence(source, icsWriter, o, scope, shiftBy(3_600_000))));
    const uid = scope === 'all' ? id('weekly-review') : store.ids().find((x) => !file.records.some((r) => r.id === x) && !x.includes(' '));
    const after = store.get(`${uid} 20261104T103000`);
    assert.deepEqual(after.properties, before.properties.map((l) => l.replace(/^UID:.*/, `UID:${uid}`).replace(/^(RECURRENCE-ID.*)T093000$/, '$1T103000')), scope);
    assert.equal(store.ids().filter((x) => x.includes(' ')).length, 1);
    store.undo();
    assert.deepEqual(store.ids(), file.records.map((r) => r.id), 'one undo step');
  }
});

test('the store exported with no edit gives back both files line for line', { skip }, async () => {
  const tab = await open();
  assert.deepEqual(lines(await tab.evaluate(() => window.exportIcs())), [...unfolded(raw('events.ics')), ...unfolded(raw('todos.ics'))]);
  await tab.done();
});

test('Grid edits and a Scheduler delete on the page export each value in its original form and nothing else', { skip }, async () => {
  const tab = await open();
  const frames = () => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const edit = async (row, col, value) => {
    await tab.evaluate(([r, c]) => window.grid.focusCell(r, c), [row, col]);
    await frames();
    await tab.keyboard.press('Enter');
    await tab.locator('.fs-grid-editor input').fill(value);
    await tab.keyboard.press('Enter');
    await frames();
  };
  await edit(4, 2, '2026-11-10T13:00');
  await edit(5, 2, '2026-11-12T16:00');
  await edit(6, 3, '2026-10-30T21:30');
  await tab.focus(`#scheduler .fs-sched-ev[data-key="${id('weekly-review')}@${Date.UTC(2026, 10, 16, 8, 30)}"]`);
  await tab.keyboard.press('Delete');
  await tab.click('.fs-sched-dialog:not(.fs-sched-editor) button:text-is("Only this event")');
  const expected = swap(
    [...unfolded(raw('events.ics')), ...unfolded(raw('todos.ics'))],
    ['DTSTART:20261110T120000', 'DTSTART:20261110T130000'],
    ['DTSTART:20261112T150000Z', 'DTSTART:20261112T160000Z'],
    ['DTEND;TZID=America/New_York:20261030T170000', 'DTEND;TZID=America/New_York:20261030T173000'],
    ['EXDATE;TZID=Europe/Berlin:20261028T093000,20261111T093000', 'EXDATE;TZID=Europe/Berlin:20261028T093000,20261111T093000,20261116T093000'],
  );
  assert.deepEqual(lines(await tab.evaluate(() => window.exportIcs())), expected);
  await tab.done();
});

const version = (tab) => tab.evaluate(() => window.store.version);
const exported = (tab) => tab.evaluate(() => window.exportIcs());
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const schedulerLive = (tab) => tab.evaluate(() => document.querySelector('#scheduler [role=status]').textContent);
const gridLive = (tab) => tab.locator('#grid .fs-grid-live').textContent();
/** Focuses the Scheduler event of `key` and presses `keys`. */
async function onEvent(tab, key, ...keys) {
  await tab.focus(`#scheduler .fs-sched-ev[data-key="${key}"]`);
  for (const k of keys) await tab.keyboard.press(k);
  await frames(tab);
}
const weekly = (iso) => `${id('weekly-review')}@${Date.parse(iso)}`;
const RDATE_REFUSED = (label) => `"${label}" can't be applied: the series also repeats on added dates, which this option can't change. Choose another option or cancel.`;

test('a keyboard move of an imported weekly instance with "Only this event" adds one override VEVENT a day later at the same Berlin wall clock; Escape writes nothing', { skip }, async () => {
  const tab = await open();
  const [v, original] = [await version(tab), await exported(tab)];
  await onEvent(tab, weekly('2026-11-02T08:30Z'), 'Enter', 'ArrowRight', 'Escape');
  await onEvent(tab, weekly('2026-11-02T08:30Z'), 'Enter', 'ArrowRight', 'Enter');
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Only this event', 'the scope dialog opens on its first choice');
  await tab.keyboard.press('Escape');
  assert.equal(await version(tab), v, 'Escape in move mode and in the scope dialog writes nothing');
  assert.equal(await exported(tab), original);

  await onEvent(tab, weekly('2026-11-02T08:30Z'), 'Enter', 'ArrowRight', 'Enter', 'Enter');
  assert.equal(await schedulerLive(tab), 'Moved Weekly design review to Tuesday, November 3, 8:30 AM to 9:30 AM');
  const key = `${id('weekly-review')} 20261102T093000@${Date.UTC(2026, 10, 3, 8, 30)}`;
  assert.ok(await tab.$(`#scheduler .fs-sched-ev[data-key="${key}"]`), 'the override draws on 11-03 09:30 Berlin');
  const override = ['BEGIN:VEVENT', `UID:${id('weekly-review')}`, 'DTSTAMP:20261101T080000Z', 'DTSTART;TZID=Europe/Berlin:20261103T093000', 'DTEND;TZID=Europe/Berlin:20261103T103000', 'SUMMARY:Weekly design review', 'RECURRENCE-ID;TZID=Europe/Berlin:20261102T093000', ...ALARM, 'END:VEVENT'];
  assert.deepEqual(lines(await exported(tab)), [...beforeEnd(unfolded(raw('events.ics')), override), ...unfolded(raw('todos.ics'))]);
  await tab.done();
});

test('a keyboard move of an imported weekly instance with "This and following events" ends the series with a UTC UNTIL', { skip }, async () => {
  const tab = await open();
  await onEvent(tab, weekly('2026-11-09T08:30Z'), 'Enter', 'ArrowRight', 'Enter');
  await tab.click('.fs-sched-dialog:not(.fs-sched-editor) button:text-is("This and following events")');
  await frames(tab);
  const out = lines(await exported(tab));
  // 11-09 09:30 Berlin is 08:30Z: the series ends a second before it, and the new one runs a day later to the old end.
  const uid = out.find((l) => l.startsWith('UID:') && !l.endsWith('@contract.example'));
  const split = ['BEGIN:VEVENT', uid, 'DTSTAMP:20261101T080000Z', 'DTSTART;TZID=Europe/Berlin:20261110T093000', 'DTEND;TZID=Europe/Berlin:20261110T103000', 'RRULE:FREQ=WEEKLY;UNTIL=20261119T083000Z;BYDAY=TU,TH', 'EXDATE;TZID=Europe/Berlin:20261112T093000', 'SUMMARY:Weekly design review', ...ALARM, 'END:VEVENT'];
  const kept = swap(
    unfolded(raw('events.ics')),
    ['RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261118T083000Z', 'RRULE:FREQ=WEEKLY;UNTIL=20261109T082959Z;BYDAY=MO,WE'],
    ['EXDATE;TZID=Europe/Berlin:20261028T093000,20261111T093000', 'EXDATE;TZID=Europe/Berlin:20261028T093000'],
  );
  assert.deepEqual(out, [...beforeEnd(kept, split), ...unfolded(raw('todos.ics'))]);
  await tab.done();
});

test('the Scheduler draws DATE, DATE-TIME and PERIOD RDATE instances, each PERIOD at its own length', { skip }, async () => {
  const tab = await open();
  await tab.evaluate((x) => window.store.transact((d) => d.update(x, (r) => ({ ...r, properties: [...r.properties, 'RDATE;TZID=Europe/Berlin:20261126T093000'] }))), id('weekly-review'));
  const days = ['UID:days-off', 'DTSTAMP:20261101T000000Z', 'DTSTART;VALUE=DATE:20261102', 'DTEND;VALUE=DATE:20261103', 'RDATE;VALUE=DATE:20261104,20261110', 'SUMMARY:Day off'];
  await tab.evaluate((properties) => window.store.transact((d) => d.add({ id: 'days-off', name: 'VEVENT', properties, components: [] })), days);
  const drawn = await events(tab);
  const spans = (rid, title) => drawn.filter(([key]) => keyParts(key)[0] === rid).map(([key, name]) => span(keyParts(key)[1], name, title)).sort((a, b) => a.start.localeCompare(b.start));
  assert.deepEqual(spans('days-off', 'Day off'), ['2026-11-02', '2026-11-04', '2026-11-10'].map((d) => ({ start: d, end: d })), 'DATE');
  assert.deepEqual(spans(id('weekly-review'), 'Weekly design review').at(-1), { start: '2026-11-26 08:30', end: '2026-11-26 09:30' }, 'DATE-TIME with TZID, after the rule ends');
  assert.deepEqual(spans(id('support-rotation'), 'Support rotation'), [
    { start: '2026-12-01 09:00', end: '2026-12-01 11:00' },
    { start: '2026-12-15 13:00', end: '2026-12-15 15:00' },
    { start: '2026-12-22 09:00', end: '2026-12-22 12:00' },
  ], 'DTSTART with DURATION:PT2H, a PERIOD with an end, a PERIOD with PT3H');
  await tab.done();
});

test('a keyboard move of the RDATE instance of an imported weekly series: "This and following events" shows the refusal; "All events" moves DTSTART, RRULE, EXDATE and RDATE by a day and keeps the override at its own time', { skip }, async () => {
  const tab = await open();
  const rdate = 'RDATE;TZID=Europe/Berlin:20261126T093000';
  await tab.evaluate(([x, line]) => window.store.transact((d) => d.update(x, (r) => ({ ...r, properties: [...r.properties, line] }))), [id('weekly-review'), rdate]);
  const [v, before] = [await version(tab), await exported(tab)];
  await onEvent(tab, weekly('2026-11-26T08:30Z'), 'Enter', 'ArrowRight', 'Enter');
  await tab.click('.fs-sched-dialog:not(.fs-sched-editor) button:text-is("This and following events")');
  assert.equal(await tab.$eval('dialog[open] [role=alert]', (e) => e.textContent), RDATE_REFUSED('This and following events'));
  assert.equal(await version(tab), v, 'nothing written');
  await tab.click('.fs-sched-dialog:not(.fs-sched-editor) button:text-is("All events")');
  await frames(tab);
  assert.equal(await version(tab), v + 1, 'one transaction');
  assert.equal(await schedulerLive(tab), 'Moved Weekly design review to Friday, November 27, 8:30 AM to 9:30 AM');
  assert.ok(await tab.$(`#scheduler .fs-sched-ev[data-key="${weekly('2026-11-27T08:30Z')}"]`), 'the RDATE instance draws a day later');
  const kept = swap(
    lines(before),
    ['DTSTART;TZID=Europe/Berlin:20261019T093000', 'DTSTART;TZID=Europe/Berlin:20261020T093000'],
    ['DTEND;TZID=Europe/Berlin:20261019T103000', 'DTEND;TZID=Europe/Berlin:20261020T103000'],
    ['RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261118T083000Z', 'RRULE:FREQ=WEEKLY;UNTIL=20261119T083000Z;BYDAY=TU,TH'],
    ['EXDATE;TZID=Europe/Berlin:20261028T093000,20261111T093000', 'EXDATE;TZID=Europe/Berlin:20261029T093000,20261112T093000'],
    [rdate, 'RDATE;TZID=Europe/Berlin:20261127T093000'],
  );
  const override = kept.indexOf('RECURRENCE-ID;TZID=Europe/Berlin:20261104T093000');
  assert.deepEqual(kept.slice(override - 3, override + 6), ['BEGIN:VEVENT', `UID:${id('weekly-review')}`, 'DTSTAMP:20261101T080000Z', 'RECURRENCE-ID;TZID=Europe/Berlin:20261104T093000', 'DTSTART;TZID=Europe/Berlin:20261105T140000', 'DTEND;TZID=Europe/Berlin:20261105T150000', 'SEQUENCE:1', 'SUMMARY:Weekly design review (moved to Thursday)', 'END:VEVENT']);
  // The override goes on standing for its instance, now a day later. Its record is added again, so it is the last one.
  const out = lines(await exported(tab));
  const moved = out.indexOf('RECURRENCE-ID;TZID=Europe/Berlin:20261105T093000');
  assert.deepEqual(out.slice(moved - 3, moved + 6), kept.slice(override - 3, override + 6).with(3, out[moved]));
  assert.deepEqual(out.toSpliced(moved - 3, 9), kept.toSpliced(override - 3, 9));
  await tab.done();
});

test('a keyboard move of the DST-day instance of a DURATION:P1D series in Berlin: drawn 25 hours, and "Only this event" writes DURATION:P1D, not PT24H', { skip }, async () => {
  const tab = await open('?zone=Europe/Berlin');
  const onCall = ['UID:on-call', 'DTSTAMP:20261101T080000Z', 'DTSTART;TZID=Europe/Berlin:20261023T093000', 'DURATION:P1D', 'RRULE:FREQ=DAILY;COUNT=3', 'SUMMARY:On-call handover'];
  await tab.evaluate((properties) => window.store.transact((d) => d.add({ id: 'on-call', name: 'VEVENT', properties, components: [] })), onCall);
  await tab.evaluate(() => window.scheduler.setDate(Date.UTC(2026, 9, 1)));
  await frames(tab);
  const key = `on-call@${Date.UTC(2026, 9, 24, 9, 30)}`;
  const name = await tab.$eval(`#scheduler .fs-sched-ev[data-key="${key}"] .fs-sched-sr`, (e) => e.textContent);
  assert.deepEqual(span(Date.UTC(2026, 9, 24, 9, 30), name, 'On-call handover'), { start: '2026-10-24 09:30', end: '2026-10-25 09:30' }, 'to 09:30 on the day the clocks go back, 25 hours');
  await onEvent(tab, key, 'Enter', 'ArrowRight', 'Enter', 'Enter');
  assert.equal(await schedulerLive(tab), 'Moved On-call handover to Sunday, October 25, 9:30 AM to Monday, October 26, 9:30 AM');
  const out = lines(await exported(tab));
  const at = out.indexOf('RECURRENCE-ID;TZID=Europe/Berlin:20261024T093000');
  assert.deepEqual(out.slice(at - 6, at + 2), ['BEGIN:VEVENT', 'UID:on-call', 'DTSTAMP:20261101T080000Z', 'DTSTART;TZID=Europe/Berlin:20261025T093000', 'DURATION:P1D', 'SUMMARY:On-call handover', 'RECURRENCE-ID;TZID=Europe/Berlin:20261024T093000', 'END:VEVENT']);
  await tab.done();
});

test('a keyboard delete of an imported weekly instance whose series has RDATE: "This and following events" shows the refusal and writes nothing; "Only this event" and "All events" delete', { skip }, async () => {
  const tab = await open();
  const rdate = 'RDATE;TZID=Europe/Berlin:20261126T093000';
  await tab.evaluate(([x, line]) => window.store.transact((d) => d.update(x, (r) => ({ ...r, properties: [...r.properties, line] }))), [id('weekly-review'), rdate]);
  const [v, before] = [await version(tab), await exported(tab)];
  await onEvent(tab, weekly('2026-11-09T08:30Z'), 'Delete', 'Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'This and following events');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.$eval('dialog[open] [role=alert]', (e) => e.textContent), RDATE_REFUSED('This and following events'));
  await tab.keyboard.press('Escape');
  await frames(tab);
  assert.equal(await version(tab), v, 'nothing written');
  assert.equal(await exported(tab), before);

  await onEvent(tab, weekly('2026-11-09T08:30Z'), 'Delete', 'Enter');
  const once = lines(await exported(tab));
  assert.ok(once.includes('EXDATE;TZID=Europe/Berlin:20261028T093000,20261111T093000,20261109T093000'), 'the instance becomes an EXDATE');
  assert.ok(once.includes(rdate));
  await onEvent(tab, weekly('2026-11-02T08:30Z'), 'Delete', 'Tab', 'Tab', 'Enter');
  assert.ok(!lines(await exported(tab)).some((l) => l === `UID:${id('weekly-review')}` || l.startsWith('RDATE;TZID=Europe/Berlin')), 'the series, its override and its RDATE are gone');
  await tab.done();
});

test('in America/New_York the weekly Berlin review sits an hour later only between the two DST changes, and the New York demo keeps its wall clock', { skip }, async () => {
  const tab = await open('?zone=America/New_York');
  const drawn = await events(tab);
  const starts = (rid, title) => drawn.filter(([key]) => keyParts(key)[0] === rid).map(([key, name]) => span(keyParts(key)[1], name, title).start).sort();
  // Berlin leaves summer time on 10-25, New York on 11-01: 09:30 Berlin is 03:30 New York except in the week between.
  assert.deepEqual(starts(id('weekly-review'), 'Weekly design review'), ['2026-10-19 03:30', '2026-10-21 03:30', '2026-10-26 04:30', '2026-11-02 03:30', '2026-11-09 03:30', '2026-11-16 03:30', '2026-11-18 03:30']);
  assert.deepEqual(starts(id('monthly-demo'), 'Monthly demo'), ['2026-10-30 16:00', '2026-11-27 16:00', '2026-12-25 16:00']);
  await tab.done();
});

test('a time pasted into a VALUE=DATE start, or filled down into one from a timed row, announces writeFailed and writes nothing', { skip }, async () => {
  const tab = await open();
  const [v, original] = [await version(tab), await exported(tab)];
  const start = (row) => tab.locator(`#grid .fs-grid-row[aria-rowindex="${row + 2}"] [aria-colindex="3"]`);
  await tab.evaluate(() => navigator.clipboard.writeText('2026-11-23 10:00'));
  await start(2).click();
  await tab.keyboard.press('ControlOrMeta+v');
  assert.equal(await gridLive(tab), 'DTSTART must be a date like DTEND', 'paste into the offsite date');
  await tab.evaluate(() => void (document.querySelector('#grid .fs-grid-live').textContent = ''));
  await start(1).click();
  await start(2).click({ modifiers: ['Shift'] });
  await tab.keyboard.press('ControlOrMeta+d');
  assert.equal(await gridLive(tab), 'DTSTART must be a date like DTEND', 'fill down from the timed override');
  assert.equal(await version(tab), v);
  assert.equal(await exported(tab), original);
  await tab.done();
});
