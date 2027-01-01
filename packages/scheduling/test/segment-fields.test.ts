import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { autoSchedule, keySegments, minuteFromCivil, taskTimes, WorkCalendar, type Predecessor, type ScheduleRefusal, type Segment, type SegmentWrite } from '@flowact/scheduling';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import { office } from './projects.ts';

// Shared split task data on the office calendar (Mon-Fri 8:00-12:00, 13:00-17:00). 2026-11-02 is a Monday.
const at = (day: number, hour = 0) => minuteFromCivil({ year: 2026, month: 11, day, hour, minute: 0 });
const seg = (d1: number, h1: number, d2: number, h2: number): Segment => ({ start: at(d1, h1), end: at(d2, h2) });

interface Sp {
  readonly id: string;
  readonly name?: string;
  readonly s?: string | null;
  readonly e?: string | null;
  readonly d?: number | undefined;
  readonly segs?: readonly unknown[] | null;
  readonly preds?: readonly Predecessor[];
  readonly cal?: string;
}
const timed = taskTimes<Sp>({ start: keyField('s', isoDateTime), end: keyField('e', isoDateTime), duration: 'd', segments: keySegments('segs', isoDateTime) }, 'UTC', () => office);
const days = taskTimes<Sp>({ start: keyField('s', isoDate), end: keyField('e', isoDate), segments: keySegments('segs', isoDate) }, 'UTC', () => office);

const S1 = { start: '2026-11-04T08:00Z', end: '2026-11-04T17:00Z', note: 'kept' };
const S2 = { start: '2026-11-06T08:00:00+00:00', end: '2026-11-09T17:00:00+00:00' };
const S3 = { start: '2026-11-12T08:00Z', end: '2026-11-12T17:00Z' };
// The end field is empty: a segment write must not fill it.
const P: Sp = { id: 'P', s: '2026-11-04T08:00Z', d: 1920, segs: [S1, S2, S3] };
const changedKeys = (a: object, b: object) => Object.keys({ ...a, ...b }).filter((k) => (a as Record<string, unknown>)[k] !== (b as Record<string, unknown>)[k]);
/** Writes `at` and checks `differs` agrees. */
function write(times: typeof timed, r: Sp, at: Parameters<typeof timed.write>[1]): Sp {
  const out = times.write(r, at);
  assert.equal(times.differs(r, at), out !== r, 'differs agrees with write');
  return out;
}

test('a task with segments reads its dates and work from them, whatever its fields hold', () => {
  const stale = { ...P, s: '2026-11-02T08:00Z', e: '2026-11-03T17:00Z', d: 60 };
  for (const r of [P, stale]) {
    assert.deepEqual([timed.start(r), timed.end(r), timed.duration(r)], [at(4, 8), at(12, 17), 1920]);
    assert.deepEqual(timed.segments(r)!.kept, [seg(4, 8, 4, 17), seg(6, 8, 9, 17), seg(12, 8, 12, 17)]);
  }
  assert.equal(timed.segments({ id: 'x', s: '2026-11-04T08:00Z', d: 60 }), undefined, 'no list: the fields decide');
  assert.equal(timed.start({ id: 'x', s: '2026-11-04T08:00Z', d: 60, segs: [] }), at(4, 8), 'an empty list reads the fields');
  const milestone = taskTimes<Sp & { k: 'milestone' }>({ start: keyField('s', isoDateTime), end: keyField('e', isoDateTime), kind: 'k', segments: keySegments('segs', isoDateTime) }, 'UTC', () => office);
  assert.equal(milestone.segments({ ...P, k: 'milestone' }), undefined, 'a milestone ignores its segments');
  assert.throws(() => taskTimes<Sp>({ start: 's', end: 'e', segments: 'segs' } as never, 'UTC'), TypeError, 'segments need a calendar');
});

test('round trip: moving one segment rewrites that element alone, in its own notation', () => {
  const kept = timed.segments(P)!.kept;
  const out = write(timed, P, { segments: { segments: [kept[0]!, seg(9, 8, 10, 17), kept[2]!] } });
  assert.deepEqual(changedKeys(P, out), ['segs']);
  assert.equal(out.segs![0], S1, 'an unchanged element is the same object');
  assert.equal(out.segs![2], S3);
  assert.deepEqual(out.segs![1], { start: '2026-11-09T08:00:00+00:00', end: '2026-11-10T17:00:00+00:00' });
  assert.equal(write(timed, P, { segments: { segments: kept } }), P, 'the same segments: the same record');
});

