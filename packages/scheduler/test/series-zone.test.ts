// A series whose start keeps an original zone expands in that zone's wall clock, lasts the
// elapsed time between its start and end, and is shown in the display zone. Edits work in the series zone.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Store } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';
import { applyPatch, deleteOccurrence, editOccurrence, eventOccurrences, type EventFields, type EventSource, type EventWrite, type EventWriter, type Occurrence, type RecurrenceId } from '@flowact/scheduler';
import { isoDate, isoDateTime, isoLocalDateTime, keyField, type TimeFormat } from '@flowact/time';
import { eventTimes } from '../src/times.ts';
import { at, fmt } from './helpers.ts';

interface Rec {
  readonly id: string;
  readonly start: string;
  readonly end: string;
  readonly tz?: string;
  readonly rrule?: string;
  readonly exdate?: readonly WallTime[];
  readonly rid?: RecurrenceId;
}

const NY = 'America/New_York';
const LONDON = 'Europe/London';
/** Each zone the exdate and recurrenceId accessors were asked for, by record id. */
const asked: string[] = [];
const fields: EventFields<Rec> = {
  start: keyField('start', isoLocalDateTime, { zone: 'tz' }),
  end: keyField('end', isoLocalDateTime, { zone: 'tz' }),
  rrule: (r) => r.rrule,
  exdate: (r, zone) => (asked.push(`exdate ${r.id} ${zone}`), r.exdate),
  recurrenceId: (r, zone) => (r.rid && asked.push(`rid ${r.id} ${zone}`), r.rid),
};

function writer(): EventWriter<Rec> & { readonly zones: (string | undefined)[] } {
  const zones: (string | undefined)[] = [];
  let next = 0;
  return {
    zones,
    newId: () => `n${next++}`,
    write(r, f: EventWrite, zone) {
      zones.push(zone);
      const out: Record<string, unknown> = { ...r };
      for (const [k, v] of Object.entries({ id: f.id, rrule: f.rrule, exdate: f.exdate, rid: f.recurrenceId })) {
        if (v === null) delete out[k];
        else if (v !== undefined) out[k] = v;
      }
      return out as unknown as Rec;
    },
  };
}

const setup = (records: Rec[], zone: string) => {
  const store: Store<Rec> = createStore<Rec>({ getId: (r) => r.id, records });
  const source: EventSource<Rec> = { records: store, fields, zone };
  return { store, source };
};
const MARCH = { from: at('2026-03-01'), to: at('2026-04-01') };
const show = (os: readonly Occurrence[]) => os.map((o) => `${fmt(o.start)}..${fmt(o.end).slice(11)}`);
/** Moves to `start` (display wall), keeping the length the record shows, as the calendar's drag does. */
const moveTo = (source: EventSource<Rec>, w: EventWriter<Rec>, start: string) => (r: Rec) => {
  const t = eventTimes(source).read(r)!;
  return eventTimes(source).write(r, { start: at(start), end: (at(start) + t.end - t.start) as WallTime }, w);
};

test('a New York series shown in London keeps 09:00 New York across both DST changes', () => {
  // The US springs forward 03-08, the UK 03-29: London is 5 hours ahead, then 4, then 5 again.
  const { source } = setup([{ id: 's', start: '2026-03-01T09:00', end: '2026-03-01T10:00', tz: NY, rrule: 'FREQ=DAILY' }], LONDON);
  const byDay = new Map(eventOccurrences(source, MARCH).map((o) => [fmt(o.start).slice(0, 10), fmt(o.start).slice(11)]));
  assert.equal(byDay.get('2026-03-05'), '14:00');
  assert.equal(byDay.get('2026-03-10'), '13:00');
  assert.equal(byDay.get('2026-03-30'), '14:00');
  const tenth = eventOccurrences(source, MARCH).find((o) => fmt(o.start).startsWith('2026-03-10'))!;
  assert.equal(fmt(tenth.instance!.start), '2026-03-10 09:00', 'the instance keeps its series zone wall clock');
});

test('the window edges hold instances whose display day differs from their series day', () => {
  const { source } = setup([{ id: 's', start: '2026-03-01T22:00', end: '2026-03-01T23:00', tz: NY, rrule: 'FREQ=DAILY;COUNT=40' }], LONDON);
  const os = eventOccurrences(source, { from: at('2026-03-02'), to: at('2026-03-04') });
  assert.deepEqual(show(os), ['2026-03-02 03:00..04:00', '2026-03-03 03:00..04:00']);
});

