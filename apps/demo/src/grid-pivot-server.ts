/**
 * A pivot the server computes over a 1,000-record server-computed fixture
 * (fixtures/server-computed): kind by start month, the duration summed and counted. `?variant=` picks the fixture
 * (default `off-calendar`). `?range` serves the records through `loadRows`, so the store holds none of them. `?server=`
 * sets the provider's `loadComputed`: `pivot` (default) computes the request over every record it holds and answers
 * null to a filtered one, `null` always answers null, `absent` leaves the method out, `reject` rejects, and `bad`
 * answers a bucket result. With `?hold` each answer waits for `window.server.release()`. `?rtl` sets the page right to left.
 * `?days` buckets the start by day, so a long start filter makes a pivot past the grid's 1,000,000-cell cap.
 */
import { connect, createStore, derivePivot, type BucketAggregate, type ComputeRequest, type ComputeResult, type DataProvider, type PivotFieldLevel, type PivotLevel, type Scalar } from '@flowact/data';
import { createGrid, gridPivot, gridSheet, type ColumnDef } from '@flowact/grid';
import { isoDate, isoDateTime, keyField, type TimeValue } from '@flowact/time';

interface Item {
  readonly id: string;
  readonly kind: string;
  readonly start: string;
  readonly duration: number;
}

const params = new URLSearchParams(location.search);
if (params.has('rtl')) document.documentElement.dir = 'rtl';
const variant = params.get('variant') ?? 'off-calendar';
const mode = params.get('server') ?? 'pivot';
const fixtures = import.meta.glob<string>('../../../fixtures/server-computed/*.json', { query: '?raw', import: 'default' });
const records = JSON.parse(await fixtures[`../../../fixtures/server-computed/${variant}.json`]!()) as Item[];
const ZONE = 'America/New_York';
const getId = (r: Item): string => r.id;

/** Dates stay dates and date-times stay date-times, each written back in its own notation. */
const DATE = /^\d{4}-\d\d-\d\d$/;
const time = {
  parse: (s: string, zone: string) => (DATE.test(s) ? isoDate : isoDateTime).parse(s, zone),
  format: (v: TimeValue, zone: string, prev: string | undefined) => (v.dateOnly ? isoDate : isoDateTime).format(v, zone, prev),
};

/** Record reads by the grid's columns: a pivot the server computed makes none. */
let reads = 0;
const start = keyField<Item>('start', time);
const columns: readonly ColumnDef<Item>[] = [
  { id: 'kind', header: 'Kind', value: (r) => (reads++, r.kind) },
  { id: 'start', header: 'Start', time: { ...start, read: (r, zone) => (reads++, start.read(r, zone)) } },
  { id: 'duration', header: 'Duration', type: 'number', value: (r) => (reads++, r.duration) },
];

let release = (): void => {};
const server = {
  /** Each request as sent, without its signal. */
  requests: [] as Omit<ComputeRequest, 'signal'>[],
  /** The last pivot it answered. */
  sent: null as ComputeResult | null,
  release: () => release(),
  /** The page's own `loadComputed`, so a test can hand it a request the grid would not build. */
  compute: (request: Omit<ComputeRequest, 'signal'>): Promise<ComputeResult | null> => loadComputed({ ...request, signal: new AbortController().signal } as ComputeRequest),
};
const gate = (): Promise<void> => (params.has('hold') ? new Promise((r) => (release = r)) : Promise.resolve());
/** The server's own reading of a field key. */
const field = (r: Item, key: string): Scalar => (r as unknown as Record<string, Scalar>)[key] ?? null;
/**
 * The aggregate functions this server computes. `AggregateFn` may gain a member in a minor release
 * (docs/compatibility.md, growing unions), so the server keeps its own list instead of assuming it knows them all.
 */
const FUNCTIONS: ReadonlySet<string> = new Set(['sum', 'avg', 'min', 'max', 'count', 'countUnique']);

/** One axis level, or null for a level kind this server was not written for. */
const levelOf = (l: PivotFieldLevel): PivotLevel<Item> | null => {
  switch (l.kind) {
    case 'value':
      return { kind: 'value', value: (r) => field(r, l.field) };
    case 'date':
      return { kind: 'date', time: (r) => time.parse(String(field(r, l.field)), ZONE)?.wall, by: l.by };
    // A kind added in a minor release. The server refuses the request rather than guess at it.
    default:
      return null;
  }
};

async function loadComputed({ signal, ...request }: ComputeRequest): Promise<ComputeResult | null> {
  server.requests.push(request);
  await gate();
  if (mode === 'reject') throw new Error('server down');
  if (mode === 'bad') return { kind: 'bucket', buckets: [] };
  if (mode === 'null' || request.kind !== 'pivot' || Object.keys(request.query?.filters ?? {}).length) return null;
  const rows = request.rows.map(levelOf).filter((l) => l !== null);
  const columns = request.columns.map(levelOf).filter((l) => l !== null);
  // A level kind or an aggregate function this server does not know: refuse the whole request, as `null` means, and
  // the grid pivots locally. Answering a pivot that quietly dropped part of the request would be wrong, not partial.
  if (rows.length !== request.rows.length || columns.length !== request.columns.length || request.aggregates.some((a) => !FUNCTIONS.has(a.fn))) return null;
  server.sent = derivePivot(records, {
    rows,
    columns,
    values: request.aggregates.map((a) => ({ key: a.key, fn: a.fn, value: (r: Item) => field(r, a.field) }) as BucketAggregate<Item>),
  });
  return server.sent;
}

const save = async () => ({});
const method = mode === 'absent' ? {} : { loadComputed };
const provider: DataProvider<Item> = params.has('range')
  ? { save, loadRows: async ({ start, count }) => ({ records: records.slice(start, start + count), end: start + count >= records.length }), ...method }
  : { save, load: async () => records, ...method };
const store = createStore<Item>({ getId });
const connection = connect(store, provider, { getId });

performance.mark('fs:render-start');
const grid = createGrid(document.getElementById('root') as HTMLElement, {
  source: store,
  columns,
  connection,
  ...(provider.loadComputed && { loadComputed: provider.loadComputed }),
  pivot: { rows: ['kind'], columns: [{ column: 'start', unit: params.has('days') ? 'day' : 'month' }], values: [{ column: 'duration', fn: 'sum' }, { column: 'duration', fn: 'count' }] },
  pivotEngine: gridPivot,
  zone: ZONE,
  label: 'Duration by kind and start month',
});
performance.mark('fs:first-render');

Object.assign(window, { grid, gridSheet, store, connection, server, reads: () => reads });
