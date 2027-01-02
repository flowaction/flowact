import assert from 'node:assert/strict';
import { test } from 'node:test';
import { occurrences as expand, parseRule, type WallRange, type WallTime } from '@flowact/recurrence';
import { applyPatch, deleteOccurrence, editOccurrence, eventOccurrences, type SchedulerRefusal, type EditScope, type Occurrence, type PatchOp } from '@flowact/scheduler';
import { assignmentField, type Assignment } from '@flowact/scheduling';
import { assignmentLanes } from '@flowact/timeline';
import { DAY, HOUR, MINUTE, at, fields, fmt, int, pick, prng, source, store, writer, type Ev } from './helpers.ts';

function applied<R>(result: PatchOp<R>[] | SchedulerRefusal): PatchOp<R>[] {
  assert.ok(Array.isArray(result), `refused: ${JSON.stringify(result)}`);
  return result;
}

const retime = (start: number, end: number) => (r: Ev): Ev => ({ ...r, start: start as WallTime, end: end as WallTime });

test('this: an exception record replaces the instance; editing it again updates that record', () => {
  const s = store([{ id: 's', title: 'standup', start: at('2026-03-02 09:00'), end: at('2026-03-02 09:15'), rrule: 'FREQ=DAILY;COUNT=3' }]);
  const src = source(s);
  const w = writer();
  const win = { from: at('2026-03-01'), to: at('2026-04-01') };
  const second = eventOccurrences(src, win)[1] as Occurrence;
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, w, second, 'this', (r) => ({ ...r, title: 'moved', start: at('2026-03-03 10:00'), end: at('2026-03-03 11:00') })))));
  assert.deepEqual(s.get('n0'), { id: 'n0', title: 'moved', start: at('2026-03-03 10:00'), end: at('2026-03-03 11:00'), rid: { series: 's', start: at('2026-03-03 09:00') } });
  const moved = eventOccurrences(src, win)[1] as Occurrence;
  assert.equal(moved.id, 'n0');
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, w, moved, 'this', retime(at('2026-03-03 12:00'), at('2026-03-03 13:00'))))));
  assert.deepEqual(eventOccurrences(src, win).map((o) => `${String(o.id)} ${fmt(o.start)}`), ['s 2026-03-02 09:00', 'n0 2026-03-03 12:00', 's 2026-03-04 09:00']);
  assert.equal(s.size, 2);
});

test('this, with another resource: the exception holds its own assignments, the series keeps its own, and "all" gives every instance the new one', () => {
  type Booked = Ev & { readonly who: readonly Assignment[] };
  const lanes = assignmentLanes(assignmentField<Booked>('who'));
  const move = (r: Ev): Ev => lanes.move!(r as Booked, 'ann', 'bo') as Ev;
  const series = { id: 's', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rrule: 'FREQ=DAILY;COUNT=3', who: [{ resource: 'ann' }] } as Booked;
  const win = { from: at('2026-03-01'), to: at('2026-04-01') };
  for (const scope of ['this', 'all'] as const) {
    const s = store([series]);
    const src = source(s);
    const before = s.get('s');
    s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), eventOccurrences(src, win)[1] as Occurrence, scope, move))));
    assert.deepEqual(eventOccurrences(src, win).map((o) => (s.get(o.id) as Booked).who[0]?.resource), scope === 'this' ? ['ann', 'bo', 'ann'] : ['bo', 'bo', 'bo']);
    if (scope === 'this') assert.deepEqual([s.get('s'), s.get('n0')?.rid], [before, { series: 's', start: at('2026-03-03 09:00') }]);
  }
});

test('following with COUNT: the cut series ends by UNTIL, the new series keeps the remaining count', () => {
  const s = store([{ id: 's', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rrule: 'FREQ=WEEKLY;BYDAY=MO,WE;COUNT=5' }]);
  const src = source(s);
  const third = eventOccurrences(src, { from: at('2026-03-01'), to: at('2026-05-01') })[2] as Occurrence;
  assert.equal(fmt(third.start), '2026-03-09 09:00');
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), third, 'following', retime(at('2026-03-09 14:00'), at('2026-03-09 16:00'))))));
  assert.equal(s.get('s')?.rrule, 'FREQ=WEEKLY;UNTIL=20260309T085959;BYDAY=MO,WE');
  assert.deepEqual(s.get('n0'), { id: 'n0', start: at('2026-03-09 14:00'), end: at('2026-03-09 16:00'), rrule: 'FREQ=WEEKLY;COUNT=3;BYDAY=MO,WE' });
});

test('an all-day series keeps a DATE UNTIL, as RFC 5545 3.3.10 ties it to a date start: a cut ends the day before, a move shifts it by days', () => {
  const s = store([{ id: 's', allDay: true, start: at('2026-03-02'), end: at('2026-03-03'), rrule: 'FREQ=DAILY;UNTIL=20260306' }]);
  const src = source(s);
  const win = { from: at('2026-03-01'), to: at('2026-04-01') };
  s.transact((d) => applyPatch(d, applied(deleteOccurrence(src, writer(), eventOccurrences(src, win)[2] as Occurrence, 'following'))));
  assert.equal(s.get('s')?.rrule, 'FREQ=DAILY;UNTIL=20260303');
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), eventOccurrences(src, win)[0] as Occurrence, 'all', retime(at('2026-03-04'), at('2026-03-05'))))));
  assert.equal(s.get('s')?.rrule, 'FREQ=DAILY;UNTIL=20260305');
  assert.deepEqual(eventOccurrences(src, win).map((o) => fmt(o.start)), ['2026-03-04 00:00', '2026-03-05 00:00']);
});

