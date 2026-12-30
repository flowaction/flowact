// Time columns read through @flowact/time fields: the date filter compares a timed value by its date in the
// display zone, and sorting orders by instant, date-only values by day.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deriveRows } from '@flowact/data';
import { epochMs, isoDate, isoDateTime, isoLocalDateTime, keyDuration, keyField, seconds, workUnits } from '@flowact/time';
import { localText, normalizeState, queryOf, resolveColumn, type ColumnDef, type ColumnState } from '../src/columns.ts';

interface Rec {
  readonly id: number;
  readonly at: string | null;
  readonly due?: string;
}

const ZONE = 'America/New_York';
const records: Rec[] = [
  { id: 0, at: '2026-03-08T03:00:00.000+0000', due: '2026-03-09' },
  { id: 1, at: '2026-03-07T03:00:00.000+0000', due: '2026-03-07' },
  { id: 2, at: '2026-03-07T10:00:00.000+0900' },
  { id: 3, at: null, due: '2026-03-08' },
  { id: 4, at: '2026-03-06T21:30:00.000-0500', due: '2026-03-07' },
];
const defs: ColumnDef<Rec>[] = [
  { id: 'at', header: 'At', time: keyField<Rec>('at', isoDateTime) },
  { id: 'due', header: 'Due', time: keyField<Rec>('due', isoDate) },
];
const source = { ids: () => records.map((r) => r.id), get: (id: string | number) => records[Number(id)] };
const ids = (state: Partial<ColumnState>): number[] =>
  deriveRows(source, queryOf(defs, { ...normalizeState(defs), ...state }, {}, ZONE)).rows.map((r) => (r.kind === 'record' ? Number(r.id) : -1));

test('the date filter compares a timed value by its date in the display zone', () => {
  // In New York: 0 is 2026-03-07 22:00, 1 is 2026-03-06 22:00, 2 is 2026-03-06 20:00, 4 is 2026-03-06 21:30.
  assert.deepEqual(ids({ filters: { at: { kind: 'date', from: '2026-03-07', to: '2026-03-07' } } }), [0]);
  assert.deepEqual(ids({ filters: { at: { kind: 'date', to: '2026-03-06' } } }), [1, 2, 4]);
  assert.deepEqual(ids({ filters: { due: { kind: 'date', from: '2026-03-08' } } }), [0, 3]);
});

test('sorting a time column orders by instant, and date-only values by day', () => {
  // Instants: 2 is 01:00Z on 03-07, 4 is 02:30Z, 1 is 03:00Z, 0 is a day later. Empty values sort as the data layer puts nulls.
  const at = ids({ sort: [{ col: 'at', dir: 'asc' }] });
  assert.deepEqual(at.filter((id) => id !== 3), [2, 4, 1, 0]);
  const due = ids({ sort: [{ col: 'due', dir: 'desc' }, { col: 'at', dir: 'asc' }] });
  assert.deepEqual(due.filter((id) => id !== 2), [0, 3, 4, 1]);
});

test('a time column aggregates its times: min and max by wall time, count of non-empty values; sum is refused', () => {
  const aggDefs: ColumnDef<Rec>[] = [
    { id: 'first', header: 'First', time: keyField<Rec>('at', isoDateTime), aggregate: 'min' },
    { id: 'last', header: 'Last', time: keyField<Rec>('due', isoDate), aggregate: 'max' },
    { id: 'n', header: 'N', time: keyField<Rec>('at', isoDateTime), aggregate: 'count' },
  ];
  const totals = deriveRows(source, queryOf(aggDefs, normalizeState(aggDefs), {}, ZONE)).totals;
  // Record 2 is the first instant, 2026-03-06 20:00 in New York; the last due date is 2026-03-09.
  assert.equal(totals.first, Date.UTC(2026, 2, 6, 20));
  assert.equal(totals.last, Date.UTC(2026, 2, 9));
  assert.equal(totals.n, 4);
  assert.throws(() => queryOf([{ id: 'at', header: 'At', time: keyField<Rec>('at', isoDateTime), aggregate: 'sum' }], normalizeState(defs), {}, ZONE), /min, max or count/);
});

