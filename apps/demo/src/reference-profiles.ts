/**
 * Service profiles of the reference scenario (reference.html). Per service: the contract fixture files the page
 * loads, and the fields the Grid, Gantt, Scheduler, Kanban, Timeline and Workload view read and write through the
 * @flowact/reference and @flowact/icalendar adapters, and where the fixture keeps the board column's history, which
 * the flow chart counts. Service field names live here and in the adapters only. No DOM: the browser test builds its
 * expected screen from this module in Node.
 */
import type { FieldChange, Id, RecordField, RelationField, Scalar } from '@flowact/data';
import type { KanbanColumn, RankField } from '@flowact/kanban';
import type { AssignmentField, Predecessor, WorkCalendar } from '@flowact/scheduling';
import type { DurationField, TimeField, TimeValue } from '@flowact/time';
import { icsFields, icsRelations, icsText, icsWriter, readIcs, type IcsComponent, type IcsRecord } from '@flowact/icalendar';
import {
  asanaAssignee,
  asanaCustomDate,
  asanaRelations,
  asanaTaskFields,
  asanaUsers,
  clickupAssignees,
  clickupRelations,
  clickupStatusChanges,
  clickupTaskFields,
  clickupTaskOrder,
  clickupUsers,
  jiraAssignee,
  jiraChanges,
  jiraIssueFields,
  jiraIssueLinks,
  jiraUsers,
  mondayCalendar,
  mondayColumn,
  mondayDependency,
  mondayPeople,
  mondayTracked,
  type AsanaTask,
  type ClickUpTask,
  type JiraIssue,
  type MondayItem,
} from '@flowact/reference';

export const SERVICES = ['jira', 'clickup', 'monday', 'asana', 'icalendar'] as const;
export type Service = (typeof SERVICES)[number];

/**
 * What each view shows of a record. The Grid shows every field. The other views show the span, `start` to `end`, and
 * each states what it does when one or both ends are empty: `hidden` draws nothing, `start` draws a marker that begins
 * at the start and states no end, `end` draws a marker that ends at the end and states no start, `single` draws the one
 * date alone, `undated` lists the record with no dates apart. The browser test builds its expected screen from this table.
 */
export const SHOWS = {
  grid: { fields: 'all' },
  gantt: { fields: 'span', startOnly: 'start', endOnly: 'end', why: 'a bar needs a date; it spans start to end only' },
  scheduler: { fields: 'span', startOnly: 'single', endOnly: 'single', why: 'an event spans start to end only' },
  kanban: { fields: 'span', startOnly: 'single', endOnly: 'single', why: 'a card shows its span only' },
  timeline: { fields: 'span', startOnly: 'single', endOnly: 'single', none: 'undated', why: 'an item needs a date; a record with none is in the no-dates list' },
} as const;

export interface Spec<R> {
  readonly header: string;
  /** Key paths a write of this field changes: the field and the pair the adapter writes with it. */
  paths(r: R): readonly string[];
}
export interface TimeSpec<R> extends Spec<R> {
  readonly field: TimeField<R>;
}
export interface DurationSpec<R> extends Spec<R> {
  readonly field: DurationField<R>;
}
/** The Kanban column. Its id is the service's own value; `write` puts the whole service value back. */
export interface ColumnSpec<R> extends Spec<R> {
  readonly columns: readonly KanbanColumn[];
  read(r: R): Scalar;
  write(r: R, id: Scalar): R;
}

/** The Workload view's lanes: the service's assignees, read and written through the adapter. */
export interface WorkloadSpec<R> {
  readonly field: AssignmentField<R>;
  /** One lane per resource, in the order the loaded records first name them. */
  readonly resources: readonly { readonly id: Id; readonly name: string }[];
  /** The working time of every resource and every record, where the service keeps one; else every minute works. */
  readonly calendar?: WorkCalendar;
}

