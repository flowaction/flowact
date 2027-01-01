/**
 * Scheduler page data: N events (default 2,000) around Monday 2026-03-16, 20% of them recurring series
 * that start up to 60 days earlier, 10% of the rest all-day. With resources, the events fall in the anchor
 * week and are assigned to people. DOM-free and seeded, so the browser test imports it to compute the
 * expected layout.
 */
import { wallTime, type WallRange, type WallTime } from '@flowact/recurrence';
import type { EventFields, EventWriter, RecurrenceId } from '@flowact/scheduler';
import { WorkCalendar, type Assignment, type Predecessor } from '@flowact/scheduling';
import { event, person } from './sample-names.ts';

export interface Ev {
  readonly id: string;
  readonly title: string;
  readonly start: WallTime;
  readonly end: WallTime;
  readonly allDay?: boolean;
  readonly rrule?: string;
  readonly exdate?: readonly WallTime[];
  readonly rid?: RecurrenceId;
  readonly assignees?: readonly Assignment[];
  /** Travel or setup minutes held before and after the event; read only on `?buffers=1`. */
  readonly before?: number;
  readonly after?: number;
  /** The events this one waits for; read only with `?links`. */
  readonly predecessors?: readonly Predecessor[];
  readonly group?: string;
  readonly color?: string;
}

export interface Person {
  readonly id: string;
  readonly name: string;
  readonly calendar?: string;
  /** The team the person is in, under `?teams`; a team is a resource of its own. */
  readonly team?: string;
}

const MINUTE = 60_000;
const DAY = 86_400_000;
export const ANCHOR = wallTime(2026, 3, 16);
const RULES = ['FREQ=WEEKLY', 'FREQ=WEEKLY;INTERVAL=2', 'FREQ=WEEKLY;BYDAY=TU,TH', 'FREQ=MONTHLY', 'FREQ=DAILY;COUNT=10', 'FREQ=WEEKLY;UNTIL=20260601T000000'];

function prng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `days`: the range of day offsets from the anchor that non-recurring events start on. */
export function makeEvents(n: number, days: readonly [number, number] = [-45, 45]): Ev[] {
  const rand = prng(20260316);
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  return Array.from({ length: n }, (_, i): Ev => {
    const id = `e${i}`;
    const title = event(i);
    const recurring = i % 5 === 0;
    const day = ANCHOR + (recurring ? -int(0, 60) : int(days[0], days[1])) * DAY;
    if (!recurring && rand() < 0.1) return { id, title, start: day as WallTime, end: (day + int(1, 3) * DAY) as WallTime, allDay: true };
    const start = (day + int(28, 72) * 15 * MINUTE) as WallTime;
    const end = (start + int(1, 6) * 15 * MINUTE) as WallTime;
    if (!recurring) return { id, title, start, end };
    return { id, title, start, end, rrule: RULES[int(0, RULES.length - 1)] as string };
  });
}

const weekdays = (hours: readonly (readonly [number, number])[]) => [[], hours, hours, hours, hours, hours, []];
/** Office hours 9:00 to 17:00 and early shifts 7:00 to 15:00, Monday to Friday. */
export const CALENDARS: ReadonlyMap<string, WorkCalendar> = new Map([
  ['office', new WorkCalendar({ week: weekdays([[540, 1020]]) })],
  ['early', new WorkCalendar({ week: weekdays([[420, 900]]) })],
]);
/** The scheduler's own calendar on `?calendar=1`: 9:00 to 17:00 with a lunch break from 12:30 to 13:00, Monday to Friday. */
export const LUNCH = new WorkCalendar({ week: weekdays([[540, 750], [780, 1020]]) });
/** The blocked spans on `?blocked=1`: 14:00 to 16:00 of every day in `range`, one span per day as a repeating block expands. */
export const afternoons = ({ from, to }: WallRange): WallRange[] => {
  const out: WallRange[] = [];
  for (let d = Math.floor(from / 86_400_000) * 86_400_000; d < to; d += 86_400_000) out.push({ from: (d + 14 * 3_600_000) as WallTime, to: (d + 16 * 3_600_000) as WallTime });
  return out;
};

/** `n` people: every third on office hours, every third on early shifts, the rest without a calendar. */
export const makePeople = (n: number): Person[] =>
  Array.from({ length: n }, (_, i): Person => {
    const calendar = ['office', 'early', undefined][i % 3];
    return { id: `p${i}`, name: person(i), ...(calendar && { calendar }) };
  });

/** `events` assigned to `people` (seeded): 10% to no one, 15% to two people, the rest to one. */
export function assign(events: readonly Ev[], people: number): Ev[] {
  const rand = prng(20260317);
  const pick = () => `p${Math.floor(rand() * people)}`;
  return events.map((e) => {
    const r = rand();
    if (r < 0.1 || people === 0) return e;
    const first = pick();
    const second = pick();
    return { ...e, assignees: r < 0.25 && second !== first ? [{ resource: first }, { resource: second }] : [{ resource: first }] };
  });
}

/** `?buffers=1`: travel time on the generated events, every third 15 minutes before and every fourth 30 minutes after. */
export const withBuffers = (events: readonly Ev[]): Ev[] =>
  events.map((e, i) => (e.allDay ? e : { ...e, ...(i % 3 === 0 && { before: 15 }), ...(i % 4 === 0 && { after: 30 }) }));

export const fields: EventFields<Ev> = {
  start: (r) => r.start,
  end: (r) => r.end,
  allDay: (r) => r.allDay ?? false,
  rrule: (r) => r.rrule,
  exdate: (r) => r.exdate,
  recurrenceId: (r) => r.rid,
};

/** `fields` with the buffer accessors, so the strips, the editor inputs and the held span come on. */
export const bufferFields: EventFields<Ev> = { ...fields, bufferBefore: (r) => r.before, bufferAfter: (r) => r.after };

export function writer(): EventWriter<Ev> {
  let next = 0;
  return {
    newId: () => `x${next++}`,
    write(r, f) {
      const out: Record<string, unknown> = { ...r };
      const set = (key: string, v: unknown) => {
        if (v === null) delete out[key];
        else if (v !== undefined) out[key] = v;
      };
      set('id', f.id === undefined ? undefined : String(f.id));
      set('start', f.start);
      set('end', f.end);
      set('rrule', f.rrule);
      set('exdate', f.exdate);
      set('rid', f.recurrenceId);
      set('title', f.title);
      set('allDay', f.allDay);
      set('before', f.bufferBefore);
      set('after', f.bufferAfter);
      return out as unknown as Ev;
    },
  };
}
