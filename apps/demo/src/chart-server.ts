/**
 * Buckets a server computed, drawn as sent. The records are a 1,000-record
 * server-computed fixture (fixtures/server-computed, `?variant=`, default `off-calendar`), loaded whole into a store as
 * a full load does. The page asks the provider's `loadComputed` for the records' count, summed `duration` (`minutes`)
 * and average `duration` (`average`) by the bucket of `unit` their `start` falls in, with the chart's zone, `weekStart`
 * and `calendarSystem`, and gives the answer to the chart as `kind: 'bucket'` data. `?value=` draws `minutes` (default),
 * `average`, or `count`. With `?server=null` the server answers null, and the page computes the buckets from its store
 * instead, the local rule of a full load. `window.reads()` counts the page's own record reads, 0 while the server
 * answers. `record()` adds 600 minutes to r0001 on the server, as another client's edit would, and asks again.
 * `?ask=` asks for other buckets than the chart's weeks instead: `sunday-weeks`, `months`, or `3-days` (explicit
 * ranges), so a test can tell the sent buckets from any the chart could make on its own calendar.
 */
import type { BucketData, ChartRange } from '@flowact/chart';
import { connect, createStore, deriveBuckets, type BucketBy, type BucketQuery, type BucketRequest, type BucketResult, type BucketUnit, type ComputeRequest, type ComputeResult, type DataProvider, type FieldAggregate } from '@flowact/data';
import { isoDate, isoDateTime, type WallTime } from '@flowact/time';

interface Item {
  readonly id: string;
  readonly start: string;
  readonly duration: number;
}

const params = new URLSearchParams(location.search);
const variant = params.get('variant') ?? 'off-calendar';
const value = params.get('value') ?? 'minutes';
const fixtures = import.meta.glob<string>('../../../fixtures/server-computed/*.json', { query: '?raw', import: 'default' });
const wall = (iso: string): WallTime => Date.parse(`${iso}Z`) as WallTime;
/** The weeks the fixture's starts fall in. */
const RANGE = { from: wall('2026-10-26T00:00'), to: wall('2027-04-12T00:00') };
const AGGREGATES: readonly FieldAggregate[] = [
  { key: 'minutes', field: 'duration', fn: 'sum' },
  { key: 'average', field: 'duration', fn: 'avg' },
];
const DATE = /^\d{4}-\d\d-\d\d$/;
const startOf = (r: Item, zone: string) => (DATE.test(r.start) ? isoDate : isoDateTime).parse(r.start, zone)?.wall;
/** Buckets of `records` by their `start`, the one way both the server and the page compute them. */
const bucketsOf = (records: Iterable<Item>, by: BucketBy, zone: string, read: (r: Item) => Item = (r) => r): BucketResult =>
  deriveBuckets(records, {
    time: (r) => startOf(read(r), zone),
    by,
    aggregates: AGGREGATES.map((a) => ({ key: a.key, fn: a.fn, value: (r: Item) => (read(r) as unknown as Record<string, number>)[a.field]! })) as NonNullable<BucketQuery<Item>['aggregates']>,
  });

const DAY = 86_400_000;
const ASKS: Record<string, BucketBy> = {
  'sunday-weeks': { unit: 'week', weekStart: 0, range: RANGE },
  months: { unit: 'month', range: RANGE },
  '3-days': { ranges: Array.from({ length: (RANGE.to - RANGE.from) / (3 * DAY) }, (_, i) => ({ from: (RANGE.from + i * 3 * DAY) as WallTime, to: (RANGE.from + (i + 1) * 3 * DAY) as WallTime })) },
};

/** Ranges for the range buttons. */
export const serverPeriods: readonly ChartRange[] = [
  { from: wall('2026-11-01T00:00'), to: wall('2026-12-01T00:00'), label: 'November 2026' },
  { from: wall('2027-01-01T00:00'), to: wall('2027-04-01T00:00'), label: 'First quarter 2027' },
];

let held: Item[] = [];
const server = {
  /** Each request as sent, without its signal. */
  requests: [] as Omit<ComputeRequest, 'signal'>[],
  /** Each answer, in order. */
  sent: [] as (ComputeResult | null)[],
};
async function loadComputed({ signal, ...request }: ComputeRequest): Promise<ComputeResult | null> {
  server.requests.push(request);
  const answer = params.get('server') === 'null' || request.kind !== 'bucket' ? null : bucketsOf(held, request.by, request.zone);
  server.sent.push(answer);
  return answer;
}
const provider: DataProvider<Item> = { save: async () => ({}), load: async () => held, loadComputed };
const store = createStore<Item>({ getId: (r) => r.id });

/** Record reads by the page: the local rule's, none while the server answers. */
let reads = 0;
let request: Omit<BucketRequest, 'signal'>;
let result: BucketResult;

async function ask(): Promise<void> {
  result = ((await provider.loadComputed!({ ...request, signal: new AbortController().signal })) as BucketResult | null) ?? bucketsOf(store.ids().map((id) => store.get(id)!), request.by, request.zone, (r) => (reads++, r));
}

/** Loads the records, asks the server for buckets of `unit` on the chart's wall clock, and keeps the answer. */
export async function loadServer(chart: { readonly unit: BucketUnit; readonly zone: string; readonly weekStart: number; readonly calendarSystem?: string }): Promise<void> {
  held = JSON.parse(await fixtures[`../../../fixtures/server-computed/${variant}.json`]!()) as Item[];
  const connection = connect(store, provider, { getId: (r) => r.id });
  await connection.ready;
  const { zone, ...by } = chart;
  request = { kind: 'bucket', time: 'start', by: ASKS[params.get('ask') ?? ''] ?? { ...by, range: RANGE }, zone, aggregates: AGGREGATES };
  await ask();
  Object.assign(window, { server, records: store, reads: () => reads });
}

export const serverData = (): BucketData => ({ ...result, ...(value !== 'count' && { aggregate: value }) });

const listeners = new Set<() => void>();
export const onServer = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function recordServer(): void {
  held = held.map((r) => (r.id === 'r0001' ? { ...r, duration: r.duration + 600 } : r));
  void ask().then(() => listeners.forEach((l) => l()));
}
