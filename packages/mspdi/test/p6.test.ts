// The Primavera P6 path: each row of the P6 data map table over an
// MSPDI file written here by hand from the Microsoft schema pages, never a P6 export. Read rows go through the accessors,
// rows the design changed through writeMspdi, and pass-through rows keep their bytes after a date edit.
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { mspdiCalendars, mspdiFields, mspdiText, readMspdi, writeMspdi, type MspdiElement, type MspdiFile, type MspdiTask } from '@flowact/mspdi';
import { asMinute, type Constraint } from '@flowact/scheduling';
import type { TimeValue, WallTime } from '@flowact/time';

const at = (text: string): TimeValue => ({ wall: Date.parse(`${text}Z`) as WallTime, dateOnly: false });
const minute = (text: string) => asMinute(Date.parse(`${text}Z`) / 60_000);
const task = (file: MspdiFile, id: string) => file.tasks.find((t) => t.id === id)!;
const source = (e: MspdiElement): string =>
  e.raw!.before + e.raw!.open + (e.children ? e.children.map(source).join('') + e.raw!.after! : e.raw!.inner!) + e.raw!.close;
function changedLines(before: string, after: string): string[] {
  const a = before.split('\n');
  const b = after.split('\n');
  assert.equal(b.length, a.length, 'the same line count');
  return b.flatMap((line, i) => (line === a[i] ? [] : [line.trim()]));
}

const row = (t: TestContext, name: string, fn: () => void) => t.test(name, fn);
const rows = (name: string, fn: (t: TestContext) => Promise<void>) => test(name, fn);

const hours = '<WorkingTimes><WorkingTime><FromTime>08:00:00</FromTime><ToTime>12:00:00</ToTime></WorkingTime><WorkingTime><FromTime>13:00:00</FromTime><ToTime>17:00:00</ToTime></WorkingTime></WorkingTimes>';
const weekDay = (day: number, working: boolean) =>
  `\n        <WeekDay><DayType>${day}</DayType><DayWorking>${working ? 1 : 0}</DayWorking>${working ? hours : ''}</WeekDay>`;

