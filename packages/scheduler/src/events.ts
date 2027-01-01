import type { FieldOf, Id, RecordField, RowSource } from '@flowact/data';
import { occurrences as expand, parseRule, toInstant, toWall, type Instant, type Rule, type WallRange, type WallTime } from '@flowact/recurrence';
import type { Predecessor } from '@flowact/scheduling';
import type { TimeField } from '@flowact/time';
import { eventTimes, localZone, originalZone, type Times } from './times.ts';

const DAY = 86_400_000;
const MINUTE = 60_000;

/**
 * RFC 5545 RECURRENCE-ID: which instance of which series a record stands for. An exception record
 * carries it and replaces that instance; `start` is the instance's original start, not its current one,
 * as a wall clock in the series zone (see `EventSource.zone`).
 */
export interface RecurrenceId {
  readonly series: Id;
  readonly start: WallTime;
}

/** An event time: a function that returns its wall time, or a `TimeField` read and written in the source's `zone`. */
export type EventTime<R> = ((record: R) => WallTime) | TimeField<R>;

/**
 * How to read the scheduler's fields from the user's record. With `TimeField` times, a record with only one readable
 * time is a one-day event on that date when the value is date-only, or a zero-length event at that time; a record with
 * neither is not on the calendar.
 */
export interface EventFields<R> {
  /** A `TimeField` start that reads a date-only value makes an all-day event from that day's 00:00; `allDay` is then not read. */
  readonly start: EventTime<R>;
  /** Exclusive. A date-only `TimeField` end is inclusive, so the event ends at the next day's 00:00, unless `endInclusive` is false. */
  readonly end: EventTime<R>;
  /** False when a date-only `end` names the day after the event, as an iCalendar DTEND does. Default true. */
  readonly endInclusive?: boolean;
  /** Read only when `start` is a function. */
  allDay?(record: R): boolean;
  /** An RRULE string makes the record a recurring series starting at `start`. */
  rrule?(record: R): string | undefined;
  /** Original starts of the series' instances that are deleted (EXDATE), as wall clocks in `zone`, the series zone. */
  exdate?(record: R, zone: string): readonly WallTime[] | undefined;
  /**
   * Extra instance starts of the series (RDATE), as wall clocks in `zone`, the series zone. With or without `rrule`, a
   * record that has any is a series: its start, the rule's instances and these, less `exdate`. A series that has any
   * refuses `following` edits and deletes after its start (see `editOccurrence`, `deleteOccurrence`).
   */
  rdate?(record: R, zone: string): readonly WallTime[] | undefined;
  /**
   * The exclusive end of the instance of series `record` that starts at `start`, both wall clocks in `zone`, the series
   * zone, when that instance has its own length: an iCalendar DURATION in nominal days, or an RDATE PERIOD. Undefined
   * when it lasts as the series does (see `EventSource.zone`).
   */
  instanceEnd?(record: R, start: WallTime, zone: string): WallTime | undefined;
  /**
   * Set on an exception record that overrides one instance of a series. `start` is a wall clock in `zone`, this
   * record's series zone (its start's original zone, else the display zone); one in another zone than its series' is
   * moved to the series' wall clock through the instant.
   */
  recurrenceId?(record: R, zone: string): RecurrenceId | undefined;
  /**
   * Read only on a record `recurrenceId` makes an override. True when the override removes its instance (an iCalendar
   * STATUS:CANCELLED override): the instance leaves the series and nothing is drawn for it. An `all` or `following` edit
   * that drops the override writes its original start as an EXDATE instead.
   */
  instanceRemoved?(record: R): boolean;
  /**
   * Travel or setup time held before the event, in minutes, rounded; none when it is not finite or not above zero. It
   * is elapsed time, so a buffer over a DST change keeps its length and not its wall clock. The event's own `start` and
   * `end` do not move: `Occurrence.heldFrom` and `heldTo` give the span it holds. An all-day event has none, and every
   * instance of a series takes the series' value, an exception record its own.
   */
  bufferBefore?(record: R): number | undefined;
  /** Travel or clean-up time held after the event, in minutes, as `bufferBefore`. */
  bufferAfter?(record: R): number | undefined;
  /**
   * The events this one waits for, as the Gantt's `predecessors`, drawn by the scheduler's `links` option: a key or a
   * `RecordField` to let the user make and delete links, a function to draw them only. They belong to the record, so a
   * series has one set for all its instances, drawn at the earliest one on screen, and an exception record its own.
   */
  readonly predecessors?: FieldOf<R, readonly Predecessor[] | undefined> | RecordField<R, readonly Predecessor[]> | ((record: R) => readonly Predecessor[] | undefined);
}

