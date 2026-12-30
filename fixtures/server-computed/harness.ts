// Test helpers for the server-computed fixtures. No suite imports: what a record should show is read from its raw
// strings with Intl alone, so a component's reading is checked against an independent one.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileOf, ZONE, type Item, type Variant } from './generate.ts';

export { COLUMNS, HOLIDAYS, VARIANTS, WORK_HOURS, ZONE, generate, serialize } from './generate.ts';
export type { Item, Variant } from './generate.ts';

export const load = (variant: Variant): Item[] => JSON.parse(readFileSync(fileOf(variant), 'utf8')) as Item[];
export const getId = (r: Item): string => r.id;

/** Ids of `records` whose start, end or duration `get` returns differently, or not at all. */
export function changed(records: readonly Item[], get: (id: string) => Item | undefined): string[] {
  return records.filter((r) => {
    const now = get(r.id);
    return now === undefined || now.start !== r.start || now.end !== r.end || now.duration !== r.duration;
  }).map(getId);
}

/** Every record of `records` reads back from `get` exactly as the server sent it. */
export function assertAsSent(records: readonly Item[], get: (id: string) => Item | undefined, message: string): void {
  assert.deepEqual(changed(records, get), [], `${message}: records whose start, end or duration changed`);
  assert.deepEqual(records.map((r) => get(r.id)), records, message);
}

const DATE = /^(\d{4})-(\d\d)-(\d\d)$/;
const DAY_MS = 86_400_000;
const parts = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** A raw time as `ZONE`'s wall clock, in ms on a zone-free axis. A date stays that day's 00:00. */
export function wallOf(raw: string): { readonly wall: number; readonly dateOnly: boolean } {
  const d = DATE.exec(raw);
  if (d) return { wall: Date.UTC(+d[1]!, +d[2]! - 1, +d[3]!), dateOnly: true };
  const instant = Date.parse(raw.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
  assert.ok(Number.isFinite(instant), `unreadable time ${raw}`);
  const p = Object.fromEntries(parts.formatToParts(instant).map((x) => [x.type, Number(x.value)]));
  return { wall: Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) + (instant % 1000), dateOnly: false };
}

interface Format<V extends { readonly dateOnly: boolean }> {
  parse(raw: string, zone: string): V | null | undefined;
  format(value: V, zone: string, prev: string | undefined): string;
}

/** A format for a field that holds dates and date-times both: each value is read and written in its own kind. */
export function either<V extends { readonly dateOnly: boolean }>(date: Format<V>, dateTime: Format<V>): Format<V> {
  return {
    parse: (raw, zone) => (DATE.test(raw) ? date : dateTime).parse(raw, zone),
    format: (value, zone, prev) => (value.dateOnly ? date : dateTime).format(value, zone, prev),
  };
}

/** The wall span a record covers, end exclusive: a date-only end is inclusive, so it reads as the next day's 00:00. */
export function spanOf(r: Item): { readonly start: number; readonly end: number; readonly allDay: boolean } {
  const s = wallOf(r.start);
  const e = wallOf(r.end);
  return { start: s.wall, end: e.wall + (e.dateOnly ? DAY_MS : 0), allDay: s.dateOnly };
}

/** The scheduler's rule: a span overlaps a half-open period, a zero-length one when it lies inside. */
export function overlaps(r: Item, period: { readonly from: number; readonly to: number }): boolean {
  const s = spanOf(r);
  return s.start < period.to && (s.end > period.from || (s.start === s.end && s.start >= period.from));
}

/** The first wall ms any record covers, and the ms after the last. */
export function extent(records: readonly Item[]): { readonly from: number; readonly to: number } {
  const spans = records.map(spanOf);
  return { from: Math.min(...spans.map((s) => s.start)), to: Math.max(...spans.map((s) => s.end)) + 1 };
}

interface Sent {
  readonly id: string | number;
}

/** A server that saves without answering records, so the store keeps its own edit. `saves` holds each call's ids. */
function saving() {
  const saves: (string | number)[][] = [];
  return { saves, save: async (changes: readonly Sent[]) => (saves.push(changes.map((c) => c.id)), {}) };
}

export function fullServer(records: readonly Item[]) {
  const s = saving();
  return { saves: s.saves, provider: { save: s.save, load: async () => records } };
}

/** Pages of `records` in their order, as `loadRows` answers. */
export function rowServer(records: readonly Item[]) {
  const s = saving();
  const loadRows = async (request: { readonly start: number; readonly count: number }) => {
    const end = request.start + request.count;
    return { records: records.slice(request.start, end), end: end >= records.length, total: records.length };
  };
  return { saves: s.saves, provider: { save: s.save, loadRows } };
}

/** The records that overlap a period, as `loadPeriod` answers. */
export function periodServer(records: readonly Item[]) {
  const s = saving();
  const loadPeriod = async (request: { readonly period: { readonly from: number; readonly to: number } }) => records.filter((r) => overlaps(r, request.period));
  return { saves: s.saves, provider: { save: s.save, loadPeriod } };
}

/** Lets queued saves and loads settle. */
export const settle = () => new Promise((r) => setTimeout(r, 0));
