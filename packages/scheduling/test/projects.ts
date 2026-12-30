import {
  asMinute,
  WorkCalendar,
  type Actual,
  type Constraint,
  type DatedConstraintType,
  type DayHours,
  type LinkType,
  type Minute,
  type ProjectAnchor,
  type ScheduleInput,
  type ScheduleLink,
  type ScheduleTask,
  type WorkSegment,
} from '@flowact/scheduling';
import { int, rng } from './rng.ts';

export const DAY = 1440;
export type Task = ScheduleTask<string>;
export type Link = ScheduleLink<string, string>;
export type Input = ScheduleInput<string, string>;

const officeHours: DayHours = [[480, 720], [780, 1020]];
export const office = new WorkCalendar({ week: [[], officeHours, officeHours, officeHours, officeHours, officeHours, []] });
/** Built here, not taken from the package: the reference states what an elapsed length means rather than sharing it. */
export const clock = new WorkCalendar({ week: Array.from({ length: 7 }, () => [[0, DAY]] as const) });
/** Whether the task's length is clock time, so it is placed around the clock in place of its calendar. */
export const isElapsed = (t: Task) => t.kind === 'task' && t.durationUnit === 'elapsed';

export const pick = <T>(random: () => number, xs: readonly T[]): T => xs[Math.floor(random() * xs.length)]!;

function randomHours(random: () => number): DayHours {
  if (random() < 0.25) return [];
  const grain = pick(random, [1, 15, 60]);
  const points = new Set<number>();
  const pairs = int(random, 1, 2);
  while (points.size < 2 * pairs) points.add(int(random, 0, DAY / grain) * grain);
  const sorted = [...points].sort((a, b) => a - b);
  const hours: [number, number][] = [];
  for (let i = 0; i < sorted.length; i += 2) hours.push([sorted[i]!, sorted[i + 1]!]);
  return hours;
}

/** A calendar with work in every week, so no query runs out of working time. */
export function randomCalendar(random: () => number, aroundDay: number): WorkCalendar {
  const week = Array.from({ length: 7 }, () => randomHours(random));
  if (week.every((h) => h.length === 0)) week[int(random, 0, 6)] = [[600, 900]];
  const exceptions = new Map<number, DayHours>();
  for (let i = int(random, 0, 4); i > 0; i--) exceptions.set(aroundDay + int(random, -3, 20), random() < 0.6 ? [] : randomHours(random));
  return new WorkCalendar({ week, exceptions });
}

export interface ProjectOptions {
  readonly tasks: readonly [min: number, max: number];
  readonly links: number;
  readonly calendars?: boolean;
  readonly constraints?: boolean;
  readonly summaries?: boolean;
  readonly fixed?: boolean;
  readonly unscheduled?: boolean;
  readonly backward?: boolean;
  readonly strict?: boolean;
  /** Milestones and zero-duration tasks. Default true. */
  readonly milestones?: boolean;
  /** Current start dates on most leaves, at random instants (work time or not). */
  readonly starts?: boolean;
  /** A start on half the summaries, most with an end or a duration: the stored span of one without children. */
  readonly datedSummaries?: boolean;
  readonly gaps?: 'preserve' | 'compress';
  /** Split tasks among the leaves. */
  readonly split?: boolean;
  /** Elapsed and percent lags on most links, next to the plain work lags. */
  readonly units?: boolean;
  /** Clock-time lengths (`durationUnit: 'elapsed'`) on about a third of the tasks. */
  readonly elapsed?: boolean;
  /** Mostly ALAP, so the second pass moves tasks the first pass has already placed. */
  readonly alap?: boolean;
  /** Most links leave a summary as SS or SF, and ALAP wins over ASAP: a start limit out of a summary reaches its earliest child. */
  readonly hubLinks?: boolean;
  /** Percent lags out of summaries too. */
  readonly hubPercent?: boolean;
  /** Actual dates on about half the leaves: finished, started, and started with the work left counted. */
  readonly actuals?: boolean;
  /** A status date on the input, and `outOfSequence` either way. */
  readonly statusDate?: boolean;
}

/** Two to four segments with work in every gap. */
export function randomSegments(random: () => number): WorkSegment[] {
  const out: WorkSegment[] = [];
  let offset = 0;
  for (let k = int(random, 2, 4); k > 0; k--) {
    const duration = int(random, 1, 4) * pick(random, [1, 30, 60, 240, 480]);
    out.push({ offset, duration });
    offset += duration + int(random, 1, 3) * pick(random, [1, 30, 60, 480]);
  }
  return out;
}

/** A finished task, one under way, or one whose work left is counted. A few ends land before their start and a few counts above the duration. */
/** The actual as a spread, or nothing: `exactOptionalPropertyTypes` takes no explicit undefined. */
export const actualOf = (a: Actual | undefined) => (a === undefined ? {} : { actual: a });

