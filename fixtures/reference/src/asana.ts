// Asana task times, assignee, dependencies and stories. Reference adapter.
import { sameValue, type FieldChange, type RelationField } from '@flowact/data';
import type { AssignmentField } from '@flowact/scheduling';
import { toInstant, type Instant } from '@flowact/recurrence';
import { isoDate, isoDateTime, keyField, type DurationField, type TimeField } from '@flowact/time';
import { changedPaths } from './diff.ts';
import { ofKinds, withEntries } from './relations.ts';

export type AsanaTask = { readonly gid: string } & Record<string, unknown>;

/**
 * A date-only key and a timed key that hold one time between them (`due_on` and `due_at`). The timed key wins when both
 * have a value. A value is written into the key of its kind. The other key is set to `null` only when the value it held
 * was the one read, so an edit that keeps the kind touches one key. A timed key that held no value gets Asana's UTC
 * notation with milliseconds.
 */
function pair(day: 'start_on' | 'due_on', at: 'start_at' | 'due_at'): TimeField<AsanaTask> {
  const dayField = keyField<AsanaTask>(day, isoDate);
  const atField = keyField<AsanaTask>(at, isoDateTime);
  const set = (v: unknown) => v !== null && v !== undefined;
  return {
    read: (r, zone) => (set(r[at]) ? atField.read(r, zone) : dayField.read(r, zone)),
    write(r, value, zone) {
      if (value === null) return atField.write(dayField.write(r, null, zone), null, zone);
      const [own, other] = value.dateOnly ? [day, at] : [at, day];
      const raw = value.dateOnly
        ? isoDate.format(value, zone, undefined)
        : typeof r[at] === 'string'
          ? isoDateTime.format(value, zone, r[at] as string)
          : new Date(toInstant(value.wall, zone) as number).toISOString();
      const switching = value.dateOnly ? set(r[at]) : !set(r[at]) && set(r[day]);
      return switching ? { ...r, [own]: raw, [other]: null } : { ...r, [own]: raw };
    },
  };
}

/** Sum of the task's time tracking entries in minutes. Read-only: entries are written through their own endpoint. */
const actual: DurationField<AsanaTask> = {
  basis: 'elapsed',
  read: ({ actual_time_minutes: v }) => (v === null || v === undefined ? null : typeof v === 'number' ? v : undefined),
  write: (r) => r,
};

export const asanaTaskFields = {
  start: pair('start_on', 'start_at'),
  due: pair('due_on', 'due_at'),
  created: keyField<AsanaTask>('created_at', isoDateTime),
  modified: keyField<AsanaTask>('modified_at', isoDateTime),
  completed: keyField<AsanaTask>('completed_at', isoDateTime),
  actual,
};

/**
 * A `date` custom field's `date_value` (`date`, plus `date_time` when a time was picked), found by the field's gid.
 * Read-only: a write sends one date or date-time string, and the docs do not say which zone's day `date` holds after
 * a time is written.
 */
export function asanaCustomDate(gid: string): TimeField<AsanaTask> {
  return {
    read(r, zone) {
      const fields = r.custom_fields as readonly { gid: string; date_value?: { date: string; date_time: string | null } | null }[] | undefined;
      const v = fields?.find((c) => c.gid === gid)?.date_value;
      if (v === undefined || v === null) return null;
      return v.date_time === null ? isoDate.parse(v.date, zone) : isoDateTime.parse(v.date_time, zone);
    },
    write: (r) => r,
  };
}

/**
 * The `PUT /tasks/{task_gid}` body for an edit from `before` to `after`: the top-level keys that changed. Asana requires
 * a due key in the same request when `start_on` or `start_at` is set or unset, so the due key holding a value is added.
 * The two keys of one pair "should not be used together", so an edit that changed both sends one of them:
 * - to timed, the timed key alone. A date key Asana keeps does not change the value, since the timed key wins on read.
 * - to date only, the date key alone. Asana answered that the date key wins and drops the time (2021-12).
 * - cleared, the timed key as `null` alone. Sending `null` clears the key it names (2020-09); the date key alone would
 *   leave the timed key, which wins on read. Whether Asana empties the date key too is not documented.
 * A body the createtask reference forbids is refused instead of sent: `start_at` without `due_at`, or `start_on`
 * without a due key. This covers a start edit while due is empty and a timed start beside a date-only due.
 */
export function asanaTaskUpdate(before: AsanaTask, after: AsanaTask): { data: Record<string, unknown> } | { refused: string } {
  const set = (v: unknown) => v !== null && v !== undefined;
  const keys = new Set(changedPaths(before, after).map((p) => p.split('.')[0]!));
  if ((keys.has('start_on') || keys.has('start_at')) && !keys.has('due_on') && !keys.has('due_at')) {
    const due = set(after.due_at) ? 'due_at' : 'due_on';
    if (set(after[due])) keys.add(due);
  }
  for (const [day, at] of [['start_on', 'start_at'], ['due_on', 'due_at']] as const) {
    if (keys.has(day) && keys.has(at)) keys.delete(set(after[day]) ? at : day);
  }
  if (keys.has('start_at') && !keys.has('due_at')) return { refused: 'start_at without due_at' };
  if (keys.has('start_on') && !keys.has('due_on') && !keys.has('due_at')) return { refused: 'start_on without due_on or due_at' };
  return { data: Object.fromEntries([...keys].map((k) => [k, after[k]])) };
}

const SIDES = ['dependencies', 'dependents'] as const;

