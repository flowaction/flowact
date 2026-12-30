import { asMinute, readField, taskTimes, type DayHours, type Predecessor, type TaskDurationUnit, type TaskFieldMap, type WorkCalendar } from '@flowact/scheduling';
import type { WallTime } from '@flowact/time';
import { workingTimes } from './calendars.ts';
import { mspdiFields, put } from './fields.ts';
import { elapsedFormat, readMspdi, type MspdiFile, type MspdiTask } from './read.ts';
import { writeTime } from './time.ts';
import { escapeXml, mspdiName, writeMspdi } from './write.ts';

/**
 * Where a task keeps its schedule: the Gantt's own field map fits. `start`, `end`, `duration`, `durationUnit`, `kind`,
 * `parent`, `constraint` and `predecessors` are read as the Gantt reads them; `name` and `progress` (0 to 1) are a key
 * or an accessor. `calendar`, `assignments` and `segments` are not read: the new file has one calendar and no
 * resources.
 */
export type MspdiTaskFields<R> = TaskFieldMap<R> & {
  readonly name?: keyof R | { read(task: R): string | undefined };
  readonly progress?: keyof R | { read(task: R): number | undefined };
};

export interface MspdiTaskOptions<R> {
  /** The store id of a task: what `parent` and a predecessor's `source` name. */
  id(task: R): Predecessor['source'];
  /** The zone the Gantt reads times in, written as the file's wall clocks. Default: the runtime's zone, as the Gantt. */
  readonly zone?: string;
  /**
   * The Gantt's `calendar`, written as the project calendar: week days, exception days with their names, and ranged
   * weeks as `WorkWeek`s. Without it every day works 00:00 to 24:00, as a file with no calendar reads.
   */
  readonly calendar?: WorkCalendar;
  /**
   * How the file holds the dates it was given, in Microsoft Project.
   *
   * `'manual'`, the default, writes `SaveVersion` 14 and makes every leaf task manually scheduled: `Manual` 1 with
   * `ManualStart`, `ManualFinish` and `ManualDuration`. Project then leaves the dates exactly as written and does no
   * scheduling of its own, which is what an export of a plan already worked out wants. Summary tasks stay `Manual` 0
   * and roll up, as Project writes them.
   *
   * `'scheduled'` writes `SaveVersion` 12 and no `Manual` element. Project schedules the tasks, and each one that has
   * a start and no constraint of its own gets a start-no-earlier-than constraint on that start to keep it from
   * sliding to the front. Project may still put a task later than the file says, because a link or a calendar it
   * reads differently wins over the constraint. Use it when the file is meant to go on being scheduled in Project.
   */
  readonly dates?: 'manual' | 'scheduled';
}

const MINUTE = 60_000;
const DAY = 86_400_000;
const ALL_DAY: DayHours = [[0, 1440]];

const valueOf = <R, V>(task: R, field: keyof R | { read(task: R): V | undefined } | undefined): V | undefined =>
  field === undefined ? undefined : typeof field === 'object' ? field.read(task) : (task[field] as V | undefined);

const block = (name: string, body: readonly string[]) => [`<${name}>`, ...body.map((l) => `  ${l}`), `</${name}>`];
/** The `DayWorking` and `WorkingTimes` of a `WeekDay` or `Exception`. An end at 24:00 is written 00:00:00. */
function hoursLines(hours: DayHours): string[] {
  const times = workingTimes(hours);
  return [
    `<DayWorking>${times.length ? 1 : 0}</DayWorking>`,
    ...(times.length ? block('WorkingTimes', times.flatMap(([from, to]) => block('WorkingTime', [`<FromTime>${from}</FromTime>`, `<ToTime>${to}</ToTime>`]))) : []),
  ];
}
const nameLines = (name: string | undefined) => (name === undefined ? [] : [`<Name>${escapeXml(mspdiName(name))}</Name>`]);
const period = (from: number, to: number) => {
  const date = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
  return block('TimePeriod', [`<FromDate>${date(from)}T00:00:00</FromDate>`, `<ToDate>${date(to)}T23:59:00</ToDate>`]);
};

/**
 * The base calendar UID 1 from `calendar`: its week days Sunday first, each exception day as a one-day `Exception`
 * and each ranged week as a `WorkWeek` with every week day written out, names kept. Without `calendar`, seven all-day
 * week days.
 */