const at = (zone: string) => resolveColumn<Rec>(defs[0] as ColumnDef<Rec>, zone);
const edit = (zone: string, raw: string, text: string): string | null => at(zone).set!({ id: 0, at: raw }, text).at;

test('an edit keeps the sub-second digits the cell does not show', () => {
  assert.equal(at('Asia/Seoul').value({ id: 0, at: '2026-03-07T10:00:30.123+0900' }), '2026-03-07T10:00:30');
  assert.equal(edit('Asia/Seoul', '2026-03-07T10:00:30.123+0900', '2026-03-07T10:05:30'), '2026-03-07T10:05:30.123+0900');
  assert.equal(edit('Asia/Seoul', '2026-03-07T10:00:30.123456+09:00', '2026-03-08T10:00:31'), '2026-03-08T10:00:31.123456+09:00');
  const rec = { id: 0, at: '2026-03-07T10:00:30.123+0900' };
  assert.equal(at('Asia/Seoul').set!(rec, '2026-03-07T10:00:30'), rec, 'committing the shown value writes nothing');
});

test('an edit in the fall-back hour keeps the original offset while the new wall time is still ambiguous', () => {
  // 2026-11-01 01:00 to 02:00 occurs twice in New York: first at -04:00, then at -05:00.
  assert.equal(edit(ZONE, '2026-11-01T01:30:00-05:00', '2026-11-01T01:45:00'), '2026-11-01T01:45:00-05:00');
  assert.equal(edit(ZONE, '2026-11-01T01:30:00-04:00', '2026-11-01T01:45:00'), '2026-11-01T01:45:00-04:00');
  assert.equal(edit(ZONE, '2026-11-01T01:30:00-05:00', '2026-11-01T02:30:00'), '2026-11-01T02:30:00-05:00', 'past the hour, the zone offset');
  assert.equal(edit(ZONE, '2026-11-01T01:30:00-05:00', '2026-11-02T01:30:00'), '2026-11-02T01:30:00-05:00');
  const ms = resolveColumn<{ readonly t: number }>({ id: 't', header: 'T', time: keyField('t', epochMs) }, ZONE);
  assert.equal(ms.set!({ t: Date.parse('2026-11-01T01:30:00-05:00') }, '2026-11-01T01:45:00').t, Date.parse('2026-11-01T01:45:00-05:00'), 'epoch ms too');
});

test('sorting the fall-back hour orders the two instants that share a wall time by instant', () => {
  const hour = ['2026-11-01T01:30:00-05:00', '2026-11-01T01:15:00-05:00', '2026-11-01T01:45:00-04:00', '2026-11-01T01:30:00-04:00'].map((t, id) => ({ id, at: t }));
  const src = { ids: () => hour.map((r) => r.id), get: (id: string | number) => hour[Number(id)] };
  const sorted = (dir: 'asc' | 'desc') =>
    deriveRows(src, queryOf(defs, { ...normalizeState(defs), sort: [{ col: 'at', dir }] }, {}, ZONE)).rows.map((r) => (r.kind === 'record' ? Number(r.id) : -1));
  assert.deepEqual(sorted('asc'), [3, 2, 1, 0]);
  assert.deepEqual(sorted('desc'), [0, 1, 2, 3]);
});