test('round trip: date-only elements compare by day, keep their objects at the engine snap, and write inclusive ends', () => {
  const A = { start: '2026-11-04', end: '2026-11-04' };
  const B = { start: '2026-11-06', end: '2026-11-09' };
  const D: Sp = { id: 'D', s: '2026-11-04', e: '2026-11-09', segs: [A, B] };
  assert.deepEqual(days.segments(D)!.kept, [seg(4, 0, 5, 0), seg(6, 0, 10, 0)]);
  assert.equal(write(days, D, { start: at(4, 8), end: at(9, 17), segments: { segments: [seg(4, 8, 4, 17), seg(6, 8, 9, 17)] } }), D, 'snapped to working hours: the same days');
  const moved = write(days, D, { start: at(5, 8), end: at(10, 17), segments: { segments: [seg(5, 8, 5, 17), seg(9, 8, 10, 17)] } });
  assert.deepEqual(moved, { ...D, s: '2026-11-05', e: '2026-11-10', segs: [{ start: '2026-11-05', end: '2026-11-05' }, { start: '2026-11-09', end: '2026-11-10' }] });
  const endOnly = write(days, D, { segments: { segments: [seg(4, 8, 4, 17), seg(6, 8, 10, 17)] } });
  assert.equal(endOnly.segs![0], A);
  assert.deepEqual(endOnly.segs![1], { start: '2026-11-06', end: '2026-11-10' }, 'a start on the same day stays as written');
});

test('an unreadable element is not read and stays in place, the same object, through a write', () => {
  const noEnd = { start: '2026-11-05T08:00Z', end: null };
  const r: Sp = { ...P, segs: [S1, noEnd, 'junk', S2, S3] };
  assert.equal(timed.segments(r)!.kept.length, 3);
  const out = write(timed, r, { segments: { segments: [seg(5, 8, 5, 17), seg(9, 8, 10, 17), seg(13, 8, 13, 17)] } });
  assert.equal(out.segs!.length, 5);
  assert.equal(out.segs![1], noEnd);
  assert.equal(out.segs![2], 'junk');
  assert.deepEqual(out.segs![0], { ...S1, start: '2026-11-05T08:00Z', end: '2026-11-05T17:00Z' }, 'other keys of a rewritten element stay');
  const cleared = write(timed, r, { segments: { segments: [] } });
  assert.deepEqual(cleared.segs, [noEnd, 'junk'], 'clearing keeps unreadable elements');
});

test('round trip: a merged element copies the front element and writes the end in the back element notation', () => {
  const front = { start: '2026-11-04T08:00Z', end: '2026-11-04T17:00Z', note: 'front' };
  const back = { start: '2026-11-04T13:00:00+00:00', end: '2026-11-05T12:00:00+00:00', note: 'back' };
  const zero = { start: '2026-11-11T08:00Z', end: '2026-11-11T08:00Z' };
  const r: Sp = { ...P, segs: [front, zero, back, S3] };
  const kept = timed.segments(r)!.kept;
  assert.deepEqual(kept, [seg(4, 8, 5, 12), seg(12, 8, 12, 17)]);
  const out = write(timed, r, { segments: { segments: kept } });
  assert.deepEqual(out.segs, [{ ...front, end: '2026-11-05T12:00:00+00:00' }, S3], 'the back element and the zero-length one leave');
  assert.equal(out.segs![1], S3);
});

test('round trip: the written list keeps the raw order of an unsorted list', () => {
  const r: Sp = { ...P, segs: [S3, S1, S2] };
  const out = write(timed, r, { segments: { segments: [seg(5, 8, 5, 17), seg(9, 8, 10, 17), seg(13, 8, 13, 17)] } });
  assert.deepEqual(
    out.segs!.map((x) => (x as { start: string }).start),
    ['2026-11-13T08:00Z', '2026-11-05T08:00Z', '2026-11-09T08:00:00+00:00'],
  );
});

