import { elapsedCalendar, locatePosition, workPosition, type WorkCalendar } from './calendar.ts';
import { placeSegments, type Segment, type WorkSegment } from './segments.ts';
import { asMinute, type Minute } from './time.ts';

export type LinkType = 'FS' | 'SS' | 'FF' | 'SF';
export type DatedConstraintType = 'SNET' | 'SNLT' | 'FNET' | 'FNLT' | 'MSO' | 'MFO';
export type Constraint = { readonly type: 'ASAP' | 'ALAP' } | { readonly type: DatedConstraintType; readonly date: Minute };

/**
 * What has happened to a task. With `end` it is finished and holds these dates. Without, it is under way: its start is
 * held, and with `remaining`, the work minutes left, only that part is scheduled. Without `remaining` it keeps its length.
 */
export type Actual =
  | { readonly start: Minute; readonly end: Minute; readonly remaining?: undefined }
  | { readonly start: Minute; readonly end?: undefined; readonly remaining?: number };

interface TaskFields<Id> {
  readonly id: Id;
  /** A summary task. Its children follow it, and links to or from it apply to every descendant. */
  readonly parent?: Id;
  /**
   * Which project the task belongs to. The critical path method groups the tasks by this key and measures each
   * group against its own span, and an ALAP task goes to the end of its own project, or in a plan from the end an ASAP
   * task to its start, so every project in one input keeps the dates, the critical path and the slack it has alone.
   * A task without one takes its parent's; with none above it either, it joins the tasks that name no project. No
   * task naming one, the usual case, leaves one group and the result the input had before the key existed.
   */
  readonly projectKey?: string | number;
  /** Key in `ScheduleInput.calendars`. Durations, lags into this task, and constraints count in this calendar. */
  readonly calendar?: string;
  /** Ignored on summary tasks. Without one, a task is ASAP when planning from the start and ALAP when planning from the end. */
  readonly constraint?: Constraint;
  /**
   * A second dated constraint, held together with `constraint`, such as start no earlier than one day and finish no
   * later than another. ASAP and ALAP here do nothing.
   */
  readonly secondConstraint?: Constraint;
  /** Pins the start. The engine never moves the task and reports the bounds it breaks as conflicts. */
  readonly fixedStart?: Minute;
  /**
   * Left out of the schedule. Links to or from it are ignored. A summary whose children are all left out is left out
   * too, and so is a summary with no children and no `start`.
   */
  readonly unscheduled?: boolean;
  /** Ignored on a summary with children. */
  readonly actual?: Actual;
  /**
   * The task's current dates. A task whose new dates differ, or that has none, is listed in `changed`. With
   * `gaps: 'preserve'` a task keeps `start` (snapped to work time) unless a bound forces it to move.
   */
  readonly start?: Minute;
  readonly end?: Minute;
}

/**
 * What a task's length is measured in. `work` (default): working minutes of the task's calendar, so the task stretches
 * over nights, weekends and holidays. `elapsed`: clock minutes, so 24 hours of curing is 24 hours wherever it sits. An
 * elapsed task is scheduled around the clock in place of its `calendar`: it may start and end at a non-working moment,
 * and its segments, lags into it, constraint dates, `remaining` and slack are all clock minutes.
 */
export type TaskDurationUnit = 'work' | 'elapsed';

/**
 * `duration` is in work minutes of the task's calendar, or clock minutes with `durationUnit: 'elapsed'`. A split task
 * has `segments` instead: two or more, the first at
 * offset 0, with work in every gap (`workSegments` reads them so). It is placed as one task spanning its first segment
 * start to its last segment end, and its segments move with it. A summary spans its children. One without children is
 * left out without a `start`, like a milestone its caller marks `unscheduled`; with one, it is placed like a task as long
 * as its stored span: the work from `start` to `end`, or without an `end` its `duration`, or none, a milestone.
 * A milestone and a summary have no length to measure, so neither takes a `durationUnit`.
 */
export type ScheduleTask<Id> = TaskFields<Id> &
  (
    | { readonly kind: 'task'; readonly duration: number; readonly segments?: undefined; readonly durationUnit?: TaskDurationUnit }
    | { readonly kind: 'task'; readonly segments: readonly WorkSegment[]; readonly duration?: undefined; readonly durationUnit?: TaskDurationUnit }
    | { readonly kind: 'milestone' }
    | { readonly kind: 'summary'; readonly duration?: number }
  );

/** Whether the task's length is clock time, so it schedules around the clock rather than on its calendar. */
export const clocked = <Id>(t: ScheduleTask<Id>): boolean => t.kind === 'task' && t.durationUnit === 'elapsed';

/** `work`: work minutes. `elapsed`: clock minutes. `percent`: percent of the source task's duration. */
export type LagUnit = 'work' | 'elapsed' | 'percent';

export interface ScheduleLink<Id, LinkId> {
  readonly id: LinkId;
  readonly source: Id;
  readonly target: Id;
  readonly type: LinkType;
  /** Work minutes on the target task's calendar, or what `lagUnit` says. Negative is a lead. */
  readonly lag?: number;
  readonly lagUnit?: LagUnit;
}

/** `start`: plan forward, every task as soon as possible. `end`: plan backward, every task as late as possible. */
export type ProjectAnchor = { readonly start: Minute } | { readonly end: Minute };

/**
 * Which tasks are critical: those with `slack` work minutes of total slack or less, or those on the longest path, the
 * chains of links that place the project's last work. A task late against its constraint has negative slack and is off
 * the longest path unless the project's end waits for it.
 */
export type CriticalMeasure = { readonly slack: number } | 'longest-path';

export interface ScheduleInput<Id, LinkId> {
  readonly tasks: Iterable<ScheduleTask<Id>>;
  readonly links: Iterable<ScheduleLink<Id, LinkId>>;
  readonly project: ProjectAnchor;
  /** Calendar of tasks without a `calendar` key. */
  readonly calendar: WorkCalendar;
  readonly calendars?: ReadonlyMap<string, WorkCalendar>;
  /** When a constraint date and the links disagree: `flexible` (default) keeps the links, `strict` keeps the constraint. Both report a conflict. */
  readonly conflicts?: 'flexible' | 'strict';
  /**
   * `preserve` (default): a task with a current `start` stays there unless a link, constraint or the project anchor
   * forces it later (planning forward) or earlier (planning backward), or its constraint pulls it back. `compress`:
   * every task goes to the earliest (backward: latest) position its bounds allow, ignoring current dates.
   */
  readonly gaps?: 'preserve' | 'compress';
  /** What is known up to here: a task not started, and the work a started one has left, starts no earlier. */
  readonly statusDate?: Minute;
  /** The status date of each project (`ScheduleTask.projectKey`). A project left out takes `statusDate`. */
  readonly statusDates?: ReadonlyMap<string | number, Minute>;
  /**
   * A started task whose predecessors are not done: `retain` (default) keeps its links on the work it has left,
   * `override` ignores the links into it.
   */
  readonly outOfSequence?: 'retain' | 'override';
  /**
   * `false` skips the critical path method, for callers that need only dates and conflicts, such as a drag preview.
   * Every task then has NaN slack and `critical: false`, and `criticalLinks` is empty. Default `true`.
   */
  readonly criticalPath?: boolean;
  /** Default `{ slack: 0 }`. */
  readonly critical?: CriticalMeasure;
}

/** Why a task sits where it does: the bound that placed it. */
export type Cause<LinkId> =
  | { readonly kind: 'link'; readonly link: LinkId }
  | { readonly kind: 'constraint' }
  | { readonly kind: 'project' }
  | { readonly kind: 'fixed' }
  | { readonly kind: 'children' }
  /** `ScheduleTask.actual`. */
  | { readonly kind: 'actual' }
  | { readonly kind: 'statusDate' }
  /** Kept its current start, with `gaps: 'preserve'`. */
  | { readonly kind: 'current' };

export interface ScheduledTask<LinkId> {
  readonly start: Minute;
  readonly end: Minute;
  readonly cause: Cause<LinkId>;
  /** Work minutes the task can slip without moving the project finish. Negative when a constraint is already missed. */
  readonly totalSlack: number;
  /** Work minutes the task can slip without moving any successor. Never more than `totalSlack`. */
  readonly freeSlack: number;
  /** Whether `ScheduleInput.critical` counts the task: by default `totalSlack <= 0`. */
  readonly critical: boolean;
  /**
   * Earliest the task can start, from its links, constraints and calendar alone. The scheduled `start` is this one
   * unless a current start held the task later (`gaps: 'preserve'`) or it has started. Left out with
   * `criticalPath: false`, which computes no window.
   */
  readonly earlyStart?: Minute;
  /** Earliest the task can end, `earlyStart` plus its length. A summary's is its last child's. */
  readonly earlyEnd?: Minute;
  /**
   * Latest the task can start without moving the project finish, `earlyStart` plus `totalSlack` work minutes on its
   * calendar. Before `earlyStart` when the slack is negative. Left out with `criticalPath: false`.
   */
  readonly lateStart?: Minute;
  /** Latest the task can end, `lateStart` plus its length. A summary's is its last child's. */
  readonly lateEnd?: Minute;
  /** Where a split task's segments landed. Only for a task given `segments`. */
  readonly segments?: readonly Segment[];
}

/** `violated` does not hold in the schedule because `by` won. */
export interface Conflict<Id, LinkId> {
  readonly task: Id;
  readonly violated: Cause<LinkId>;
  readonly by: Cause<LinkId>;
}

/** Tasks in dependency order; each depends on the one before it and the first on the last. `links` are the links on the way. */
export interface Cycle<Id, LinkId> {
  readonly tasks: readonly Id[];
  readonly links: readonly LinkId[];
}

export type ScheduleResult<Id, LinkId> =
  | {
      readonly ok: true;
      readonly tasks: ReadonlyMap<Id, ScheduledTask<LinkId>>;
      readonly changed: readonly Id[];
      readonly conflicts: readonly Conflict<Id, LinkId>[];
      readonly criticalLinks: ReadonlySet<LinkId>;
      readonly start: Minute;
      readonly finish: Minute;
    }
  | { readonly ok: false; readonly cycles: readonly Cycle<Id, LinkId>[] };

export class ScheduleError extends Error {
  readonly code = 'invalid-input';
  constructor(message: string) {
    super(message);
    this.name = 'ScheduleError';
  }
}

/** How a work position becomes an instant. S: the start of the next working minute. E: the end of the last one. */
const S = 0;
const E = 1;
type Snap = typeof S | typeof E;

