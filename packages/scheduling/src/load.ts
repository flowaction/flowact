import type { FieldOf, Id, Store } from '@flowact/data';
import { elapsedCalendar, type WorkCalendar } from './calendar.ts';
import { assignmentField, type Assignment, type AssignmentField, type Capacity, type ResourceSource } from './resources.ts';
import type { Segment } from './segments.ts';
import type { Minute } from './time.ts';

/** The time one resource is tied to one task. */
export interface LoadItem {
  readonly units: number;
  readonly start: Minute;
  readonly end: Minute;
  /** The task's calendar. Only its working minutes count. */
  readonly calendar: WorkCalendar;
}

/** `[start, end)` cut where `capacity` changes, each part with the units it has. */
function capacityRuns(capacity: Capacity, start: Minute, end: Minute): readonly (Span & { readonly units: number })[] {
  if (typeof capacity === 'number') return [{ start, end, units: capacity }];
  const cuts = new Set<Minute>([start, end]);
  for (const c of capacity) for (const t of [c.start, c.end]) if (t !== undefined && t > start && t < end) cuts.add(t);
  const at = [...cuts].sort((a, b) => a - b);
  return at.slice(1).map((to, i) => ({ start: at[i]!, end: to, units: capacity.find((c) => (c.start ?? -Infinity) <= at[i]! && (c.end ?? Infinity) > at[i]!)?.units ?? 0 }));
}

/**
 * One resource's booked and available work minutes per period. `periods` are in start order and do not overlap. Load is
 * each item's units times its working minutes inside the period; available is `capacity` times the resource
 * `calendar`'s working minutes in the period, each stretch of a capacity that changes counted with its own units. `overAllocated` says which periods book more than the resource has.
 */
export function resourceLoad(
  items: readonly LoadItem[],
  periods: readonly { readonly start: Minute; readonly end: Minute }[],
  calendar: WorkCalendar,
  capacity: Capacity = 1,
): readonly { readonly load: number; readonly available: number }[] {
  const out = periods.map((p) => ({ load: 0, available: capacityRuns(capacity, p.start, p.end).reduce((sum, c) => sum + (c.units === 0 ? 0 : c.units * calendar.workBetween(c.start, c.end)), 0) }));
  for (const item of items) {
    // The first period that ends after the item starts.
    let lo = 0;
    let hi = periods.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (periods[mid]!.end <= item.start) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < periods.length && periods[i]!.start < item.end; i++) {
      const p = periods[i]!;
      const work = item.calendar.workBetween(p.start > item.start ? p.start : item.start, p.end < item.end ? p.end : item.end);
      if (work > 0) out[i]!.load += item.units * work;
    }
  }
  return out;
}

/**
 * Whether a period's `load` books more than the `available` of `resourceLoad`. A load adds fractional units, so one up
 * to a millionth of a minute above `available` is the float error of that sum and not over-allocation: units of 0.01,
 * 0.2 and 0.79 on an eight-hour day book 480.00000000000006 minutes of 480.
 */
export function overAllocated(load: number, available: number): boolean {
  return load > available + 1e-6;
}

type Span = { readonly start: Minute; readonly end: Minute };

/**
 * Where `assignment` works on a task spanning `task` (a split task: its first segment start to its last segment end).
 * `delay` and `duration` count working minutes of `calendar`, the task's; a delay past the task end leaves no time.
 * Fixed dates come back as stored, an end before the start as no time.
 */
export function assignmentSpan(task: Span, assignment: Assignment, calendar: WorkCalendar): Span {
  if (assignment.start !== undefined) return { start: assignment.start, end: assignment.end < assignment.start ? assignment.start : assignment.end };
  const delay = assignment.delay ?? 0;
  const start = delay > 0 ? calendar.add(task.start, delay) : task.start;
  if (assignment.duration !== undefined) return { start, end: assignment.duration > 0 ? calendar.add(start, assignment.duration) : start };
  return start < task.end ? { start, end: task.end } : { start: task.end, end: task.end };
}

/**
 * `a` cut into one span per phase of `assignment`, in order, each with the units of its phase; after the last phase,
 * the assignment's own units. Phase durations count the working minutes of `calendar`, as `delay` does, so a phase of
 * a split task runs through its gaps. Without phases, `a` whole.
 */
