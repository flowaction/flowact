import type { WorkCalendar } from './calendar.ts';
import type { Assignment } from './resources.ts';
import type { WorkSegment } from './segments.ts';
import type { Minute } from './time.ts';

/** The value an edit keeps, while one of the other two is worked out from it (`TaskFieldMap.fixed`). */
export type FixedValue = 'duration' | 'units' | 'work';

const VALUES = ['duration', 'units', 'work'] as const;

/** Which value one edited value makes the solver work out, per fixed value. */
const SOLVE: Record<FixedValue, Record<FixedValue, FixedValue>> = {
  duration: { units: 'work', duration: 'work', work: 'units' },
  units: { units: 'duration', duration: 'work', work: 'duration' },
  work: { units: 'duration', duration: 'units', work: 'duration' },
};

/**
 * What an edit makes the solver work out: the value it left alone when it changed the other two, else what `fixed`
 * says. Three changed values are taken as written, and so is a new record that holds fewer than two of them.
 */
export function solveFor(fixed: FixedValue, edited: ReadonlySet<FixedValue>, added: boolean): FixedValue | undefined {
  if (edited.size === 2) return VALUES.find((v) => !edited.has(v));
  return edited.size === 1 && !added ? SOLVE[fixed][[...edited][0]!] : undefined;
}

const TOL = 1e-6;
const share = (u: number | undefined) => Math.max(0, u ?? 1);

interface Piece {
  readonly from: number;
  readonly to: number;
  readonly units: number;
}

/** One assignment as stretches of constant units, in work positions from the task start. */
export interface Rate {
  /** Whether it runs to the task end, wherever that is; a dated or length assignment does not. */
  readonly open: boolean;
  readonly pieces: readonly Piece[];
}

/** `a` as pieces of constant units, in work minutes of `cal` from `start`, the task start. */
export function rateOf(a: Assignment, start: Minute | undefined, cal: WorkCalendar): Rate {
  const at = (t: Minute) => cal.workBetween(start ?? a.start!, t);
  const from = a.start !== undefined ? at(a.start) : Math.max(0, a.delay ?? 0);
  const to = a.start !== undefined ? Math.max(from, at(a.end)) : a.duration !== undefined ? from + Math.max(0, a.duration) : Infinity;
  const pieces: Piece[] = [];
  let p = from;
  for (const ph of a.phases ?? []) {
    const q = Math.min(p + Math.max(0, ph.duration), to);
    if (q > p) pieces.push({ from: p, to: q, units: share(ph.units) });
    p = q;
  }
  if (p < to) pieces.push({ from: p, to, units: share(a.units) });
  return { open: to === Infinity, pieces };
}

const within = (list: readonly Piece[], from: number, to: number) => list.reduce((sum, x) => sum + x.units * Math.max(0, Math.min(x.to, to) - Math.max(x.from, from)), 0);

/** The work `rates` book on a task `length` long, or on its segments: the same minutes `loadItems` books. */
export function workOf(rates: readonly Rate[], length: number, segments?: readonly WorkSegment[]): number {
  return rates.reduce(
    (sum, r) => sum + (segments ? segments.reduce((s, g) => s + within(r.pieces, g.offset, g.offset + g.duration), 0) : r.open ? within(r.pieces, 0, length) : within(r.pieces, -Infinity, Infinity)),
    0,
  );
}

/** The work `rates` book below work position `at`, inside `segments` where the task is split. */
export function workBelow(rates: readonly Rate[], at: number, segments?: readonly WorkSegment[]): number {
  const parts = segments ?? [{ offset: 0, duration: at }];
  return rates.reduce((sum, r) => sum + parts.reduce((s, g) => s + within(r.pieces, g.offset, Math.min(g.offset + g.duration, at)), 0), 0);
}

/** `rates` with everything below work position `at` taken off: what a task that is already that far along has left. */
export const ratesFrom = (rates: readonly Rate[], at: number): Rate[] =>
  rates.map((r) => ({ open: r.open, pieces: r.pieces.flatMap((p) => (p.to > at ? [{ ...p, from: Math.max(p.from, at) }] : [])) }));

/**
 * The first whole work position from the task start by which `rates` have booked `work` minutes, a segment that runs
 * past the last one carrying on. Undefined where they never do.
 */
export function finishOf(rates: readonly Rate[], work: number, segments?: readonly WorkSegment[]): number | undefined {
  const open = segments ? rates : rates.filter((r) => r.open);
  let left = work - (segments ? 0 : workOf(rates.filter((r) => !r.open), 0));
  if (left <= TOL) return work <= TOL && left >= -TOL ? 0 : undefined;
  const pieces = open.flatMap((r) => r.pieces);
  const edges = [0, ...pieces.flatMap((x) => [x.from, x.to]), ...(segments ?? []).flatMap((g, i) => (i === segments!.length - 1 ? [g.offset] : [g.offset, g.offset + g.duration]))];
  const cuts = [...new Set(edges.filter((x) => x >= 0 && x < Infinity))].sort((a, b) => a - b);
  for (let k = 0; k < cuts.length; k++) {
    const a = cuts[k]!;
    const b = cuts[k + 1] ?? Infinity;
    if (segments && !segments.some((g, i) => g.offset <= a && (i === segments.length - 1 || a < g.offset + g.duration))) continue;
    const rate = pieces.reduce((sum, x) => sum + (x.from <= a && a < x.to ? x.units : 0), 0);
    if (rate <= 0) continue;
    if (rate * (b - a) >= left - TOL) return a + Math.ceil(left / rate - TOL);
    left -= rate * (b - a);
  }
  return undefined;
}

/** The task's own rate: one unit wherever it works. The work position of `work` minutes of its own time is a `finishOf` of it. */
const WHOLE: readonly Rate[] = [{ open: true, pieces: [{ from: 0, to: Infinity, units: 1 }] }];

/** The work position by which a task `length` long, or its `segments`, has had `work` minutes of its own time. */
export const positionOf = (work: number, length: number, segments?: readonly WorkSegment[]): number => finishOf(WHOLE, work, segments) ?? length;

/** `a` with every units value, its phases included, multiplied by `k`. */
export const scaled = (a: Assignment, k: number): Assignment =>
  ({ ...a, units: share(a.units) * k, ...(a.phases && { phases: a.phases.map((p) => ({ ...p, units: share(p.units) * k })) }) }) as Assignment;

/** Assignment shapes without their resources, order aside: two lists with one key book the same work. */
export const shapeKey = (list: readonly Assignment[]) =>
  list
    .map((a) => JSON.stringify([a.delay ?? 0, a.duration ?? null, a.start ?? null, a.end ?? null, share(a.units), a.phases ?? []]))
    .sort()
    .join('|');
