import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { epochDayOf, minuteFromCivil, WorkCalendar, type DayHours, type Minute } from '@flowact/scheduling';
import { addUnits, unitStart, type UnitStep } from '@flowact/timeline';
import { clampSpan, dragSegments, dropIndex, fillX, isWithin, shareAt, shiftWork, type RowPlace } from '../src/edit.ts';
import { findPath } from '@flowact/timeline/internal';

const hours: DayHours = [[480, 720], [780, 1020]];
const t0 = minuteFromCivil({ year: 2026, month: 11, day: 2 });
const office = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []], exceptions: [[epochDayOf(t0) + 9, []], [epochDayOf(t0) + 10, []]] });

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Every cell boundary of `unit` from a week before `t` to a month after, the candidates a snapped edge can sit on. */
function boundaries(unit: UnitStep, t: Minute): Minute[] {
  const out: Minute[] = [];
  for (let b = unitStart(unit, (t - 7 * 1440) as Minute); b < t + 31 * 1440; b = addUnits(unit, b, 1)) out.push(b);
  return out;
}

test('clampSpan keeps a resized task at least one snap unit of work long, and leaves longer ones alone', () => {
  const random = rng(3);
  for (const unit of [{ unit: 'day' }, { unit: 'hour' }, { unit: 'hour', step: 6 }] as const satisfies readonly UnitStep[]) {
    for (let k = 0; k < 400; k++) {
      const a = office.next((t0 + Math.floor(random() * 20 * 1440)) as Minute);
      const b = office.previous((a + Math.floor(random() * 4 * 1440)) as Minute);
      const span = { start: a, end: b < a ? a : b };
      assert.deepEqual(clampSpan('move', span, unit, office), span);

      const end = clampSpan('resize-end', span, unit, office);
      // The shortest allowed end: the earliest snapped end, a boundary taken back to work time, after the start.
      const minEnd = Math.min(...boundaries(unit, span.start).map((x) => office.previous(x)).filter((e) => e > span.start));
      assert.equal(end.start, span.start);
      assert.equal(end.end, Math.max(span.end, minEnd), `resize-end ${JSON.stringify(unit)} ${span.start}..${span.end}`);
      assert.ok(office.workBetween(end.start, end.end) > 0);

      const start = clampSpan('resize-start', span, unit, office);
      const maxStart = Math.max(...boundaries(unit, span.end).map((x) => office.next(x)).filter((s) => s < span.end));
      assert.equal(start.end, span.end);
      assert.equal(start.start, Math.min(span.start, maxStart), `resize-start ${JSON.stringify(unit)} ${span.start}..${span.end}`);
      assert.ok(office.workBetween(start.start, start.end) > 0);
    }
  }
});

test('findPath finds a path exactly when one exists, and the path follows the edges', () => {
  const random = rng(11);
  for (let k = 0; k < 300; k++) {
    const n = 1 + Math.floor(random() * 9);
    const edges = new Map<number, number[]>();
    for (let i = 0; i < n; i++) edges.set(i, []);
    for (let e = Math.floor(random() * n * 2); e > 0; e--) edges.get(Math.floor(random() * n))!.push(Math.floor(random() * n));
    const reach = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i === j || edges.get(i)!.includes(j)));
    for (let m = 0; m < n; m++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (reach[i]![m] && reach[m]![j]) reach[i]![j] = true;
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        const path = findPath((id) => edges.get(id as number)!, a, b);
        assert.equal(path !== null, reach[a]![b], `${a} -> ${b}`);
        if (!path) continue;
        assert.equal(path[0], a);
        assert.equal(path.at(-1), b);
        for (let i = 1; i < path.length; i++) assert.ok(edges.get(path[i - 1] as number)!.includes(path[i] as number));
      }
    }
  }
});

test('shiftWork moves a date by exactly the given work and keeps it a start or an end', () => {
  const random = rng(5);
  for (let k = 0; k < 2000; k++) {
    const raw = (t0 + Math.floor(random() * 30 * 1440)) as Minute;
    const t = random() < 0.5 ? office.next(raw) : office.previous(raw);
    const work = Math.round((random() * 2 - 1) * 15 * 480);
    const r = shiftWork(office, t, work);
    assert.equal(office.workBetween(t, r), work, `${t} by ${work}`);
    assert.equal(r, office.isWorking(t) ? office.next(r) : office.previous(r), `${t} by ${work}: ${office.isWorking(t) ? 'a start' : 'an end'} stays one`);
  }
});

