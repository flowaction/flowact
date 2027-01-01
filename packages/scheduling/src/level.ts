import type { Id } from '@flowact/data';
import type { Preview, Predecessor, Refusal, TaskKind } from './auto-schedule.ts';
import type { WorkCalendar } from './calendar.ts';
import { loadItems, overAllocated, resourceLoad, type LoadItem } from './load.ts';
import type { Assignment, Capacity } from './resources.ts';
import type { Constraint, ScheduledTask } from './schedule.ts';
import type { Segment } from './segments.ts';
import type { Minute } from './time.ts';

type Span = { readonly start: Minute; readonly end: Minute };
type Ready = { readonly id: Id; readonly seq: number; readonly at: Span | undefined; readonly target: boolean };

/** A binary min-heap under `less`. */
function heap<T>(less: (a: T, b: T) => boolean) {
  const xs: T[] = [];
  const swap = (i: number, j: number) => ([xs[i], xs[j]] = [xs[j]!, xs[i]!]);
  return {
    push(x: T) {
      let i = xs.push(x) - 1;
      while (i > 0 && less(xs[i]!, xs[(i - 1) >> 1]!)) {
        swap(i, (i - 1) >> 1);
        i = (i - 1) >> 1;
      }
    },
    pop(): T | undefined {
      const top = xs[0];
      const last = xs.pop()!;
      if (xs.length === 0) return top;
      xs[0] = last;
      for (let i = 0; ; ) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < xs.length && less(xs[c]!, xs[m]!)) m = c;
        if (m === i) return top;
        swap(i, m);
        i = m;
      }
    },
  };
}

export interface LevelRequest<R> {
  /** Cells over-allocation is judged in, as in `resourceLoad`: in start order, not overlapping. They span the leveling range. */
  readonly periods: readonly Span[];
  /** Resources to level. Default: every resource in `AutoScheduleOptions.resources`. */
  readonly resources?: readonly Id[];
  /** A larger number takes its place first. Missing means 0. */
  readonly priority?: (record: R) => number | undefined;
  /** Partial data (`complete: false`) is refused: the load and links of tasks not loaded are unknown. */
  readonly connection?: { readonly complete: boolean };
  /**
   * Delays a task no further than its slack allows, so the finish of the project (each project's own, with `projectKey`)
   * stays. What needs more stays over-allocated. Default false.
   */
  readonly withinSlack?: boolean;
  /** `explainLevel`: the result then says what is still over-allocated and why (`LevelLeft`). */
  readonly explain?: (run: LevelRun) => LevelLeft;
}

/**
 * Why leveling left a task where it is.
 *
 * It never moves a task that has `'started'`, is `'pinned'` by a constraint to a date or a latest one, is `'split'` into
 * segments, or starts `'early'`, before the first period. Of the others, a task with `'capacity'` needs more than its
 * resource has at every place in the periods, by itself. With `'slack'` every place its slack allows is taken
 * (`withinSlack`), with `'schedule'` a place was free and the schedule refused the move there, and with `'range'` no
 * place is free before the last period ends. A `'pushed'` task follows a delayed one past the last period.
 */
export type LevelReason = 'started' | 'pinned' | 'split' | 'early' | 'capacity' | 'slack' | 'schedule' | 'range' | 'pushed';

/** A period in which a resource is still booked past what it has. */
export interface LevelOverload {
  readonly resource: Id;
  readonly start: Minute;
  readonly end: Minute;
  /** Work minutes booked, and those there are. */
  readonly load: number;
  readonly available: number;
  /** The tasks that book it there, in store order. At least one has a reason; one without took its place and fitted. */
  readonly tasks: readonly Id[];
}

export interface LevelLeft {
  /** By resource, then in time order. */
  readonly overloads: readonly LevelOverload[];
  /** For every `unresolved` task, and every other task of `overloads` that leveling does not move. */
  readonly reasons: ReadonlyMap<Id, LevelReason>;
}

/** What one run of leveling found, for `explainLevel` to read. */
export interface LevelRun {
  readonly facts: unknown;
}

interface Facts<R> {
  readonly source: LevelSource<R>;
  readonly periods: readonly Span[];
  readonly cells: ReadonlyMap<Id, { readonly available: readonly number[] }>;
  loads(r: R, at: Span): readonly { readonly resource: Id; readonly from: number; readonly load: readonly number[] }[];
  /** The dates leveling gives. */
  readonly tasks: ReadonlyMap<Id, Span>;
  readonly unresolved: readonly Id[];
  /** Why each target task that found no place did not. */
  readonly stuck: ReadonlyMap<Id, LevelReason>;
}