export interface EventSource<R> {
  readonly records: RowSource<R>;
  readonly fields: EventFields<R>;
  /**
   * IANA zone that `TimeField` times are shown, edited and written in, and that a UTC UNTIL is compared in. Default: the
   * runtime's zone. A date-only value keeps its date in every zone. A series expands in the wall clock of its series
   * zone: its start's original zone (`TimeField.zone`) where it has one, else this zone. With an original zone each
   * instance lasts the elapsed time between the series' start and end and is shown here, so it keeps that zone's time
   * of day across DST changes either zone has.
   */
  readonly zone?: string;
}

/**
 * One event on the calendar. `id` is the record that produces it: the series for a generated instance,
 * the exception record for an overridden one. `instance` is present exactly when the occurrence belongs
 * to a recurring series.
 */
export interface Occurrence {
  readonly id: Id;
  readonly start: WallTime;
  readonly end: WallTime;
  readonly allDay: boolean;
  readonly instance?: RecurrenceId;
  /** Present when the record has only this time. Moving the event writes only that field; it has no length to resize. */
  readonly single?: 'start' | 'end';
  /** Start of the span the event holds, when `EventFields.bufferBefore` gives it one; earlier than `start`. */
  readonly heldFrom?: WallTime;
  /** Exclusive end of the span the event holds, when `EventFields.bufferAfter` gives it one; later than `end`. */
  readonly heldTo?: WallTime;
}

/** The half-open span `o` holds: its own time widened by its buffers. */
export const heldSpan = (o: Occurrence): readonly [start: WallTime, end: WallTime] => [o.heldFrom ?? o.start, o.heldTo ?? o.end];

/** `n` as whole buffer minutes: 0 unless it is a finite number that rounds above zero. */
const bufferMinutes = (n: number | undefined): number => {
  const m = typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : 0;
  return m > 0 ? m : 0;
};

/** The minutes `record` holds before and after itself, rounded. An all-day event holds none. */
export function eventBuffers<R>(fields: EventFields<R>, record: R, allDay: boolean): readonly [before: number, after: number] {
  if (allDay) return NO_BUFFER;
  return [bufferMinutes(fields.bufferBefore?.(record)), bufferMinutes(fields.bufferAfter?.(record))];
}

/**
 * The span an event of `record` from `start` to `end` holds: its buffers added as elapsed time, so one across a DST
 * change keeps its length and not its wall clock. The event's own times on the side that has no buffer.
 */
export function heldAround<R>(fields: EventFields<R>, record: R, start: WallTime, end: WallTime, allDay: boolean, zone: string): readonly [start: WallTime, end: WallTime] {
  const [before, after] = eventBuffers(fields, record, allDay);
  return [
    before ? toWall((toInstant(start, zone) - before * MINUTE) as Instant, zone) : start,
    after ? toWall((toInstant(end, zone) + after * MINUTE) as Instant, zone) : end,
  ];
}

const overlaps = (start: number, end: number, w: WallRange) => start < w.to && (end > w.from || (start === end && start >= w.from));

/** Whether `o` itself falls in `window`, rather than only the time it holds around itself. */
export const inWindow = (o: Occurrence, window: WallRange): boolean => overlaps(o.start, o.end, window);

