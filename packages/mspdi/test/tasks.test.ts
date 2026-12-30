// Gantt task export: tasks read through a Gantt field map become a new MSPDI file. The round trip runs on the
// Gantt fixtures fixtures/server-computed date-only-mix and link-violation, planned in America/New_York across the
// 2026-11-01 DST change, with the field map the icsTasks test gives them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { mspdiCalendars, mspdiFields, mspdiText, mspdiTasks, readMspdi, writeMspdi, type MspdiTask } from '@flowact/mspdi';
import { asMinute, autoSchedule, taskTimes, WorkCalendar, type Constraint, type DayHours, type TaskKind } from '@flowact/scheduling';
import { isoDate, isoDateTime, keyField, type WallTime } from '@flowact/time';
import { either, load, ZONE, type Item } from '../../../fixtures/server-computed/harness.ts';

const time = either(isoDate, isoDateTime);
const fields = { start: keyField<Item>('start', time), end: keyField<Item>('end', time), duration: 'duration', kind: 'kind', parent: 'parent', name: 'name', predecessors: 'predecessors' } as const;
const id = (t: { id: string }) => t.id;

test('Gantt tasks exported to MSPDI and read again give each task the same dates, kind, hierarchy and links', () => {
  const extra = [
    { id: 'fall-back', name: 'Second 01:30', kind: 'task', start: '2026-11-01T01:30:00-05:00', end: '2026-11-01T03:00:00-05:00', duration: 90, predecessors: [{ source: 'r0001', type: 'SS', lag: 30 }, { source: 'elsewhere' }] },
    { id: 'spring', name: 'Across the gap', kind: 'task', start: '2027-03-14T01:00:00-05:00', end: '2027-03-14T04:00:00-04:00', duration: 120 },
  ] as unknown as Item[];
  const mix = [...load('date-only-mix'), ...extra];
  const kinds = new Set(mix.map((t) => `${t.kind} ${t.start.length === 10 ? 'date' : 'time'}`));
  for (const k of ['summary time', 'milestone time', 'task date', 'task time']) assert.ok(kinds.has(k), `the fixture has a ${k} task`);
  for (const tasks of [mix, load('link-violation')]) {
    const file = readMspdi(writeMspdi(mspdiTasks(tasks, fields, { id, zone: ZONE })));
    assert.equal(file.tasks.length, tasks.length + 1, 'the tasks and the project summary task');
    const uid = new Map(tasks.map((t, i) => [t.id, String(i + 1)]));
    const f = mspdiFields(file, { zone: ZONE });
    const want = taskTimes(fields, ZONE);
    const { calendar } = mspdiCalendars(file);
    const got = taskTimes(f, ZONE, () => calendar);
    const back = new Map(file.tasks.map((t) => [t.id, t]));
    for (const t of tasks) {
      const r = back.get(uid.get(t.id)!)!;
      assert.equal(f.name.read(r), t.name);
      assert.equal(got.start(r), want.start(t), `${t.id} start`);
      assert.equal(got.end(r), want.end(t), `${t.id} end`);
      assert.equal(got.duration(r), t.duration, `${t.id} duration`);
      assert.equal(f.kind.read(r), t.kind, `${t.id} kind`);
      assert.equal(r.parent, t.parent ? uid.get(t.parent) : '0', `${t.id} parent`);
      const links = (t.predecessors ?? []).filter((p) => uid.has(p.source)).map((p) => ({ type: p.type ?? 'FS', ...p, source: uid.get(p.source) }));
      assert.deepEqual(r.predecessors, links, `${t.id} links`);
    }
  }
});

