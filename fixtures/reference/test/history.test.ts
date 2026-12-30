// The Jira, ClickUp and monday history fixtures read as `FieldChange` lists,
// and the Asana fixture reads through the same contract.
// Each source's count is checked against the manifest `history` entries, which list one entry per history element.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldChange } from '@flowact/data';
import { asanaChanges, clickupStatusChanges, clickupWebhookChanges, jiraChanges, mondayChanges, type AsanaStory, type AsanaTask, type JiraIssue } from '@flowact/reference';
import { readFixture } from '@flowact/reference/node';

const historyPaths = (service: 'jira' | 'clickup' | 'monday' | 'asana', prefix = '', file?: string): string[] =>
  (readFixture(service, 'manifest.json').representations.history as { file: string; path: string }[]).filter((e) => file === undefined || e.file === file).map((e) => e.path).filter((p) => p.startsWith(prefix));

/** The last `after` of each field. */
const lastValues = (changes: readonly FieldChange[]) => Object.fromEntries(changes.map((c) => [c.field, c.after]));

const ascending = (changes: readonly FieldChange[]) => changes.every((c, i) => i === 0 || changes[i - 1]!.at <= c.at);

test('jira: the ORB-2 changelog reads as 4 changes, one per manifest entry, ending at the issue record values', () => {
  const page = readFixture('jira', 'changelog.json');
  const { changes, unread } = jiraChanges('40002', page.values);
  assert.equal(changes.length, 4);
  assert.equal(changes.length, historyPaths('jira', '', 'changelog.json').length);
  assert.deepEqual(unread, []);
  assert.ok(ascending(changes));
  const issue = (readFixture('jira', 'issues.json').issues as JiraIssue[]).find((r) => r.id === '40002')!;
  for (const [field, after] of Object.entries(lastValues(changes))) assert.deepEqual(after, issue.fields[field], field);
  assert.deepEqual(changes[0], { id: '40002', field: 'customfield_10300', at: Date.UTC(2026, 10, 9, 8), before: null, after: '2026-11-16' });
  assert.deepEqual(changes[1], { id: '40002', field: 'labels', at: Date.UTC(2026, 10, 9, 8), before: [], after: ['import'] });
  assert.deepEqual(changes[2]!.before, { id: '1', name: 'To Do' }, 'the To Do id of issues.json');
  assert.deepEqual(jiraChanges('40002', [...page.values].reverse()).changes, changes, 'expand=changelog order, newest first, reads the same');
});

test('jira: an item without fieldId takes the name from field, so a Data Center changelog keeps its field names', () => {
  const { changes, unread } = jiraChanges('40002', readFixture('jira', 'changelog-server.json').values);
  assert.deepEqual(unread, []);
  assert.equal(changes.length, historyPaths('jira', '', 'changelog-server.json').length);
  assert.deepEqual(
    changes.map((c) => c.field),
    ['status', 'labels', 'duedate'],
    'no item carries fieldId; the names come from field',
  );
  assert.deepEqual(changes[0]!.before, { id: '1', name: 'To Do' }, 'field names pick the same value rule as fieldId');
  assert.deepEqual(changes[1]!.after, ['import']);
});

test('jira: an entry whose created cannot be read is returned apart and leaves the other entries read', () => {
  const good = { created: '2026-11-09T08:00:00.000+0000', items: [{ field: 'duedate', fieldId: 'duedate', from: null, fromString: '', to: '2026-11-20', toString: '2026-11-20' }] };
  const bad = { created: '12/Jun/20', items: [{ field: 'duedate', fieldId: 'duedate', from: '2026-11-20', fromString: '2026-11-20', to: '2026-11-27', toString: '2026-11-27' }] };
  const { changes, unread } = jiraChanges('1', [good, bad]);
  assert.equal(changes.length, 1);
  assert.equal(changes[0]!.after, '2026-11-20');
  assert.deepEqual(unread, [bad]);
});

test('jira: an item with neither fieldId nor field puts its whole entry in unread', () => {
  const entry = { created: '2026-11-09T08:00:00.000+0000', items: [{ from: null, fromString: null, to: '2026-11-20', toString: '2026-11-20' }] };
  const { changes, unread } = jiraChanges('1', [entry]);
  assert.deepEqual(changes, []);
  assert.deepEqual(unread, [entry]);
});