/** Start ascending, then longer first, so callers that lay out in order place long events first. */
export const byStart = (a: Occurrence, b: Occurrence) => a.start - b.start || b.end - a.end;

const NO_BUFFER: readonly [number, number] = [0, 0];

const rules = new Map<string, Rule>();
function rule(text: string): Rule {
  let r = rules.get(text);
  if (!r) {
    r = parseRule(text);
    // Limit: unbounded parse cache keyed by RRULE text; an LRU if a store churns through distinct rules.
    rules.set(text, r);
  }
  return r;
}

/**
 * Every occurrence that intersects the half-open `window`, sorted by `byStart`. Series (RRULE, RDATE) expand through
 * `@flowact/recurrence`; an EXDATE removes an instance and an exception record (RECURRENCE-ID)
 * replaces one, wherever the exception has moved to, or removes it (`EventFields.instanceRemoved`). An instance ends where `EventFields.instanceEnd` says, else
 * the series length after its start.
 *
 * `held` takes the window against the span each event holds (`EventFields.bufferBefore`), so an event whose buffer
 * alone reaches into `window` is listed too; the caller tells them apart by `heldFrom` and `heldTo`. Off by default.
 */
export function eventOccurrences<R>(source: EventSource<R>, window: WallRange, options?: { readonly held?: boolean }): Occurrence[] {
  const { records, fields: f } = source;
  const times = eventTimes(source);
  const zone = source.zone ?? localZone();
  const byHeld = options?.held === true;
  const buffered = f.bufferBefore !== undefined || f.bufferAfter !== undefined;
  /** The buffer minutes of `r`; none when no field gives one, so an unbuffered source reads nothing. */
  const buffers = (r: R, allDay: boolean): readonly [number, number] => (buffered ? eventBuffers(f, r, allDay) : NO_BUFFER);
  /** The `heldFrom` and `heldTo` keys of an occurrence from `start` to `end`, each only where a buffer moves it. */
  const held = ([before, after]: readonly [number, number], start: WallTime, end: WallTime): Pick<Occurrence, 'heldFrom' | 'heldTo'> => ({
    ...(before > 0 && { heldFrom: toWall((toInstant(start, zone) - before * MINUTE) as Instant, zone) }),
    ...(after > 0 && { heldTo: toWall((toInstant(end, zone) + after * MINUTE) as Instant, zone) }),
  });
  /** Whether the occurrence belongs in the window: by the span it holds under `held`, else by its own time. */
  const inWindow = (o: Occurrence): boolean => (byHeld ? overlaps(...heldSpan(o), window) : overlaps(o.start, o.end, window));
  const out: Occurrence[] = [];
  // RECURRENCE-ID starts per series, as wall clocks in the series zone.
  const replaced = new Map<Id, Set<number>>();
  const series: [Id, R, string | undefined, Pick<Occurrence, 'allDay' | 'single'>, Times][] = [];
  // An all-day series has no zone: its RECURRENCE-IDs are dates and are not converted.
  const seriesZone = (id: Id): string | undefined => {
    const s = records.get(id) as R | undefined;
    if (s === undefined || times.read(s)?.allDay) return undefined;
    return originalZone(f, s) ?? zone;
  };
  for (const id of records.ids()) {
    const r = records.get(id) as R;
    const own = originalZone(f, r) ?? zone;
    let rid = f.recurrenceId?.(r, own);
    if (rid) {
      const sz = seriesZone(rid.series);
      if (sz !== undefined && sz !== own) rid = { series: rid.series, start: toWall(toInstant(rid.start, own), sz) };
      let set = replaced.get(rid.series);
      if (!set) replaced.set(rid.series, (set = new Set()));
      set.add(rid.start);
      if (f.instanceRemoved?.(r)) continue;
    }
    const t = times.read(r);
    if (!t) continue;
    const { start, end, allDay, single } = t;
    const kind = single ? { allDay, single } : { allDay };
    const text = rid ? undefined : f.rrule?.(r);
    if (text || (!rid && f.rdate?.(r, own)?.length)) {
      series.push([id, r, text, kind, t]);
      continue;
    }
    const o: Occurrence = { id, start, end, ...kind, ...(rid && { instance: rid }), ...held(buffers(r, allDay), start, end) };
    if (inWindow(o)) out.push(o);
  }
  for (const [id, r, text, kind, shown] of series) {
    const sz = kind.allDay ? undefined : originalZone(f, r);
    const z = sz ?? zone;
    const t = sz === undefined ? shown : eventTimes(source, sz).read(r);
    if (!t) continue;
    const length = seriesLength(t, sz);
    const skip = replaced.get(id);
    const exdate = f.exdate?.(r, z);
    const rdate = f.rdate?.(r, z);
    const own = (s: WallTime) => f.instanceEnd?.(r, s, z);
    // An RDATE PERIOD may outlast the series length, so the walk starts early enough to reach one.
    let reach = length;
    for (const x of rdate ?? []) reach = Math.max(reach, (own(x) ?? x) - x);
    const buffer = buffers(r, kind.allDay);
    // Under `held` an instance's buffers reach past it on both sides, so the walk covers them too.
    if (byHeld) reach += buffer[1] * MINUTE;
    const set = { start: t.start, ...(text && { rule: rule(text) }), ...(exdate && { exdate }), ...(rdate && { rdate }) };
    // In the series zone the window sits at most a day and some hours off the display zone's.
    const pad = (sz === undefined ? 0 : 2 * DAY) + (byHeld ? buffer[0] * MINUTE : 0);
    for (const s of expand(set, { from: (window.from - reach - pad) as WallTime, to: (window.to + pad) as WallTime }, z)) {
      if (skip?.has(s)) continue;
      const e = own(s);
      const at = sz === undefined ? undefined : toInstant(s, sz);
      const start = at === undefined ? s : toWall(at, zone);
      const end = (e !== undefined ? (sz === undefined ? e : toWall(toInstant(e, sz), zone)) : at === undefined ? s + length : toWall((at + length) as Instant, zone)) as WallTime;
      const o: Occurrence = { id, start, end, ...kind, instance: { series: id, start: s }, ...held(buffer, start, end) };
      if (inWindow(o)) out.push(o);
    }
  }
  return out.sort(byStart);
}