/** Give it as `LevelRequest.explain`. */
export function explainLevel(run: LevelRun): LevelLeft {
  const { source, periods, cells, loads, tasks, unresolved, stuck } = run.facts as Facts<unknown>;
  const dates = (id: Id) => tasks.get(id) ?? source.dates(source.get(id));
  const found = new Map([...cells].map(([resource, { available }]) => [resource, available.map((a) => ({ available: a, load: 0, tasks: [] as Id[] }))]));
  for (const id of source.ids) {
    const at = dates(id);
    for (const { resource, from, load } of at ? loads(source.get(id), at) : []) {
      load.forEach((l, k) => {
        const cell = found.get(resource)![from + k]!;
        if (l > 0) (cell.load += l), cell.tasks.push(id);
      });
    }
  }
  const overloads = [...found].flatMap(([resource, list]) =>
    list.flatMap((cell, k) => (overAllocated(cell.load, cell.available) ? [{ resource, start: periods[k]!.start, end: periods[k]!.end, ...cell }] : [])),
  );
  /** By itself, `r` overloads a resource wherever it is put. */
  const tooMuch = (r: unknown, at: Span): boolean => {
    const cal = source.calendarOf(r);
    const work = cal.workBetween(at.start, at.end);
    return [at.start, ...periods.flatMap((p) => (p.start > at.start ? [p.start] : []))].every((start) => {
      const end = work > 0 ? cal.add(start, work) : start;
      if (start > at.start && end > periods.at(-1)!.end) return true;
      return loads(r, { start, end }).some(({ resource, from, load }) => load.some((l, k) => l > 0 && overAllocated(l, cells.get(resource)!.available[from + k]!)));
    });
  };
  const late = new Set(unresolved);
  const why = (id: Id): LevelReason | undefined => {
    const r = source.get(id);
    const at = dates(id)!;
    if (source.started(r)) return 'started';
    if (source.constraints(r).some((c) => !MOVABLE.has(c?.type))) return 'pinned';
    if (source.segments(r)) return 'split';
    if (at.start < periods[0]!.start) return 'early';
    const found = stuck.get(id);
    return found ? (tooMuch(r, at) ? 'capacity' : found) : late.has(id) ? 'pushed' : undefined;
  };
  const reasons = new Map<Id, LevelReason>();
  for (const id of new Set([...overloads.flatMap((one) => one.tasks), ...unresolved])) {
    const reason = why(id);
    if (reason) reasons.set(id, reason);
  }
  return { overloads, reasons };
}

export type LevelRefusal =
  | { readonly kind: 'partial-data' }
  | { readonly kind: 'unsupported'; readonly need: 'resources' | 'forward' | 'gaps-preserve' }
  /** `periods` is empty, or has a period with no length, or periods out of order or overlapping. */
  | { readonly kind: 'periods' }
  | { readonly kind: 'unknown-resources'; readonly resources: readonly Id[] }
  /** The schedule refuses: a cycle, or the write `autoSchedule` would refuse. */
  | { readonly kind: 'schedule'; readonly refusal: Refusal };

export type LevelPlan =
  | ({
      readonly ok: true;
      /** Dates of the tasks leveling moves and the tasks they push, as `Preview.tasks`. */
      readonly tasks: ReadonlyMap<Id, Span>;
      /**
       * Target tasks with no place in the range that clears their over-allocation; they stay at their earliest place.
       * Then the tasks loading a target resource that the moves push from ending in the range to ending past it, where
       * no period judges their load; they stay at the pushed place.
       */
      readonly unresolved: readonly Id[];
    } & Partial<LevelLeft>)
  | { readonly ok: false; readonly refusal: LevelRefusal };

export type LevelResult =
  | ({ readonly ok: true; readonly moved: readonly Id[]; readonly unresolved: readonly Id[] } & Partial<LevelLeft>)
  | { readonly ok: false; readonly refusal: LevelRefusal };