/**
 * `dependencies` (the tasks this one waits on), then `dependents` (the tasks waiting on it), as relations whose `kind`
 * is that key. A write keeps each `{ gid }` entry that stays as it was; a new relation without `kind` is a dependency.
 * Asana changes them through `addDependencies` and `addDependents`, not the task body.
 */
export const asanaRelations: RelationField<AsanaTask> = {
  read: (t) => SIDES.flatMap((kind) => ((t[kind] as { gid: string }[] | undefined) ?? []).map((d) => ({ source: d.gid, kind }))),
  write(t, relations) {
    const all = ofKinds(relations, SIDES, 'dependencies', t.gid);
    return SIDES.reduce(
      (r, kind) => withEntries(r, kind, (d: { gid: string }) => ({ source: d.gid, kind }), all.filter((x) => x.kind === kind), ({ source }) => ({ gid: String(source) })),
      t,
    );
  },
};

/** A user compact as tasks carry it in `assignee`. */
export interface AsanaUser {
  readonly gid: string;
  readonly [k: string]: unknown;
}

/** The distinct assignees of `tasks`, first seen first. The contract has no user list, so these are the resources. */
export function asanaUsers(tasks: readonly AsanaTask[]): AsanaUser[] {
  const byId = new Map<string, AsanaUser>();
  for (const t of tasks) {
    const u = t.assignee as AsanaUser | null | undefined;
    if (u && !byId.has(u.gid)) byId.set(u.gid, u);
  }
  return [...byId.values()];
}

/**
 * `assignee` as assignments, resource id the user `gid`. Asana holds one assignee and no units, so `max` is 1 and units
 * are not written. A write puts the user compact from `users` (or the one already there) and `null` for none; sending
 * the gid the update body takes is the provider's job.
 */
export function asanaAssignee(users: readonly AsanaUser[]): AssignmentField<AsanaTask> & { readonly max: 1 } {
  const byId = new Map(users.map((u) => [u.gid, u]));
  return {
    max: 1,
    read(t) {
      const u = t.assignee as AsanaUser | null | undefined;
      return u ? [{ resource: u.gid }] : [];
    },
    write(t, assignments) {
      if (assignments.length > 1) throw new RangeError(`${t.gid}: Asana holds one assignee, got ${assignments.length}`);
      const id = assignments[0]?.resource;
      const now = t.assignee as AsanaUser | null | undefined;
      if (id === undefined) return now == null ? t : { ...t, assignee: null };
      if (now?.gid === id) return t;
      const user = byId.get(id as string);
      if (!user) throw new RangeError(`${t.gid}: no Asana user ${String(id)}`);
      return { ...t, assignee: user };
    },
  };
}

/** A task story. `resource_subtype` names what changed and which `old_` and `new_` pair holds it. */
export interface AsanaStory {
  readonly gid: string;
  readonly created_at: string;
  readonly resource_subtype: string;
  readonly [k: string]: unknown;
}

const DATE_KEYS = ['start_on', 'due_on', 'due_at'] as const;

/** Whether `o` is an object holding every one of `keys`. `null` is a value; a key left out of `opt_fields` is absent. */
const holds = (o: unknown, keys: readonly string[]): o is Record<string, unknown> =>
  typeof o === 'object' && o !== null && keys.every((k) => (o as Record<string, unknown>)[k] !== undefined);

/**
 * Per story subtype read, the task keys it holds with their old and new values, or `undefined` when the story lacks a
 * field the pairs need. A custom field's key is its gid.
 */
const STORY_PAIRS = new Map<string, (s: AsanaStory) => [field: string, before: unknown, after: unknown][] | undefined>([
  ['due_date_changed', ({ old_dates: o, new_dates: n }) => (holds(o, DATE_KEYS) && holds(n, DATE_KEYS) ? DATE_KEYS.map((k) => [k, o[k], n[k]]) : undefined)],
  ['enum_custom_field_changed', (s) => (holds(s, ['old_enum_value', 'new_enum_value']) && holds(s.custom_field, ['gid']) ? [[String(s.custom_field.gid), s.old_enum_value, s.new_enum_value]] : undefined)],
  ['name_changed', (s) => (holds(s, ['old_name', 'new_name']) ? [['name', s.old_name, s.new_name]] : undefined)],
]);

/**
 * The stories of task `taskGid` as changes, oldest first. `field` is the key the task holds the value under (`start_on`,
 * `due_on`, `due_at`, `name`, or a custom field's gid, whose value is its `enum_value`), so a field's last `after` equals
 * the task's value. One `due_date_changed` story holds all three date keys; a key whose value stayed gives no change.
 * Stories of other subtypes, comments included, are in `unread`, and so is a story fetched without the `opt_fields`
 * its subtype's pair needs.
 */
export function asanaChanges(taskGid: string, stories: readonly AsanaStory[]): { readonly changes: FieldChange[]; readonly unread: AsanaStory[] } {
  const changes: FieldChange[] = [];
  const unread: AsanaStory[] = [];
  for (const s of stories) {
    const pairs = STORY_PAIRS.get(s.resource_subtype)?.(s);
    if (!pairs) {
      unread.push(s);
      continue;
    }
    const at = Date.parse(s.created_at) as Instant;
    for (const [field, before, after] of pairs) if (!sameValue(before, after)) changes.push({ id: taskGid, field, at, before, after });
  }
  return { changes: changes.sort((a, b) => a.at - b.at), unread };
}
