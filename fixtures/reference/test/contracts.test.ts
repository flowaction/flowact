// The Jira fixture scheduled through time fields: an edit rewrites the
// edited issue and the issues it moves, in Jira's own notation, and leaves every other issue as loaded.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { autoSchedule, minuteFromCivil, WorkCalendar, type DayHours, type Predecessor, type TaskFieldMap } from '@flowact/scheduling';
import { changedPaths, jiraAssignee, jiraIssueFields, jiraUsers, type JiraIssue, type JiraUser } from '@flowact/reference';
import { readFixture } from '@flowact/reference/node';

const officeHours: DayHours = [[480, 720], [780, 1020]];
const office = new WorkCalendar({ week: [[], officeHours, officeHours, officeHours, officeHours, officeHours, []] });

interface Link {
  readonly type: { readonly name: string };
  readonly inwardIssue?: { readonly key: string };
}

const jira = jiraIssueFields({ startField: 'customfield_10300', hoursPerDay: 8, daysPerWeek: 5 });
/** Jira's `Blocks` link on an issue names, as its inward issue, the issue that blocks it: a finish-to-start predecessor. */
const blockers = (r: JiraIssue): Predecessor[] =>
  ((r.fields.issuelinks as Link[] | undefined) ?? []).filter((l) => l.type.name === 'Blocks' && l.inwardIssue).map((l) => ({ source: l.inwardIssue!.key }));
const fields: TaskFieldMap<JiraIssue> = { start: jira.start, end: jira.due, duration: jira.estimate, predecessors: blockers };

function load() {
  const issues: JiraIssue[] = readFixture('jira', 'issues.json').issues;
  const store = createStore<JiraIssue>({ getId: (r) => r.key, records: issues });
  autoSchedule(store, fields, { project: { start: minuteFromCivil({ year: 2026, month: 10, day: 1 }) }, calendar: office, zone: 'UTC' });
  const changes: { id: string; paths: string[] }[] = [];
  store.subscribe((tx) => changes.push(...tx.changes.map((c) => ({ id: c.id as string, paths: changedPaths(c.before, c.after) }))));
  return { store, changes };
}

const moveStart = (r: JiraIssue, date: string): JiraIssue => ({ ...r, fields: { ...r.fields, customfield_10300: date } });

test('jira: moving ORB-2 to Dec 1 rewrites ORB-2 and its successor ORB-8 only, in Jira notation', () => {
  const { store, changes } = load();
  store.transact((d) => d.update('ORB-2', (r) => moveStart(r, '2026-12-01')));
  assert.deepEqual(changes.map((c) => c.id).sort(), ['ORB-2', 'ORB-8']);
  for (const c of changes) for (const p of c.paths) assert.ok(['fields.customfield_10300', 'fields.duedate'].includes(p), `${c.id}: ${p}`);
  assert.equal(store.get('ORB-2')!.fields.duedate, '2026-12-03', '3d of 8h days from Monday Dec 1 ends Wednesday');
  assert.equal(store.get('ORB-8')!.fields.customfield_10300, '2026-12-04');
  assert.equal(store.get('ORB-8')!.fields.duedate, '2026-12-10', '1w of 5 days, inclusive end');
});

test('jira: an edit that moves nothing else leaves every other issue identical', () => {
  const { store, changes } = load();
  const before = new Map(store.ids().map((id) => [id, store.get(id)]));
  store.transact((d) => d.update('ORB-1', (r) => moveStart(r, '2026-10-20')));
  assert.deepEqual(changes.map((c) => c.id), ['ORB-1']);
  for (const id of store.ids()) if (id !== 'ORB-1') assert.equal(store.get(id), before.get(id), String(id));
});

test('jira: a preview formats no dates; the commit formats only what it writes', () => {
  let formats = 0;
  const count = <F extends { write: (...a: any[]) => any }>(f: F): F => ({ ...f, write: (...a: any[]) => (formats++, f.write(...a)) });
  const counted: TaskFieldMap<JiraIssue> = { start: count(jira.start), end: count(jira.due), duration: jira.estimate, predecessors: blockers };
  const store = createStore<JiraIssue>({ getId: (r) => r.key, records: readFixture('jira', 'issues.json').issues });
  const auto = autoSchedule(store, counted, { project: { start: minuteFromCivil({ year: 2026, month: 10, day: 1 }) }, calendar: office, zone: 'UTC' });
  const preview = auto.preview((d) => d.update('ORB-2', (r) => moveStart(r, '2026-12-01')));
  assert.ok(preview.ok && preview.tasks.has('ORB-8'));
  assert.equal(formats, 0);
  store.transact((d) => d.update('ORB-2', (r) => moveStart(r, '2026-12-01')));
  assert.equal(formats, 3, 'ORB-2 due, ORB-8 start and due');
});

test('jira: reassigning ORB-2 to a Tuesday-only user rewrites ORB-2 and its successor ORB-8 only, in Jira notation', () => {
  const issues: JiraIssue[] = readFixture('jira', 'issues.json').issues;
  const users = jiraUsers(issues);
  // Jira users carry no calendar, so the narrow one is given through ResourceSource.calendar.
  const resources = { records: createStore<JiraUser>({ getId: (u) => u.accountId, records: users }), calendar: (u: JiraUser) => (u.accountId === 'acc-ines-02' ? 'tuesdays' : undefined) };
  const calendars = new Map([['tuesdays', new WorkCalendar({ week: [[], [], office.week[2]!, [], [], [], []] })]]);
  const store = createStore<JiraIssue>({ getId: (r) => r.key, records: issues });
  const assignee = jiraAssignee(users);
  autoSchedule(store, { ...fields, assignments: assignee }, { project: { start: minuteFromCivil({ year: 2026, month: 10, day: 1 }) }, calendar: office, calendars, resources, zone: 'UTC' });
  const before = new Map(store.ids().map((id) => [id, store.get(id)!]));

  const tx = store.transact((d) => d.update('ORB-2', (r) => assignee.write(r, [{ resource: 'acc-ines-02' }])));
  const paths = new Map(tx!.changes.map((c) => [c.id, changedPaths(c.before, c.after)]));
  assert.deepEqual([...paths.keys()].sort(), ['ORB-2', 'ORB-8']);
  for (const p of paths.get('ORB-2')!) assert.ok(p.startsWith('fields.assignee.') || ['fields.customfield_10300', 'fields.duedate'].includes(p), `ORB-2: ${p}`);
  for (const p of paths.get('ORB-8')!) assert.ok(['fields.customfield_10300', 'fields.duedate'].includes(p), `ORB-8: ${p}`);
  assert.deepEqual(store.get('ORB-2')!.fields.assignee, users.find((u) => u.accountId === 'acc-ines-02'), 'the user object, as Jira reads it');
  assert.equal(store.get('ORB-2')!.fields.customfield_10300, '2026-11-17', 'Monday Nov 16 is off for her, so Tuesday');
  assert.equal(store.get('ORB-2')!.fields.duedate, '2026-12-01', '3d of 8h Tuesdays');
  assert.equal(store.get('ORB-2')!.fields.timetracking, before.get('ORB-2')!.fields.timetracking, 'the estimate is not rewritten');
  assert.equal(store.get('ORB-8')!.fields.customfield_10300, '2026-12-02');
  for (const id of store.ids()) if (!paths.has(id)) assert.equal(store.get(id), before.get(id), String(id));
  store.undo();
  for (const id of store.ids()) assert.equal(store.get(id), before.get(id), `${String(id)} after undo`);
});