/** What leveling reads from the store and the scheduler. The start of each task it moves is `starts`. */
export interface LevelSource<R> {
  readonly ids: readonly Id[];
  get(id: Id): R;
  kind(r: R): TaskKind;
  parent(r: R): Id | undefined;
  dates(r: R): Span | undefined;
  segments(r: R): readonly Segment[] | undefined;
  /** Has an actual date: leveling books its load and never moves it. */
  started(r: R): boolean;
  /** Its constraint and its second one. */
  constraints(r: R): readonly (Constraint | undefined)[];
  predecessors(r: R): readonly Predecessor[] | undefined;
  assignments(r: R): readonly Assignment[];
  calendarOf(r: R): WorkCalendar;
  /** Every scheduled task as the store stands, with its slack, or the cycle refusal. */
  slack(): ReadonlyMap<Id, ScheduledTask<string>> | Refusal;
  /** The resources that exist, with their calendar and capacity. */
  readonly resources: ReadonlyMap<Id, { readonly calendar: WorkCalendar; readonly capacity: Capacity }>;
  /** Tries `id` at `start` on top of the moves kept so far, as `preview` of them all would. */
  move(id: Id, start: Minute): LevelTrial;
  /** Keeps `id` at `start` without trying it. */
  place(id: Id, start: Minute): void;
  preview(starts: ReadonlyMap<Id, Minute>): Preview;
}

/** A move tried on top of the moves kept so far, or refused. A move not kept is dropped at the next `move`. */
export type LevelTrial =
  | {
      readonly ok: true;
      /** The moved task's entry in `Preview.tasks` of the kept moves and this one. */
      readonly got: Span | undefined;
      /** Keeps the move. Returns the entries of that `Preview.tasks` changed since a trial was last kept: dates, or undefined for none. */
      keep(): ReadonlyMap<Id, Span | undefined>;
    }
  | { readonly ok: false };

const MOVABLE = new Set<Constraint['type'] | undefined>([undefined, 'ASAP', 'SNET', 'FNET']);

/**
 * Delays target tasks so that the target resources' load fits their availability in every period. Tasks are placed in
 * link order; among ready target tasks the one with the highest priority, then the least total slack, then the earliest
 * start, then store order goes first. Each target tries its earliest start, then the start of the period after the first
 * one it overloads, and takes the first place that ends in the range, where its load fits and the schedule (with every
 * successor pushed) is not refused. Without one it stays at its earliest start and is unresolved. A task loading a target
 * resource that the moves push to end past the range, having ended in it, is unresolved too.
 */