const posOf = (c: WorkCalendar, t: number) => workPosition(c, t as Minute);
/** `next` and `previous` of any instant at position `r`. */
const instant = (c: WorkCalendar, snap: Snap, r: number): Minute => (snap === S ? asMinute(locatePosition(c, r + 1) - 1) : locatePosition(c, r));
/** Largest r with instant(c, snap, r) <= t. */
const maxPos = (c: WorkCalendar, snap: Snap, t: number) => posOf(c, t) - (snap === S && !c.isWorking(t as Minute) ? 1 : 0);
/** Smallest r with instant(c, snap, r) >= t. */
function minPos(c: WorkCalendar, snap: Snap, t: number): number {
  const p = posOf(c, t);
  return p + (snap === E && locatePosition(c, p) !== t ? 1 : 0);
}

/**
 * Smallest and largest start position, for a task with duration `d`, whose start (`atEnd`: end) is not before or not
 * after `t`. A zero-duration task sits at every instant of its work position, from the end of the work before it to
 * the start of the work after it, so a lower bound reads the start and an upper bound the end, whichever way it snaps.
 */
const earliest = (c: WorkCalendar, d: number, atEnd: boolean, t: number) => (atEnd && d > 0 ? minPos(c, E, t) - d : minPos(c, S, t));
const latest = (c: WorkCalendar, d: number, atEnd: boolean, t: number) => (atEnd || d === 0 ? maxPos(c, E, t) - d : maxPos(c, S, t));

const LINK_SIDES: Record<LinkType, readonly [fromEnd: boolean, toEnd: boolean]> = {
  FS: [true, false],
  SS: [false, false],
  FF: [true, true],
  SF: [false, true],
};

/** Constraint bounds on the start position `q`, for a task with duration `d`. Must-dates snap to work time. */
const CONSTRAINT_BOUNDS: Record<DatedConstraintType, (c: WorkCalendar, d: number, t: Minute) => readonly [number, number]> = {
  SNET: (c, d, t) => [earliest(c, d, false, t), Infinity],
  SNLT: (c, d, t) => [-Infinity, latest(c, d, false, t)],
  FNET: (c, d, t) => [earliest(c, d, true, t), Infinity],
  FNLT: (c, d, t) => [-Infinity, latest(c, d, true, t)],
  MSO: (c, _d, t) => [posOf(c, t), posOf(c, t)],
  MFO: (c, d, t) => [posOf(c, t) - d, posOf(c, t) - d],
};

/** Cause codes. A link cause is the link's index, so these are negative. */
const PROJECT = -1;
const CONSTRAINT = -2;
const FIXED = -3;
const CHILDREN = -4;
const CURRENT = -5;
const ACTUAL = -6;
const STATUS = -7;

const ASAP = 0;
const ALAP = 1;
const OTHER = 2;

/**
 * Tasks as dense indexes. A summary with children is a hub: it rolls up its children and passes the links on it to
 * them. Every other task is a leaf with a start position `q` in its own calendar's work minutes.
 */
interface Graph {
  readonly n: number;
  readonly hub: boolean[];
  readonly parent: number[];
  readonly children: number[][];
  /** Leaves under each task, or the task itself for a leaf. */
  readonly leaves: number[][];
  readonly cal: WorkCalendar[];
  readonly dur: number[];
  readonly sk: Snap[];
  readonly ek: Snap[];
  readonly lo: number[];
  /** Whether the dated constraint behind `lo` or `hi` reads a start (SNET, SNLT, MSO) rather than an end. Only a milestone reads it. */
  readonly loS: boolean[];
  readonly hiS: boolean[];
  /** Whether the stored start in `keep` names the start of the work at that position, not the end of the work before it. */
  readonly keepS: boolean[];
  readonly hi: number[];
  readonly mode: number[];
  /**
   * Null, not undefined, marks no position. V8 may keep undefined in a double array, whose reads hand integers back as
   * doubles, and placing them would turn the placements into double arrays (see bench/array-kinds.ts).
   */
  readonly fixed: (number | null)[];
  /** Position of the current start a leaf keeps under `gaps: 'preserve'`. */
  readonly keep: (number | null)[];
  /** Actual start and end instants, which the placement shows as they are. */
  readonly as: (number | null)[];
  readonly ae: (number | null)[];
  /** Work minutes the duration column shows, before actual dates cut a leaf down to what it has left. */
  readonly col: number[];
  /** Earliest position of what is left of a leaf, from its actual dates or the status date, and why. */
  readonly from: number[];
  readonly fromC: number[];
  /** Whether links into the leaf bound it and limit their sources. */
  readonly linked: boolean[];
  /** Links whose target is the task itself. */
  readonly own: number[][];
  /** Links into a leaf, its own and those on its ancestors. */
  readonly incoming: number[][];
  /** Sorted by `key`, which is the input order. */
  readonly outgoing: number[][];
  readonly src: number[];
  readonly tgt: number[];
  readonly fromEnd: boolean[];
  readonly toEnd: boolean[];
  /** Work minutes, or clock minutes where `elapsed`. A percent lag is kept resolved, from `percent`. */
  readonly lag: number[];
  readonly elapsed: boolean[];
  readonly percent: (number | undefined)[];
  readonly key: number[];
  /** Leaves a link's bound lands on: its target, or every leaf under a summary target. */
  readonly targets: number[][];
}

/**
 * Positions and instants of every task under one placement. `start` and `end` are what the task shows; `srcStart` and
 * `srcEnd` are where a link out of it departs from, which differ only for a milestone, whose work position holds both
 * the end of the work before it and the start of the work after it. A hub rolls both pairs up from its leaves: each of
 * the four is the span its leaves cover, so a link out of a summary leaves from the start or end the summary shows.
 */
class Placement {
  readonly q: number[];
  readonly start: number[];
  readonly end: number[];
  readonly srcStart: number[];
  readonly srcEnd: number[];
  readonly cause: number[];
  /** Latest instants a hub's descendants may start and end at, from links on the hub and its ancestors. */
  readonly limS: number[];
  readonly limE: number[];
  readonly limSC: number[];
  readonly limEC: number[];
  constructor(n: number) {
    const fill = (v: number) => new Array<number>(n).fill(v);
    this.q = fill(0);
    this.start = fill(0);
    this.end = fill(0);
    this.srcStart = fill(0);
    this.srcEnd = fill(0);
    this.cause = fill(PROJECT);
    this.limS = fill(Infinity);
    this.limE = fill(Infinity);
    this.limSC = fill(PROJECT);
    this.limEC = fill(PROJECT);
  }

  /**
   * Puts task `i` at position `q`. `atStart` says a bound that reads a start sits there, which is what a milestone
   * shows; without one it shows the end of the work at that position. Links out of it still leave from `srcStart`.
   */
  set(g: Graph, i: number, q: number, cause: number, atStart: boolean): void {
    const c = g.cal[i]!;
    this.q[i] = q;
    this.cause[i] = cause;
    const from = instant(c, g.sk[i]!, q);
    this.srcStart[i] = from;
    if (g.dur[i] === 0 && g.sk[i] === g.ek[i]) {
      this.srcEnd[i] = from;
      this.start[i] = this.end[i] = atStart ? from : instant(c, E, q);
    } else {
      this.start[i] = from;
      this.end[i] = this.srcEnd[i] = instant(c, g.ek[i]!, q + g.dur[i]!);
    }
    const as = g.as[i] ?? null;
    if (as === null) return;
    this.start[i] = this.srcStart[i] = as;
    this.end[i] = this.srcEnd[i] = g.ae[i] ?? Math.max(this.end[i]!, as);
  }

  copy(from: Placement, i: number): void {
    this.q[i] = from.q[i]!;
    this.cause[i] = from.cause[i]!;
    this.start[i] = from.start[i]!;
    this.end[i] = from.end[i]!;
    this.srcStart[i] = from.srcStart[i]!;
    this.srcEnd[i] = from.srcEnd[i]!;
  }

  rollup(g: Graph, s: number): void {
    let start = Infinity;
    let end = -Infinity;
    let srcStart = Infinity;
    let srcEnd = -Infinity;
    for (const ch of g.children[s]!) {
      start = Math.min(start, this.start[ch]!);
      end = Math.max(end, this.end[ch]!);
      srcStart = Math.min(srcStart, this.srcStart[ch]!);
      srcEnd = Math.max(srcEnd, this.srcEnd[ch]!);
    }
    this.start[s] = start;
    this.end[s] = end;
    this.srcStart[s] = srcStart;
    this.srcEnd[s] = srcEnd;
    this.cause[s] = CHILDREN;
  }
}

let boundCause = PROJECT;
/** The furthest bound that reads a start among those the last `lower` compared, or -Infinity. Only a milestone reads it. */
let boundStart = -Infinity;

/** Earliest start position link `l` allows leaf `v` when its source side sits at instant `x`. */
const linkBound = (g: Graph, l: number, v: number, x: number): number =>
  g.elapsed[l] ? earliest(g.cal[v]!, g.dur[v]!, g.toEnd[l]!, x + g.lag[l]!) : posOf(g.cal[v]!, x) + g.lag[l]! - (g.toEnd[l] ? g.dur[v]! : 0);

/**
 * Work minutes `percent` of source `u` is, as its duration column counts them: a split task's without its gaps, and a
 * started task's whole length, not what it has left (`Graph.col`).
 */
const percentOf = <Id>(t: ScheduleTask<Id>, d: number, percent: number): number => {
  const work = t.kind === 'task' && t.segments ? t.segments.reduce((a, x) => a + x.duration, 0) : d;
  return Math.round((work * percent) / 100) || 0;
};

/**
 * Whether a percent lag `resolved` of source `t` counts in clock minutes: a fraction of an elapsed length is clock
 * time, so half of a 24-hour cure is 12 hours and not a day and a half of work. A zero lag counts in neither.
 */
const percentElapsed = <Id>(t: ScheduleTask<Id>, percent: number | undefined, resolved: number): boolean => percent !== undefined && resolved !== 0 && clocked(t);

/** Earliest start position the incoming links allow for leaf `v`, or -Infinity. Sets `boundCause` and `boundStart`. */
function linkLower(g: Graph, p: Placement, v: number): number {
  let best = -Infinity;
  boundCause = PROJECT;
  boundStart = -Infinity;
  if (!g.linked[v]) return best;
  for (const l of g.incoming[v]!) {
    const u = g.src[l]!;
    const b = linkBound(g, l, v, g.fromEnd[l] ? p.srcEnd[u]! : p.srcStart[u]!);
    if (b > best) {
      best = b;
      boundCause = l;
    }
    // SS and SF read the start of their source, so they put a milestone at the start of the work there.
    if (!g.fromEnd[l] && b > boundStart) boundStart = b;
  }
  return best;
}

