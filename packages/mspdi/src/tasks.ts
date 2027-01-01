import { asMinute, assignmentField, assignmentSpan, elapsedCalendar, loadItems, readField, taskCalendars, taskTimes, WorkCalendar, type DateField, type DayHours, type Minute, type Predecessor, type ResourceSource, type TaskDurationUnit, type TaskFieldMap } from '@flowact/scheduling';
import type { TimeField, WallTime } from '@flowact/time';
import { setMspdiCapacity, workingTimes } from './calendars.ts';
import { mspdiFields, put } from './fields.ts';
import { elapsedFormat, readMspdi, type MspdiFile, type MspdiTask } from './read.ts';
import { writeTime } from './time.ts';
import { escapeXml, mspdiName, workText, writeMspdi } from './write.ts';

/** One saved plan of a task, as the Gantt's `TaskBaseline`. `end` is exclusive. */
interface SavedPlan {
  readonly key: Predecessor['source'];
  readonly start: Minute;
  readonly end: Minute;
}

/**
 * Where a task keeps its schedule: the Gantt's own field map fits. `start`, `end`, `duration`, `durationUnit`, `kind`,
 * `parent`, `constraint`, `predecessors` and `segments` are read as the Gantt reads them; `name` and `progress` (0 to 1)
 * are a key or an accessor. `calendar` is read with `MspdiTaskOptions.calendars`, `assignments` with its `resources`,
 * and the baseline fields as its `baselines` says.
 */
export type MspdiTaskFields<R> = TaskFieldMap<R> & {
  readonly name?: keyof R | { read(task: R): string | undefined };
  readonly progress?: keyof R | { read(task: R): number | undefined };
  readonly baselineStart?: DateField<R> | TimeField<R>;
  readonly baselineEnd?: DateField<R> | TimeField<R>;
  readonly baselines?: keyof R | { read(task: R): readonly SavedPlan[] | undefined } | ((task: R, zone: string) => readonly SavedPlan[] | undefined);
};