export function planLeveling<R>(source: LevelSource<R>, request: LevelRequest<R>): (LevelPlan & { ok: false }) | { readonly ok: true; readonly tasks: ReadonlyMap<Id, Span>; readonly unresolved: readonly Id[]; readonly starts: ReadonlyMap<Id, Minute>; readonly left?: LevelLeft | undefined } {
  const refuse = (refusal: LevelRefusal) => ({ ok: false, refusal }) as const;
  const periods = request.periods;
  if (periods.length === 0 || periods.some((p, i) => !(p.start < p.end) || (i > 0 && p.start < periods[i - 1]!.end))) return refuse({ kind: 'periods' });
  const unknown = (request.resources ?? []).filter((id) => !source.resources.has(id));
  if (unknown.length > 0) return refuse({ kind: 'unknown-resources', resources: unknown });
  const slack = source.slack();
  if (!(slack instanceof Map)) return refuse({ kind: 'schedule', refusal: slack as Refusal });
  const targets = new Set(request.resources ?? source.resources.keys());
  const from = periods[0]!.start;
  const to = periods.at(-1)!.end;

  const index = new Map(source.ids.map((id, i) => [id, i]));
  const loadOf = (r: R, at: Span): Map<Id, LoadItem[]> => {
    const out = new Map<Id, LoadItem[]>();
    if (source.kind(r) !== 'task') return out;
    const segments = source.segments(r);
    const span = segments && segments[0]!.start === at.start ? { ...at, segments } : at;
    for (const a of source.assignments(r)) {
      if (!targets.has(a.resource)) continue;
      const items = loadItems(span, a, source.calendarOf(r));
      if (items.length > 0) out.set(a.resource, [...(out.get(a.resource) ?? []), ...items]);
    }
    return out;
  };
  const isTarget = (r: R, at: Span | undefined) =>
    at !== undefined &&
    source.kind(r) === 'task' &&
    source.segments(r) === undefined &&
    !source.started(r) &&
    at.start >= from &&
    source.constraints(r).every((c) => MOVABLE.has(c?.type)) &&
    [...loadOf(r, at).values()].some((items) => items.some((x) => x.start < to && x.end > from));

  /** Per target resource, the load booked so far and the availability in each period. */
  const cells = new Map(
    [...targets].map((id) => {
      const { calendar, capacity } = source.resources.get(id)!;
      return [id, { load: new Array<number>(periods.length).fill(0), available: resourceLoad([], periods, calendar, capacity).map((c) => c.available) }] as const;
    }),
  );
  /** The first period ending after `t`. */
  const periodAt = (t: number) => {
    let lo = 0;
    let hi = periods.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (periods[mid]!.end <= t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  /** Each resource `r` loads at `at`, with the load per period from period `from` on. */
  const loads = (r: R, at: Span) =>
    [...loadOf(r, at)].map(([resource, items]) => {
      const from = periodAt(Math.min(...items.map((x) => x.start)));
      const to = periodAt(Math.max(...items.map((x) => x.end)) - 1) + 1;
      return { resource, cell: cells.get(resource)!, from, load: resourceLoad(items, periods.slice(from, to), source.calendarOf(r), 0).map((c) => c.load) };
    });
  /** The first period the load of `r` at `at` overloads, or -1. */
  const overloads = (r: R, at: Span): number => {
    let first = -1;
    for (const { cell, from, load } of loads(r, at)) {
      const i = load.findIndex((l, k) => l > 0 && overAllocated(cell.load[from + k]! + l, cell.available[from + k]!));
      if (i >= 0 && (first < 0 || from + i < first)) first = from + i;
    }
    return first;
  };

  /**
   * What each task waits for: its own and its ancestors' predecessors, and a summary for its children, since a link into
   * a summary bounds every task under it and a link out of one follows all of them.
   */
  const parentOf = (id: Id) => {
    const p = source.parent(source.get(id));
    return p !== undefined && index.has(p) ? p : undefined;
  };
  const after = new Map<Id, Set<Id>>(source.ids.map((id) => [id, new Set()]));
  for (const id of source.ids) {
    const seen = new Set<Id>();
    for (let a: Id | undefined = id; a !== undefined && !seen.has(a); a = parentOf(a)) {
      seen.add(a);
      for (const p of source.predecessors(source.get(a)) ?? []) if (index.has(p.source) && p.source !== id) after.get(id)!.add(p.source);
    }
    const parent = parentOf(id);
    if (parent !== undefined) after.get(parent)!.add(id);
  }
  const successors = new Map<Id, Id[]>();
  const waiting = new Map<Id, number>();
  for (const [id, sources] of after) {
    waiting.set(id, sources.size);
    for (const p of sources) successors.set(p, [...(successors.get(p) ?? []), id]);
  }
  /** Moving the task moves nothing that loads a resource or can conflict: what follows it is only unconstrained summaries. */
  const quiet = new Map<Id, boolean>();
  const isQuiet = (id: Id): boolean => {
    let q = quiet.get(id);
    if (q === undefined) {
      quiet.set(id, false);
      q = (successors.get(id) ?? []).every((s) => source.kind(source.get(s)) === 'summary' && source.constraints(source.get(s)).every((c) => c === undefined) && isQuiet(s));
      quiet.set(id, q);
    }
    return q;
  };
  const starts = new Map<Id, Minute>();
  const current = new Map<Id, Span>();
  const datesOf = (id: Id) => current.get(id) ?? source.dates(source.get(id));
  const unresolved: Id[] = [];
  /** Why each target task that found no place did not. */
  const stuck = new Map<Id, LevelReason>();
  const priority = (id: Id) => request.priority?.(source.get(id)) ?? 0;

  /**
   * The ready tasks, with the dates and target test each was queued with. A task that is not a target goes first, in the
   * order it became ready; then the target with the highest priority, the least total slack, the earliest start, then
   * store order. An entry whose task left the queue or was queued again since is skipped.
   */
  const live = new Map<Id, Ready>();
  const others = heap<Ready>((a, b) => a.seq < b.seq);
  const targeted = heap<Ready>(
    (a, b) => (priority(b.id) - priority(a.id) || (slack.get(a.id)?.totalSlack ?? Infinity) - (slack.get(b.id)?.totalSlack ?? Infinity) || a.at!.start - b.at!.start || index.get(a.id)! - index.get(b.id)!) < 0,
  );
  let queued = 0;
  const enqueue = (id: Id, seq = queued++) => {
    const at = datesOf(id);
    const entry = { id, seq, at, target: isTarget(source.get(id), at) };
    live.set(id, entry);
    (entry.target ? targeted : others).push(entry);
  };
  const dequeue = () => {
    for (const queue of [others, targeted]) {
      for (let e = queue.pop(); e; e = queue.pop()) {
        if (live.get(e.id) !== e) continue;
        live.delete(e.id);
        return e;
      }
    }
    return undefined;
  };
  /** Queues again, in its place, each of `ids` that is ready and whose dates changed since it was queued. */
  const requeue = (ids: Iterable<Id>) => {
    for (const id of ids) {
      const e = live.get(id);
      const now = e && datesOf(id);
      if (e && (now?.start !== e.at?.start || now?.end !== e.at?.end)) enqueue(id, e.seq);
    }
  };
  /**
   * `current` holds `Preview.tasks` of the moves kept up to the last kept trial, and the place each task moved since
   * without a trial (`untried`) found for itself. Their changes join it with the next kept trial.
   */
  let untried: Id[] = [];
  for (const id of source.ids) if (waiting.get(id) === 0) enqueue(id);

  for (let e = dequeue(); e; e = dequeue()) {
    const { id, at } = e;
    for (const s of successors.get(id) ?? []) {
      const n = waiting.get(s)! - 1;
      waiting.set(s, n);
      if (n === 0) enqueue(s);
    }
    const r = source.get(id);
    if (at === undefined) continue;
    const book = (span: Span) => {
      for (const { cell, from, load } of loads(r, span)) load.forEach((l, k) => (cell.load[from + k]! += l));
    };
    if (!e.target) {
      book(at);
      continue;
    }
    const cal = source.calendarOf(r);
    const work = cal.workBetween(at.start, at.end);
    /** The latest end the request allows a delayed task. */
    const limit = request.withinSlack ? Math.min(to, slack.get(id)?.lateEnd ?? -Infinity) : to;
    let why: LevelReason = 'range';
    const late = (end: Minute) => {
      if (limit < to && end > limit) why = 'slack';
      return end > limit;
    };
    let placed = false;
    for (let candidate = at.start; candidate < to; ) {
      const guess = { start: candidate, end: work > 0 ? cal.add(candidate, work) : candidate };
      if (candidate > at.start && late(guess.end)) break;
      const over = candidate === at.start ? overloads(r, at) : overloads(r, guess);
      let next: Span | undefined;
      if (over < 0) {
        if (candidate === at.start) next = at;
        else if (isQuiet(id)) {
          // The move pushes no task and adds no conflict, so its place is its start snapped to work time.
          const start = cal.next(candidate);
          const span = { start, end: work > 0 ? cal.add(start, work) : start };
          if (!late(span.end) && overloads(r, span) < 0) {
            source.place(id, candidate);
            untried.push(id);
            starts.set(id, candidate);
            current.set(id, span);
            next = span;
          }
        } else {
          const trial = source.move(id, candidate);
          const got = trial.ok ? (trial.got ?? at) : undefined;
          if (!trial.ok) why = 'schedule';
          if (trial.ok && got && !late(got.end) && overloads(r, got) < 0) {
            starts.set(id, candidate);
            const changed = new Set(untried);
            for (const t of untried) current.delete(t);
            for (const [t, dates] of trial.keep()) {
              changed.add(t);
              if (dates) current.set(t, dates);
              else current.delete(t);
            }
            untried = [];
            requeue(changed);
            next = got;
          }
        }
      }
      if (next) {
        book(next);
        placed = true;
        break;
      }
      const k = over >= 0 ? over : periods.findIndex((p) => p.end > candidate);
      const following = periods[k + 1];
      if (k < 0 || !following) break;
      candidate = following.start;
    }
    if (!placed) {
      unresolved.push(id);
      stuck.set(id, why);
      book(at);
    }
  }
  const explained = (tasks: ReadonlyMap<Id, Span>) => request.explain?.({ facts: { source, periods, cells, loads, tasks, unresolved, stuck } satisfies Facts<R> });
  if (starts.size === 0) return { ok: true, tasks: new Map(), unresolved, starts, left: explained(new Map()) };
  const p = source.preview(starts);
  if (!p.ok) return refuse({ kind: 'schedule', refusal: p.refusal });
  const listed = new Set(unresolved);
  for (const [id, at] of p.tasks) {
    const r = source.get(id);
    if (at.end > to && (source.dates(r)?.end ?? Infinity) <= to && !listed.has(id) && loadOf(r, at).size > 0) unresolved.push(id);
  }
  return { ok: true, tasks: p.tasks, unresolved, starts, left: explained(p.tasks) };
}