/** Latest instant the source side of link `l` may sit at, given where target leaf `v` is. */
function linkLimit(g: Graph, p: Placement, l: number, v: number): number {
  const d = g.toEnd[l] ? g.dur[v]! : 0;
  if (g.elapsed[l]) return instant(g.cal[v]!, d > 0 ? E : S, p.q[v]! + d) - g.lag[l]!;
  return instant(g.cal[v]!, S, p.q[v]! + d - g.lag[l]!);
}

/**
 * Latest position the outgoing links allow for leaf `u`, or Infinity, counting its summaries'. Sets `boundCause`.
 * `placed`, where it is given, is a
 * placement whose summaries are rolled up: an SS or SF link out of a summary leaves from its earliest leaf, so it
 * limits that leaf alone. Without one, every leaf takes the limit, which holds the link but binds more than it must.
 */
function linkUpper(g: Graph, p: Placement, u: number, placed: Placement | null): number {
  const c = g.cal[u]!;
  const d = g.dur[u]!;
  let best = Infinity;
  let cause = PROJECT;
  const consider = (b: number, why: number) => {
    if (b < best) {
      best = b;
      cause = why;
    }
  };
  // A started task holds its start, so only the links off its end can limit where it sits.
  const started = g.as[u] !== null;
  for (const l of g.outgoing[u]!) {
    if (started && !g.fromEnd[l]) continue;
    for (const v of g.targets[l]!) {
      if (!g.linked[v]) continue;
      const t = linkLimit(g, p, l, v);
      consider(g.fromEnd[l] ? maxPos(c, g.ek[u]!, t) - d : maxPos(c, g.sk[u]!, t), l);
    }
  }
  const a = g.parent[u]!;
  if (a >= 0) {
    // A start limit is from a link out of a summary, which leaves from its earliest leaf, so it limits that leaf alone.
    const departs = placed === null || placed.srcStart[u] === placed.srcStart[a];
    if (!started && departs && p.limS[a]! < Infinity) consider(maxPos(c, g.sk[u]!, p.limS[a]!), p.limSC[a]!);
    if (p.limE[a]! < Infinity) consider(maxPos(c, g.ek[u]!, p.limE[a]!) - d, p.limEC[a]!);
  }
  boundCause = cause;
  return best;
}

/**
 * Limits on summary `s` from the links out of it and out of its own summaries. A start limit passes down only to the
 * child the link leaves from, the earliest one, which `placed` tells; without `placed` every child takes it.
 */
function hubLimits(g: Graph, p: Placement, s: number, placed: Placement | null): void {
  const a = g.parent[s]!;
  const departs = a < 0 || placed === null || placed.srcStart[s] === placed.srcStart[a];
  let limS = a >= 0 && departs ? p.limS[a]! : Infinity;
  let limE = a >= 0 ? p.limE[a]! : Infinity;
  let limSC = a >= 0 && departs ? p.limSC[a]! : PROJECT;
  let limEC = a >= 0 ? p.limEC[a]! : PROJECT;
  for (const l of g.outgoing[s]!) {
    for (const v of g.targets[l]!) {
      if (!g.linked[v]) continue;
      const t = linkLimit(g, p, l, v);
      if (g.fromEnd[l] && t < limE) (limE = t), (limEC = l);
      if (!g.fromEnd[l] && t < limS) (limS = t), (limSC = l);
    }
  }
  p.limS[s] = limS;
  p.limE[s] = limE;
  p.limSC[s] = limSC;
  p.limEC[s] = limEC;
}

/**
 * The bound on the far side of a pass, its cause, and whether it reads a start: planning backward, the status date
 * and what a task has done sit there too.
 */
const farBound = (g: Graph, i: number, forward: boolean): readonly [bound: number, cause: number, atStart: boolean] =>
  forward ? [g.hi[i]!, CONSTRAINT, g.hiS[i]!] : g.from[i]! > g.lo[i]! ? [g.from[i]!, g.fromC[i]!, true] : [g.lo[i]!, CONSTRAINT, g.loS[i]!];

/**
 * Earliest start position for leaf `v`: links, its constraint's lower bound, and the start anchor. Sets `boundCause`
 * and `boundStart`.
 */
function lower(g: Graph, p: Placement, v: number, anchor: number): number {
  let best = linkLower(g, p, v);
  let cause = boundCause;
  let atStart = boundStart;
  if (g.lo[v]! > best) (best = g.lo[v]!), (cause = CONSTRAINT);
  if (g.loS[v] && g.lo[v]! > atStart) atStart = g.lo[v]!;
  const a = earliest(g.cal[v]!, g.dur[v]!, false, anchor);
  // What has happened sits where it happened: the project anchor does not reach a task with actual dates.
  if (g.as[v] === null) {
    if (a > best) (best = a), (cause = PROJECT);
    if (a > atStart) atStart = a;
  }
  if (g.from[v]! > best) (best = g.from[v]!), (cause = g.fromC[v]!);
  if (g.from[v]! > atStart) atStart = g.from[v]!;
  boundCause = cause;
  boundStart = atStart;
  return best;
}

/** Latest start position for leaf `u`: links, its constraint's upper bound, and the finish anchor. Sets `boundCause`. */
function upper(g: Graph, p: Placement, u: number, anchor: number, placed: Placement | null = null): number {
  let best = linkUpper(g, p, u, placed);
  let cause = boundCause;
  boundStart = -Infinity;
  if (g.hi[u]! < best) (best = g.hi[u]!), (cause = CONSTRAINT);
  const a = latest(g.cal[u]!, g.dur[u]!, true, anchor);
  if (a < best) (best = a), (cause = PROJECT);
  boundCause = cause;
  return best;
}

function forwardSweep(g: Graph, order: readonly number[], p: Placement, place: (v: number) => void): void {
  for (const i of order) {
    if (g.hub[i]) p.rollup(g, i);
    else place(i);
  }
}

function backwardSweep(g: Graph, order: readonly number[], p: Placement, placed: Placement | null, place: (u: number) => void): void {
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k]!;
    if (g.hub[i]) hubLimits(g, p, i, placed);
    else place(i);
  }
}

function calendarOf<Id>(input: ScheduleInput<Id, unknown>, t: ScheduleTask<Id>): WorkCalendar {
  // An elapsed length is clock time: the task is placed around the clock, whatever calendar it names.
  if (clocked(t)) return elapsedCalendar;
  if (t.calendar === undefined) return input.calendar;
  const c = input.calendars?.get(t.calendar);
  if (!c) throw new ScheduleError(`task ${String(t.id)}: unknown calendar ${t.calendar}`);
  return c;
}

/**
 * Work minutes the task spans: its duration, or for a split task its first segment start to its last segment end. A
 * summary with no children, `hub` false, spans its stored dates on calendar `c`: from its start to its end, or its
 * duration without an end.
 */
function durationOf<Id>(t: ScheduleTask<Id>, c: WorkCalendar, hub: boolean): number {
  if (t.kind === 'milestone' || hub) return 0;
  if (t.kind === 'summary' && t.end !== undefined) return Math.max(0, c.workBetween(t.start!, t.end));
  if (t.kind === 'summary' || t.segments === undefined) {
    const d = t.kind === 'summary' ? (t.duration ?? 0) : t.duration;
    if (!Number.isSafeInteger(d) || d < 0) throw new ScheduleError(`task ${String(t.id)}: duration must be a non-negative integer of work minutes`);
    return d;
  }
  const bad = (why: string) => new ScheduleError(`task ${String(t.id)}: ${why}`);
  if ((t as { duration?: unknown }).duration !== undefined) throw bad('takes segments or a duration, not both');
  if (t.segments.length < 2 || t.segments[0]!.offset !== 0) throw bad('segments must be two or more, the first at offset 0');
  let end = -1;
  for (const { offset, duration } of t.segments) {
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(duration) || duration <= 0) throw bad('segment offsets and durations must be integers of work minutes, durations positive');
    if (offset <= end) throw bad('segments must be in order with work between them');
    end = offset + duration;
  }
  return end;
}

/** A task's segments, or its whole length as one. */
const patternOf = <Id>(t: ScheduleTask<Id>, d: number): readonly WorkSegment[] => (t.kind === 'task' && t.segments ? t.segments : [{ offset: 0, duration: d }]);

/** Where the last `remaining` work minutes of `pattern` begin, and their span with the gaps between them. More than all of it is all of it, longer. */
function tailOf(pattern: readonly WorkSegment[], remaining: number): { offset: number; span: number; tail: WorkSegment[]; head: WorkSegment[] } {
  if (!Number.isSafeInteger(remaining) || remaining < 0) throw new ScheduleError('remaining must be a non-negative integer of work minutes');
  const work = pattern.reduce((sum, s) => sum + s.duration, 0);
  let done = Math.max(0, work - remaining);
  const extra = Math.max(0, remaining - work);
  const head: WorkSegment[] = [];
  const tail: WorkSegment[] = [];
  for (const s of pattern) {
    const k = Math.min(done, s.duration);
    done -= k;
    if (k > 0) head.push({ offset: s.offset, duration: k });
    if (k < s.duration) tail.push({ offset: s.offset + k, duration: s.duration - k });
  }
  const last = pattern.at(-1)!;
  const end = last.offset + last.duration;
  if (tail.length === 0) return { offset: end, span: extra, head, tail };
  const at = tail.length - 1;
  tail[at] = { offset: tail[at]!.offset, duration: tail[at]!.duration + extra };
  return { offset: tail[0]!.offset, span: end + extra - tail[0]!.offset, head, tail };
}

/** The project of task `i`: its own key, or its nearest ancestor's that has one. */
function projectOf<Id>(live: readonly ScheduleTask<Id>[], parent: readonly number[], i: number): string | number | undefined {
  for (let a = i; a >= 0; a = parent[a]!) if (live[a]!.projectKey !== undefined) return live[a]!.projectKey;
  return undefined;
}

function statusOf<Id>(input: ScheduleInput<Id, unknown>, live: readonly ScheduleTask<Id>[], parent: readonly number[], i: number): Minute | undefined {
  const key = input.statusDates && projectOf(live, parent, i);
  return (key !== undefined ? input.statusDates!.get(key) : undefined) ?? input.statusDate;
}

