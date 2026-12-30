// deriveRows on 10,000 records: two group levels, tree depth 3, two sort keys, one aggregate. Prints the median of 50 runs.
//   node packages/data/bench/rows.ts
import { cpus, loadavg } from 'node:os';
import { createStore, deriveRows } from '@flowact/data';

interface Item {
  readonly id: string;
  readonly parent?: string;
  readonly name: string;
  readonly team: string;
  readonly kind: string;
  readonly hours: number;
}

const items: Item[] = Array.from({ length: 10_000 }, (_, i) => ({ id: `t${i}`, ...(i % 4 > 0 && { parent: `t${i - 1}` }), name: `n${(i * 7919) % 10_000}`, team: `team${i % 5}`, kind: `k${i % 3}`, hours: i % 13 }));
const store = createStore<Item>({ getId: (r) => r.id, records: items });
const query = {
  parent: (i: Item) => i.parent,
  groupBy: [{ value: (i: Item) => i.team }, { value: (i: Item) => i.kind }],
  sort: [{ value: (i: Item) => i.name, dir: 'asc' as const }, { value: (i: Item) => i.hours, dir: 'desc' as const }],
  aggregates: [{ key: 'h', fn: 'sum' as const, value: (i: Item) => i.hours }],
};
for (let k = 0; k < 5; k++) deriveRows(store, query);
const times: number[] = [];
for (let k = 0; k < 50; k++) {
  const t0 = performance.now();
  const r = deriveRows(store, query);
  times.push(performance.now() - t0);
  if (r.count !== 10_000) throw new Error(`count ${r.count}`);
}
times.sort((a, b) => a - b);
console.log(`deriveRows 10k: median ${times[25]!.toFixed(2)} ms, p10 ${times[5]!.toFixed(2)}, p90 ${times[45]!.toFixed(2)} (50 runs); load average ${loadavg()[0]!.toFixed(1)} on ${cpus().length} cores`);