test('a timed series with a DATE UNTIL (against RFC 5545 3.3.10) keeps it on a whole-day move: the form follows UNTIL, not all-day', () => {
  const s = store([{ id: 's', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rrule: 'FREQ=DAILY;UNTIL=20260306' }]);
  const src = source(s);
  const win = { from: at('2026-03-01'), to: at('2026-04-01') };
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), eventOccurrences(src, win)[0] as Occurrence, 'all', retime(at('2026-03-03 09:00'), at('2026-03-03 10:00'))))));
  assert.equal(s.get('s')?.rrule, 'FREQ=DAILY;UNTIL=20260307');
  // A local UNTIL=20260307T235959 would admit the same instances.
  assert.deepEqual(eventOccurrences(src, win).map((o) => fmt(o.start)), ['2026-03-03 09:00', '2026-03-04 09:00', '2026-03-05 09:00', '2026-03-06 09:00', '2026-03-07 09:00']);
});

test('a removed instance stays removed after "all" and "following" moves: its override moves with the series', () => {
  const removed = { ...fields, instanceRemoved: (r: Ev) => r.title === 'cancelled' };
  const day = (d: number, h = 9) => at(`2026-11-0${d} ${String(h).padStart(2, '0')}:00`);
  const win = { from: at('2026-10-30'), to: at('2026-11-10') };
  for (const exdate of [undefined, [day(2)]]) {
    for (const [scope, at5, expected] of [
      ['all', false, ['11-01 10', ...(exdate ? [] : ['11-02 10']), '11-04 10', '11-05 10']],
      ['following', true, ['11-01 09', ...(exdate ? [] : ['11-02 09']), '11-04 09', '11-05 10']],
    ] as const) {
      const s = store([
        { id: 's', start: day(1), end: day(1, 10), rrule: 'FREQ=DAILY;COUNT=6', ...(exdate && { exdate }) },
        { id: 'x3', title: 'cancelled', start: day(3), end: day(3, 10), rid: { series: 's', start: day(3) } },
        { id: 'x6', title: 'cancelled', start: day(6), end: day(6, 10), rid: { series: 's', start: day(6) } },
      ]);
      const src = { records: s, fields: removed };
      const os = eventOccurrences(src, win);
      const o = (at5 ? os.find((x) => x.start === day(5)) : os[0]) as Occurrence;
      s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), o, scope, (r) => ({ ...r, start: (r.start + HOUR) as WallTime, end: (r.end + HOUR) as WallTime })))));
      const got = eventOccurrences(src, win).map((x) => fmt(x.start).slice(5, 13));
      assert.deepEqual(got, expected, `${scope}, EXDATE ${exdate ? 'on 11-02' : 'none'}`);
    }
  }
});

/** A Wednesday series with the 13 Jan visit moved to Thursday, the 20 Jan one with another title, and the 27 Jan one cancelled. */
function visits() {
  const s = store([
    { id: 's', title: 'Visit', start: at('2027-01-06 17:00'), end: at('2027-01-06 18:00'), rrule: 'FREQ=WEEKLY;COUNT=5' },
    { id: 'moved', title: 'Visit', start: at('2027-01-14 17:00'), end: at('2027-01-14 18:00'), rid: { series: 's', start: at('2027-01-13 17:00') } },
    { id: 'named', title: 'Bring papers', start: at('2027-01-20 17:00'), end: at('2027-01-20 18:00'), rid: { series: 's', start: at('2027-01-20 17:00') } },
    { id: 'off', title: 'cancelled', start: at('2027-01-27 17:00'), end: at('2027-01-27 18:00'), rid: { series: 's', start: at('2027-01-27 17:00') } },
  ]);
  const src = { records: s, fields: { ...fields, instanceRemoved: (r: Ev) => r.title === 'cancelled' } };
  const win = { from: at('2027-01-01'), to: at('2027-03-01') };
  const shown = () => eventOccurrences(src, win).map((o) => `${fmt(o.start).slice(5)} ${s.get(o.id)?.title}`);
  const edit = (id: string, scope: EditScope, change: (r: Ev) => Ev, repeat?: { rrule: string | null; exdate: WallTime[] }) =>
    s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), eventOccurrences(src, win).find((o) => o.id === id)!, scope, change, repeat))));
  return { s, shown, edit };
}
const rename = (r: Ev): Ev => ({ ...r, title: 'Checkup' });
const later = (r: Ev): Ev => retime(r.start + HOUR, r.end + HOUR)(r);

