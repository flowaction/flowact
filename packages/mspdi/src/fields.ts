import { asMinute, type Assignment, type AssignmentField, type Constraint, type FixedValue, type Minute, type SegmentField, type SegmentValue, type TaskKind, type WorkDuration } from '@flowact/scheduling';
import { zoneName, type TimeField, type TimeValue } from '@flowact/time';
import { ELAPSED_FORMATS, integer, mspdiText, truthy, WORK_FORMATS, type MspdiElement, type MspdiFile, type MspdiRecord, type MspdiTask } from './read.ts';
import { slot } from './order.ts';
import { readTime, writeTime } from './time.ts';
import { mspdiName } from './write.ts';

/** The `RecordField` of `@flowact/data`, over a task record. */
export interface MspdiField<V> {
  read(task: MspdiTask): V | undefined;
  write(task: MspdiTask, value: V): MspdiTask;
}

/**
 * Accessors over `MspdiTask` records: a `TaskFieldMap` with the Gantt's `name` and `progress`, so the object is a Gantt
 * `fields` option as is, and `start`, `end` and `duration` are Grid `time` and `duration` columns. Each write returns a
 * copy of the record in which only the changed child elements are new objects, or the record itself when no element
 * text changes.
 */
export interface MspdiFields {
  /** `Start`: floating (the written wall clock in every display zone), or the wall clock in the `zone` option. */
  readonly start: TimeField<MspdiTask>;
  /** `Finish`, as `start`. The end of the last working hour (17:00) is the end. */
  readonly end: TimeField<MspdiTask>;
  /**
   * `Duration` in minutes: work minutes for a work `DurationFormat`, clock minutes for an elapsed one, which
   * `durationUnit` tells the engine apart. Undefined for a percent or an unknown format. An elapsed `Duration` is not
   * written here: `writeMspdi` works it out from the dates the schedule gave the task.
   */
  readonly duration: WorkDuration<MspdiTask>;
  /** The record's `durationUnit`: `elapsed` where its `DurationFormat` is an elapsed one. */
  readonly durationUnit: 'durationUnit';
  /** `Summary`, then `Milestone`. */
  readonly kind: MspdiField<TaskKind>;
  /** The record's `parent`, worked out from the outline when read. */
  readonly parent: 'parent';
  /** `ConstraintType` 0 to 7 with `ConstraintDate` as a wall-clock `Minute`. */
  readonly constraint: MspdiField<Constraint>;
  /** The `CalendarUID` id; undefined for `-1` or none, the project calendar. */
  readonly calendar: MspdiField<string>;
  /** The record's `predecessors`. */
  readonly predecessors: 'predecessors';
  /** The task's assignments of work resources. Material and cost assignments stay as written. */
  readonly assignments: AssignmentField<MspdiTask>;
  /** `Start` to `Stop` and `Resume` to `Finish` when the four read in that order; at most two segments are written. */
  readonly segments: SegmentField<MspdiTask>;
  readonly name: MspdiField<string>;
  /** `PercentComplete` 0 to 100 as 0 to 1. */
  readonly progress: MspdiField<number>;
  /** `Manual`: true on a manually scheduled task, which `autoSchedule` then leaves where it is. Never written. */
  readonly manual: (task: MspdiTask) => boolean;
  /** `Active`: false on an inactive task, which `autoSchedule` then leaves out; true when missing. Never written. */
  readonly active: (task: MspdiTask) => boolean;
  /** The task's `Baseline` elements that hold both dates, in file order. */
  readonly baselines: MspdiField<readonly MspdiBaseline[]>;
}

/**
 * One saved plan of a task: a `Baseline` element whose `Number` is `key` and whose `Start` and `Finish` are wall-clock
 * minutes. The shape of the Gantt's `TaskBaseline`, written here so `@flowact/mspdi` depends on no view package.
 */
export interface MspdiBaseline {
  readonly key: string;
  readonly start: Minute;
  readonly end: Minute;
}

/** The actual date fields of `mspdiFields(file, { actuals: true })`, a `TaskFieldMap`'s `actualStart`, `actualEnd` and `remaining`. */
export interface MspdiActuals {
  /** `ActualStart`, read and written like `start`. */
  readonly actualStart: TimeField<MspdiTask>;
  /** `ActualFinish`, read and written like `end`. A task with one is finished and holds its actual dates. */
  readonly actualEnd: TimeField<MspdiTask>;
  /** `RemainingDuration` in work minutes, read and written like `duration`. */
  readonly remaining: WorkDuration<MspdiTask>;
}