test('a new file holds the project calendar and, below the project summary task, the tasks in outline order', () => {
  interface T {
    id: number;
    name: string;
    start?: number;
    end?: number;
    up?: number;
    kind?: TaskKind;
    after?: { source: number; type: 'SS'; lag: number }[];
    work?: number;
    hold?: Constraint;
    done?: number;
  }
  const at = (text: string) => asMinute(Date.parse(`${text}Z`) / 60_000);
  const tasks: T[] = [
    { id: 7, name: 'B & <C>', start: at('2026-11-03T09:00'), end: at('2026-11-03T09:00'), up: 9, kind: 'milestone', hold: { type: 'SNET', date: at('2026-11-03T09:00') } },
    { id: 9, name: 'A', start: at('2026-11-02T09:00'), end: at('2026-11-04T17:00'), kind: 'summary', done: 0.5 },
    { id: 8, name: 'D', start: at('2026-11-04T09:00'), end: at('2026-11-04T17:00'), up: 9, after: [{ source: 7, type: 'SS', lag: 90 }], work: 450 },
  ];
  const nine = [[540, 1020]] as const;
  const calendar = new WorkCalendar({ week: [[], nine, nine, nine, nine, nine, []], exceptions: [[Date.UTC(2026, 10, 3) / 86_400_000, []]] });
  const fields = { start: 'start', end: 'end', duration: 'work', parent: 'up', kind: 'kind', name: 'name', predecessors: 'after', constraint: 'hold', progress: 'done' } as const;
  const file = mspdiTasks(tasks, fields, { id: (t) => t.id, zone: 'Asia/Seoul', calendar });
  const text = writeMspdi(file);
  assert.equal(writeMspdi(readMspdi(text)), text, 'the file writes back as written');
  const read = mspdiCalendars(file).calendar;
  assert.deepEqual([read.week, read.exceptionDays, read.dayHours(read.exceptionDays[0]!)], [calendar.week, calendar.exceptionDays, []], 'the calendar reads back');
  const task = (body: string[]) => ['    <Task>', ...body.map((l) => `      ${l}`), '    </Task>'];
  const block = (name: string, body: string[]) => [`<${name}>`, ...body.map((l) => `  ${l}`), `</${name}>`];
  const day = (n: number, hours: boolean) =>
    block('WeekDay', [`<DayType>${n}</DayType>`, `<DayWorking>${Number(hours)}</DayWorking>`, ...(hours ? block('WorkingTimes', block('WorkingTime', ['<FromTime>09:00:00</FromTime>', '<ToTime>17:00:00</ToTime>'])) : [])]);
  const holiday = block('Exception', [...block('TimePeriod', ['<FromDate>2026-11-03T00:00:00</FromDate>', '<ToDate>2026-11-03T23:59:00</ToDate>']), '<Occurrences>1</Occurrences>', '<Type>1</Type>', '<DayWorking>0</DayWorking>']);
  const calendarLines = block('Calendar', ['<UID>1</UID>', '<Name>Standard</Name>', '<IsBaseCalendar>1</IsBaseCalendar>', '<BaseCalendarUID>-1</BaseCalendarUID>', ...block('WeekDays', [1, 2, 3, 4, 5, 6, 7].flatMap((n) => day(n, n > 1 && n < 7))), ...block('Exceptions', holiday)]);
  assert.equal(
    text,
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Project xmlns="http://schemas.microsoft.com/project">',
      '  <SaveVersion>14</SaveVersion>',
      '  <ScheduleFromStart>1</ScheduleFromStart>',
      '  <StartDate>2026-11-02T09:00:00</StartDate>',
      '  <FinishDate>2026-11-04T17:00:00</FinishDate>',
      '  <CurrencyCode>USD</CurrencyCode>',
      '  <CalendarUID>1</CalendarUID>',
      '  <MinutesPerDay>480</MinutesPerDay>',
      '  <MinutesPerWeek>2400</MinutesPerWeek>',
      ...block('Calendars', calendarLines).map((l) => `  ${l}`),
      '  <Tasks>',
      ...task(['<UID>0</UID>', '<ID>0</ID>', '<OutlineNumber>0</OutlineNumber>', '<OutlineLevel>0</OutlineLevel>', '<Summary>1</Summary>']),
      ...task(['<UID>2</UID>', '<ID>1</ID>', '<Name>A</Name>', '<Manual>0</Manual>', '<OutlineNumber>1</OutlineNumber>', '<OutlineLevel>1</OutlineLevel>', '<Start>2026-11-02T09:00:00</Start>', '<Finish>2026-11-04T17:00:00</Finish>', '<Summary>1</Summary>', '<PercentComplete>50</PercentComplete>', '<ActualStart>2026-11-02T09:00:00</ActualStart>']),
      ...task([
        '<UID>1</UID>',
        '<ID>2</ID>',
        '<Name>B &amp; &lt;C&gt;</Name>',
        '<Manual>1</Manual>',
        '<OutlineNumber>1.1</OutlineNumber>',
        '<OutlineLevel>2</OutlineLevel>',
        '<Start>2026-11-03T09:00:00</Start>',
        '<Finish>2026-11-03T09:00:00</Finish>',
        '<ManualStart>2026-11-03T09:00:00</ManualStart>',
        '<ManualFinish>2026-11-03T09:00:00</ManualFinish>',
        '<Milestone>1</Milestone>',
        '<ConstraintType>4</ConstraintType>',
        '<ConstraintDate>2026-11-03T09:00:00</ConstraintDate>',
      ]),
      ...task([
        '<UID>3</UID>',
        '<ID>3</ID>',
        '<Name>D</Name>',
        '<Manual>1</Manual>',
        '<OutlineNumber>1.2</OutlineNumber>',
        '<OutlineLevel>2</OutlineLevel>',
        '<Start>2026-11-04T09:00:00</Start>',
        '<Finish>2026-11-04T17:00:00</Finish>',
        '<Duration>PT7H30M0S</Duration>',
        '<ManualStart>2026-11-04T09:00:00</ManualStart>',
        '<ManualFinish>2026-11-04T17:00:00</ManualFinish>',
        '<ManualDuration>PT7H30M0S</ManualDuration>',
        '<DurationFormat>7</DurationFormat>',
        '<PredecessorLink>',
        '  <PredecessorUID>1</PredecessorUID>',
        '  <Type>3</Type>',
        '  <LinkLag>900</LinkLag>',
        '  <LagFormat>7</LagFormat>',
        '</PredecessorLink>',
      ]),
      '  </Tasks>',
      '</Project>',
      '',
    ].join('\n'),
  );
});

