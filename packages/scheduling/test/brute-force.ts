import assert from 'node:assert/strict';
import type { Actual, WorkCalendar, WorkSegment } from '@flowact/scheduling';
import { asMinute, fromEnd, isElapsed, structure, toEnd, type Input, type Link, type Minute } from './projects.ts';

const ORIGIN = asMinute(0);
const pos = (c: WorkCalendar, t: number) => c.workBetween(ORIGIN, t as Minute);
const startAt = (c: WorkCalendar, r: number) => c.next(c.add(ORIGIN, r));
const endAt = (c: WorkCalendar, r: number) => c.previous(c.add(ORIGIN, r));
const WINDOW = 400000;

/** Smallest r near `center` with `ok(r)`, for a predicate that turns true and stays true. */
function firstTrue(center: number, ok: (r: number) => boolean): number {
  let lo = center - WINDOW;
  let hi = center + WINDOW;
  assert.ok(!ok(lo) && ok(hi), 'search window brackets the answer');
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}
/** Largest r near `center` with `ok(r)`, for a predicate that is true and then turns false. */
const lastTrue = (center: number, ok: (r: number) => boolean) => firstTrue(center, (r) => !ok(r)) - 1;

export interface Expected {
  dates: Map<string, [number, number]>;
  total: Map<string, number>;
  free: Map<string, number>;
  /**
   * Per leaf with a conflict, by how many real minutes its first-pass start breaks the earliest and the latest start its
   * bounds allow. Planning forward the earliest comes from links, constraint and anchor and the latest
   * from the constraint alone; planning backward the other way round.
   */
  violations: Map<string, { early: number; late: number }>;
}

/**
 * Reference scheduler. Positions are work minutes in each task's own calendar. It states each rule as a check on
 * instants and finds positions by bisection, and it reaches the schedule by sweeping all tasks in input order
 * until nothing moves, so it shares neither the engine's closed-form inverses nor its topological order.
 */
/** The last `remaining` work minutes of a pattern: where they begin, from the task start, and the span they take with the gaps inside. */
function tailOf(segments: readonly WorkSegment[] | undefined, d: number, remaining: number) {
  const pattern = segments ?? [{ offset: 0, duration: d }];
  const whole = pattern.reduce((a, x) => a + x.duration, 0);
  const end = pattern.at(-1)!.offset + pattern.at(-1)!.duration;
  const extra = Math.max(0, remaining - whole);
  let done = Math.max(0, whole - remaining);
  for (const seg of pattern) {
    if (done >= seg.duration) {
      done -= seg.duration;
      continue;
    }
    return { offset: seg.offset + done, span: end + extra - seg.offset - done };
  }
  return { offset: end, span: extra };
}