export interface Profile<R> {
  /** The files under fixtures/contracts/<service>/ the page loads, store records in this order. */
  readonly files: readonly string[];
  /** One file's bytes as the tree a manifest path walks. */
  parse(bytes: Uint8Array): any;
  /** The store's records, as they sit in one parsed file. */
  records(tree: any): R[];
  id(r: R): Id;
  title(r: R): string;
  /** Time fields, in Grid column order. `start` and `end` are the span. */
  readonly times: { readonly start: TimeSpec<R>; readonly end: TimeSpec<R> } & Readonly<Record<string, TimeSpec<R>>>;
  readonly durations: Readonly<Record<string, DurationSpec<R>>>;
  readonly column: ColumnSpec<R>;
  /** The Kanban card order, where the service keeps one the board can write; without it cards keep store order. */
  readonly rank?: { readonly field: RankField<R>; paths(r: R): readonly string[] };
  /** The Gantt's task name and parent, and the Grid's tree parent, read where the service keeps them. */
  readonly gantt: { readonly name: RecordField<R, string>; readonly parent: RecordField<R, Id | undefined> };
  /** The service's links between records, read and written through the adapter; `kind` is the service's link type. The Kanban shows and edits them. */
  readonly relations: RelationField<R>;
  /** The relations the Gantt and the Timeline view draw as finish-to-start links: those whose kind makes one record wait on the other. */
  predecessors(r: R): readonly Predecessor[];
  /** The fields a manifest path inside one record points at, or why no view shows it; undefined for a path it does not know. */
  locate(path: readonly string[], r: R): readonly string[] | string | undefined;
  /** What a manifest path outside every record is to the views; undefined for a path it does not know. */
  outside?(path: string): string | undefined;
  /** The Workload view's lanes from the loaded records and the files' parsed trees, in `files` order. */
  workload(records: readonly R[], trees: readonly any[]): WorkloadSpec<R>;
  /** The month the Scheduler opens on. */
  readonly month: { readonly year: number; readonly month: number };
  /**
   * The board column's history, where the fixture keeps one: its changes of the column as `COLUMN` changes of column
   * ids, read from the parsed trees of the files that hold it (reference.ts loads them), and when each record was made.
   * Without it the page's local change recorder is the column's history.
   */
  readonly history?: { changes(trees: readonly any[]): FieldChange[]; readonly created: TimeField<R> };
}

/** The `FieldChange.field` of the board column in the flow chart's changes: its history and the page's recorder. */
export const COLUMN = 'column';

/** The text every view's value is compared as: `YYYY-MM-DD` for a date-only value, `YYYY-MM-DD HH:mm` for a timed one. */
export function shownText(v: TimeValue | null | undefined): string {
  if (!v) return '';
  const t = new Date(v.wall).toISOString();
  return v.dateOnly ? t.slice(0, 10) : `${t.slice(0, 10)} ${t.slice(11, 16)}`;
}

const at = (...paths: string[]) => () => paths;
/** The changes of `field` as `COLUMN` changes of the column id `id` reads from each value; a `before` left out stays out. */
const asColumn = (changes: readonly FieldChange[], field: string, id: (value: any) => Scalar): FieldChange[] =>
  changes.filter((c) => c.field === field).map((c) => ({ id: c.id, field: COLUMN, at: c.at, ...('before' in c && { before: c.before == null ? null : id(c.before) }), after: c.after == null ? null : id(c.after) }));
/** The relations of `field` that `waits` accepts by kind, as predecessors. */
const waitsOn = <R>(field: RelationField<R>, waits: (kind: string | undefined) => boolean) => (r: R): Predecessor[] => (field.read(r) ?? []).filter((x) => waits(x.kind)).map(({ source }) => ({ source }));
const json = (bytes: Uint8Array) => JSON.parse(new TextDecoder().decode(bytes));
/** `locate` from the fields' own paths: a path that is, holds, or sits inside a field's path is that field. */
function locateBy<R>(p: Pick<Profile<R>, 'times' | 'durations'>, why: readonly (readonly [string, string])[]) {
  return (path: readonly string[], r: R): readonly string[] | string | undefined => {
    const key = path.join('.');
    const near = (q: string) => q === key || q.startsWith(`${key}.`) || key.startsWith(`${q}.`);
    const hits = Object.entries({ ...p.times, ...p.durations }).filter(([, s]) => s.paths(r).some(near)).map(([name]) => name);
    return hits.length ? hits : why.find(([q]) => near(q))?.[1];
  };
}