function phaseSpans(a: Span, assignment: Assignment, calendar: WorkCalendar): readonly (Span & { readonly units: number })[] {
  const units = assignment.units ?? 1;
  const phases = assignment.phases;
  if (phases === undefined || phases.length === 0) return [{ ...a, units }];
  const out: (Span & { units: number })[] = [];
  let from = a.start;
  for (const p of phases) {
    if (from >= a.end) return out;
    const grown = p.duration > 0 ? calendar.add(from, p.duration) : from;
    const to = grown < a.end ? grown : a.end;
    if (to > from) out.push({ start: from, end: to, units: p.units });
    from = to;
  }
  if (from < a.end) out.push({ start: from, end: a.end, units });
  return out;
}

/**
 * The load of one assignment on one dated task: its span, one item per phase, each cut to each segment of a split
 * task. None where it has no time.
 */
export function loadItems(span: Span & { readonly segments?: readonly Segment[] }, assignment: Assignment, calendar: WorkCalendar): readonly LoadItem[] {
  const a = assignmentSpan(span, assignment, calendar);
  const out: LoadItem[] = [];
  for (const phase of phaseSpans(a, assignment, calendar)) {
    for (const s of span.segments ?? [phase]) {
      const start = s.start > phase.start ? s.start : phase.start;
      const end = s.end < phase.end ? s.end : phase.end;
      if (start < end) out.push({ units: phase.units, start, end, calendar });
    }
  }
  return out;
}

/**
 * `assignment` with the work it books inside `period` set to `work` minutes, spread evenly over the time it can book
 * there. The phases come back short: neighbours with the same units joined, a last phase equal to the assignment's own
 * `units` dropped, and no `phases` key left when none remains. The assignment comes back as given where it books no
 * time in `period`, so a day off or a gap of a split task cannot take work.
 */
export function setPeriodWork(
  span: Span & { readonly segments?: readonly Segment[] },
  assignment: Assignment,
  calendar: WorkCalendar,
  period: Span,
  work: number,
): Assignment {
  const a = assignmentSpan(span, assignment, calendar);
  const lo = (period.start > a.start ? period.start : a.start) as Minute;
  const hi = (period.end < a.end ? period.end : a.end) as Minute;
  if (lo >= hi) return assignment;
  // The phases hold work minutes of the calendar, as `delay` does; the units spread over the minutes that really book.
  const from = calendar.workBetween(a.start, lo);
  const to = calendar.workBetween(a.start, hi);
  const bookable = (span.segments ?? [{ start: lo, end: hi }]).reduce(
    (n, s) => n + Math.max(0, calendar.workBetween((s.start > lo ? s.start : lo) as Minute, (s.end < hi ? s.end : hi) as Minute)),
    0,
  );
  if (to <= from || bookable <= 0) return assignment;

  const units = assignment.units ?? 1;
  const total = calendar.workBetween(a.start, a.end);
  const runs: { length: number; units: number }[] = [];
  let at = 0;
  for (const p of assignment.phases ?? []) {
    if (at >= total) break;
    const length = Math.min(Math.max(p.duration, 0), total - at);
    if (length > 0) runs.push({ length, units: p.units });
    at += length;
  }
  if (at < total) runs.push({ length: total - at, units });

  const share = work / bookable;
  const out: { length: number; units: number }[] = [];
  at = 0;
  for (const r of runs) {
    const end = at + r.length;
    for (const [s, e, u] of [[at, Math.min(end, from), r.units], [Math.max(at, from), Math.min(end, to), share], [Math.max(at, to), end, r.units]] as const) {
      if (e <= s) continue;
      const last = out.at(-1);
      if (last?.units === u) last.length += e - s;
      else out.push({ length: e - s, units: u });
    }
    at = end;
  }
  while (out.at(-1)?.units === units) out.pop();
  if (out.length > 0) return { ...assignment, phases: out.map((r) => ({ duration: r.length, units: r.units })) };
  if (assignment.phases === undefined) return assignment;
  const { phases: _dropped, ...rest } = assignment;
  return rest;
}

/** Units sums of fractional units are compared with this slack. */
const EPSILON = 1e-9;