test('a duration column holds minutes, shows them in its basis units, and pastes them back', () => {
  const units = { hoursPerDay: 8, daysPerWeek: 5 };
  const est = resolveColumn<{ e: string | null }>({ id: 'e', header: 'E', duration: keyDuration('e', workUnits(units), 'work'), workDay: units, aggregate: 'sum' }, ZONE);
  const spent = resolveColumn<{ s: number }>({ id: 's', header: 'S', duration: keyDuration('s', seconds, 'elapsed') }, ZONE);
  assert.deepEqual([est.type, est.value({ e: '1d 4h' }), est.format?.(720, { e: null }), est.agg?.show(2400)], ['number', 720, '1d 4h', '1w']);
  assert.deepEqual([spent.value({ s: 5400 }), spent.format?.(1590, { s: 0 }), spent.parse?.('26h 30m', { s: 0 })], [90, '26h 30m', 1590]);
  assert.ok(spent.parse?.('1d', { s: 0 }) instanceof Error, 'a day of clock time is not a length');
  assert.deepEqual(est.set?.({ e: '1.5h' }, 90), { e: '1.5h' }, 'the same length keeps its text');
  assert.throws(() => resolveColumn({ id: 'e', header: 'E', duration: keyDuration('e', workUnits(units), 'work') }, ZONE), /needs workDay/);
});

test('a duration column shows the time editor table letters on screen; copy, paste and the record keep the English letters', () => {
  const units = { hoursPerDay: 8, daysPerWeek: 5 };
  const WORDS = { w: 'wk', d: 'day', h: 'hr', m: 'min' };
  const def: ColumnDef<{ e: string | null }> = { id: 'e', header: 'E', duration: keyDuration('e', workUnits(units), 'work'), workDay: units, aggregate: 'sum' };
  const est = resolveColumn(def, ZONE, undefined, undefined, WORDS);
  assert.deepEqual([est.screen?.(720), est.format?.(720, { e: null }), est.agg?.screen?.(2400), est.agg?.show(2400)], ['1day 4hr', '1d 4h', '1wk', '1w']);
  const typed = est.parse?.('1day 4hr', { e: '2d' });
  assert.equal(typed, 720);
  assert.deepEqual(est.set?.({ e: '2d' }, typed!), { e: '1d 4h' }, 'the record keeps its English work units');
  assert.equal(resolveColumn(def, ZONE).screen, undefined, 'no table, no screen text: the cells show format');
  assert.equal(resolveColumn({ ...def, format: () => 'x' }, ZONE, undefined, undefined, WORDS).screen, undefined, 'a column format wins');
});

test('a time column tells a floating wall clock from an instant and a record-zone wall clock', () => {
  type Row = { readonly at: string | null; readonly zone?: string };
  const local = resolveColumn<Row>({ id: 'at', header: 'At', time: keyField<Row>('at', isoLocalDateTime, { zone: 'zone' }) }, ZONE);
  const instant = resolveColumn<Row>({ id: 'at', header: 'At', time: keyField<Row>('at', isoDateTime) }, ZONE);
  const day = resolveColumn<Row>({ id: 'at', header: 'At', time: keyField<Row>('at', isoDate) }, ZONE);
  assert.equal(local.floating?.({ at: '2026-03-10T09:00' }), true);
  assert.equal(local.floating?.({ at: '2026-03-10T09:00', zone: 'Europe/London' }), false);
  assert.equal(local.floating?.({ at: null }), true, 'an empty cell of a floating column is floating');
  assert.equal(local.floating?.({ at: null, zone: 'Europe/London' }), false);
  assert.equal(instant.floating?.({ at: '2026-03-10T09:00:00Z' }), false);
  assert.equal(day.floating?.({ at: '2026-03-10' }), false);
});