// Jira: config.json says 8 hours a day, 5 days a week; issues.json names customfield_10300 "Start date".
const jira = jiraIssueFields({ startField: 'customfield_10300', hoursPerDay: 8, daysPerWeek: 5 });
const JIRA_STATUS: readonly KanbanColumn[] = [
  { id: '1', label: 'To Do' },
  { id: '3', label: 'In Progress' },
  { id: '4', label: 'In Review' },
  { id: '5', label: 'Done' },
];
/** The link type issues.json uses for an unordered tie: what a relation added on the board is written as. */
const RELATES = { id: '20200', name: 'Relates', inward: 'is tied to', outward: 'ties to' };
const jiraLinks = jiraIssueLinks(RELATES);
const jiraTimes = {
  start: { header: 'Start', field: jira.start, paths: at('fields.customfield_10300') },
  end: { header: 'Due', field: jira.due, paths: at('fields.duedate') },
  created: { header: 'Created', field: jira.created, paths: at('fields.created') },
  updated: { header: 'Updated', field: jira.updated, paths: at('fields.updated') },
  resolved: { header: 'Resolved', field: jira.resolved, paths: at('fields.resolutiondate') },
};
const jiraDurations = { estimate: { header: 'Estimate', field: jira.estimate, paths: at('fields.timetracking.originalEstimate', 'fields.timetracking.originalEstimateSeconds') } };

const jiraProfile: Profile<JiraIssue> = {
  files: ['issues.json'],
  parse: json,
  records: (json) => json.issues,
  id: (r) => r.id,
  title: (r) => String(r.fields.summary),
  times: jiraTimes,
  durations: jiraDurations,
  column: {
    header: 'Status',
    columns: JIRA_STATUS,
    read: (r) => (r.fields.status as { id: string }).id,
    write: (r, id) => ({ ...r, fields: { ...r.fields, status: { id, name: JIRA_STATUS.find((s) => s.id === id)?.label } } }),
    paths: at('fields.status.id', 'fields.status.name'),
  },
  gantt: {
    name: { read: (r) => String(r.fields.summary), write: (r, summary) => ({ ...r, fields: { ...r.fields, summary } }) },
    parent: { read: (r) => (r.fields.parent as { id: string } | undefined)?.id, write: (r, id) => ({ ...r, fields: { ...r.fields, parent: id === undefined ? undefined : { id: String(id) } } }) },
  },
  relations: jiraLinks,
  // The instance's `Blocks` type shows "is held up by" on the blocked issue: the other issue is a finish-to-start predecessor.
  predecessors: waitsOn(jiraLinks, (kind) => kind === 'is held up by'),
  locate: locateBy({ times: jiraTimes, durations: jiraDurations }, [
    ['fields.worklog', 'worklog entries are a list under the issue; no view lists them'],
    ['fields.assignee.timeZone', "the assignee's zone; every view shows the page's display zone"],
  ]),
  workload(records) {
    const users = jiraUsers(records);
    return { field: jiraAssignee(users), resources: users.map((u) => ({ id: u.accountId, name: String(u.displayName) })) };
  },
  month: { year: 2026, month: 11 },
  // jira/changelog.json is a changelog page of ORB-2 (issue 40002); the other issues have no changelog in the fixture.
  history: { changes: ([page]) => asColumn(jiraChanges('40002', page.values).changes, 'status', (s) => s.id), created: jira.created },
};

