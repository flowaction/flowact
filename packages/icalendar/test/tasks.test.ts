// Gantt task export: tasks read through a Gantt field map become new VEVENT and VTODO records for writeIcs.
// The round trip runs on the Gantt fixture fixtures/server-computed date-only-mix with the field map the Gantt test
// gives it. Expected lines are worked out by hand: Seoul is UTC+9 with no DST.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { icsFields, icsTasks, icsText, readIcs, writeIcs, type IcsTaskFields } from '@flowact/icalendar';
import { isoDate, isoDateTime, keyField, type TimeValue } from '@flowact/time';
import { either, load, ZONE, type Item } from '../../../fixtures/server-computed/harness.ts';

const time = either(isoDate, isoDateTime);
const fields = { start: keyField<Item>('start', time), end: keyField<Item>('end', time), duration: 'duration', kind: 'kind', parent: 'parent', name: 'name' } as const;
const lines = (text: string) => text.replace(/\r\n[ \t]/g, '').split('\r\n').filter(Boolean);
const uid = (t: { id: string }) => `${t.id}@gantt.test`;
const STAMP = Date.UTC(2026, 10, 23, 1, 2, 3);
/** A value to the second: iCalendar has no fractions of a second. */
const second = (v: TimeValue | null | undefined) => v && { wall: Math.floor(v.wall / 1000) * 1000, dateOnly: v.dateOnly };

test('Gantt tasks exported to .ics and imported again give each task the same start and end', () => {
  const extra = [
    { id: 'start-only', name: 'Kickoff', kind: 'task', start: '2026-12-01T10:00:00+09:00' },
    { id: 'date-start-only', name: 'Freeze', kind: 'task', start: '2026-12-02' },
    { id: 'due-only', name: 'Report due', kind: 'task', end: '2026-12-03' },
    { id: 'timed-due-only', name: 'Handover', kind: 'milestone', end: '2026-12-04T17:00:00-05:00' },
    { id: 'undated', name: 'Someday', kind: 'task' },
  ] as unknown as Item[];
  const tasks = [...load('date-only-mix'), ...extra];
  const kinds = new Set(tasks.map((t) => `${t.kind} ${t.start?.length === 10 ? 'date' : t.start ? 'time' : 'none'}`));
  for (const k of ['summary time', 'milestone time', 'task date', 'task time', 'task none']) assert.ok(kinds.has(k), `the fixture has a ${k} task`);

  const text = writeIcs({ calendars: [] }, icsTasks<Item>(tasks, fields, { uid, zone: ZONE, stamp: STAMP }));
  const back = new Map(readIcs(text).records.map((r) => [r.id, r]));
  assert.equal(back.size, tasks.length - 1, 'every task with a date, and only those');
  assert.ok(!back.has(uid({ id: 'undated' })));
  for (const zone of [ZONE, 'Asia/Seoul']) {
    for (const t of tasks.filter((t) => t.id !== 'undated')) {
      const r = back.get(uid(t))!;
      const from = fields.start.read(t, zone);
      const to = fields.end.read(t, zone);
      // A deadline-only task is an event at its deadline, and a timed start with no end an event of no length.
      assert.deepEqual(second(icsFields.start.read(r, zone)), second(from ?? to), `${t.id} start in ${zone}`);
      assert.deepEqual(second(icsFields.end.read(r, zone)), second(to ?? (from?.dateOnly ? null : from)), `${t.id} end in ${zone}`);
    }
  }
});