test('with a locale, date, time, and number cells and aggregates show Intl text; the copy text and stored values do not change', () => {
  const day = { year: 'numeric', month: '2-digit', day: '2-digit' } as const;
  const time = { ...day, hour: '2-digit', minute: '2-digit', second: '2-digit' } as const;
  const sets = [{ locale: 'de-DE' }, { locale: 'en-US', hourCycle: 'h23' }, { locale: 'en-US', hourCycle: 'h12' }, { locale: 'fa-IR', calendarSystem: 'persian' }, { locale: 'ja-JP', calendarSystem: 'japanese' }] as const;
  const r = records[0] as Rec;
  for (const o of sets) {
    const why = JSON.stringify(o);
    const intl = (fields: Intl.DateTimeFormatOptions, wall: number): string =>
      new Intl.DateTimeFormat(o.locale, { ...fields, timeZone: 'UTC', ...('hourCycle' in o && { hourCycle: o.hourCycle }), ...('calendarSystem' in o && { calendar: o.calendarSystem }) }).format(wall);
    const nf = new Intl.NumberFormat(o.locale);
    const loc = localText(o);
    const timed = resolveColumn<Rec>({ ...(defs[0] as ColumnDef<Rec>), aggregate: 'count' }, ZONE, undefined, loc);
    const dated = resolveColumn<Rec>({ ...(defs[1] as ColumnDef<Rec>), aggregate: 'min' }, ZONE, undefined, loc);
    // 2026-03-08T03:00Z is 2026-03-07 22:00:00 in New York.
    assert.equal(timed.screen?.(timed.value(r)), intl(time, Date.UTC(2026, 2, 7, 22)), `${why}: timed cell`);
    assert.equal(dated.screen?.(dated.value(r)), intl(day, Date.UTC(2026, 2, 9)), `${why}: date-only cell`);
    assert.equal(dated.agg?.screen?.(Date.UTC(2026, 2, 7)), intl(day, Date.UTC(2026, 2, 7)), `${why}: min`);
    assert.equal(timed.agg?.screen?.(1234), nf.format(1234), `${why}: count`);
    const num = resolveColumn<Rec>({ id: 'n', header: 'N', value: (x) => x.id * 1234.5, type: 'number', aggregate: 'avg' }, ZONE, undefined, loc);
    assert.equal(num.screen?.(1234.5), nf.format(1234.5), `${why}: number cell`);
    assert.equal(num.agg?.screen?.(2 / 3), nf.format(0.67), `${why}: average to two decimals`);
    const iso = resolveColumn<Rec>({ id: 'd', header: 'D', value: (x) => x.due ?? null, type: 'date' }, ZONE, undefined, loc);
    assert.equal(iso.screen?.('2026-03-09'), intl(day, Date.UTC(2026, 2, 9)), `${why}: ISO date value`);
    assert.equal(iso.screen?.('soon'), 'soon', `${why}: text that is not a date stays`);
    assert.equal(timed.format?.(timed.value(r), r), '2026-03-07 22:00:00', `${why}: copy text stays ISO`);
    assert.equal(timed.set?.(r, timed.parse?.('2026-03-07 22:00:00', r) as string), r, `${why}: pasting the copy text back stores nothing`);
  }
  assert.equal(resolveColumn<Rec>(defs[0] as ColumnDef<Rec>, ZONE).screen, undefined, 'no locale, ISO cells');
  const de = localText({ locale: 'de-DE' });
  assert.equal(resolveColumn<Rec>({ ...(defs[0] as ColumnDef<Rec>), format: () => 'own' }, ZONE, undefined, de).screen, undefined, 'a column format wins over the locale');
  assert.equal(resolveColumn<Rec>({ id: 'n', header: 'N', value: (x) => x.id }, ZONE, undefined, de).screen, undefined, 'a text column keeps its numbers as they are');
});

