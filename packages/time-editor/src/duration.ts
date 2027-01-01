import type { LagUnit } from '@flowact/scheduling';
import { DEFAULT_MESSAGES } from './messages.ts';

/**
 * How typed duration text reads, by the field's `DurationField.basis`. `work` takes working-time units `w d h m` with
 * the work day and week of the field's format (`workUnits`); `elapsed` takes clock-time hours and minutes only.
 */
export type DurationBasis =
  | { readonly basis: 'work'; readonly hoursPerDay: number; readonly daysPerWeek: number }
  | { readonly basis: 'elapsed' };

/** The letters a shown length writes after each count of a week, day, hour and minute (`TimeEditorMessages.units`). */
export type DurationUnits = Readonly<Record<'w' | 'd' | 'h' | 'm', string>>;

type DurationUnit = keyof DurationUnits;

const UNITS = ['w', 'd', 'h', 'm'] as const;

/** Minutes in each unit of `b`, largest first. A clock-time length has no days or weeks. */
const lengths = (b: DurationBasis): Partial<Record<DurationUnit, number>> =>
  b.basis === 'work' ? { w: b.daysPerWeek * b.hoursPerDay * 60, d: b.hoursPerDay * 60, h: 60, m: 1 } : { h: 60, m: 1 };

const read = (letter: string): string => letter.replace(/\s+/g, '').toLowerCase();
const named = new WeakMap<DurationUnits, ReadonlyMap<string, DurationUnit>>();

/**
 * The unit each read letter names: the English letters, then the table's, which win where they meet so shown text
 * reads back. Throws RangeError for a table whose shown text could not: a blank letter, a digit, only dots (`1. 1d`
 * reads as `1.1d`), two units alike.
 */
function namesOf(units: DurationUnits): ReadonlyMap<string, DurationUnit> {
  let names = named.get(units);
  if (names) return names;
  const own = UNITS.map((u) => read(units[u]));
  if (own.some((n, i) => !n || /\d/.test(n) || /^\.+$/.test(n) || own.indexOf(n) !== i)) throw new RangeError(`duration unit letters must be distinct, not blank or only dots, and without digits: ${JSON.stringify(units)}`);
  names = new Map([...UNITS.map((u) => [u, u] as const), ...own.map((n, i) => [n, UNITS[i]!] as const)]);
  named.set(units, names);
  return names;
}

/**
 * The longest length the editor takes, in minutes: its milliseconds, the finest unit a `DurationField` writes, stay a
 * safe integer, so its seconds, minutes and work units do too.
 */
export const MAX_MINUTES = Math.floor(Number.MAX_SAFE_INTEGER / 60_000);

// A part is a count and the letters up to the next digit, so a letter is read whole and never as a start of another.
// A comma is a decimal one before one or two digits. Before three it may group thousands, so that is refused.
const PART = /(\d+(?:\.\d+|,\d\d?(?!\d))?)(\D+)/g;
const numberOf = (text: string): number => Number(text.replace(',', '.'));

/**
 * Whole minutes of `text`: null when blank, undefined when it is not a length of `b`'s units. A unit is its letter in
 * `units` or its English letter, in any case, with spaces anywhere.
 */
export function parseDuration(text: string, b: DurationBasis, units: DurationUnits = DEFAULT_MESSAGES.units): number | null | undefined {
  const names = namesOf(units);
  const t = read(text);
  if (!t) return null;
  const per = lengths(b);
  let total = 0;
  let seen = '';
  for (const [all, n, letter] of t.matchAll(PART)) {
    const unit = names.get(letter!);
    // A day of clock time is easily meant as a work day, so a clock-time length is entered in hours.
    const minutes = unit && per[unit];
    if (!minutes) return undefined;
    total += numberOf(n!) * minutes;
    seen += all;
  }
  // The text shows whole minutes and a work unit string writes them, so a typed length is read to the minute.
  return seen === t ? Math.round(total) : undefined;
}