test('a split writes both pieces from their element, and a plain task first split builds elements from the format', () => {
  const pieces: SegmentWrite = {
    segments: [seg(4, 8, 4, 12), seg(5, 8, 5, 13)],
    from: [
      { start: 0, end: 0 },
      { start: 0, end: 0 },
    ],
  };
  const one: Sp = { ...P, segs: [S1] };
  assert.deepEqual(write(timed, one, { segments: pieces }).segs, [
    { ...S1, end: '2026-11-04T12:00Z' },
    { ...S1, start: '2026-11-05T08:00Z', end: '2026-11-05T13:00Z' },
  ]);
  const plain: Sp = { id: 'p', s: '2026-11-04T08:00Z', e: '2026-11-04T17:00Z', d: 480 };
  assert.deepEqual(write(timed, plain, { segments: pieces }).segs, [
    { start: '2026-11-04T08:00:00+00:00', end: '2026-11-04T12:00:00+00:00' },
    { start: '2026-11-05T08:00:00+00:00', end: '2026-11-05T13:00:00+00:00' },
  ]);
  assert.deepEqual(write(days, { id: 'q', s: '2026-11-04' }, { segments: pieces }).segs, [
    { start: '2026-11-04', end: '2026-11-04' },
    { start: '2026-11-05', end: '2026-11-05' },
  ]);
});

test('a segment write through times.write fills no empty start, end or duration field', () => {
  const shifted = { start: at(5, 8), end: at(13, 17), duration: 1920, segments: { segments: [seg(5, 8, 5, 17), seg(9, 8, 10, 17), seg(13, 8, 13, 17)] } };
  assert.deepEqual(changedKeys(P, write(timed, P, shifted)), ['s', 'segs'], 'the empty end stays empty');
  const bare: Sp = { id: 'b', segs: [S1, S2, S3] };
  assert.deepEqual(changedKeys(bare, write(timed, bare, shifted)), ['segs'], 'no field holds a value');
  const full: Sp = { ...P, e: '2026-11-12T17:00Z' };
  assert.deepEqual(write(timed, full, shifted), { ...full, s: '2026-11-05T08:00Z', e: '2026-11-13T17:00Z', segs: write(timed, P, shifted).segs });
  assert.deepEqual(changedKeys(P, write(timed, P, { end: at(13, 17) })), ['e'], 'without segments an end is written as before');
});

test('changed sees a segment edit, not an unreadable element or a copy', () => {
  assert.equal(timed.changed(P, { ...P, segs: [S1, { ...S2, end: '2026-11-10T17:00Z' }, S3] }), true);
  assert.equal(timed.changed(P, { ...P, segs: [S1, S2, S3, 'junk'] }), false);
  assert.equal(timed.changed(P, { ...P, segs: [{ ...S1 }, S2, S3] }), false);
});

test('a key holding Minute pairs keeps an element whose minutes are the same', () => {
  type K = { id: string; start?: number; duration?: number; segs?: readonly Segment[] };
  const k = taskTimes<K>({ start: 'start', duration: 'duration', segments: 'segs' }, 'UTC', () => office);
  const a = seg(4, 8, 4, 17);
  const b = seg(6, 8, 9, 17);
  const r: K = { id: 'k', start: a.start, duration: 1440, segs: [a, b] };
  assert.equal(k.write(r, { start: a.start, segments: { segments: [seg(4, 8, 4, 17), seg(6, 8, 9, 17)] } }), r);
  const out = k.write(r, { segments: { segments: [a, seg(9, 8, 10, 17)] } });
  assert.equal(out.segs![0], a);
  assert.deepEqual(out.segs![1], seg(9, 8, 10, 17));
});

const fields = { start: keyField<Sp>('s', isoDateTime), end: keyField<Sp>('e', isoDateTime), duration: 'd', predecessors: 'preds', segments: keySegments<Sp>('segs', isoDateTime) } as const;
const storeOf = (records: Sp[]) => {
  const store = createStore<Sp>({ getId: (r) => r.id, records });
  autoSchedule(store, fields, { project: { start: at(2, 8) }, calendar: office, zone: 'UTC' });
  return store;
};
const X: Sp = { id: 'X', s: '2026-11-02T08:00Z', e: '2026-11-03T17:00Z', d: 960 };