/** A stretch of the resource's working time in which the booked units do not change, and how many of them `added` books. */
interface Booked extends Span {
  readonly units: number;
  readonly added: number;
}

/**
 * The working time of `calendar` in `range`, cut where the booked units change. An item books its units at each minute
 * it covers that its own calendar works: at an instant, not summed over a cell.
 */
function booked(items: readonly LoadItem[], added: readonly LoadItem[], calendar: WorkCalendar, range: Span): Booked[] {
  const steps = new Map<number, [units: number, added: number]>();
  const book = (list: readonly LoadItem[], mine: number): void => {
    for (const it of list) {
      const s = Math.max(it.start, range.start) as Minute;
      const e = Math.min(it.end, range.end) as Minute;
      if (s >= e || it.units === 0) continue;
      for (const [a, b] of it.calendar.workingIntervals(s, e)) {
        for (const [t, u] of [[a, it.units], [b, -it.units]] as const) {
          const step = steps.get(t) ?? [0, 0];
          step[0] += u;
          step[1] += u * mine;
          steps.set(t, step);
        }
      }
    }
  };
  book(items, 0);
  book(added, 1);
  const at = [...steps.keys()].sort((a, b) => a - b);
  const out: Booked[] = [];
  let k = 0;
  let units = 0;
  let mine = 0;
  const pass = (): void => {
    const [u, m] = steps.get(at[k++]!)!;
    units += u;
    mine += m;
  };
  for (const [ws, we] of calendar.workingIntervals(range.start, range.end)) {
    while (k < at.length && at[k]! <= ws) pass();
    let from = ws;
    while (k < at.length && at[k]! < we) {
      const t = at[k]! as Minute;
      if (t > from) out.push({ start: from, end: t, units, added: mine });
      from = t;
      pass();
    }
    out.push({ start: from, end: we, units, added: mine });
  }
  return out;
}

/** `list` cut where `capacity` changes, each part with the units left of it: negative when more is booked. */
const withRoom = (list: readonly Booked[], capacity: Capacity): readonly (Booked & { readonly room: number })[] =>
  list.flatMap((b) => capacityRuns(capacity, b.start, b.end).map((c) => ({ ...b, start: c.start, end: c.end, room: c.units - b.units })));

/** Appends `run` to `runs`, joined to the last run when it starts where that one ends. */
function join(runs: Span[], run: Span): void {
  const last = runs.at(-1);
  if (last?.end === run.start) runs[runs.length - 1] = { start: last.start, end: run.end };
  else runs.push({ start: run.start, end: run.end });
}

/**
 * The longest spans in `range` where the resource `calendar` works and `capacity` less the units `items` book at that
 * instant leaves at least `need`, in start order.
 */
export function freeRuns(items: readonly LoadItem[], calendar: WorkCalendar, capacity: Capacity, need: number, range: Span): readonly Span[] {
  const out: Span[] = [];
  for (const b of withRoom(booked(items, [], calendar, range), capacity)) if (b.room >= need - EPSILON) join(out, b);
  return out;
}

/**
 * The first span where `added` books the resource and, with `items`, more units than `capacity` at once, in the
 * resource `calendar`'s working time. Undefined when there is none.
 */
export function overlapOf(items: readonly LoadItem[], added: readonly LoadItem[], calendar: WorkCalendar, capacity: Capacity): Span | undefined {
  if (added.length === 0) return undefined;
  const range = { start: Math.min(...added.map((a) => a.start)) as Minute, end: Math.max(...added.map((a) => a.end)) as Minute };
  const out: Span[] = [];
  for (const b of withRoom(booked(items, added, calendar, range), capacity)) {
    if (b.added > EPSILON && b.room < -EPSILON) join(out, b);
    else if (out.length > 0) break;
  }
  return out[0];
}

