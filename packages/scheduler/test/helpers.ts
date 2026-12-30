import { createStore, type Id, type Store } from '@flowact/data';
import { wallTime, type WallTime } from '@flowact/recurrence';
import type { EventFields, EventSource, EventWriter, RecurrenceId } from '@flowact/scheduler';

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

export interface Ev {
  readonly id: string;
  readonly title?: string;
  readonly start: WallTime;
  readonly end: WallTime;
  readonly allDay?: boolean;
  readonly rrule?: string;
  readonly exdate?: readonly WallTime[];
  readonly rdate?: readonly WallTime[];
  readonly rid?: RecurrenceId;
}

export const fields: EventFields<Ev> = {
  start: (r) => r.start,
  end: (r) => r.end,
  allDay: (r) => r.allDay ?? false,
  rrule: (r) => r.rrule,
  exdate: (r) => r.exdate,
  rdate: (r) => r.rdate,
  recurrenceId: (r) => r.rid,
};

export function writer(prefix = 'n'): EventWriter<Ev> {
  let next = 0;
  return {
    newId: () => `${prefix}${next++}`,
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
      if (f.rrule === null) set('rdate', null);
      set('rdate', f.rdate);
      set('exdate', f.exdate);
      set('rid', f.recurrenceId);
      return out as unknown as Ev;
    },
  };
}

export const store = (events: Ev[]): Store<Ev> => createStore<Ev>({ getId: (r) => r.id, records: events });
export const source = (s: Store<Ev>): EventSource<Ev> => ({ records: s, fields });

/** 'YYYY-MM-DD HH:MM' as a wall time. */
export function at(text: string): WallTime {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?$/.exec(text);
  if (!m) throw new Error(`bad date-time ${text}`);
  return wallTime(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0));
}

export const fmt = (t: number) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');

export const ids = (xs: readonly { readonly id: Id }[]) => xs.map((x) => x.id);

/** Seeded PRNG (mulberry32). */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const int = (rand: () => number, lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
export const pick = <T>(rand: () => number, xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)] as T;
