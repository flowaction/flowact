// Assignment adapters over the contract fixtures: every record
// reads and rewrites unchanged, a reassignment changes only the assignment path in the service's own notation, and the
// monday work schedule becomes a WorkCalendar.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minuteFromCivil, type AssignmentField } from '@flowact/scheduling';
import {
  asanaAssignee,
  asanaUsers,
  changedPaths,
  clickupAssignees,
  clickupUsers,
  jiraAssignee,
  jiraUsers,
  mondayCalendar,
  mondayPeople,
  type AsanaTask,
  type ClickUpTask,
  type JiraIssue,
  type MondayItem,
} from '@flowact/reference';
import { readFixture } from '@flowact/reference/node';

const issues: JiraIssue[] = readFixture('jira', 'issues.json').issues;
const tasks: ClickUpTask[] = readFixture('clickup', 'tasks.json').tasks;
const items: MondayItem[] = readFixture('monday', 'board.json').data.boards[0].items_page.items;
const asanaTasks: AsanaTask[] = [...readFixture('asana', 'tasks.json').data, ...readFixture('asana', 'subtasks.json').data];
const subitems = items.flatMap((it) => (it as MondayItem & { subitems?: MondayItem[] }).subitems ?? []);

const jira = jiraAssignee(jiraUsers(issues));
const clickup = clickupAssignees(clickupUsers(tasks));
const asana = asanaAssignee(asanaUsers(asanaTasks));
const owner = mondayPeople<MondayItem>('owner');
const person = mondayPeople<MondayItem>('person');

const issue = (key: string) => issues.find((r) => r.key === key)!;
const task = (id: string) => tasks.find((t) => t.id === id)!;
const item = (id: string) => items.find((it) => it.id === id)!;
const column = (it: MondayItem, id: string) => it.column_values.find((c) => c.id === id)!;
const valueAt = (it: MondayItem, id: string) => `column_values.${it.column_values.findIndex((c) => c.id === id)}.value`;

function assertRoundTrip<R>(name: string, records: readonly R[], field: AssignmentField<R>, idOf: (r: R) => string) {
  let assigned = 0;
  for (const r of records) {
    const read = field.read(r);
    assigned += read.length;
    assert.deepEqual(field.write(r, read), r, `${name} ${idOf(r)}`);
  }
  assert.ok(assigned > 0, `${name}: some record has assignments`);
}

test('round trip: every record of the four fixtures rewrites its read assignments unchanged', () => {
  assertRoundTrip('jira', issues, jira, (r) => r.key);
  assertRoundTrip('clickup', tasks, clickup, (t) => t.id);
  assertRoundTrip('monday', items, owner, (it) => it.id);
  assertRoundTrip('monday subitem', subitems, person, (it) => it.id);
  assertRoundTrip('asana', asanaTasks, asana, (t) => t.gid);
});

test('reads: Jira accountId, ClickUp integer id, monday kind:id, and none for an empty value', () => {
  assert.deepEqual(jira.read(issue('ORB-2')), [{ resource: 'acc-kenji-03' }]);
  assert.deepEqual(jira.read(issue('ORB-4')), []);
  assert.deepEqual(clickup.read(task('k3p7a05')), [{ resource: 51208 }, { resource: 51209 }]);
  assert.deepEqual(clickup.read(task('k3p7a09')), []);
  assert.deepEqual(owner.read(item('9180000106')), [{ resource: 'person:61001' }, { resource: 'team:7300' }]);
  assert.deepEqual(owner.read(item('9180000105')), []);
  assert.deepEqual(person.read(subitems[0]!), [{ resource: 'person:61002' }]);
});

test('jira: a reassignment writes the user object to fields.assignee only; none writes null', () => {
  const r = issue('ORB-2');
  const w = jira.write(r, [{ resource: 'acc-ruth-01' }]);
  assert.ok(changedPaths(r, w).every((p) => p.startsWith('fields.assignee.')), changedPaths(r, w).join());
  assert.deepEqual(w.fields.assignee, issue('ORB-1').fields.assignee);
  assert.deepEqual(jira.read(w), [{ resource: 'acc-ruth-01' }]);
  const none = jira.write(r, []);
  assert.deepEqual(changedPaths(r, none), ['fields.assignee']);
  assert.equal(none.fields.assignee, null);
});

test('jira: one assignee at most, and only a known user', () => {
  assert.equal(jira.max, 1);
  assert.throws(() => jira.write(issue('ORB-2'), [{ resource: 'acc-ruth-01' }, { resource: 'acc-ines-02' }]), RangeError);
  assert.throws(() => jira.write(issue('ORB-2'), [{ resource: 'acc-nobody' }]), RangeError);
});