// Outlook gives an event with no end an hour (MS-STANOICAL) and shows no VTODO at all, so every task is a VEVENT and
// a timed one always carries an end.
test('every task becomes a VEVENT; a timed task with no end of its own gets DURATION:PT0S, a deadline-only task an event at its deadline', () => {
  type Task = { id: string; name?: string; start?: string; end?: string };
  const tasks: Task[] = [
    { id: 'design', name: 'Design, review; ship', start: '2026-11-23', end: '2026-11-25' },
    { id: 'build', start: '2026-11-23T09:00:00+09:00', end: '2026-11-23T18:30:00+09:00' },
    { id: 'gate', name: 'Gate', start: '2026-11-27T08:00:00+09:00', end: '2026-11-27T08:00:00+09:00' },
    { id: 'launch', start: '2026-11-27', end: '2026-11-27' },
    { id: 'due', end: '2026-11-30' },
    { id: 'handover', name: 'Handover', end: '2026-12-04T17:00:00-05:00' },
    { id: 'kickoff', start: '2026-12-01T10:00:00+09:00' },
    { id: 'freeze', start: '2026-12-02' },
  ];
  const map: IcsTaskFields<Task> = { start: keyField('start', time), end: keyField('end', time), name: 'name' };
  const text = writeIcs({ calendars: [] }, icsTasks(tasks, map, { uid, zone: 'Asia/Seoul', stamp: STAMP }));
  const head = (id: string) => [`UID:${id}@gantt.test`, 'DTSTAMP:20261123T010203Z'];
  assert.deepEqual(lines(text), [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//flowact//icalendar//EN',
    'BEGIN:VEVENT', ...head('design'), 'SUMMARY:Design\\, review\\; ship', 'DTSTART;VALUE=DATE:20261123', 'DTEND;VALUE=DATE:20261126', 'END:VEVENT',
    'BEGIN:VEVENT', ...head('build'), 'DTSTART:20261123T000000Z', 'DTEND:20261123T093000Z', 'END:VEVENT',
    'BEGIN:VEVENT', ...head('gate'), 'SUMMARY:Gate', 'DTSTART:20261126T230000Z', 'DURATION:PT0S', 'END:VEVENT',
    'BEGIN:VEVENT', ...head('launch'), 'DTSTART;VALUE=DATE:20261127', 'DTEND;VALUE=DATE:20261128', 'END:VEVENT',
    'BEGIN:VEVENT', ...head('due'), 'DTSTART;VALUE=DATE:20261130', 'DTEND;VALUE=DATE:20261201', 'END:VEVENT',
    'BEGIN:VEVENT', ...head('handover'), 'SUMMARY:Handover', 'DTSTART:20261204T220000Z', 'DURATION:PT0S', 'END:VEVENT',
    'BEGIN:VEVENT', ...head('kickoff'), 'DTSTART:20261201T010000Z', 'DURATION:PT0S', 'END:VEVENT',
    'BEGIN:VEVENT', ...head('freeze'), 'DTSTART;VALUE=DATE:20261202', 'END:VEVENT',
    'END:VCALENDAR',
  ]);
  assert.equal(writeIcs({ calendars: [] }, icsTasks(tasks, map, { uid, zone: 'Asia/Seoul', stamp: STAMP })), text, 'the same tasks give the same text');

  // Read back, each record gives the span the calendar app shows: the deadline-only task keeps its deadline at both ends.
  const back = new Map(readIcs(text).records.map((r) => [r.id, r]));
  const span = (id: string) => [icsFields.start, icsFields.end].map((f) => {
    const v = f.read(back.get(uid({ id }))!, 'Asia/Seoul');
    return v ? new Date(v.wall).toISOString().slice(0, v.dateOnly ? 10 : 16) : v;
  });
  assert.deepEqual(span('due'), ['2026-11-30', '2026-11-30'], 'the date deadline is the whole of that day');
  assert.deepEqual(span('handover'), ['2026-12-05T07:00', '2026-12-05T07:00'], 'the timed deadline, in Seoul');
  assert.deepEqual(span('kickoff'), ['2026-12-01T10:00', '2026-12-01T10:00'], 'a start-only task has no length, not an hour');
  assert.deepEqual(span('freeze'), ['2026-12-02', null], 'a date start with no end is that one day');
});

test('a key holding a Minute reads as the wall clock minute in the zone, and a date start with a timed end throws RangeError', () => {
  const wall = Date.UTC(2026, 10, 23, 9, 15) / 60_000;
  const [r] = icsTasks([{ id: 'k', s: wall, e: wall + 90 }], { start: 's', end: 'e' }, { uid: (t) => t.id, zone: 'Asia/Seoul', stamp: STAMP });
  assert.deepEqual(r!.properties, ['UID:k', 'DTSTAMP:20261123T010203Z', 'DTSTART:20261123T001500Z', 'DTEND:20261123T014500Z']);
  const mixed = [{ id: 'x', start: '2026-11-23', end: '2026-11-24T10:00:00+09:00' }];
  assert.throws(() => icsTasks(mixed, { start: keyField('start', time), end: keyField('end', time) }, { uid: (t) => t.id, zone: 'Asia/Seoul' }), RangeError);
});

test('two tasks with one UID throw RangeError naming it, as the file would keep only one of them', () => {
  const tasks = [{ id: 'a', s: 60, n: 'One' }, { id: 'b', s: 120, n: 'Two' }];
  const records = icsTasks(tasks, { start: 's', name: 'n' }, { uid: () => 'same@gantt.test', zone: 'UTC', stamp: STAMP });
  assert.throws(() => writeIcs({ calendars: [] }, records), (e) => e instanceof RangeError && e.message.includes('same@gantt.test'));
});

test('a CR, LF or CRLF in a name is one TEXT line break, \\n', () => {
  const tasks = [{ id: 'n', s: 60, n: 'a\rb\nc\r\nd' }];
  const text = writeIcs({ calendars: [] }, icsTasks(tasks, { start: 's', name: 'n' }, { uid: (t) => t.id, zone: 'UTC', stamp: STAMP }));
  assert.ok(lines(text).includes('SUMMARY:a\\nb\\nc\\nd'));
  assert.equal(icsText(readIcs(text).records[0]!, 'SUMMARY'), 'a\nb\nc\nd');
});

