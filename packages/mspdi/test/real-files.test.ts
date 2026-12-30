// What real Microsoft Project files hold that the adapter did not keep: the work DurationFormats Project 2010 and
// later write, the Manual* dates of a manually scheduled task, the actual fields that follow a percent, the order and
// recurrence of calendar exceptions, and names a file cannot be written with.
//
// Every expected value here comes from a Project-written file or a published Microsoft page, named at its test. The
// sample counts are over the 203 public MSPDI files the file exchange study read (MPXJ junit/data, Aspose examples,
// GanttProject test resources); the files themselves are not in this repo, so the cases are written out by hand.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { mspdiCalendars, mspdiFields, mspdiText, readMspdi, writeMspdi, type MspdiElement, type MspdiTask } from '@flowact/mspdi';
import type { TimeValue, WallTime } from '@flowact/time';

const dir = new URL('../../../fixtures/contracts/mspdi/', import.meta.url);
const read = (file: string) => readMspdi(readFileSync(new URL(file, dir), 'utf8'));
const at = (text: string): TimeValue => ({ wall: Date.parse(`${text}Z`) as WallTime, dateOnly: false });
const H = 60;

/** A whole file around `tasks`, so a case can be written out as the elements it is about. */
const project = (body: string) =>
  readMspdi(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Project xmlns="http://schemas.microsoft.com/project">\n${body}\n</Project>\n`);
const texts = (t: MspdiTask, ...names: string[]) => names.map((n) => mspdiText(t, n));
const childNames = (e: MspdiElement) => (e.children ?? []).map((c) => c.name);

// DurationFormat 53 and 21. Project 2010 and later write 53 on most tasks: 1,436 of the sample's leaf tasks carry it
// and every one has a Duration equal to the working time between Start and Finish, as do all 25 leaf tasks with 21.
// The Microsoft DurationFormat page calls both "null", which is the display unit, not the basis.
// https://learn.microsoft.com/en-us/office-project/xml-data-interchange/durationformat-element
const dayTask = (uid: string, format: string) => `
  <Task>
    <UID>${uid}</UID>
    <Name>Day ${uid}</Name>
    <Start>2026-11-02T08:00:00</Start>
    <Finish>2026-11-02T17:00:00</Finish>
    <Duration>PT8H0M0S</Duration>
    <DurationFormat>${format}</DurationFormat>
    <RemainingDuration>PT8H0M0S</RemainingDuration>
  </Task>`;

test('DurationFormat 53 and 21 read and write as work time', () => {
  const file = project(`  <Tasks>${dayTask('1', '53')}${dayTask('2', '21')}${dayTask('3', '7')}</Tasks>`);
  const f = mspdiFields(file, { actuals: true });
  for (const t of file.tasks) {
    const format = mspdiText(t, 'DurationFormat')!;
    assert.equal(f.duration.read(t), 8 * H, `DurationFormat ${format} is work minutes`);
    assert.equal(f.remaining.read(t), 8 * H, `RemainingDuration of DurationFormat ${format}`);
    assert.equal(mspdiText(f.duration.write(t, 12 * H), 'Duration'), 'PT12H0M0S', `DurationFormat ${format} is written`);
    assert.equal(mspdiText(f.remaining.write(t, 4 * H), 'RemainingDuration'), 'PT4H0M0S', `RemainingDuration of DurationFormat ${format}`);
  }
});

test('a length that cannot be written is refused, not dropped', () => {
  // 19 is a percent format: no public page says what its Duration counts, so no minutes can be put in it. An elapsed
  // Duration holds clock minutes, which the engine can read and the task carries as `durationUnit`, but the write of
  // one is left to writeMspdi, which works it out again from the new wall clocks.
  const file = project(`  <Tasks>${dayTask('1', '19')}${dayTask('2', '6')}${dayTask('3', '99')}</Tasks>`);
  const f = mspdiFields(file, { actuals: true });
  const [percent, elapsed, unknown] = file.tasks as [MspdiTask, MspdiTask, MspdiTask];
  assert.throws(() => f.duration.write(percent, 12 * H), /DurationFormat 19/, 'a percent Duration');
  assert.throws(() => f.remaining.write(percent, 4 * H), /DurationFormat 19/, 'a percent RemainingDuration');
  assert.throws(() => f.duration.write(unknown, 12 * H), /DurationFormat 99/, 'an unknown format');
  assert.equal(f.duration.write(elapsed, 12 * H), elapsed, 'an elapsed Duration is left to the writer');
  assert.equal(mspdiText(f.remaining.write(elapsed, 4 * H), 'RemainingDuration'), 'PT4H0M0S', 'an elapsed RemainingDuration holds clock minutes');
  assert.equal(f.duration.write(percent, undefined as never) === percent, true, 'reading the value back writes nothing');
});

// Manual* dates. All 1,137 manually scheduled tasks of the sample hold ManualStart equal to Start, ManualFinish equal
// to Finish and ManualDuration equal to Duration; Project puts the task where Manual* says, so an edit that leaves
// them behind does not move the task.
const manualTask = `
  <Task>
    <UID>1</UID>
    <Name>Dig</Name>
    <Manual>1</Manual>
    <Start>2026-11-02T08:00:00</Start>
    <Finish>2026-11-03T17:00:00</Finish>
    <Duration>PT16H0M0S</Duration>
    <ManualStart>2026-11-02T08:00:00</ManualStart>
    <ManualFinish>2026-11-03T17:00:00</ManualFinish>
    <ManualDuration>PT16H0M0S</ManualDuration>
    <DurationFormat>53</DurationFormat>
  </Task>`;

test('editing a manually scheduled task writes its Manual dates too', () => {
  const file = project(`  <Tasks>${manualTask}</Tasks>`);
  const f = mspdiFields(file);
  const task = file.tasks[0]!;
  const moved = f.start.write(task, at('2026-11-04T08:00'), 'UTC');
  assert.deepEqual(texts(moved, 'Start', 'ManualStart'), ['2026-11-04T08:00:00', '2026-11-04T08:00:00']);
  const ended = f.end.write(task, at('2026-11-05T17:00'), 'UTC');
  assert.deepEqual(texts(ended, 'Finish', 'ManualFinish'), ['2026-11-05T17:00:00', '2026-11-05T17:00:00']);
  const longer = f.duration.write(task, 24 * H);
  assert.deepEqual(texts(longer, 'Duration', 'ManualDuration'), ['PT24H0M0S', 'PT24H0M0S']);
  assert.equal(f.start.write(task, at('2026-11-02T08:00'), 'UTC'), task, 'the same text returns the record');
});

test('an automatically scheduled task keeps the Manual elements it has', () => {
  // Manual 0 with a ManualStart is how 584 sample tasks are written: the element is a leftover of a past mode and
  // moving the task must not touch it, or the file says the task was once pinned somewhere it never was.
  const file = project(`  <Tasks>${manualTask.replace('<Manual>1<', '<Manual>0<')}</Tasks>`);
  const task = file.tasks[0]!;
  const moved = mspdiFields(file).start.write(task, at('2026-11-04T08:00'), 'UTC');
  assert.deepEqual(texts(moved, 'Start', 'ManualStart'), ['2026-11-04T08:00:00', '2026-11-02T08:00:00']);
});

test('a manual element is added at its place among the 2010 task elements', () => {
  const file = project(`  <Tasks>
    <Task>
      <UID>1</UID>
      <Name>Dig</Name>
      <Manual>1</Manual>
      <Start>2026-11-02T08:00:00</Start>
      <Finish>2026-11-03T17:00:00</Finish>
      <Duration>PT16H0M0S</Duration>
      <DurationFormat>53</DurationFormat>
    </Task>
  </Tasks>`);
  const f = mspdiFields(file);
  const task = file.tasks[0]!;
  const written = f.duration.write(f.end.write(f.start.write(task, at('2026-11-04T08:00'), 'UTC'), at('2026-11-05T17:00'), 'UTC'), 24 * H);
  // 1,720 sample tasks write Manual between Name and Type and the three dates between Duration and DurationFormat.
  assert.deepEqual(childNames(written), ['UID', 'Name', 'Manual', 'Start', 'Finish', 'Duration', 'ManualStart', 'ManualFinish', 'ManualDuration', 'DurationFormat']);
});

// Progress. Of the sample's 11 tasks at 100 per cent every one holds ActualStart, ActualFinish and an ActualDuration
// equal to Duration; of the 2,746 at 0 per cent, 2,722 hold ActualDuration zero and 2,727 a RemainingDuration equal to
// Duration; none of the 38 in between holds an ActualFinish. A 100 per cent task without actual dates can show as 99.
// https://stackoverflow.com/q/49795956
test('a progress write keeps the actual fields consistent with the percent', () => {
  const file = read('actuals.xml');
  const f = mspdiFields(file, { actuals: true });
  const [done, under, waiting] = file.tasks as [MspdiTask, MspdiTask, MspdiTask];
  const fields = (t: MspdiTask) => texts(t, 'PercentComplete', 'ActualStart', 'ActualFinish', 'ActualDuration', 'RemainingDuration');

  assert.deepEqual(fields(f.progress.write(waiting, 1)), ['100', '2026-11-09T08:00:00', '2026-11-10T17:00:00', 'PT16H0M0S', 'PT0H0M0S'], 'finishing takes the task dates');
  assert.deepEqual(fields(f.progress.write(waiting, 0.5)), ['50', '2026-11-09T08:00:00', undefined, 'PT8H0M0S', 'PT8H0M0S'], 'starting takes the start only');
  assert.deepEqual(fields(f.progress.write(under, 1)), ['100', '2026-11-04T08:00:00', '2026-11-06T17:00:00', 'PT24H0M0S', 'PT0H0M0S'], 'the actual start it already had stays');
  assert.deepEqual(fields(f.progress.write(done, 0.5)), ['50', '2026-11-02T08:00:00', undefined, 'PT20H0M0S', 'PT20H0M0S'], 'below 100 the task has not finished');
  assert.deepEqual(fields(f.progress.write(done, 0)), ['0', undefined, undefined, 'PT0H0M0S', 'PT40H0M0S'], 'at 0 the task has not started either');
  assert.equal(f.progress.write(under, 0.67), under, 'the percent it already reads writes nothing');
});

// Of the 2,566 leaf tasks the public sample files hold below 100 percent, not one carries an ActualFinish, and all 11
// at 100 carry one. The 14 below 100 that carry an ActualStart are one hand-built fixture task with no Start, no work
// and no actual duration. Microsoft's own field pages say only the forward rule (100 sets the finish, above 0 sets
// the start) and are silent on what a percent going down does, so the rule here comes from the files, not the pages.
test('a percent that goes down takes away the actual dates that contradict it', () => {
  const f = mspdiFields(read('actuals.xml'), { actuals: true });
  const [done] = read('actuals.xml').tasks as [MspdiTask];
  const at = (t: MspdiTask) => texts(t, 'PercentComplete', 'ActualStart', 'ActualFinish');

  // Last write wins, so the two orders differ on purpose: each says what its caller asked for last.
  const dateLast = f.actualEnd.write(f.progress.write(done, 0.5), { wall: Date.parse('2026-11-07T15:00:00Z') as WallTime, dateOnly: false }, 'UTC');
  assert.deepEqual(at(dateLast), ['50', '2026-11-02T08:00:00', '2026-11-07T15:00:00'], 'an actual end written after the percent stands');
  assert.deepEqual(at(f.progress.write(dateLast, 0.25)), ['25', '2026-11-02T08:00:00', undefined], 'and the next percent takes it away again');
  assert.deepEqual(at(f.progress.write(f.actualStart.write(done, null, 'UTC'), 0)), ['0', undefined, undefined], 'a start the store cleared stays clear');
  assert.deepEqual(at(f.progress.write(f.progress.write(done, 0), 1)), ['100', '2026-11-02T08:00:00', '2026-11-07T15:00:00'], 'undo puts the dates back from the task dates');
});

test('a progress write without a readable Duration writes only the percent and the dates', () => {
  const file = project(`  <Tasks>
    <Task><UID>1</UID><Name>Sign off</Name><Start>2026-11-02T08:00:00</Start><Finish>2026-11-02T08:00:00</Finish><Milestone>1</Milestone></Task>
  </Tasks>`);
  const task = file.tasks[0]!;
  const done = mspdiFields(file).progress.write(task, 1);
  assert.deepEqual(childNames(done), ['UID', 'Name', 'Start', 'Finish', 'Milestone', 'PercentComplete', 'ActualStart', 'ActualFinish']);
});

// Calendar exceptions. MPXJ's MSPDI writer records that Project ignores exceptions that are not in date order.
// https://github.com/joniles/mpxj/blob/92faa9a/src/main/java/org/mpxj/mspdi/MSPDIWriter.java
test('a calendar edit writes its exceptions in date order', () => {
  const file = project(`  <CalendarUID>1</CalendarUID>
  <Calendars>
    <Calendar>
      <UID>1</UID>
      <Name>Standard</Name>
      <IsBaseCalendar>1</IsBaseCalendar>
      <WeekDays>
        <WeekDay><DayType>1</DayType><DayWorking>0</DayWorking></WeekDay>
        <WeekDay><DayType>2</DayType><DayWorking>1</DayWorking><WorkingTimes><WorkingTime><FromTime>08:00:00</FromTime><ToTime>16:00:00</ToTime></WorkingTime></WorkingTimes></WeekDay>
        <WeekDay><DayType>3</DayType><DayWorking>1</DayWorking><WorkingTimes><WorkingTime><FromTime>08:00:00</FromTime><ToTime>16:00:00</ToTime></WorkingTime></WorkingTimes></WeekDay>
        <WeekDay><DayType>4</DayType><DayWorking>1</DayWorking><WorkingTimes><WorkingTime><FromTime>08:00:00</FromTime><ToTime>16:00:00</ToTime></WorkingTime></WorkingTimes></WeekDay>
        <WeekDay><DayType>5</DayType><DayWorking>1</DayWorking><WorkingTimes><WorkingTime><FromTime>08:00:00</FromTime><ToTime>16:00:00</ToTime></WorkingTime></WorkingTimes></WeekDay>
        <WeekDay><DayType>6</DayType><DayWorking>1</DayWorking><WorkingTimes><WorkingTime><FromTime>08:00:00</FromTime><ToTime>16:00:00</ToTime></WorkingTime></WorkingTimes></WeekDay>
        <WeekDay><DayType>7</DayType><DayWorking>0</DayWorking></WeekDay>
      </WeekDays>
      <Exceptions>
        <Exception><TimePeriod><FromDate>2026-07-01T00:00:00</FromDate><ToDate>2026-07-01T23:59:00</ToDate></TimePeriod><Occurrences>1</Occurrences><Type>1</Type><DayWorking>0</DayWorking></Exception>
      </Exceptions>
    </Calendar>
  </Calendars>`);
  const spec = mspdiCalendars(file).calendars.get('1')!.spec;
  const day = (iso: string) => Date.parse(`${iso}T00:00Z`) / 86_400_000;
  // Two more holidays, one before the file's and one after it, in the order the editor happens to hand them over.
  const exceptions = [...(spec.exceptions ?? []), [day('2026-12-25'), []], [day('2026-03-02'), []]] as [number, []][];
  const text = writeMspdi(file, { calendars: new Map([['1', { ...spec, exceptions }]]) });
  const dates = [...text.matchAll(/<FromDate>(\d{4}-\d\d-\d\d)/g)].map((m) => m[1]);
  assert.deepEqual(dates, ['2026-03-02', '2026-07-01', '2026-12-25']);
  assert.deepEqual(holidays(readMspdi(text)), ['2026-03-02', '2026-07-01', '2026-12-25']);
});

// Recurring exceptions. Both cases are read off Project-written files whose Occurrences and ToDate pin the arithmetic:
// the last occurrence the count allows falls exactly on ToDate (MPXJ junit/data/generated/calendar-recurring-exceptions).
const recurring = (body: string, weekStartDay: string) => `  <CalendarUID>1</CalendarUID>
  <WeekStartDay>${weekStartDay}</WeekStartDay>
  <Calendars>
    <Calendar>
      <UID>1</UID>
      <Name>Standard</Name>
      <IsBaseCalendar>1</IsBaseCalendar>
      <WeekDays>${Array.from({ length: 7 }, (_, i) => `<WeekDay><DayType>${i + 1}</DayType><DayWorking>1</DayWorking><WorkingTimes><WorkingTime><FromTime>08:00:00</FromTime><ToTime>16:00:00</ToTime></WorkingTime></WorkingTimes></WeekDay>`).join('')}</WeekDays>
      <Exceptions>${body}</Exceptions>
    </Calendar>
  </Calendars>`;
const holidays = (file: ReturnType<typeof readMspdi>) =>
  [...mspdiCalendars(file).calendars.get('1')!.spec.exceptions!]
    .map(([day]) => day)
    .sort((a, b) => a - b)
    .map((d) => new Date(d * 86_400_000).toISOString().slice(0, 10));

test('a daily recurring exception steps by its Period', () => {
  // "Daily 2": Type 7, Period 3, Occurrences 4, 2000-02-01 to 2000-02-10. Every third day from the first lands the
  // fourth on 02-10, which is the ToDate Project wrote; every day would have ended it on 02-04.
  const file = project(
    recurring(
      '<Exception><EnteredByOccurrences>1</EnteredByOccurrences><TimePeriod><FromDate>2000-02-01T00:00:00</FromDate><ToDate>2000-02-10T23:59:00</ToDate></TimePeriod><Occurrences>4</Occurrences><Name>Daily 2</Name><Type>7</Type><Period>3</Period><DayWorking>0</DayWorking></Exception>',
      '1',
    ),
  );
  assert.deepEqual(holidays(file), ['2000-02-01', '2000-02-04', '2000-02-07', '2000-02-10']);
});

test('a weekly recurring exception counts its weeks from Sunday, not from WeekStartDay', () => {
  // "Weekly 7 Sunday": Type 6, Period 7, DaysOfWeek 1 (Sunday), Occurrences 9, 2001-01-01 to 2002-03-17, in a file
  // whose WeekStartDay is 1 (Monday). Counting the seven-week cycle from Sunday puts the ninth on 2002-03-17, the
  // ToDate Project wrote; counting it from Monday puts the ninth on 2002-02-03.
  const file = project(
    recurring(
      '<Exception><EnteredByOccurrences>1</EnteredByOccurrences><TimePeriod><FromDate>2001-01-01T00:00:00</FromDate><ToDate>2002-03-17T23:59:00</ToDate></TimePeriod><Occurrences>9</Occurrences><Name>Weekly 7 Sunday</Name><Type>6</Type><Period>7</Period><DaysOfWeek>1</DaysOfWeek><DayWorking>0</DayWorking></Exception>',
      '1',
    ),
  );
  assert.deepEqual(holidays(file), ['2001-02-18', '2001-04-08', '2001-05-27', '2001-07-15', '2001-09-02', '2001-10-21', '2001-12-09', '2002-01-27', '2002-03-17']);
});

// Names. A tab in a name is reported to stop a Project import, the 2007 schema caps a name at 512 characters, and a
// control character stopped the whole export before.
// https://knowledge.broadcom.com/external/article/189603/msp-error-an-import-error-occurred-due-t.html
// http://schemas.microsoft.com/project/2007/mspdi_pj12.xsd
test('a name is tidied so that one of them cannot stop the export', () => {
  const file = read('hierarchy.xml');
  const f = mspdiFields(file);
  const task = file.tasks[2]!;
  const name = (value: string) => mspdiText(f.name.write(task, value), 'Name');
  assert.equal(name('Draft\tspec\r\nagain'), 'Draft spec again', 'a tab and a line break become one space');
  assert.equal(name('Draft\u0007spec'), 'Draftspec', 'a control character is dropped');
  assert.equal(name('  Draft spec  '), 'Draft spec', 'the ends are trimmed');
  assert.equal(name('x'.repeat(600)), 'x'.repeat(512), '512 characters at most');
  assert.equal(name('Draft spec'), 'Draft spec', 'a name that needs nothing is left alone');
  assert.equal(f.name.write(task, 'Draft spec'), task, 'the same text returns the record');
  assert.equal(name('Draft \ud800spec'), 'Draft spec', 'a lone surrogate, which XML cannot hold, goes');
  assert.equal(mspdiFields(file).name.read(f.name.write(task, `${'y'.repeat(511)}\u{1f600}`))!.length, 511, 'a surrogate pair is not cut in half');
});

test('a tidied name is written and read back whole', () => {
  const file = read('hierarchy.xml');
  const f = mspdiFields(file);
  const long = `${'Survey\tthe '.repeat(80)}site`;
  const tasks = file.tasks.map((t) => (t.id === '2' ? f.name.write(t, long) : t));
  const back = readMspdi(writeMspdi(file, { tasks }));
  const written = mspdiFields(back).name.read(back.tasks.find((t) => t.id === '2')!)!;
  assert.equal(written.length, 512);
  assert.equal(written.includes('\t'), false);
  assert.equal(written.slice(0, 18), 'Survey the Survey ');
});

test('a calendar exception name is tidied with the same rule', () => {
  const file = read('calendar.xml');
  const spec = mspdiCalendars(file).calendars.get('1')!.spec;
  const day = Date.parse('2027-03-02T00:00Z') / 86_400_000;
  const names = [...(spec.exceptionNames ?? []), [day, 'Winter\tbreak\nday'] as const];
  const exceptions = [...(spec.exceptions ?? []), [day, []]] as [number, []][];
  const text = writeMspdi(file, { calendars: new Map([['1', { ...spec, exceptions, exceptionNames: names }]]) });
  assert.equal(new Map(mspdiCalendars(readMspdi(text)).calendars.get('1')!.spec.exceptionNames).get(day), 'Winter break day');
});