// ClickUp: user.json gives the zone date-only writes land in.
const clickup = clickupTaskFields({ userZone: 'Europe/Berlin' });
const CLICKUP_STATUS = [
  { status: 'to do', color: '#87909e', orderindex: 0, type: 'open' },
  { status: 'in progress', color: '#4194f6', orderindex: 1, type: 'custom' },
  { status: 'complete', color: '#6bc950', orderindex: 2, type: 'closed' },
];
const clickupTimes = {
  start: { header: 'Start', field: clickup.start, paths: at('start_date', 'start_date_time') },
  end: { header: 'Due', field: clickup.due, paths: at('due_date', 'due_date_time') },
  created: { header: 'Created', field: clickup.created, paths: at('date_created') },
  updated: { header: 'Updated', field: clickup.updated, paths: at('date_updated') },
  closed: { header: 'Closed', field: clickup.closed, paths: at('date_closed') },
  done: { header: 'Done', field: clickup.done, paths: at('date_done') },
};
const clickupDurations = { estimate: { header: 'Estimate', field: clickup.estimate, paths: at('time_estimate') } };

const clickupProfile: Profile<ClickUpTask> = {
  files: ['tasks.json'],
  parse: json,
  records: (json) => json.tasks,
  id: (r) => r.id,
  title: (r) => String(r.name),
  times: clickupTimes,
  durations: clickupDurations,
  column: {
    header: 'Status',
    columns: CLICKUP_STATUS.map((s) => ({ id: s.status, label: s.status })),
    read: (r) => (r.status as { status: string }).status,
    write: (r, id) => ({ ...r, status: CLICKUP_STATUS.find((s) => s.status === id) }),
    paths: at('status.status', 'status.color', 'status.orderindex', 'status.type'),
  },
  rank: { field: clickupTaskOrder, paths: at('orderindex') },
  gantt: {
    name: { read: (r) => String(r.name), write: (r, name) => ({ ...r, name }) },
    parent: { read: (r) => (r.parent as string | null) ?? undefined, write: (r, id) => ({ ...r, parent: id ?? null }) },
  },
  relations: clickupRelations,
  // A task's `depends_on` dependency is a finish-to-start predecessor; `linked_tasks` are links without an order.
  predecessors: waitsOn(clickupRelations, (kind) => kind === 'depends_on'),
  locate: locateBy({ times: clickupTimes, durations: clickupDurations }, [
    ['dependencies', "a dependency's own creation time; the Gantt draws the link, not when it was made"],
    ['list', 'the list the task sits in, a timebox; no view shows lists'],
    ['time_spent', 'tracked time; the adapter reads no time_spent'],
  ]),
  workload(records) {
    const users = clickupUsers(records);
    return { field: clickupAssignees(users), resources: users.map((u) => ({ id: u.id, name: String(u.username) })) };
  },
  month: { year: 2026, month: 11 },
  // clickup/history.json's time in status is task k3p7a01's. Its webhooks repeat one of those status changes, so they are not read.
  history: { changes: ([h]) => asColumn(clickupStatusChanges('k3p7a01', h.timeInStatus.status_history), 'status', (s) => s.status), created: clickup.created },
};

