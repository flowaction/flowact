// RFC 5545 DATE and DATE-TIME values (3.3.4, 3.3.5) read into and written from the suite's time model. Each value keeps
// its own form: DATE (VALUE=DATE), floating, UTC (Z) or TZID. A TZID that is an IANA name is that zone; any other TZID
// is the zone its VTIMEZONE defines (`zone.ts`).
import { parseRule, serializeRule, toInstant, toWall, wallFields, type Instant, type WallTime } from '@flowact/recurrence';
import { AmbiguousTimeError, instantIn, zoneName, type TimeField, type TimeValue } from '@flowact/time';
import { icsText, idOf, param, parseLine, properties, property, type IcsComponent, type IcsRecord, type Property } from './read.ts';
import { instantOf, rawOf, wallOf, zoneRules, type Raw, type Zone } from './zone.ts';

const DAY = 86_400_000;
const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/**
 * The zone a timed value of `p` in record `c` has its wall clock in: UTC for the Z form, the IANA zone a TZID names,
 * else the zone the record's VTIMEZONE of that TZID defines; undefined when floating, null for a TZID neither gives.
 */
const zoneOf = (c: IcsComponent, p: Property, raw: Raw): Zone | null | undefined => {
  if (raw.utc) return 'UTC';
  const tzid = param(p, 'TZID');
  if (tzid === undefined) return undefined;
  const iana = zoneName(tzid);
  if (iana !== undefined) return iana;
  const def = (c as IcsRecord).timezones?.find((t) => property(t, 'TZID')?.value === tzid);
  return (def && zoneRules(def)) ?? null;
};

/** One value of `p` in record `c` as `zone` shows it, or undefined when it cannot be read. */
function readValue(c: IcsComponent, p: Property, text: string, zone: string): TimeValue | undefined {
  const raw = rawOf(text);
  if (!raw) return undefined;
  if (raw.date) return { wall: raw.wall, dateOnly: true };
  const z = zoneOf(c, p, raw);
  if (z === null) return undefined;
  return { wall: z === undefined ? raw.wall : toWall(instantOf(raw.wall, z), zone), dateOnly: false };
}

function basic(wall: WallTime, date: boolean): string {
  const f = wallFields(wall);
  const day = `${pad(f.year, 4)}${pad(f.month)}${pad(f.day)}`;
  return date ? day : `${day}T${pad(f.hour)}${pad(f.minute)}${pad(f.second)}`;
}

const lineOf = (head: string, params: readonly (readonly [string, string])[], value: string) =>
  `${head}${params.map(([k, v]) => `;${k}=${v}`).join('')}:${value}`;

const isKey = (key: string) => ([k]: readonly [string, string]) => k.toUpperCase() === key;
const not = <T>(f: (x: T) => boolean) => (x: T) => !f(x);

type Params = readonly (readonly [string, string])[];

/**
 * The params and value text that write `value` (in `zone`) in record `c` in the form of property `like`: a date keeps
 * VALUE=DATE, a timed value its TZID, floating or UTC form. A date written over a timed value adds VALUE=DATE and drops
 * TZID; a timed value written over a date drops VALUE and is floating. Without `like` a time is UTC. Throws RangeError
 * for a TZID that is neither an IANA name nor defined by a VTIMEZONE of `c`, and AmbiguousTimeError for the second
 * instant of a TZID wall time that occurs twice, which the TZID form reads as the first (RFC 5545 3.3.5).
 */
function encode(c: IcsComponent, like: Property | undefined, value: TimeValue, zone: string): { params: Params; text: string } {
  const prev = like && rawOf(like.value);
  let params = like?.params ?? [];
  if (value.dateOnly) {
    params = params.filter(not(isKey('TZID')));
    if (!params.some(isKey('VALUE'))) params = [...params, ['VALUE', 'DATE']];
    return { params, text: basic(value.wall, true) };
  }
  if (prev?.date) params = params.filter(not(isKey('VALUE')));
  const z = !like ? 'UTC' : prev?.date ? undefined : prev && zoneOf(c, like, prev);
  if (z === null) throw new RangeError(`Unknown time zone: ${param(like!, 'TZID')}`);
  if (z === undefined) return { params, text: basic(value.wall, false) };
  const at = instantIn(value.wall, zone, prev ? instantOf(prev.wall, z) : undefined);
  const wall = wallOf(at, z);
  if (instantOf(wall, z) !== at) throw new AmbiguousTimeError(typeof z === 'string' ? z : param(like!, 'TZID')!);
  return { params, text: basic(wall, false) + (z === 'UTC' && (!like || prev?.utc) ? 'Z' : '') };
}