test('two tasks with one id and a cycle of parents are refused', () => {
  const f = { start: 'start', end: 'end', parent: 'parent' } as const;
  const one = (id: string, parent?: string) => ({ id, start: 0, end: 60, ...(parent && { parent }) });
  assert.throws(() => mspdiTasks([one('a'), one('a')], f, { id, zone: 'UTC' }), /two tasks have id a/);
  assert.throws(() => mspdiTasks([one('a', 'b'), one('b', 'a')], f, { id, zone: 'UTC' }), /cycle/);
});

test('with no tasks the file has no Tasks, and its calendar works all day every day without a calendar option', () => {
  const file = mspdiTasks<{ id: string; start: number }>([], { start: 'start', end: 'start' }, { id, zone: 'UTC' });
  assert.equal(file.tasks.length, 0);
  const allDay = ['<DayWorking>1</DayWorking>', '<WorkingTimes>', '  <WorkingTime>', '    <FromTime>00:00:00</FromTime>', '    <ToTime>00:00:00</ToTime>', '  </WorkingTime>', '</WorkingTimes>'];
  const weekDay = (n: number) => ['<WeekDay>', `  <DayType>${n}</DayType>`, ...allDay.map((l) => `  ${l}`), '</WeekDay>'];
  assert.equal(
    writeMspdi(file),
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Project xmlns="http://schemas.microsoft.com/project">',
      '  <SaveVersion>14</SaveVersion>',
      '  <ScheduleFromStart>1</ScheduleFromStart>',
      '  <CurrencyCode>USD</CurrencyCode>',
      '  <CalendarUID>1</CalendarUID>',
      '  <MinutesPerDay>1440</MinutesPerDay>',
      '  <MinutesPerWeek>10080</MinutesPerWeek>',
      '  <Calendars>',
      '    <Calendar>',
      '      <UID>1</UID>',
      '      <Name>Standard</Name>',
      '      <IsBaseCalendar>1</IsBaseCalendar>',
      '      <BaseCalendarUID>-1</BaseCalendarUID>',
      '      <WeekDays>',
      ...[1, 2, 3, 4, 5, 6, 7].flatMap(weekDay).map((l) => `        ${l}`),
      '      </WeekDays>',
      '    </Calendar>',
      '  </Calendars>',
      '</Project>',
      '',
    ].join('\n'),
  );
});

