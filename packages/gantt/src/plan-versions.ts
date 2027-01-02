/**
 * What changed between two versions of a plan, and the way back to one. A version is the list of the app's own records
 * as it was, plain data the app keeps where it likes; nothing here stores one. `planDiff` compares two, `planTable` makes
 * the changes rows of a Grid, `planSpans` the dates of a version for a Gantt to draw, and `planRestore` puts a version,
 * or some tasks of it, back into the store through the automatic schedule.
 */
import { sameValue, type Change, type Draft, type Id, type RowQuery, type RowSource, type Scalar, type Store } from '@flowact/data';
import type { ColumnDef, GridSource } from '@flowact/grid';
import { assignmentField, civilFromMinute, OverlapRefusal, ScheduleRefusal, writeField, type Assignment, type Constraint, type FixedValue, type Minute, type Predecessor, type Refusal, type Segment, type WorkCalendar } from '@flowact/scheduling';
import { dateText, type DateTextOptions } from '@flowact/time';
import { formatDuration, formatElapsed } from '@flowact/time-editor';
import { UNITS, type GanttResources } from './load.ts';
import { DEFAULT_MESSAGES, type GanttMessages } from './messages.ts';
import { DEFAULT_PLAN_MESSAGES, type PlanMessages } from './plan-messages.ts';
import { formatPredecessors, type WorkDay } from './predecessors.ts';
import { readSpans, taskReader, type GanttFields, type TaskReader, type TaskSpan } from './tasks.ts';
import { bookedWork } from './work.ts';

/** What a version is read and written with. One object serves `planDiff`, `planTable`, `planSpans` and `planRestore`. */
export interface PlanOptions<R, U = unknown> extends Omit<DateTextOptions, 'timeZone'> {
  /** The Gantt's `fields`. What they map is compared; baselines are not. */
  readonly fields: GanttFields<R>;
  /** The store's `getId`. */
  readonly getId: (record: R) => Id;
  /** The Gantt's and the scheduler's `calendar`, `calendars` and `inheritCalendar`. */
  readonly calendar: WorkCalendar;
  readonly calendars?: ReadonlyMap<string, WorkCalendar>;
  readonly inheritCalendar?: boolean;
  /** The Gantt's `resources`: their names, and which of them still exist for `planRestore`. */
  readonly resources?: GanttResources<U>;
  /** The zone time fields are read in. Default: the runtime's. */
  readonly zone?: string;
  /** Values of the app's own to compare too, such as a cost, as the columns of its task table. */
  readonly columns?: readonly Pick<ColumnDef<R>, 'id' | 'header' | 'value' | 'format'>[];
  /** The day and week a length is written in. Default 8 hours, 5 days. */
  readonly workDay?: WorkDay;
  readonly messages?: Partial<GanttMessages & PlanMessages>;
}

/** `moved`: its start or end is another. `changed`: its dates are the same and something else is not. */
export type PlanChangeKind = 'added' | 'removed' | 'moved' | 'changed';

/** What a change can be about. `dates` is a task's start and end, which `planDiff` gives as `from` and `to`. */
export type PlanField =
  | 'name'
  | 'kind'
  | 'parent'
  | 'dates'
  | 'duration'
  | 'segments'
  | 'progress'
  | 'constraint'
  | 'secondConstraint'
  | 'calendar'
  | 'deadline'
  | 'manual'
  | 'active'
  | 'actualStart'
  | 'actualEnd'
  | 'remaining'
  | 'work'
  | 'fixed'
  | 'projectKey'
  | 'predecessors'
  | 'assignments';

/**
 * One value that differs. Without `before` it is new, without `after` it is gone. `predecessors` and `assignments` give
 * one entry for each link (`Predecessor`) and each resource (`Assignment`) that differs.
 */
export interface PlanFieldChange {
  /** A `PlanField`, or the `id` of one of `PlanOptions.columns`. */
  readonly field: PlanField | (string & {});
  readonly before?: unknown;
  readonly after?: unknown;
}

/** What is different about one task. */
export interface PlanChange<R> {
  readonly id: Id;
  readonly kind: PlanChangeKind;
  /** The record in each version; absent where the task is not in it. */
  readonly before?: R;
  readonly after?: R;
  /** Its dates in each version, as the Gantt draws them; absent where it has none. */
  readonly from?: TaskSpan;
  readonly to?: TaskSpan;
  /** Everything else that differs. Empty for an added and a removed task. */
  readonly fields: readonly PlanFieldChange[];
}