/** `c` with every property `name` replaced by `line` where the first one was, or `line` added at the end; `null` removes them. */
function replace<R extends IcsComponent>(c: R, name: string, line: string | null): R {
  const i = c.properties.findIndex((l) => parseLine(l)?.name === name);
  const lines = c.properties.filter((l) => parseLine(l)?.name !== name);
  if (line !== null) lines.splice(i < 0 ? lines.length : i, 0, line);
  return lines.length === c.properties.length && lines.every((l, k) => l === c.properties[k]) ? c : { ...c, properties: lines };
}

/** `p` as the model for a property `name` it stands in for: only the params that set the value's form. */
const formOf = (p: Property | undefined, name: string): Property | undefined =>
  p && { ...p, name, head: name, params: p.params.filter(([k]) => /^(TZID|VALUE)$/i.test(k)) };

/**
 * `c` with property `name` set to `value` in the form the property had (`encode`). A property `c` lacks takes the form
 * of `pair`, the other end of the record's span, else a time is UTC. `null` removes the property.
 */
function writeValue<R extends IcsComponent>(c: R, name: string, value: TimeValue | null, zone: string, pair?: Property): R {
  if (value === null) return replace(c, name, null);
  const own = property(c, name);
  const { params, text } = encode(c, own ?? formOf(pair, name), value, zone);
  return replace(c, name, lineOf(own?.head ?? name, params, text));
}

/** RFC 5545 3.8.2.2, 3.8.2.3: the end of a span has the value type of its start. */
function sameType(value: TimeValue | null, other: Property | undefined, what: string): void {
  const raw = value && other && rawOf(other.value);
  if (raw && raw.date !== value!.dateOnly) throw new RangeError(`${what} must be ${raw.date ? 'a date' : 'a time'} like ${other!.name}`);
}

/**
 * The zone of `p`'s timed value, as `TimeField.zone` reports it: an IANA name. A VTIMEZONE zone reports none, so core
 * takes the value as an instant shown in the display zone, as an offset-bearing time.
 */
function fieldZone(c: IcsComponent, p: Property | undefined): string | undefined {
  const raw = p && rawOf(p.value);
  const z = raw && !raw.date ? zoneOf(c, p!, raw) : undefined;
  return typeof z === 'string' ? z : undefined;
}

interface Duration {
  readonly days: number;
  readonly ms: number;
}

/** RFC 5545 3.3.6: weeks and days are nominal (wall clock days), hours, minutes and seconds exact. */
function durationOf(text: string): Duration | undefined {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(text);
  if (!m || !/\d/.test(text)) return undefined;
  const sign = m[1] === '-' ? -1 : 1;
  return { days: sign * (+(m[2] ?? 0) * 7 + +(m[3] ?? 0)), ms: sign * (+(m[4] ?? 0) * 3600 + +(m[5] ?? 0) * 60 + +(m[6] ?? 0)) * 1000 };
}

function durationText({ days, ms }: Duration, prev: string): string {
  if (ms === 0 && days > 0 && days % 7 === 0 && prev.includes('W')) return `P${days / 7}W`;
  const s = ms / 1000;
  const time = [[Math.floor(s / 3600), 'H'], [Math.floor(s / 60) % 60, 'M'], [s % 60, 'S']].filter(([n]) => n).map(([n, u]) => `${n}${u}`).join('');
  return days === 0 && time === '' ? 'PT0S' : `P${days ? `${days}D` : ''}${time ? `T${time}` : ''}`;
}