/** Narrows the bounds of leaf `i`, whose length is `d`, to dated constraint `c`. ASAP and ALAP bound nothing. */
function constrain<Id>(g: Graph, i: number, t: ScheduleTask<Id>, c: Constraint, d: number): void {
  if (c.type === 'ASAP' || c.type === 'ALAP') return;
  const bounds = CONSTRAINT_BOUNDS[c.type];
  if (!bounds) throw new ScheduleError(`task ${String(t.id)}: unknown constraint ${String(c.type)}`);
  const [l, h] = bounds(g.cal[i]!, d, asMinute((c as { readonly date: Minute }).date));
  const start = c.type === 'SNET' || c.type === 'SNLT' || c.type === 'MSO';
  // At the same bound, one that reads a start places a milestone there, as a link does.
  if (l > g.lo[i]!) (g.lo[i] = l), (g.loS[i] = start);
  else if (l === g.lo[i]! && start) g.loS[i] = true;
  if (h < g.hi[i]!) (g.hi[i] = h), (g.hiS[i] = start);
  else if (h === g.hi[i]! && start) g.hiS[i] = true;
}

/** Snaps, constraint bounds, pin and kept start of task `i`, from its calendar and duration already in `g`. */
function setFields<Id>(g: Graph, i: number, t: ScheduleTask<Id>, forward: boolean, preserve: boolean, status: Minute | undefined, override: boolean): void {
  let d = (g.col[i] = g.dur[i]!);
  const milestoneSnap: Snap = forward ? S : E;
  g.sk[i] = d > 0 ? S : milestoneSnap;
  g.ek[i] = d > 0 ? E : milestoneSnap;
  g.lo[i] = -Infinity;
  g.loS[i] = g.hiS[i] = false;
  g.hi[i] = Infinity;
  g.mode[i] = OTHER;
  g.fixed[i] = null;
  g.keep[i] = null;
  g.keepS[i] = false;
  g.as[i] = g.ae[i] = null;
  g.from[i] = -Infinity;
  g.fromC[i] = STATUS;
  g.linked[i] = true;
  if (g.hub[i]) return;
  const cal = g.cal[i]!;
  const act = t.actual;
  if (act) {
    const at = posOf(cal, act.start);
    const now = status === undefined ? -Infinity : minPos(cal, S, status);
    g.as[i] = act.start;
    g.sk[i] = S;
    g.ek[i] = E;
    if (act.end !== undefined || act.remaining === 0) {
      const end = Math.max(act.start, act.end ?? instant(cal, E, at + d));
      g.ae[i] = end;
      g.dur[i] = posOf(cal, end) - at;
      g.fixed[i] = at;
      g.linked[i] = false;
      return;
    }
    if (act.remaining === undefined || t.fixedStart !== undefined) {
      // No count of the work left: the task keeps its length, stretched to the status date if it ends before it.
      if (t.fixedStart === undefined) d = g.dur[i] = Math.max(d, now - at);
      g.fixed[i] = at;
      g.linked[i] = false;
    } else {
      const { offset, span } = tailOf(patternOf(t, d), act.remaining);
      d = g.dur[i] = span;
      // Planned on, the work left stays where the task's length puts it. Compressed, it starts at the status date.
      const base = at + (preserve || status === undefined ? offset : 0);
      g.from[i] = Math.max(base, now);
      g.fromC[i] = now > base ? STATUS : ACTUAL;
      g.linked[i] = !override;
    }
    g.mode[i] = g.fixed[i] === null ? ASAP : OTHER;
    // Only the constraints on the end reach the work a task has left.
    if (t.kind !== 'summary') for (const c of [t.constraint, t.secondConstraint]) if (c && (c.type === 'FNET' || c.type === 'FNLT' || c.type === 'MFO')) constrain(g, i, t, c, d);
    return;
  }
  if (status !== undefined) g.from[i] = earliest(cal, d, false, status);
  const type = t.kind === 'summary' ? undefined : t.constraint?.type;
  g.mode[i] = type === 'ASAP' ? ASAP : type === 'ALAP' ? ALAP : OTHER;
  if (t.kind !== 'summary') {
    if (t.constraint) constrain(g, i, t, t.constraint, d);
    if (t.secondConstraint) constrain(g, i, t, t.secondConstraint, d);
  }
  if (type === undefined && g.lo[i] === -Infinity && g.hi[i] === Infinity) g.mode[i] = forward ? ASAP : ALAP;
  if (t.fixedStart !== undefined) g.fixed[i] = earliest(cal, d, false, t.fixedStart);
  else if (preserve && t.start !== undefined) {
    g.keep[i] = g.sk[i] === S ? minPos(cal, S, t.start) : maxPos(cal, E, t.start);
    // A milestone stored after the work before it ends, midnight of a date with no time included, is shown at the
    // start of the work there; one stored at that end keeps it.
    g.keepS[i] = t.start > instant(cal, E, g.keep[i]!);
  }
}

function checkLink<Id, LinkId>(link: ScheduleLink<Id, LinkId>, known: (id: Id) => boolean): readonly [fromEnd: boolean, toEnd: boolean, lag: number, elapsed: boolean, percent: number | undefined] {
  if (!known(link.source) || !known(link.target)) throw new ScheduleError(`link ${String(link.id)}: unknown task`);
  const sides = LINK_SIDES[link.type];
  if (!sides) throw new ScheduleError(`link ${String(link.id)}: unknown type ${String(link.type)}`);
  const l = link.lag ?? 0;
  const unit = link.lagUnit ?? 'work';
  if (unit === 'percent') {
    if (!Number.isFinite(l)) throw new ScheduleError(`link ${String(link.id)}: a percent lag must be a finite number`);
    return [sides[0], sides[1], 0, false, l || undefined];
  }
  if (unit !== 'work' && unit !== 'elapsed') throw new ScheduleError(`link ${String(link.id)}: unknown lag unit ${String(unit)}`);
  if (!Number.isSafeInteger(l)) throw new ScheduleError(`link ${String(link.id)}: lag must be an integer of ${unit === 'work' ? 'work' : 'clock'} minutes`);
  return [sides[0], sides[1], l, unit === 'elapsed' && l !== 0, undefined];
}

/** Room for a target's links in a grouped link key: target index times this, plus the link's place in its list. */
const GROUP = 2 ** 20;

const inherit = (g: Graph, v: number): number[] => {
  const all = [...g.own[v]!];
  for (let a = g.parent[v]!; a >= 0; a = g.parent[a]!) all.push(...g.own[a]!);
  return all;
};

function compile<Id, LinkId>(input: ScheduleInput<Id, LinkId>, forward: boolean, preserve: boolean, grouped: boolean) {
  const tasks = [...input.tasks];
  const kids = new Map<Id, ScheduleTask<Id>[]>();
  for (const t of tasks) {
    if (t.parent === undefined) continue;
    const list = kids.get(t.parent);
    if (list) list.push(t);
    else kids.set(t.parent, [t]);
  }
  // A summary with children, all of them left out, is left out too, and one without children is a leaf, left out with
  // no start. A parent chain that loops is reported below.
  const out = new Map<Id, boolean>();
  const isOut = (t: ScheduleTask<Id>): boolean => {
    if (t.unscheduled) return true;
    if (t.kind !== 'summary') return false;
    const list = kids.get(t.id);
    if (!list) return t.start === undefined;
    if (out.has(t.id)) return out.get(t.id)!;
    out.set(t.id, false);
    const v = list.every(isOut);
    out.set(t.id, v);
    return v;
  };
  const index = new Map<Id, number>();
  const skipped = new Set<Id>();
  const ids: Id[] = [];
  const live: ScheduleTask<Id>[] = [];
  for (const t of tasks) {
    if (index.has(t.id) || skipped.has(t.id)) throw new ScheduleError(`duplicate task id ${String(t.id)}`);
    if (isOut(t)) {
      skipped.add(t.id);
      continue;
    }
    index.set(t.id, ids.push(t.id) - 1);
    live.push(t);
  }
  const n = ids.length;
  const parent = new Array<number>(n).fill(-1);
  const children: number[][] = Array.from({ length: n }, () => []);
  live.forEach((t, i) => {
    if (t.parent === undefined || skipped.has(t.parent)) return;
    const pi = index.get(t.parent);
    if (pi === undefined) throw new ScheduleError(`task ${String(t.id)}: unknown parent ${String(t.parent)}`);
    if (live[pi]!.kind !== 'summary') throw new ScheduleError(`task ${String(t.id)}: parent ${String(t.parent)} is not a summary`);
    parent[i] = pi;
    children[pi]!.push(i);
  });
  for (let i = 0; i < n; i++) {
    let a = parent[i]!;
    for (let steps = 0; a >= 0; steps++, a = parent[a]!) {
      if (steps > n) throw new ScheduleError(`task ${String(ids[i])}: parent chain loops`);
    }
  }
  const hub = live.map((t, i) => t.kind === 'summary' && children[i]!.length > 0);
  const leaves: number[][] = new Array(n);
  const leavesOf = (s: number): number[] => (leaves[s] ??= hub[s] ? children[s]!.flatMap(leavesOf) : [s]);
  for (let i = 0; i < n; i++) leavesOf(i);
  const cal = live.map((t) => calendarOf(input, t));
  const dur = live.map((t, i) => durationOf(t, cal[i]!, hub[i]!));
  const own: number[][] = Array.from({ length: n }, () => []);
  const graph: Graph = {
    n,
    hub,
    parent,
    children,
    leaves,
    cal,
    dur,
    sk: new Array<Snap>(n),
    ek: new Array<Snap>(n),
    lo: new Array<number>(n),
    loS: new Array<boolean>(n),
    hiS: new Array<boolean>(n),
    keepS: new Array<boolean>(n),
    hi: new Array<number>(n),
    mode: new Array<number>(n),
    fixed: new Array<number | null>(n).fill(null),
    keep: new Array<number | null>(n).fill(null),
    as: new Array<number | null>(n).fill(null),
    ae: new Array<number | null>(n).fill(null),
    col: new Array<number>(n).fill(0),
    from: new Array<number>(n).fill(-Infinity),
    fromC: new Array<number>(n).fill(STATUS),
    linked: new Array<boolean>(n).fill(true),
    own,
    incoming: [],
    outgoing: Array.from({ length: n }, () => []),
    src: [],
    tgt: [],
    fromEnd: [],
    toEnd: [],
    lag: [],
    elapsed: [],
    percent: [],
    key: [],
    targets: [],
  };
  live.forEach((t, i) => setFields(graph, i, t, forward, preserve, statusOf(input, live, parent, i), input.outOfSequence === 'override'));

  const linkIds: LinkId[] = [];
  const known = (id: Id) => index.has(id) || skipped.has(id);
  const place = new Map<Id, number>();
  for (const link of input.links) {
    const [fromEnd, toEnd, lag, elapsed, percent] = checkLink(link, known);
    const j = grouped ? (place.get(link.target) ?? 0) : 0;
    if (grouped) place.set(link.target, j + 1);
    const s = index.get(link.source);
    const t = index.get(link.target);
    if (s === undefined || t === undefined) continue;
    const k = linkIds.push(link.id) - 1;
    const resolved = percent === undefined || hub[s] ? lag : percentOf(live[s]!, graph.col[s]!, percent);
    graph.src.push(s);
    graph.tgt.push(t);
    graph.fromEnd.push(fromEnd);
    graph.toEnd.push(toEnd);
    graph.lag.push(resolved);
    graph.elapsed.push(elapsed || percentElapsed(live[s]!, percent, resolved));
    graph.percent.push(percent);
    graph.key.push(grouped ? t * GROUP + j : k);
    graph.targets.push(leaves[t]!);
    own[t]!.push(k);
    graph.outgoing[s]!.push(k);
  }
  for (let i = 0; i < n; i++) graph.incoming.push(hub[i] ? [] : inherit(graph, i));
  return { graph, ids, linkIds, live, index };
}