/** The work fields of `mspdiFields(file, { effort: true })`, a `TaskFieldMap`'s `work` and `fixed`. */
export interface MspdiEffort {
  /**
   * `Work` in work minutes, whatever the task's `DurationFormat` says, since `Work` is always work time. Writing it
   * shares it out over the task's work assignments by their units, and carries each `RemainingWork` that had not
   * started, as `writeMspdi` carries `RemainingDuration`.
   */
  readonly work: WorkDuration<MspdiTask>;
  /**
   * What `Type` and `EffortDriven` say an edit keeps: `Type` 2 is `work`, `Type` 0 with `EffortDriven` 1 is `units`,
   * and `Type` 1 with `EffortDriven` 0 is `duration`. Any other pair, a file with no `EffortDriven` among them, says
   * nothing, so the task is left as the edit writes it. Never written.
   */
  readonly fixed: (task: MspdiTask) => FixedValue | undefined;
}

/** The `StatusDate` of `file` as a wall-clock `Minute`, or undefined without a readable one. */
export function mspdiStatusDate(file: MspdiFile): Minute | undefined {
  const at = readTime(mspdiText(file.project, 'StatusDate') ?? '', 'UTC');
  return at ? asMinute(Math.floor(at.wall / MS_PER_MINUTE)) : undefined;
}