/** The end property of `c`: DTEND or DUE as written, else DUE for a VTODO and DTEND otherwise. */
const endName = (c: IcsComponent): string =>
  c.properties.map((l) => parseLine(l)?.name).find((n) => n === 'DTEND' || n === 'DUE') ?? (c.name === 'VTODO' ? 'DUE' : 'DTEND');

/** A time field of a record, with the original zone always answered. */
export interface IcsTimeField extends TimeField<IcsRecord> {
  zone(record: IcsRecord): string | undefined;
}

/** The properties whose values RFC 5545 ties to the DTSTART value type (3.8.5.1 to 3.8.5.3, 3.8.4.4). */
const SERIES = ['RRULE', 'RDATE', 'EXDATE', 'RECURRENCE-ID'];

/**
 * DTSTART. A write keeps the record valid or throws RangeError: the value type must match DTEND or DUE, a date start
 * needs a DURATION in whole days, a recurring record keeps its start's value type, and a VEVENT or a DURATION keeps
 * its DTSTART (RFC 5545 3.6.1, 3.6.2).
 */
const start: IcsTimeField = {
  read(c, zone) {
    const p = property(c, 'DTSTART');
    return p ? readValue(c, p, p.value, zone) : null;
  },
  write(c, value, zone) {
    const end = property(c, 'DTEND') ?? property(c, 'DUE');
    const dur = property(c, 'DURATION');
    if (value === null && (c.name === 'VEVENT' || dur)) throw new RangeError(`${c.name === 'VEVENT' ? 'A VEVENT' : 'A DURATION'} needs DTSTART`);
    sameType(value, end, 'DTSTART');
    if (value?.dateOnly && dur && durationOf(dur.value)?.ms) throw new RangeError('A date DTSTART needs a DURATION in whole days');
    if (SERIES.some((n) => property(c, n))) sameType(value, property(c, 'DTSTART'), 'The DTSTART of a recurring record');
    return writeValue(c, 'DTSTART', value, zone, end);
  },
  zone: (c) => fieldZone(c, property(c, 'DTSTART')),
};

/** DTSTART's value and zone and the DURATION after it; null without either, undefined when one cannot be read. */
function durationSpan(c: IcsComponent): { raw: Raw; z: Zone | undefined; dur: Duration } | null | undefined {
  const d = property(c, 'DURATION');
  const s = property(c, 'DTSTART');
  if (!d || !s) return null;
  const dur = durationOf(d.value);
  const raw = rawOf(s.value);
  const z = raw && !raw.date ? zoneOf(c, s, raw) : undefined;
  return dur && raw && z !== null ? { raw, z, dur } : undefined;
}

/** 10000-01-01: a DATE-TIME holds a 4-digit year (RFC 5545 3.3.4). */
const YEAR_10000 = Date.UTC(10000, 0, 1);

/**
 * The end, as `zone` shows it, of `dur` from wall clock `from` in zone `z`: weeks and days on `z`'s wall clock, the rest
 * elapsed. `at`, when given, is the instant of `from`, which a wall clock that occurs twice cannot name alone. Undefined
 * past year 9999 either way, where a zone conversion would throw near the Date limit.
 */
const spanEnd = (z: Zone | undefined, from: WallTime, dur: Duration, zone: string, at?: Instant): WallTime | undefined => {
  const nominal = (from + dur.days * DAY) as WallTime;
  if (!(Math.abs(nominal) < YEAR_10000 && Math.abs(nominal + dur.ms) < YEAR_10000)) return undefined;
  if (z === undefined) return (nominal + dur.ms) as WallTime;
  return toWall(((dur.days === 0 && at !== undefined ? at : instantOf(nominal, z)) + dur.ms) as Instant, zone);
};

/**
 * DTEND (VEVENT) or DUE (VTODO), else DTSTART plus DURATION. Both name the moment after the event, so a date end reads
 * as the day before it, the last day the record covers, as the suite's date-only ends are inclusive. A record with none
 * of them has no end: a date start covers that day, a timed start is a moment (RFC 5545 3.6.1).
 */