/** A list of records as the readers take one. */
class Version<R> implements RowSource<R> {
  readonly records = new Map<Id, R>();
  constructor(list: readonly R[], getId: (record: R) => Id) {
    for (const r of list) this.records.set(getId(r), r);
  }
  ids = (): readonly Id[] => [...this.records.keys()];
  get = (id: Id): R | undefined => this.records.get(id);
}

interface Read<R> {
  readonly version: Version<R>;
  readonly reader: TaskReader<R>;
  readonly spans: ReadonlyMap<Id, TaskSpan>;
}
function readPlan<R, U>(list: readonly R[], o: PlanOptions<R, U>): Read<R> {
  const version = new Version(list, o.getId);
  const reader = taskReader(o.fields, o.calendar, o.calendars, o.zone, o.resources, o.inheritCalendar ? version.get : undefined);
  return { version, reader, spans: readSpans(version, reader, 'stored') };
}

/** `main` with what only `other` has put after the one that stands before it there, so a task that is gone keeps its place. */
function merged(main: readonly Id[], other: readonly Id[]): Id[] {
  const has = new Set(main);
  const after = new Map<Id | undefined, Id[]>();
  let last: Id | undefined;
  for (const id of other) {
    if (has.has(id)) last = id;
    else if (after.has(last)) after.get(last)!.push(id);
    else after.set(last, [id]);
  }
  return [...(after.get(undefined) ?? []), ...main.flatMap((id) => [id, ...(after.get(id) ?? [])])];
}

/** The values of `r` that a version compares one by one. A summary's length and work follow its tasks. */
function valuesOf<R>({ reader }: Read<R>, r: R): Partial<Record<PlanField, unknown>> {
  const { fields, read, times } = reader;
  const kind = reader.kind(r);
  const actual = times.actual(r);
  const held = <V>(field: unknown): V | undefined => (typeof field === 'function' ? (field as (r: R) => V | undefined)(r) : read<V>(r, field as keyof R)) ?? undefined;
  const constraint = held<Constraint>(fields.constraint);
  return {
    name: held(fields.name),
    kind,
    parent: held(fields.parent),
    ...(kind === 'task' && { duration: times.duration(r), work: held(fields.work) }),
    progress: held(fields.progress),
    // As soon as possible is what a task without a constraint does.
    constraint: constraint?.type === 'ASAP' ? undefined : constraint,
    secondConstraint: held(fields.secondConstraint),
    calendar: held(fields.calendar),
    deadline: times.minute(fields.deadline, r, true),
    manual: times.manual(r),
    active: times.active(r),
    actualStart: actual?.start,
    actualEnd: actual?.end,
    remaining: actual?.remaining,
    fixed: held(fields.fixed),
    projectKey: held(fields.projectKey),
  };
}

/** The items of two lists that differ, matched by what `of` says they are about: the second of two alike by its place. */
function listChanges<T extends object>(field: PlanField, a: readonly T[], b: readonly T[], of: (item: T) => Id, plain: (item: T) => object): PlanFieldChange[] {
  const keyed = (list: readonly T[]): Map<string, T> => {
    const out = new Map<string, T>();
    for (const item of list) {
      let n = 0;
      let key: string;
      do key = JSON.stringify([of(item), n++]);
      while (out.has(key));
      out.set(key, item);
    }
    return out;
  };
  const [was, now] = [keyed(a), keyed(b)];
  const out: PlanFieldChange[] = [];
  for (const [key, before] of was) {
    const after = now.get(key);
    if (after === undefined) out.push({ field, before });
    else if (!sameValue(present(plain(before)), present(plain(after)))) out.push({ field, before, after });
  }
  for (const [key, after] of now) if (!was.has(key)) out.push({ field, after });
  return out;
}
/** `o` without the keys that hold undefined, which JSON drops. */
const present = (o: object): object => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
/** Whether two records hold the same, one of them read back from JSON or not. */
const sameRecord = (a: unknown, b: unknown): boolean => a === b || sameValue(present(a as object), present(b as object));
const plainLink = ({ type = 'FS', lag = 0, lagUnit = 'work', ...p }: Predecessor): object => ({ ...p, type, lag, ...(lag !== 0 && { lagUnit }) });
const plainAssignment = (a: Assignment): object => ({ ...a, units: a.units ?? 1 });