type Order = { readonly order: number[] } | { readonly cycles: { tasks: number[]; links: number[] }[] };

/** Depth-first over predecessors. Every back edge closes a cycle, so each cyclic group yields at least one. */
function topoOrder(g: Graph): Order {
  const preds = (i: number): readonly [nodes: readonly number[], via: readonly number[]] =>
    g.hub[i] ? [g.children[i]!, g.children[i]!.map(() => -1)] : [g.incoming[i]!.map((l) => g.src[l]!), g.incoming[i]!];
  const state = new Uint8Array(g.n);
  const depth = new Int32Array(g.n);
  const order: number[] = [];
  const cycles: { tasks: number[]; links: number[] }[] = [];
  const stack: { node: number; via: number; next: number; preds: readonly [readonly number[], readonly number[]] }[] = [];
  for (let root = 0; root < g.n; root++) {
    if (state[root]) continue;
    state[root] = 1;
    stack.push({ node: root, via: -1, next: 0, preds: preds(root) });
    while (stack.length > 0) {
      const top = stack.at(-1)!;
      const [nodes, via] = top.preds;
      if (top.next === nodes.length) {
        stack.pop();
        state[top.node] = 2;
        order.push(top.node);
        continue;
      }
      const k = top.next++;
      const p = nodes[k]!;
      if (state[p] === 0) {
        state[p] = 1;
        depth[p] = stack.length;
        stack.push({ node: p, via: via[k]!, next: 0, preds: preds(p) });
      } else if (state[p] === 1) {
        const frames = stack.slice(depth[p]);
        const links = [via[k]!, ...frames.slice(1).map((f) => f.via)].reverse();
        cycles.push({ tasks: frames.map((f) => f.node).reverse(), links: links.filter((l) => l >= 0) });
      }
    }
  }
  return cycles.length > 0 ? { cycles } : { order };
}

/** Whether bound `b` breaks position `q`: planning forward, a lower bound past it; backward, an upper bound before it. */
const passes = (b: number, q: number) => b > q;
const before = (b: number, q: number) => b < q;

/** Real minutes between start positions `a` and `b` of leaf `i`, so sizes compare across calendars. */
const span = (g: Graph, i: number, a: number, b: number) => Math.abs(instant(g.cal[i]!, g.sk[i]!, a) - instant(g.cal[i]!, g.sk[i]!, b));

/** What a task's readers see changed after it was placed again. */
const MOVED = 1;
const BOUND = 2;
const RECAUSED = 4;

interface State<Id, LinkId> {
  readonly g: Graph;
  readonly ids: Id[];
  readonly linkIds: LinkId[];
  readonly live: ScheduleTask<Id>[];
  readonly index: Map<Id, number>;
  order: number[];
  leaves: number[];
  cycles: Cycle<Id, LinkId>[] | undefined;
  /** The pass on the anchor's side: every leaf at its bounds or current date, with the conflicts that leaves. */
  readonly first: Placement;
  /** The schedule: `first` with ALAP tasks moved late (planning forward) or ASAP tasks early (backward). */
  readonly last: Placement;
  /** Per task, the conflicts the first pass leaves as flat (violated, by, real minutes broken by) triples. */
  readonly conflicts: (number[] | undefined)[];
  /** Tasks to place again in the first pass, the last pass, and the summary rollup of the last pass. */
  readonly dirty: readonly [Uint8Array, Uint8Array, Uint8Array];
  /** Which project each task is in, numbered from 0. All 0 where no task names one. */
  readonly group: readonly number[];
  /** The derived anchor of each project: the finish of its first pass planning forward, its start planning backward. */
  far: readonly number[];
  start: number;
  finish: number;
}

/**
 * The schedule of one input, kept current under edits. Each pass places again only the tasks marked dirty and marks
 * the readers of whatever moved, in topological order, so a pass gives the same result as placing every task: a
 * fresh engine is the case where every task starts dirty. Between `begin` and `commit`, `rollback` restores the state.
 */
export class Engine<Id, LinkId> {
  readonly forward: boolean;
  private readonly settings: ScheduleInput<Id, LinkId>;
  private readonly anchor: number;
  private readonly preserve: boolean;
  private readonly strict: boolean;
  /** With `grouped`, the input as edited: every task, and each task's incoming links in their input order. */
  private readonly grouped: boolean;
  private readonly tasksIn: ScheduleTask<Id>[];
  private readonly linksIn = new Map<Id, readonly ScheduleLink<Id, LinkId>[]>();
  private readonly at = new Map<Id, number>();
  private s!: State<Id, LinkId>;
  private log: { readonly placements: Placement[]; readonly values: number[]; readonly limits: number[]; readonly undo: (() => void)[] } | undefined;
  /**
   * The held task's integer fields, and apart from them its two limits, which may be Infinity. A typed or mixed buffer
   * would hand the integers back as doubles, and rollback would then turn the placements into double arrays, so that
   * code shared with `schedule()` saw two array kinds and the full pass ran slower.
   */
  private readonly was = [0, 0, 0, 0, 0, 0, 0, 0];
  private readonly wasLimits = [Infinity, Infinity];
  private moved = new Set<number>();
  private movedAll = false;

  /**
   * With `grouped`, the engine takes `update`s, and orders links by target task, then by their order within it, which
   * is the input order when the input lists each task's links together in task order.
   */
  constructor(input: ScheduleInput<Id, LinkId>, grouped = false) {
    this.settings = input;
    this.forward = 'start' in input.project;
    this.anchor = 'start' in input.project ? input.project.start : input.project.end;
    this.preserve = input.gaps !== 'compress';
    this.strict = input.conflicts === 'strict';
    this.grouped = grouped;
    this.tasksIn = grouped ? [...input.tasks] : [];
    if (grouped) {
      this.tasksIn.forEach((t, k) => this.at.set(t.id, k));
      for (const l of input.links) this.linksIn.set(l.target, [...(this.linksIn.get(l.target) ?? []), l]);
    }
    this.load(grouped ? this.groupedInput() : input);
  }

  get cycles(): readonly Cycle<Id, LinkId>[] | undefined {
    return this.s.cycles;
  }

  indexOf(id: Id): number | undefined {
    return this.s.index.get(id);
  }

  /** Scheduled tasks. */
  get size(): number {
    return this.s.ids.length;
  }

  idOf(i: number): Id {
    return this.s.ids[i]!;
  }

  dates(i: number): { start: Minute; end: Minute } {
    return { start: asMinute(this.s.last.start[i]!), end: asMinute(this.s.last.end[i]!) };
  }

  /** Where the segments of split task `i` landed, or undefined for any other task. */
  segments(i: number): readonly Segment[] | undefined {
    const t = this.s.live[i]!;
    if (t.kind !== 'task') return undefined;
    if (t.actual) return this.actualSegments(i, t);
    return t.segments ? placeSegments(this.s.g.cal[i]!, asMinute(this.s.last.start[i]!), t.segments) : undefined;
  }

  /** What a finished or started task did and has left: its segments inside its actual dates, then what is left where it landed. */
  private actualSegments(i: number, t: ScheduleTask<Id> & { kind: 'task' }): readonly Segment[] | undefined {
    const { g, last } = this.s;
    const cal = g.cal[i]!;
    const start = last.start[i]!;
    const end = last.end[i]!;
    const at = posOf(cal, start);
    const place = (list: readonly WorkSegment[], q: number) => list.map((s) => ({ start: instant(cal, S, q + s.offset), end: instant(cal, E, q + s.offset + s.duration) }));
    const d = t.segments ? 0 : g.dur[i]!;
    let out: { start: Minute; end: Minute }[];
    if (g.fixed[i] === null) {
      const { offset, head: whole, tail } = tailOf(patternOf(t, t.duration ?? d), t.actual!.remaining!);
      const q = last.q[i]!;
      // Ahead of plan, the work left starts before the length says the done part ends: the done part ends there.
      const head = whole.filter((s) => at + s.offset < q).map((s) => ({ offset: s.offset, duration: Math.min(s.duration, q - at - s.offset) }));
      const done = head.at(-1);
      const touches = done && at + done.offset + done.duration === q;
      out = [...place(head, at), ...place(tail, q - offset)];
      if (touches && tail.length > 0) out.splice(head.length - 1, 2, { start: out[head.length - 1]!.start, end: out[head.length]!.end });
    } else out = place(patternOf(t, d), at).filter((s, k) => k === 0 || s.start < end);
    if (out.length === 0) return undefined;
    if (out.length < 2 && !t.segments) return undefined;
    out[0] = { start: asMinute(start), end: out[0]!.end };
    out[out.length - 1] = { start: out.at(-1)!.start, end: asMinute(end) };
    // A task finished before it started spans nothing, so it has no parts.
    const kept = out.filter((p) => p.end > p.start);
    return kept.length > 0 ? kept : undefined;
  }

  /** Tasks whose dates changed since `begin`, or undefined for all of them. */
  touched(): ReadonlySet<number> | undefined {
    return this.movedAll ? undefined : this.moved;
  }

