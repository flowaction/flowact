import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asMinute, isUnscheduled, joinSegments, minuteFromCivil, moveSegment, resizeSegment, schedule, shiftSegments, splitSegment, workSegments, type Segment } from '@flowact/scheduling';
import { office } from './projects.ts';
import { int, rng } from './rng.ts';

// Shared split task data on the office calendar (Mon-Fri 8:00-12:00, 13:00-17:00). 2026-11-02 is a Monday.
const at = (day: number, hour = 0) => minuteFromCivil({ year: 2026, month: 11, day, hour, minute: 0 });
const seg = (d1: number, h1: number, d2: number, h2: number): Segment => ({ start: at(d1, h1), end: at(d2, h2) });
const S1 = seg(4, 8, 4, 17);
const S2 = seg(6, 8, 9, 17);
const S3 = seg(12, 8, 12, 17);

test('a split task spans its first segment start to its last segment end and lasts the work of its segments', () => {
  const w = workSegments(office, [S3, S1, S2])!;
  assert.deepEqual(w, {
    start: at(4, 8),
    end: at(12, 17),
    duration: 1920,
    kept: [S1, S2, S3],
    segments: [
      { offset: 0, duration: 480 },
      { offset: 960, duration: 960 },
      { offset: 2880, duration: 480 },
    ],
  });
  const s = w.segments!;
  assert.equal(s.at(-1)!.offset + s.at(-1)!.duration, 3360, 'work span');
  assert.deepEqual(s.slice(1).map((x, i) => x.offset - s[i]!.offset - s[i]!.duration), [480, 960], 'gaps in work minutes');
});

test('overlapping segments read as their union', () => {
  const overlap = seg(4, 13, 6, 12);
  const w = workSegments(office, [S1, overlap, S3])!;
  assert.deepEqual(w.kept, [seg(4, 8, 6, 12), S3]);
  assert.deepEqual(w.segments, [
    { offset: 0, duration: 1200 },
    { offset: 2880, duration: 480 },
  ]);
  assert.equal(w.duration, 1680);
});

test('segments without work are dropped and not counted', () => {
  const zero = seg(6, 8, 6, 8);
  const weekend = seg(7, 0, 9, 0);
  const inverted = seg(10, 17, 10, 8);
  const w = workSegments(office, [S1, zero, weekend, inverted, S3])!;
  assert.deepEqual(w.kept, [S1, S3]);
  assert.equal(w.segments!.length, 2);
  assert.equal(w.duration, 960);
});

test('one segment left is a plain task with that segment as its dates', () => {
  const w = workSegments(office, [S1])!;
  assert.deepEqual(w, { start: at(4, 8), end: at(4, 17), duration: 480, kept: [S1] });
  assert.ok(!('segments' in w));
  const r = schedule({ tasks: [{ id: 'P', kind: 'task', duration: w.duration, start: w.start }], links: [], project: { start: at(2, 8) }, calendar: office });
  assert.ok(r.ok);
  const p = r.tasks.get('P')!;
  assert.deepEqual([p.start, p.end, p.segments], [at(4, 8), at(4, 17), undefined]);
});

test('without a segment left the task reads its own fields and gets no made-up dates', () => {
  assert.equal(workSegments(office, []), undefined);
  assert.equal(workSegments(office, [seg(6, 8, 6, 8)]), undefined, 'only zero-length segments');
  assert.equal(isUnscheduled('task', undefined, undefined, undefined), true, 'no segment and no dates: unscheduled');
  assert.equal(isUnscheduled('task', at(4, 8), undefined, 480), false, 'no segment: the start and duration fields decide');
  const w = workSegments(office, [S1, S2])!;
  assert.equal(isUnscheduled('task', w.start, w.end, w.duration), false, 'a segment left schedules the task whatever its fields hold');
});

test('a gap over the weekend alone has no work, so the two segments read as one', () => {
  const friday = seg(6, 8, 6, 17);
  const monday = seg(9, 8, 9, 17);
  const w = workSegments(office, [monday, friday])!;
  assert.deepEqual(w, { start: at(6, 8), end: at(9, 17), duration: 960, kept: [seg(6, 8, 9, 17)] });
});

test('segments that touch or nest merge, and the merged end is the later end', () => {
  const touching = seg(4, 17, 5, 17);
  const nested = seg(4, 9, 4, 10);
  const w = workSegments(office, [touching, S1, nested, S3])!;
  assert.deepEqual(w.kept, [seg(4, 8, 5, 17), S3]);
  assert.deepEqual(w.segments, [
    { offset: 0, duration: 960 },
    { offset: 2880, duration: 480 },
  ]);
});

// Edit functions on the tidied list. Expected values come from the split task rules, not from this implementation's output.
const P = [S1, S2, S3];
const same = [
  { start: 0, end: 0 },
  { start: 1, end: 1 },
  { start: 2, end: 2 },
];

test('a moved segment keeps its work and starts at the next working minute', () => {
  assert.deepEqual(moveSegment(office, P, 1, at(7, 8)), { segments: [S1, seg(9, 8, 10, 17), S3], from: same });
  assert.deepEqual(moveSegment(office, P, 2, at(16, 8)).segments.at(-1), seg(16, 8, 16, 17), 'the last segment has no right neighbor');
});

test('a segment dragged onto or past its neighbor stops there and merges', () => {
  const merged = { segments: [S1, seg(10, 8, 12, 17)], from: [{ start: 0, end: 0 }, { start: 1, end: 2 }] };
  for (const day of [10, 11, 12]) assert.deepEqual(moveSegment(office, P, 1, at(day, 8)), merged, `${day - 6} days`);
  assert.deepEqual(moveSegment(office, P, 1, at(13, 8)), merged, 'no jump over S3');
  assert.deepEqual(moveSegment(office, P, 1, at(14, 0)), merged, '8 days');
});

