// The scheduling performance criterion: a finish-to-start chain of 1,000 tasks, its first task moved one working day,
// which moves every task. Times the `autoSchedule` preview and commit the Gantt runs for that drag (see
// test/chain.ts), after 20 warm-up rounds, and prints the median and range. test/chain-budget.test.ts gates the median.
//   node packages/scheduling/bench/chain.ts [rounds]
import { cpus, loadavg } from 'node:os';
import { median, timeChainEdit } from '../test/chain.ts';

const rounds = Number(process.argv[2] ?? 50);
const times = timeChainEdit(rounds);
console.log(`${cpus()[0]!.model}, load average ${loadavg().map((x) => x.toFixed(1)).join(' ')} on ${cpus().length} cores; ${rounds} rounds`);
for (const [name, xs] of Object.entries(times)) {
  const sorted = [...xs].sort((a, b) => a - b);
  console.log(`${name}: median ${median(xs).toFixed(2)} ms, range ${sorted[0]!.toFixed(2)} to ${sorted.at(-1)!.toFixed(2)} ms`);
}
