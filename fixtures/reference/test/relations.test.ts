// Relation fields over the contract fixtures: each reads exactly the links the manifest's `relations` list names, in
// record order; writing back what it read leaves the record as it was; an added relation changes only a new entry of
// the link list, and the relation to a record missing from the fixture stays.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Relation, RelationField } from '@flowact/data';
import { asanaRelations, changedPaths, clickupRelations, jiraIssueLinks, mondayDependency, type MondayItem } from '@flowact/reference';
import { readFixture } from '@flowact/reference/node';

type Service = 'jira' | 'clickup' | 'monday' | 'asana';
interface Entry {
  readonly file: string;
  readonly path: string;
  readonly source: string;
  readonly kind?: string;
}
interface Case {
  readonly field: RelationField<any>;
  /** Each file's records, as the demo page loads them. */
  readonly records: Readonly<Record<string, (tree: any) => any[]>>;
  readonly id: (r: any) => string;
  /** The key path of the list a new relation without kind goes to, inside a record. */
  readonly list: (r: any) => string;
}

const RELATES = { id: '20200', name: 'Relates', inward: 'is tied to', outward: 'ties to' };
const mondayItems = (tree: any): MondayItem[] => tree.data.boards[0].items_page.items.flatMap((it: any) => [it, ...(it.subitems ?? [])]);
const CASES: Record<Service, Case> = {
  jira: { field: jiraIssueLinks(RELATES), records: { 'issues.json': (t) => t.issues }, id: (r) => r.id, list: () => 'fields.issuelinks' },
  clickup: { field: clickupRelations, records: { 'tasks.json': (t) => t.tasks }, id: (r) => r.id, list: () => 'linked_tasks' },
  monday: { field: mondayDependency('blocked_by'), records: { 'board.json': mondayItems }, id: (r) => r.id, list: (r) => `column_values.${r.column_values.findIndex((c: any) => c.id === 'blocked_by')}.linked_item_ids` },
  asana: { field: asanaRelations, records: { 'tasks.json': (t) => t.data, 'subtasks.json': (t) => t.data }, id: (r) => r.gid, list: () => 'dependencies' },
};

/**
 * The link entries of one record file, read from the raw tree by the keys the service document names, without the
 * adapters: `{ path, source, kind }` in file order. Each entry stands alone, so one link both records list (a Jira link
 * `id` on its two issues, an Asana `dependencies` and `dependents` pair) is two entries.
 */
const RAW: Record<Service, (tree: any) => Omit<Entry, 'file'>[]> = {
  jira: (t) =>
    t.issues.flatMap((issue: any, i: number) =>
      (issue.fields.issuelinks ?? []).map((l: any, j: number) => ({ path: `issues.${i}.fields.issuelinks.${j}`, source: (l.inwardIssue ?? l.outwardIssue).id, kind: l.inwardIssue ? l.type.inward : l.type.outward })),
    ),
  clickup: (t) =>
    t.tasks.flatMap((task: any, i: number) => [
      ...(task.dependencies ?? []).map((d: any, j: number) => ({ path: `tasks.${i}.dependencies.${j}`, ...(d.task_id === task.id ? { source: d.depends_on, kind: 'depends_on' } : { source: d.task_id, kind: 'dependency_of' }) })),
      ...(task.linked_tasks ?? []).map((l: any, j: number) => ({ path: `tasks.${i}.linked_tasks.${j}`, source: l.task_id === task.id ? l.link_id : l.task_id, kind: 'linked_tasks' })),
    ]),
  monday: (t) =>
    t.data.boards[0].items_page.items.flatMap((item: any, i: number) => {
      const of = (it: any, at: string) =>
        it.column_values.flatMap((col: any, k: number) => (col.type === 'dependency' ? col.linked_item_ids.map((id: string, j: number) => ({ path: `${at}.column_values.${k}.linked_item_ids.${j}`, source: id })) : []));
      const at = `data.boards.0.items_page.items.${i}`;
      return [...of(item, at), ...(item.subitems ?? []).flatMap((s: any, k: number) => of(s, `${at}.subitems.${k}`))];
    }),
  asana: (t) =>
    t.data.flatMap((task: any, i: number) =>
      (['dependencies', 'dependents'] as const).flatMap((key) => (task[key] ?? []).map((d: any, j: number) => ({ path: `data.${i}.${key}.${j}`, source: d.gid, kind: key }))),
    ),
};