test('each instance lasts the elapsed time of the series, and moving all keeps it', () => {
  // 2026-03-08 00:30-04:30 in New York spans the 02:00 gap: 4 wall hours, 3 elapsed.
  const { store, source } = setup([{ id: 's', start: '2026-03-08T00:30', end: '2026-03-08T04:30', tz: NY, rrule: 'FREQ=DAILY;COUNT=3' }], NY);
  assert.deepEqual(show(eventOccurrences(source, MARCH)), ['2026-03-08 00:30..04:30', '2026-03-09 00:30..03:30', '2026-03-10 00:30..03:30']);
  const w = writer();
  const second = eventOccurrences(source, MARCH)[1]!;
  const ops = editOccurrence(source, w, second, 'all', moveTo(source, w, '2026-03-09 01:00'));
  assert.ok(Array.isArray(ops));
  store.transact((d) => applyPatch(d, ops));
  assert.deepEqual(store.get('s'), { id: 's', start: '2026-03-08T01:00', end: '2026-03-08T05:00', tz: NY, rrule: 'FREQ=DAILY;COUNT=3' });
  assert.deepEqual(show(eventOccurrences(source, MARCH)), ['2026-03-08 01:00..05:00', '2026-03-09 01:00..04:00', '2026-03-10 01:00..04:00']);
});

test('following on a zoned series cuts with a UTC UNTIL that drops the instance at the gap end; a floating series keeps a local UNTIL', () => {
  const zoned = setup([{ id: 's', start: '2026-03-06T03:00', end: '2026-03-06T04:00', tz: NY, rrule: 'FREQ=DAILY;COUNT=5' }], NY);
  const gapEnd = eventOccurrences(zoned.source, MARCH)[2]!;
  assert.equal(fmt(gapEnd.start), '2026-03-08 03:00');
  const ops = deleteOccurrence(zoned.source, writer(), gapEnd, 'following');
  assert.ok(Array.isArray(ops));
  zoned.store.transact((d) => applyPatch(d, ops));
  assert.equal(zoned.store.get('s')!.rrule, 'FREQ=DAILY;UNTIL=20260308T065959Z');
  assert.deepEqual(show(eventOccurrences(zoned.source, MARCH)), ['2026-03-06 03:00..04:00', '2026-03-07 03:00..04:00']);
  const floating = setup([{ id: 's', start: '2026-03-06T03:00', end: '2026-03-06T04:00', rrule: 'FREQ=DAILY;COUNT=5' }], NY);
  const third = eventOccurrences(floating.source, MARCH)[2]!;
  const cut = deleteOccurrence(floating.source, writer(), third, 'following');
  assert.ok(Array.isArray(cut));
  floating.store.transact((d) => applyPatch(d, cut));
  assert.equal(floating.store.get('s')!.rrule, 'FREQ=DAILY;UNTIL=20260308T025959');
});

test('following on a series whose start has an offset but no zone name, as a VTIMEZONE-only TZID reads, cuts with a UTC UNTIL', () => {
  const instants: EventFields<Rec> = { ...fields, start: keyField('start', isoDateTime), end: keyField('end', isoDateTime) };
  const records = [{ id: 's', start: '2026-03-06T03:00-05:00', end: '2026-03-06T04:00-05:00', rrule: 'FREQ=DAILY;COUNT=5' }];
  for (const [zone, until] of [[NY, '20260308T065959Z'], ['UTC', '20260308T075959Z'], [undefined, undefined]] as const) {
    const store: Store<Rec> = createStore<Rec>({ getId: (r) => r.id, records });
    const source: EventSource<Rec> = { records: store, fields: instants, ...(zone && { zone }) };
    const ops = deleteOccurrence(source, writer(), eventOccurrences(source, MARCH)[2]!, 'following');
    assert.ok(Array.isArray(ops));
    store.transact((d) => applyPatch(d, ops));
    assert.equal(eventOccurrences(source, MARCH).length, 2);
    const second = eventOccurrences(source, MARCH)[1]!;
    const split = () => editOccurrence(source, writer(), second, 'following', moveTo(source, writer(), fmt(second.start + 3_600_000)));
    if (!until) {
      // In the runtime's zone, which may move the instances over a DST gap; the UTC UNTIL must still compare.
      assert.doesNotThrow(split, 'a later split without a source zone');
      continue;
    }
    assert.equal(store.get('s')!.rrule, `FREQ=DAILY;UNTIL=${until}`, `display zone ${zone}`);
    assert.ok(Array.isArray(split()), `a later split in ${zone}`);
  }
});

