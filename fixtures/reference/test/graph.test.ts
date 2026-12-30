// The graph contract: the three hand-written graph fixtures and the four services'
// relations read through the graph contract, with their node, edge, outside edge and hierarchy counts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createStore, type Id, type Relation, type RelationField, type Store } from '@flowact/data';
import { listEdges, readGraph, storeEdges, type GraphFields, type GraphRead, type Point, type Size } from '@flowact/graph';
import { asanaEdges, asanaRelations, clickupEdges, clickupRelations, jiraEdges, jiraIssueLinks, mondayDependency, type AsanaTask, type ClickUpTask, type JiraIssue, type MondayItem } from '@flowact/reference';
import { readFixture } from '@flowact/reference/node';

const graphFixture = (file: string): any => JSON.parse(readFileSync(new URL(`../../graph/${file}`, import.meta.url), 'utf8'));

interface FlowNode {
  readonly id: string;
  readonly label: string;
  readonly shape: string;
  readonly lane?: string;
  readonly x?: number;
  readonly y?: number;
  readonly w?: number;
  readonly h?: number;
}
interface FlowEdge {
  readonly id: string;
  readonly from?: string;
  readonly to?: string;
  readonly label?: string;
}
interface Person {
  readonly id: number;
  readonly name: string;
  readonly role: string;
  readonly reportsTo?: number;
  readonly dotted?: readonly Relation[];
}
interface Topic {
  readonly id: string;
  readonly text: string;
  readonly parent?: string;
  readonly branch?: 'left' | 'right';
  readonly size?: Size | undefined;
  readonly see?: readonly Relation[];
}

const store = <R>(getId: (r: R) => Id, records: readonly R[]): Store<R> => createStore({ getId, records });
/** Both numbers finite, and for a size 0 or more: the value rule which `createGraph` places by. */
const finite = (...v: readonly unknown[]): boolean => v.every((n) => typeof n === 'number' && Number.isFinite(n));
const fixed = <R>(s: Store<R>, point: (r: R) => Partial<Record<keyof Point, unknown>> | undefined) =>
  s.ids().filter((id) => {
    const p = point(s.get(id)!);
    return p !== undefined && finite(p.x, p.y);
  });
const sized = <R>(s: Store<R>, size: (r: R) => Partial<Record<keyof Size, unknown>> | undefined) =>
  s.ids().filter((id) => {
    const z = size(s.get(id)!);
    return z !== undefined && finite(z.width, z.height) && (z.width as number) >= 0 && (z.height as number) >= 0;
  });
const elements = <R>(s: Store<R>, field: RelationField<R>) => s.ids().reduce<number>((n, id) => n + (field.read(s.get(id)!)?.length ?? 0), 0);

interface Row {
  readonly read: GraphRead;
  readonly edges: readonly string[];
  readonly outside: readonly string[];
  /** Relation entries in the records, for the services whose entries are not one edge each. */
  readonly entries?: number;
}

function flowchart(): Row & { fixed: readonly Id[]; sized: readonly Id[] } {
  const { nodes, edges } = graphFixture('flowchart.json') as { nodes: FlowNode[]; edges: FlowEdge[] };
  const s = store((n: FlowNode) => n.id, nodes);
  const fields: GraphFields<FlowNode> = {
    id: (n) => n.id,
    kind: 'shape',
    parent: 'lane',
    position: { x: 'x', y: 'y' },
    size: { width: 'w', height: 'h' },
    edges: storeEdges(store((e: FlowEdge) => e.id, edges), { id: (e) => e.id, source: 'from', target: 'to', kind: 'label' }),
  };
  return {
    read: readGraph(s, fields),
    edges: ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8'],
    outside: ['e9'],
    fixed: fixed(s, (n) => ({ x: n.x, y: n.y })),
    sized: sized(s, (n) => ({ width: n.w, height: n.h })),
  };
}