test('the first segment dragged into the next stops where it touches and merges', () => {
  const merged = { segments: [seg(5, 8, 9, 17), S3], from: [{ start: 0, end: 1 }, { start: 2, end: 2 }] };
  for (const day of [6, 7, 9]) assert.deepEqual(moveSegment(office, P, 0, at(day, 8)), merged, `${day - 4} days`);
  assert.equal(office.workBetween(at(5, 8), at(9, 17)), 1440);
});

test('a resize moves one end of one segment and keeps the other', () => {
  assert.deepEqual(resizeSegment(office, P, 1, 'end', at(10, 17)), { segments: [S1, seg(6, 8, 10, 17), S3], from: same }, 'the end moves, the start stays');
  // S2 is 11-05 8:00 to 11-09 17:00 (1440). S1 ends 11-04 17:00 with no work before 11-05 8:00, so the two touch and merge.
  assert.deepEqual(resizeSegment(office, P, 1, 'start', at(5, 8)), { segments: [seg(4, 8, 9, 17), S3], from: [{ start: 0, end: 1 }, { start: 2, end: 2 }] }, 'a start dragged to touch the previous segment merges');
  assert.deepEqual(resizeSegment(office, P, 1, 'end', at(14, 0)).segments, [S1, seg(6, 8, 12, 17)], 'an end past the neighbor stops at it and merges');
  assert.deepEqual(resizeSegment(office, P, 1, 'end', at(2, 8)).segments[1], { start: at(6, 8), end: at(6, 8) + 1 }, 'at least one working minute');
  assert.deepEqual(resizeSegment(office, P, 0, 'start', at(5, 8)).segments[0], { start: at(4, 17) - 1, end: at(4, 17) }, 'a start keeps one working minute too');
});

test('shifting moves every segment by the same work', () => {
  assert.deepEqual(shiftSegments(office, P, 480), [seg(5, 8, 5, 17), seg(9, 8, 10, 17), seg(13, 8, 13, 17)]);
  assert.deepEqual(shiftSegments(office, P, -480), [seg(3, 8, 3, 17), seg(5, 8, 6, 17), seg(11, 8, 11, 17)]);
});

test('a split cuts a segment and pushes the rest later by the gap; a join of that gap gives the original list', () => {
  const cut = splitSegment(office, P, at(6, 12), at(9, 12))!;
  assert.deepEqual(cut, {
    segments: [S1, seg(6, 8, 6, 12), { start: at(9, 13), end: at(10, 17) }, seg(13, 8, 13, 17)],
    from: [
      { start: 0, end: 0 },
      { start: 1, end: 1 },
      { start: 1, end: 1 },
      { start: 2, end: 2 },
    ],
  });
  assert.deepEqual(joinSegments(office, cut.segments, 1), { segments: P, from: [{ start: 0, end: 0 }, { start: 1, end: 2 }, { start: 3, end: 3 }] });
  assert.equal(splitSegment(office, P, at(6, 8), at(9, 8)), null, 'no work before the cut');
  assert.equal(splitSegment(office, P, at(5, 8), at(5, 12)), null, 'a cut in a gap');
  assert.equal(splitSegment(office, P, at(6, 12), at(6, 12)), null, 'no gap');
  const one = joinSegments(office, joinSegments(office, P, 0).segments, 0);
  assert.equal(one.segments.length, 1, 'joining the last gap leaves a one-element list');
  assert.equal(office.workBetween(one.segments[0]!.start, one.segments[0]!.end), 1920, 'joins keep the work');
});

test('edits of random lists stay sorted with work in every gap, and a move keeps the work', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const random = rng(seed);
    let t = at(2 + int(random, 0, 3), 8);
    const list: Segment[] = [];
    for (let n = int(random, 1, 5); n > 0; n--) {
      const start = office.next(office.add(t, int(random, 0, 960)));
      const end = office.add(start, int(random, 1, 1200));
      list.push({ start, end });
      t = office.next(office.add(end, int(random, 1, 600)));
    }
    const work = (l: readonly Segment[]) => l.reduce((sum, s) => sum + office.workBetween(s.start, s.end), 0);
    const i = int(random, 0, list.length - 1);
    const when = asMinute(at(1) + int(random, 0, 30 * 1440));
    const outs = [
      moveSegment(office, list, i, when),
      resizeSegment(office, list, i, random() < 0.5 ? 'start' : 'end', when),
      splitSegment(office, list, when, office.add(when, int(random, 1, 600))),
      list.length > 1 ? joinSegments(office, list, int(random, 0, list.length - 2)) : null,
    ];
    for (const out of outs) {
      if (!out) continue;
      out.segments.forEach((s, k) => {
        assert.ok(office.workBetween(s.start, s.end) > 0, `seed ${seed}: work in a segment`);
        if (k > 0) assert.ok(office.workBetween(out.segments[k - 1]!.end, s.start) > 0, `seed ${seed}: work in a gap`);
      });
      assert.equal(out.from!.length, out.segments.length, `seed ${seed}: one source per segment`);
    }
    assert.equal(work(outs[0]!.segments), work(list), `seed ${seed}: a move keeps the work`);
    if (outs[2]) assert.equal(work(outs[2].segments), work(list), `seed ${seed}: a split keeps the work`);
  }
});
