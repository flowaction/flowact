// Leveling cost: 1,000 and 10,000 tasks on 50 resources, a finish-to-start link on about 30% of
// tasks, a 5x8 calendar, day cells over 90 days. Every task starts in the first two weeks, so most resources are
// over-allocated. Times `planLevel` and `level` (plan plus the one transaction) on a fresh store each round, and prints
// the median and range with how many tasks moved and stayed unresolved.
//   node packages/scheduling/bench/level.ts [rounds] [tasks]
import assert from 'node:assert/strict';
import { cpus, loadavg } from 'node:os';
import { createStore } from '@flowact/data';
import { autoSchedule, WorkCalendar, type Assignment, type DayHours, type Predecessor, type TaskFieldMap } from '@flowact/scheduling';
import { int, rng } from '../test/rng.ts';

interface Rec {
  readonly id: string;
  readonly start?: number;
  readonly end?: number;
  readonly duration: number;
  readonly preds?: readonly Predecessor[];
  readonly team: readonly Assignment[];
}
interface Person {
  readonly id: string;
}

const DAY = 1440;
const rounds = Number(process.argv[2] ?? 7);
const nineToFive: DayHours = [[540, 1020]];
const calendar = new WorkCalendar({ week: [[], nineToFive, nineToFive, nineToFive, nineToFive, nineToFive, []] });
const monday = Date.UTC(2026, 0, 5, 9) / 60000;
const sizes = process.argv[3] ? [Number(process.argv[3])] : [1000, 10000];
const random = rng(22);
const all: Rec[] = Array.from({ length: Math.max(...sizes) }, (_, i) => {
  const start = calendar.next((monday + int(random, 0, 13) * DAY) as never);
  const duration = int(random, 1, 4) * 240;
  const preds = i > 0 && random() < 0.3 ? [{ source: `t${int(random, Math.max(0, i - 40), i - 1)}` }] : undefined;
  return { id: `t${i}`, start, end: calendar.add(start, duration), duration, team: [{ resource: `p${int(random, 0, 49)}` }], ...(preds && { preds }) };
});
const fields: TaskFieldMap<Rec> = { start: 'start', end: 'end', duration: 'duration', predecessors: 'preds', assignments: 'team' };
const resources = { records: createStore<Person>({ getId: (p) => p.id, records: Array.from({ length: 50 }, (_, i) => ({ id: `p${i}` })) }) };
const periods = Array.from({ length: 90 }, (_, i) => ({ start: (monday - 540 + i * DAY) as never, end: (monday - 540 + (i + 1) * DAY) as never }));

function open(records: readonly Rec[]) {
  const store = createStore<Rec>({ getId: (r) => r.id });
  const auto = autoSchedule(store, fields, { project: { start: monday as never }, calendar, resources });
  store.transact((d) => records.forEach((r) => d.add(r)));
  return { store, auto };
}

const time = (run: () => void) => {
  const t = performance.now();
  run();
  return performance.now() - t;
};
console.log(`${cpus()[0]!.model}, load average ${loadavg().map((x) => x.toFixed(1)).join(' ')} on ${cpus().length} cores; ${rounds} rounds`);
for (const size of sizes) {
  const records = all.slice(0, size);
  const samples = { planLevel: [] as number[], level: [] as number[] };
  let moved = 0;
  let unresolved = 0;
  for (let r = 0; r < rounds + 2; r++) {
    const a = open(records);
    const plan = time(() => assert.ok(a.auto.planLevel({ periods }).ok));
    const b = open(records);
    let result: ReturnType<typeof b.auto.level> | undefined;
    const level = time(() => (result = b.auto.level({ periods })));
    assert.ok(result?.ok);
    moved = result.moved.length;
    unresolved = result.unresolved.length;
    if (r < 2) continue;
    samples.planLevel.push(plan);
    samples.level.push(level);
  }
  console.log(`${size} tasks: moved ${moved}, unresolved ${unresolved}`);
  for (const [name, xs] of Object.entries(samples)) {
    const sorted = [...xs].sort((a, b) => a - b);
    console.log(`  ${name}: median ${sorted[sorted.length >> 1]!.toFixed(1)} ms, range ${sorted[0]!.toFixed(1)} to ${sorted.at(-1)!.toFixed(1)} ms`);
  }
}