test('diagram fixtures compile and read through the graph contract', () => {
  const flow = flowchart();
  assert.deepEqual(flow.fixed, ['n1', 'n7'], 'flowchart: two nodes have a position');
  assert.deepEqual(flow.sized, ['n4'], 'flowchart: one node has a size');
  // The same nodes as JSON from a server may send them: a null, a numeric string, a lone x or a negative width is no value.
  const sent = store((n: Record<string, unknown>) => n['id'] as string, [{ id: 'a', x: null, y: 4 }, { id: 'b', x: '40', y: 40 }, { id: 'c', x: 40 }, { id: 'd', w: -1, h: 60 }, { id: 'e', x: 0, y: 0, w: 0, h: 0 }]);
  assert.deepEqual([fixed(sent, (n) => ({ x: n['x'], y: n['y'] })), sized(sent, (n) => ({ width: n['w'], height: n['h'] }))], [['e'], ['e']], 'only finite values count');

  const people = store((p: Person) => p.id, graphFixture('org-chart.json') as Person[]);
  const org = readGraph(people, { id: (p) => p.id, kind: 'role', parent: 'reportsTo', edges: listEdges(people, (p) => p.id, 'dotted') });
  assert.deepEqual(org.edges, [{ id: '7:0', source: 3, target: 7, kind: 'dotted' }], 'org chart: the dotted line runs 3 to 7');
  assert.deepEqual([9, 10, 11].filter((id) => org.parent.has(id)), [], 'org chart: a missing parent and a parent cycle are roots');

  const topics = store((t: Topic) => t.id, graphFixture('mind-map.json') as Topic[]);
  const mind = readGraph(topics, { id: (t) => t.id, parent: 'parent', size: { read: (t) => t.size, write: (t, size) => ({ ...t, size }) }, edges: listEdges(topics, (t) => t.id, 'see', { points: 'out' }) });
  assert.deepEqual(mind.edges, [{ id: 'a2:0', source: 'a2', target: 'c2', kind: 'related' }, { id: 'b1:0', source: 'b1', target: 'a1' }], 'mind map: out lists run from the holder');
  assert.deepEqual(sized(topics, (t) => t.size), ['root'], 'mind map: one node has a size');

  const issues = store((i: JiraIssue) => i.id, readFixture('jira', 'issues.json').issues as JiraIssue[]);
  const jira = readGraph(issues, { id: (i) => i.id, edges: jiraEdges(issues) });
  assert.equal(jira.edges.find((e) => e.id === '30003')?.kind, 'Relates', 'jira: the kind is the link type name');

  const cuTasks = store((t: ClickUpTask) => t.id, readFixture('clickup', 'tasks.json').tasks as ClickUpTask[]);
  const items = store(
    (i: MondayItem) => i.id,
    (readFixture('monday', 'board.json').data.boards[0].items_page.items as (MondayItem & { subitems?: MondayItem[] })[]).flatMap((it) => [it, ...(it.subitems ?? [])]),
  );
  const dependency = mondayDependency<MondayItem>('blocked_by');
  const asTasks = store((t: AsanaTask) => t.gid, readFixture('asana', 'tasks.json').data as AsanaTask[]);
  const RELATES = { name: 'Relates', inward: 'is tied to', outward: 'ties to' };

  const rows: Record<string, Row> = {
    flowchart: flow,
    'org chart': { read: org, edges: ['7:0'], outside: [] },
    'mind map': { read: mind, edges: ['a2:0', 'b1:0'], outside: ['c2:0'] },
    jira: { read: jira, edges: ['30001', '30002', '30003', '30004'], outside: ['30005'], entries: elements(issues, jiraIssueLinks(RELATES)) },
    clickup: {
      read: readGraph(cuTasks, { id: (t) => t.id, edges: clickupEdges(cuTasks) }),
      edges: ['k3p7a02>k3p7a03>dependencies', 'k3p7a03>k3p7a05>dependencies', 'k3p7a05>k3p7a06>linked_tasks', 'k3p7a01>k3p7a07>dependencies'],
      outside: ['k3p7b01>k3p7a09>linked_tasks'],
      entries: elements(cuTasks, clickupRelations),
    },
    monday: {
      read: readGraph(items, { id: (i) => i.id, edges: listEdges(items, (i) => i.id, dependency) }),
      edges: ['9180000102:0', '9180000103:0', '9180000104:0', '9180000106:0', '9180000106:1', '9180000107:0', '9180000108:0', '9180000109:0'],
      outside: ['9180000110:0'],
      entries: elements(items, dependency),
    },
    asana: {
      read: readGraph(asTasks, { id: (t) => t.gid, edges: asanaEdges(asTasks) }),
      edges: ['1208800000000101>1208800000000104'],
      outside: ['1208800000000199>1208800000000105'],
      entries: elements(asTasks, asanaRelations),
    },
  };
  assert.deepEqual(rows.monday!.read.outside.map((e) => e.source), ['9180000999'], 'monday: one dependency on an item outside the board');

  const counts = Object.fromEntries(
    Object.entries(rows).map(([name, { read, entries }]) => [name, { nodes: read.nodes.length, edges: read.edges.length, outside: read.outside.length, parents: read.parent.size, entries }]),
  );
  assert.deepEqual(counts, {
    flowchart: { nodes: 9, edges: 8, outside: 1, parents: 7, entries: undefined },
    'org chart': { nodes: 11, edges: 1, outside: 0, parents: 7, entries: undefined },
    'mind map': { nodes: 10, edges: 2, outside: 1, parents: 9, entries: undefined },
    jira: { nodes: issues.size, edges: 4, outside: 1, parents: 0, entries: 9 },
    clickup: { nodes: cuTasks.size, edges: 4, outside: 1, parents: 0, entries: 5 },
    monday: { nodes: items.size, edges: 8, outside: 1, parents: 0, entries: 9 },
    asana: { nodes: asTasks.size, edges: 1, outside: 1, parents: 0, entries: 3 },
  });
  for (const [name, row] of Object.entries(rows)) {
    assert.deepEqual(row.read.edges.map((e) => e.id), row.edges, `${name}: edges inside`);
    assert.deepEqual(row.read.outside.map((e) => e.id), row.outside, `${name}: outside edges`);
  }
});

test('service edge accessors read each relation once and refuse every write', () => {
  const issues = store((i: JiraIssue) => i.id, readFixture('jira', 'issues.json').issues as JiraIssue[]);
  const edges = jiraEdges(issues);
  const version = issues.version;
  assert.equal(edges.writable, false);
  assert.deepEqual(edges.read().find((e) => e.id === '30002'), { id: '30002', source: '40005', target: '40002', kind: 'Blocks' }, 'listed on both issues, read once from the outward side');
  assert.deepEqual([edges.connect('40002', '40005'), edges.disconnect('30002'), edges.setKind('30002', 'Relates')], Array(3).fill({ kind: 'read-only' }));
  assert.equal(issues.version, version);
  assert.equal(edges.read(), edges.read(), 'one read per store version');
});