// monday: subitems are items of their own, so the store holds them after their parent.
interface MondayRecord extends MondayItem {
  readonly name: string;
  readonly group?: { readonly id: string; readonly title: string };
  readonly parent_item?: { readonly id: string } | null;
  readonly subitems?: readonly MondayRecord[];
}
const MONDAY_GROUPS = [
  { id: 'topics', title: 'Discovery' },
  { id: 'new_group_build', title: 'Build' },
  { id: 'new_group_ship', title: 'Release' },
];
const valueAt = (id: string) => (r: MondayItem) => [`column_values.${r.column_values.findIndex((c) => c.id === id)}.value`];
const mondayTimes = {
  start: { header: 'Plan from', field: mondayColumn<MondayRecord>('plan', 'from'), paths: valueAt('plan') },
  end: { header: 'Plan to', field: mondayColumn<MondayRecord>('plan', 'to'), paths: valueAt('plan') },
  due: { header: 'Due', field: mondayColumn<MondayRecord>('due', 'date'), paths: valueAt('due') },
  kickoff: { header: 'Kickoff', field: mondayColumn<MondayRecord>('kickoff', 'date'), paths: valueAt('kickoff') },
  weekStart: { header: 'Week from', field: mondayColumn<MondayRecord>('review_week', 'weekStart'), paths: valueAt('review_week') },
  weekEnd: { header: 'Week to', field: mondayColumn<MondayRecord>('review_week', 'weekEnd'), paths: valueAt('review_week') },
  standup: { header: 'Standup', field: mondayColumn<MondayRecord>('standup', 'hour'), paths: valueAt('standup') },
  created: { header: 'Created', field: mondayColumn<MondayRecord>('created', 'created'), paths: valueAt('created') },
};
const TYPED = 'a typed field the server fills from value; the adapter reads value';
/** By column id, then by the part of the column a manifest path names (`value` when it names the column). */
const MONDAY_PARTS: Readonly<Record<string, Readonly<Record<string, readonly string[] | string>>>> = {
  due: { value: ['due'], date: TYPED },
  kickoff: { value: ['kickoff'] },
  plan: { value: ['start', 'end'], from: TYPED, visualization_type: 'how monday draws the timeline, not a time' },
  review_week: { value: ['weekStart', 'weekEnd'] },
  standup: { value: ['standup'] },
  created: { value: ['created'], created_at: TYPED },
  tracked: { duration: ['tracked'], started_at: 'when a running timer started; no view shows timers' },
  site_zone: { value: "a world clock's zone; every view shows the page's display zone", timezone: "a world clock's zone; every view shows the page's display zone" },
};

const mondayLinks = mondayDependency<MondayRecord>('blocked_by');
/** An item's people column is `owner`, a subitem's `person`. */
const peopleColumn = (r: MondayRecord) => (r.parent_item ? 'person' : 'owner');
const mondayAssignees: AssignmentField<MondayRecord> = {
  read: (r) => mondayPeople<MondayRecord>(peopleColumn(r)).read(r),
  write: (r, assignments) => mondayPeople<MondayRecord>(peopleColumn(r)).write(r, assignments),
};
const WORK_CALENDAR = "the working time of every Workload lane and record: the default schedule, since the contract does not say whose schedule is whose";

const mondayProfile: Profile<MondayRecord> = {
  files: ['board.json', 'availability.json'],
  parse: json,
  records: (json) => ((json.data.boards?.[0].items_page.items ?? []) as MondayRecord[]).flatMap((it) => [it, ...(it.subitems ?? [])]),
  id: (r) => r.id,
  title: (r) => r.name,
  times: mondayTimes,
  // Read-only: monday's API writes tracked time by timer.
  durations: { tracked: { header: 'Tracked', field: { ...mondayTracked, write: (r) => r }, paths: (r) => [`column_values.${r.column_values.findIndex((c) => c.type === 'time_tracking')}.duration`] } },
  column: {
    header: 'Group',
    // A subitem belongs to no group; it moves with its parent item, so moving its card writes nothing.
    columns: [...MONDAY_GROUPS.map((g) => ({ id: g.id, label: g.title })), { id: null, label: 'Subitems' }],
    read: (r) => r.group?.id ?? null,
    write: (r, id) => (id === null || r.parent_item ? r : { ...r, group: MONDAY_GROUPS.find((g) => g.id === id)! }),
    paths: at('group.id', 'group.title'),
  },
  gantt: {
    name: { read: (r) => r.name, write: (r, name) => ({ ...r, name }) },
    parent: { read: (r) => r.parent_item?.id, write: (r, id) => ({ ...r, parent_item: id === undefined ? null : { id: String(id) } }) },
  },
  relations: mondayLinks,
  // The dependency column lists the items this item waits on.
  predecessors: waitsOn(mondayLinks, () => true),
  locate(path, r) {
    if (path[0] !== 'column_values' || path[1] === undefined) return undefined;
    const id = /^\d+$/.test(path[1]) ? r.column_values[Number(path[1])]?.id : path[1];
    return id === undefined ? undefined : MONDAY_PARTS[id]?.[path[2] ?? 'value'];
  },
  outside: (path) => (/^data\.(work_schedules|time_offs)\./.test(path) ? WORK_CALENDAR : undefined),
  workload(records, trees) {
    // The people column's `text` names a resource where a record holds it alone. The fixture has no team list to name a team by.
    const names = new Map<Id, string>();
    for (const r of records) {
      const held = mondayAssignees.read(r);
      const text = r.column_values.find((c) => c.id === peopleColumn(r))?.text;
      for (const { resource } of held) if (!names.has(resource)) names.set(resource, String(resource));
      if (held.length === 1 && text) names.set(held[0]!.resource, String(text));
    }
    const calendar = mondayCalendar(trees.find((t) => t.data.work_schedules).data);
    return { field: mondayAssignees, resources: [...names].map(([id, name]) => ({ id, name })), calendar };
  },
  month: { year: 2026, month: 12 },
};