export interface MspdiTaskOptions<R, U = unknown> {
  /** The store id of a task: what `parent` and a predecessor's `source` name. */
  id(task: R): Predecessor['source'];
  /** The zone the Gantt reads times in, written as the file's wall clocks. Default: the runtime's zone, as the Gantt. */
  readonly zone?: string;
  /**
   * The Gantt's `calendar`, written as the project calendar: week days, exception days with their names, and ranged
   * weeks as `WorkWeek`s. Without it every day works 00:00 to 24:00, as a file with no calendar reads.
   */
  readonly calendar?: WorkCalendar;
  /** The Gantt's `calendars`, each written as a calendar of the file under its key. A task whose `fields.calendar` names one works by it. */
  readonly calendars?: ReadonlyMap<string, WorkCalendar>;
  /** As the Gantt's: a task with no calendar of its own is on that of the nearest parent that has one. Default false. */
  readonly inheritCalendar?: boolean;
  /**
   * The Gantt's `resources`, written as the work resources of the file with their calendar and units. With them each
   * task's `fields.assignments` is written: the units, the dates it works, and its work. Without, none is.
   */
  readonly resources?: ResourceSource<U> & { name?(resource: U): string };
  /**
   * The Gantt's `baselines`: the saved plans to write, the first as Project's Baseline and the next as Baseline 1, 2 up
   * to 10. One with no `key` is the `baselineStart` and `baselineEnd` pair. Default: that pair alone.
   */
  readonly baselines?: readonly { readonly key?: Predecessor['source'] }[];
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

export const block = (name: string, body: readonly string[]) => [`<${name}>`, ...body.map((l) => `  ${l}`), `</${name}>`];
/** The `DayWorking` and `WorkingTimes` of a `WeekDay` or `Exception`. An end at 24:00 is written 00:00:00. */
function hoursLines(hours: DayHours): string[] {
  const times = workingTimes(hours);
  return [
    `<DayWorking>${times.length ? 1 : 0}</DayWorking>`,
    ...(times.length ? block('WorkingTimes', times.flatMap(([from, to]) => block('WorkingTime', [`<FromTime>${from}</FromTime>`, `<ToTime>${to}</ToTime>`]))) : []),
  ];
}
export const nameLines = (name: string | undefined) => (name === undefined ? [] : [`<Name>${escapeXml(mspdiName(name))}</Name>`]);
export const period = (from: number, to: number) => {
  const date = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
  return block('TimePeriod', [`<FromDate>${date(from)}T00:00:00</FromDate>`, `<ToDate>${date(to)}T23:59:00</ToDate>`]);
};

/**
 * The base calendar `uid` from `calendar`: its week days Sunday first, each exception day as a one-day `Exception`
 * and each ranged week as a `WorkWeek` with every week day written out, names kept. Without `calendar`, seven all-day
 * week days.
 */
function calendarLines(calendar: WorkCalendar | undefined, uid = '1', name = 'Standard'): string[] {
  const spec = calendar?.spec;
  // Every one of the 1,177 calendars in the public sample files has a Name; Standard is what Project calls this one.
  const body = [`<UID>${uid}</UID>`, ...nameLines(name), '<IsBaseCalendar>1</IsBaseCalendar>', '<BaseCalendarUID>-1</BaseCalendarUID>'];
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
 * left out. With no tasks the file has no `Tasks`.
 *
 * `calendars` become base calendars UID 2, 3, ... by key. `resources` become work resources UID 1, 2, ... in their
 * order, one with a calendar on a calendar of its own over that base, and each assignment to one of them an
 * `Assignment` with its `Units`, the `Start` and `Finish` it works and its `Work`, which add up to the task's. A split
 * task has its first gap in `Stop` and `Resume`, the only one a task element holds.
 *
 * Throws RangeError for two tasks with one id, a cycle of parents, more than 11 `baselines`, a calendar day with more
 * than five working ranges (touching ranges count as one), or a value `writeMspdi` or the field accessors refuse.
 */
export function mspdiTasks<R, U = unknown>(tasks: Iterable<R>, fields: MspdiTaskFields<NoInfer<R>>, options: MspdiTaskOptions<NoInfer<R>, U>): MspdiFile {
  const zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const list = [...tasks];
  const manual = (options.dates ?? 'manual') === 'manual';
  // Segments need a work calendar to tidy: the task's start and end fields are its span.
  const { segments, ...spans } = fields;
  const times = taskTimes(spans, zone);
  const byId = new Map(list.map((r) => [options.id(r), r]));
  /** The key in `calendars` of the task's own calendar, or with `inheritCalendar` of its nearest parent's. */
  const calendarKey = (r: R, inherit = options.inheritCalendar): string | undefined => {
    const seen = new Set<R>();
    for (let t: R | undefined = r; t !== undefined && !seen.has(t); t = inherit ? byId.get(readField<R, Predecessor['source']>(t, fields.parent)!) : undefined) {
      const key = readField<R, string>(t, fields.calendar);
      if (key !== undefined) return key;
      seen.add(t);
    }
    return undefined;
  };
  const clocked = (r: R): boolean => readField<R, TaskDurationUnit>(r, fields.durationUnit) === 'elapsed' && (readField(r, fields.kind) ?? 'task') === 'task';
  const standard = options.calendar ?? new WorkCalendar({ week: Array<DayHours>(7).fill(ALL_DAY) });
  const people = options.resources;
  const assigned = people && fields.assignments !== undefined ? assignmentField(fields.assignments) : undefined;
  const cals = taskCalendars(standard, options.calendars, assigned && people);
  /** The calendar the Gantt measures the task by: its own, else what its resources share, else its parents'. */
  const calendarOf = (r: R): WorkCalendar => {
    if (clocked(r)) return elapsedCalendar;
    const own = calendarKey(r, false);
    const shared = assigned ? cals.key(own, assigned.read(r)) : own;
    const key = shared !== undefined && shared !== own && !cals.hasWork(shared) ? own : shared;
    return cals.calendars.get((key ?? calendarKey(r))!) ?? standard;
  };
  const split = segments === undefined ? undefined : taskTimes({ ...spans, segments }, zone, calendarOf);
  const wall = (minute: number) => ({ wall: (minute * MINUTE) as WallTime, dateOnly: false });
  // Project puts a file without a StartDate at today's date, which moves every task that nothing holds in place.
  const bound = (element: string, of: (r: R) => number | undefined, pick: (a: number, b: number) => number) => {
    const all = list.map(of).filter((m) => m !== undefined);
    return all.length ? [`<${element}>${writeTime(wall(all.reduce((a, b) => pick(a, b))), zone)}</${element}>`] : [];
  };
  const dates = [...bound('StartDate', times.start, Math.min), ...bound('FinishDate', times.end, Math.max)];
  const week = options.calendar?.spec.week ?? Array<DayHours>(7).fill(ALL_DAY);
  // Project tells calendars apart by their names, whatever the case.
  const taken = new Set(['standard']);
  const free = (name: string): string => {
    let out = mspdiName(name);
    for (let n = 2; taken.has(out.toLowerCase()); n++) out = `${mspdiName(name)} ${n}`;
    taken.add(out.toLowerCase());
    return out;
  };
  const calendars = calendarLines(options.calendar);
  let calendarCount = 1;
  const calendarUid = new Map<string, string>();
  for (const [key, calendar] of options.calendars ?? []) {
    const uid = calendar === options.calendar ? '1' : String(++calendarCount);
    calendarUid.set(key, uid);
    if (uid !== '1') calendars.push(...calendarLines(calendar, uid, free(key)));
  }
  const resources = [...(people?.records.ids() ?? [])].flatMap((id) => {
    const record = people!.records.get(id);
    return record === undefined ? [] : [{ id, record }];
  });
  const resourceUid = new Map(resources.map(({ id }, i) => [id, String(i + 1)]));
  const resourceLines = resources.flatMap(({ id, record }, i) => {
    const name = mspdiName(people!.name?.(record) ?? String(id));
    const base = calendarUid.get(people!.calendar?.(record) ?? '');
    // Project gives each resource a calendar of its own, over the base calendar it works by.
    if (base !== undefined) calendars.push(...block('Calendar', [`<UID>${++calendarCount}</UID>`, ...nameLines(free(name)), '<IsBaseCalendar>0</IsBaseCalendar>', `<BaseCalendarUID>${base}</BaseCalendarUID>`]));
    return block('Resource', [`<UID>${i + 1}</UID>`, `<ID>${i + 1}</ID>`, ...nameLines(name), '<Type>1</Type>', ...(base === undefined ? [] : [`<CalendarUID>${calendarCount}</CalendarUID>`])]);
  });
  const plans = options.baselines ?? [{}];
  if (plans.length > 11) throw new RangeError(`MSPDI: a task holds 11 baselines, not ${plans.length}`);
  /** The dates of `plan` in the task, as the Gantt draws them: none where they are missing or run backwards. */
  const planned = (r: R, key: Predecessor['source'] | undefined): Omit<SavedPlan, 'key'> | undefined => {
    if (key === undefined) {
      const [start, end] = fields.baselineStart === undefined || fields.baselineEnd === undefined ? [] : [times.minute(fields.baselineStart, r), times.minute(fields.baselineEnd, r, true)];
      return start === undefined || end === undefined || end < start ? undefined : { start, end };
    }
    const field = fields.baselines;
    const saved = typeof field === 'function' ? field(r, zone) : valueOf<R, readonly SavedPlan[]>(r, field);
    return saved?.find((p) => p.key === key && Number.isSafeInteger(p.start) && Number.isSafeInteger(p.end) && p.end >= p.start);
  };
  const head = [
    `<SaveVersion>${manual ? 14 : 12}</SaveVersion>`,
    '<ScheduleFromStart>1</ScheduleFromStart>',
    ...dates,
    '<CurrencyCode>USD</CurrencyCode>',
    '<CalendarUID>1</CalendarUID>',
    `<MinutesPerDay>${minutesPerDay(week)}</MinutesPerDay>`,
    `<MinutesPerWeek>${week.reduce((sum, hours) => sum + dayMinutes(hours), 0) || 2400}</MinutesPerWeek>`,
    ...block('Calendars', calendars),
  ];
  const summary = block('Task', ['<UID>0</UID>', '<ID>0</ID>', '<OutlineNumber>0</OutlineNumber>', '<OutlineLevel>0</OutlineLevel>', '<Summary>1</Summary>']);
  const body = [...head, ...(list.length ? block('Tasks', summary) : []), ...(resourceLines.length ? block('Resources', resourceLines) : [])].map((l) => `  ${l}`);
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
      t = put(f.duration.write(t, minutes), 'DurationFormat', clocked(r) ? elapsedFormat(minutes) : '7');
    }
    const constraint = readField(r, fields.constraint);
    if (constraint !== undefined) t = f.constraint.write(t, constraint);
    // A summary takes its dates from its children, so only a task Project would schedule on its own is held.
    else if (!manual && start !== undefined && !summaries.has(id)) t = f.constraint.write(t, { type: 'SNET', date: asMinute(start) });
    const progress = valueOf(r, fields.progress);
    if (progress != null) t = f.progress.write(t, progress);
    const key = calendarKey(r);
    if (key !== undefined && calendarUid.has(key)) t = f.calendar.write(t, calendarUid.get(key)!);
    const text = (minute: number) => writeTime(wall(minute), zone);
    const kept = split?.segments(r)?.kept;
    const parts = kept !== undefined && kept.length > 1 ? kept : undefined;
    if (parts) t = put(put(t, 'Stop', text(parts[0]!.end)), 'Resume', text(parts[1]!.start));
    const saved = plans.flatMap(({ key }, i) => {
      const dates = planned(r, key);
      return dates ? [{ ...dates, key: String(i) }] : [];
    });
    if (saved.length) t = f.baselines.write(t, saved);
    const given = (assigned?.read(r) ?? []).filter((a) => resourceUid.has(a.resource));
    if (given.length) {
      t = f.assignments.write(t, given.map((a) => ({ resource: resourceUid.get(a.resource)!, units: a.units ?? 1 })));
      // What each one works, as the Gantt's load panel counts it: a length the file holds only as dates and work.
      if (start !== undefined && end !== undefined && end > start && (kind ?? 'task') === 'task') {
        const calendar = calendarOf(r);
        const span = { start, end, ...(parts && { segments: parts }) };
        const work = given.map((a) => Math.round(loadItems(span, a, calendar).reduce((sum, i) => sum + i.units * i.calendar.workBetween(i.start, i.end), 0)));
        const assignments = t.assignments.map((e, k) => {
          const at = assignmentSpan(span, given[k]!, calendar);
          return put(put(put(e, 'Finish', text(at.end)), 'Start', text(at.start)), 'Work', workText(work[k]!));
        });
        t = { ...put(t, 'Work', workText(work.reduce((a, b) => a + b, 0))), assignments };
      }
    }
    return t;
  });
  const capable = file.resources.map((r, i) => {
    const capacity = people!.capacity?.(resources[i]!.record);
    return capacity === undefined ? r : setMspdiCapacity(r, capacity);
  });
  return readMspdi(writeMspdi(file, { tasks: [...file.tasks, ...out], resources: capable }));
}