test('a file written without a calendar reads back as working all day', () => {
  const at = (text: string) => asMinute(Date.parse(`${text}Z`) / 60_000);
  const tasks = [
    { id: 'a', start: at('2026-11-07T20:00'), end: at('2026-11-08T08:00'), work: 720 },
    { id: 'b', start: at('2026-11-08T08:00'), end: at('2026-11-08T20:00'), work: 720, after: [{ source: 'a' }] },
  ];
  const fields = { start: 'start', end: 'end', duration: 'work', predecessors: 'after' } as const;
  const file = readMspdi(writeMspdi(mspdiTasks(tasks, fields, { id, zone: 'UTC', dates: 'scheduled' })));
  const { calendar } = mspdiCalendars(file);
  const f = mspdiFields(file);
  const store = createStore<MspdiTask>({ getId: (r) => r.id, records: file.tasks });
  autoSchedule(store, f, { project: { start: at('2026-11-07T20:00') }, calendar, zone: 'UTC' });
  const later = { wall: (at('2026-11-07T22:00') * 60_000) as WallTime, dateOnly: false };
  store.transact((d) => d.update('1', (r) => f.start.write(r, later, 'UTC')));
  const dates = (i: string) => ['Start', 'Finish'].map((n) => mspdiText(store.get(i)!, n));
  assert.deepEqual([dates('1'), dates('2')], [['2026-11-07T22:00:00', '2026-11-08T10:00:00'], ['2026-11-08T10:00:00', '2026-11-08T22:00:00']], 'both move two hours across the weekend night');
  assert.deepEqual(calendar.week, Array(7).fill([[0, 1440]]), 'every day 00:00 to 24:00, as a file with no Calendar reads');
});

test('a calendar day with more than five ranges is refused', () => {
  const one = [{ id: 'a', start: 0, end: 60 }];
  const f = { start: 'start', end: 'end' } as const;
  const sunday = (hours: DayHours) => ({ id, zone: 'UTC', calendar: new WorkCalendar({ week: [hours, [], [], [], [], [], []] }) });
  const six: DayHours = [0, 2, 4, 6, 8, 10].map((h) => [h * 60, h * 60 + 60]);
  assert.throws(() => mspdiTasks(one, f, sunday(six)), { name: 'RangeError', message: /6 working ranges/ });
  const holiday = { id, zone: 'UTC', calendar: new WorkCalendar({ week: Array(7).fill([]), exceptions: [[3, six]] }) };
  assert.throws(() => mspdiTasks(one, f, holiday), { name: 'RangeError', message: /6 working ranges/ }, 'an exception day too');
  const touching: DayHours = [[0, 60], [60, 120], [180, 240], [300, 360], [420, 480], [540, 600]];
  const file = mspdiTasks(one, f, sunday(touching));
  assert.equal(writeMspdi(file).split('<WorkingTime>').length - 1, 5, 'six ranges, two of them touching, are five');
  assert.deepEqual(mspdiCalendars(file).calendar.week[0], [[0, 120], [180, 240], [300, 360], [420, 480], [540, 600]]);
});

test('a chain of 10,000 nested parents writes without overflowing the stack', () => {
  const n = 10_000;
  const chain = Array.from({ length: n }, (_, i) => ({ id: String(i), start: 0, end: 60, ...(i && { parent: String(i - 1) }) }));
  const file = readMspdi(writeMspdi(mspdiTasks(chain, { start: 'start', end: 'end', parent: 'parent' }, { id, zone: 'UTC' })));
  const last = file.tasks.find((t) => t.id === String(n))!;
  assert.deepEqual([last.parent, mspdiText(last, 'OutlineLevel'), mspdiText(last, 'ID')], [String(n - 1), String(n), String(n)]);
});

test('a date-only start in a zone that skips its midnight is written as that midnight', () => {
  const file = mspdiTasks([{ id: 'a', start: '2026-09-06', end: '2026-09-06' }], { start: keyField('start', time), end: keyField('end', time) }, { id, zone: 'America/Santiago' });
  const task = file.tasks.find((t) => t.id === '1')!;
  assert.deepEqual(['Start', 'Finish'].map((n) => task.children.find((c) => c.name === n)?.text), ['2026-09-06T00:00:00', '2026-09-07T00:00:00']);
});