test('dateFormat shows a month name and weekday; locale, hourCycle and calendarSystem changes leave the saved diff equal', () => {
  const dateFormat = { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' } as const;
  const { hour: _h, minute: _m, ...dateOnly } = dateFormat;
  const timedDef: ColumnDef<Rec> = { ...(defs[0] as ColumnDef<Rec>), dateFormat, aggregate: 'max' };
  const dueDef: ColumnDef<Rec> = { ...(defs[1] as ColumnDef<Rec>), dateFormat, aggregate: 'min' };
  const r = records[0] as Rec;
  const edits = (loc?: ReturnType<typeof localText>) => {
    const timed = resolveColumn<Rec>(timedDef, ZONE, undefined, loc);
    const due = resolveColumn<Rec>(dueDef, ZONE, undefined, loc);
    // Paste each cell's copy text back, then type a new time and date: what the record stores.
    const copy = [timed.format?.(timed.value(r), r), due.format?.(due.value(r), r)];
    const back = due.set?.(timed.set?.(r, timed.parse?.(copy[0] as string, r) as string) as Rec, due.parse?.(copy[1] as string, r) as string);
    const typed = due.set?.(timed.set?.(r, timed.parse?.('2026-03-10 09:30:00', r) as string) as Rec, due.parse?.('2026-03-11', r) as string);
    return { timed, due, saved: { copy, values: [timed.value(r), due.value(r)], back, typed } };
  };
  const plain = edits();
  assert.equal(plain.saved.back, r, 'pasting the copy text back stores nothing');
  // No grid locale: the column format still shows in the runtime locale.
  assert.equal(plain.timed.screen?.(plain.timed.value(r)), new Intl.DateTimeFormat(undefined, { ...dateFormat, timeZone: 'UTC' }).format(Date.UTC(2026, 2, 7, 22)));
  const en = edits(localText({ locale: 'en-US', hourCycle: 'h12' }));
  const enText = en.timed.screen?.(en.timed.value(r)) ?? '';
  assert.match(enText, /Sat/);
  assert.match(enText, /March 7, 2026/);
  assert.match(enText, /10:00\sPM/);
  assert.doesNotMatch(en.due.screen?.(en.due.value(r)) ?? '', /\d:\d/, 'a date-only value leaves the time out');
  const sets = [{ locale: 'de-DE' }, { locale: 'en-US', hourCycle: 'h23' }, { locale: 'fa-IR', calendarSystem: 'persian' }, { locale: 'ja-JP', calendarSystem: 'japanese', hourCycle: 'h11' }] as const;
  for (const o of sets) {
    const why = JSON.stringify(o);
    const intl = (fields: Intl.DateTimeFormatOptions, wall: number): string =>
      new Intl.DateTimeFormat(o.locale, { ...fields, timeZone: 'UTC', ...('hourCycle' in o && { hourCycle: o.hourCycle }), ...('calendarSystem' in o && { calendar: o.calendarSystem }) }).format(wall);
    const got = edits(localText(o));
    assert.equal(got.timed.screen?.(got.timed.value(r)), intl(dateFormat, Date.UTC(2026, 2, 7, 22)), `${why}: timed cell`);
    assert.equal(got.due.screen?.(got.due.value(r)), intl(dateOnly, Date.UTC(2026, 2, 9)), `${why}: date-only cell`);
    assert.equal(got.timed.agg?.screen?.(Date.UTC(2026, 2, 7, 22)), intl(dateFormat, Date.UTC(2026, 2, 7, 22)), `${why}: max`);
    assert.equal(got.due.agg?.screen?.(Date.UTC(2026, 2, 9)), intl(dateOnly, Date.UTC(2026, 2, 9)), `${why}: min`);
    assert.deepEqual(got.saved, plain.saved, `${why}: copy text, values and stored records`);
  }
  const de = localText({ locale: 'de-DE' });
  const styled = resolveColumn<Rec>({ ...(defs[1] as ColumnDef<Rec>), dateFormat: { dateStyle: 'full', timeStyle: 'short' } }, ZONE, undefined, de);
  assert.equal(styled.screen?.('2026-03-09'), new Intl.DateTimeFormat('de-DE', { dateStyle: 'full', timeZone: 'UTC' }).format(Date.UTC(2026, 2, 9)), 'a date-only value drops timeStyle');
  const iso = resolveColumn<Rec>({ id: 'd', header: 'D', value: (x) => x.due ?? null, type: 'date', dateFormat }, ZONE, undefined, de);
  assert.equal(iso.screen?.('2026-03-09'), new Intl.DateTimeFormat('de-DE', { ...dateOnly, timeZone: 'UTC' }).format(Date.UTC(2026, 2, 9)), 'a type date column takes it too');
  assert.equal(resolveColumn<Rec>({ ...timedDef, format: () => 'own' }, ZONE, undefined, de).screen, undefined, 'a column format wins');
});
