import type { TimeField, TimeValue, WallTime } from '@flowact/time';
import { escapeText, icsFields } from './fields.ts';
import type { IcsRecord } from './read.ts';

/**
 * Where a task keeps its times and title: the Gantt's own field map fits. `start` and `end` are a key holding a
 * `Minute` (the wall clock minute in `zone`) or a `TimeField`; a date-only end is the task's last day. `duration` is a
 * key or a field holding work minutes, read only with `IcsTaskOptions.calendar` and only when `end` reads nothing.
 * `name` is a key or an accessor. Other fields are not read.
 */
export interface IcsTaskFields<R> {
  readonly start: keyof R | TimeField<R>;
  readonly end?: keyof R | TimeField<R>;
  readonly duration?: keyof R | { read(record: R): number | null | undefined };
  readonly name?: keyof R | { read(record: R): string | undefined };
}

/** A work calendar, as the Gantt's `WorkCalendar`: `add(start, work)` is the end of `work` working minutes from `start`, wall clock minutes in `zone`. */
export interface IcsWorkCalendar {
  add(start: number, work: number): number;
}

export interface IcsTaskOptions<R> {
  /** The UID of a task. Derive it from the task id so a calendar app updates the event on the next import. */
  uid(task: R): string;
  /** The zone the Gantt reads times in. Default: the runtime's zone, as the Gantt. */
  readonly zone?: string;
  /** DTSTAMP, in epoch ms. Default: now. */
  readonly stamp?: number;
  /**
   * The calendar the Gantt places a task's duration on, or the task's own one. With it, a task with a start and a
   * duration but no end gets the end the Gantt draws.
   */
  readonly calendar?: IcsWorkCalendar | ((task: R) => IcsWorkCalendar);
}

const MINUTE = 60_000;
const DAY = 86_400_000;

function timeOf<R>(task: R, field: keyof R | TimeField<R> | undefined, zone: string): TimeValue | null {
  if (field === undefined) return null;
  if (typeof field === 'object') return field.read(task, zone) ?? null;
  const m = task[field] as number | null | undefined;
  return m == null ? null : { wall: (m * MINUTE) as WallTime, dateOnly: false };
}

/**
 * The end of a task with a start and work minutes but no end: where `calendar` places that work, as the Gantt draws it.
 * After a date start it is the last day, the day of the minute before, as a date-only end is inclusive; no work is that day.
 */
function endOf<R>(task: R, start: TimeValue, fields: IcsTaskFields<R>, options: IcsTaskOptions<R>): TimeValue | null {
  const { duration } = fields;
  const work = duration === undefined ? undefined : typeof duration === 'object' ? duration.read(task) : (task[duration] as number | null | undefined);
  const cal = typeof options.calendar === 'function' ? options.calendar(task) : options.calendar;
  if (work == null || !cal) return null;
  const end = cal.add(Math.floor(start.wall / MINUTE), work) * MINUTE;
  return start.dateOnly ? { wall: (Math.floor(Math.max(end - MINUTE, start.wall) / DAY) * DAY) as WallTime, dateOnly: true } : { wall: end as WallTime, dateOnly: false };
}

/**
 * New VEVENT records for `tasks`, for `writeIcs`. Every dated task is a VEVENT; one with neither a start nor an end is
 * left out. Outlook and Google show no VTODO (MS-STANOICAL To-do Component), so a task with only a deadline is an
 * event at that deadline: its DTSTART is the deadline, as a VEVENT needs one (RFC 5545 3.6.1). A time is UTC and a
 * date is VALUE=DATE, so no VTIMEZONE is needed; a date end is written as the day after, the exclusive DTEND. A timed
 * task that has no end of its own, or ends at its start as a milestone does, gets DURATION:PT0S, since Outlook makes a
 * timed event with neither an end nor a duration an hour long and DTEND must come after DTSTART (3.8.2.2). A date
 * start with no end stays that one day. Read back with `icsFields` in `zone`, each record gives the task's start and
 * end to the second, the start of a deadline-only task and the end of a timed start-only task being that same moment.
 * Throws RangeError for a task whose start and end are not both dates or both times. A task with no end but a duration
 * ends where `options.calendar` places it (`endOf`). `writeIcs` throws RangeError for the whole export when one task
 * ends before it starts, two tasks share a UID, or a UID holds CR or LF.
 */
export function icsTasks<R>(tasks: Iterable<R>, fields: IcsTaskFields<R>, options: IcsTaskOptions<R>): IcsRecord[] {
  const zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const stamp = `DTSTAMP:${new Date(options.stamp ?? Date.now()).toISOString().replace(/[-:]|\.\d+/g, '')}`;
  const out: IcsRecord[] = [];
  for (const task of tasks) {
    const from = timeOf(task, fields.start, zone);
    const end = timeOf(task, fields.end, zone) ?? (from && endOf(task, from, fields, options));
    const start = from ?? end;
    if (!start) continue;
    const uid = options.uid(task);
    const name = fields.name === undefined ? undefined : typeof fields.name === 'object' ? fields.name.read(task) : task[fields.name];
    let c: IcsRecord = { id: uid, name: 'VEVENT', properties: [`UID:${uid}`, stamp, ...(name == null ? [] : [`SUMMARY:${escapeText(String(name))}`])], components: [] };
    c = icsFields.start.write(c, start, zone);
    if (!start.dateOnly && (!end || (!end.dateOnly && end.wall === start.wall))) c = { ...c, properties: [...c.properties, 'DURATION:PT0S'] };
    else if (end) c = icsFields.end.write(c, end, zone);
    out.push(c);
  }
  return out;
}
