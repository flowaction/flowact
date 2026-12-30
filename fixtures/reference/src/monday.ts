// monday.com column times, people and dependency columns, the work schedule and activity logs (docs/06 reference
// contract/monday.md). Reference adapter. Columns read and write only the raw `value` JSON string, or `linked_item_ids` where `value` is
// always null; the typed fields (`date`, `time`, `from`, `text`, `persons_and_teams`, `linked_items`, ...) are left for
// the server to refill.
import type { FieldChange, RelationField } from '@flowact/data';
import { toInstant, toWall, wallFields, type Instant, type WallTime } from '@flowact/recurrence';
import { WorkCalendar, type AssignmentField, type DayHours } from '@flowact/scheduling';
import { isoDate, isoDateTime, type DurationField, type TimeField, type TimeValue } from '@flowact/time';
import { withEntries } from './relations.ts';

export interface MondayColumn {
  readonly id: string;
  readonly type: string;
  readonly value: string | null;
  readonly [k: string]: unknown;
}

export interface MondayItem {
  readonly id: string;
  readonly column_values: readonly MondayColumn[];
}

type Part = 'date' | 'from' | 'to' | 'weekStart' | 'weekEnd' | 'hour' | 'created';
type Json = Record<string, any>;

const HOUR = 3_600_000;
const MINUTE = 60_000;
const pad = (n: number) => String(n).padStart(2, '0');
const noTime = (t: unknown) => t === undefined || t === null || t === '';

/** How one part reads from the decoded value and writes back into a copy of it; `write` undefined means read-only. */
interface Codec {
  read(v: Json, zone: string): TimeValue | null | undefined;
  write?(v: Json, value: TimeValue, zone: string): Json;
}

const dateKey = (key: string, inner?: string): Codec => ({
  read: (v) => isoDate.parse((inner ? v[inner]?.[key] : v[key]) ?? null, 'UTC'),
  write: (v, value) => {
    const text = isoDate.format(value, 'UTC', undefined);
    return inner ? { ...v, [inner]: { ...v[inner], [key]: text } } : { ...v, [key]: text };
  },
});

const CODECS: Record<Part, Codec> = {
  // Date column: `date` plus an optional UTC `time`. No time (absent, null or '') is date-only.
  date: {
    read(v, zone) {
      if (noTime(v.time)) return isoDate.parse(v.date ?? null, 'UTC');
      const utc = isoDateTime.parse(`${v.date}T${v.time}Z`, 'UTC');
      return utc ? { wall: toWall(utc.wall as number as Instant, zone), dateOnly: false } : utc;
    },
    write(v, value, zone) {
      if (value.dateOnly) {
        const { time, ...rest } = v;
        const out: Json = { ...v, date: isoDate.format(value, 'UTC', undefined) };
        // Keep a date-only time form as it was; a timed value that becomes date-only drops `time`.
        return noTime(time) ? out : { ...rest, date: out.date };
      }
      const f = wallFields(toInstant(value.wall, zone) as number as WallTime);
      return { ...v, date: `${f.year}-${pad(f.month)}-${pad(f.day)}`, time: `${pad(f.hour)}:${pad(f.minute)}:${pad(f.second)}` };
    },
  },
  from: dateKey('from'),
  to: dateKey('to'),
  weekStart: dateKey('startDate', 'week'),
  weekEnd: dateKey('endDate', 'week'),
  // Hour column: a floating time of day on 1970-01-01.
  hour: {
    read: (v) => (Number.isInteger(v.hour) && Number.isInteger(v.minute) ? { wall: (v.hour * HOUR + v.minute * MINUTE) as WallTime, dateOnly: false } : undefined),
    write: (v, value) => {
      const f = wallFields(value.wall);
      return { ...v, hour: f.hour, minute: f.minute };
    },
  },
  created: { read: (v, zone) => isoDateTime.parse(v.created_at ?? null, zone) },
};

/** The index of column `id` in `r` (-1 when missing) and its decoded raw `value`. */
function decode(r: MondayItem, id: string) {
  const i = r.column_values.findIndex((c) => c.id === id);
  const raw = i < 0 ? null : r.column_values[i]!.value;
  return { i, v: raw === null ? null : (JSON.parse(raw) as Json) };
}

