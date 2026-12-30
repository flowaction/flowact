/**
 * Timeline view page data: tasks in March 2026 with ISO dates (date-only or date-time), assigned to people, a status,
 * a parent group, and the period groups they are in, and period groups drawn as bands. DOM-free, so the browser test imports it to compute the expected layout. `lanes` picks the lane
 * field: `resource` (default), `status`, `parent`, or `period`. `fieldsOf` picks other time notations for the same keys.
 */
import { createStore, type Id, type RowSource, type Store } from '@flowact/data';
import { assignmentField, type Assignment, type Predecessor } from '@flowact/scheduling';
import { epochMs, isoDate, isoDateTime, isoLocalDateTime, keyField, type TimeFormat } from '@flowact/time';
import { assignmentLanes, parentLanes, valueLanes, type LaneField } from '@flowact/timeline';
import type { TimelineFields, TimelineLanes, TimelinePeriods } from '@flowact/timeline-view';
import { person, project, task } from './sample-names.ts';

export interface Task {
  readonly id: string;
  readonly title: string;
  readonly start?: string;
  readonly end?: string;
  readonly who?: readonly Assignment[];
  readonly status?: string;
  readonly parent?: string;
  /** Ids of the period groups the task is in. */
  readonly periodIds?: readonly string[];
  readonly preds?: readonly Predecessor[];
  /** An estimate the Workload page sums with `?sum=1`. */
  readonly points?: number;
}

export interface Period {
  readonly id: string;
  readonly name: string;
  readonly start?: string;
  readonly end?: string;
}

export interface Person {
  readonly id: string;
  readonly name: string;
  /** What a lane header column shows beside the name (`?columns`). */
  readonly role: string;
}

/** `YYYY-MM-DD` reads date-only, anything else as an ISO date-time. An empty value, which clearing a date writes, reads as none. */
const dateOrTime: TimeFormat<string> = {
  parse: (raw, zone) => (raw?.length === 10 ? isoDate : isoDateTime).parse(raw, zone),
  format: (value, zone, prev) => (value.dateOnly ? isoDate : isoDateTime).format(value, zone, prev),
};

export const fields: TimelineFields<Task> = { start: keyField('start', dateOrTime), end: keyField('end', dateOrTime) };

/**
 * The time fields of `kind`: `epoch` reads `start` and `end` as epoch ms (a number or a digit string), `local` as wall
 * clocks with no offset, floating or in the record's `tz` zone, `range` reads one `span` value's `from` and `to`, and
 * `keep` is `fields` with a start that will not empty, as a column a database marks NOT NULL. Anything else is `fields`.
 */
export function fieldsOf(kind: string | null): TimelineFields<Task> {
  if (kind === 'keep') return { ...fields, start: { ...fields.start, write: (record, value, zone) => (value === null ? record : fields.start.write(record, value, zone)) } };
  if (kind === 'epoch') return { start: keyField('start', epochMs), end: keyField('end', epochMs) };
  if (kind === 'local') return { start: keyField('start', isoLocalDateTime, { zone: 'tz' }), end: keyField('end', isoLocalDateTime, { zone: 'tz' }) };
  if (kind === 'range') return { start: keyField(['span', 'from'], dateOrTime), end: keyField(['span', 'to'], dateOrTime) };
  return fields;
}
export const DATE = Date.UTC(2026, 2, 10);
export const STATUSES = ['todo', 'doing', 'done'] as const;
const ROLES = ['Engineer', 'Designer', 'Analyst'] as const;
export const people = (n: number): Person[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: person(i), role: ROLES[i % ROLES.length]! }));

const day = (d: number) => `2026-03-${String(d).padStart(2, '0')}`;

const preds = (i: number): Pick<Task, 'preds'> => {
  if (i % 5 === 1) return { preds: [{ source: `t${i - 1}`, ...(i % 10 === 6 && { type: 'SS' as const }) }] };
  return i % 5 === 3 ? { preds: [{ source: `gone${i}` }] } : {};
};