const P6 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project">
  <SaveVersion>14</SaveVersion>
  <Name>p6.xml</Name>
  <Title>Plant upgrade</Title>
  <Subject>Schedule exchange</Subject>
  <Category>Capital</Category>
  <Manager>Planner</Manager>
  <ScheduleFromStart>1</ScheduleFromStart>
  <StartDate>2026-11-02T08:00:00</StartDate>
  <FinishDate>2026-11-06T17:00:00</FinishDate>
  <FYStartDate>4</FYStartDate>
  <CriticalSlackLimit>0</CriticalSlackLimit>
  <CurrencyDigits>2</CurrencyDigits>
  <CurrencySymbol>$</CurrencySymbol>
  <CurrencyCode>USD</CurrencyCode>
  <CurrencySymbolPosition>0</CurrencySymbolPosition>
  <CalendarUID>1</CalendarUID>
  <MinutesPerDay>480</MinutesPerDay>
  <MinutesPerWeek>2400</MinutesPerWeek>
  <DaysPerMonth>20</DaysPerMonth>
  <DefaultTaskType>0</DefaultTaskType>
  <DurationFormat>7</DurationFormat>
  <WorkFormat>2</WorkFormat>
  <FiscalYearStart>0</FiscalYearStart>
  <StatusDate>2026-11-03T17:00:00</StatusDate>
  <CurrentDate>2026-11-03T08:00:00</CurrentDate>
  <ExtendedAttributes>
    <ExtendedAttribute>
      <FieldID>188743731</FieldID>
      <FieldName>Text1</FieldName>
      <Alias>Area code</Alias>
    </ExtendedAttribute>
  </ExtendedAttributes>
  <Calendars>
    <Calendar>
      <UID>1</UID>
      <Name>Standard</Name>
      <IsBaseCalendar>1</IsBaseCalendar>
      <BaseCalendarUID>-1</BaseCalendarUID>
      <WeekDays>${[1, 2, 3, 4, 5, 6, 7].map((d) => weekDay(d, d > 1 && d < 7)).join('')}
      </WeekDays>
    </Calendar>
    <Calendar>
      <UID>2</UID>
      <Name>Four day crew</Name>
      <IsBaseCalendar>0</IsBaseCalendar>
      <BaseCalendarUID>1</BaseCalendarUID>
      <WeekDays>${weekDay(6, false)}
      </WeekDays>
    </Calendar>
  </Calendars>
  <Tasks>
    <Task>
      <UID>1</UID>
      <ID>1</ID>
      <Name>Phase A</Name>
      <WBS>1</WBS>
      <OutlineNumber>1</OutlineNumber>
      <OutlineLevel>1</OutlineLevel>
      <Start>2026-11-02T08:00:00</Start>
      <Finish>2026-11-06T17:00:00</Finish>
      <Duration>PT40H0M0S</Duration>
      <DurationFormat>7</DurationFormat>
      <Milestone>0</Milestone>
      <Summary>1</Summary>
    </Task>
    <Task>
      <UID>2</UID>
      <ID>2</ID>
      <Name>Design</Name>
      <Type>0</Type>
      <WBS>1.1</WBS>
      <OutlineNumber>1.1</OutlineNumber>
      <OutlineLevel>2</OutlineLevel>
      <Priority>700</Priority>
      <Start>2026-11-02T08:00:00</Start>
      <Finish>2026-11-03T17:00:00</Finish>
      <Duration>PT16H0M0S</Duration>
      <DurationFormat>7</DurationFormat>
      <Work>PT20H0M0S</Work>
      <EffortDriven>0</EffortDriven>
      <Milestone>0</Milestone>
      <Summary>0</Summary>
      <EarlyStart>2026-11-02T08:00:00</EarlyStart>
      <EarlyFinish>2026-11-03T17:00:00</EarlyFinish>
      <LateStart>2026-11-03T08:00:00</LateStart>
      <LateFinish>2026-11-04T17:00:00</LateFinish>
      <FixedCost>100</FixedCost>
      <FixedCostAccrual>3</FixedCostAccrual>
      <PercentComplete>0</PercentComplete>
      <Cost>1300</Cost>
      <RemainingDuration>PT16H0M0S</RemainingDuration>
      <RemainingCost>1300</RemainingCost>
      <ConstraintType>4</ConstraintType>
      <CalendarUID>2</CalendarUID>
      <ConstraintDate>2026-11-02T08:00:00</ConstraintDate>
      <Deadline>2026-11-04T17:00:00</Deadline>
      <IgnoreResourceCalendar>1</IgnoreResourceCalendar>
      <Notes>Scope from the owner</Notes>
      <PhysicalPercentComplete>0</PhysicalPercentComplete>
      <ExtendedAttribute>
        <FieldID>188743731</FieldID>
        <Value>EC-100</Value>
      </ExtendedAttribute>
      <Baseline>
        <Number>0</Number>
        <Start>2026-11-02T08:00:00</Start>
        <Finish>2026-11-03T17:00:00</Finish>
        <Duration>PT16H0M0S</Duration>
        <Work>PT20H0M0S</Work>
        <Cost>1300</Cost>
      </Baseline>
    </Task>
    <Task>
      <UID>3</UID>
      <ID>3</ID>
      <Name>Build</Name>
      <WBS>1.2</WBS>
      <OutlineNumber>1.2</OutlineNumber>
      <OutlineLevel>2</OutlineLevel>
      <Start>2026-11-03T08:00:00</Start>
      <Finish>2026-11-05T17:00:00</Finish>
      <Duration>PT24H0M0S</Duration>
      <DurationFormat>7</DurationFormat>
      <Milestone>0</Milestone>
      <PercentComplete>50</PercentComplete>
      <ActualStart>2026-11-03T08:00:00</ActualStart>
      <ActualDuration>PT12H0M0S</ActualDuration>
      <ActualCost>400</ActualCost>
      <ActualWork>PT12H0M0S</ActualWork>
      <RemainingDuration>PT12H0M0S</RemainingDuration>
      <PhysicalPercentComplete>40</PhysicalPercentComplete>
      <PredecessorLink>
        <PredecessorUID>2</PredecessorUID>
        <Type>3</Type>
        <LinkLag>4800</LinkLag>
        <LagFormat>7</LagFormat>
      </PredecessorLink>
    </Task>
    <Task>
      <UID>4</UID>
      <ID>4</ID>
      <Name>Handover</Name>
      <WBS>A-9</WBS>
      <OutlineNumber>1.3</OutlineNumber>
      <OutlineLevel>2</OutlineLevel>
      <Start>2026-11-06T17:00:00</Start>
      <Finish>2026-11-06T17:00:00</Finish>
      <Duration>PT0H0M0S</Duration>
      <Milestone>1</Milestone>
      <ConstraintType>3</ConstraintType>
      <ConstraintDate>2026-11-06T17:00:00</ConstraintDate>
      <PredecessorLink>
        <PredecessorUID>3</PredecessorUID>
        <Type>1</Type>
        <LinkLag>4800</LinkLag>
        <LagFormat>8</LagFormat>
      </PredecessorLink>
    </Task>
  </Tasks>
  <Resources>
    <Resource>
      <UID>1</UID>
      <ID>1</ID>
      <Name>Engineer</Name>
      <Type>1</Type>
      <Initials>E</Initials>
      <Group>Design</Group>
      <EmailAddress>engineer@example.com</EmailAddress>
      <MaxUnits>2</MaxUnits>
      <StandardRate>60</StandardRate>
      <OvertimeRate>90</OvertimeRate>
      <CalendarUID>2</CalendarUID>
      <Notes>Two engineers</Notes>
      <ExtendedAttribute>
        <FieldID>205520904</FieldID>
        <Value>Civil</Value>
      </ExtendedAttribute>
      <Rates>
        <Rate>
          <RatesFrom>2026-01-01T00:00:00</RatesFrom>
          <RatesTo>2027-12-31T23:59:00</RatesTo>
          <RateTable>0</RateTable>
          <StandardRate>60</StandardRate>
        </Rate>
      </Rates>
    </Resource>
    <Resource>
      <UID>2</UID>
      <ID>2</ID>
      <Name>Concrete</Name>
      <Type>0</Type>
      <MaterialLabel>m3</MaterialLabel>
    </Resource>
    <Resource>
      <UID>3</UID>
      <ID>3</ID>
      <Name>Reviewer</Name>
      <Type>1</Type>
      <CalendarUID>-1</CalendarUID>
    </Resource>
  </Resources>
  <Assignments>
    <Assignment>
      <UID>1</UID>
      <TaskUID>2</TaskUID>
      <ResourceUID>1</ResourceUID>
      <ActualCost>0</ActualCost>
      <ActualOvertimeWork>PT0H0M0S</ActualOvertimeWork>
      <ActualWork>PT0H0M0S</ActualWork>
      <Cost>960</Cost>
      <Finish>2026-11-03T17:00:00</Finish>
      <Start>2026-11-02T08:00:00</Start>
      <Units>1</Units>
      <Work>PT16H0M0S</Work>
      <WorkContour>0</WorkContour>
      <ExtendedAttribute>
        <FieldID>255852547</FieldID>
        <Value>Lead</Value>
      </ExtendedAttribute>
    </Assignment>
    <Assignment>
      <UID>2</UID>
      <TaskUID>2</TaskUID>
      <ResourceUID>3</ResourceUID>
      <Delay>4800</Delay>
      <Finish>2026-11-03T17:00:00</Finish>
      <Start>2026-11-03T08:00:00</Start>
      <Units>0.5</Units>
      <Work>PT4H0M0S</Work>
    </Assignment>
    <Assignment>
      <UID>3</UID>
      <TaskUID>3</TaskUID>
      <ResourceUID>2</ResourceUID>
      <Finish>2026-11-05T17:00:00</Finish>
      <Start>2026-11-04T08:00:00</Start>
      <Units>5</Units>
    </Assignment>
  </Assignments>