for (const [service, c] of Object.entries(CASES) as [Service, Case][]) {
  test(`${service}: the manifest's relations list is every raw link entry of the record files, read without the adapter`, () => {
    const listed = readFixture(service, 'manifest.json').relations.filter((e: Entry) => e.file in c.records).map(({ doc: _, ...e }: Entry & { doc: string }) => e);
    const raw = Object.keys(c.records).flatMap((file) => RAW[service](readFixture(service, file)).map((e) => ({ file, ...e })));
    assert.deepEqual(listed, raw);
  });
}

for (const [service, c] of Object.entries(CASES) as [Service, Case][]) {
  const trees = Object.fromEntries(Object.keys(c.records).map((f) => [f, readFixture(service, f)]));
  const records = Object.entries(c.records).flatMap(([f, of]) => of(trees[f]));
  const ids = new Set(records.map(c.id));
  const entries: Entry[] = readFixture(service, 'manifest.json').relations.filter((e: Entry) => e.file in c.records);
  /** The deepest record on the entry's path. */
  const ownerOf = (e: Entry) => {
    let v = trees[e.file];
    let owner;
    for (const k of e.path.split('.')) if (records.includes((v = v?.[k]))) owner = v;
    return owner;
  };

  test(`${service}: the relation field reads each record's links as the manifest lists them, one to a record missing from the fixture`, () => {
    const want = new Map(records.map((r) => [r, [] as Relation[]]));
    for (const e of entries) want.get(ownerOf(e))!.push(e.kind === undefined ? { source: e.source } : { source: e.source, kind: e.kind });
    for (const r of records) assert.deepEqual(c.field.read(r), want.get(r), c.id(r));
    assert.ok(entries.length > 0);
    assert.ok(entries.some((e) => !ids.has(e.source)), 'a relation to a missing record');
  });

  test(`${service}: writing back the relations read leaves every record as it was`, () => {
    for (const r of records) assert.equal(c.field.write(r, c.field.read(r)!), r, c.id(r));
  });

  test(`${service}: an added relation changes only a new entry of the link list and keeps the relation to the missing record`, () => {
    const r = ownerOf(entries.find((e) => !ids.has(e.source))!);
    const was = c.field.read(r)!;
    const to = records.find((x) => x !== r && !was.some((rel) => rel.source === c.id(x)))!;
    const next = c.field.write(r, [...was, { source: c.id(to) }]);
    const at = `${c.list(r)}.${was.length}`;
    const paths = changedPaths(r, next);
    assert.ok(paths.length > 0 && paths.every((p) => p === at || p.startsWith(`${at}.`)), paths.join(', '));
    assert.deepEqual(c.field.read(next)!.slice(0, was.length), was);
    assert.equal(c.field.read(next)![was.length]!.source, c.id(to));
    assert.throws(() => c.field.write(r, [...was, { source: c.id(to), kind: 'no such kind' }]), RangeError);
  });
}

test("clickup: a new link is written as the Add Task Link response shows the linking task's entry, task_id itself and link_id the other", () => {
  const task = readFixture('clickup', 'tasks.json').tasks[0];
  const next = clickupRelations.write(task, [...clickupRelations.read(task)!, { source: 'k3p7a02' }]);
  assert.deepEqual((next.linked_tasks as unknown[]).at(-1), { task_id: task.id, link_id: 'k3p7a02' });
});