/** What `refuseOverlap` reads from the store's records and resources. */
export interface OverlapOptions<R, U> {
  /** The resources assignments name, with their capacity (default 1) and calendar key. An unknown resource is not checked. */
  readonly resources: ResourceSource<U>;
  /** Resource calendars by the key `resources.calendar` gives. A resource with none, or an unknown key, works around the clock. */
  readonly calendars?: ReadonlyMap<string, WorkCalendar>;
  readonly assignments: FieldOf<R, readonly Assignment[] | undefined> | AssignmentField<R>;
  /** The record's time in minutes, with the segments of a split task. Undefined books nothing. */
  span(record: R): { readonly start: Minute; readonly end: Minute; readonly segments?: readonly Segment[] } | undefined;
  /**
   * The task calendar whose working minutes book the resource. Default around the clock, so an all-day event books the
   * resource for the whole of each day it covers.
   */
  calendar?(record: R): WorkCalendar | undefined;
}

/** A wall-clock minute as `YYYY-MM-DDTHH:MM`. */
const iso = (m: Minute): string => new Date(m * 60_000).toISOString().slice(0, 16);

/** Thrown out of `store.transact` when `refuseOverlap` refused the transaction. The store is unchanged. */
export class OverlapRefusal extends Error {
  readonly code = 'overlap';
  /** The record whose new time or assignments overbook. */
  readonly record: Id;
  readonly resource: Id;
  /** The first span where the resource is booked past its capacity at once. */
  readonly start: Minute;
  readonly end: Minute;
  constructor(record: Id, resource: Id, start: Minute, end: Minute) {
    super(`edit books resource ${String(resource)} past its capacity at once from ${iso(start)} to ${iso(end)}`);
    this.name = 'OverlapRefusal';
    this.record = record;
    this.resource = resource;
    this.start = start;
    this.end = end;
  }
}

/**
 * Refuses, from a `beforeCommit` hook on `store`, a user transaction that books a resource past its capacity at an
 * instant (`overlapOf`), whatever component or API call wrote it: `transact` throws `OverlapRefusal`. A recurring
 * record is not expanded: it books only its `span`, so a booking over a later occurrence is saved. Only the
 * resources whose bookings a changed record changes are checked, so an overlap the store already holds does not block
 * an unrelated edit. Loads are not checked. Returns a function that removes the hook.
 */
export function refuseOverlap<R, U>(store: Store<R>, options: OverlapOptions<R, U>): () => void {
  const field = assignmentField(options.assignments);
  const res = options.resources;
  /** The load items `record` books, by resource. */
  const bookings = (record: R | undefined): Map<Id, LoadItem[]> => {
    const out = new Map<Id, LoadItem[]>();
    const span = record === undefined ? undefined : options.span(record);
    if (span === undefined) return out;
    const calendar = options.calendar?.(record!) ?? elapsedCalendar;
    for (const a of field.read(record!)) out.set(a.resource, [...(out.get(a.resource) ?? []), ...loadItems(span, a, calendar)]);
    return out;
  };
  const same = (a: readonly LoadItem[] = [], b: readonly LoadItem[] = []): boolean =>
    a.length === b.length && a.every((x, i) => x.start === b[i]!.start && x.end === b[i]!.end && x.units === b[i]!.units && x.calendar === b[i]!.calendar);
  return store.beforeCommit((draft, changes, origin) => {
    if (origin !== 'user') return;
    const checks: [Id, Id, LoadItem[]][] = [];
    for (const c of changes) {
      const now = bookings(draft.get(c.id));
      const was = bookings(c.before);
      for (const [resource, items] of now) if (!same(items, was.get(resource))) checks.push([c.id, resource, items]);
    }
    if (checks.length === 0) return;
    // Limit: a scan of every record per checked commit; a per-resource interval index if stores reach many thousands.
    const ids = new Set([...store.ids(), ...changes.map((c) => c.id)]);
    const all = new Map<Id, Map<Id, LoadItem[]>>();
    for (const id of ids) all.set(id, bookings(draft.get(id)));
    for (const [record, resource, items] of checks) {
      const u = res.records.get(resource);
      if (u === undefined) continue;
      const others: LoadItem[] = [];
      for (const [id, b] of all) if (id !== record) others.push(...(b.get(resource) ?? []));
      const key = res.calendar?.(u);
      const calendar = (key === undefined ? undefined : options.calendars?.get(key)) ?? elapsedCalendar;
      const run = overlapOf(others, items, calendar, res.capacity?.(u) ?? 1);
      if (run) throw new OverlapRefusal(record, resource, run.start, run.end);
    }
  });
}