test('"all" and "following" keep the exceptions of a renamed series, and give the new title to those that had the old one', () => {
  for (const scope of ['all', 'following'] as const) {
    for (const id of ['s', 'moved']) {
      const { s, shown, edit } = visits();
      const before = shown();
      assert.deepEqual(before, ['01-06 17:00 Visit', '01-14 17:00 Visit', '01-20 17:00 Bring papers', '02-03 17:00 Visit']);
      edit(id, scope, rename);
      const kept = scope === 'following' && id === 'moved' ? 'Visit' : 'Checkup';
      assert.deepEqual(shown(), [`01-06 17:00 ${kept}`, '01-14 17:00 Checkup', '01-20 17:00 Bring papers', '02-03 17:00 Checkup'], `${scope} from ${id}`);
      s.undo();
      assert.deepEqual(shown(), before, 'one undo step');
    }
  }
});

test('"all" and "following" that move a series take along the exceptions at their original start and leave those at a time of their own', () => {
  for (const [scope, first] of [['all', 's'], ['following', 'moved']] as const) {
    const { shown, edit } = visits();
    edit(first, scope, first === 's' ? later : (r) => later({ ...r, start: at('2027-01-13 17:00'), end: at('2027-01-13 18:00') }));
    assert.deepEqual(shown(), first === 's' ? ['01-06 18:00 Visit', '01-14 17:00 Visit', '01-20 18:00 Bring papers', '02-03 18:00 Visit'] : ['01-06 17:00 Visit', '01-13 18:00 Visit', '01-20 18:00 Bring papers', '02-03 18:00 Visit'], scope);
  }
});

test('a new rule keeps the exceptions of the instances it still has and removes the others', () => {
  const run = (rrule: string | null, exdate: WallTime[] = []) => {
    const { s, shown, edit } = visits();
    edit('s', 'all', (r) => r, { rrule, exdate });
    return [s.ids(), shown()];
  };
  assert.deepEqual(run('FREQ=WEEKLY;COUNT=2'), [['s', 'moved'], ['01-06 17:00 Visit', '01-14 17:00 Visit']]);
  assert.deepEqual(run('FREQ=WEEKLY;INTERVAL=2;COUNT=2'), [['s', 'named'], ['01-06 17:00 Visit', '01-20 17:00 Bring papers']]);
  assert.deepEqual(run('FREQ=WEEKLY;COUNT=3', [at('2027-01-13 17:00')]), [['s', 'named'], ['01-06 17:00 Visit', '01-20 17:00 Bring papers']]);
  assert.deepEqual(run(null), [['s'], ['01-06 17:00 Visit']]);
});

test('a new rule from the event editor: "all" gives the series that rule and its exceptions as of its start', () => {
  const s = store([{ id: 's', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rrule: 'FREQ=WEEKLY;BYDAY=MO,WE;COUNT=8' }]);
  const src = source(s);
  const win = { from: at('2026-03-01'), to: at('2026-06-01') };
  const third = eventOccurrences(src, win)[2] as Occurrence;
  const repeat = { rrule: 'FREQ=WEEKLY;BYDAY=MO,FR;COUNT=4', exdate: [at('2026-03-06 09:00')] };
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), third, 'all', (r) => r, repeat))));
  assert.deepEqual(s.get('s'), { id: 's', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rrule: 'FREQ=WEEKLY;COUNT=4;BYDAY=MO,FR', exdate: [at('2026-03-06 09:00')] });
  assert.deepEqual(eventOccurrences(src, win).map((o) => fmt(o.start).slice(0, 10)), ['2026-03-02', '2026-03-09', '2026-03-13']);
});

test('a new rule with "following" keeps the old rule before the instance; the new series holds the new rule\'s instances from it, COUNT from the series start', () => {
  const s = store([{ id: 's', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rrule: 'FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=8' }]);
  const src = source(s);
  const win = { from: at('2026-03-01'), to: at('2026-06-01') };
  const fourth = eventOccurrences(src, win)[3] as Occurrence;
  assert.equal(fmt(fourth.start), '2026-03-09 09:00');
  assert.deepEqual(editOccurrence(src, writer(), fourth, 'following', (r) => r, { rrule: 'FREQ=WEEKLY;BYDAY=MO;COUNT=1', exdate: [] }), { kind: 'unshiftable-rule' }, 'its one Monday is before the instance');
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), fourth, 'following', (r) => r, { rrule: 'FREQ=WEEKLY;BYDAY=MO;COUNT=4', exdate: [] }))));
  assert.deepEqual(eventOccurrences(src, win).map((o) => fmt(o.start).slice(0, 10)), ['2026-03-02', '2026-03-04', '2026-03-06', '2026-03-09', '2026-03-16', '2026-03-23']);
  assert.equal(s.get('n0')?.rrule, 'FREQ=WEEKLY;COUNT=3;BYDAY=MO');
});

test('a null rule stops a series: "following" leaves the instance as one event, "all" the first one; "this" cannot take a rule', () => {
  const series = { id: 's', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rrule: 'FREQ=DAILY;COUNT=5', exdate: [at('2026-03-05 09:00')] };
  const none = { rrule: null, exdate: [] };
  for (const [scope, kept] of [['following', ['2026-03-02', '2026-03-03', '2026-03-04 n0']], ['all', ['2026-03-02 s']]] as const) {
    const s = store([series]);
    const src = source(s);
    const win = { from: at('2026-03-01'), to: at('2026-04-01') };
    const third = eventOccurrences(src, win)[2] as Occurrence;
    s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), third, scope, (r) => r, none))));
    assert.deepEqual(eventOccurrences(src, win).map((o) => `${fmt(o.start).slice(0, 10)}${o.instance ? '' : ` ${String(o.id)}`}`), kept, scope);
  }
  const src = source(store([series]));
  assert.throws(() => editOccurrence(src, writer(), eventOccurrences(src, { from: at('2026-03-01'), to: at('2026-04-01') })[0] as Occurrence, 'this', (r) => r, none), RangeError);
});

