// ClickUp task times, assignees, links and history. Reference adapter.
import type { FieldChange, Relation, RelationField } from '@flowact/data';
import { toInstant, type Instant, type WallTime } from '@flowact/recurrence';
import type { AssignmentField } from '@flowact/scheduling';
import { epochMs, keyDuration, keyField, milliseconds, type TimeField } from '@flowact/time';
import { ofKinds, withEntries } from './relations.ts';

export type ClickUpTask = { readonly id: string } & Record<string, unknown>;

const HOUR = 3_600_000;

/**
 * A start or due date with its write-only time flag. Reads are always timed: task reads carry no flag, and a
 * date-only value is only an epoch at 04:00 in the zone of whoever set it, so it is not guessed. A date-only write is
 * 04:00 in `userZone` with the flag off; a timed write is the instant in the component zone with the flag on.
 */
function flagged(key: 'start_date' | 'due_date', userZone: string): TimeField<ClickUpTask> {
  const plain = keyField<ClickUpTask>(key, epochMs);
  const flag = `${key}_time`;
  return {
    read: plain.read,
    write(r, value, zone) {
      if (value === null) return plain.write(r, null, zone);
      if (!value.dateOnly) return { ...plain.write(r, value, zone), [flag]: true };
      const instant = toInstant((value.wall + 4 * HOUR) as WallTime, userZone) as number;
      return { ...r, [key]: typeof r[key] === 'number' ? instant : String(instant), [flag]: false };
    },
  };
}

export function clickupTaskFields(o: { readonly userZone: string }) {
  return {
    start: flagged('start_date', o.userZone),
    due: flagged('due_date', o.userZone),
    created: keyField<ClickUpTask>('date_created', epochMs),
    updated: keyField<ClickUpTask>('date_updated', epochMs),
    closed: keyField<ClickUpTask>('date_closed', epochMs),
    done: keyField<ClickUpTask>('date_done', epochMs),
    estimate: keyDuration<ClickUpTask>('time_estimate', milliseconds, 'elapsed'),
  };
}