  begin(): void {
    this.log = { placements: [], values: [], limits: [], undo: [] };
    this.moved = new Set();
    this.movedAll = false;
  }

  commit(): void {
    this.log = undefined;
  }

  rollback(): void {
    const log = this.log!;
    this.log = undefined;
    const v = log.values;
    const lim = log.limits;
    for (let k = log.placements.length - 1; k >= 0; k--) {
      const p = log.placements[k]!;
      const b = k * 9;
      const i = v[b]!;
      p.q[i] = v[b + 1]!;
      p.start[i] = v[b + 2]!;
      p.end[i] = v[b + 3]!;
      p.srcStart[i] = v[b + 4]!;
      p.srcEnd[i] = v[b + 5]!;
      p.cause[i] = v[b + 6]!;
      p.limSC[i] = v[b + 7]!;
      p.limEC[i] = v[b + 8]!;
      p.limS[i] = lim[k * 2]!;
      p.limE[i] = lim[k * 2 + 1]!;
    }
    for (let k = log.undo.length - 1; k >= 0; k--) log.undo[k]!();
  }

  /**
   * Replaces tasks (by id) and the incoming links of tasks (by target id), then places again what that can move.
   * Needs `grouped`. A change to the summary tree, a project key, or which tasks are scheduled compiles everything again; a change to a
   * task that stays unscheduled under the same parent places nothing.
   */
  update(tasks: Iterable<ScheduleTask<Id>>, links: ReadonlyMap<Id, readonly ScheduleLink<Id, LinkId>[]> = new Map()): void {
    const s = this.s;
    let rebuild = s.cycles !== undefined;
    const edited: [number, ScheduleTask<Id>][] = [];
    for (const t of tasks) {
      const k = this.at.get(t.id);
      if (k === undefined) throw new ScheduleError(`unknown task ${String(t.id)}`);
      const old = this.tasksIn[k]!;
      this.tasksIn[k] = t;
      this.later(() => (this.tasksIn[k] = old));
      // An unscheduled task that moves in the tree can leave a summary with no scheduled child, or give it one.
      if (old.unscheduled && t.unscheduled && old.parent === t.parent) continue;
      const i = s.index.get(t.id);
      if (i === undefined || old.unscheduled || t.unscheduled || old.parent !== t.parent || (old.kind === 'summary') !== (t.kind === 'summary') || (t.kind === 'summary' && t.start === undefined && !s.g.hub[i]) || old.projectKey !== t.projectKey) rebuild = true;
      else edited.push([i, t]);
    }
    for (const [id, list] of links) {
      if (!this.at.has(id)) throw new ScheduleError(`unknown task ${String(id)}`);
      const old = this.linksIn.get(id);
      this.linksIn.set(id, list);
      this.later(() => (old ? this.linksIn.set(id, old) : this.linksIn.delete(id)));
      if (!s.index.has(id)) rebuild = true;
    }
    if (rebuild) return this.load(this.groupedInput());

    const { g, live } = s;
    const olds = edited.map(([i]) => {
      const was = [g.cal[i]!, g.dur[i]!, g.sk[i]!, g.ek[i]!, g.lo[i]!, g.hi[i]!, g.loS[i]!, g.mode[i]!, g.fixed[i] ?? null, g.keep[i] ?? null, g.keepS[i]!, live[i]!, g.as[i] ?? null, g.ae[i] ?? null, g.col[i]!, g.from[i]!, g.fromC[i]!, g.linked[i]!, g.hiS[i]!] as const;
      this.later(() => ([g.cal[i], g.dur[i], g.sk[i], g.ek[i], g.lo[i], g.hi[i], g.loS[i], g.mode[i], g.fixed[i], g.keep[i], g.keepS[i], live[i], g.as[i], g.ae[i], g.col[i], g.from[i], g.fromC[i], g.linked[i], g.hiS[i]] = was));
      return was;
    });
    for (const [i, t] of edited) {
      live[i] = t;
      g.cal[i] = calendarOf(this.settings, t);
    }
    for (const [i, t] of edited) g.dur[i] = durationOf(t, g.cal[i]!, g.hub[i]!);
    edited.forEach(([i, t], k) => {
      setFields(g, i, t, this.forward, this.preserve, statusOf(this.settings, live, g.parent, i), this.settings.outOfSequence === 'override');
      if (this.moves(i, olds[k]!)) this.touch(i);
      if (g.hub[i]) return;
      for (const l of g.outgoing[i]!) {
        const percent = g.percent[l];
        if (percent === undefined) continue;
        const resolved = percentOf(t, g.col[i]!, percent);
        this.relag(l, resolved, percentElapsed(t, percent, resolved));
      }
    });
    if (links.size > 0) {
      const m = g.src.length;
      this.later(() => {
        for (const a of [g.src, g.tgt, g.fromEnd, g.toEnd, g.lag, g.elapsed, g.percent, g.key, g.targets, s.linkIds]) a.length = m;
      });
      for (const t of [...links.keys()].map((id) => s.index.get(id)!).sort((a, b) => a - b)) this.relink(t, links.get(s.ids[t]!)!);
      if (!this.reorder()) return;
    }
    this.settle(false);
  }

  private later(undo: () => void): void {
    this.log?.undo.push(undo);
  }

  private groupedInput(): ScheduleInput<Id, LinkId> {
    return { ...this.settings, tasks: this.tasksIn, links: this.tasksIn.flatMap((t) => this.linksIn.get(t.id) ?? []) };
  }

  private load(input: ScheduleInput<Id, LinkId>): void {
    const { graph: g, ids, linkIds, live, index } = compile(input, this.forward, this.preserve, this.grouped);
    const old = this.s;
    if (old) this.later(() => (this.s = old));
    const numbers = new Map<string | number | undefined, number>();
    const group = live.map((_, i) => {
      const key = projectOf(live, g.parent, i);
      if (!numbers.has(key)) numbers.set(key, numbers.size);
      return numbers.get(key)!;
    });
    this.s = {
      g,
      ids,
      linkIds,
      live,
      index,
      order: [],
      leaves: [],
      cycles: undefined,
      first: new Placement(g.n),
      last: new Placement(g.n),
      conflicts: new Array<undefined>(g.n).fill(undefined),
      dirty: [new Uint8Array(g.n), new Uint8Array(g.n), new Uint8Array(g.n)],
      group,
      far: [],
      start: NaN,
      finish: NaN,
    };
    const wasAll = this.movedAll;
    this.movedAll = true;
    if (!this.reorder()) return;
    this.settle(true);
    // Inside `begin`, compare with the schedule before this compile so `touched` stays exact.
    if (old && this.log && !old.cycles && !wasAll) this.movedSince(old);
  }

  /** Sets `moved` to what moved before the compile, plus the tasks whose dates differ from `old` or that are new. */
  private movedSince(old: State<Id, LinkId>): void {
    const s = this.s;
    const moved = new Set<number>();
    for (const i of this.moved) {
      const k = s.index.get(old.ids[i]!);
      if (k !== undefined) moved.add(k);
    }
    for (let i = 0; i < s.ids.length; i++) {
      const k = old.index.get(s.ids[i]!);
      if (k === undefined || old.last.start[k] !== s.last.start[i] || old.last.end[k] !== s.last.end[i]) moved.add(i);
    }
    this.moved = moved;
    this.movedAll = false;
  }

  private reorder(): boolean {
    const s = this.s;
    const was = { order: s.order, leaves: s.leaves, cycles: s.cycles };
    this.later(() => Object.assign(s, was));
    const topo = topoOrder(s.g);
    if ('cycles' in topo) {
      s.cycles = topo.cycles.map((c) => ({ tasks: c.tasks.map((i) => s.ids[i]!), links: c.links.map((l) => s.linkIds[l]!) }));
      return false;
    }
    s.cycles = undefined;
    s.order = topo.order;
    s.leaves = topo.order.filter((i) => !s.g.hub[i]);
    return true;
  }

  /**
   * Whether new fields can place task `i` anywhere else. Only a kept start that changed can matter, and a task told to
   * keep the start it already has stays, unless it sits on its constraint's far side, where a bound that reaches the
   * same position gives a different cause.
   */
  private moves(i: number, was: readonly unknown[]): boolean {
    const { g, first } = this.s;
    const now = [g.cal[i], g.dur[i], g.sk[i], g.ek[i], g.lo[i], g.hi[i], g.loS[i], g.mode[i], g.fixed[i]];
    if (now.some((v, k) => v !== was[k])) return true;
    if ([g.as[i], g.ae[i], g.col[i], g.from[i], g.fromC[i], g.linked[i], g.hiS[i]].some((v, k) => v !== was[k + 12])) return true;
    const q = first.q[i]!;
    // The same stored start on the other side of the same work position moves nothing but what a milestone shows.
    if (g.keep[i] === was[9]) return g.keepS[i] !== was[10];
    const [far, cause] = farBound(g, i, this.forward);
    return g.keep[i] !== q || (first.cause[i] === cause && q === far);
  }

  /** Marks task `i`, whose own fields changed, and the tasks whose backward bounds read its duration and calendar. */
  private touch(i: number): void {
    const { g, dirty } = this.s;
    dirty[0][i] = dirty[1][i] = 1;
    const backward = dirty[this.forward ? 1 : 0];
    for (const l of g.incoming[i]!) backward[g.src[l]!] = 1;
  }

  /** Gives link `l` another lag, in work or clock minutes, and marks both its ends. */
  private relag(l: number, lag: number, elapsed: boolean): boolean {
    const { g, dirty } = this.s;
    const old = g.lag[l]!;
    const wasElapsed = g.elapsed[l]!;
    if (old === lag && wasElapsed === elapsed) return false;
    g.lag[l] = lag;
    g.elapsed[l] = elapsed;
    this.later(() => ((g.lag[l] = old), (g.elapsed[l] = wasElapsed)));
    for (const v of g.targets[l]!) dirty[0][v] = dirty[1][v] = 1;
    dirty[this.forward ? 1 : 0][g.src[l]!] = 1;
    return true;
  }

  /**
   * Work minutes `percent` of summary `u`'s span is, where the first pass put it: known planning forward, as a summary
   * is placed before what follows it. Planning backward it is placed after, so the lag counts as none.
   */
  private summaryLag(u: number, percent: number): number {
    const { g, first } = this.s;
    return this.forward ? Math.round((Math.max(0, g.cal[u]!.workBetween(asMinute(first.start[u]!), asMinute(first.end[u]!))) * percent) / 100) || 0 : 0;
  }