test('this: the exception keeps its RECURRENCE-ID in the series zone, and accessors and the writer get that zone', () => {
  const { store, source } = setup([{ id: 's', start: '2026-03-01T09:00', end: '2026-03-01T10:00', tz: NY, rrule: 'FREQ=DAILY;COUNT=12' }], LONDON);
  const w = writer();
  const tenth = eventOccurrences(source, MARCH)[9]!;
  asked.length = 0;
  const ops = editOccurrence(source, w, tenth, 'this', moveTo(source, w, '2026-03-10 15:00'));
  assert.ok(Array.isArray(ops));
  store.transact((d) => applyPatch(d, ops));
  assert.deepEqual(store.get('n0'), { id: 'n0', start: '2026-03-10T11:00', end: '2026-03-10T12:00', tz: NY, rid: { series: 's', start: at('2026-03-10 09:00') } });
  assert.ok(w.zones.includes(NY), 'the writer gets the series zone');
  assert.ok(asked.includes(`exdate s ${NY}`));
  asked.length = 0;
  const shown = eventOccurrences(source, MARCH).filter((o) => fmt(o.start).startsWith('2026-03-10'));
  assert.deepEqual(shown.map((o) => [String(o.id), fmt(o.start)]), [['n0', '2026-03-10 15:00']]);
  assert.ok(asked.includes(`rid n0 ${NY}`));
  // Deleting one instance writes its EXDATE as the series zone wall clock.
  const fifth = eventOccurrences(source, MARCH)[4]!;
  store.transact((d) => applyPatch(d, deleteOccurrence(source, writer(), fifth, 'this')));
  assert.deepEqual(store.get('s')!.exdate, [at('2026-03-05 09:00')]);
  assert.equal(eventOccurrences(source, MARCH).length, 11);
});

test('an exception kept in another zone than its series replaces the instance at the same instant', () => {
  const { source } = setup(
    [
      { id: 's', start: '2026-03-01T09:00', end: '2026-03-01T10:00', tz: NY, rrule: 'FREQ=DAILY;COUNT=3' },
      // 2026-03-02 09:00 New York is 23:00 Tokyo; the exception shows at 16:00 London (2026-03-03 01:00 Tokyo).
      { id: 'x', start: '2026-03-03T01:00', end: '2026-03-03T02:00', tz: 'Asia/Tokyo', rid: { series: 's', start: at('2026-03-02 23:00') } },
    ],
    LONDON,
  );
  assert.deepEqual(eventOccurrences(source, MARCH).map((o) => `${String(o.id)} ${fmt(o.start)}`), ['s 2026-03-01 14:00', 'x 2026-03-02 16:00', 's 2026-03-03 14:00']);
});

test('an all-day series has no series zone: exceptions match by date whatever zone each record keeps', () => {
  // A consumer zone column fills `tz` on every record, and one format reads both dates and wall clocks, so the field
  // reports a zone for a date too. Dates never convert between zones.
  const either: TimeFormat<string> = {
    recordZone: true,
    parse: (raw, zone, recordZone) => isoDate.parse(raw, zone) ?? isoLocalDateTime.parse(raw, zone, recordZone),
    format: (value, zone, prev, recordZone) => (value.dateOnly ? isoDate.format(value, zone, prev) : isoLocalDateTime.format(value, zone, prev, recordZone)),
  };
  const dated: EventFields<Rec> = { ...fields, start: keyField('start', either, { zone: 'tz' }), end: keyField('end', either, { zone: 'tz' }) };
  const make = (exceptionTz: string | undefined) => {
    const store: Store<Rec> = createStore<Rec>({
      getId: (r) => r.id,
      records: [
        { id: 's', start: '2026-03-01', end: '2026-03-01', tz: LONDON, rrule: 'FREQ=DAILY;COUNT=5' },
        { id: 'x', start: '2026-03-04', end: '2026-03-04', ...(exceptionTz && { tz: exceptionTz }), rid: { series: 's', start: at('2026-03-03') } },
      ],
    });
    return { store, source: { records: store, fields: dated, zone: NY } as EventSource<Rec> };
  };
  for (const tz of [LONDON, undefined]) {
    const { store, source } = make(tz);
    const ids = (os: readonly Occurrence[]) => os.map((o) => `${String(o.id)} ${fmt(o.start).slice(0, 10)}`);
    assert.deepEqual(ids(eventOccurrences(source, MARCH)), ['s 2026-03-01', 's 2026-03-02', 'x 2026-03-04', 's 2026-03-04', 's 2026-03-05'], `exception tz ${tz}`);
    const x = eventOccurrences(source, MARCH).find((o) => o.id === 'x')!;
    store.transact((d) => applyPatch(d, deleteOccurrence(source, writer(), x, 'this')));
    assert.equal(store.get('x'), undefined, `deleting the exception removes its record (tz ${tz})`);
    assert.deepEqual(store.get('s')!.exdate, [at('2026-03-03')]);
  }
});