test('a series with RDATE draws those instances, refuses "following" edits and deletes after its start, which would leave its RDATEs behind or copy them; "this" still edits, "this" and "all" still delete', () => {
  const s = store([{ id: 's', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rrule: 'FREQ=WEEKLY;BYDAY=MO;COUNT=4', rdate: [at('2026-03-05 09:00'), at('2026-03-19 09:00')] }]);
  const src = source(s);
  const drawn = eventOccurrences(src, { from: at('2026-03-01'), to: at('2026-04-01') });
  assert.deepEqual(drawn.map((o) => `${fmt(o.start)} ${fmt(o.end)} ${fmt(o.instance!.start)}`), ['2026-03-02', '2026-03-05', '2026-03-09', '2026-03-16', '2026-03-19', '2026-03-23'].map((d) => `${d} 09:00 ${d} 10:00 ${d} 09:00`));
  const [first, , second] = drawn as Occurrence[];
  const later = retime(second!.start + HOUR, second!.end + HOUR);
  assert.deepEqual(editOccurrence(src, writer(), second!, 'following', later), { kind: 'rdate' });
  assert.deepEqual(editOccurrence(src, writer(), second!, 'following', (r) => r, { rrule: 'FREQ=WEEKLY;BYDAY=TU', exdate: [] }), { kind: 'rdate' }, 'with a new rule');
  assert.deepEqual(applied(editOccurrence(src, writer(), second!, 'this', later)), [{ op: 'add', record: { id: 'n0', start: at('2026-03-09 10:00'), end: at('2026-03-09 11:00'), rid: { series: 's', start: at('2026-03-09 09:00') } } }]);
  assert.deepEqual(deleteOccurrence(src, writer(), second!, 'following'), { kind: 'rdate' }, 'the cut would keep the 03-19 RDATE');
  assert.deepEqual(applied(deleteOccurrence(src, writer(), first!, 'following')), [{ op: 'remove', id: 's' }], 'from the first instance it deletes the whole series');
  assert.deepEqual(deleteOccurrence(src, writer(), second!, 'this'), [{ op: 'update', id: 's', record: { ...s.get('s')!, exdate: [at('2026-03-09 09:00')] } }]);
  assert.deepEqual(deleteOccurrence(src, writer(), second!, 'all'), [{ op: 'remove', id: 's' }]);
});

test('"all" on a series with RDATE moves its start, rule, EXDATEs and RDATEs by the same amount, from an RRULE or an RDATE instance, and with a new rule', () => {
  const series: Ev = { id: 's', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rrule: 'FREQ=WEEKLY;BYDAY=MO;COUNT=4', exdate: [at('2026-03-16 09:00')], rdate: [at('2026-03-05 09:00'), at('2026-03-19 09:00')] };
  const win = { from: at('2026-03-01'), to: at('2026-04-01') };
  const starts = (src: ReturnType<typeof source>) => eventOccurrences(src, win).map((o) => `${fmt(o.start)} ${fmt(o.end)}`);
  const before = starts(source(store([series])));
  assert.deepEqual(before, ['2026-03-02 09:00 2026-03-02 10:00', '2026-03-05 09:00 2026-03-05 10:00', '2026-03-09 09:00 2026-03-09 10:00', '2026-03-19 09:00 2026-03-19 10:00', '2026-03-23 09:00 2026-03-23 10:00']);
  const moved: Ev = { ...series, start: at('2026-03-03 10:00'), end: at('2026-03-03 11:00'), rrule: 'FREQ=WEEKLY;COUNT=4;BYDAY=TU', exdate: [at('2026-03-17 10:00')], rdate: [at('2026-03-06 10:00'), at('2026-03-20 10:00')] };
  for (const pick of [0, 1]) {
    const s = store([series]);
    const src = source(s);
    const o = eventOccurrences(src, win)[pick] as Occurrence;
    s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), o, 'all', retime(o.start + DAY + HOUR, o.end + DAY + HOUR)))));
    assert.deepEqual(s.get('s'), moved, `from the ${pick ? 'RDATE' : 'RRULE'} instance`);
    assert.deepEqual(starts(src), ['03-03', '03-06', '03-10', '03-20', '03-24'].map((d) => `2026-${d} 10:00 2026-${d} 11:00`));
  }
  const s = store([series]);
  const src = source(s);
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), eventOccurrences(src, win)[1] as Occurrence, 'all', (r) => r, { rrule: 'FREQ=DAILY;COUNT=2', exdate: [] }))));
  const { exdate: _, ...kept } = series;
  assert.deepEqual(s.get('s'), { ...kept, rrule: 'FREQ=DAILY;COUNT=2' }, 'a new rule keeps the RDATEs');
  assert.deepEqual(starts(src).map((t) => t.slice(0, 10)), ['2026-03-02', '2026-03-03', '2026-03-05', '2026-03-19']);
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), eventOccurrences(src, win)[2] as Occurrence, 'all', (r) => r, { rrule: null, exdate: [] }))));
  assert.deepEqual(s.get('s'), { id: 's', start: series.start, end: series.end }, 'no rule: one event, without its RDATEs');
});