const end: IcsTimeField = {
  read(c, zone) {
    const p = property(c, 'DTEND') ?? property(c, 'DUE');
    if (p) {
      const v = readValue(c, p, p.value, zone);
      return v?.dateOnly ? { wall: (v.wall - DAY) as WallTime, dateOnly: true } : v;
    }
    const span = durationSpan(c);
    if (!span) return span;
    const wall = spanEnd(span.z, span.raw.wall, span.dur, zone);
    if (wall === undefined) return undefined;
    return span.raw.date ? { wall: (wall - DAY) as WallTime, dateOnly: true } : { wall, dateOnly: false };
  },
  write(c, value, zone) {
    const d = property(c, 'DURATION');
    const s = property(c, 'DTSTART');
    const raw = s && rawOf(s.value);
    sameType(value, s, endName(c));
    if (!d || !raw || property(c, 'DTEND') || property(c, 'DUE')) {
      return writeValue(c, endName(c), value && (value.dateOnly ? { wall: (value.wall + DAY) as WallTime, dateOnly: true } : value), zone, s);
    }
    if (value === null) return replace(c, 'DURATION', null);
    let dur: Duration;
    if (raw.date) dur = { days: Math.round((value.wall + DAY - raw.wall) / DAY), ms: 0 };
    else {
      const z = zoneOf(c, s!, raw);
      if (z === null) throw new RangeError(`Unknown time zone: ${param(s!, 'TZID')}`);
      const at = z === undefined ? value.wall : instantIn(value.wall, zone, undefined);
      const own = z === undefined ? value.wall : wallOf(at as Instant, z);
      const days = Math.floor((own - raw.wall) / DAY);
      const from = raw.wall + days * DAY;
      dur = { days, ms: at - (z === undefined ? from : instantOf(from as WallTime, z)) };
    }
    if (dur.days < 0 || dur.ms < 0) throw new RangeError('The end comes before the start');
    return replace(c, 'DURATION', lineOf(d.head, d.params, durationText(dur, d.value)));
  },
  zone(c) {
    const p = property(c, 'DTEND') ?? property(c, 'DUE');
    return fieldZone(c, p ?? (property(c, 'DURATION') ? property(c, 'DTSTART') : undefined));
  },
};

/** The values of every property `name` of `c` as wall clocks in `zone`, a PERIOD (RFC 5545 3.3.9) as its start; undefined for none. */
function dates(c: IcsRecord, name: string, zone: string): readonly WallTime[] | undefined {
  const out = properties(c, name).flatMap((p) => p.value.split(',').map((t) => readValue(c, p, t.split('/')[0]!, zone)?.wall).filter((w) => w !== undefined));
  return out.length ? out : undefined;
}

/**
 * Reads a VEVENT or VTODO record for the suite's views. `start` and `end` are time fields (Grid columns, Gantt and
 * Scheduler times); `rrule`, `exdate`, `rdate`, `recurrenceId` and `instanceRemoved` have the shape of the Scheduler's recurrence accessors, so
 * `{ ...icsFields }` is a Scheduler `fields` object. `zone` is the series zone the Scheduler passes. `instanceEnd` gives
 * the end of an RDATE PERIOD instance and of each instance of a DURATION series.
 */