  private relink(t: number, list: readonly ScheduleLink<Id, LinkId>[]): void {
    const s = this.s;
    const { g, dirty } = s;
    const backward = dirty[this.forward ? 1 : 0];
    const swap = (lists: number[][], i: number, next: number[]) => {
      const old = lists[i]!;
      lists[i] = next;
      this.later(() => (lists[i] = old));
    };
    for (const l of g.own[t]!) {
      const u = g.src[l]!;
      swap(g.outgoing, u, g.outgoing[u]!.filter((x) => x !== l));
      backward[u] = 1;
    }
    const fresh: number[] = [];
    list.forEach((link, j) => {
      const [fromEnd, toEnd, lag, elapsed, percent] = checkLink(link, (id) => this.at.has(id));
      const u = s.index.get(link.source);
      if (u === undefined) return;
      const k = s.linkIds.push(link.id) - 1;
      const resolved = percent === undefined ? lag : g.hub[u] ? this.summaryLag(u, percent) : percentOf(s.live[u]!, g.col[u]!, percent);
      g.src.push(u);
      g.tgt.push(t);
      g.fromEnd.push(fromEnd);
      g.toEnd.push(toEnd);
      g.lag.push(resolved);
      g.elapsed.push(elapsed || percentElapsed(s.live[u]!, percent, resolved));
      g.percent.push(percent);
      g.key.push(t * GROUP + j);
      g.targets.push(g.leaves[t]!);
      const out = g.outgoing[u]!;
      const at = out.findIndex((x) => g.key[x]! > g.key[k]!);
      swap(g.outgoing, u, at < 0 ? [...out, k] : [...out.slice(0, at), k, ...out.slice(at)]);
      fresh.push(k);
      backward[u] = 1;
    });
    swap(g.own, t, fresh);
    for (const v of g.leaves[t]!) {
      swap(g.incoming, v, inherit(g, v));
      dirty[0][v] = dirty[1][v] = 1;
    }
  }

  private hold(p: Placement, i: number): void {
    const w = this.was;
    w[0] = p.q[i]!;
    w[1] = p.start[i]!;
    w[2] = p.end[i]!;
    w[3] = p.srcStart[i]!;
    w[4] = p.srcEnd[i]!;
    w[5] = p.cause[i]!;
    w[6] = p.limSC[i]!;
    w[7] = p.limEC[i]!;
    this.wasLimits[0] = p.limS[i]!;
    this.wasLimits[1] = p.limE[i]!;
  }

  /** Whether task `i` has other dates in `p` than it had at `hold`. */
  private shifted(p: Placement, i: number): boolean {
    return this.was[1] !== p.start[i] || this.was[2] !== p.end[i];
  }

  /** What changed at task `i` since `hold`, as MOVED, BOUND and RECAUSED bits. Journals the old values. */
  private diff(p: Placement, i: number): number {
    const w = this.was;
    const l = this.wasLimits;
    let f = 0;
    if (w[1] !== p.start[i] || w[2] !== p.end[i] || w[3] !== p.srcStart[i] || w[4] !== p.srcEnd[i]) f |= MOVED;
    if (w[0] !== p.q[i] || l[0] !== p.limS[i] || l[1] !== p.limE[i] || w[6] !== p.limSC[i] || w[7] !== p.limEC[i]) f |= BOUND;
    if (w[5] !== p.cause[i]) f |= RECAUSED;
    if (f !== 0 && this.log) {
      this.log.placements.push(p);
      this.log.values.push(i, w[0]!, w[1]!, w[2]!, w[3]!, w[4]!, w[5]!, w[6]!, w[7]!);
      this.log.limits.push(l[0]!, l[1]!);
    }
    return f;
  }

  /** Marks the tasks that read what task `i` changed: forward, its successors and summary; backward, its predecessors or children. */
  private readers(i: number, dirty: Uint8Array, forward: boolean): void {
    const g = this.s.g;
    if (forward) {
      const a = g.parent[i]!;
      if (a >= 0) dirty[a] = 1;
      for (const l of g.outgoing[i]!) for (const v of g.targets[l]!) dirty[v] = 1;
    } else if (g.hub[i]) {
      for (const c of g.children[i]!) dirty[c] = 1;
    } else {
      for (const l of g.incoming[i]!) dirty[g.src[l]!] = 1;
    }
  }

  private mover(i: number): boolean {
    const g = this.s.g;
    return !g.hub[i] && g.fixed[i] === null && g.mode[i] === (this.forward ? ALAP : ASAP);
  }

  private late = 0;
  /** The link into leaf `i` that its actual dates break most, or -1. Sets `late` to by how many real minutes. */
  private outOfOrder(i: number): number {
    const { g, first: p } = this.s;
    const c = g.cal[i]!;
    let worst = -1;
    this.late = 0;
    for (const l of g.incoming[i]!) {
      const held = g.toEnd[l] ? g.ae[i] : g.as[i];
      if (held === null || held === undefined) continue;
      const u = g.src[l]!;
      const b = linkBound(g, l, i, g.fromEnd[l] ? p.srcEnd[u]! : p.srcStart[u]!) + (g.toEnd[l] ? g.dur[i]! : 0);
      const late = b > posOf(c, held) ? Math.max(1, instant(c, g.toEnd[l] ? E : S, b) - held) : 0;
      if (late > this.late) (this.late = late), (worst = l);
    }
    return worst;
  }

  /**
   * First placement: bound is the pass's own side; the constraint's other side may conflict with it. `atStart` is the
   * furthest bound that reads a start, which decides what a milestone shows.
   */
  private placeFirst(i: number, bound: number, cause: number, atStart: number): void {
    const { g, first: p, conflicts } = this.s;
    const forward = this.forward;
    const strict = this.strict;
    let found: number[] | undefined;
    const [opposite, far, farAtStart] = farBound(g, i, forward);
    // Planning backward, the status date and what a task has done bound it from below, where its constraint sits.
    const status = far !== CONSTRAINT;
    const breaks = forward ? passes : before;
    const k = g.keep[i] ?? null;
    const set = (q: number, why: number, start = q === atStart) => p.set(g, i, q, why, start);
    // Only a forward pass places a task after its predecessors, so only it can tell a link broken by what happened.
    if (forward && g.as[i] !== null) {
      const l = this.outOfOrder(i);
      if (l >= 0) found = [l, ACTUAL, this.late];
    }
    const f = g.fixed[i] ?? null;
    if (f !== null) {
      const by = g.as[i] === null ? FIXED : ACTUAL;
      if (breaks(bound, f)) (found ??= []).push(cause, by, span(g, i, bound, f));
      if (breaks(f, opposite)) (found ??= []).push(far, by, span(g, i, f, opposite));
      set(f, by, true);
    } else if (breaks(bound, opposite)) {
      // What is done and the status date are facts: a constraint they already break cannot win, and nothing goes before them.
      const wins = status || (strict && !(forward && g.from[i]! > opposite));
      (found ??= []).push(...(wins ? [cause, far, span(g, i, bound, opposite)] : [far, cause, span(g, i, bound, opposite)]));
      if (wins) set(opposite, far, farAtStart || opposite === atStart);
      else set(bound, cause);
    } else if (k === null || !breaks(k, bound)) set(bound, cause);
    else if (!breaks(opposite, k)) set(opposite, far, farAtStart || opposite === atStart || (opposite === k && g.keepS[i]!));
    else set(k, CURRENT, g.keepS[i]!);
    const old = conflicts[i];
    if (old === found) return;
    conflicts[i] = found;
    this.later(() => (conflicts[i] = old));
  }

  /** Places what is dirty, or with `all` every task, without tracking what moved. */
  private settle(all: boolean): void {
    const s = this.s;
    const { g, order, first, last } = s;
    const [d1, d2, d3] = s.dirty;
    const fw = this.forward;
    const n = order.length;
    if (this.log) {
      const was = [s.far, s.start, s.finish] as const;
      this.later(() => ([s.far, s.start, s.finish] = was));
    }
    for (let k = 0; k < n; k++) {
      const i = order[fw ? k : n - 1 - k]!;
      if (!all) {
        if (!d1[i]) continue;
        d1[i] = 0;
        this.hold(first, i);
      }
      if (g.hub[i]) {
        if (fw) {
          first.rollup(g, i);
          // A summary's span is work time, so a percent of it is a work lag.
          for (const l of g.outgoing[i]!) if (g.percent[l] !== undefined) this.relag(l, this.summaryLag(i, g.percent[l]!), false);
        } else hubLimits(g, first, i, null);
      } else {
        const bound = fw ? lower(g, first, i, this.anchor) : upper(g, first, i, this.anchor);
        this.placeFirst(i, bound, boundCause, boundStart);
      }
      if (all) continue;
      const f = this.diff(first, i);
      if (f === 0) continue;
      d2[i] = 1;
      // A start limit on a summary reaches the child that starts earliest, so a summary whose own start moves hands
      // that limit to another child, or takes it back, while the limit itself stays as it was. Only a child that
      // reads a limit in the second pass needs placing again, so a summary under no start limit marks nothing.
      if (fw && g.hub[i] && this.was[3] !== first.srcStart[i] && last.limS[i]! < Infinity)
        for (const c of g.children[i]!) if (g.hub[c] || this.mover(c)) d2[c] = 1;
      if (f & (fw ? MOVED : BOUND)) this.readers(i, d1, fw);
    }

    const { group, far: wasFar } = s;
    const far: number[] = [];
    for (const i of s.leaves) {
      const k = group[i]!;
      far[k] = fw ? Math.max(far[k] ?? -Infinity, first.srcEnd[i]!) : Math.min(far[k] ?? Infinity, first.srcStart[i]!);
    }
    if (!all) for (const i of s.leaves) if (far[group[i]!] !== wasFar[group[i]!] && this.mover(i)) d2[i] = 1;
    s.far = far;

    for (let k = 0; k < n; k++) {
      const i = order[fw ? n - 1 - k : k]!;
      if (!all) {
        if (!d2[i]) continue;
        d2[i] = 0;
        this.hold(last, i);
      }
      if (g.hub[i]) {
        if (fw) hubLimits(g, last, i, first);
        else last.rollup(g, i);
      } else if (this.mover(i)) {
        const q = fw ? upper(g, last, i, far[group[i]!]!, first) : lower(g, last, i, far[group[i]!]!);
        // Moved on, a milestone leaves the start its first-pass bound read behind, so it shows the end of the work there.
        if (fw ? q >= first.q[i]! : q <= first.q[i]!) last.set(g, i, q, boundCause, q === first.q[i] && first.start[i] === first.srcStart[i]);
        else last.copy(first, i);
      } else last.copy(first, i);
      if (all) continue;
      const f = this.diff(last, i);
      if (f & MOVED && this.log && this.shifted(last, i)) this.moved.add(i);
      if (fw) {
        if (f & BOUND) this.readers(i, d2, false);
        if (f & MOVED && g.parent[i]! >= 0) d3[g.parent[i]!] = 1;
      } else if (f & MOVED) this.readers(i, d2, true);
    }

    if (fw) {
      for (const i of order) {
        if (!all) {
          if (!d3[i]) continue;
          d3[i] = 0;
        }
        if (!g.hub[i]) continue;
        if (all) {
          last.rollup(g, i);
          continue;
        }
        this.hold(last, i);
        last.rollup(g, i);
        if (!(this.diff(last, i) & MOVED)) continue;
        if (this.log && this.shifted(last, i)) this.moved.add(i);
        if (g.parent[i]! >= 0) d3[g.parent[i]!] = 1;
      }
    }

    s.start = s.finish = this.anchor;
    if (s.leaves.length > 0) {
      s.start = Infinity;
      s.finish = -Infinity;
      for (const i of s.leaves) (s.start = Math.min(s.start, last.srcStart[i]!)), (s.finish = Math.max(s.finish, last.srcEnd[i]!));
    }
  }