// Asana: tasks.json is the project's task list and subtasks.json the first task's subtasks, after it in the store. A
// time is one of two keys (`due_on` or `due_at`), and the board column is the task's section in the project
// (project.json lists them).
const ASANA_SECTIONS: readonly KanbanColumn[] = [
  { id: '1208800000000011', label: 'Sourcing' },
  { id: '1208800000000012', label: 'Install' },
  { id: '1208800000000013', label: 'Done' },
];
const DELIVERY = '1208800000000501';
interface AsanaMembership {
  readonly section: { readonly gid: string; readonly name: string };
}
/** A subtask comes without `memberships`: it is in no section unless it was added to the project itself. */
const membershipsOf = (r: AsanaTask) => (r.memberships ?? []) as readonly AsanaMembership[];
/** The key that holds the value, or both keys when neither does: an edit that keeps the value's kind writes that key only. */
const heldIn = (day: string, time: string) => (r: AsanaTask) => (r[time] != null ? [time] : r[day] != null ? [day] : [day, time]);
const asanaTimes = {
  start: { header: 'Start', field: asanaTaskFields.start, paths: heldIn('start_on', 'start_at') },
  end: { header: 'Due', field: asanaTaskFields.due, paths: heldIn('due_on', 'due_at') },
  delivery: {
    header: 'Delivery',
    field: asanaCustomDate(DELIVERY),
    paths: (r: AsanaTask) => [`custom_fields.${(r.custom_fields as { gid: string }[]).findIndex((c) => c.gid === DELIVERY)}.date_value`],
  },
  created: { header: 'Created', field: asanaTaskFields.created, paths: at('created_at') },
  modified: { header: 'Modified', field: asanaTaskFields.modified, paths: at('modified_at') },
  completed: { header: 'Completed', field: asanaTaskFields.completed, paths: at('completed_at') },
};
const asanaDurations = { actual: { header: 'Actual', field: asanaTaskFields.actual, paths: at('actual_time_minutes') } };

const asanaProfile: Profile<AsanaTask> = {
  files: ['tasks.json', 'subtasks.json'],
  parse: json,
  records: (json) => json.data,
  id: (r) => r.gid,
  title: (r) => String(r.name),
  times: asanaTimes,
  durations: asanaDurations,
  column: {
    header: 'Section',
    // A task leaves or joins the project through its own endpoints; a board move only changes the section.
    columns: [...ASANA_SECTIONS, { id: null, label: 'No section' }],
    read: (r) => membershipsOf(r)[0]?.section.gid ?? null,
    write: (r, id) => {
      const [first, ...rest] = membershipsOf(r);
      if (first === undefined || id === null) return r;
      const name = ASANA_SECTIONS.find((s) => s.id === id)?.label;
      return { ...r, memberships: [{ ...first, section: { ...first.section, gid: id, name } }, ...rest] };
    },
    paths: at('memberships.0.section.gid', 'memberships.0.section.name'),
  },
  gantt: {
    name: { read: (r) => String(r.name), write: (r, name) => ({ ...r, name }) },
    parent: { read: (r) => (r.parent as { gid: string } | null)?.gid, write: (r, id) => ({ ...r, parent: id === undefined ? null : { gid: String(id) } }) },
  },
  relations: asanaRelations,
  // `dependencies` lists the tasks this task waits on: finish-to-start predecessors. `dependents` are the other side.
  predecessors: waitsOn(asanaRelations, (kind) => kind === 'dependencies'),
  locate: locateBy({ times: asanaTimes, durations: asanaDurations }, []),
  workload(records) {
    const users = asanaUsers(records);
    return { field: asanaAssignee(users), resources: users.map((u) => ({ id: u.gid, name: String(u.name) })) };
  },
  month: { year: 2026, month: 12 },
};