test('dropIndex puts the row right before or after the target among its siblings, or first under it', () => {
  const random = rng(17);
  for (let k = 0; k < 500; k++) {
    const n = 2 + Math.floor(random() * 10);
    const ids = Array.from({ length: n }, (_, i) => i).sort(() => random() - 0.5);
    const parent = new Map<number, number | undefined>();
    // Parents come earlier in id number, so the forest has no cycle.
    for (let i = 0; i < n; i++) parent.set(i, i > 0 && random() < 0.7 ? Math.floor(random() * i) : undefined);
    const parentOf = (id: number | string) => parent.get(id as number);
    const moved = Math.floor(random() * n);
    const target = Math.floor(random() * n);
    const place = (['before', 'after', 'into'] as const satisfies readonly RowPlace[])[Math.floor(random() * 3)]!;
    if (target === moved || isWithin(parentOf, target, moved)) continue;
    const at = dropIndex(ids, moved, target, place, parentOf);
    const order = ids.filter((id) => id !== moved);
    order.splice(at, 0, moved);
    const p = place === 'into' ? target : parentOf(target);
    const siblings = order.filter((id) => (id === moved ? p : parentOf(id)) === p);
    const i = siblings.indexOf(moved);
    const why = `${place} ${target} in ${ids.join(',')}`;
    if (place === 'into') assert.equal(i, 0, why);
    else assert.equal(siblings[place === 'before' ? i + 1 : i - 1], target, why);
    assert.deepEqual(order.filter((id) => id !== moved), ids.filter((id) => id !== moved), 'other rows keep their order');
  }
});

test('isWithin is the ancestor-or-self relation, and stops on a parent cycle', () => {
  const random = rng(23);
  for (let k = 0; k < 300; k++) {
    const n = 1 + Math.floor(random() * 9);
    const parent = Array.from({ length: n }, () => (random() < 0.8 ? Math.floor(random() * n) : undefined));
    const parentOf = (id: number | string) => parent[id as number];
    for (let a = 0; a < n; a++) {
      const chain = new Set<number>();
      for (let x: number | undefined = a; x !== undefined && !chain.has(x); x = parent[x]) chain.add(x);
      for (let b = 0; b < n; b++) assert.equal(isWithin(parentOf, a, b), chain.has(b), `${a} within ${b}`);
    }
  }
});

describe('split task drag', () => {
  /** Working day `d` from Monday t0, 8:00 to 17:00. */
  const day = (d: number) => ({ start: (t0 + d * 1440 + 480) as Minute, end: (t0 + d * 1440 + 1020) as Minute });
  const span = (a: number, b: number) => ({ start: day(a).start, end: day(b).end });
  const list = [day(0), day(2), day(7)];

  test('a block moves every segment by the work its start moved, gaps kept', () => {
    assert.deepEqual(dragSegments(office, list, { kind: 'block' }, 'move', span(1, 1)).segments, [day(1), day(3), day(8)]);
  });

  test('a segment moves alone, and stops at a neighbor it would pass, merging with it', () => {
    assert.deepEqual(dragSegments(office, list, { kind: 'segment', index: 1 }, 'move', day(3)).segments, [day(0), day(3), day(7)]);
    for (const to of [day(4), day(8), day(20)]) {
      const got = dragSegments(office, list, { kind: 'segment', index: 1 }, 'move', to);
      assert.deepEqual(got.segments, [day(0), span(4, 7)], 'it ends at Friday 17:00, no work before Monday 8:00, so the two merge');
      assert.deepEqual(got.from, [{ start: 0, end: 0 }, { start: 1, end: 2 }]);
    }
    assert.deepEqual(dragSegments(office, list, { kind: 'segment', index: 1 }, 'move', day(-3)).segments, [span(0, 1), day(7)], 'and the same backwards');
  });

  test('a resize moves one end of the held segment and merges on touch', () => {
    assert.deepEqual(dragSegments(office, list, { kind: 'segment', index: 1 }, 'resize-end', span(2, 3)).segments, [day(0), span(2, 3), day(7)]);
    assert.deepEqual(dragSegments(office, list, { kind: 'segment', index: 1 }, 'resize-start', span(1, 2)).segments, [span(0, 2), day(7)]);
    assert.deepEqual(dragSegments(office, list, { kind: 'segment', index: 2 }, 'resize-start', span(3, 7)).segments, [day(0), span(2, 7)]);
  });
});

test('fillX and shareAt place progress by the work of the segments, a gap counting as the end before it', () => {
  const boxes = [{ x0: 0, x1: 100, work: 480 }, { x0: 200, x1: 250, work: 480 }];
  assert.deepEqual([0, 0.25, 0.5, 0.75, 1, 2].map((p) => fillX(boxes, p)), [0, 50, 100, 225, 250, 250]);
  assert.deepEqual([-5, 0, 50, 150, 200, 225, 250, 300].map((x) => shareAt(boxes, x)), [0, 0, 0.25, 0.5, 0.5, 0.75, 1, 1]);
  for (let p = 0; p <= 1; p += 0.01) assert.ok(Math.abs(shareAt(boxes, fillX(boxes, p)) - p) < 1e-9, `round trip ${p}`);
});
