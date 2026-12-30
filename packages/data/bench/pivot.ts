// derivePivot on 10,000 records: owner rows by due month columns, two aggregates, median of 50 runs. Then a result of
// exactly 1,000,000 cells (the default maxCells): its median time of 5 runs and the heap the result holds.
//   node --expose-gc packages/data/bench/pivot.ts
import { cpus, loadavg } from 'node:os';
import type { WallTime } from '@flowact/recurrence';
import { derivePivot, type PivotQuery, type PivotResult } from '@flowact/data';

interface Item {
  readonly id: number;
  readonly owner: string;
  readonly due: WallTime | null | undefined;
  readonly cost: number;
}

const DAY = 86_400_000;
const start = Date.UTC(2025, 0, 1);
const items: Item[] = Array.from({ length: 10_000 }, (_, i) => ({
  id: i,
  owner: `owner${(i * 7) % 20}`,
  due: i % 50 === 0 ? null : i % 97 === 0 ? undefined : ((start + ((i * 7919) % 730) * DAY + (i % 24) * 3_600_000) as WallTime),
  cost: i % 13,
}));
const median = (xs: number[]): number => xs.sort((a, b) => a - b)[xs.length >> 1]!;
const gc = (globalThis as { gc?: () => void }).gc;

const month: PivotQuery<Item> = {
  rows: [{ kind: 'value', value: (i) => i.owner }],
  columns: [{ kind: 'date', time: (i) => i.due, by: { unit: 'month' } }],
  values: [
    { key: 'cost', fn: 'sum', value: (i) => i.cost },
    { key: 'mean', fn: 'avg', value: (i) => i.cost },
  ],
};
for (let k = 0; k < 5; k++) derivePivot(items, month);
const times: number[] = [];
let shape = '';
for (let k = 0; k < 50; k++) {
  const t0 = performance.now();
  const r = derivePivot(items, month);
  times.push(performance.now() - t0);
  if (r.cells[0]![0]!.count !== 10_000) throw new Error(`total ${r.cells[0]![0]!.count}`);
  shape = `${r.rows.length} x ${r.columns.length} lines`;
}
const p = (q: number) => times[Math.floor(q * times.length)]!.toFixed(2);
times.sort((a, b) => a - b);
console.log(`10k x month: median ${p(0.5)} ms, p10 ${p(0.1)}, p90 ${p(0.9)} (50 runs, ${shape}); load average ${loadavg()[0]!.toFixed(1)} on ${cpus().length} cores`);

const from = Date.UTC(2024, 0, 1) as WallTime;
const full: PivotQuery<Item> = {
  rows: [{ kind: 'value', value: (i) => i.id % 999 }],
  columns: [{ kind: 'date', time: (i) => (from + (i.id % 999) * DAY + 3_600_000) as WallTime, by: { unit: 'day', range: { from, to: (from + 999 * DAY) as WallTime } } }],
  values: month.values!,
};
const fullTimes: number[] = [];
const heaps: number[] = [];
// The previous result is dropped before the baseline, or the baseline would still hold it.
let r: PivotResult | null = null;
for (let k = 0; k < 5; k++) {
  r = null;
  gc?.();
  const before = process.memoryUsage().heapUsed;
  const t0 = performance.now();
  r = derivePivot(items, full);
  fullTimes.push(performance.now() - t0);
  gc?.();
  heaps.push(process.memoryUsage().heapUsed - before);
  const cells = r.rows.length * r.columns.length;
  if (cells !== 1_000_000 || r.cells[0]![0]!.count !== 10_000) throw new Error(`${cells} cells, total ${r.cells[0]![0]!.count}`);
}
console.log(
  `1,000,000 cells: median ${median(fullTimes).toFixed(0)} ms (5 runs, ${Math.min(...fullTimes).toFixed(0)} to ${Math.max(...fullTimes).toFixed(0)}), result heap ${gc ? `${(median(heaps) / 1e6).toFixed(1)} MB` : 'unmeasured (run with --expose-gc)'}`,
);