test('clickup: time in status reads as 2 changes and the webhooks as 3, one per manifest entry each', () => {
  const history = readFixture('clickup', 'history.json');
  const status = clickupStatusChanges('k3p7a01', history.timeInStatus.status_history);
  const webhook = clickupWebhookChanges(history.webhooks);
  assert.equal(status.length, 2);
  assert.equal(status.length, historyPaths('clickup', 'timeInStatus.').length);
  assert.equal(webhook.length, 3);
  assert.equal(webhook.length, historyPaths('clickup', 'webhooks.').length);
  assert.ok(ascending(status) && ascending(webhook));

  assert.ok(!('before' in status[0]!), 'the first status has no before');
  assert.deepEqual(status[1]!.before, status[0]!.after);
  assert.deepEqual(clickupStatusChanges('k3p7a01', [...history.timeInStatus.status_history].reverse()), status, 'ordered by since');
  assert.deepEqual(webhook[0], { id: 'k3p7a01', field: 'due_date', at: 1794384000000, before: null, after: '1795143600000' });
  assert.deepEqual(webhook[1]!.at, status[1]!.at, 'the webhook status change is the second status entry');
  assert.deepEqual(webhook[1]!.after, status[1]!.after);

  const task = readFixture('clickup', 'tasks.json').tasks.find((t: { id: string }) => t.id === 'k3p7a01');
  assert.deepEqual(lastValues(status).status, task.status);
  for (const [field, after] of Object.entries(lastValues(webhook))) assert.deepEqual(after, task[field], field);
});

test('jira: an empty fromString or toString on a plain field is null, the empty value an issue holds', () => {
  const [set, cleared] = jiraChanges('1', [
    { created: '2026-11-09T08:00:00.000+0000', items: [{ fieldId: 'duedate', from: null, fromString: '', to: '2026-11-20', toString: '2026-11-20' }] },
    { created: '2026-11-10T08:00:00.000+0000', items: [{ fieldId: 'duedate', from: '2026-11-20', fromString: '2026-11-20', to: null, toString: '' }] },
  ]).changes;
  assert.equal(set!.before, null, 'first set: before is null');
  assert.equal(cleared!.after, null, 'cleared: after is null');
});

test('clickup: a webhook item without a before key gives a change without before', () => {
  const [change] = clickupWebhookChanges([{ task_id: 't', history_items: [{ date: '1', field: 'status', after: { status: 'open' } }] }]);
  assert.ok(!('before' in change!));
});

test('monday: the 3 activity log entries read as 2 column changes and 1 unread entry, ending at the item value', () => {
  const logs = readFixture('monday', 'activity-logs.json').data.boards[0].activity_logs;
  const { changes, unread } = mondayChanges(logs);
  assert.equal(changes.length + unread.length, historyPaths('monday').length);
  assert.equal(unread.length, 1);
  assert.equal(unread[0]!.event, 'create_pulse', 'an event that is not a column change carries no field');
  assert.ok(ascending(changes));
  assert.deepEqual(changes[0], { id: '9180000201', field: 'date0', at: Date.UTC(2026, 10, 11, 7, 5), before: null, after: { date: '2026-12-11' } });
  assert.equal(changes[1]!.at, Date.UTC(2026, 10, 11, 7, 10, 0, 10), 'created_at counts 100 ns units');

  const item = readFixture('monday', 'board.json').data.boards[0].items_page.items.find((i: { id: string }) => i.id === '9180000104');
  const subitem = item.subitems.find((s: { id: string }) => s.id === '9180000201');
  const column = subitem.column_values.find((c: { id: string }) => c.id === 'date0');
  assert.deepEqual(lastValues(changes).date0, JSON.parse(column.value), "the last after is the column's own value");
});

test('monday: an entry the data of which cannot be read as a column change stays in unread', () => {
  const at = '17954280000000000';
  const cases = [
    { event: 'update_column_value', data: 'not json', created_at: at },
    { event: 'update_column_value', data: 'null', created_at: at },
    { event: 'update_column_value', data: '"a column"', created_at: at },
    { event: 'update_column_value', data: '{"pulse_id":"9180000201","value":{"date":"2026-12-14"}}', created_at: at },
    { event: 'update_column_value', data: '{"column_id":"date0","value":{"date":"2026-12-14"}}', created_at: at },
    { event: 'update_column_value', data: '{"column_id":"date0","pulse_id":"9180000201"}', created_at: at },
    { event: 'update_column_value', data: '{"column_id":"date0","pulse_id":"9180000201","value":null}', created_at: '' },
  ];
  for (const log of cases) {
    const { changes, unread } = mondayChanges([log]);
    assert.deepEqual(changes, [], log.data);
    assert.deepEqual(unread, [log], log.data);
  }
});