const sameDates = (a: TaskSpan | undefined, b: TaskSpan | undefined): boolean => a?.start === b?.start && a?.end === b?.end;

function diffRead<R, U>(a: Read<R>, b: Read<R>, o: PlanOptions<R, U>): PlanChange<R>[] {
  const out: PlanChange<R>[] = [];
  for (const id of merged(b.version.ids(), a.version.ids())) {
    const before = a.version.get(id);
    const after = b.version.get(id);
    const from = a.spans.get(id);
    const to = b.spans.get(id);
    const spans = { ...(from && { from }), ...(to && { to }) };
    if (before === undefined) out.push({ id, kind: 'added', after: after!, ...spans, fields: [] });
    else if (after === undefined) out.push({ id, kind: 'removed', before, ...spans, fields: [] });
    else {
      const fields: PlanFieldChange[] = [];
      const compare = (field: string, x: unknown, y: unknown): void => {
        if (!sameValue(x, y)) fields.push({ field, ...(x !== undefined && { before: x }), ...(y !== undefined && { after: y }) });
      };
      const [was, now] = [valuesOf(a, before), valuesOf(b, after)];
      for (const field of new Set([...Object.keys(was), ...Object.keys(now)]) as Set<PlanField>) {
        // A length in another unit is another length, whatever its number of minutes.
        if (field === 'duration' && a.reader.clocked(before) !== b.reader.clocked(after) && sameValue(was.duration, now.duration)) fields.push({ field, before: was.duration, after: now.duration });
        else compare(field, was[field], now[field]);
      }
      const moved = !sameDates(from, to);
      // Segments that went along with the whole task are no change of their own.
      if (!moved || from?.segments?.length !== to?.segments?.length) compare('segments', from?.segments, to?.segments);
      fields.push(...listChanges('predecessors', a.reader.times.predecessors(before) ?? [], b.reader.times.predecessors(after) ?? [], (p) => p.source, plainLink));
      fields.push(...listChanges('assignments', a.reader.assignments(before), b.reader.assignments(after), (x) => x.resource, plainAssignment));
      for (const c of o.columns ?? []) compare(c.id, c.value?.(before) ?? undefined, c.value?.(after) ?? undefined);
      if (moved || fields.length) out.push({ id, kind: moved ? 'moved' : 'changed', before, after, ...spans, fields });
    }
  }
  return out;
}

/**
 * What changed from the version `before` to the version `after`, a task at a time, in the order of `after` with the
 * removed tasks where they were. Two versions that read the same give an empty list, whatever they hold in fields that
 * are neither mapped nor in `columns`. The order of the tasks is not compared. Reads the two lists and nothing else.
 */
export function planDiff<R, U = unknown>(before: readonly R[], after: readonly R[], options: PlanOptions<R, U>): readonly PlanChange<R>[] {
  return diffRead(readPlan(before, options), readPlan(after, options), options);
}

/**
 * The dates of every task of a version, as the Gantt draws them: for `fields.baselines`, which then draws the version
 * under the bars, and as it is for `Gantt.setAlternative`.
 */
export function planSpans<R, U = unknown>(version: readonly R[], options: PlanOptions<R, U>): ReadonlyMap<Id, TaskSpan> {
  return readPlan(version, options).spans;
}

/** A row of `planTable`: a task that changed, or under it one value that did. */
export interface PlanRow {
  /** The task's own id on its row; a value's row has an id of its own. */
  readonly id: Id;
  readonly task: Id;
  /** The task's row, on a value's. */
  readonly parent?: Id;
  readonly field?: PlanFieldChange['field'];
  readonly kind: PlanChangeKind;
  /** The task's name, or what the value is. */
  readonly name: string;
  readonly before: string;
  readonly after: string;
}

export interface PlanTable<R> {
  /** What `planDiff` gives for the two versions. */
  readonly changes: readonly PlanChange<R>[];
  readonly rows: readonly PlanRow[];
  /** The Grid's `source`, `query` and `columns`. The grid is read-only. */
  readonly source: GridSource<PlanRow>;
  readonly query: RowQuery<PlanRow>;
  readonly columns: readonly ColumnDef<PlanRow>[];
}