test('a predecessor shift moves the segments together and writes only the segment field and valued dates', () => {
  const noEnd = { start: '2026-11-05T08:00Z', end: null };
  const before: Sp = { ...P, segs: [S1, noEnd, S2, S3], preds: [{ source: 'X' }] };
  const store = storeOf([X, before]);
  store.transact((d) => d.update('X', { s: '2026-11-03T08:00Z', e: '2026-11-04T17:00Z' }));
  const after = store.get('P')!;
  assert.deepEqual(changedKeys(before, after), ['s', 'segs'], 'no end field made, duration unchanged');
  assert.equal(after.s, '2026-11-05T08:00Z');
  assert.deepEqual(after.segs, [
    { ...S1, start: '2026-11-05T08:00Z', end: '2026-11-05T17:00Z' },
    noEnd,
    { start: '2026-11-09T08:00:00+00:00', end: '2026-11-10T17:00:00+00:00' },
    { start: '2026-11-13T08:00Z', end: '2026-11-13T17:00Z' },
  ]);
  assert.equal(after.segs![1], noEnd);
  store.undo();
  assert.equal(store.get('P'), before, 'one undo restores the record');
});

test('a segment edit inside the same span is snapped and written though the task does not move', () => {
  const before: Sp = { ...P, preds: [{ source: 'X' }] };
  const store = storeOf([X, before]);
  const lunch = { start: '2026-11-06T12:00Z', end: '2026-11-09T17:00Z' };
  store.transact((d) => d.update('P', { segs: [S1, lunch, S3] }));
  const after = store.get('P')!;
  assert.deepEqual(after.segs, [S1, { start: '2026-11-06T13:00Z', end: '2026-11-09T17:00Z' }, S3], 'the start in the lunch break snaps to 13:00');
  assert.equal(after.d, 1680, 'the duration field holds the work of the segments');
  assert.equal(after.s, P.s);
  assert.equal(store.get('X'), X);
});

const refusal = (store: ReturnType<typeof storeOf>, patch: Partial<Sp>) => {
  const before = store.get('P');
  assert.throws(() => store.transact((d) => d.update('P', patch)), (e: ScheduleRefusal) => e.refusal.kind === 'end-before-start' && e.refusal.tasks[0] === 'P');
  assert.equal(store.get('P'), before, 'a refused edit leaves the store as it was');
};

test('a start cell edit moves the segments together instead of reverting to them', () => {
  const store = storeOf([X, P]);
  store.transact((d) => d.update('P', { s: '2026-11-05T08:00Z' }));
  const after = store.get('P')!;
  assert.deepEqual(changedKeys(P, after), ['s', 'segs'], 'no end field made, duration unchanged');
  assert.equal(after.s, '2026-11-05T08:00Z');
  assert.deepEqual(after.segs, [
    { ...S1, start: '2026-11-05T08:00Z', end: '2026-11-05T17:00Z' },
    { start: '2026-11-09T08:00:00+00:00', end: '2026-11-10T17:00:00+00:00' },
    { start: '2026-11-13T08:00Z', end: '2026-11-13T17:00Z' },
  ]);
  store.transact((d) => d.update('P', { s: '2026-11-07T10:00Z' }));
  assert.equal(store.get('P')!.s, '2026-11-09T08:00Z', 'a Saturday start snaps to Monday like a plain task');
  store.undo();
  store.undo();
  assert.equal(store.get('P'), P, 'one undo per edit');
});

test('an end cell sets the last segment end; one at or before its start is refused', () => {
  const full: Sp = { ...P, e: '2026-11-12T17:00Z' };
  const store = storeOf([X, full]);
  store.transact((d) => d.update('P', { e: '2026-11-13T17:00Z' }));
  const after = store.get('P')!;
  assert.deepEqual(after.segs, [S1, S2, { ...S3, end: '2026-11-13T17:00Z' }]);
  assert.equal(after.d, 2400, 'the duration field holds the work of the segments');
  refusal(store, { e: '2026-11-12T08:00Z' });
  refusal(store, { e: '2026-11-10T17:00Z' });
});

test('a duration cell sets the last segment length; none left is refused', () => {
  const store = storeOf([X, P]);
  store.transact((d) => d.update('P', { d: 1680 }));
  assert.deepEqual(store.get('P')!.segs, [S1, S2, { ...S3, end: '2026-11-12T12:00Z' }]);
  refusal(store, { d: 1440 });
});

