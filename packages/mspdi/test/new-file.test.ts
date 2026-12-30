// What a new file must carry for Microsoft Project to put its tasks where the file says. Every expected value comes
// from the 203 public MSPDI files the file exchange study read, named at its test; the files are not in this repo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mspdiCalendars, mspdiFields, mspdiTasks, mspdiText, readMspdi, writeMspdi, type MspdiTask } from '@flowact/mspdi';
import { asMinute, WorkCalendar, type Constraint, type DayHours } from '@flowact/scheduling';

interface T {
  id: string;
  name: string;
  start?: number;
  end?: number;
  work?: number;
  up?: string;
  kind?: 'summary' | 'milestone';
  hold?: Constraint;
}
const at = (text: string) => asMinute(Date.parse(`${text}Z`) / 60_000);
const FIELDS = { start: 'start', end: 'end', duration: 'work', parent: 'up', kind: 'kind', name: 'name', constraint: 'hold' } as const;
const TASKS: T[] = [
  { id: 'a', name: 'Groundwork', start: at('2026-11-02T08:00'), end: at('2026-11-06T17:00'), kind: 'summary' },
  { id: 'b', name: 'Dig', start: at('2026-11-02T08:00'), end: at('2026-11-03T17:00'), work: 960, up: 'a' },
  { id: 'c', name: 'Pour', start: at('2026-11-04T08:00'), end: at('2026-11-06T17:00'), work: 1440, up: 'a' },
  { id: 'd', name: 'Sign off', start: at('2026-11-09T08:00'), end: at('2026-11-09T08:00'), kind: 'milestone', hold: { type: 'MSO', date: at('2026-11-09T08:00') } },
];
const nine = [[480, 1020]] as DayHours;
const WEEK: DayHours[] = [[], nine, nine, nine, nine, nine, []];
const build = (options: { dates?: 'manual' | 'scheduled'; calendar?: WorkCalendar; tasks?: T[] } = {}) =>
  mspdiTasks(options.tasks ?? TASKS, FIELDS, { id: (t: T) => t.id, zone: 'UTC', ...(options.calendar && { calendar: options.calendar }), ...(options.dates && { dates: options.dates }) });
const byName = (file: ReturnType<typeof mspdiTasks>, name: string) => file.tasks.find((t) => mspdiText(t, 'Name') === name)!;
const texts = (t: MspdiTask, ...names: string[]) => names.map((n) => mspdiText(t, n));

// All 203 sample files hold StartDate, FinishDate, ScheduleFromStart, MinutesPerDay and MinutesPerWeek, and all 1,177
// of their calendars hold a Name. MPXJ records that a file without StartDate takes today's date, which moves every
// task that is not pinned; a 24-hour calendar needs MinutesPerDay 1440 or a one-day task reads as three.
test('a new file says where the project starts and how long a day is', () => {
  const head = (file: ReturnType<typeof mspdiTasks>) =>
    texts(file.project as MspdiTask, 'ScheduleFromStart', 'StartDate', 'FinishDate', 'MinutesPerDay', 'MinutesPerWeek');
  assert.deepEqual(head(build({ calendar: new WorkCalendar({ week: WEEK }) })), ['1', '2026-11-02T08:00:00', '2026-11-09T08:00:00', '540', '2700']);
  // No calendar option means every day works round the clock, which is the file Project reads without any Calendar.
  assert.deepEqual(head(build()), ['1', '2026-11-02T08:00:00', '2026-11-09T08:00:00', '1440', '10080']);
  assert.deepEqual(mspdiText(build().calendars[0]!, 'Name'), 'Standard');
  assert.deepEqual(head(build({ tasks: [] })), ['1', undefined, undefined, '1440', '10080'], 'with no task there is no date to say');
});

// Of the sample's manually scheduled tasks, all 1,137 are leaf tasks and every one holds ManualStart equal to Start,
// ManualFinish equal to Finish and ManualDuration equal to Duration. All 86 summary tasks are Manual 0, and Manual
// appears only in files whose SaveVersion is 14 (105 of 105).
test('by default every leaf task of a new file is manually scheduled', () => {
  const file = build();
  assert.equal(mspdiText(file.project, 'SaveVersion'), '14');
  assert.deepEqual(texts(byName(file, 'Dig'), 'Manual', 'Start', 'ManualStart', 'Finish', 'ManualFinish', 'Duration', 'ManualDuration'), [
    '1',
    '2026-11-02T08:00:00',
    '2026-11-02T08:00:00',
    '2026-11-03T17:00:00',
    '2026-11-03T17:00:00',
    'PT16H0M0S',
    'PT16H0M0S',
  ]);
  assert.deepEqual(texts(byName(file, 'Sign off'), 'Manual', 'ManualStart', 'ManualFinish'), ['1', '2026-11-09T08:00:00', '2026-11-09T08:00:00'], 'a milestone too');
  assert.deepEqual(texts(byName(file, 'Groundwork'), 'Manual', 'ManualStart'), ['0', undefined], 'a summary is left to Project, as Project writes it');
  assert.deepEqual(texts(byName(file, 'Sign off'), 'ConstraintType', 'ConstraintDate'), ['2', '2026-11-09T08:00:00'], 'a constraint the caller gave is still written');
});

// 36 auto tasks of the sample carry a start-no-earlier-than constraint; of the 8 that start later than the project
// with no link to hold them, 6 do. That is how a file keeps an automatically scheduled task from sliding to the front.
test('the scheduled option pins a task with a constraint instead', () => {
  const file = build({ dates: 'scheduled' });
  assert.equal(mspdiText(file.project, 'SaveVersion'), '12', 'Manual is a Project 2010 element and none is written');
  assert.deepEqual(texts(byName(file, 'Dig'), 'Manual', 'ManualStart', 'ConstraintType', 'ConstraintDate'), [undefined, undefined, '4', '2026-11-02T08:00:00']);
  assert.deepEqual(texts(byName(file, 'Groundwork'), 'ConstraintType'), [undefined], 'a summary takes its dates from its children');
  assert.deepEqual(texts(byName(file, 'Sign off'), 'ConstraintType', 'ConstraintDate'), ['2', '2026-11-09T08:00:00'], 'the constraint the caller gave wins');
});

test('a new file reads back as the tasks it was written from, either way', () => {
  for (const dates of ['manual', 'scheduled'] as const) {
    const file = readMspdi(writeMspdi(build({ dates, calendar: new WorkCalendar({ week: WEEK }) })));
    const f = mspdiFields(file, { zone: 'UTC' });
    for (const t of TASKS) {
      const r = file.tasks.find((x) => mspdiText(x, 'Name') === t.name)!;
      const minute = (v: { wall: number } | null | undefined) => (v ? v.wall / 60_000 : undefined);
      assert.equal(minute(f.start.read(r, 'UTC')), t.start, `${dates} ${t.id} start`);
      assert.equal(minute(f.end.read(r, 'UTC')), t.end, `${dates} ${t.id} end`);
      assert.equal(f.duration.read(r) ?? undefined, t.work, `${dates} ${t.id} duration`);
    }
    assert.equal(mspdiCalendars(file).calendar.workBetween(at('2026-11-02T00:00'), at('2026-11-03T00:00')), 540, `${dates} calendar`);
  }
});