/**
 * `n` tasks under three groups, deterministic: one in ten unassigned, one in seven a timed milestone, one in twenty with
 * no dates. One in five follows the task before it (start to start for one in ten), and one in five lists a predecessor
 * not in the store. None for 0.
 */
export function makeTasks(n: number, persons: number): Task[] {
  if (n === 0) return [];
  const groups: Task[] = [0, 1, 2].map((g) => ({ id: `g${g}`, title: project(g), start: day(1 + g * 9), end: day(9 + g * 9) }));
  const tasks = Array.from({ length: n }, (_, i): Task => {
    const s = 1 + ((i * 5) % 28);
    const base = { id: `t${i}`, title: task(i), status: STATUSES[i % 3]!, parent: `g${i % 3}`, ...(i % 10 !== 9 && { who: [{ resource: `p${i % persons}` }] }), ...(i % 3 !== 2 && { periodIds: [s < 15 ? 'i1' : 'i2'] }), ...preds(i) };
    if (i % 20 === 13) return base;
    if (i % 7 === 6) return { ...base, start: `${day(s)}T09:00:00Z`, end: `${day(s)}T09:00:00Z` };
    return { ...base, start: day(s), end: day(Math.min(31, s + (i % 4))) };
  });
  return [...groups, ...tasks];
}

/** A list field of period ids. A move replaces `from` with `to`, or adds `to` from none; refused when `from` is not in it. */
const periodMember: LaneField<Task, Id> = {
  read: (t) => t.periodIds ?? [],
  move(t, from, to) {
    const list = t.periodIds ?? [];
    if (from !== null && !list.includes(String(from))) return undefined;
    const rest = list.filter((k) => k !== from);
    return { ...t, periodIds: to === null ? rest : [...rest, String(to)] };
  },
};

/** The lanes of `kind` over `store`, `persons`, and `periods`. */
export function lanesOf(kind: string, store: Store<Task>, persons: Store<Person>, periods?: Store<Period>): TimelineLanes<Task, unknown> {
  if (kind === 'period' && periods) return { records: periods, name: (p) => (p as Period).name, field: periodMember };
  if (kind === 'status') {
    const records: RowSource<string> = { ids: () => STATUSES, get: String };
    return { records, name: String, field: valueLanes<Task, Id>('status') };
  }
  if (kind === 'parent') {
    // The top-level records and every record with a child, so a group under a group is a lane too.
    const ids = () => {
      const parents = new Set(store.ids().map((id) => store.get(id)?.parent));
      return store.ids().filter((id) => store.get(id)?.parent === undefined || parents.has(String(id)));
    };
    const records: RowSource<Task> = { ids, get: (id) => store.get(id) };
    return { records, name: (t) => (t as Task).title, field: parentLanes<Task, Id>('parent', store, (t) => t.id) };
  }
  return { records: persons, name: (p) => (p as Person).name, field: assignmentLanes(assignmentField<Task>('who')) };
}

export const createPeople = (n: number): Store<Person> => createStore({ getId: (p) => p.id, records: people(n) });

/** Two back-to-back periods, a third over both, one into April, and one with no end, which draws no band. */
export const periodRecords = (): Period[] => [
  { id: 'i1', name: 'Period 1', start: day(2), end: day(13) },
  { id: 'i2', name: 'Period 2', start: day(16), end: day(27) },
  { id: 'r1', name: 'Review', start: day(9), end: day(18) },
  { id: 'i3', name: 'Period 3', start: day(30), end: '2026-04-10' },
  { id: 'open', name: 'Open', start: day(20) },
];

export const periodsOf = (records: Store<Period>): TimelinePeriods<Period, Task> => ({ records, name: (p) => p.name, start: keyField('start', dateOrTime), end: keyField('end', dateOrTime), member: periodMember });