test('an RDATE instance: "this" adds an exception or an EXDATE at its start; a series of RDATEs alone draws its start and them, and moves as a whole', () => {
  const series: Ev = { id: 's', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rdate: [at('2026-03-04 13:00'), at('2026-03-06 09:00')] };
  const s = store([series]);
  const src = source(s);
  const win = { from: at('2026-03-01'), to: at('2026-04-01') };
  const shown = () => eventOccurrences(src, win).map((o) => `${String(o.id)} ${fmt(o.start)}`);
  assert.deepEqual(shown(), ['s 2026-03-02 09:00', 's 2026-03-04 13:00', 's 2026-03-06 09:00']);
  const rd = eventOccurrences(src, win)[1] as Occurrence;
  assert.deepEqual(rd.instance, { series: 's', start: at('2026-03-04 13:00') });
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), rd, 'this', retime(at('2026-03-04 15:00'), at('2026-03-04 16:00'))))));
  assert.deepEqual(shown(), ['s 2026-03-02 09:00', 'n0 2026-03-04 15:00', 's 2026-03-06 09:00']);
  s.transact((d) => applyPatch(d, applied(deleteOccurrence(src, writer(), eventOccurrences(src, win)[2] as Occurrence, 'this'))));
  assert.deepEqual(s.get('s')!.exdate, [at('2026-03-06 09:00')]);
  assert.deepEqual(shown(), ['s 2026-03-02 09:00', 'n0 2026-03-04 15:00']);
  const later = eventOccurrences(src, win)[0] as Occurrence;
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), later, 'all', retime(later.start + 7 * DAY, later.end + 7 * DAY)))));
  assert.deepEqual(s.get('s'), { ...series, start: at('2026-03-09 09:00'), end: at('2026-03-09 10:00'), exdate: [at('2026-03-13 09:00')], rdate: [at('2026-03-11 13:00'), at('2026-03-13 09:00')] });
  assert.deepEqual(s.get('n0')?.rid, { series: 's', start: at('2026-03-11 13:00') }, 'the exception stands for the moved instance, at its own time');
  assert.deepEqual(shown(), ['n0 2026-03-04 15:00', 's 2026-03-09 09:00']);
});

test('instanceEnd: an RDATE that outlasts the series length draws in a window it starts before; an "all" move that keeps the length reads the new end on the moved series', () => {
  const period = new Map([[at('2026-03-03 09:00'), at('2026-03-03 12:00')]]);
  const s = store([{ id: 's', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rdate: [at('2026-03-03 09:00')] }]);
  // As an iCalendar PERIOD: the DTSTART instance never takes one.
  const src = { records: s, fields: { ...fields, instanceEnd: (r: Ev, start: WallTime) => (start === r.start ? undefined : period.get(start)) } };
  assert.deepEqual(eventOccurrences(src, { from: at('2026-03-03 11:00'), to: at('2026-03-04') }).map((o) => `${fmt(o.start)} ${fmt(o.end)}`), ['2026-03-03 09:00 2026-03-03 12:00']);
  const first = eventOccurrences(src, { from: at('2026-03-01'), to: at('2026-04-01') })[0] as Occurrence;
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), first, 'all', retime(first.start + DAY, first.end + DAY)))));
  assert.deepEqual(s.get('s'), { id: 's', start: at('2026-03-03 09:00'), end: at('2026-03-03 10:00'), rdate: [at('2026-03-04 09:00')] }, 'not the PERIOD end at the new start');
});

test('a rule on an event that does not repeat is written with the edit and makes it a series', () => {
  const s = store([{ id: 'a', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00') }]);
  const src = source(s);
  const win = { from: at('2026-03-01'), to: at('2026-04-01') };
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), eventOccurrences(src, win)[0] as Occurrence, 'this', (r) => ({ ...r, title: 'daily' }), { rrule: 'FREQ=DAILY;COUNT=2', exdate: [] }))));
  assert.deepEqual(s.get('a'), { id: 'a', title: 'daily', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rrule: 'FREQ=DAILY;COUNT=2' });
  assert.equal(eventOccurrences(src, win).length, 2);
});

function monWed() {
  const s = store([{ id: 's', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00'), rrule: 'FREQ=WEEKLY;BYDAY=MO,WE;COUNT=8' }]);
  const src = source(s);
  const win = { from: at('2026-03-01'), to: at('2026-06-01') };
  const starts = () => eventOccurrences(src, win).map((o) => fmt(o.start).slice(0, 10));
  const nth = (i: number) => eventOccurrences(src, win)[i] as Occurrence;
  const plusDay = (o: Occurrence) => retime(o.start + DAY, o.end + DAY);
  return { s, src, starts, nth, plusDay };
}
const TU_TH = ['2026-03-03', '2026-03-05', '2026-03-10', '2026-03-12', '2026-03-17', '2026-03-19', '2026-03-24', '2026-03-26'];

test('all: moving a BYDAY series by one day moves its weekdays (from the first instance)', () => {
  const { s, src, starts, nth, plusDay } = monWed();
  const first = nth(0);
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), first, 'all', plusDay(first)))));
  assert.deepEqual(starts(), TU_TH);
});