test('clickup: a reassignment writes user objects to assignees only, keeping the ones already there', () => {
  const t = task('k3p7a05');
  const w = clickup.write(t, [{ resource: 51208 }, { resource: 51207 }]);
  assert.ok(changedPaths(t, w).every((p) => p.startsWith('assignees.')), changedPaths(t, w).join());
  const before = t.assignees as unknown[];
  const after = w.assignees as unknown[];
  assert.equal(after[0], before[0]);
  assert.deepEqual(after[1], (task('k3p7a03').assignees as unknown[])[0]);
  assert.deepEqual(clickup.write(t, []).assignees, []);
  assert.equal(clickup.max, undefined);
  assert.throws(() => clickup.write(t, [{ resource: 1 }]), RangeError);
});

test('monday: assigning an empty column writes the raw personsAndTeams the write contract shows, and nothing else', () => {
  const it = item('9180000105');
  const w = owner.write(it, [{ resource: 'person:61002' }, { resource: 'team:7300' }]);
  assert.deepEqual(changedPaths(it, w), [valueAt(it, 'owner')]);
  const write = readFixture('monday', 'writes.json').find((m: { variables: { item_id: string; column_values?: string } }) => m.variables.item_id === '9180000105' && m.variables.column_values?.includes('owner'));
  assert.deepEqual(JSON.parse(column(w, 'owner').value!), { personsAndTeams: JSON.parse(write.variables.column_values).owner.personsAndTeams });
});

test('monday: a reassignment keeps the other raw keys and leaves typed fields to the server; none writes null', () => {
  const it = item('9180000102');
  const w = owner.write(it, [{ resource: 'person:61002' }]);
  assert.deepEqual(changedPaths(it, w), [valueAt(it, 'owner')]);
  assert.deepEqual(JSON.parse(column(w, 'owner').value!), { changed_at: '2026-11-10T01:00:00.000Z', personsAndTeams: [{ id: 61002, kind: 'person' }] });
  assert.equal(column(w, 'owner').text, column(it, 'owner').text);
  const none = owner.write(it, []);
  assert.deepEqual(changedPaths(it, none), [valueAt(it, 'owner')]);
  assert.equal(column(none, 'owner').value, null);
  assert.throws(() => owner.write(it, [{ resource: 61002 }]), RangeError);
  assert.equal(owner.write(subitems[0]!, [{ resource: 'person:61001' }]), subitems[0], 'a missing column writes nothing');
});

test('monday calendar: the default schedule is the week, Friday ends at 15:00, and time off days are off with end included', () => {
  const cal = mondayCalendar(readFixture('monday', 'availability.json').data);
  const full = [[540, 1080]];
  assert.deepEqual(cal.week, [[], full, full, full, full, [[540, 900]], []]);
  const at = (day: number, hour: number) => minuteFromCivil({ year: 2026, month: 12, day, hour });
  assert.equal(cal.workBetween(at(23, 0), at(24, 0)), 540, 'Wednesday Dec 23 works');
  assert.equal(cal.workBetween(at(24, 0), at(27, 0)), 0, 'Dec 24 to Dec 26 are off');
  assert.equal(cal.workBetween(at(18, 9), at(18, 15)), 360, 'Friday 09:00 to 15:00 works');
  assert.equal(cal.workBetween(at(18, 15), at(19, 0)), 0, 'Friday after 15:00 is off');
  assert.equal(cal.workBetween(minuteFromCivil({ year: 2027, month: 1, day: 1 }), minuteFromCivil({ year: 2027, month: 1, day: 2 })), 0, 'Jan 1 is off');
  assert.equal(cal.workBetween(minuteFromCivil({ year: 2027, month: 1, day: 4 }), minuteFromCivil({ year: 2027, month: 1, day: 5 })), 540, 'Monday Jan 4 works');
});

test('asana: a reassignment writes the user compact to assignee only; none writes null; one assignee at most, and only a known user', () => {
  const t = asanaTasks.find((x) => x.gid === '1208800000000104')!;
  assert.deepEqual(asana.read(t), [{ resource: '1208800000000902' }]);
  assert.deepEqual(asana.read(asanaTasks.find((x) => x.gid === '1208800000000103')!), []);
  const w = asana.write(t, [{ resource: '1208800000000901' }]);
  assert.ok(changedPaths(t, w).every((p) => p.startsWith('assignee.')), changedPaths(t, w).join());
  assert.deepEqual(w.assignee, asanaTasks.find((x) => x.gid === '1208800000000101')!.assignee);
  const none = asana.write(t, []);
  assert.deepEqual(changedPaths(t, none), ['assignee']);
  assert.equal(none.assignee, null);
  assert.equal(asana.max, 1);
  assert.throws(() => asana.write(t, [{ resource: '1208800000000901' }, { resource: '1208800000000902' }]), RangeError);
  assert.throws(() => asana.write(t, [{ resource: '1' }]), RangeError);
});