/** The changes from `before` to `after` as rows and columns of a Grid: a row for each task, over a row for each value. */
export function planTable<R, U = unknown>(before: readonly R[], after: readonly R[], options: PlanOptions<R, U>): PlanTable<R> {
  const [a, b] = [readPlan(before, options), readPlan(after, options)];
  const changes = diffRead(a, b, options);
  const text = planText(options, [b, a]);
  const rows: PlanRow[] = [];
  for (const c of changes) {
    // The dates of a task that kept them are no change to read.
    const same = c.kind === 'changed';
    rows.push({ id: c.id, task: c.id, kind: c.kind, name: text.name(c.id), before: same ? '' : text.dates(c.before, c.from), after: same ? '' : text.dates(c.after, c.to) });
    c.fields.forEach((f, i) => {
      let was = f.before === undefined ? '' : text.value(f.field, f.before, c.before!, a);
      let now = f.after === undefined ? '' : text.value(f.field, f.after, c.after!, b);
      // Two assignments that read alike differ in when they work, so the work each books is said too.
      if (was === now && f.field === 'assignments') [was, now] = [text.booked(was, f.before as Assignment, c.before!, c.from, a), text.booked(now, f.after as Assignment, c.after!, c.to, b)];
      const kind = f.before === undefined ? 'added' : f.after === undefined ? 'removed' : 'changed';
      rows.push({ id: JSON.stringify([c.id, f.field, i]), task: c.id, parent: c.id, field: f.field, kind, name: text.field(f.field), before: was, after: now });
    });
  }
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ids = [...byId.keys()];
  const { msg } = text;
  return {
    changes,
    rows,
    source: { ids: () => ids, get: (id) => byId.get(id), subscribe: () => () => {} },
    query: { parent: (r) => r.parent },
    columns: [
      { id: 'task', header: msg.taskField, value: (r) => r.name, width: 220 },
      { id: 'change', header: msg.planColumn('change'), value: (r) => msg.planChange(r.kind), width: 110 },
      { id: 'before', header: msg.planColumn('before'), value: (r) => r.before, width: 260 },
      { id: 'after', header: msg.planColumn('after'), value: (r) => r.after, width: 260 },
    ],
  };
}