test('a calendar with named periods and holidays is written as WorkWeeks and read back the same', () => {
  const day = (text: string) => Date.parse(`${text}T00:00Z`) / 86_400_000;
  const nine: DayHours = [[540, 1020]];
  const short: DayHours = [[540, 780]];
  const week = [[], nine, nine, nine, nine, nine, []] as DayHours[];
  const calendar = new WorkCalendar({
    week,
    exceptions: [[day('2026-12-25'), []], [day('2026-12-24'), short]],
    exceptionNames: [[day('2026-12-25'), 'Christmas'], [day('2026-12-24'), 'Eve & <half> day']],
    weeks: [
      { from: day('2026-07-01'), to: day('2026-09-01'), week: week.map((h, i) => (i && i < 6 ? short : h)), name: 'Summer hours' },
      { from: day('2026-11-02'), to: day('2026-11-07'), week, name: 'Normal again' },
    ],
  });
  const file = mspdiTasks([{ id: 'a', start: 0, end: 60 }], { start: 'start', end: 'end' }, { id, zone: 'UTC', calendar });
  const text = writeMspdi(file);
  assert.equal(text.split('<WorkWeek>').length - 1, 2, 'one WorkWeek for each period, not one Exception for each of its 62 days');
  assert.equal(text.split('<Exception>').length - 1, 2);
  const read = mspdiCalendars(file).calendar;
  const ranges = [...(read.spec.weeks ?? [])];
  assert.deepEqual(ranges.map((r) => [r.from, r.to, r.name]), [...(calendar.spec.weeks ?? [])].map((r) => [r.from, r.to, r.name]), 'the same periods with the same names');
  assert.deepEqual([...(read.spec.exceptionNames ?? [])], [...(calendar.spec.exceptionNames ?? [])], 'and the same exception names');
  for (let d = day('2026-01-01'); d < day('2027-01-01'); d++) assert.deepEqual(read.dayHours(d), calendar.dayHours(d), `the hours of ${new Date(d * 86_400_000).toISOString().slice(0, 10)}`);
});

// A length in clock time has to leave with a DurationFormat that says so. With a work format the file reads
// PT24H0M0S as three working days, in Project and in our own reader, and the task is no longer 24 hours long.
test('a clock-time length exports with an elapsed DurationFormat and reads back with its unit, length and dates', () => {
  const week = new WorkCalendar({ week: [[], ...Array<DayHours>(5).fill([[480, 720], [780, 1020]]), []] });
  const dec = (day: number, hour: number) => new Date(Date.UTC(2026, 11, day, hour)).toISOString().slice(0, 19);
  const rows = [
    { id: 'pour', name: 'Pour', kind: 'task', start: dec(4, 8), end: dec(4, 17), duration: 480 },
    { id: 'cure', name: 'Cure', kind: 'task', start: dec(4, 17), end: dec(5, 17), duration: 24 * 60, unit: 'elapsed' },
    { id: 'wash', name: 'Wash', kind: 'task', start: dec(5, 17), end: dec(5, 18, ), duration: 90, unit: 'elapsed' },
  ];
  const map = { ...fields, duration: 'duration', durationUnit: 'unit' } as never;
  const out = writeMspdi(mspdiTasks(rows as never, map, { id, zone: 'UTC', calendar: week }));
  const file = readMspdi(out);
  const f = mspdiFields(file, { zone: 'UTC' });
  const got = taskTimes(f, 'UTC', (r) => (r.durationUnit === 'elapsed' ? new WorkCalendar({ week: Array.from({ length: 7 }, () => [[0, 1440]] as const) }) : week));
  const back = new Map(file.tasks.map((t) => [t.id, t]));
  const want = taskTimes(map, 'UTC');
  assert.deepEqual(
    rows.map((_, i) => mspdiText(back.get(String(i + 1))!, 'DurationFormat')),
    ['7', '8', '4'],
    'work minutes keep 7; a whole day of clock time is 8 and 90 minutes of it 4, as an elapsed lag is written',
  );
  for (const [i, t] of rows.entries()) {
    const r = back.get(String(i + 1))!;
    assert.equal(r.durationUnit, t.unit, `${t.id} unit`);
    assert.equal(got.duration(r), t.duration, `${t.id} length`);
    assert.equal(got.start(r), want.start(t as never), `${t.id} start`);
    assert.equal(got.end(r), want.end(t as never), `${t.id} end`);
    assert.equal(mspdiText(r, 'ManualDuration'), mspdiText(r, 'Duration'), `${t.id} manual twin`);
  }
});
