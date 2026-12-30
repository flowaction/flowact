// The server-computed fixtures (fixtures/server-computed) are what their generator writes: 1,000 records per variant.
// Then `loadComputed`: server buckets are taken as sent.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { WallTime } from '@flowact/recurrence';
import {
  connect,
  createStore,
  deriveBuckets,
  type BucketQuery,
  type BucketResult,
  type ComputeRequest,
  type ComputeResult,
  type Connection,
  type DataProvider,
  type FullProvider,
  type RangeProvider,
  type Store,
} from '@flowact/data';
import { fileOf, generate, serialize, VARIANTS } from '../../../fixtures/server-computed/generate.ts';

for (const variant of VARIANTS) {
  test(`${variant}: the committed fixture is the generator's output, 1,000 records with distinct ids`, () => {
    const records = generate(variant);
    assert.equal(readFileSync(fileOf(variant), 'utf8'), serialize(records), 'rerun node fixtures/server-computed/generate.ts');
    assert.equal(new Set(records.map((r) => r.id)).size, 1000);
  });
}

interface Task {
  readonly id: string;
  readonly at: WallTime;
  readonly points: number | null;
}
const getId = (t: Task) => t.id;
const t = (iso: string) => Date.parse(`${iso}Z`) as WallTime;
const tasks: readonly Task[] = [
  { id: 'a', at: t('2026-11-01T09:00'), points: 3 },
  { id: 'b', at: t('2026-11-01T15:00'), points: 5 },
  { id: 'c', at: t('2026-11-03T10:00'), points: null },
  { id: 'd', at: t('2026-11-05T10:00'), points: 7 },
];
const by = { unit: 'day', range: { from: t('2026-11-01T00:00'), to: t('2026-11-04T00:00') } } as const;

/** The local query, counting every call into its accessors and aggregate functions. */
function counted() {
  let calls = 0;
  const query: BucketQuery<Task> = {
    time: (r) => (calls++, r.at),
    by,
    aggregates: [
      { key: 'points', fn: 'sum', value: (r) => (calls++, r.points) },
      { key: 'mean', fn: 'avg', value: (r) => (calls++, r.points) },
      { key: 'n', fn: (rs) => (calls++, rs.length) },
    ],
  };
  return { query, calls: () => calls };
}

const request = (): ComputeRequest => ({
  kind: 'bucket',
  time: 'at',
  by,
  zone: 'Asia/Seoul',
  aggregates: [
    { key: 'points', field: 'points', fn: 'sum' },
    { key: 'mean', field: 'points', fn: 'avg' },
  ],
  signal: new AbortController().signal,
});

/** Deliberately unlike the local answer, so a recomputation would show. */
const SERVER: BucketResult = {
  kind: 'bucket',
  buckets: [
    { from: t('2026-11-01T00:00'), to: t('2026-11-02T00:00'), count: 20, aggregates: { points: 80, mean: 4 } },
    { from: t('2026-11-02T00:00'), to: t('2026-11-03T00:00'), count: 0, aggregates: { points: 0, mean: null } },
    { from: t('2026-11-03T00:00'), to: t('2026-11-04T00:00'), count: 1, aggregates: { points: 0, mean: null } },
  ],
};

/** What deriveBuckets gives over `tasks`, worked out by hand: d falls after the range, c has no points. */
const LOCAL: BucketResult = {
  kind: 'bucket',
  buckets: [
    { from: t('2026-11-01T00:00'), to: t('2026-11-02T00:00'), count: 2, aggregates: { points: 8, mean: 4, n: 2 } },
    { from: t('2026-11-02T00:00'), to: t('2026-11-03T00:00'), count: 0, aggregates: { points: 0, mean: null, n: 0 } },
    { from: t('2026-11-03T00:00'), to: t('2026-11-04T00:00'), count: 1, aggregates: { points: 0, mean: null, n: 1 } },
  ],
};

/**
 * The 5.7 choosing rule as a component (chart, Grid pivot) applies it; the design keeps it out of the public API. A
 * result is used as sent. Null or no method: deriveBuckets over a full load, the refusal 'partial-data' in range mode.
 */
async function bucketsOf(provider: DataProvider<Task>, connection: Connection<Task>, store: Store<Task>, req: ComputeRequest, local: BucketQuery<Task>): Promise<ComputeResult | 'partial-data'> {
  const sent = (await provider.loadComputed?.(req)) ?? null;
  if (sent) return sent;
  if (!connection.complete) return 'partial-data';
  return deriveBuckets(store.ids().map((id) => store.get(id)!), local);
}

type Answer = ComputeResult | null | 'absent';
function providerOf(mode: 'full' | 'range', answer: Answer) {
  const asked: ComputeRequest[] = [];
  const loadComputed = async (req: ComputeRequest): Promise<ComputeResult | null> => (asked.push(req), answer === 'absent' ? null : answer);
  const method = answer === 'absent' ? {} : { loadComputed };
  const save = async () => ({});
  const provider: DataProvider<Task> = mode === 'full' ? ({ load: async () => tasks, save, ...method } satisfies FullProvider<Task>) : ({ save, ...method } satisfies RangeProvider<Task>);
  return { provider, asked };
}

async function run(mode: 'full' | 'range', answer: Answer) {
  const { provider, asked } = providerOf(mode, answer);
  const store = createStore<Task>({ getId, records: mode === 'range' ? tasks.slice(0, 2) : [] });
  const connection = connect(store, provider, { getId });
  await connection.ready;
  const askedByConnect = asked.length;
  const local = counted();
  const req = request();
  const result = await bucketsOf(provider, connection, store, req, local.query);
  return { result, asked, askedByConnect, req, calls: local.calls() };
}

for (const mode of ['full', 'range'] as const) {
  test(`loadComputed (${mode}): the server's buckets are used as sent, with zero aggregate calls`, async () => {
    const r = await run(mode, SERVER);
    assert.equal(r.askedByConnect, 0, 'connect never calls loadComputed');
    assert.deepEqual(r.asked, [r.req], 'the request reaches the provider as built');
    assert.equal(r.result, SERVER, 'the same object, not a copy or a recomputation');
    assert.equal(r.calls, 0, 'no accessor or aggregate function ran');
  });
}

test('loadComputed null on a full load: deriveBuckets over the store', async () => {
  const r = await run('full', null);
  assert.equal(r.asked.length, 1);
  assert.deepEqual(r.result, LOCAL);
  assert.ok(r.calls > 0, 'the counter sees local computation');
});

test("loadComputed null in range mode: the refusal 'partial-data', nothing computed", async () => {
  const r = await run('range', null);
  assert.equal(r.asked.length, 1);
  assert.equal(r.result, 'partial-data');
  assert.equal(r.calls, 0);
});

test('without loadComputed the local rule applies as for null', async () => {
  assert.deepEqual((await run('full', 'absent')).result, LOCAL);
  assert.equal((await run('range', 'absent')).result, 'partial-data');
});

/** The method lines name only the two aliases, so a member added to them reaches the method without editing it. */
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Method<P> = NonNullable<P extends { loadComputed?: infer M } ? M : never>;
type Signature<P> = Method<P> extends (request: infer Q) => Promise<infer A> ? [Q, A] : never;
const fixed: [Equal<Signature<FullProvider<Task>>, [ComputeRequest, ComputeResult | null]>, Equal<Signature<RangeProvider<Task>>, [ComputeRequest, ComputeResult | null]>] = [true, true];
void fixed;