/** Names and values in words, read from the first of `reads` that has them. */
function planText<R, U>(o: PlanOptions<R, U>, reads: readonly Read<R>[]) {
  const msg = { ...DEFAULT_MESSAGES, ...DEFAULT_PLAN_MESSAGES, ...o.messages };
  const day = o.workDay ?? { hoursPerDay: 8, daysPerWeek: 5 };
  const number = new Intl.NumberFormat(o.locale, { maximumFractionDigits: 4 });
  const percent = new Intl.NumberFormat(o.locale, { style: 'percent', maximumFractionDigits: 2 });
  const yearOf = (t: Minute): number => civilFromMinute(t).year;
  const years = new Set(reads.flatMap(({ spans }) => [...spans.values()].flatMap((s) => [yearOf(s.start), yearOf(s.end)])));
  /** How dates are written: with the year too, unless all of the plan is in the one year `dates` are in. */
  const format = (days: boolean, ...dates: readonly Minute[]): Intl.DateTimeFormat =>
    dateText(o, { month: 'short', day: 'numeric', ...(!days && { hour: 'numeric', minute: '2-digit' }), ...((years.size > 1 || dates.some((t) => !years.has(yearOf(t)))) && { year: 'numeric' }) });
  const name = (id: Id): string => {
    for (const { version, reader } of reads) {
      const r = version.get(id);
      const found = r === undefined ? undefined : reader.read<string>(r, o.fields.name);
      if (found !== undefined) return found;
    }
    return String(id);
  };
  const resource = (id: Id): string => {
    const u = o.resources?.records.get(id);
    return (u === undefined ? undefined : o.resources?.name?.(u)) ?? String(id);
  };
  const work = (minutes: number): string => formatDuration(minutes, { basis: 'work', ...day }, msg.units);
  /** A date of a task that holds days alone is a day, and as an end the last one in it. */
  const range = (start: Minute, end: Minute, days: boolean): string => {
    const last = days && end > start ? end - 1 : end;
    return format(days, start, end).formatRange(start * 60_000, last * 60_000);
  };
  const when = (t: Minute, r: R, end = false): string => {
    const days = reads[0]!.reader.dateOnly(r) && t % 1440 === 0;
    return format(days, t).format((days && end ? t - 1 : t) * 60_000);
  };
  const shown = (r: R | undefined, span: TaskSpan | undefined): string => (r === undefined || span === undefined ? '' : range(span.start, span.end, reads[0]!.reader.dateOnly(r)));
  const known = (field: string): field is PlanField => !o.columns?.some((c) => c.id === field);
  const field = (f: string): string => (known(f) ? msg.planField(f) : (o.columns!.find((c) => c.id === f)!.header ?? f));
  const value = (f: string, v: unknown, r: R, { reader }: Read<R>): string => {
    if (!known(f)) {
      const c = o.columns!.find((x) => x.id === f)!;
      return c.format?.(v as Scalar, r) ?? String(v);
    }
    switch (f) {
      case 'parent':
        return name(v as Id);
      case 'kind':
        return msg.legend(v as TaskSpan['kind']);
      case 'duration':
        return reader.clocked(r) ? formatElapsed(v as number, { units: msg.units, elapsed: msg.elapsed }) : work(v as number);
      case 'work':
      case 'remaining':
        return work(v as number);
      case 'progress':
        return percent.format(v as number);
      case 'constraint':
      case 'secondConstraint': {
        const c = v as Constraint;
        return `${msg.constraintName(c.type)}${'date' in c ? ` ${when(c.date, r, c.type[0] === 'F' || c.type === 'MFO')}` : ''}`;
      }
      case 'calendar':
        return msg.calendarName(v as string);
      case 'deadline':
      case 'actualEnd':
        return when(v as Minute, r, true);
      case 'actualStart':
        return when(v as Minute, r);
      case 'manual':
      case 'active':
        return msg.planFlag(v as boolean);
      case 'fixed':
        return v === 'units' ? msg.unitsField : msg.planField(v as Exclude<FixedValue, 'units'>);
      case 'segments':
        return (v as readonly Segment[]).map((s) => range(s.start, s.end, false)).join(', ');
      case 'predecessors':
        return formatPredecessors([v as Predecessor], { of: name, id: () => undefined }, { ...day, units: msg.units, elapsed: msg.elapsed });
      case 'assignments':
        return `${resource((v as Assignment).resource)}${UNITS((v as Assignment).units ?? 1)}`;
      default:
        return typeof v === 'number' ? number.format(v) : String(v);
    }
  };
  const booked = (said: string, x: Assignment, r: R, span: TaskSpan | undefined, { reader }: Read<R>): string => (span ? `${said}, ${work(Math.round(bookedWork(span, x, reader.calendarOf(r))))}` : said);
  return { msg, name, resource, dates: shown, field, value, booked };
}

export interface PlanRestoreOptions<R> {
  /**
   * Which tasks to put back as the version has them: one that is gone comes back, and one the version does not have is
   * removed. Default: all, so the plan is that version again.
   */
  readonly ids?: Iterable<Id>;
  /** As in the Gantt: `true` locks every task, a function the ones it answers true for. They stay as they are. */
  readonly readOnly?: boolean | ((record: R) => boolean);
  /**
   * The record to write for a task both hold. Default: the version's. An app that keeps more in a record than its plan,
   * such as a count of comments or the revision of a server, takes that from `now`.
   */
  readonly merge?: (kept: R, now: R) => R;
}

/** One thing of a version that is not as it was after `planRestore`, and why. */
export type PlanLeft = { readonly task: Id; /** This in the words of `messages`. */ readonly text: string } & (
  | { /** The task a link came from is gone: the link is left out. */ readonly kind: 'link'; readonly source: Id }
  | { /** The resource is not in `resources` any more: the assignment is left out. */ readonly kind: 'assignment'; readonly resource: Id }
  | { /** The summary it was under is gone: it has none. */ readonly kind: 'parent'; readonly parent: Id }
  | { /** The summary it was under is under it now: it keeps the one it has. */ readonly kind: 'loop'; readonly parent: Id }
  | { /** The version does not have it, but tasks under it stay, so it does too. */ readonly kind: 'children' }
  | { /** `readOnly` locks it. */ readonly kind: 'locked' }
  | { /** The automatic schedule gave it other dates or values, such as after a predecessor that ends later now. */ readonly kind: 'schedule'; readonly fields: readonly PlanFieldChange['field'][] }
);

