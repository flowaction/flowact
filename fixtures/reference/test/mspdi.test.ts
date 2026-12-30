// Gantt MSPDI export over the contract fixtures: each service's records, read through the Gantt field map the
// demo reference page gives them (apps/demo/src/reference-profiles.ts), become a new MSPDI file with mspdiTasks. Read
// again with readMspdi and mspdiFields in the same zone, every task gives the start and end minutes the Gantt draws,
// its parent and its finish-to-start links to records the fixture holds.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Id, Relation, RelationField } from '@flowact/data';
import { mspdiCalendars, mspdiFields, mspdiTasks, readMspdi, writeMspdi, type MspdiTaskFields } from '@flowact/mspdi';
import { asanaRelations, asanaTaskFields, clickupRelations, clickupTaskFields, jiraIssueFields, jiraIssueLinks, mondayColumn, mondayDependency, type MondayItem } from '@flowact/reference';
import { readFixture } from '@flowact/reference/node';
import { taskTimes } from '@flowact/scheduling';

interface Case {
  readonly records: readonly any[];
  readonly id: (r: any) => Id;
  readonly fields: MspdiTaskFields<any>;
}

/** The relations of `field` that `waits` accepts by kind, as finish-to-start predecessors (the demo profiles' rule). */
const waitsOn = (field: RelationField<any>, waits: (kind: string | undefined) => boolean) => (r: any) => (field.read(r) ?? []).filter((x: Relation) => waits(x.kind)).map(({ source }: Relation) => ({ source }));
const jira = jiraIssueFields({ startField: 'customfield_10300', hoursPerDay: 8, daysPerWeek: 5 });
const jiraLinks = jiraIssueLinks({ id: '20200', name: 'Relates', inward: 'is tied to', outward: 'ties to' });
const clickup = clickupTaskFields({ userZone: readFixture('clickup', 'user.json').user.timezone });
const mondayLinks = mondayDependency<MondayItem>('blocked_by');

const CASES: Record<'jira' | 'clickup' | 'monday' | 'asana', Case> = {
  jira: {
    records: readFixture('jira', 'issues.json').issues,
    id: (r) => r.id,
    fields: { start: jira.start, end: jira.due, name: { read: (r) => r.fields.summary }, parent: { read: (r) => r.fields.parent?.id, write: (r) => r }, predecessors: waitsOn(jiraLinks, (kind) => kind === 'is held up by') },
  },
  clickup: {
    records: readFixture('clickup', 'tasks.json').tasks,
    id: (r) => r.id,
    fields: { start: clickup.start, end: clickup.due, name: 'name', parent: { read: (r) => r.parent ?? undefined, write: (r) => r }, predecessors: waitsOn(clickupRelations, (kind) => kind === 'depends_on') },
  },
  monday: {
    records: readFixture('monday', 'board.json').data.boards[0].items_page.items.flatMap((it: any) => [it, ...(it.subitems ?? [])]),
    id: (r) => r.id,
    fields: { start: mondayColumn('plan', 'from'), end: mondayColumn('plan', 'to'), name: 'name', parent: { read: (r) => r.parent_item?.id, write: (r) => r }, predecessors: waitsOn(mondayLinks, () => true) },
  },
  asana: {
    records: [...readFixture('asana', 'tasks.json').data, ...readFixture('asana', 'subtasks.json').data],
    id: (r) => r.gid,
    fields: { start: asanaTaskFields.start, end: asanaTaskFields.due, name: 'name', parent: { read: (r) => r.parent?.gid, write: (r) => r }, predecessors: waitsOn(asanaRelations, (kind) => kind === 'dependencies') },
  },
};

test('reference Gantt fixtures of four services export to MSPDI and read back with the same dates, hierarchy and links', () => {
  const seen = { dated: 0, parents: 0, links: 0 };
  for (const [service, { records, id, fields }] of Object.entries(CASES)) {
    for (const zone of ['UTC', 'America/New_York', 'Asia/Seoul']) {
      const file = readMspdi(writeMspdi(mspdiTasks(records, fields, { id, zone })));
      const f = mspdiFields(file, { zone });
      const { calendar } = mspdiCalendars(file);
      const got = taskTimes(f, zone, () => calendar);
      const want = taskTimes(fields, zone);
      const uid = new Map(records.map((r, i) => [id(r), String(i + 1)]));
      const back = new Map(file.tasks.map((t) => [t.id, t]));
      assert.equal(back.size, records.length + 1, `${service}: one task per record and the project summary task`);
      for (const r of records) {
        const t = back.get(uid.get(id(r))!)!;
        const at = `${service} ${id(r)} in ${zone}`;
        assert.equal(f.name.read(t), String(r.name ?? r.fields?.summary), `${at} name`);
        assert.equal(got.start(t), want.start(r), `${at} start`);
        assert.equal(got.end(t), want.end(r), `${at} end`);
        const parent = (fields.parent as { read(r: any): Id | undefined }).read(r);
        assert.equal(t.parent, (parent !== undefined && uid.get(parent)) || '0', `${at} parent`);
        const links = (want.predecessors(r) ?? []).flatMap((p) => (uid.has(p.source) ? [{ source: uid.get(p.source), type: 'FS' }] : []));
        assert.deepEqual(t.predecessors, links, `${at} links`);
        if (zone === 'UTC') {
          seen.dated += Number(want.start(r) !== undefined || want.end(r) !== undefined);
          seen.parents += Number(t.parent !== '0');
          seen.links += links.length;
        }
      }
    }
  }
  assert.ok(seen.dated > 10 && seen.parents > 2 && seen.links > 2, `the fixtures hold dated, nested and linked records: ${JSON.stringify(seen)}`);
});
