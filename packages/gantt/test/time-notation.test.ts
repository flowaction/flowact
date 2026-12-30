// The notation a Gantt bar edit writes. The commit path is the Gantt's own: `times.write` of its task reader in one
// store transaction, autoSchedule moving the successors. A task length from a working-time duration field (the Jira
// contract fixture's original estimate, a unit string and its seconds), Jira's colon-free offset with milliseconds, and
// floating date-times, which the reference fixtures have none of, keep their notation; no other value changes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { asMinute, autoSchedule, minuteFromCivil, WorkCalendar, type DayHours } from '@flowact/scheduling';
import { isoDateTime, isoLocalDateTime, keyField } from '@flowact/time';
import { changedPaths, jiraIssueFields, type JiraIssue } from '@flowact/reference';
import { readFixture } from '@flowact/reference/node';
import { taskReader, type GanttFields, type TaskReader } from '../src/tasks.ts';

const ZONE = 'UTC';
const config = readFixture('jira', 'config.json').timetrackingOptions;
const jira = jiraIssueFields({ startField: 'customfield_10300', hoursPerDay: config.workingHoursPerDay, daysPerWeek: config.workingDaysPerWeek });
const issues: JiraIssue[] = readFixture('jira', 'issues.json').issues;
const day: DayHours = [[540, 1020]];
const office = new WorkCalendar({ week: [[], day, day, day, day, day, []] });
interface Link {
  readonly type: { readonly name: string };
  readonly inwardIssue?: { readonly id: string };
}
const fields: GanttFields<JiraIssue> = {
  start: jira.start,
  end: jira.due,
  duration: jira.estimate,
  predecessors: (r) => ((r.fields.issuelinks as Link[] | undefined) ?? []).filter((l) => l.type.name === 'Blocks' && l.inwardIssue).map((l) => ({ source: l.inwardIssue!.id })),
};

test('jira: resizing a bar writes the estimate as a unit string with its seconds, and the moved dates as dates', () => {
  const store = createStore<JiraIssue>({ getId: (r) => r.id, records: issues });
  const auto = autoSchedule(store, fields, { project: { start: asMinute(minuteFromCivil({ year: 2026, month: 10, day: 1 })) }, calendar: office, zone: ZONE });
  const { times } = taskReader(fields, office, undefined, ZONE);
  // ORB-2 runs 2026-11-16 to 2026-11-27 with a 3d estimate and blocks ORB-8. Its end edge dragged to the end of 2026-12-02.
  const edited = store.get('40002')!;
  const start = times.start(edited)!;
  const end = minuteFromCivil({ year: 2026, month: 12, day: 2, hour: 17 });
  store.transact((d) => d.update('40002', (r) => times.write(r, { start, end, duration: office.workBetween(start, end) })));
  const after = issues.map((r) => store.get(r.id)!);

  assert.deepEqual(changedPaths(issues, after).sort(), ['1.fields.duedate', '1.fields.timetracking.originalEstimate', '1.fields.timetracking.originalEstimateSeconds', '7.fields.customfield_10300', '7.fields.duedate']);
  assert.deepEqual(after[1]!.fields.timetracking, { ...(issues[1]!.fields.timetracking as object), originalEstimate: '2w 3d', originalEstimateSeconds: 13 * 8 * 3600 });
  assert.equal(after[1]!.fields.duedate, '2026-12-02');
  for (const k of ['customfield_10300', 'duedate']) assert.match(after[7]!.fields[k] as string, /^\d{4}-\d\d-\d\d$/, `ORB-8 ${k} stays a date`);
  assert.ok((after[7]!.fields.customfield_10300 as string) > '2026-12-02', 'ORB-8 starts after ORB-2 ends');
  assert.equal(after[7]!.fields.timetracking, issues[7]!.fields.timetracking, 'ORB-8 keeps its estimate object');
  auto.dispose();
});

test('floating date-times: a move in any zone writes the dropped wall time, without an offset and with seconds only where there were', () => {
  interface Floating {
    readonly id: string;
    readonly start: string;
    readonly end: string;
  }
  const local: GanttFields<Floating> = { start: keyField<Floating>('start', isoLocalDateTime), end: keyField<Floating>('end', isoLocalDateTime) };
  const r: Floating = { id: 'a', start: '2026-11-16T09:00', end: '2026-11-18T17:00:00' };
  for (const zone of ['Asia/Seoul', 'America/New_York']) {
    const { times }: TaskReader<Floating> = taskReader(local, office, undefined, zone);
    assert.equal(times.start(r), minuteFromCivil({ year: 2026, month: 11, day: 16, hour: 9 }), `${zone}: read as written`);
    const start = minuteFromCivil({ year: 2026, month: 11, day: 17, hour: 10 });
    const end = minuteFromCivil({ year: 2026, month: 11, day: 19, hour: 12, minute: 30 });
    const store = createStore<Floating>({ getId: (x) => x.id, records: [r] });
    store.transact((d) => d.update('a', (x) => times.write(x, { start, end })));
    assert.deepEqual(store.get('a'), { id: 'a', start: '2026-11-17T10:00', end: '2026-11-19T12:30:00' }, zone);
  }
});

test('offset date-times in the Jira notation: a move writes the colon-free offset of the display zone and keeps the millisecond digits', () => {
  interface Timed {
    readonly id: string;
    readonly start: string;
    readonly end: string;
  }
  const timed: GanttFields<Timed> = { start: keyField<Timed>('start', isoDateTime), end: keyField<Timed>('end', isoDateTime) };
  const r: Timed = { id: 'a', start: '2026-11-16T09:00:00.000+0100', end: '2026-11-18T17:00:00.000+0100' };
  const { times } = taskReader(timed, office, undefined, 'Asia/Seoul');
  const store = createStore<Timed>({ getId: (x) => x.id, records: [r] });
  store.transact((d) => d.update('a', (x) => times.write(x, { start: asMinute(times.start(x)! + 1440), end: asMinute(times.end(x)! + 1440) })));
  assert.deepEqual(store.get('a'), { id: 'a', start: '2026-11-17T17:00:00.000+0900', end: '2026-11-20T01:00:00.000+0900' });
});

test('offset date-times in the Z notation: a move in a non-UTC display zone writes the instant in UTC with Z', () => {
  interface Timed {
    readonly id: string;
    readonly name: string;
    readonly start: string;
    readonly end: string;
  }
  const timed: GanttFields<Timed> = { start: keyField<Timed>('start', isoDateTime), end: keyField<Timed>('end', isoDateTime) };
  const r: Timed = { id: 'a', name: 'Z task', start: '2026-11-16T09:00:00Z', end: '2026-11-18T17:00:00Z' };
  const { times } = taskReader(timed, office, undefined, 'Asia/Seoul');
  const store = createStore<Timed>({ getId: (x) => x.id, records: [r] });
  store.transact((d) => d.update('a', (x) => times.write(x, { start: asMinute(times.start(x)! + 1440), end: asMinute(times.end(x)! + 1440) })));
  assert.deepEqual(store.get('a'), { id: 'a', name: 'Z task', start: '2026-11-17T09:00:00Z', end: '2026-11-19T17:00:00Z' });
});