function calendarLines(calendar: WorkCalendar | undefined): string[] {
  const spec = calendar?.spec;
  // Every one of the 1,177 calendars in the public sample files has a Name; Standard is what Project calls this one.
  const body = ['<UID>1</UID>', '<Name>Standard</Name>', '<IsBaseCalendar>1</IsBaseCalendar>', '<BaseCalendarUID>-1</BaseCalendarUID>'];
  const week = spec?.week ?? Array<DayHours>(7).fill(ALL_DAY);
  body.push(...block('WeekDays', week.flatMap((hours, i) => block('WeekDay', [`<DayType>${i + 1}</DayType>`, ...hoursLines(hours)]))));
  const names = new Map(spec?.exceptionNames);
  const exceptions = [...(spec?.exceptions ?? [])].flatMap(([day, hours]) =>
    block('Exception', [...period(day, day), '<Occurrences>1</Occurrences>', ...nameLines(names.get(day)), '<Type>1</Type>', ...hoursLines(hours)]),
  );
  if (exceptions.length) body.push(...block('Exceptions', exceptions));
  const weeks = [...(spec?.weeks ?? [])].flatMap((r) =>
    block('WorkWeek', [...period(r.from, r.to - 1), ...nameLines(r.name), ...r.week.flatMap((hours, i) => block('WeekDay', [`<DayType>${i + 1}</DayType>`, ...hoursLines(hours)]))]),
  );
  if (weeks.length) body.push(...block('WorkWeeks', weeks));
  return block('Calendar', body);
}

const dayMinutes = (hours: DayHours) => hours.reduce((sum, [from, to]) => sum + (to - from), 0);

/**
 * What Project reads one day as, for a length it shows in days: the commonest working day of the week, and of two
 * equally common the longer. 480 without a working day, which is Project's own default. A 24-hour calendar gives
 * 1440, without which a one-day task in such a file reads as three.
 */