test('clearing the start or end cell clears the segments, and the task follows the plain task rules', () => {
  const noEnd = { start: '2026-11-05T08:00Z', end: null };
  const full: Sp = { ...P, e: '2026-11-12T17:00Z', segs: [S1, noEnd, S2, S3] };
  const store = storeOf([X, full]);
  store.transact((d) => d.update('P', { s: null }));
  assert.deepEqual(store.get('P'), { ...full, s: null, segs: [noEnd] }, 'unscheduled; the unreadable element stays');
  store.undo();
  store.transact((d) => d.update('P', { e: null }));
  assert.deepEqual(store.get('P'), { ...full, e: null, segs: [noEnd] }, 'scheduled from its start and duration');
});

test('clearing only the duration cell keeps the segments and empties the duration field', () => {
  const store = storeOf([X, P]);
  store.transact((d) => d.update('P', { d: undefined }));
  assert.deepEqual(store.get('P'), { ...P, d: undefined });
  assert.equal(store.get('P')!.segs, P.segs, 'the segment list is the same object');
});

test('a start cell edit and a calendar change in one transaction move the segments by the new calendar', () => {
  // Work on every day of the week, so the segments read the same and the shift crosses the weekend.
  const everyDay = new WorkCalendar({ week: Array.from({ length: 7 }, () => [[480, 720], [780, 1020]] as const) });
  const store = createStore<Sp>({ getId: (r) => r.id, records: [X, P] });
  autoSchedule(store, { ...fields, calendar: 'cal' }, { project: { start: at(2, 8) }, calendar: office, calendars: new Map([['all week', everyDay]]), zone: 'UTC' });
  store.transact((d) => d.update('P', { s: '2026-11-05T08:00Z', cal: 'all week' }));
  assert.deepEqual(store.get('P'), {
    ...P,
    s: '2026-11-05T08:00Z',
    cal: 'all week',
    // The work of the segments on the new calendar: S2 now works Friday to Monday.
    d: 2880,
    segs: [
      { ...S1, start: '2026-11-05T08:00Z', end: '2026-11-05T17:00Z' },
      { start: '2026-11-07T08:00:00+00:00', end: '2026-11-10T17:00:00+00:00' },
      { start: '2026-11-13T08:00Z', end: '2026-11-13T17:00Z' },
    ],
  });
  store.undo();
  assert.equal(store.get('P'), P, 'one undo restores the record');
});

test('the start cell of a split task with only an end mapped moves it past the stored end, unrefused', () => {
  const store = createStore<Sp>({ getId: (r) => r.id, records: [{ id: 'P', s: '2026-11-04T08:00Z', e: '2026-11-12T17:00Z', segs: [S1, S2, S3] }] });
  const scheduler = autoSchedule(store, { start: fields.start, end: fields.end, segments: fields.segments }, { project: { start: at(2, 8) }, calendar: office, zone: 'UTC' });
  const preview = scheduler.preview((d) => d.update('P', { s: '2026-11-13T08:00Z' }));
  assert.deepEqual(preview.ok && preview.tasks.get('P'), { start: at(13, 8), end: at(23, 17) });
  store.transact((d) => d.update('P', { s: '2026-11-13T08:00Z' }));
  const after = store.get('P')!;
  assert.equal(after.e, '2026-11-23T17:00Z');
  assert.deepEqual(after.segs, [
    { ...S1, start: '2026-11-13T08:00Z', end: '2026-11-13T17:00Z' },
    { start: '2026-11-17T08:00:00+00:00', end: '2026-11-18T17:00:00+00:00' },
    { start: '2026-11-23T08:00Z', end: '2026-11-23T17:00Z' },
  ]);
});

test('a segment edit with a start in the same transaction is not translated: the segments win', () => {
  const store = storeOf([X, P]);
  store.transact((d) => d.update('P', { s: '2026-11-20T08:00Z', segs: [S1, S2] }));
  assert.deepEqual(store.get('P'), { ...P, d: 1440, segs: [S1, S2] }, 'the start field takes the first segment start');
});

test('a commit that touches no mapped field writes nothing', () => {
  const before: Sp = { ...P, s: '2026-11-02T08:00Z', preds: [{ source: 'X' }] };
  const store = storeOf([X, before]);
  store.transact((d) => d.update('P', { name: 'renamed' }));
  assert.deepEqual(changedKeys(before, store.get('P')!), ['name'], 'a stale start field stays until the task is edited or moved');
  assert.equal(store.get('P')!.segs, before.segs);
});