/**
 * Whether `record` alone has an occurrence in `window` of `zone`: what a period load tests to remove a record the
 * server no longer sends. An override that removes its instance counts by its own times, as it draws nothing.
 */
export function showsIn<R>(record: R, fields: EventFields<R>, zone: string, window: WallRange): boolean {
  // `fields` less `instanceRemoved`. Methods stay bound to `fields`, so a class reading its private members still works.
  const counted = new Proxy(fields, {
    get: (t, k) => {
      const v: unknown = k === 'instanceRemoved' ? undefined : Reflect.get(t, k);
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
  return eventOccurrences({ records: { ids: () => [0], get: () => record }, fields: counted, zone }, window).length > 0;
}

/**
 * How long each instance of a series lasts: with an original zone, the elapsed time between its start and end instants
 * (RFC 5545 3.8.5.3), so a DST change inside one instance does not change the others; else the wall clock difference.
 */
export const seriesLength = (t: Pick<Times, 'start' | 'end'>, zone: string | undefined): number =>
  zone === undefined ? t.end - t.start : toInstant(t.end, zone) - toInstant(t.start, zone);

/** The wall clock in `zone` (when given) `length` ms after `start`, as `seriesLength` measures it. */
export const seriesEnd = (start: WallTime, length: number, zone: string | undefined): WallTime =>
  (zone === undefined ? start + length : toWall((toInstant(start, zone) + length) as Instant, zone)) as WallTime;