</Project>
`;

rows('P6 rows read', async (t) => {
  const file = readMspdi(P6);
  const f = mspdiFields(file);
  const [, design, build, handover] = file.tasks as [MspdiTask, MspdiTask, MspdiTask, MspdiTask];

  await row(t, 'T1 UID is the record id and ID is not read', () => {
    assert.deepEqual(file.tasks.map((x) => x.id), ['1', '2', '3', '4']);
    const renumbered = readMspdi(P6.replace('<ID>2</ID>', '<ID>99</ID>'));
    assert.deepEqual(renumbered.tasks.map((x) => [x.id, x.parent]), file.tasks.map((x) => [x.id, x.parent]));
  });
  await row(t, 'T2 Name reads and writes as name', () => {
    assert.equal(f.name.read(design), 'Design');
    assert.equal(mspdiText(f.name.write(design, 'Design A'), 'Name'), 'Design A');
  });
  await row(t, 'T4 OutlineLevel reads as parent', () => {
    assert.deepEqual(file.tasks.map((x) => x.parent), [undefined, '1', '1', '1']);
  });
  await row(t, 'T5 the eight constraint types read and write as Constraint', () => {
    assert.deepEqual(f.constraint.read(design), { type: 'SNET', date: minute('2026-11-02T08:00') });
    assert.deepEqual(f.constraint.read(handover), { type: 'MFO', date: minute('2026-11-06T17:00') });
    const date = minute('2026-11-04T08:00');
    const types = ['ASAP', 'ALAP', 'MSO', 'MFO', 'SNET', 'SNLT', 'FNET', 'FNLT'] as const;
    types.forEach((type, n) => {
      const c = (type === 'ASAP' || type === 'ALAP' ? { type } : { type, date }) as Constraint;
      const written = f.constraint.write(design, c);
      assert.equal(mspdiText(written, 'ConstraintType'), String(n), type);
      assert.equal(mspdiText(written, 'ConstraintDate'), 'date' in c ? '2026-11-04T08:00:00' : undefined, type);
      assert.deepEqual(f.constraint.read(readMspdi(writeMspdi(file, { tasks: file.tasks.with(1, written) })).tasks[1]!), c, type);
    });
  });
  await row(t, 'T7 Milestone reads as kind', () => {
    assert.deepEqual(file.tasks.map((x) => f.kind.read(x)), ['summary', 'task', 'task', 'milestone']);
  });
  await row(t, 'T9 Duration reads as work minutes', () => {
    assert.deepEqual(file.tasks.map((x) => f.duration.read(x)), [2400, 960, 1440, 0]);
  });
  await row(t, 'T14 links read their type and lag, a working one in work minutes and an elapsed one in clock minutes', () => {
    assert.deepEqual(build.predecessors, [{ source: '2', type: 'SS', lag: 480 }]);
    assert.deepEqual(handover.predecessors, [{ source: '3', type: 'FS', lag: 480, lagUnit: 'elapsed' }], 'LagFormat 8 is elapsed days');
  });
  await row(t, 'T15 Start and Finish read as start and end', () => {
    assert.deepEqual(f.start.read(design, 'UTC'), at('2026-11-02T08:00'));
    assert.deepEqual(f.end.read(design, 'UTC'), at('2026-11-03T17:00'));
  });
  await row(t, 'T19 task CalendarUID reads as calendar', () => {
    assert.deepEqual(file.tasks.map((x) => f.calendar.read(x)), [undefined, '2', undefined, undefined]);
  });
  await row(t, 'A1 R1 work assignments read with their units, material ones do not', () => {
    assert.deepEqual(f.assignments.read(design), [{ resource: '1', units: 1 }, { resource: '3', units: 0.5 }]);
    assert.deepEqual(f.assignments.read(build), [], 'Concrete is a material resource');
  });
  await row(t, 'C1 C7 the calendars and the project calendar read', () => {
    const { calendar, calendars } = mspdiCalendars(file);
    assert.deepEqual([...calendars.keys()], ['1', '2']);
    assert.equal(calendar, calendars.get('1'), 'the project CalendarUID');
    const day = [[480, 720], [780, 1020]];
    assert.deepEqual(calendar.week, [[], day, day, day, day, day, []]);
    assert.deepEqual(calendars.get('2')!.week, [[], day, day, day, day, [], []], 'the base calendar with Friday off');
  });
  await row(t, 'C2 R2 resource calendars and Max Units read', () => {
    const { resources } = mspdiCalendars(file);
    assert.deepEqual(file.resources.map((r) => resources.calendar(r)), ['2', undefined, undefined]);
    assert.deepEqual(file.resources.map((r) => resources.capacity(r)), [2, undefined, undefined]);
  });
  await row(t, 'P5 the project DurationFormat is the format of a task without one', () => {
    assert.equal(f.duration.read(handover), 0);
    const elapsed = readMspdi(P6.replace('<DurationFormat>7</DurationFormat>\n  <WorkFormat>', '<DurationFormat>8</DurationFormat>\n  <WorkFormat>'));
    const e = mspdiFields(elapsed);
    assert.equal(e.duration.read(task(elapsed, '4')), 0, 'elapsed days by the project format read as clock minutes');
    assert.equal(task(elapsed, '4').durationUnit, 'elapsed', 'and the task says so');
    assert.equal(task(elapsed, '2').durationUnit, undefined, 'a task with a work format of its own does not');
    assert.equal(e.duration.read(task(elapsed, '2')), 960, 'its own work format');
  });
});

/** Pass-through rows: the elements of each, by the record kind that holds them, that a date edit leaves as written. */
const KEPT: readonly (readonly [row: string, kind: 'Project' | 'Task' | 'Assignment' | 'Resource', names: readonly string[]])[] = [
  ['T1', 'Task', ['ID']],
  ['T6', 'Task', ['Priority']],
  ['T8', 'Task', ['IgnoreResourceCalendar']],
  ['T10', 'Task', ['Baseline']],
  ['T11', 'Task', ['ActualStart', 'ActualDuration', 'ActualCost', 'ActualWork']],
  ['T13', 'Task', ['Type', 'EffortDriven']],
  ['T16', 'Task', ['EarlyStart', 'EarlyFinish', 'LateStart', 'LateFinish']],
  ['T17', 'Task', ['Work']],
  ['T18', 'Task', ['Cost', 'FixedCost', 'RemainingCost', 'FixedCostAccrual']],
  ['T20', 'Task', ['Deadline']],
  ['T21', 'Task', ['PhysicalPercentComplete', 'PercentComplete']],
  ['T22', 'Task', ['Notes']],
  ['T23', 'Task', ['ExtendedAttribute']],
  ['A2', 'Assignment', ['Work']],
  ['A3', 'Assignment', ['ActualWork', 'ActualOvertimeWork']],
  ['A4', 'Assignment', ['Cost', 'ActualCost']],
  ['A5', 'Assignment', ['Delay']],
  ['A6', 'Assignment', ['WorkContour']],
  ['A7', 'Assignment', ['ExtendedAttribute']],
  ['C3', 'Project', ['MinutesPerDay', 'MinutesPerWeek']],
  ['C4', 'Project', ['DaysPerMonth']],
  ['C6', 'Project', ['FYStartDate', 'FiscalYearStart']],
  ['P1', 'Project', ['StartDate', 'StatusDate']],
  ['P4', 'Project', ['CurrentDate']],
  ['P6', 'Project', ['DefaultTaskType', 'WorkFormat']],
  ['P7', 'Project', ['CriticalSlackLimit']],
  ['P8', 'Project', ['CurrencySymbol', 'CurrencySymbolPosition', 'CurrencyDigits', 'Title', 'Manager', 'Subject', 'Category']],
  ['R3', 'Resource', ['ID', 'Name', 'Initials', 'StandardRate', 'OvertimeRate', 'Group', 'EmailAddress', 'MaterialLabel', 'Rates', 'Notes', 'ExtendedAttribute']],
];

const records = (file: MspdiFile, kind: (typeof KEPT)[number][1]): readonly MspdiElement[] =>
  kind === 'Project' ? [file.project] : kind === 'Task' ? file.tasks : kind === 'Resource' ? file.resources : file.tasks.flatMap((x) => x.assignments);
/** The source of each child named `name` of each record of `kind`, in file order. */
const sources = (file: MspdiFile, kind: (typeof KEPT)[number][1], name: string) =>
  records(file, kind).flatMap((r) => (r.children ?? []).filter((c) => c.name === name).map(source));

rows('P6 rows after a date edit', async (t) => {
  // Design ends on Monday 11-09 with five working days of its crew calendar; Build, already started, moves back to
  // Friday 10-30, before the project StartDate, and grows to four days.
  const file = readMspdi(P6);
  const f = mspdiFields(file);
  const design = f.duration.write(f.end.write(task(file, '2'), at('2026-11-09T17:00'), 'UTC'), 40 * 60);
  const build = f.duration.write(f.start.write(task(file, '3'), at('2026-10-30T08:00'), 'UTC'), 32 * 60);
  const out = writeMspdi(file, { tasks: [task(file, '1'), design, build, task(file, '4')] });
  const back = readMspdi(out);

  await t.test('the edit changes only the date, duration and project finish lines', () => {
    assert.deepEqual(changedLines(P6, out), [
      '<FinishDate>2026-11-09T17:00:00</FinishDate>',
      '<Finish>2026-11-09T17:00:00</Finish>',
      '<Duration>PT40H0M0S</Duration>',
      '<RemainingDuration>PT40H0M0S</RemainingDuration>',
      '<Start>2026-10-30T08:00:00</Start>',
      '<Duration>PT32H0M0S</Duration>',
      '<Finish>2026-11-09T17:00:00</Finish>',
    ]);
  });

  await row(t, 'T12 RemainingDuration follows Duration only before the task starts', () => {
    assert.equal(mspdiText(task(back, '2'), 'RemainingDuration'), 'PT40H0M0S');
    assert.equal(mspdiText(task(back, '3'), 'RemainingDuration'), 'PT12H0M0S', 'Build has started');
  });
  await row(t, 'P2 FinishDate follows the latest task Finish', () => {
    assert.equal(mspdiText(back.project, 'FinishDate'), '2026-11-09T17:00:00');
  });
  await row(t, 'A1 an assignment over the whole task follows its dates, a delayed one does not', () => {
    assert.deepEqual(task(back, '2').assignments.map((a) => [mspdiText(a, 'Start'), mspdiText(a, 'Finish')]), [
      ['2026-11-02T08:00:00', '2026-11-09T17:00:00'],
      ['2026-11-03T08:00:00', '2026-11-03T17:00:00'],
    ]);
  });
  await row(t, 'P3 ScheduleFromStart 0 makes StartDate follow the earliest task Start', () => {
    const fromFinish = P6.replace('<ScheduleFromStart>1', '<ScheduleFromStart>0');
    const h = readMspdi(fromFinish);
    const moved = mspdiFields(h).start.write(task(h, '3'), at('2026-10-30T08:00'), 'UTC');
    assert.deepEqual(changedLines(fromFinish, writeMspdi(h, { tasks: h.tasks.with(2, moved) })), [
      '<StartDate>2026-10-30T08:00:00</StartDate>',
      '<Start>2026-10-30T08:00:00</Start>',
    ]);
  });
  for (const [id, kind, names] of KEPT) {
    await row(t, id, () => {
      for (const name of names) {
        const before = sources(file, kind, name);
        assert.ok(before.length > 0, `${id}: the input has a ${kind} ${name}`);
        assert.deepEqual(sources(back, kind, name), before, `${id}: ${kind} ${name} as written`);
      }
    });
  }
  await row(t, 'limits after the edit', () => {
    const b = task(back, '3');
    assert.notEqual(mspdiText(b, 'ActualStart'), mspdiText(b, 'Start'), 'ActualStart stays behind the moved Start');
    assert.notEqual(mspdiText(task(back, '2'), 'EarlyFinish'), mspdiText(task(back, '2'), 'Finish'), 'EarlyFinish is stale');
    assert.equal(mspdiText(task(back, '2'), 'Work'), 'PT20H0M0S', 'Work is not recomputed');
    assert.equal(mspdiFields(back).progress.read(b), 0.5, 'progress is PercentComplete, not PhysicalPercentComplete');
    assert.ok(mspdiText(back.project, 'StartDate')! > mspdiText(b, 'Start')!, 'StartDate stays after a task moves before it');
  });
});

rows('P6 rows after a structural edit', async (t) => {
  const file = readMspdi(P6);
  const back = readMspdi(writeMspdi(file, { tasks: file.tasks.filter((x) => x.id !== '2') }));
  const texts = (name: string) => back.tasks.map((x) => mspdiText(x, name));

  await row(t, 'T1 ID renumbers in the new order', () => {
    assert.deepEqual(texts('ID'), ['1', '2', '3']);
    assert.deepEqual(back.tasks.map((x) => x.id), ['1', '3', '4'], 'UID stays');
  });
  await row(t, 'T3 a WBS that equalled OutlineNumber follows it, a WBS code of its own stays', () => {
    assert.deepEqual(texts('OutlineNumber'), ['1', '1.1', '1.2']);
    assert.deepEqual(texts('WBS'), ['1', '1.1', 'A-9']);
  });
  await row(t, 'T4 OutlineLevel and parent read the same again', () => {
    assert.deepEqual(texts('OutlineLevel'), ['1', '2', '2']);
    assert.deepEqual(back.tasks.map((x) => x.parent), [undefined, '1', '1']);
  });
  await row(t, 'T14 the links of a deleted task go', () => {
    assert.deepEqual(task(back, '3').predecessors, []);
    assert.deepEqual(task(back, '4').predecessors, [{ source: '3', type: 'FS', lag: 480, lagUnit: 'elapsed' }]);
  });
});