  cause(c: number): Cause<LinkId> {
    const s = this.s;
    return c >= 0 ? { kind: 'link', link: s.linkIds[c]! } : c === CONSTRAINT ? { kind: 'constraint' } : c === FIXED ? { kind: 'fixed' } : c === CHILDREN ? { kind: 'children' } : c === CURRENT ? { kind: 'current' } : c === ACTUAL ? { kind: 'actual' } : c === STATUS ? { kind: 'statusDate' } : { kind: 'project' };
  }

  /**
   * Every conflict in the order the first pass met them, with raw cause codes and by how many real minutes the bound is
   * broken.
   */
  forEachConflict(visit: (task: Id, violated: number, by: number, amount: number) => void): void {
    const { order, conflicts, ids } = this.s;
    const n = order.length;
    for (let k = 0; k < n; k++) {
      const i = order[this.forward ? k : n - 1 - k]!;
      const found = conflicts[i];
      if (found) for (let j = 0; j < found.length; j += 3) visit(ids[i]!, found[j]!, found[j + 1]!, found[j + 2]!);
    }
  }

  /**
   * Each task's critical path window, as [start, finish] instants: the span its own project reached in the schedule,
   * or `from` to `to` for every task where no task names a project. A link out of the window still bounds its source,
   * so a task can be critical because another project needs it. `whole` reads the input as one project.
   */
  private windows(from: number, to: number, whole: boolean): readonly [from: readonly number[], to: readonly number[]] {
    const { g, live, last, leaves } = this.s;
    const keys = live.map((_, i) => projectOf(live, g.parent, i));
    if (whole || keys.every((k) => k === undefined)) return [new Array<number>(g.n).fill(from), new Array<number>(g.n).fill(to)];
    const spans = new Map<string | number | undefined, [number, number]>();
    for (const i of leaves) {
      const span = spans.get(keys[i]);
      if (span) (span[0] = Math.min(span[0], last.srcStart[i]!)), (span[1] = Math.max(span[1], last.srcEnd[i]!));
      else spans.set(keys[i], [last.srcStart[i]!, last.srcEnd[i]!]);
    }
    const lo = new Array<number>(g.n).fill(from);
    const hi = new Array<number>(g.n).fill(to);
    for (let i = 0; i < g.n; i++) {
      const span = spans.get(keys[i]);
      if (span) (lo[i] = span[0]), (hi[i] = span[1]);
    }
    return [lo, hi];
  }

  /**
   * Marks the tasks and the links that place each project's last unfinished work: from the leaves that cannot end later
   * without moving that end, back over every link whose bound is the early start it gave.
   */
  private longestPath(early: Placement, critical: boolean[], criticalLinks: Set<LinkId>): void {
    const { g, live, leaves, linkIds } = this.s;
    const ends = new Map<string | number | undefined, number>();
    const open = leaves.filter((i) => g.ae[i] === null);
    const keys = new Map(open.map((i) => [i, projectOf(live, g.parent, i)]));
    for (const i of open) ends.set(keys.get(i), Math.max(ends.get(keys.get(i)) ?? -Infinity, early.srcEnd[i]!));
    const stack = open.filter((i) => latest(g.cal[i]!, g.dur[i]!, true, ends.get(keys.get(i))!) <= early.q[i]!);
    while (stack.length > 0) {
      const v = stack.pop()!;
      if (critical[v]) continue;
      critical[v] = true;
      for (let a = g.parent[v]!; a >= 0 && !critical[a]; a = g.parent[a]!) critical[a] = true;
      if (!g.linked[v]) continue;
      for (const l of g.incoming[v]!) {
        const side = g.fromEnd[l] ? early.srcEnd : early.srcStart;
        const x = side[g.src[l]!]!;
        if (linkBound(g, l, v, x) !== early.q[v]) continue;
        const from = g.leaves[g.src[l]!]!.filter((u) => side[u] === x && g.ae[u] === null);
        if (from.length > 0) criticalLinks.add(linkIds[l]!);
        stack.push(...from);
      }
    }
  }

  /** `whole` measures slack against the whole plan, whatever project a task names. */
  result(cpm: boolean, whole = false): ScheduleResult<Id, LinkId> {
    const s = this.s;
    if (s.cycles) return { ok: false, cycles: s.cycles };
    const { g, order, last: sched, ids, linkIds, live } = s;
    const forward = this.forward;
    const total = new Array<number>(g.n).fill(cpm ? Infinity : NaN);
    const free = total.slice();
    const critical = new Array<boolean>(g.n).fill(false);
    const criticalLinks = new Set<LinkId>();
    const measure = this.settings.critical ?? { slack: 0 };
    if (measure !== 'longest-path' && Number.isNaN(measure.slack)) throw new ScheduleError('critical.slack must be a number of work minutes');
    let window: readonly [early: Placement, late: Placement] | undefined;
    if (cpm) {
      const [cpmStart, cpmFinish] = this.windows(forward ? this.anchor : s.start, forward ? s.finish : this.anchor, whole);
      const early = new Placement(g.n);
      forwardSweep(g, order, early, (v) => {
        const f = g.fixed[v];
        const q = f ?? lower(g, early, v, cpmStart[v]!);
        early.set(g, v, q, boundCause, f !== null || q === boundStart);
      });
      const late = new Placement(g.n);
      // `set`, not `q` alone, so the pass leaves the late dates behind; nothing downstream reads them, and the
      // backward sweep leaves a summary's own, so they are rolled up after it as the forward sweep rolls up `early`.
      backwardSweep(g, order, late, early, (u) => {
        const q = upper(g, late, u, cpmFinish[u]!, early);
        // A milestone shows at the end of the work at its position unless a bound that reads a start put it there.
        // The upper bounds do not say which, so it keeps the side the early placement gave it: with no slack the two
        // dates are then the same instant, as a reader comparing them expects.
        late.set(g, u, q, boundCause, early.start[u] === early.srcStart[u]);
      });
      for (const i of order) if (g.hub[i]) late.rollup(g, i);
      window = [early, late];
      backwardSweep(g, order, early, early, (u) => {
        total[u] = late.q[u]! - early.q[u]!;
        free[u] = Math.min(upper(g, early, u, cpmFinish[u]!, early) - early.q[u]!, total[u]!);
        if (g.ae[u] !== null) total[u] = free[u] = Infinity;
      });
      for (const i of order) {
        const a = g.parent[i]!;
        if (a >= 0) (total[a] = Math.min(total[a]!, total[i]!)), (free[a] = Math.min(free[a]!, free[i]!));
      }
      for (let i = 0; i < g.n; i++) {
        // Finished work has no room to slip: NaN, as without the critical path.
        if (total[i] === Infinity) total[i] = free[i] = NaN;
        if (measure !== 'longest-path') critical[i] = total[i]! <= measure.slack;
      }
      if (measure === 'longest-path') this.longestPath(early, critical, criticalLinks);
      else g.src.forEach((u, l) => {
        if (!critical[u] || !critical[g.tgt[l]!]) return;
        const binding = g.targets[l]!.some((v) => {
          if (!critical[v] || !g.linked[v]) return false;
          const x = g.fromEnd[l] ? early.srcEnd[u]! : early.srcStart[u]!;
          return linkBound(g, l, v, x) === early.q[v];
        });
        if (binding) criticalLinks.add(linkIds[l]!);
      });
    }

    const tasks = new Map<Id, ScheduledTask<LinkId>>();
    const changed: Id[] = [];
    for (let i = 0; i < g.n; i++) {
      const start = asMinute(sched.start[i]!);
      const end = asMinute(sched.end[i]!);
      const task: ScheduledTask<LinkId> = {
        start,
        end,
        cause: this.cause(sched.cause[i]!),
        totalSlack: total[i]!,
        freeSlack: free[i]!,
        critical: critical[i]!,
        ...(window && {
          earlyStart: asMinute(window[0].start[i]!),
          earlyEnd: asMinute(window[0].end[i]!),
          lateStart: asMinute(window[1].start[i]!),
          lateEnd: asMinute(window[1].end[i]!),
        }),
      };
      const segments = this.segments(i);
      tasks.set(ids[i]!, segments ? { ...task, segments } : task);
      const t = live[i]!;
      if ((t.start === undefined && t.end === undefined) || (t.start !== undefined && t.start !== start) || (t.end !== undefined && t.end !== end)) changed.push(ids[i]!);
    }
    const conflicts: Conflict<Id, LinkId>[] = [];
    this.forEachConflict((task, violated, by) => conflicts.push({ task, violated: this.cause(violated), by: this.cause(by) }));
    return { ok: true, tasks, changed, conflicts, criticalLinks, start: asMinute(s.start), finish: asMinute(s.finish) };
  }
}

/**
 * Schedules tasks over their links, constraints and calendars, then runs the critical path method on the result.
 * The package README states each rule.
 */
export function schedule<Id, LinkId = Id>(input: ScheduleInput<Id, LinkId>): ScheduleResult<Id, LinkId> {
  return new Engine(input).result(input.criticalPath !== false);
}