export const icsFields = {
  start,
  end,
  rrule: (c: IcsRecord): string | undefined => property(c, 'RRULE')?.value,
  exdate(c: IcsRecord, zone: string): readonly WallTime[] | undefined {
    return dates(c, 'EXDATE', zone);
  },
  rdate(c: IcsRecord, zone: string): readonly WallTime[] | undefined {
    return dates(c, 'RDATE', zone);
  },
  recurrenceId(c: IcsRecord, zone: string): { readonly series: string; readonly start: WallTime } | undefined {
    const p = property(c, 'RECURRENCE-ID');
    const at = p && readValue(c, p, p.value, zone);
    const uid = property(c, 'UID')?.value;
    return at && uid !== undefined ? { series: uid, start: at.wall } : undefined;
  },
  /** True for an override (RECURRENCE-ID) with STATUS:CANCELLED: it cancels its instance (RFC 5546 3.2.5). */
  instanceRemoved: (c: IcsRecord): boolean => property(c, 'RECURRENCE-ID') !== undefined && property(c, 'STATUS')?.value.toUpperCase() === 'CANCELLED',
  /**
   * The exclusive end of the instance of series `c` that starts at `start`, both wall clocks in `zone`, when it has its
   * own length. An RDATE PERIOD instance ends at the PERIOD's end, or its duration after its start (RFC 5545 3.3.9).
   * A PERIOD whose end is unreadable, not after its start or past year 9999 counts as a plain RDATE value.
   * Otherwise, with a DURATION, each instance lasts the same nominal weeks and days on the DTSTART zone's wall clock, so
   * 23 or 25 hours over a DST change, and the exact rest (3.8.5.3, 3.3.6). Undefined with DTEND or DUE, where each
   * instance lasts the elapsed time of the first, or when unreadable. The DTSTART instance never takes a PERIOD.
   */
  instanceEnd(c: IcsRecord, start: WallTime, zone: string): WallTime | undefined {
    const first = property(c, 'DTSTART');
    if (!first || readValue(c, first, first.value, zone)?.wall !== start) {
      for (const p of properties(c, 'RDATE')) {
        for (const [from, to] of p.value.split(',').map((v) => v.split('/'))) {
          if (to === undefined || readValue(c, p, from!, zone)?.wall !== start) continue;
          const dur = durationOf(to);
          const raw = rawOf(from!)!;
          const end = dur ? spanEnd(zoneOf(c, p, raw) ?? undefined, raw.wall, dur, zone) : readValue(c, p, to, zone)?.wall;
          if (end !== undefined && end > start) return end;
        }
      }
    }
    const span = property(c, 'DTEND') || property(c, 'DUE') ? undefined : durationSpan(c);
    if (!span) return undefined;
    if (span.z === undefined) return spanEnd(undefined, start, span.dur, zone);
    const at = toInstant(start, zone);
    return spanEnd(span.z, wallOf(at, span.z), span.dur, zone, at);
  },
};

/** The fields a Scheduler edit writes besides the times: the shape of its `EventWrite`. */
export interface IcsEventWrite {
  readonly id?: string | number;
  readonly rrule?: string | null;
  readonly exdate?: readonly WallTime[] | null;
  readonly rdate?: readonly WallTime[];
  readonly recurrenceId?: { readonly series: string | number; readonly start: WallTime } | null;
  readonly title?: string;
}

/**
 * `c` with the RDATE values `icsFields.rdate` reads moved to `to`, paired by position: each keeps its line, form and
 * PERIOD length (a duration as written, an end the same elapsed time after the start). A list of another length is
 * written as one RDATE line in the form of DTSTART.
 */
function moveRdates(c: IcsRecord, to: readonly WallTime[], zone: string, dtstart: Property | undefined, dateOnly: boolean): IcsRecord {
  if ((icsFields.rdate(c, zone)?.length ?? 0) !== to.length) {
    const parts = to.map((wall) => encode(c, formOf(dtstart, 'RDATE'), { wall, dateOnly }, zone));
    return replace(c, 'RDATE', parts.length ? lineOf('RDATE', parts[0]!.params, parts.map((p) => p.text).join(',')) : null);
  }
  let i = 0;
  const lines = c.properties.map((line) => {
    const p = parseLine(line);
    if (p?.name !== 'RDATE') return line;
    const values = p.value.split(',').map((v) => {
      const [from, end] = v.split('/') as [string, string | undefined];
      const old = readValue(c, p, from, zone);
      if (!old) return v;
      const wall = to[i++]!;
      const start = encode(c, { ...p, value: from }, { wall, dateOnly: old.dateOnly }, zone).text;
      const until = end === undefined || durationOf(end) ? undefined : readValue(c, p, end, zone);
      if (!until) return end === undefined ? start : `${start}/${end}`;
      const at = toWall((toInstant(wall, zone) + toInstant(until.wall, zone) - toInstant(old.wall, zone)) as Instant, zone);
      return `${start}/${encode(c, { ...p, value: end! }, { wall: at, dateOnly: false }, zone).text}`;
    });
    return lineOf(p.head, p.params, values.join(','));
  });
  return { ...c, properties: lines };
}