test('a control character in a name is dropped, HTAB kept, and the other tasks still export', () => {
  const tasks = [{ id: 'ctrl', s: 60, n: 'bell\u0007 null\u0000 unit\u001f del\u007f\u000b tab\there' }, { id: 'plain', s: 120, n: 'Plain' }];
  const text = writeIcs({ calendars: [] }, icsTasks(tasks, { start: 's', name: 'n' }, { uid: (t) => t.id, zone: 'UTC', stamp: STAMP }));
  assert.deepEqual(lines(text).filter((l) => l.startsWith('SUMMARY')), ['SUMMARY:bell null unit del tab\there', 'SUMMARY:Plain']);
  assert.equal(icsText(readIcs(text).records[0]!, 'SUMMARY'), 'bell null unit del tab\there');
});

test('a UID with CR or LF throws RangeError instead of writing extra content lines', () => {
  for (const id of ['x\r\nSUMMARY:injected', 'x\nX-A:1', 'x\rX-A:1']) {
    const records = icsTasks([{ id, s: 60 }], { start: 's' }, { uid: (t) => t.id, zone: 'UTC', stamp: STAMP });
    assert.throws(() => writeIcs({ calendars: [] }, records), RangeError, JSON.stringify(id));
  }
});

// Imported last so the line numbers of the tests above do not move.
import { WorkCalendar } from '@flowact/scheduling';

test('a task with a start and a duration but no end ends where the Gantt calendar places the work', () => {
  type Task = { id: string; start: string; end?: string; work?: number; cal?: string };
  const day = (from: number, to: number) => [[from * 60, to * 60]] as const;
  const office = new WorkCalendar({ week: [[], day(9, 17), day(9, 17), day(9, 17), day(9, 17), day(9, 17), []] });
  const nights = new WorkCalendar({ week: Array(7).fill(day(20, 24)) });
  const tasks: Task[] = [
    { id: 'draft', start: '2026-11-26T14:00:00+09:00', work: 960 },
    { id: 'study', start: '2026-11-27', work: 960 },
    { id: 'check', start: '2026-11-26T10:00:00+09:00', work: 0 },
    { id: 'kept', start: '2026-11-26T10:00:00+09:00', end: '2026-11-26T11:00:00+09:00', work: 960 },
    { id: 'night', start: '2026-11-26T20:00:00+09:00', work: 360, cal: 'nights' },
  ];
  const map: IcsTaskFields<Task> = { start: keyField('start', time), end: keyField('end', time), duration: 'work' };
  const calendar = (t: Task) => (t.cal === 'nights' ? nights : office);
  const exported = (list: Task[]) => writeIcs({ calendars: [] }, icsTasks<Task>(list, map, { uid, zone: 'Asia/Seoul', stamp: STAMP, calendar }));
  const text = exported(tasks);
  const times = (id: string) => {
    const all = lines(text);
    return all.slice(all.indexOf(`UID:${id}@gantt.test`)).filter((l) => /^(DTSTART|DTEND|DURATION)/.test(l)).slice(0, 2);
  };
  // Thursday 14:00 to 17:00 and Friday hold 660 minutes; the other 300 end Monday 14:00 Seoul, 05:00Z.
  assert.deepEqual(times('draft'), ['DTSTART:20261126T050000Z', 'DTEND:20261130T050000Z']);
  assert.deepEqual(times('study'), ['DTSTART;VALUE=DATE:20261127', 'DTEND;VALUE=DATE:20261201'], 'a date task: Friday and Monday, so the last day is Monday');
  assert.deepEqual(times('check'), ['DTSTART:20261126T010000Z', 'DURATION:PT0S']);
  assert.deepEqual(times('kept'), ['DTSTART:20261126T010000Z', 'DTEND:20261126T020000Z'], 'an end field wins over the duration');
  assert.deepEqual(times('night'), ['DTSTART:20261126T110000Z', 'DTEND:20261127T130000Z'], "the task's own calendar: Thursday 20:00 to 24:00, then Friday 20:00 to 22:00");

  const back = new Map(readIcs(text).records.map((r) => [r.id, r]));
  const show = (v: TimeValue | null | undefined) => v && new Date(v.wall).toISOString().slice(0, v.dateOnly ? 10 : 16);
  assert.equal(show(icsFields.end.read(back.get(uid({ id: 'draft' }))!, 'Asia/Seoul')), '2026-11-30T14:00');
  assert.equal(show(icsFields.end.read(back.get(uid({ id: 'study' }))!, 'Asia/Seoul')), '2026-11-30');

  const edited = exported(tasks.map((t) => (t.id === 'draft' ? { ...t, work: 480 } : t)));
  assert.deepEqual(lines(edited), lines(text).map((l) => (l === 'DTEND:20261130T050000Z' ? 'DTEND:20261127T050000Z' : l)), 'a shorter duration moves only that DTEND');
  const plain = writeIcs({ calendars: [] }, icsTasks<Task>(tasks.slice(0, 1), map, { uid, zone: 'Asia/Seoul', stamp: STAMP }));
  assert.ok(!lines(plain).some((l) => l.startsWith('DTEND')), 'without a calendar the duration is not read');
});