test('all: dragging the Wednesday instance by one day moves the series to TU,TH', () => {
  const { s, src, starts, nth, plusDay } = monWed();
  const wed = nth(1);
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), wed, 'all', plusDay(wed)))));
  assert.deepEqual(starts(), TU_TH);
});

test('following: moving from Wed 3/11 by one day keeps the prefix and moves the rest to TU,TH', () => {
  const { s, src, starts, nth, plusDay } = monWed();
  const wed = nth(3);
  assert.equal(fmt(wed.start), '2026-03-11 09:00');
  s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), wed, 'following', plusDay(wed)))));
  assert.deepEqual(starts(), ['2026-03-02', '2026-03-04', '2026-03-09', '2026-03-12', '2026-03-17', '2026-03-19', '2026-03-24', '2026-03-26']);
});

test('all: the rule moves when it can represent the moved series, and the helper refuses otherwise', () => {
  const cases: [rrule: string, days: number, hours: number, result: string | null][] = [
    ['FREQ=MONTHLY;BYDAY=2TU', 1, 0, null],
    ['FREQ=MONTHLY;BYDAY=2TU', 7, 0, 'FREQ=MONTHLY;BYDAY=3TU'],
    ['FREQ=MONTHLY;BYDAY=-1TU', 7, 0, null],
    ['FREQ=MONTHLY;BYDAY=-2TU', 7, 0, 'FREQ=MONTHLY;BYDAY=-1TU'],
    ['FREQ=MONTHLY;BYMONTHDAY=31', 1, 0, null],
    ['FREQ=MONTHLY;BYMONTHDAY=10,20', 1, 0, 'FREQ=MONTHLY;BYMONTHDAY=11,21'],
    ['FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1', 1, 0, null],
    ['FREQ=DAILY;BYHOUR=9,17', 0, 8, 'FREQ=DAILY;BYHOUR=1,17'],
    ['FREQ=WEEKLY;BYDAY=MO;BYHOUR=9,21', 0, 6, null],
  ];
  for (const [rrule, days, hours, result] of cases) {
    const s = store([{ id: 's', start: at('2026-03-10 09:00'), end: at('2026-03-10 10:00'), rrule }]);
    const src = source(s);
    const [first] = eventOccurrences(src, { from: at('2026-03-01'), to: at('2026-04-01') }) as [Occurrence];
    const delta = days * DAY + hours * HOUR;
    const out = editOccurrence(src, writer(), first, 'all', retime(first.start + delta, first.end + delta));
    if (result === null) assert.deepEqual(out, { kind: 'unshiftable-rule' }, rrule);
    else assert.equal(applied(out).find((p) => p.op === 'update')?.record.rrule, result, rrule);
  }
});

test('all: a mismatch first seen 72 years out still refuses (the check spans the 400-year Gregorian cycle)', () => {
  // Every fourth Feb 28 from 2028 moved a day is Feb 29 through 2096, then Mar 1 in 2100, which is not a leap year.
  const s = store([{ id: 's', start: at('2028-02-28 09:00'), end: at('2028-02-28 10:00'), rrule: 'FREQ=YEARLY;INTERVAL=4;BYMONTH=2;BYMONTHDAY=28' }]);
  const src = source(s);
  const [first] = eventOccurrences(src, { from: at('2028-01-01'), to: at('2029-01-01') }) as [Occurrence];
  assert.deepEqual(editOccurrence(src, writer(), first, 'all', retime(first.start + DAY, first.end + DAY)), { kind: 'unshiftable-rule' });
});

test('all: a UTC UNTIL is compared to the series end, so a DST change that cuts one more instance refuses', () => {
  const series = (until: string) => {
    const s = store([{ id: 's', start: at('2026-02-20 09:00'), end: at('2026-02-20 10:00'), rrule: `FREQ=DAILY;UNTIL=${until}` }]);
    const src = { ...source(s), zone: 'America/New_York' };
    const [first] = eventOccurrences(src, { from: at('2026-02-01'), to: at('2026-04-01') }) as [Occurrence];
    return editOccurrence(src, writer(), first, 'all', retime(first.start + DAY, first.end + DAY));
  };
  // Mar 7 09:00 EST is 14:00Z, after the UNTIL; moved a day it is Mar 8 09:00 EDT, 13:00Z, before the moved UNTIL.
  assert.deepEqual(series('20260307T133000Z'), { kind: 'unshiftable-rule' });
  assert.equal(applied(series('20260307T150000Z')).find((p) => p.op === 'update')?.record.rrule, 'FREQ=DAILY;UNTIL=20260308T150000Z');
});