const DECIMAL = /^-?\d+(?:\.\d+)?$/;
/** A decimal string as `units / 10^scale`, with `scale` its fraction digits. */
type Decimal = { readonly units: bigint; readonly scale: number };
const parse = (s: string): Decimal => {
  const [int = '', frac = ''] = s.split('.');
  return { units: BigInt(int + frac), scale: frac.length };
};
const unitsAt = (d: Decimal, scale: number): bigint => d.units * 10n ** BigInt(scale - d.scale);
const format = (units: bigint, scale: number): string => {
  const digits = (units < 0n ? -units : units).toString().padStart(scale + 1, '0');
  return (units < 0n ? '-' : '') + (scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}` : digits);
};
/** The integer step past `d` toward `dir`, as a value at `d`'s scale: 1000.0 gives 1001.0 up and 999.0 down. */
const step = (d: Decimal, dir: 1n | -1n): string => {
  const one = 10n ** BigInt(d.scale);
  let whole = d.units / one;
  if (whole * one !== d.units && d.units > 0n !== dir > 0n) whole -= dir;
  return format((whole + dir) * one, d.scale);
};
/** A rank strictly between `a` and `b`, at the finer of their scales, one digit finer when the midpoint needs it. */
const between = (a: string | null, b: string | null): string => {
  if (a === null && b === null) return '1.0';
  if (a === null) return step(parse(b as string), -1n);
  if (b === null) return step(parse(a), 1n);
  const [x, y] = [parse(a), parse(b)];
  const scale = Math.max(x.scale, y.scale);
  const sum = unitsAt(x, scale) + unitsAt(y, scale);
  return sum % 2n === 0n ? format(sum / 2n, scale) : format(sum * 5n, scale + 1);
};
const many = (a: string | null, b: string | null, n: number): string[] => {
  if (n <= 0) return [];
  const mid = between(a, b);
  return [...many(a, mid, n >> 1), mid, ...many(mid, b, n - (n >> 1) - 1)];
};

/**
 * Task `orderindex`, the list order: a decimal string such as "1000.0" (tasks.json), so its order is numeric, not by
 * characters. A move writes a decimal strictly between the neighbors, keeping their fraction digits ("1000.5" between
 * "1000.0" and "1001.0"); a re-keyed cell gets "1.0", "2.0", and so on.
 */
export const clickupTaskOrder = {
  read: (r: ClickUpTask): string | undefined => (typeof r.orderindex === 'string' ? r.orderindex : undefined),
  write: (r: ClickUpTask, orderindex: string): ClickUpTask => ({ ...r, orderindex }),
  order: {
    valid: (rank: string): boolean => DECIMAL.test(rank),
    compare(a: string, b: string): number {
      const [va, vb] = [DECIMAL.test(a), DECIMAL.test(b)];
      if (!va || !vb) return va !== vb ? (va ? -1 : 1) : a < b ? -1 : a > b ? 1 : 0;
      const [x, y] = [parse(a), parse(b)];
      const scale = Math.max(x.scale, y.scale);
      const d = unitsAt(x, scale) - unitsAt(y, scale);
      return d < 0n ? -1 : d > 0n ? 1 : 0;
    },
    between: many,
    even: (n: number): string[] => Array.from({ length: n }, (_, i) => `${i + 1}.0`),
  },
};

/** A user object as tasks carry it in `assignees`. */
export interface ClickUpUser {
  readonly id: number;
  readonly [k: string]: unknown;
}

const assigneesOf = (t: ClickUpTask) => (t.assignees as readonly ClickUpUser[] | undefined) ?? [];

/** The distinct assignees of `tasks`, first seen first: the resources. */
export function clickupUsers(tasks: readonly ClickUpTask[]): ClickUpUser[] {
  const byId = new Map<number, ClickUpUser>();
  for (const t of tasks) for (const u of assigneesOf(t)) if (!byId.has(u.id)) byId.set(u.id, u);
  return [...byId.values()];
}

/**
 * `assignees` as assignments, resource id the integer user `id`. ClickUp has no units, so they are not written. A write
 * puts user objects, the task's own where it already has that user, else from `users`; turning the change into the
 * server's `{ add, rem }` is the provider's job.
 */
export function clickupAssignees(users: readonly ClickUpUser[]): AssignmentField<ClickUpTask> {
  const byId = new Map(users.map((u) => [u.id, u]));
  return {
    read: (t) => assigneesOf(t).map((u) => ({ resource: u.id })),
    write(t, assignments) {
      const now = assigneesOf(t);
      if (now.length === assignments.length && now.every((u, i) => u.id === assignments[i]!.resource)) return t;
      const next = assignments.map(({ resource }) => {
        const user = now.find((u) => u.id === resource) ?? byId.get(resource as number);
        if (!user) throw new RangeError(`${t.id}: no ClickUp user ${String(resource)}`);
        return user;
      });
      return { ...t, assignees: next };
    },
  };
}

interface ClickUpDependency {
  readonly task_id: string;
  readonly depends_on: string;
}
interface ClickUpLink {
  readonly task_id: string;
  readonly link_id: string;
}
const DEPENDENCY = ['depends_on', 'dependency_of'];
const dependencyRelation = (t: ClickUpTask, d: ClickUpDependency): Relation => (d.task_id === t.id ? { source: d.depends_on, kind: 'depends_on' } : { source: d.task_id, kind: 'dependency_of' });
const linkRelation = (t: ClickUpTask, l: ClickUpLink): Relation => ({ source: l.task_id === t.id ? l.link_id : l.task_id, kind: 'linked_tasks' });

/**
 * `dependencies`, then `linked_tasks`, as relations. A dependency's `kind` is `depends_on` when this task waits on the
 * other and `dependency_of` when the other waits on it, the two keys of the add dependency body. A link's is
 * `linked_tasks`, and a link names the other task in whichever of `task_id` and `link_id` is not this task. A write
 * keeps each entry that stays as it was; a new relation without `kind` is a link, written as
 * the Add Task Link response shows the linking task's own entry: `task_id` this task, `link_id` the other.
 */
export const clickupRelations: RelationField<ClickUpTask> = {
  read(t) {
    const deps = ((t.dependencies as ClickUpDependency[] | undefined) ?? []).map((d) => dependencyRelation(t, d));
    return [...deps, ...((t.linked_tasks as ClickUpLink[] | undefined) ?? []).map((l) => linkRelation(t, l))];
  },
  write(t, relations) {
    const all = ofKinds(relations, [...DEPENDENCY, 'linked_tasks'], 'linked_tasks', t.id);
    const deps = withEntries(t, 'dependencies', (d: ClickUpDependency) => dependencyRelation(t, d), all.filter((r) => DEPENDENCY.includes(r.kind!)), ({ source, kind }) =>
      kind === 'depends_on' ? { task_id: t.id, depends_on: String(source) } : { task_id: String(source), depends_on: t.id },
    );
    return withEntries(deps, 'linked_tasks', (l: ClickUpLink) => linkRelation(t, l), all.filter((r) => r.kind === 'linked_tasks'), ({ source }) => ({ task_id: t.id, link_id: String(source) }));
  },
};

/** A `status_history` entry of the time in status endpoint: a status and when the task entered it (ms epoch string). */
export interface ClickUpStatusEntry {
  readonly status: string;
  readonly total_time: { readonly since: string };
  readonly [k: string]: unknown;
}

/**
 * The time in status entries of task `taskId` as `status` changes, one per entry, ordered by `since`. `after` is the entry
 * without `total_time`, the form a task holds in `status`; `before` is the previous entry's, absent on the first.
 */
export function clickupStatusChanges(taskId: string, history: readonly ClickUpStatusEntry[]): FieldChange[] {
  const entries = history.map(({ total_time, ...status }) => ({ at: Number(total_time.since) as Instant, status })).sort((a, b) => a.at - b.at);
  return entries.map(({ at, status }, i): FieldChange => ({ id: taskId, field: 'status', at, ...(i > 0 && { before: entries[i - 1]!.status }), after: status }));
}

/** A task webhook payload. A history item without a `before` key gave no old value. */
export interface ClickUpWebhook {
  readonly task_id: string;
  readonly history_items: readonly { readonly date: string; readonly field: string; readonly before?: unknown; readonly after: unknown }[];
}

/**
 * Task webhook history items as changes, oldest first: `field` is the item's `field` and `before` and `after` are taken as
 * sent, the form a task holds under that key (a status object, a ms epoch string). The `data.due_date_time` flag is not
 * kept, since task reads carry no time flag.
 */
export function clickupWebhookChanges(payloads: readonly ClickUpWebhook[]): FieldChange[] {
  return payloads
    .flatMap(({ task_id, history_items }) =>
      history_items.map((i): FieldChange => ({ id: task_id, field: i.field, at: Number(i.date) as Instant, ...('before' in i && { before: i.before }), after: i.after })),
    )
    .sort((a, b) => a.at - b.at);
}