test('monday: a change log entry without previous_value gives a change without before', () => {
  const { changes } = mondayChanges([{ event: 'update_column_value', data: '{"column_id":"date0","pulse_id":"9180000201","value":null}', created_at: '17954280000000000' }]);
  assert.ok(!('before' in changes[0]!));
  assert.equal(changes[0]!.after, null);
});

test('asana: the 3 stories all read, split into 4 changes ending at the task record values', () => {
  const gid = '1208800000000101';
  const stories: AsanaStory[] = readFixture('asana', 'stories.json').data;
  const { changes, unread } = asanaChanges(gid, stories);
  assert.equal(stories.length, historyPaths('asana').length);
  assert.equal(unread.length, 0);
  assert.equal(new Set(changes.map((c) => c.at)).size, 3, 'every story gives a change');
  assert.equal(changes.length, 4);
  assert.deepEqual(changes.map((c) => c.field), ['start_on', 'due_on', '1208800000000503', 'name']);
  assert.ok(ascending(changes));
  assert.deepEqual(changes[0], { id: gid, field: 'start_on', at: Date.UTC(2026, 10, 9, 8), before: null, after: '2026-12-01' });
  assert.deepEqual(changes[2]!.before, { gid: '1208800000000511', resource_type: 'enum_option', name: 'Planned' });

  const task = (readFixture('asana', 'tasks.json').data as AsanaTask[]).find((t) => t.gid === gid)!;
  const value = (field: string) => {
    const custom = (task.custom_fields as { gid: string; enum_value?: unknown }[]).find((c) => c.gid === field);
    return custom ? custom.enum_value : task[field];
  };
  for (const [field, after] of Object.entries(lastValues(changes))) assert.deepEqual(after, value(field), field);
  assert.deepEqual(asanaChanges(gid, [...stories].reverse()).changes, changes, 'sort_ascending=false, newest first, reads the same');

  const others = ['tasks', 'subtasks', 'dependencies', 'project', 'allocations', 'time-tracking', 'time-periods', 'goals', 'writes'].map((f) => JSON.stringify(readFixture('asana', `${f}.json`)));
  for (const s of stories) assert.ok(!others.some((o) => o.includes(`"${s.gid}"`)), `story gid ${s.gid}, the dedup key, is no other object's gid`);
});

test('asana: a comment and a subtype the adapter does not read stay in unread', () => {
  const comment = { gid: '1', created_at: '2026-11-20T10:00:00.000Z', resource_subtype: 'comment_added', type: 'comment', text: 'ok' };
  const section = { gid: '2', created_at: '2026-11-21T10:00:00.000Z', resource_subtype: 'section_changed', type: 'system' };
  const { changes, unread } = asanaChanges('t', [comment, section]);
  assert.deepEqual(changes, []);
  assert.deepEqual(unread, [comment, section]);
});

const partial = { gid: '3', created_at: '2026-11-22T10:00:00.000Z', type: 'system' };
for (const [missing, story] of [
  ['old_dates and new_dates', { ...partial, resource_subtype: 'due_date_changed' }],
  ['start_on and due_at in the dates', { ...partial, resource_subtype: 'due_date_changed', old_dates: { due_on: '2026-12-04' }, new_dates: { due_on: '2026-12-11' } }],
  ['custom_field', { ...partial, resource_subtype: 'enum_custom_field_changed', old_enum_value: null, new_enum_value: null }],
  ['old_name and new_name', { ...partial, resource_subtype: 'name_changed' }],
  ['old_name', { ...partial, resource_subtype: 'name_changed', new_name: 'Order glazing panels' }],
] as const) {
  test(`asana: ${story.resource_subtype} without ${missing} stays in unread`, () => {
    const { changes, unread } = asanaChanges('t', [story]);
    assert.deepEqual(changes, []);
    assert.deepEqual(unread, [story]);
  });
}