test('all: a move of a series that ends at the end of 9999 writes an UNTIL in 9999 that parses', () => {
  for (const [allDay, until, moved] of [
    [true, '99991231', '99991231'],
    [false, '99991231T235959', '99991231T235959'],
    [false, '99991231T235959Z', '99991231T235959Z'],
  ] as const) {
    const start = at(allDay ? '2026-03-02' : '2026-03-02 09:00');
    const s = store([{ id: 's', ...(allDay && { allDay }), start, end: (start + (allDay ? DAY : HOUR)) as WallTime, rrule: `FREQ=DAILY;UNTIL=${until}` }]);
    const src = { ...source(s), zone: 'America/Los_Angeles' };
    const [first] = eventOccurrences(src, { from: at('2026-03-01'), to: at('2026-04-01') }) as [Occurrence];
    s.transact((d) => applyPatch(d, applied(editOccurrence(src, writer(), first, 'all', retime(first.start + DAY, first.end + DAY)))));
    const rrule = s.get('s')!.rrule!;
    assert.equal(rrule, `FREQ=DAILY;UNTIL=${moved}`, until);
    assert.doesNotThrow(() => parseRule(rrule), until);
  }
});

test('non-recurring events ignore the scope', () => {
  const s = store([{ id: 'e', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00') }]);
  const src = source(s);
  const [o] = eventOccurrences(src, { from: at('2026-03-01'), to: at('2026-04-01') });
  assert.deepEqual(editOccurrence(src, writer(), o as Occurrence, 'following', retime(at('2026-03-05 09:00'), at('2026-03-05 10:00'))), [
    { op: 'update', id: 'e', record: { id: 'e', start: at('2026-03-05 09:00'), end: at('2026-03-05 10:00') } },
  ]);
  assert.deepEqual(deleteOccurrence(src, writer(), o as Occurrence, 'all'), [{ op: 'remove', id: 'e' }]);
});

/**
 * Reference model: the original series expanded once into slots, each edit applied to the slot list.
 * Series-wide edits move every slot in scope by the same delta. The helper either writes exactly that or
 * refuses with 'unshiftable-rule' and writes nothing.
 */
interface Slot {
  series: number;
  base: number;
  dur: number;
  excluded: boolean;
  override?: { start: number; end: number };
}

const RULES = [
  'FREQ=DAILY',
  'FREQ=DAILY;INTERVAL=3',
  'FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR',
  'FREQ=WEEKLY',
  'FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH;WKST=SU',
  'FREQ=WEEKLY;BYDAY=MO,WE,FR',
  'FREQ=MONTHLY;BYMONTHDAY=1,15,-1',
  'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1,-1',
  'FREQ=MONTHLY;BYDAY=2TU',
  'FREQ=YEARLY;BYMONTH=3,4;BYDAY=FR',
  'FREQ=WEEKLY;INTERVAL=2;WKST=SU',
  'FREQ=WEEKLY;BYDAY=MO,WE',
  'FREQ=WEEKLY;BYDAY=MO,TU,WE;BYSETPOS=2',
  'FREQ=MONTHLY',
  'FREQ=MONTHLY;BYMONTHDAY=10,20',
  'FREQ=MONTHLY;BYDAY=-1FR',
  'FREQ=YEARLY;BYMONTH=6;BYMONTHDAY=15',
  'FREQ=YEARLY;BYWEEKNO=10,30;BYDAY=MO',
  'FREQ=DAILY;BYHOUR=9,17',
  'FREQ=WEEKLY;BYDAY=TU,SA;BYHOUR=8,20;BYMINUTE=0,30',
  'FREQ=HOURLY;INTERVAL=5;BYDAY=MO,TH',
];
/** Weekday-only rules with INTERVAL=1 and one time a day: every move has an exact shifted rule. */
const ALWAYS_SHIFTABLE = new Set(['FREQ=DAILY', 'FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR', 'FREQ=WEEKLY', 'FREQ=WEEKLY;BYDAY=MO,WE,FR', 'FREQ=WEEKLY;BYDAY=MO,WE']);

const overlaps = (start: number, end: number, w: WallRange) => start < w.to && (end > w.from || (start === end && start >= w.from));

function randomSeries(rand: () => number): { record: Ev; win: WallRange; base: string } {
  const day = at('2026-01-01') + int(rand, 0, 365) * DAY;
  const start = (day + int(rand, 0, 95) * 15 * MINUTE) as WallTime;
  const end = (start + int(rand, 0, 16) * 15 * MINUTE) as WallTime;
  const base = pick(rand, RULES);
  let rrule = base;
  const e = int(rand, 0, 3);
  if (e === 1) rrule += `;COUNT=${int(rand, 1, 30)}`;
  if (e >= 2) {
    const until = new Date(start + int(rand, 0, 120) * DAY + int(rand, -12, 12) * HOUR).toISOString().replace(/[-:]/g, '').slice(0, 15);
    rrule += `;UNTIL=${e === 2 ? until : until.slice(0, 8)}`;
  }
  const win = { from: (start - int(rand, -5, 10) * DAY) as WallTime, to: (start + int(rand, 20, 150) * DAY) as WallTime };
  return { record: { id: 's', start, end, rrule }, win, base };
}

test('recurring edits: patches then expansion equal the edit applied to the expanded list (random series, scopes, moves, deletes)', () => {
  let checked = 0;
  const moves = { applied: 0, refused: 0, appliedDayMoves: 0 };
  for (let seed = 1; seed <= 400; seed++) {
    const rand = prng(seed);
    const { record, win, base } = randomSeries(rand);
    const margin = { from: (win.from - 60 * DAY) as WallTime, to: (win.to + 60 * DAY) as WallTime };
    const slots: Slot[] = [...expand({ start: record.start, rule: parseRule(record.rrule as string) }, margin)].map((base) => ({ series: 0, base, dur: record.end - record.start, excluded: false }));
    const exdate = slots.filter(() => rand() < 0.15).map((x) => x.base as WallTime);
    for (const x of slots) x.excluded = exdate.includes(x.base as WallTime);
    const s = store([{ ...record, ...(exdate.length && { exdate }) }]);
    const src = source(s);
    const w = writer();
    const refSeries = new Map<unknown, number>([['s', 0]]);
    let nextSeries = 1;
    const log: string[] = [`${fmt(record.start)} ${record.rrule} exdate ${exdate.map(fmt).join(',')}`];

    for (let step = 0; step < 4; step++) {
      const instances = eventOccurrences(src, win).filter((o) => o.instance);
      if (!instances.length) break;
      const o = pick(rand, instances);
      const inst = o.instance!;
      const series = refSeries.get(inst.series) as number;
      const scope = pick(rand, ['this', 'following', 'all'] as EditScope[]);
      const slot = slots.find((x) => x.series === series && x.base === inst.start) as Slot;
      const inScope = (x: Slot) => x.series === series && (scope === 'all' || (scope === 'following' && x.base >= inst.start) || x === slot);
      let ops: PatchOp<Ev>[];
      if (rand() < 0.3) {
        log.push(`delete ${scope} ${fmt(inst.start)}`);
        ops = applied(deleteOccurrence(src, w, o, scope));
        if (scope === 'this') {
          slot.excluded = true;
          delete slot.override;
        } else for (let i = slots.length - 1; i >= 0; i--) if (inScope(slots[i] as Slot)) slots.splice(i, 1);
      } else {
        const dur = int(rand, 0, 12) * 15 * MINUTE;
        const days = pick(rand, [-7, -3, -2, -1, 0, 0, 1, 2, 3, 7]);
        const dayStart = (Math.floor(inst.start / DAY) + days) * DAY;
        const start = scope === 'this' ? o.start + int(rand, -48, 48) * 30 * MINUTE : dayStart + int(rand, 0, 95) * 15 * MINUTE;
        log.push(`move ${scope} ${fmt(inst.start)} to ${fmt(start)}+${dur / MINUTE}m`);
        const result = editOccurrence(src, w, o, scope, retime(start, start + dur));
        if (!Array.isArray(result)) {
          assert.deepEqual(result, { kind: 'unshiftable-rule' });
          assert.ok(scope !== 'this' && !ALWAYS_SHIFTABLE.has(base), `seed ${seed}: ${base} refused\n${log.join('\n')}`);
          moves.refused++;
          ops = [];
        } else ops = result;
        if (scope === 'this') slot.override = { start, end: start + dur };
        else if (ops.length) {
          moves.applied++;
          if (Math.floor(start / DAY) !== Math.floor(inst.start / DAY)) moves.appliedDayMoves++;
          const was = o.id === inst.series ? { start: inst.start, end: inst.start + slot.dur } : slot.override!;
          const delta = start === was.start ? 0 : start - inst.start;
          const length = dur === was.end - was.start ? undefined : dur;
          const target = scope === 'all' ? series : nextSeries++;
          for (const x of slots.filter(inScope)) {
            // An exception at its original start goes along, with its own length if it has one; any other stays.
            const own = x.override;
            if (own && x === slot) x.override = { start, end: start + dur };
            else if (own?.start === x.base) x.override = { start: x.base + delta, end: x.base + delta + (own.end - own.start === x.dur ? (length ?? x.dur) : own.end - own.start) };
            x.series = target;
            x.base += delta;
            x.dur = length ?? x.dur;
          }
          const added = ops.at(-1);
          refSeries.set(added?.op === 'add' ? added.record.id : inst.series, target);
        }
      }
      s.transact((d) => applyPatch(d, ops));

      const key = (start: number, end: number, base: number) => `${fmt(start)}..${fmt(end)} <${fmt(base)}>`;
      const expected = slots
        .filter((x) => !x.excluded)
        .map((x) => ({ ...(x.override ?? { start: x.base, end: x.base + x.dur }), base: x.base }))
        .filter((x) => overlaps(x.start, x.end, win))
        .map((x) => key(x.start, x.end, x.base))
        .sort();
      const actual = eventOccurrences(src, win)
        .map((x) => key(x.start, x.end, x.instance!.start))
        .sort();
      assert.deepEqual(actual, expected, `seed ${seed}\n${log.join('\n')}`);
      checked++;
    }
  }
  console.log(`series moves: ${moves.applied} applied (${moves.appliedDayMoves} to another day), ${moves.refused} refused`);
  assert.ok(checked > 1000, `checked ${checked} edits`);
  assert.ok(moves.appliedDayMoves > 200 && moves.refused > 50, JSON.stringify(moves));
});