// iCalendar: events.ics and todos.ics, the VEVENT and VTODO records of both in one store. A time is a content line, so
// a field's path is the index of its line. Each view shows a record's own DTSTART to end: a series shows as the record
// that holds the rule, not as its occurrences, so a drag or an edit writes that record's lines and nothing the
// Scheduler would have to ask a scope for. The Kanban column is STATUS, the one RFC 5545 property that is a work state.
const nameOf = (line: string) => /^[A-Za-z0-9-]+/.exec(line)?.[0].toUpperCase();
/** The path of `r`'s first line named one of `names`, or of the line a write adds after the last. */
const lineOf = (...names: string[]) => (r: IcsRecord) => {
  const i = r.properties.findIndex((l) => names.includes(nameOf(l)!));
  return [`properties.${i < 0 ? r.properties.length : i}`];
};
/** `r` with its lines that `match` replaced by `line` where the first was, or `line` added last; `null` removes them. */
function setLine(r: IcsRecord, match: (line: string) => boolean, line: string | null): IcsRecord {
  const i = r.properties.findIndex(match);
  const lines = r.properties.filter((l) => !match(l));
  if (line !== null) lines.splice(i < 0 ? lines.length : i, 0, line);
  return { ...r, properties: lines };
}
const isStatus = (l: string) => nameOf(l) === 'STATUS';
// RELATED-TO without RELTYPE is a parent (RFC 5545 3.8.4.5). Limit: other params on the line are not read.
const isParent = (l: string) => /^RELATED-TO(;RELTYPE=PARENT)?:/i.test(l);
/** RFC 5545 3.8.1.11: the STATUS values each component takes. */
const STATUS_OF: Readonly<Record<string, readonly string[]>> = {
  VEVENT: ['TENTATIVE', 'CONFIRMED', 'CANCELLED'],
  VTODO: ['NEEDS-ACTION', 'IN-PROCESS', 'COMPLETED', 'CANCELLED'],
};
const ICS_STATUS: readonly KanbanColumn[] = [
  { id: null, label: 'No status' },
  { id: 'TENTATIVE', label: 'Tentative' },
  { id: 'CONFIRMED', label: 'Confirmed' },
  { id: 'NEEDS-ACTION', label: 'Needs action' },
  { id: 'IN-PROCESS', label: 'In process' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
];
/** An ATTENDEE line's calendar address: the value after the first `:` outside a quoted param value. */
const addressOf = (line: string) => /^(?:[^":]|"[^"]*")*:(.*)$/.exec(line)![1]!;
/**
 * ATTENDEE lines as assignments, resource id the calendar address. Read-only: RFC 5545 3.8.4.3 ties ATTENDEE to
 * ORGANIZER, a component with one needs the other, so a write would have to invent or drop an ORGANIZER.
 */
const icsAttendees: AssignmentField<IcsRecord> = {
  read: (r) => r.properties.filter((l) => nameOf(l) === 'ATTENDEE').map((l) => ({ resource: addressOf(l) })),
  write: (r) => r,
};
const SERIES = "a part of the recurrence; every view shows the record's own DTSTART to end, not its occurrences";
/** By property name (or VALARM) at the start of a path inside a record. DURATION is the span: the end reads DTSTART plus it. */
const ICS_PARTS: Readonly<Record<string, readonly string[] | string>> = {
  DTSTART: ['start'],
  DTEND: ['end'],
  DUE: ['end'],
  DURATION: ['end'],
  DTSTAMP: 'when the file was written, not a time of the record; the adapter reads no DTSTAMP',
  COMPLETED: 'when the to-do was done; the adapter reads no COMPLETED',
  RRULE: SERIES,
  RDATE: SERIES,
  EXDATE: SERIES,
  'RECURRENCE-ID': 'the occurrence of the series this record replaces; the record shows its own DTSTART to end',
  VALARM: 'an alarm before the event; no view shows alarms',
};

const icalendarProfile: Profile<IcsRecord> = {
  files: ['events.ics', 'todos.ics'],
  // Bytes, since a fold may split a UTF-8 character. A manifest path names a component by name and index:
  // VCALENDAR.0.VEVENT.2 is the third VEVENT of the first calendar.
  parse(bytes) {
    const file = readIcs(bytes);
    const byName = (c: IcsComponent) => c.components.reduce<Record<string, IcsComponent[]>>((o, x) => ((o[x.name] ??= []).push(x), o), {});
    return { VCALENDAR: file.calendars.map(byName), records: file.records };
  },
  records: (tree) => tree.records,
  id: (r) => r.id,
  title: (r) => icsText(r, 'SUMMARY') ?? '',
  times: {
    start: { header: 'Start', field: icsFields.start, paths: lineOf('DTSTART') },
    end: { header: 'End', field: icsFields.end, paths: lineOf('DTEND', 'DUE', 'DURATION') },
  },
  durations: {},
  column: {
    header: 'Status',
    columns: ICS_STATUS,
    read: (r) => icsText(r, 'STATUS')?.toUpperCase() ?? null,
    // A value the component does not take (a VEVENT that needs action) is no write.
    write: (r, id) => (id === null ? setLine(r, isStatus, null) : STATUS_OF[r.name]?.includes(String(id)) ? setLine(r, isStatus, `STATUS:${id}`) : r),
    paths: lineOf('STATUS'),
  },
  gantt: {
    name: { read: (r) => icsText(r, 'SUMMARY') ?? '', write: (r, title) => icsWriter.write(r, { title }) },
    parent: {
      read: (r) => {
        const l = r.properties.find(isParent);
        return l && l.slice(l.indexOf(':') + 1);
      },
      write: (r, id) => setLine(r, isParent, id === undefined ? null : `RELATED-TO;RELTYPE=PARENT:${id}`),
    },
  },
  relations: icsRelations,
  // RFC 5545 RELTYPE has no value that orders two components in time.
  predecessors: () => [],
  locate: (path) => ICS_PARTS[path[0]!],
  outside: (path) => (/\.VTIMEZONE\.\d+$/.test(path) ? "a zone definition; a TZID reads as the IANA zone of that name, and every view shows the page's display zone" : undefined),
  workload(records) {
    const names = new Map<Id, string>();
    for (const r of records) {
      for (const l of r.properties.filter((x) => nameOf(x) === 'ATTENDEE')) {
        const cn = /;CN=("[^"]*"|[^;:]*)/i.exec(l)?.[1]?.replace(/^"|"$/g, '');
        if (!names.has(addressOf(l))) names.set(addressOf(l), cn ?? addressOf(l));
      }
    }
    return { field: icsAttendees, resources: [...names].map(([id, name]) => ({ id, name })) };
  },
  month: { year: 2026, month: 11 },
};

export const PROFILES: {
  readonly jira: Profile<JiraIssue>;
  readonly clickup: Profile<ClickUpTask>;
  readonly monday: Profile<MondayRecord>;
  readonly asana: Profile<AsanaTask>;
  readonly icalendar: Profile<IcsRecord>;
} = {
  jira: jiraProfile,
  clickup: clickupProfile,
  monday: mondayProfile,
  asana: asanaProfile,
  icalendar: icalendarProfile,
};