export function randomActual(random: () => number, when: () => Minute): Actual | undefined {
  if (random() < 0.5) return undefined;
  const start = when();
  const roll = random();
  if (roll < 0.4) return { start, end: asMinute(start + int(random, -2, 24) * 60) };
  if (roll < 0.6) return { start };
  return { start, remaining: int(random, 0, 10) * pick(random, [1, 30, 60, 240]) };
}

const DATED: readonly DatedConstraintType[] = ['SNET', 'SNLT', 'FNET', 'FNLT', 'MSO', 'MFO'];
const LINK_TYPES: readonly LinkType[] = ['FS', 'SS', 'FF', 'SF'];

/**
 * A random project whose links all run forward in depth-first leaf order and never join a summary to its own
 * subtree, so it has no cycle. Each task carries its leaf range `[first, last]` for planting cycles.
 */
export function randomProject(random: () => number, o: ProjectOptions): { input: Input; range: Map<string, [number, number]> } {
  const day0 = 20400 + int(random, 0, 30);
  const calendars = new Map<string, WorkCalendar>();
  if (o.calendars) for (let i = 0; i < 3; i++) calendars.set(`c${i}`, randomCalendar(random, day0));
  const calendar = o.calendars && random() < 0.5 ? randomCalendar(random, day0) : office;
  const count = int(random, o.tasks[0], o.tasks[1]);
  const tasks: Task[] = [];
  const range = new Map<string, [number, number]>();
  let slot = 0;
  const t0 = day0 * DAY + int(random, 0, DAY - 1);
  const someDate = () => asMinute(t0 + int(random, -2 * DAY, 12 * DAY));
  /** A summary's stored dates, on half of them: a start with an end, a duration or neither. */
  const storedSpan = () => {
    if (!o.datedSummaries || random() < 0.5) return {};
    const start = someDate();
    const roll = random();
    return roll < 0.4 ? { start, end: asMinute(start + int(random, -60, 3 * DAY)) } : roll < 0.8 ? { start, duration: int(random, 0, 4) * pick(random, [1, 60, 480]) } : { start };
  };
  const build = (parent: string | undefined, depth: number): void => {
    const id = `t${tasks.length}`;
    const summary = o.summaries && depth < 3 && tasks.length + 2 < count && random() < 0.25;
    const base = {
      id,
      ...(parent !== undefined && { parent }),
      ...(o.calendars && random() < 0.6 && { calendar: pick(random, [...calendars.keys()]) }),
      ...(o.unscheduled && random() < 0.05 && { unscheduled: true }),
    };
    if (summary) {
      tasks.push({ ...base, kind: 'summary', ...storedSpan() });
      const first = slot;
      const kids = int(random, o.milestones === false ? 1 : 0, 3);
      for (let k = 0; k < kids && tasks.length < count; k++) build(id, depth + 1);
      if (slot === first) slot++;
      range.set(id, [first, slot - 1]);
      return;
    }
    const roll = random();
    const constraint: Constraint | undefined = !o.constraints || roll < 0.5
      ? undefined
      : roll < (o.alap ? 0.95 : 0.6)
        ? { type: o.hubLinks && random() < 0.7 ? 'ALAP' : pick(random, ['ASAP', 'ALAP'] as const) }
        : { type: pick(random, DATED), date: someDate() };
    const zero = o.milestones ?? true;
    const milestone = zero && random() < 0.15;
    const duration = zero && random() < 0.08 ? 0 : int(random, 1, 4) * pick(random, [1, 30, 60, 240, 480]);
    const segments = o.split && !milestone && random() < 0.35 ? randomSegments(random) : undefined;
    // Rolled only under the flag, so every stream without it runs as it did.
    const unit = o.elapsed === true && !milestone && random() < 0.35 ? ({ durationUnit: 'elapsed' } as const) : {};
    tasks.push({
      ...base,
      ...(milestone ? { kind: 'milestone' as const } : segments ? { kind: 'task' as const, ...unit, segments } : { kind: 'task' as const, ...unit, duration }),
      ...(constraint && { constraint }),
      ...(o.fixed && random() < 0.05 && { fixedStart: someDate() }),
      ...(o.starts && random() < 0.8 && { start: someDate() }),
      ...(o.actuals ? actualOf(randomActual(random, someDate)) : {}),
    });
    range.set(id, [slot, slot]);
    slot++;
  };
  while (tasks.length < count) build(undefined, 0);

  const links: Link[] = [];
  const ids = tasks.map((t) => t.id);
  const hubs = tasks.filter((t) => t.kind === 'summary').map((t) => t.id);
  for (let tries = 0; links.length < o.links && tries < o.links * 20; tries++) {
    const a = o.hubLinks && hubs.length > 0 && random() < 0.75 ? pick(random, hubs) : pick(random, ids);
    const b = pick(random, ids);
    if (range.get(a)![1] >= range.get(b)![0]) continue;
    const lag = random() < 0.4 ? 0 : int(random, -8, 16) * pick(random, [1, 30, 60]);
    const roll = o.units ? random() : 1;
    const isSummary = tasks.find((t) => t.id === a)!.kind === 'summary';
    const unit = roll < 0.4 ? { lag: int(random, -6, 12) * pick(random, [1, 30, 60, 480, 1440]), lagUnit: 'elapsed' as const } : roll < 0.75 && (!isSummary || o.hubPercent) ? { lag: int(random, -8, 16) * 12.5, lagUnit: 'percent' as const } : lag !== 0 ? { lag } : {};
    const type = o.hubLinks && random() < 0.75 ? pick(random, ['SS', 'SF'] as const) : pick(random, LINK_TYPES);
    links.push({ id: `l${links.length}`, source: a, target: b, type, ...unit });
  }
  const anchor = asMinute(t0 + int(random, -DAY, DAY));
  const project: ProjectAnchor = o.backward ? { end: asMinute(anchor + 20 * DAY) } : { start: anchor };
  const status = o.statusDate && random() < 0.75 ? someDate() : undefined;
  return {
    input: {
      tasks,
      links,
      project,
      calendar,
      ...(o.calendars && { calendars }),
      ...(o.strict && { conflicts: 'strict' as const }),
      ...(o.gaps && { gaps: o.gaps }),
      ...(status !== undefined && { statusDate: status }),
      ...(o.statusDate && random() < 0.4 && { outOfSequence: 'override' as const }),
    },
    range,
  };
}