/** A copy of `r` with the raw `value` of the column at `i` replaced, or `r` itself when that changes nothing. */
function withValue<R extends MondayItem>(r: R, i: number, v: Json | null): R {
  const value = v === null ? null : JSON.stringify(v);
  if (r.column_values[i]!.value === value) return r;
  return { ...r, column_values: r.column_values.map((c, k) => (k === i ? { ...c, value } : c)) };
}

/** One time in the column `id` of an item. A missing column or a null `value` reads `null`. */
export function mondayColumn<R extends MondayItem>(id: string, part: Part): TimeField<R> {
  const codec = CODECS[part];
  return {
    read(r, zone) {
      const { v } = decode(r, id);
      return v === null ? null : codec.read(v, zone);
    },
    write(r, value, zone) {
      const { i, v } = decode(r, id);
      if (!codec.write || i < 0) return r;
      return withValue(r, i, value === null ? null : codec.write(v ?? {}, value, zone));
    },
  };
}

interface PersonOrTeam {
  readonly id: number;
  readonly kind: 'person' | 'team';
}

/**
 * The people column `id` as assignments. Person and team ids are separate spaces, so a resource id is `kind:id`, as in
 * `person:61001`. monday has no units, so they are not written. A write changes only `personsAndTeams` in the raw
 * `value` and writes `null` for none; the typed `persons_and_teams` and `text` are left for the server to refill.
 */
export function mondayPeople<R extends MondayItem>(id: string): AssignmentField<R> {
  return {
    read(r) {
      const { v } = decode(r, id);
      return ((v?.personsAndTeams as PersonOrTeam[] | undefined) ?? []).map((p) => ({ resource: `${p.kind}:${p.id}` }));
    },
    write(r, assignments) {
      const { i, v } = decode(r, id);
      if (i < 0) return r;
      if (assignments.length === 0) return withValue(r, i, null);
      const personsAndTeams = assignments.map(({ resource }): PersonOrTeam => {
        const m = /^(person|team):(\d+)$/.exec(String(resource));
        if (!m) throw new RangeError(`${r.id}: not a monday person or team id: ${String(resource)}`);
        return { id: Number(m[2]), kind: m[1] as PersonOrTeam['kind'] };
      });
      return withValue(r, i, { ...v, personsAndTeams });
    },
  };
}

interface ScheduleDay {
  readonly week_day: string;
  readonly is_active: boolean;
  readonly start_time: string | null;
  readonly end_time: string | null;
}

/** The `data` of the availability query: work schedules and time offs. */
export interface MondayAvailability {
  readonly work_schedules: { readonly work_schedules: readonly { readonly is_default: boolean; readonly days: readonly ScheduleDay[] }[] };
  readonly time_offs: { readonly time_offs: readonly { readonly is_default: boolean; readonly entries: readonly { readonly start: string; readonly end: string }[] }[] };
}

const WEEK_DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const DAY = 86_400_000;
const minuteOfDay = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h! * 60 + m!;
};

/**
 * The default work schedule as a `WorkCalendar`: each active day from `start_time` to `end_time`, and every day of
 * each default time off entry, `end` included, off. Which schedule a user or team has is not in the contract, so the
 * default one stands for every resource.
 */
export function mondayCalendar(data: MondayAvailability): WorkCalendar {
  const schedule = data.work_schedules.work_schedules.find((s) => s.is_default);
  if (!schedule) throw new RangeError('monday availability has no default work schedule');
  const week = WEEK_DAYS.map((name): DayHours => {
    const d = schedule.days.find((x) => x.week_day === name);
    return d?.is_active && d.start_time && d.end_time ? [[minuteOfDay(d.start_time), minuteOfDay(d.end_time)]] : [];
  });
  const off = new Set<number>();
  for (const t of data.time_offs.time_offs) {
    if (!t.is_default) continue;
    for (const e of t.entries) for (let d = Date.parse(e.start) / DAY; d <= Date.parse(e.end) / DAY; d++) off.add(d);
  }
  return new WorkCalendar({ week, exceptions: [...off].map((d) => [d, []] as const) });
}