/** Why nothing was put back: the schedule or an overlap hook refused it, or it would move a task that is locked. */
export type PlanRefusal = Refusal | { readonly kind: 'overlap'; readonly task: Id; readonly resource: Id; readonly start: Minute; readonly end: Minute } | { readonly kind: 'locked'; readonly task: Id };

export type PlanRestoreResult =
  | {
      readonly ok: true;
      /** The tasks it wrote, added or removed. */
      readonly restored: readonly Id[];
      /** The other tasks whose records changed with them, such as the ones the schedule moved. */
      readonly moved: readonly Id[];
      readonly left: readonly PlanLeft[];
      /** What it did in one sentence, for a live region. */
      readonly text: string;
    }
  | { readonly ok: false; readonly refusal: PlanRefusal; readonly text: string };

/** Thrown from inside the transaction, so the store stays as it is. */
class Locked extends Error {
  readonly task: Id;
  constructor(task: Id) {
    super('locked');
    this.task = task;
  }
}

/**
 * Puts a version, or `ids` of it, back into the store in one transaction, which is one undo step. An `autoSchedule` on
 * the store schedules it as it does any edit, so the tasks that follow move, and what the version had but the plan
 * cannot hold now comes back in `left`. When the schedule refuses the whole, nothing is written. Tasks that come back
 * stand where they were; the order of the others is not put back.
 */