function minutesPerDay(week: readonly DayHours[]): number {
  const count = new Map<number, number>();
  for (const hours of week) {
    const length = dayMinutes(hours);
    if (length > 0) count.set(length, (count.get(length) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 480;
}

/**
 * A new MSPDI file holding `tasks`, for `writeMspdi(file)`: `SaveVersion` 14 (12 with `dates: 'scheduled'`),
 * `CurrencyCode` USD, the project settings that say where the dates sit (`ScheduleFromStart` 1, `StartDate` and
 * `FinishDate` at the task bounds, `MinutesPerDay` and `MinutesPerWeek` from the calendar), the base
 * calendar UID 1 from `calendar`, and below the level 0 project summary task UID 0 the tasks in outline order (a task,
 * then its children in `tasks` order) with `UID` 1, 2, ... in `tasks` order. `Start` and `Finish` are the minutes the
 * Gantt draws as wall clocks in `zone`, one a DST change skips included: a date-only start is that day's midnight, a
 * date-only end the next midnight. `Duration` is in work minutes (`DurationFormat` 7). Read back with
 * `mspdiFields(file, { zone })`, each task gives the same start, end, duration, kind and links, except that a skipped
 * wall clock reads as the instant it names; a root task's parent is `'0'`. A parent or link source not among `tasks` is
 * left out. With no tasks the file has no `Tasks`. Throws RangeError for two tasks with one id, a cycle of parents, a
 * calendar day with more than five working ranges (touching ranges count as one), or a value `writeMspdi` or the field
 * accessors refuse.
 */
export function mspdiTasks<R>(tasks: Iterable<R>, fields: MspdiTaskFields<NoInfer<R>>, options: MspdiTaskOptions<NoInfer<R>>): MspdiFile {
  const zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const list = [...tasks];
  const manual = (options.dates ?? 'manual') === 'manual';
  // Segments need a work calendar to tidy: the task's start and end fields are its span.
  const { segments, ...spans } = fields;
  const times = taskTimes(spans, zone);
  const wall = (minute: number) => ({ wall: (minute * MINUTE) as WallTime, dateOnly: false });
  // Project puts a file without a StartDate at today's date, which moves every task that nothing holds in place.
  const bound = (element: string, of: (r: R) => number | undefined, pick: (a: number, b: number) => number) => {
    const all = list.map(of).filter((m) => m !== undefined);
    return all.length ? [`<${element}>${writeTime(wall(all.reduce((a, b) => pick(a, b))), zone)}</${element}>`] : [];
  };
  const dates = [...bound('StartDate', times.start, Math.min), ...bound('FinishDate', times.end, Math.max)];
  const week = options.calendar?.spec.week ?? Array<DayHours>(7).fill(ALL_DAY);
  const head = [
    `<SaveVersion>${manual ? 14 : 12}</SaveVersion>`,
    '<ScheduleFromStart>1</ScheduleFromStart>',
    ...dates,
    '<CurrencyCode>USD</CurrencyCode>',
    '<CalendarUID>1</CalendarUID>',
    `<MinutesPerDay>${minutesPerDay(week)}</MinutesPerDay>`,
    `<MinutesPerWeek>${week.reduce((sum, hours) => sum + dayMinutes(hours), 0) || 2400}</MinutesPerWeek>`,
    ...block('Calendars', calendarLines(options.calendar)),
  ];
  const summary = block('Task', ['<UID>0</UID>', '<ID>0</ID>', '<OutlineNumber>0</OutlineNumber>', '<OutlineLevel>0</OutlineLevel>', '<Summary>1</Summary>']);
  const body = [...head, ...(list.length ? block('Tasks', summary) : [])].map((l) => `  ${l}`);
  const file = readMspdi(['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', '<Project xmlns="http://schemas.microsoft.com/project">', ...body, '</Project>', ''].join('\n'));
  // Floating: the minutes are wall clocks in `zone` already, and one in a skipped hour must not move to the next hour.
  const f = mspdiFields(file);
  const uids = new Map<Predecessor['source'], string>();
  for (const r of list) {
    const id = options.id(r);
    if (uids.has(id)) throw new RangeError(`MSPDI: two tasks have id ${id}`);
    uids.set(id, String(uids.size + 1));
  }
  /** A task the outline reads as a summary: one another task is under, or one the field map calls a summary. */
  const summaries = new Set(
    list.flatMap((r) => {
      const up = readField<R, Predecessor['source']>(r, fields.parent);
      const own = readField(r, fields.kind) === 'summary' ? [uids.get(options.id(r))!] : [];
      return up === undefined || !uids.has(up) ? own : [...own, uids.get(up)!];
    }),
  );
  const out = list.map((r) => {
    const id = uids.get(options.id(r))!;
    const parent = uids.get(readField<R, Predecessor['source']>(r, fields.parent)!) ?? '0';
    const predecessors = (times.predecessors(r) ?? []).flatMap((p) => (uids.has(p.source) ? [{ ...p, source: uids.get(p.source)! }] : []));
    let t: MspdiTask = { name: 'Task', id, children: [{ name: 'UID', text: id }], parent, predecessors, assignments: [] };
    const name = valueOf(r, fields.name);
    if (name != null) t = f.name.write(t, String(name));
    const kind = readField(r, fields.kind);
    if (kind !== undefined && kind !== 'task') t = f.kind.write(t, kind);
    // Before the dates: a manually scheduled task writes each of them into its Manual twin as well.
    if (manual) t = put(t, 'Manual', summaries.has(id) ? '0' : '1');
    const start = times.start(r);
    const end = times.end(r);
    const duration = times.duration(r);
    if (start !== undefined) t = f.start.write(t, wall(start), zone);
    if (end !== undefined) t = f.end.write(t, wall(end), zone);
    // The format says which clock the minutes are counted on, so a clock-time length has to leave with an elapsed one:
    // with format 7 the file, and our own reader, take PT24H0M0S for three working days. It goes on after the write,
    // which refuses to touch a `Duration` that already reads elapsed.
    if (duration !== undefined) {
      const minutes = Math.round(duration);
      const clocked = readField<R, TaskDurationUnit>(r, fields.durationUnit) === 'elapsed' && (kind ?? 'task') === 'task';
      t = put(f.duration.write(t, minutes), 'DurationFormat', clocked ? elapsedFormat(minutes) : '7');
    }
    const constraint = readField(r, fields.constraint);
    if (constraint !== undefined) t = f.constraint.write(t, constraint);
    // A summary takes its dates from its children, so only a task Project would schedule on its own is held.
    else if (!manual && start !== undefined && !summaries.has(id)) t = f.constraint.write(t, { type: 'SNET', date: asMinute(start) });
    const progress = valueOf(r, fields.progress);
    if (progress != null) t = f.progress.write(t, progress);
    return t;
  });
  return readMspdi(writeMspdi(file, { tasks: [...file.tasks, ...out] }));
}