/** The time tracking column's typed `duration` (seconds) as elapsed minutes. Read-only: the API writes it by timer. */
export const mondayTracked: DurationField<MondayItem> = {
  basis: 'elapsed',
  read(r) {
    const c = r.column_values.find((x) => x.type === 'time_tracking');
    return c === undefined || typeof c.duration !== 'number' ? null : c.duration / 60;
  },
  write: (r) => r,
};

/**
 * The dependency column `id` as relations, one per `linked_item_ids` entry: the items this item waits on. No `kind`,
 * since the column has one meaning. A write sets `linked_item_ids`; a relation with a kind, or any relation on an item
 * without the column (a subitem), is a RangeError.
 */
export function mondayDependency<R extends MondayItem>(id: string): RelationField<R> {
  return {
    read: (r) => ((r.column_values.find((c) => c.id === id)?.linked_item_ids as string[] | undefined) ?? []).map((source) => ({ source })),
    write(r, relations) {
      const i = r.column_values.findIndex((c) => c.id === id);
      if (relations.some((x) => x.kind !== undefined)) throw new RangeError(`${r.id}: a dependency has no kind`);
      if (i < 0) {
        if (relations.length) throw new RangeError(`${r.id}: no column ${id}`);
        return r;
      }
      const column = withEntries(r.column_values[i]!, 'linked_item_ids', (source: string) => ({ source }), relations, ({ source }) => String(source));
      return column === r.column_values[i] ? r : { ...r, column_values: r.column_values.map((c, k) => (k === i ? column : c)) };
    },
  };
}

/**
 * A board activity log entry. `data` is a JSON string; on an `update_column_value` event it holds `column_id`,
 * `pulse_id`, `value`, `previous_value` and `textual_value`, and a subitem event adds `parent_board_id` and
 * `parent_item_id`.
 */
export interface MondayActivityLog {
  readonly event: string;
  readonly data: string;
  readonly created_at: string;
  readonly [k: string]: unknown;
}

/** The `data` of an `update_column_value` entry. `value` and `previous_value` are the column's own value, decoded. */
interface ColumnEvent {
  readonly column_id?: unknown;
  readonly pulse_id?: unknown;
  readonly value?: unknown;
  readonly previous_value?: unknown;
}

/** `created_at` counts 100 ns units since the epoch, so its digits without the last four are the milliseconds. */
const logInstant = (created_at: string): Instant | undefined => (/^\d{5,}$/.test(created_at) ? (Number(created_at.slice(0, -4)) as Instant) : undefined);

/** One entry as a change, or undefined when it is not a readable column change. */
function columnChange(log: MondayActivityLog): FieldChange | undefined {
  if (log.event !== 'update_column_value') return undefined;
  const at = logInstant(log.created_at);
  if (at === undefined) return undefined;
  let data: unknown;
  try {
    data = JSON.parse(log.data);
  } catch {
    return undefined;
  }
  if (typeof data !== 'object' || data === null) return undefined;
  const { column_id: field, pulse_id: id } = data as ColumnEvent;
  if (typeof field !== 'string' || (typeof id !== 'string' && typeof id !== 'number') || !('value' in data)) return undefined;
  const { value, previous_value } = data as ColumnEvent;
  return { id: String(id), field, at, ...('previous_value' in data && { before: previous_value }), after: value };
}

/**
 * Activity log entries as changes, oldest first. An `update_column_value` entry names the item (`pulse_id`), the column
 * (`column_id`) and both values, so it becomes one change whose `before` and `after` are the column's own value, passed
 * through: each column type has its own form and the adapter does not read into it. An entry of another event, or one
 * whose `data` lacks a key a change needs, is in `unread`. `textual_value` is the display text, not a value, so it is
 * dropped; so is who made the change.
 */
export function mondayChanges(logs: readonly MondayActivityLog[]): { readonly changes: FieldChange[]; readonly unread: MondayActivityLog[] } {
  const changes: FieldChange[] = [];
  const unread: MondayActivityLog[] = [];
  for (const log of logs) {
    const change = columnChange(log);
    if (change) changes.push(change);
    else unread.push(log);
  }
  return { changes: changes.sort((a, b) => a.at - b.at), unread };
}
