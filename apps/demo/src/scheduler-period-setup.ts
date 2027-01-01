/**
 * The scheduler period pages' server, store, connection, and options. The vanilla and wrapper pages show the same
 * scheduler from this module. The in-memory server holds the scheduler page's events and a two-week all-day trip, and
 * answers each period request with the events that overlap it after `?delay=` ms (default 400). It picks the answer
 * when the request arrives, as a server that has already read its rows would. `?fail=n` or `window.server.failNext = n`
 * rejects the next n requests; `window.server.pause()` holds answers until `resume()`.
 */
import { connect, createStore, type Connection, type RangeProvider } from '@flowact/data';
import type { WallRange, WallTime } from '@flowact/recurrence';
import { eventOccurrences, type SchedulerOptions } from '@flowact/scheduler';
import { ANCHOR, fields, makeEvents, writer, type Ev } from './scheduler-scenario.ts';

const params = new URLSearchParams(location.search);
const DELAY_MS = Number(params.get('delay') ?? 400);
const DAY = 86_400_000;

export const TRIP: Ev = { id: 'trip', title: 'Field trip', start: (ANCHOR + 2 * DAY) as WallTime, end: (ANCHOR + 16 * DAY) as WallTime, allDay: true };
const events = new Map<string, Ev>([...makeEvents(Number(params.get('events') ?? 2000)), TRIP].map((e) => [e.id, e]));

const wait = (signal: AbortSignal): Promise<void> =>
  new Promise((done, fail) => {
    const timer = setTimeout(done, DELAY_MS);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      fail(signal.reason);
    });
  });

interface Call {
  readonly period: WallRange;
  readonly zone: string;
  readonly signal: AbortSignal;
  answer?: readonly Ev[];
  error?: string;
}

let gate = Promise.resolve();
let open = (): void => {};
const day = (t: number): string => new Date(t).toISOString().slice(0, 10);

const server = {
  failNext: Number(params.get('fail') ?? 0),
  calls: [] as Call[],
  pause: () => void (gate = new Promise((r) => (open = r))),
  resume: () => open(),
  remove: (id: string) => void events.delete(id),
  get: (id: string) => events.get(id),
  /** Each period request as plain data: its days, zone, whether it was aborted, its error, and the ids it answered. */
  log: () => server.calls.map((c) => ({ period: `${day(c.period.from)}..${day(c.period.to)}`, zone: c.zone, aborted: c.signal.aborted, error: c.error, ids: c.answer?.map((e) => e.id) })),
  /** Every request answered, failed, or aborted, and every save answered. */
  settled: () => server.calls.length > 0 && server.calls.every((c) => c.answer || c.error || c.signal.aborted) && connection.pending === 0,
};

const provider: RangeProvider<Ev> = {
  async loadPeriod({ period, zone, signal }) {
    const call: Call = { period, zone, signal };
    server.calls.push(call);
    const ids = new Set(eventOccurrences({ records: { ids: () => [...events.keys()], get: (id) => events.get(String(id)) }, fields, zone }, period).map((o) => String(o.id)));
    const answer = [...ids].map((id) => events.get(id) as Ev);
    await gate;
    await wait(signal);
    if (server.failNext > 0) {
      server.failNext--;
      call.error = 'Server unavailable';
      throw new Error(call.error);
    }
    call.answer = answer;
    return answer;
  },
  async save(changes) {
    for (const c of changes) {
      if (c.after) events.set(String(c.id), c.after);
      else events.delete(String(c.id));
    }
    return { records: changes.flatMap((c) => (c.after ? [c.after] : [])) };
  },
};

const store = createStore<Ev>({ getId: (r) => r.id });
const link = (): Connection<Ev> => connect(store, provider, { getId: (r) => r.id });
let connection = link();

export const options = {
  store,
  fields,
  writer: writer(),
  title: (r: Ev) => r.title,
  date: ANCHOR,
  zone: 'Asia/Seoul',
  now: () => (ANCHOR + 10.5 * 3_600_000) as WallTime,
  locale: 'en-US',
  label: 'Team calendar',
  connection,
} satisfies SchedulerOptions<Ev>;

/** Disposes the connection and opens a new one over the same store and server, for a page to pass to its scheduler. */
export function reconnect(): Connection<Ev> {
  connection.dispose();
  connection = link();
  Object.assign(window, { connection });
  return connection;
}

Object.assign(window, { store, server, connection });