declare const crypto: { getRandomValues<T extends Uint8Array>(array: T): T };

/**
 * RFC 5545 3.3.11 TEXT escapes. CRLF, CR and LF are each one line break, `\n`. Every other control character is
 * dropped, HTAB apart: no content line may hold one (3.1), so one of them in one title would stop the whole export.
 */
export const escapeText = (s: string) => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n');

/** `c`'s property `name` with value `value`, keeping the head and params it had. */
const valueLine = (c: IcsComponent, name: string, value: string) => {
  const p = property(c, name);
  return lineOf(p?.head ?? name, p?.params ?? [], value);
};

/** The RRULE text as the Scheduler writes it (canonical part order), or undefined when it does not parse. */
function canonicalRule(text: string): string | undefined {
  try {
    return serializeRule(parseRule(text));
  } catch {
    return undefined;
  }
}

const sameSet = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * A Scheduler `writer` for records read by `readIcs`: it writes the series lines of an edit, the times having gone
 * through `icsFields`. RRULE takes the Scheduler's text unless it is the rule the record has; EXDATE and RECURRENCE-ID
 * take the form of DTSTART (RFC 5545 3.8.5.1, 3.8.4.4), and EXDATE is one line where the first was; RDATE values move
 * in place (`moveRdates`); `rrule: null` drops RDATE too. A record that `recurrenceId` makes an override takes the
 * series UID; the id always follows from UID and RECURRENCE-ID as `readIcs` makes it. SEQUENCE and DTSTAMP stay as they are. `newId` is a random 128-bit UID.
 */
export const icsWriter = {
  write(record: IcsRecord, w: IcsEventWrite, zone = 'UTC'): IcsRecord {
    let c = record;
    const dtstart = property(c, 'DTSTART');
    const dateOnly = !!(dtstart && rawOf(dtstart.value)?.date);
    if (w.title !== undefined && w.title !== icsText(c, 'SUMMARY')) c = replace(c, 'SUMMARY', valueLine(c, 'SUMMARY', escapeText(w.title)));
    if (w.id !== undefined) c = replace(c, 'UID', valueLine(c, 'UID', String(w.id)));
    if (w.rrule === null) c = replace(replace(c, 'RRULE', null), 'RDATE', null);
    else if (w.rrule !== undefined && canonicalRule(property(c, 'RRULE')?.value ?? '') !== w.rrule) c = replace(c, 'RRULE', valueLine(c, 'RRULE', w.rrule));
    if (w.exdate === null) c = replace(c, 'EXDATE', null);
    else if (w.exdate && !sameSet(icsFields.exdate(c, zone) ?? [], w.exdate)) {
      // A whole-series move can push a skip date past 9999 in DTSTART's form, where no instance is; it would not read back.
      const parts = w.exdate.map((wall) => encode(c, formOf(dtstart, 'EXDATE'), { wall, dateOnly }, zone)).filter((p) => rawOf(p.text));
      c = replace(c, 'EXDATE', parts.length ? lineOf(property(c, 'EXDATE')?.head ?? 'EXDATE', parts[0]!.params, parts.map((p) => p.text).join(',')) : null);
    }
    if (w.rdate && w.rrule !== null && !sameSet(icsFields.rdate(c, zone) ?? [], w.rdate)) c = moveRdates(c, w.rdate, zone, dtstart, dateOnly);
    if (w.recurrenceId === null) c = replace(c, 'RECURRENCE-ID', null);
    else if (w.recurrenceId) {
      c = replace(c, 'UID', valueLine(c, 'UID', String(w.recurrenceId.series)));
      const own = property(c, 'RECURRENCE-ID');
      const { params, text } = encode(c, own ?? formOf(dtstart, 'RECURRENCE-ID'), { wall: w.recurrenceId.start, dateOnly }, zone);
      c = replace(c, 'RECURRENCE-ID', lineOf(own?.head ?? 'RECURRENCE-ID', params, text));
    }
    return c === record ? record : { ...c, id: idOf(c)! };
  },
  newId: (): string => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''),
};