export function planRestore<R, U = unknown>(store: Store<R>, version: readonly R[], options: PlanOptions<R, U> & PlanRestoreOptions<R>): PlanRestoreResult {
  const { fields } = options;
  const kept = readPlan(version, options);
  const ids = store.ids();
  const live = readPlan(ids.map((id) => store.get(id)!), options);
  const { reader } = live;
  const text = planText(options, [live, kept]);
  const { msg } = text;
  const locked = (r: R): boolean => (typeof options.readOnly === 'function' ? options.readOnly(r) : options.readOnly === true);
  const left: PlanLeft[] = [];
  const leave = (task: Id, kind: 'children' | 'locked'): void => void left.push({ task, kind, text: msg.planLeft({ kind, task: text.name(task) }) });

  /** The plan as it is to be. */
  const next = new Map<Id, R>(ids.map((id) => [id, store.get(id) as R]));
  const put = new Set<Id>();
  const gone = new Set<Id>();
  for (const id of new Set(options.ids ?? [...ids, ...kept.version.ids()])) {
    const was = kept.version.get(id);
    const now = store.get(id);
    if (was === undefined && now === undefined) continue;
    const r = was === undefined || now === undefined ? was : options.merge ? options.merge(was, now) : was;
    if (r !== undefined && now !== undefined && sameRecord(r, now)) put.add(id);
    else if (locked((now ?? was) as R)) leave(id, 'locked');
    else if (r === undefined) gone.add(id);
    else {
      next.set(id, r as R);
      put.add(id);
    }
  }

  const parentOf = (r: R | undefined): Id | undefined => (r === undefined ? undefined : reader.read<Id>(r, fields.parent));
  const setParent = (id: Id, parent: Id | undefined): void => void next.set(id, writeField<R, Id>(next.get(id) as R, fields.parent as never, parent));
  /** Whether the summaries over `id` come back to it. */
  const loops = (id: Id): boolean => {
    const seen = new Set<Id>();
    for (let p = parentOf(next.get(id)); p !== undefined && !seen.has(p); p = parentOf(next.get(p))) {
      if (p === id) return true;
      seen.add(p);
    }
    return false;
  };
  // The plan as it stands has no loop, so each one has a task put back in it, and taking back its move ends it.
  for (let again = true; again; ) {
    again = false;
    for (const id of put) {
      const parent = parentOf(next.get(id));
      const now = parentOf(store.get(id));
      if (parent === undefined || parent === now || !loops(id)) continue;
      setParent(id, now);
      left.push({ task: id, kind: 'loop', parent, text: msg.planLeft({ kind: 'loop', task: text.name(id), other: text.name(parent) }) });
      again = true;
    }
  }
  for (let again = true; again; ) {
    again = false;
    const parents = new Set([...next].flatMap(([id, r]) => (gone.has(id) ? [] : [parentOf(r)])));
    for (const id of gone) {
      if (!parents.has(id)) continue;
      gone.delete(id);
      leave(id, 'children');
      again = true;
    }
  }
  for (const id of gone) next.delete(id);

  /** Whether one of the versions has the task and the plan will not: an id neither has names a task the app did not load. */
  const lost = (id: Id): boolean => !next.has(id) && (store.has(id) || kept.version.records.has(id));
  const assigned = fields.assignments === undefined ? undefined : assignmentField(fields.assignments);
  for (const [id, r] of next) {
    const links = reader.times.predecessors(r);
    const mine = put.has(id);
    if (links?.some((p) => lost(p.source))) {
      if (mine) for (const { source } of links) if (lost(source)) left.push({ task: id, kind: 'link', source, text: msg.planLeft({ kind: 'link', task: text.name(id), other: text.name(source) }) });
      if (typeof fields.predecessors !== 'function' && (mine || !locked(r))) next.set(id, writeField<R, readonly Predecessor[]>(r, fields.predecessors as never, links.filter((p) => !lost(p.source))));
    }
    if (!mine) continue;
    const parent = parentOf(r);
    if (parent !== undefined && lost(parent)) {
      setParent(id, undefined);
      left.push({ task: id, kind: 'parent', parent, text: msg.planLeft({ kind: 'parent', task: text.name(id), other: text.name(parent) }) });
    }
    if (!assigned || !options.resources) continue;
    const list = assigned.read(r);
    const held = list.filter((a) => options.resources!.records.get(a.resource) !== undefined);
    if (held.length === list.length) continue;
    next.set(id, assigned.write(next.get(id) as R, held));
    for (const a of list) if (!held.includes(a)) left.push({ task: id, kind: 'assignment', resource: a.resource, text: msg.planLeft({ kind: 'assignment', task: text.name(id), other: text.resource(a.resource) }) });
  }

  const order = merged(ids.filter((id) => !gone.has(id)), kept.version.ids().filter((id) => next.has(id)));
  const touched = new Set<Id>(gone);
  const write = (d: Draft<R>): void => {
    for (const id of gone) d.remove(id);
    order.forEach((id, at) => {
      const r = next.get(id) as R;
      const now = store.get(id);
      if (now !== undefined && sameRecord(r, now)) return;
      touched.add(id);
      if (now === undefined) d.add(r, at);
      else d.update(id, () => r);
    });
  };
  // After the schedule's own hook, so it sees the tasks the schedule moves. A summary follows the tasks under it.
  const guard = (_: Draft<R>, changes: readonly Change<R>[]): void => {
    for (const c of changes) if (!touched.has(c.id) && c.before !== undefined && reader.kind(c.before) !== 'summary' && locked(c.before)) throw new Locked(c.id);
  };
  const off = typeof options.readOnly === 'function' ? store.beforeCommit(guard) : undefined;
  let changed: readonly Id[];
  try {
    changed = store.transact(write)?.changes.map((c) => c.id) ?? [];
  } catch (error) {
    if (error instanceof ScheduleRefusal) return { ok: false, refusal: error.refusal, text: msg.refused(error.refusal, text.name) };
    if (error instanceof OverlapRefusal) {
      const { record: task, resource, start, end } = error;
      return { ok: false, refusal: { kind: 'overlap', task, resource, start, end }, text: msg.overlap(text.name(task), text.resource(resource), start, end) };
    }
    if (error instanceof Locked) return { ok: false, refusal: { kind: 'locked', task: error.task }, text: msg.readOnly(text.name(error.task)) };
    throw error;
  } finally {
    off?.();
  }

  const wanted = readPlan([...next.values()], options);
  for (const c of diffRead(wanted, readPlan(store.ids().map((id) => store.get(id)!), options), options)) {
    // A summary's dates are those of the tasks under it, which are said themselves.
    if (!put.has(c.id) || c.after === undefined || reader.kind(c.after) === 'summary') continue;
    const other = [...(c.kind === 'moved' ? ['dates' as const] : []), ...new Set(c.fields.map((f) => f.field))];
    left.push({ task: c.id, kind: 'schedule', fields: other, text: msg.planLeft({ kind: 'schedule', task: text.name(c.id), fields: other.map(text.field) }) });
  }
  const restored = changed.filter((id) => touched.has(id) && (put.has(id) || gone.has(id)));
  const mine = new Set(restored);
  const moved = changed.filter((id) => !mine.has(id));
  return { ok: true, restored, moved, left, text: msg.planRestored(restored.length, moved.length, left.length) };
}
