import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

// Breaks the skip-ahead and the day cache in src/expand.ts one way at a time and checks that the tests notice. Run: node bench/mutations.ts

const file = new URL('../src/expand.ts', import.meta.url);
const original = readFileSync(file, 'utf8');
const mutations: [string, string, string][] = [
  ['no BYWEEKNO slack', 'rule.byWeekNo ? 1 : 0', 'rule.byWeekNo ? 0 : 0'],
  ['skips one period too far', '(unit(t) - slack - u0)', '(unit(t) + 1 - slack - u0)'],
  ['skips COUNT rules too', 'max === Infinity ? firstReaching(from) : 0', 'firstReaching(from)'],
  ['fractional week index', 'return Math.floor((day - mod(weekday(day) - p.wkst, 7)) / 7);', 'return (day - mod(weekday(day) - p.wkst, 7)) / 7;'],
  ['month cache kept past month end', 'day >= monthEnd', 'day > monthEnd'],
];
let survived = 0;
try {
  for (const [name, from, to] of mutations) {
    if (!original.includes(from)) throw new Error(`${name}: pattern not found`);
    writeFileSync(file, original.replace(from, to));
    const run = spawnSync(process.execPath, ['--test', 'test/'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
    const failed = [...new Set([...run.stdout.matchAll(/^✖ (.+) \([\d.]+ms\)$/gm)].map((m) => m[1]))];
    console.log(`${run.status ? 'killed  ' : 'SURVIVED'} ${name}${failed.length ? `: ${failed.join('; ')}` : ''}`);
    if (!run.status) survived++;
  }
} finally {
  writeFileSync(file, original);
}
process.exitCode = survived ? 1 : 0;