/** Whole hours and the minutes left of `minutes`, rounded to the minute; negative counts as zero. */
export function hoursAndMinutes(minutes: number): { readonly hours: number; readonly minutes: number } {
  const total = Math.max(0, Math.round(minutes));
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/**
 * `minutes` as `b` reads it back, in the letters of `units`: whole work units largest first, or hours and minutes;
 * zero minutes for zero. Negative counts as zero.
 */
export function formatDuration(minutes: number, b: DurationBasis, units: DurationUnits = DEFAULT_MESSAGES.units): string {
  namesOf(units);
  const per = lengths(b);
  let left = Math.max(0, Math.round(minutes));
  const parts: string[] = [];
  for (const u of UNITS) {
    const n = per[u] && Math.floor(left / per[u]);
    if (!n) continue;
    parts.push(`${n}${units[u]}`);
    left -= n * per[u]!;
  }
  return parts.join(' ') || `0${units.m}`;
}

/**
 * `minutes` as whole days, hours and minutes of a day of `perDay` minutes, signed, in the letters of `units`; `0m` for
 * zero. Unlike `formatDuration` it keeps a lead's sign and never writes weeks, which a typed lag still reads.
 */
export function formatSignedDuration(minutes: number, perDay = 480, units: DurationUnits = DEFAULT_MESSAGES.units): string {
  const sign = minutes < 0 ? '-' : '';
  let rest = Math.abs(Math.round(minutes));
  const d = Math.floor(rest / perDay);
  rest -= d * perDay;
  const h = Math.floor(rest / 60);
  const parts = [d && `${d}${units.d}`, h && `${h}${units.h}`, rest - h * 60 && `${rest - h * 60}${units.m}`].filter(Boolean);
  return sign + (parts.length ? parts.join(' ') : `0${units.m}`);
}

/** A link lag and what it counts, as the Gantt predecessor column and the PERT edge editor read and write it. */
export interface Lag {
  readonly lag: number;
  readonly lagUnit: LagUnit;
}

/**
 * How elapsed length text reads and writes: the unit letters and the mark an elapsed unit carries. Elapsed text is
 * clock time whatever the calendar says, written as Microsoft Project writes an elapsed duration (`1ed`, `24eh`).
 */
export interface ElapsedText {
  /** Default `TimeEditorMessages.units`. */
  readonly units?: DurationUnits;
  /** What an elapsed unit letter starts with. Default `e`, which is read whatever this says. */
  readonly elapsed?: string;
}

/** How lag text reads and writes: the work day of `d` and `w`, the unit letters, and the mark an elapsed unit carries. */
export interface LagText extends ElapsedText {
  readonly hoursPerDay: number;
  readonly daysPerWeek: number;
}

/** A clock day and week, so `1ed` is 1,440 minutes and `1ew` 10,080. */
const CLOCK: DurationBasis = { basis: 'work', hoursPerDay: 24, daysPerWeek: 7 };
const prefixed = (units: DurationUnits, mark: string): DurationUnits => ({ w: mark + units.w, d: mark + units.d, h: mark + units.h, m: mark + units.m });
/**
 * The elapsed forms read, each a mark and the letters it goes in front of: the table's mark with the table's letters,
 * and, where that mark is not `e`, `e` with the English letters, so English text reads whatever the table says.
 */
function elapsedForms(how: ElapsedText, units: DurationUnits): readonly (readonly [mark: string, units: DurationUnits])[] {
  const mark = how.elapsed ?? 'e';
  if (!read(mark)) throw new RangeError('the elapsed mark must not be blank');
  return read(mark) === 'e' ? [[mark, units]] : [[mark, units], ['e', DEFAULT_MESSAGES.units]];
}

/**
 * `minutes` of clock time as elapsed text: whole days, hours and minutes of a 24-hour day, each letter carrying
 * `how.elapsed` (`1ed`, `24eh`, `30em`); zero is `0em`. Negative counts as zero.
 */
export function formatElapsed(minutes: number, how: ElapsedText = {}): string {
  const units = how.units ?? DEFAULT_MESSAGES.units;
  return formatSignedDuration(Math.max(0, minutes), 24 * 60, prefixed(units, elapsedForms(how, units)[0]![0]));
}

/**
 * Elapsed text as whole clock minutes, or undefined when it is not one: every count must carry `how.elapsed`, or `e`
 * in front of the English letter, so text `formatElapsed` wrote always reads back. `1ew` reads as a clock week.
 */
export function parseElapsed(text: string, how: ElapsedText = {}): number | undefined {
  const units = how.units ?? DEFAULT_MESSAGES.units;
  const letters = [...read(text).matchAll(PART)].map(([, , letter]) => letter!);
  if (letters.length === 0) return undefined;
  for (const [mark, own] of elapsedForms(how, units)) {
    const start = read(mark);
    // Every count must carry the mark, so `1d 12eh` mixes the two kinds and reads as neither.
    if (!letters.every((l) => l.startsWith(start))) continue;
    const clock = parseDuration(text, CLOCK, prefixed(own, mark));
    if (typeof clock === 'number') return clock;
  }
  return undefined;
}

/**
 * Lag text as a value: `+1d 4h` and `-30m` are work minutes, `+24eh` and `-1ed` clock minutes, `+50%` and `-12.5%` a
 * percentage of the predecessor. Blank text is null, and text that is neither is undefined. An elapsed unit is its
 * letter with `how.elapsed` in front, or with `e` in front of the English letter, so shown text always reads back.
 * Mixing units of two kinds (`1d 12eh`) does not read, and neither does `50e%`.
 */
export function parseLag(text: string, how: LagText): Lag | null | undefined {
  const m = /^\s*([+-]?)([\s\S]*)$/.exec(text)!;
  const sign = m[1] === '-' ? -1 : 1;
  const body = m[2]!;
  const units = how.units ?? DEFAULT_MESSAGES.units;
  const percent = /^\s*(\d+(?:\.\d+|,\d\d?)?)\s*%\s*$/.exec(body);
  if (percent) return { lag: sign * numberOf(percent[1]!), lagUnit: 'percent' };
  const work = parseDuration(body, { basis: 'work', hoursPerDay: how.hoursPerDay, daysPerWeek: how.daysPerWeek }, units);
  // Work wins where the two could both read the text, so what reads today keeps its meaning.
  if (work !== undefined) return work === null ? null : { lag: sign * work, lagUnit: 'work' };
  const clock = parseElapsed(body, how);
  return clock === undefined ? undefined : { lag: sign * clock, lagUnit: 'elapsed' };
}

/** The lag a stored link or predecessor holds: no lag is zero work minutes, and only a percentage keeps a fraction. */
export function lagOf(link: { readonly lag?: number; readonly lagUnit?: LagUnit }): Lag {
  const lagUnit = link.lag ? (link.lagUnit ?? 'work') : 'work';
  return { lag: lagUnit === 'percent' ? link.lag! : Math.round(link.lag ?? 0), lagUnit };
}

/** `lag` as `parseLag` reads it back, with a `+` on a positive lag; no lag is empty text. */
export function formatLag({ lag, lagUnit }: Lag, how: LagText): string {
  if (!lag) return '';
  const sign = lag > 0 ? '+' : '';
  if (lagUnit === 'percent') return `${sign}${lag}%`;
  const units = how.units ?? DEFAULT_MESSAGES.units;
  if (lagUnit === 'elapsed') return sign + formatSignedDuration(lag, 24 * 60, prefixed(units, elapsedForms(how, units)[0]![0]));
  return sign + formatSignedDuration(lag, how.hoursPerDay * 60, units);
}