const CONSTRAINTS = ['ASAP', 'ALAP', 'MSO', 'MFO', 'SNET', 'SNLT', 'FNET', 'FNLT'] as const;
/** `PT` with hours, minutes and seconds only, as a work `Duration` holds it. */
const DURATION = /^PT(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/;
const MS_PER_MINUTE = 60_000;

/** `r` with its first child `name` holding `text`, added at its schema place when missing, or removed for undefined. */
export function put<R extends MspdiElement & { readonly children: readonly MspdiElement[] }>(r: R, name: string, text: string | undefined): R {
  const i = r.children.findIndex((c) => c.name === name);
  const old = r.children[i];
  if (text === undefined) return old ? { ...r, children: r.children.toSpliced(i, 1) } : r;
  if (old?.text === text) return r;
  return { ...r, children: old ? r.children.with(i, { ...old, text }) : r.children.toSpliced(slot(r.name, r.children, name), 0, { name, text }) };
}

/**
 * The element a manually scheduled task holds the same value in. Project puts such a task where `Manual*` says, not
 * where `Start` and `Finish` say, so an edit that leaves them behind does not move the task. All 1,137 manual tasks of
 * the public sample files hold the three equal to their plain elements.
 */
const MANUAL_TWIN: Record<string, string> = { Start: 'ManualStart', Finish: 'ManualFinish', Duration: 'ManualDuration' };

/** `task` with `name` set, and the twin of a manually scheduled task along with it when the value moved. */
function putDate(task: MspdiTask, name: string, text: string | undefined): MspdiTask {
  const out = put(task, name, text);
  const twin = MANUAL_TWIN[name];
  return out !== task && twin !== undefined && truthy(mspdiText(task, 'Manual')) ? put(out, twin, text) : out;
}

/** Floating without `recordZone`, else the wall clock in that zone. */
function timeField(name: string, recordZone: string | undefined): TimeField<MspdiTask> {
  return {
    read(task, zone) {
      const text = mspdiText(task, name);
      return text?.trim() ? readTime(text, zone, recordZone) : null;
    },
    write: (task, value, zone) => putDate(task, name, value ? writeTime(value, zone, recordZone) : undefined),
    ...(recordZone !== undefined && { zone: () => recordZone }),
    floating: () => recordZone === undefined,
  };
}

const wallOf = (minute: number): TimeValue => ({ wall: (minute * MS_PER_MINUTE) as TimeValue['wall'], dateOnly: false });

/** A date-time child of `e` as a wall-clock `Minute`, or undefined when it is missing or unreadable. */
function wallMinute(e: MspdiElement, name: string): Minute | undefined {
  const at = readTime(mspdiText(e, name) ?? '', 'UTC');
  return at && asMinute(Math.floor(at.wall / MS_PER_MINUTE));
}

/** A `Baseline` element with children, which is the only kind this field reads or writes. */
type BaselineElement = MspdiElement & { readonly children: readonly MspdiElement[] };
const isBaseline = (e: MspdiElement): e is BaselineElement => e.name === 'Baseline' && e.children !== undefined;

/**
 * The plan a `Baseline` element holds, or undefined without a whole `Number` and both dates: a baseline with one date has
 * no bar to draw and no variance to measure.
 */
function baselineOf(e: MspdiElement): MspdiBaseline | undefined {
  const key = isBaseline(e) ? integer(mspdiText(e, 'Number')) : undefined;
  if (key === undefined) return undefined;
  const start = wallMinute(e, 'Start');
  const end = wallMinute(e, 'Finish');
  return start === undefined || end === undefined ? undefined : { key, start, end };
}

/**
 * The task's `Baseline` elements rewritten to hold `list`: the first element that reads as a key of `list` gets the dates
 * that differ and keeps the rest, one that reads as a key not in `list` is dropped, and a key no element reads as gets a
 * new element with `Number`, `Start` and `Finish` alone. An element `read` leaves out was never offered to the caller,
 * so it stays as written with its work and cost, unless `list` has its `Number`: then it is the one that gets the dates.
 */
function writeBaselines(task: MspdiTask, list: readonly MspdiBaseline[]): MspdiTask {
  const want = new Map<string, MspdiBaseline>();
  for (const b of list) {
    const key = integer(String(b.key));
    if (key === undefined || key.startsWith('-')) throw new RangeError(`MSPDI: baseline key ${String(b.key)} is not a whole number from 0`);
    // Of two entries with the same key the first wins, as the Gantt reads them.
    if (!want.has(key)) want.set(key, b);
  }
  const text = (at: Minute) => writeTime(wallOf(at), 'UTC');
  const listed = new Set(want.keys());
  const readable = new Set(task.children.map((c) => baselineOf(c)?.key));
  let changed = false;
  const children: MspdiElement[] = [];
  for (const c of task.children) {
    const key = isBaseline(c) ? integer(mspdiText(c, 'Number')) : undefined;
    const held = baselineOf(c);
    if (held && !listed.has(held.key)) {
      changed = true;
      continue;
    }
    const b = key === undefined || (!held && readable.has(key)) ? undefined : want.get(key);
    if (b === undefined) {
      children.push(c);
      continue;
    }
    want.delete(key!);
    let next = c as BaselineElement;
    // A date that did not move keeps its text, so its seconds and its way of writing stay.
    if (wallMinute(c, 'Start') !== b.start) next = put(next, 'Start', text(b.start));
    if (wallMinute(c, 'Finish') !== b.end) next = put(next, 'Finish', text(b.end));
    changed ||= next !== c;
    children.push(next);
  }
  for (const [key, b] of want) {
    children.splice(slot('Task', children, 'Baseline'), 0, { name: 'Baseline', children: [{ name: 'Number', text: key }, { name: 'Start', text: text(b.start) }, { name: 'Finish', text: text(b.end) }] });
    changed = true;
  }
  return changed ? { ...task, children } : task;
}

/** Segment elements: the texts of the element pair that bounds each one. */
interface Segment {
  readonly start: string;
  readonly end: string;
}

const segmentField = (recordZone: string | undefined): SegmentField<MspdiTask, Segment> => ({
  elements(task) {
    const [start = '', stop = '', resume = '', finish = ''] = ['Start', 'Stop', 'Resume', 'Finish'].map((n) => mspdiText(task, n) ?? '');
    const at = [start, stop, resume, finish].map((t) => readTime(t, 'UTC')?.wall);
    const ordered = at.every((t, i) => t !== undefined && (i === 0 || t > at[i - 1]!));
    return ordered ? [{ start, end: stop }, { start: resume, end: finish }] : undefined;
  },
  read(e, zone) {
    const start = readTime(e.start, zone, recordZone);
    const end = readTime(e.end, zone, recordZone);
    return start && end ? { start, end } : undefined;
  },
  write: (e, value: Partial<SegmentValue>, zone, endFrom = e) => ({
    start: value.start ? writeTime(value.start, zone, recordZone) : (e?.start ?? ''),
    end: value.end ? writeTime(value.end, zone, recordZone) : (endFrom?.end ?? ''),
  }),
  set(task, list) {
    if (list.length > 2) throw new RangeError(`MSPDI: task ${task.id} cannot hold ${list.length} segments; Stop and Resume make two`);
    const [first, second] = list;
    let r = put(put(task, 'Stop', second && first!.end), 'Resume', second?.start);
    if (first?.start) r = put(r, 'Start', first.start);
    const end = (second ?? first)?.end;
    return end ? put(r, 'Finish', end) : r;
  },
});

/**
 * The field accessors of the tasks of `file`. `file` gives the project `DurationFormat`, the default of a task without
 * one, and the resource `Type`s that tell work assignments from material and cost ones. `zone`, an IANA name, is the
 * project zone the file's date-times are wall clocks in; without it they are floating. Throws RangeError for a zone
 * the runtime does not know.
 */
export function mspdiFields(file: MspdiFile, options: { zone?: string; actuals: true; effort: true }): MspdiFields & MspdiActuals & MspdiEffort;
export function mspdiFields(file: MspdiFile, options: { zone?: string; actuals?: false; effort: true }): MspdiFields & MspdiEffort;
export function mspdiFields(file: MspdiFile, options: { zone?: string; actuals: true; effort?: false }): MspdiFields & MspdiActuals;
export function mspdiFields(file: MspdiFile, options?: { zone?: string; actuals?: false; effort?: false }): MspdiFields;
export function mspdiFields(file: MspdiFile, options: { zone?: string; actuals?: boolean; effort?: boolean } = {}): MspdiFields & Partial<MspdiActuals> & Partial<MspdiEffort> {
  const zone = options.zone === undefined ? undefined : zoneName(options.zone);
  if (options.zone !== undefined && zone === undefined) throw new RangeError(`Unknown time zone: ${options.zone}`);
  const projectFormat = mspdiText(file.project, 'DurationFormat')?.trim();
  const resourceType = new Map(file.resources.map((r) => [r.id, mspdiText(r, 'Type')?.trim()]));
  /**
   * Whether a length of `task` is one the engine can hold: work minutes, or the clock minutes of an elapsed format.
   * A `Duration` text is absolute hours and minutes either way; the format says which clock counts them, and a task
   * read with an elapsed one carries `durationUnit: 'elapsed'` so the engine counts them around the clock.
   */
  const lengthFormat = (task: MspdiTask | MspdiRecord) => {
    const format = mspdiText(task, 'DurationFormat')?.trim() ?? projectFormat;
    return format === undefined || format === '' || WORK_FORMATS.has(format) || ELAPSED_FORMATS.has(format);
  };
  /** The resource id of a work assignment; undefined for material and cost ones and those without a `ResourceUID`. */
  const workResource = (a: MspdiRecord) => {
    const id = integer(mspdiText(a, 'ResourceUID'));
    if (id === undefined) return undefined;
    const type = resourceType.get(id);
    return type === undefined || type === '1' ? id : undefined;
  };
  const unitsOf = (a: MspdiRecord) => {
    const text = mspdiText(a, 'Units')?.trim();
    const n = text ? Number(text) : NaN;
    return Number.isFinite(n) ? n : undefined;
  };

  /**
   * Whole work minutes, as the engine takes only those; the element keeps its seconds until the length is edited.
   * `formatted` elements are lengths the task's `DurationFormat` governs; `Work` is always work time and is not one.
   */
  const readWork = (name: string, formatted = true) => (task: MspdiTask | MspdiRecord) => {
    const text = mspdiText(task, name)?.trim();
    if (!text) return null;
    const m = !formatted || lengthFormat(task) ? DURATION.exec(text) : null;
    return m ? Math.round(Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) + Number(m[3] ?? 0) / 60) : undefined;
  };
  const workText = (minutes: number) => `PT${Math.floor(minutes / 60)}H${minutes % 60}M0S`;
  const formatOf = (task: MspdiTask | MspdiRecord) => mspdiText(task, 'DurationFormat')?.trim() ?? projectFormat;
  const workField = (name: string, formatted = true): WorkDuration<MspdiTask> => {
    const read = readWork(name, formatted);
    return {
      basis: 'work',
      read,
      write(task, minutes) {
        // The value read back, seconds included, keeps its text; a new value is whole minutes.
        if (minutes === read(task)) return task;
        // `writeMspdi` works an elapsed `Duration` out again from the new wall clocks, so the file keeps saying one thing.
        if (formatted && name === 'Duration' && ELAPSED_FORMATS.has(formatOf(task) ?? '')) return task;
        if (formatted && !lengthFormat(task)) {
          throw new RangeError(`MSPDI: task ${task.id} cannot hold ${name} as a length; DurationFormat ${formatOf(task)} is neither a work nor an elapsed format`);
        }
        if (minutes === null) return putDate(task, name, undefined);
        if (!Number.isSafeInteger(minutes) || minutes < 0) throw new RangeError(`MSPDI: ${minutes} is not a whole number of work minutes`);
        return putDate(task, name, workText(minutes));
      },
    };
  };

  const readActual = readWork('ActualWork', false);
  /** The work a record has done, 0 where it does not say: `Work` is that plus what is left. */
  const actualWork = (r: MspdiTask | MspdiRecord) => readActual(r) ?? 0;
  /** `r` with `Work` set, and its `RemainingWork` along with it where it has one: the new work less what it has done. */
  function putEffort<R extends MspdiTask | MspdiRecord>(r: R, minutes: number): R {
    const out = put(r, 'Work', workText(minutes));
    return mspdiText(r, 'RemainingWork') === undefined ? out : put(out, 'RemainingWork', workText(Math.max(0, minutes - actualWork(r))));
  }
  /**
   * `task` with the work it has left shared out over its work assignments by units, rounded so the shares add up to
   * it, each keeping what it has done. Nothing to share it by (no work assignment, or units summing to 0) leaves the
   * assignments as they are.
   */
  function shareWork(task: MspdiTask): MspdiTask {
    const total = readWork('Work', false)(task);
    if (total == null) return task;
    const left = Math.max(0, total - actualWork(task));
    const tracked = mspdiText(task, 'RemainingWork') !== undefined;
    const shares = task.assignments.map((a) => (workResource(a) === undefined ? undefined : Math.max(0, unitsOf(a) ?? 1)));
    const sum = shares.reduce((s: number, u) => s + (u ?? 0), 0);
    if (!(sum > 0)) return task;
    let done = 0;
    let seen = 0;
    const assignments = task.assignments.map((a, i) => {
      const u = shares[i];
      if (u === undefined) return a;
      seen += u;
      const upto = Math.round((left * seen) / sum);
      const mine = upto - done;
      done = upto;
      const out = put(a, 'Work', workText(actualWork(a) + mine));
      return tracked ? put(out, 'RemainingWork', workText(mine)) : out;
    });
    return assignments.every((a, i) => a === task.assignments[i]) ? task : { ...task, assignments };
  }
  const taskWork = workField('Work', false);
  const effort: MspdiEffort = {
    work: {
      basis: 'work',
      read: taskWork.read,
      write(task, minutes) {
        if (minutes === taskWork.read(task)) return task;
        if (minutes === null) return taskWork.write(task, null);
        if (!Number.isSafeInteger(minutes) || minutes < 0) throw new RangeError(`MSPDI: ${minutes} is not a whole number of work minutes`);
        return shareWork(putEffort(task, minutes));
      },
    },
    fixed(task) {
      const type = integer(mspdiText(task, 'Type'));
      if (type === '2') return 'work';
      const driven = mspdiText(task, 'EffortDriven')?.trim();
      if (driven === undefined || driven === '') return undefined;
      if (type === '0' && truthy(driven)) return 'units';
      if (type === '1' && !truthy(driven)) return 'duration';
      return undefined;
    },
  };

  return {
    start: timeField('Start', zone),
    end: timeField('Finish', zone),
    duration: workField('Duration'),
    durationUnit: 'durationUnit',
    ...(options.actuals && { actualStart: timeField('ActualStart', zone), actualEnd: timeField('ActualFinish', zone), remaining: workField('RemainingDuration') }),
    ...(options.effort && effort),
    kind: {
      read: (task) => (truthy(mspdiText(task, 'Summary')) ? 'summary' : truthy(mspdiText(task, 'Milestone')) ? 'milestone' : 'task'),
      write(task, kind) {
        const flag = (r: MspdiTask, name: string, on: boolean) => (truthy(mspdiText(r, name)) === on ? r : put(r, name, on ? '1' : '0'));
        const r = flag(task, 'Summary', kind === 'summary');
        return kind === 'summary' ? r : flag(r, 'Milestone', kind === 'milestone');
      },
    },
    parent: 'parent',
    constraint: {
      read(task) {
        const type = CONSTRAINTS[Number(integer(mspdiText(task, 'ConstraintType')) ?? NaN)];
        if (type === undefined) return undefined;
        if (type === 'ASAP' || type === 'ALAP') return { type };
        const at = readTime(mspdiText(task, 'ConstraintDate') ?? '', 'UTC');
        return at && { type, date: asMinute(Math.floor(at.wall / MS_PER_MINUTE)) };
      },
      write(task, c) {
        const date = 'date' in c ? writeTime(wallOf(c.date), 'UTC') : undefined;
        return put(put(task, 'ConstraintType', String(CONSTRAINTS.indexOf(c.type))), 'ConstraintDate', date);
      },
    },
    calendar: {
      read(task) {
        const id = integer(mspdiText(task, 'CalendarUID'));
        return id === '-1' ? undefined : id;
      },
      write: (task, id) => put(task, 'CalendarUID', id),
    },
    predecessors: 'predecessors',
    assignments: {
      read: (task) =>
        task.assignments.flatMap((a): Assignment[] => {
          const resource = workResource(a);
          const units = unitsOf(a);
          return resource === undefined ? [] : [units === undefined ? { resource } : { resource, units }];
        }),
      write(task, list) {
        const kept = new Map<MspdiRecord, MspdiRecord>();
        const added: MspdiRecord[] = [];
        for (const a of list) {
          const old = task.assignments.find((e) => !kept.has(e) && workResource(e) === String(a.resource));
          if (!old) {
            const child = (name: string, text: string | undefined) => (text === undefined ? [] : [{ name, text }]);
            const children = [
              ...child('TaskUID', task.id),
              ...child('ResourceUID', String(a.resource)),
              ...child('Finish', mspdiText(task, 'Finish')),
              ...child('Start', mspdiText(task, 'Start')),
              ...child('Units', a.units === undefined ? undefined : String(a.units)),
            ];
            added.push({ name: 'Assignment', id: '', children });
            continue;
          }
          kept.set(old, (unitsOf(old) ?? 1) === (a.units ?? 1) ? old : put(old, 'Units', String(a.units ?? 1)));
        }
        const assignments = [...task.assignments.flatMap((e) => (workResource(e) === undefined ? [e] : kept.has(e) ? [kept.get(e)!] : [])), ...added];
        const out = { ...task, assignments };
        // The work follows the people, but only where the file says which value an edit keeps: a task that says
        // nothing is left as the edit writes it, the solver having left its length and work alone too.
        return options.effort && effort.fixed(task) !== undefined ? shareWork(out) : out;
      },
    },
    segments: segmentField(zone),
    name: {
      read: (task) => mspdiText(task, 'Name'),
      write: (task, name) => put(task, 'Name', mspdiName(name)),
    },
    progress: {
      read(task) {
        const n = Number(integer(mspdiText(task, 'PercentComplete')) ?? NaN);
        return n >= 0 && n <= 100 ? n / 100 : undefined;
      },
      write(task, progress) {
        if (!(progress >= 0 && progress <= 1)) throw new RangeError(`MSPDI: progress ${progress} is not within 0..1`);
        const percent = String(Math.round(progress * 100));
        if (integer(mspdiText(task, 'PercentComplete')) === percent) return task;
        let r = put(task, 'PercentComplete', percent);
        // What a task did follows its percent: Project can show a task at 100 without actual dates as 99, and no leaf
        // task of the public sample files holds an ActualFinish below 100 or an ActualStart at 0. A date the percent
        // still agrees with is a record of what happened and is never written over, only filled in where missing; one
        // the percent now contradicts goes, so that a file cannot say half done and finished on the 7th at once.
        const fill = (name: string, from: string) => (mspdiText(r, name) === undefined ? put(r, name, mspdiText(r, from)) : r);
        r = progress > 0 ? fill('ActualStart', 'Start') : put(r, 'ActualStart', undefined);
        r = progress === 1 ? fill('ActualFinish', 'Finish') : put(r, 'ActualFinish', undefined);
        const whole = readWork('Duration')(r);
        if (whole == null) return r;
        const did = Math.round(whole * progress);
        return put(put(r, 'ActualDuration', workText(did)), 'RemainingDuration', workText(whole - did));
      },
    },
    manual: (task) => truthy(mspdiText(task, 'Manual')),
    active: (task) => truthy(mspdiText(task, 'Active') ?? '1'),
    baselines: {
      read: (task) =>
        task.children.flatMap((c) => baselineOf(c) ?? []),
      write: writeBaselines,
    },
  };
}