export function bruteForce(input: Input): Expected {
  const s = structure(input);
  const forward = 'start' in input.project;
  const strict = input.conflicts === 'strict';
  const preserve = input.gaps !== 'compress';
  const override = input.outOfSequence === 'override';
  const status = input.statusDate;
  const leaves = s.tasks.map((t) => t.id).filter((id) => !s.isHub(id));
  const info = new Map(
    leaves.map((id) => {
      const c = s.calOf(id);
      const plan = s.durOf(id);
      const t = s.byId.get(id)!;
      // The status date in positions of this calendar: the first work minute at or after it.
      const now = status === undefined ? -Infinity : firstTrue(pos(c, status), (r) => startAt(c, r) >= status);
      const act: Actual | undefined = t.actual;
      const pin = act === undefined ? undefined : pos(c, act.start);
      const finished = act !== undefined && (act.end !== undefined || act.remaining === 0);
      const counted = act !== undefined && !finished && act.remaining !== undefined && t.fixedStart === undefined;
      const held = act !== undefined && !finished && !counted;
      let d = plan;
      let from = act === undefined ? (status === undefined ? -Infinity : now) : -Infinity;
      let done: Minute | undefined;
      if (finished) {
        done = asMinute(Math.max(act!.start, act!.end ?? endAt(c, pin! + plan)));
        d = pos(c, done) - pin!;
      } else if (held) {
        // No count of the work left: the task keeps its length, stretched to the status date if it ends before it.
        d = t.fixedStart === undefined ? Math.max(plan, now - pin!) : plan;
      } else if (counted) {
        const tail = tailOf(t.kind === 'task' ? t.segments : undefined, plan, act!.remaining!);
        d = tail.span;
        from = Math.max(pin! + (preserve || status === undefined ? tail.offset : 0), now);
      }
      const mStart = act !== undefined || !(d === 0 && !forward) ? startAt : endAt;
      const mEnd = act !== undefined || d > 0 || !forward ? endAt : startAt;
      // Actual dates beat a mode: the work left is placed from the front, even planning backward.
      const constraint = act !== undefined ? 'ASAP' : ((t.kind === 'summary' ? undefined : t.constraint?.type) ?? (forward ? 'ASAP' : 'ALAP'));
      // A zero-duration task sits at every instant of its work position, so a lower bound reads the latest of them and an upper bound the earliest.
      const late = d === 0 ? (r: number) => startAt(c, r) : undefined;
      const early = d === 0 ? (r: number) => endAt(c, r) : undefined;
      const start = (r: number) => mStart(c, r);
      const end = (r: number) => mEnd(c, r + d);
      const shown = act === undefined ? { start, end } : { start: () => act.start, end: done !== undefined ? () => done! : (r: number) => Math.max(end(r), act.start) };
      // A milestone planned forward is shown at the end of the work at its position unless a bound that reads a start sits there.
      const sways = act === undefined && d === 0 && forward;
      return [id, { c, d, start, end, lowStart: late ?? start, lowEnd: late ?? end, highStart: early ?? start, highEnd: early ?? end, constraint, task: t, act, pin, finished, counted, held, from, shown, sways }];
    }),
  );
  const at = (id: string) => info.get(id)!;
  /** Links into a leaf bind it, and limit their sources, unless its actual dates hold it. */
  const linked = (id: string) => at(id).act === undefined || (at(id).counted && !override);
  const startOf = (q: Map<string, number>, id: string) => at(id).shown.start(q.get(id)!);
  const endOf = (q: Map<string, number>, id: string) => at(id).shown.end(q.get(id)!);
  /** Per milestone, whether the bound it sits on reads a start, and the same at the placement a percent lag reads. */
  const atStart = new Map<string, boolean>();
  let shownAtStart = new Map<string, boolean>();
  /** What a leaf shows: its own instants, except a milestone the end of the work at its position. */
  const showStart = (q: Map<string, number>, f: Map<string, boolean>, l: string) => (at(l).sways && !f.get(l) ? endAt(at(l).c, q.get(l)!) : startOf(q, l));
  const showEnd = (q: Map<string, number>, f: Map<string, boolean>, l: string) => (at(l).sways && !f.get(l) ? endAt(at(l).c, q.get(l)!) : endOf(q, l));
  const side = (q: Map<string, number>, id: string, end: boolean) => (end ? endOf(q, id) : startOf(q, id));
  /**
   * Where a link out of `id` leaves from: its own side, or for a summary the side it shows, which is the earliest
   * start or the latest end of its leaves.
   */
  const from = (q: Map<string, number>, id: string, end: boolean) => {
    const under = s.leavesOf(id);
    const sides = under.map((l) => side(q, l, end));
    return end ? Math.max(...sides) : Math.min(...sides);
  };

  const constraintBounds = (id: string): [number, number] => {
    const { c, d, lowStart, lowEnd, highStart, highEnd, task, act, finished } = at(id);
    const k = task.kind === 'summary' ? undefined : task.constraint;
    if (!k || !('date' in k)) return [-Infinity, Infinity];
    // What has happened ignores every constraint, and only the constraints on the end reach the work a task has left.
    if (finished || (act !== undefined && k.type !== 'FNET' && k.type !== 'FNLT' && k.type !== 'MFO')) return [-Infinity, Infinity];
    const D = k.date;
    const p = pos(c, D);
    switch (k.type) {
      case 'SNET': return [firstTrue(p, (r) => lowStart(r) >= D), Infinity];
      case 'SNLT': return [-Infinity, lastTrue(p, (r) => highStart(r) <= D)];
      case 'FNET': return [firstTrue(p, (r) => lowEnd(r) >= D), Infinity];
      case 'FNLT': return [-Infinity, lastTrue(p, (r) => highEnd(r) <= D)];
      case 'MSO': return [p, p];
      case 'MFO': return [p - d, p - d];
    }
  };
  const bounds = new Map(leaves.map((id) => [id, constraintBounds(id)]));
  /** Under `gaps: 'preserve'`, the position whose start snaps the current start onto work time the way the task's start snaps. */
  const keep = new Map(
    leaves.flatMap((id) => {
      const { c, d, start, task, act } = at(id);
      const t = task.start;
      if (input.gaps === 'compress' || t === undefined || task.fixedStart !== undefined || act !== undefined) return [];
      return [[id, d === 0 && !forward ? lastTrue(pos(c, t), (r) => start(r) <= t) : firstTrue(pos(c, t), (r) => start(r) >= t)] as const];
    }),
  );
  /** Stored starts later than the end of the work before their position: they name the start of the work there. */
  const keepsStart = new Set([...keep].filter(([id, r]) => at(id).task.start! > endAt(at(id).c, r)).map(([id]) => id));
  const fixed = new Map(
    leaves.flatMap((id) => {
      // A task that is finished or under way sits at its actual start, over any pin.
      if (at(id).finished || at(id).held) return [[id, at(id).pin!] as const];
      const f = at(id).task.fixedStart;
      return f === undefined || at(id).counted ? [] : [[id, firstTrue(pos(at(id).c, f), (r) => at(id).lowStart(r) >= f)] as const];
    }),
  );

  /** Where the pass that resolves a percent lag out of a summary put the leaves under it. */
  let shown = new Map<string, number>();
  /** The lag in work minutes: a percent of the source's duration column, a summary's of the work across its span. */
  const lagOf = (link: Link): number => {
    if (link.lagUnit !== 'percent') return link.lag ?? 0;
    const t = s.byId.get(link.source)!;
    let work: number;
    if (s.isHub(link.source)) {
      if (!forward) return 0;
      const under = s.leavesOf(link.source);
      work = Math.max(0, s.calOf(link.source).workBetween(Math.min(...under.map((l) => showStart(shown, shownAtStart, l))) as Minute, Math.max(...under.map((l) => showEnd(shown, shownAtStart, l))) as Minute));
    } else work = t.kind === 'task' && t.segments ? t.segments.reduce((a, x) => a + x.duration, 0) : s.durOf(link.source);
    return Math.round((work * (link.lag ?? 0)) / 100) || 0;
  };
  // A percent of a clock-time length is clock time, so a percent lag out of an elapsed task counts around the clock.
  const elapsedOf = (link: Link) => (link.lagUnit === 'elapsed' || (link.lagUnit === 'percent' && isElapsed(s.byId.get(link.source)!))) && lagOf(link) !== 0;
  /** With `startsOnly`, just the links that read the start of their source, which show a milestone at a work start. */
  const linkLower = (q: Map<string, number>, id: string, startsOnly = false) => {
    let best = -Infinity;
    const { c, d, lowStart, lowEnd } = at(id);
    if (!linked(id)) return best;
    // One bound per link: a summary source has one departure point, not one for each leaf under it.
    for (const { link, b } of s.pairs) {
      if (b !== id || (startsOnly && fromEnd(link.type))) continue;
      const x = from(q, link.source, fromEnd(link.type));
      if (elapsedOf(link)) {
        const clock = lagOf(link);
        best = Math.max(best, firstTrue(pos(c, x + clock), (r) => (toEnd(link.type) ? lowEnd(r) : lowStart(r)) - x >= clock));
        continue;
      }
      best = Math.max(best, pos(c, x) + lagOf(link) - (toEnd(link.type) ? d : 0));
    }
    return best;
  };
  /** Whether a start-reading link out of `id`'s summary leaves from `id`, which is the earliest leaf in `p`. */
  const departs = (p: Map<string, number>, id: string, hub: string) => startOf(p, id) === Math.min(...s.leavesOf(hub).map((l) => startOf(p, l)));
  /** `placed`, where it is given, says which leaf a start-reading link out of a summary leaves from, so it limits that leaf alone. */
  const linkUpper = (q: Map<string, number>, id: string, placed: Map<string, number> | null = null) => {
    let best = Infinity;
    const { c, start, end } = at(id);
    for (const { link, a, b } of s.pairs) {
      // A started task holds its start, so only the links off its end can limit where it sits.
      if (a !== id || !linked(b) || (at(id).act !== undefined && !fromEnd(link.type))) continue;
      if (!fromEnd(link.type) && placed !== null && !departs(placed, id, link.source)) continue;
      const cb = at(b).c;
      const target = q.get(b)! + (toEnd(link.type) ? at(b).d : 0);
      const time = fromEnd(link.type) ? end : start;
      if (elapsedOf(link)) {
        const { lowStart, lowEnd } = at(b);
        const to = (toEnd(link.type) ? lowEnd : lowStart)(q.get(b)!);
        const clock = lagOf(link);
        best = Math.min(best, lastTrue(pos(c, to), (r) => to - time(r) >= clock));
        continue;
      }
      best = Math.min(best, lastTrue(pos(c, startOf(q, b)), (r) => pos(cb, time(r)) + lagOf(link) <= target));
    }
    return best;
  };
  const anchorLower = (id: string, t: number) => firstTrue(pos(at(id).c, t), (r) => at(id).lowStart(r) >= t);
  const anchorUpper = (id: string, t: number) => lastTrue(pos(at(id).c, t), (r) => at(id).highEnd(r) <= t);

  const settle = (q: Map<string, number>, step: (id: string) => number) => {
    for (let round = 0; ; round++) {
      assert.ok(round <= leaves.length + 2, 'reference converges on a DAG');
      let moved = false;
      for (const id of leaves) {
        const next = step(id);
        if (next !== q.get(id)) q.set(id, next), (moved = true);
      }
      if (!moved) return;
    }
  };
  const extent = (q: Map<string, number>) => [Math.min(...leaves.map((id) => startOf(q, id))), Math.max(...leaves.map((id) => endOf(q, id)))] as const;

  const q = new Map(leaves.map((id) => [id, pos(at(id).c, ORIGIN + 20400 * 1440)]));
  const violations = new Map<string, { early: number; late: number }>();
  const begin = new Map(q);
  const hubLag = s.links.filter((l) => l.lagUnit === 'percent' && s.isHub(l.source));
  shown = new Map(q);
  shownAtStart = new Map(atStart);
  const first = (id: string, bound: number, starts: number) => {
    const [lo, hi] = bounds.get(id)!;
    const from = at(id).from;
    // Planning backward, the status date and what a task has done bound it from below, where its constraint sits.
    const holds = !forward && from > lo;
    const opposite = forward ? hi : holds ? from : lo;
    const breaks = (x: number, y: number) => (forward ? x > y : x < y);
    // A pin is a date the app gave, so a milestone keeps showing it.
    const put = (at: number, start = at === starts) => (atStart.set(id, start), at);
    const other = (k?: number) => put(opposite, holds || startCon(id) || opposite === starts || (opposite === k && keepsStart.has(id)));
    const f = fixed.get(id);
    if (f !== undefined) return put(f, true);
    // What is done and the status date are facts: a constraint they already break cannot win.
    if (breaks(bound, opposite)) return holds || (strict && !(forward && from > opposite)) ? other() : put(bound);
    const k = keep.get(id);
    // A stored start no further than the bound does not hold the task, and the bound it sits on decides what it shows.
    if (k === undefined || !breaks(k, bound)) return put(bound);
    // A stored start naming the start of the work there shows it; one naming the end before it keeps that.
    // Level with the far bound it cannot hold it past, the bound places it and names the side.
    return !breaks(opposite, k) ? other(k) : put(k, keepsStart.has(id));
  };
  /**
   * Whether a link into `id` asks for a side of it later than its actual dates put it: work that happened out of
   * sequence. Only the first forward pass can tell, since it places a task after its predecessors.
   */
  const outOfOrder = (p: Map<string, number>, id: string) => {
    const { c, d, act, finished, lowStart, lowEnd } = at(id);
    if (act === undefined) return false;
    return s.pairs.some(({ link, a, b }) => {
      if (b !== id) return false;
      const end = toEnd(link.type);
      if (end && !finished) return false;
      const held = pos(c, end ? endOf(p, id) : act.start);
      const x = from(p, link.source, fromEnd(link.type));
      if (elapsedOf(link)) {
        const t = x + lagOf(link);
        return (end && d > 0 ? firstTrue(pos(c, t), (r) => lowEnd(r) >= t) + d : firstTrue(pos(c, t), (r) => lowStart(r) >= t)) > held;
      }
      return pos(c, x) + lagOf(link) > held;
    });
  };
  /** Real minutes from the start at position `b` to the later start at position `a`, or 0. */
  const gap = (id: string, a: number, b: number) => (a > b ? at(id).start(a) - at(id).start(b) : 0);
  const violated = (id: string, earliest: number, latest: number) => {
    const placed = q.get(id)!;
    const v = { early: gap(id, earliest, placed), late: gap(id, placed, latest) };
    if (v.early > 0 || v.late > 0) violations.set(id, v);
  };
  let start: number;
  let finish: number;
  // The project anchor does not reach a task with actual dates: it sits where it happened.
  const lowerAll = (p: Map<string, number>, id: string, anchor: number) =>
    Math.max(linkLower(p, id), bounds.get(id)![0], at(id).act === undefined ? anchorLower(id, anchor) : -Infinity, at(id).from);
  const upperAll = (p: Map<string, number>, id: string, anchor: number, placed: Map<string, number> | null = null) =>
    Math.min(linkUpper(p, id, placed), bounds.get(id)![1], anchorUpper(id, anchor));
  /** Whether the task's dated constraint reads a start. Both of its bounds come from the same date, so one answer covers them. */
  const startCon = (id: string) => {
    const k = at(id).task.constraint;
    return at(id).act === undefined && k !== undefined && 'date' in k && (k.type === 'SNET' || k.type === 'SNLT' || k.type === 'MSO');
  };
  /** The furthest bound on `id` that reads a start: the position where a milestone keeps showing the start of the work. */
  const startLower = (p: Map<string, number>, id: string, anchor: number) =>
    Math.max(linkLower(p, id, true), startCon(id) ? bounds.get(id)![0] : -Infinity, at(id).act === undefined ? anchorLower(id, anchor) : -Infinity, at(id).from);
  if ('start' in input.project) {
    start = input.project.start;
    // A summary's percent lag reads where this pass puts the summary, so the pass repeats until the lags stay.
    const lagText = () => hubLag.map((l) => lagOf(l)).join();
    for (let turn = 0; ; turn++) {
      assert.ok(turn <= hubLag.length + 1, 'summary percent settles');
      for (const [k, v] of begin) q.set(k, v);
      const was = lagText();
      settle(q, (id) => first(id, lowerAll(q, id, start), startLower(q, id, start)));
      shown = new Map(q);
      shownAtStart = new Map(atStart);
      if (lagText() === was) break;
    }
    for (const id of leaves) violated(id, lowerAll(q, id, start), bounds.get(id)![1]);
    for (const id of leaves) if (outOfOrder(q, id)) violations.set(id, violations.get(id) ?? { early: 0, late: 0 });
    finish = extent(q)[1];
    const early = new Map(q);
    settle(q, (id) => (at(id).constraint === 'ALAP' && !fixed.has(id) ? Math.max(early.get(id)!, upperAll(q, id, finish, early)) : q.get(id)!));
    // Moved on, a milestone leaves behind the start its first-pass bound read, so it shows the end of the work there.
    for (const id of leaves) if (q.get(id) !== early.get(id)) atStart.set(id, false);
  } else {
    finish = input.project.end;
    settle(q, (id) => first(id, upperAll(q, id, finish), -Infinity));
    // Planning backward the first pass places a task before its predecessors, so it cannot tell a broken link yet.
    for (const id of leaves) violated(id, Math.max(bounds.get(id)![0], at(id).from), upperAll(q, id, finish));
    start = extent(q)[0];
    const late = new Map(q);
    settle(q, (id) => (at(id).constraint === 'ASAP' && !fixed.has(id) ? Math.min(late.get(id)!, lowerAll(q, id, start)) : q.get(id)!));
  }
  const [schedStart, schedFinish] = extent(q);
  const cpmStart = forward ? start : schedStart;
  const cpmFinish = forward ? schedFinish : finish;
  const es = new Map(q);
  settle(es, (id) => fixed.get(id) ?? lowerAll(es, id, cpmStart));
  const ls = new Map(q);
  settle(ls, (id) => upperAll(ls, id, cpmFinish, es));

  const dates = new Map<string, [number, number]>();
  const total = new Map<string, number>();
  const free = new Map<string, number>();
  for (const id of s.tasks.map((t) => t.id)) {
    const under = s.leavesOf(id);
    dates.set(id, [Math.min(...under.map((l) => showStart(q, atStart, l))), Math.max(...under.map((l) => showEnd(q, atStart, l)))]);
    // Finished work has no room to slip, so it neither has slack nor takes any from a summary over it.
    const tot = under.map((l) => (at(l).finished ? Infinity : ls.get(l)! - es.get(l)!));
    const nan = (x: number) => (x === Infinity ? NaN : x);
    total.set(id, nan(Math.min(...tot)));
    free.set(id, nan(Math.min(...under.map((l, i) => (at(l).finished ? Infinity : Math.min(upperAll(es, l, cpmFinish, es) - es.get(l)!, tot[i]!))))));
  }
  return { dates, total, free, violations };
}