/**
 * What the engine treats as a leaf: anything but a summary with scheduled children. A summary whose children are all
 * unscheduled is unscheduled too, and one without children is unscheduled without a start and with one spans its
 * stored dates: the work from its start to its end, or its duration without an end.
 */
export function structure(input: Input) {
  const all = [...input.tasks];
  const out = (t: Task): boolean => {
    if (t.unscheduled) return true;
    if (t.kind !== 'summary') return false;
    const kids = all.filter((c) => c.parent === t.id);
    return kids.length === 0 ? t.start === undefined : kids.every(out);
  };
  const tasks = all.filter((t) => !out(t));
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const parentOf = (t: Task) => (t.parent !== undefined && byId.has(t.parent) ? t.parent : undefined);
  const children = new Map<string, string[]>();
  for (const t of tasks) {
    const p = parentOf(t);
    if (p !== undefined) children.set(p, [...(children.get(p) ?? []), t.id]);
  }
  const isHub = (id: string) => byId.get(id)!.kind === 'summary' && (children.get(id)?.length ?? 0) > 0;
  const leavesOf = (id: string): string[] => (isHub(id) ? children.get(id)!.flatMap(leavesOf) : [id]);
  const links = [...input.links].filter((l) => byId.has(l.source) && byId.has(l.target));
  const calOf = (id: string) => {
    const t = byId.get(id)!;
    if (isElapsed(t)) return clock;
    const key = t.calendar;
    return key === undefined ? input.calendar : input.calendars!.get(key)!;
  };
  const durOf = (id: string) => {
    const t = byId.get(id)!;
    if (t.kind !== 'summary') return spanOf(t);
    if (isHub(id)) return 0;
    return t.end !== undefined ? Math.max(0, calOf(id).workBetween(t.start!, t.end)) : (t.duration ?? 0);
  };
  /** Every (source leaf, target leaf) pair a link binds, since links on a summary apply to all its descendants. */
  const pairs = links.flatMap((l) => leavesOf(l.source).flatMap((a) => leavesOf(l.target).map((b) => ({ link: l, a, b }))));
  return { tasks, byId, parentOf, children, isHub, leavesOf, links, calOf, durOf, pairs };
}

/** Work minutes a task spans: its duration, for a split task its first segment start to its last segment end. */
export function spanOf(t: Task): number {
  if (t.kind !== 'task') return 0;
  if (t.segments === undefined) return t.duration;
  const last = t.segments.at(-1)!;
  return last.offset + last.duration;
}

/** A task given a duration rather than segments. */
export type PlainTask = Exclude<Task, { readonly segments: readonly WorkSegment[] }>;

export const fromEnd = (type: LinkType) => type === 'FS' || type === 'FF';
export const toEnd = (type: LinkType) => type === 'FF' || type === 'SF';

export { asMinute, int, rng, type Minute };
